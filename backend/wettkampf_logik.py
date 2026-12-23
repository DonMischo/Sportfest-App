"""
Wettkampf-Logik: Spielpläne, Tabelle, Ränge und Punkte. Ohne Datenbank.

Übernommen aus TT - Teaching Tools. Ein Wettkampf ist hier ein dict mit
"type", "win_points"/"draw_points"/"loss_points", "wertungen", "participants"
und "matches", so wie routers/wettkampf.py ihn lädt.
"""
import re

# Punkte je Spiel: Sieg, Unentschieden, Niederlage
SPIELWERTUNGEN = {
    "soccer":  (3, 1, 0),
    "classic": (2, 1, 0),
    "tennis":  (1, 0, 0),
}

# Jede Wertung bildet eigene Ranglisten; mehrere sind kombinierbar.
WERTUNG_ARTEN = {
    "gesamt":    "Gesamt",
    "gesamt_mf": "Gesamt ♂/♀",
    "gruppe":    "Pro Gruppe",
    "gruppe_mf": "Gruppe ♂/♀",
    "stufe":     "Pro Klassenstufe",
    "stufe_mf":  "Klassenstufe ♂/♀",
}


# ---------------------------------------------------------------------------
# Spielpläne
# ---------------------------------------------------------------------------

def ko_plan(ids: list[int]) -> list[dict]:
    """
    Alle Begegnungen eines K.O.-Baums, Freilose sind schon weitergerückt.

    Freilose gehen auf verschiedene Begegnungen (erst die geraden Nummern), so
    hat jede Erstrundenbegegnung mindestens ein Team und jede Folgerunde füllt
    sich.
    """
    size = 2
    while size < len(ids):
        size *= 2
    n_erste = size // 2
    freilose = set(sorted(range(n_erste), key=lambda i: (i % 2, i))[:size - len(ids)])

    rest = iter(ids)
    plan = []
    for nr in range(n_erste):
        p1 = next(rest)
        p2 = None if nr in freilose else next(rest)
        plan.append({"round_number": 0, "match_number": nr, "p1_id": p1, "p2_id": p2,
                     "winner_id": p1 if p2 is None else None})

    runde, anzahl = 1, n_erste // 2
    while anzahl:
        for nr in range(anzahl):
            # nur Freilose haben hier schon einen Sieger
            p1, p2 = (plan[2 * nr + i]["winner_id"] if runde == 1 else None for i in (0, 1))
            plan.append({"round_number": runde, "match_number": nr, "p1_id": p1, "p2_id": p2,
                         "winner_id": None})
        runde, anzahl = runde + 1, anzahl // 2
    return plan


def runden(ids: list[int]) -> list[list[tuple[int, int]]]:
    """Jeder gegen jeden (Kreisverfahren): je Runde die Paare."""
    kreis = list(ids) + [None] * (len(ids) % 2)
    ergebnis = []
    for _ in range(len(kreis) - 1):
        paare = [(kreis[i], kreis[-1 - i]) for i in range(len(kreis) // 2)]
        ergebnis.append([(a, b) for a, b in paare if a is not None and b is not None])
        kreis.append(kreis.pop(1))
    return ergebnis


# ---------------------------------------------------------------------------
# Tabelle und Ränge
# ---------------------------------------------------------------------------

def _tore(wert: str | None) -> int:
    try:
        return int(wert or 0)
    except ValueError:
        return 0


def statistik(w: dict, ids: set[int] | None = None) -> dict[int, dict]:
    """Siege, Unentschieden, Niederlagen, Tore und Punkte je Team; mit ``ids``
    zählen nur Begegnungen zwischen diesen Teams."""
    if ids is None:
        ids = {p["id"] for p in w["participants"]}
    stats = {i: {"w": 0, "d": 0, "l": 0, "gf": 0, "ga": 0} for i in ids}
    for m in w["matches"]:
        p1, p2 = m["p1_id"], m["p2_id"]
        if p1 not in ids or p2 not in ids or not (m["is_draw"] or m["winner_id"]):
            continue
        for team, dafuer, dagegen in ((p1, m["score_p1"], m["score_p2"]), (p2, m["score_p2"], m["score_p1"])):
            s = stats[team]
            s["d" if m["is_draw"] else "w" if m["winner_id"] == team else "l"] += 1
            s["gf"] += _tore(dafuer)
            s["ga"] += _tore(dagegen)
    for s in stats.values():
        s["gd"] = s["gf"] - s["ga"]
        s["pts"] = s["w"] * w["win_points"] + s["d"] * w["draw_points"] + s["l"] * w["loss_points"]
    return stats


def raenge(w: dict, teams: list[dict]) -> dict[int, int]:
    """Platz je Team innerhalb von ``teams``. Gleichstand teilt sich den Platz,
    im K.O. also auch die beiden Halbfinal-Verlierer."""
    ids = {p["id"] for p in teams}
    if w["type"] == "knockout":
        finale = max((m["round_number"] for m in w["matches"]), default=0)
        werte = {}
        for m in w["matches"]:
            for team in (m["p1_id"], m["p2_id"]):
                if m["winner_id"] and team in ids:
                    if team != m["winner_id"]:
                        werte[team] = finale - m["round_number"] + 1  # früher raus = schlechter
                    elif m["round_number"] == finale:
                        werte[team] = 0
    else:
        werte = {i: (-s["pts"], -s["gd"], -s["gf"]) for i, s in statistik(w, ids).items()}
    return {i: 1 + sum(v < wert for v in werte.values()) for i, wert in werte.items()}


# ---------------------------------------------------------------------------
# Punkte
# ---------------------------------------------------------------------------

def _stufe(p: dict) -> str:
    """Klassenstufe aus der Klasse, sonst aus dem Namen: '7a' → '7'."""
    m = re.search(r"\d+", p["klasse"] or p["name"])
    return m.group(0) if m else "?"


def _ranglisten(w: dict, art: str) -> list[tuple[str, list[dict]]]:
    """Die Ranglisten einer Wertung als (Name, Teams)."""
    teams = w["participants"]
    if art.startswith("gruppe"):
        listen = [(f"Gruppe {g}" if g else "Ohne Gruppe", [p for p in teams if (p["gruppe"] or "") == g])
                  for g in sorted({p["gruppe"] or "" for p in teams})]
    elif art.startswith("stufe"):
        listen = [(f"Klassenstufe {s}", [p for p in teams if _stufe(p) == s])
                  for s in sorted({_stufe(p) for p in teams}, key=lambda s: (len(s), s))]
    else:
        listen = [("Gesamt", teams)]
    if not art.endswith("_mf"):
        return listen
    getrennt = [(f"{name} {zeichen}", [p for p in mitglieder if p["gender"] == g])
                for name, mitglieder in listen for g, zeichen in (("m", "♂"), ("f", "♀"))]
    return [(name, mitglieder) for name, mitglieder in getrennt if len(mitglieder) >= 2]


def vergebe_punkte(w: dict, von_hand: dict[int, int] | None = None) -> dict:
    """
    Endergebnis eines Wettkampfs:
      punkte         Summe über alle Wertungen je Team, beste zuerst
      platzierungen  Platz und Punkte je Team in jeder Rangliste
    ``von_hand`` (Team-Id → Punkte) ersetzt die Berechnung.
    """
    summe = {p["id"]: 0 for p in w["participants"]}
    platzierungen = []
    if von_hand is not None:
        summe.update({i: von_hand[i] for i in summe if i in von_hand})
    else:
        for wertung in w["wertungen"]:
            for name, teams in _ranglisten(w, wertung["art"]):
                plaetze = raenge(w, teams)
                for p in sorted(teams, key=lambda p: (plaetze.get(p["id"], len(teams)), p["name"])):
                    platz = plaetze.get(p["id"])
                    belohnt = platz is not None and platz <= len(wertung["punkte"])
                    punkte = wertung["punkte"][platz - 1] if belohnt else wertung["trost"]
                    summe[p["id"]] += punkte
                    platzierungen.append({
                        "participant_id": p["id"], "name": p["name"], "klasse": p["klasse"],
                        "wertung": name, "platz": platz, "teilnehmende": len(teams), "punkte": punkte,
                    })
    punkte = [{"participant_id": p["id"], "name": p["name"], "klasse": p["klasse"], "punkte": summe[p["id"]]}
              for p in w["participants"]]
    return {"punkte": sorted(punkte, key=lambda e: (-e["punkte"], e["name"])), "platzierungen": platzierungen}
