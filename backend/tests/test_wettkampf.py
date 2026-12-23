"""Tests für die Wettkampf-Logik und das Klassen-Ranking (ohne Datenbank).

Start: python -m pytest backend/tests
"""
import sys
from itertools import combinations
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).parent.parent))

from routers.auswertung import klassen_wertung
from wettkampf_logik import ko_plan, raenge, runden, statistik, vergebe_punkte


def _team(i, name, gruppe=None, gender=None, klasse=None):
    return {"id": i, "name": name, "gruppe": gruppe, "gender": gender, "klasse": klasse}


def _wettkampf(typ, teams, matches, wertungen=None):
    return {"type": typ, "win_points": 3, "draw_points": 1, "loss_points": 0,
            "participants": teams, "matches": matches, "wertungen": wertungen or []}


def _match(p1, p2, winner=None, s1=None, s2=None, draw=False):
    return {"p1_id": p1, "p2_id": p2, "winner_id": winner, "score_p1": s1, "score_p2": s2,
            "is_draw": draw, "round_number": 0, "match_number": 0}


def _spiele_ko(n):
    """Alle Begegnungen ausspielen, das zuerst genannte Team gewinnt."""
    plan = ko_plan(list(range(1, n + 1)))
    index = {(m["round_number"], m["match_number"]): m for m in plan}
    for m in plan:
        assert m["winner_id"] or (m["p1_id"] and m["p2_id"]), f"n={n}: unspielbare Begegnung {m}"
        m["winner_id"] = m["winner_id"] or m["p1_id"]
        folge = index.get((m["round_number"] + 1, m["match_number"] // 2))
        if folge:
            folge["p1_id" if m["match_number"] % 2 == 0 else "p2_id"] = m["winner_id"]
    return [{**m, "is_draw": False, "score_p1": None, "score_p2": None} for m in plan]


# ── Spielpläne ───────────────────────────────────────────────────────────────

@pytest.mark.parametrize("n", range(2, 34))
def test_ko_hat_immer_einen_sieger_und_jedes_team_einen_platz(n):
    matches = _spiele_ko(n)
    gespielt = [m for m in matches if m["p1_id"] and m["p2_id"]]
    assert len(gespielt) == n - 1  # jede Begegnung wirft genau ein Team raus
    teams = [_team(i, f"T{i}") for i in range(1, n + 1)]
    plaetze = raenge(_wettkampf("knockout", teams, matches), teams)
    assert set(plaetze) == set(range(1, n + 1))
    assert sorted(plaetze.values())[:2] == [1, 2]


def test_ko_halbfinal_verlierer_teilen_platz_3():
    teams = [_team(i, f"T{i}") for i in range(1, 9)]
    plaetze = raenge(_wettkampf("knockout", teams, _spiele_ko(8)), teams)
    assert sorted(plaetze.values()) == [1, 2, 3, 3, 5, 5, 5, 5]


@pytest.mark.parametrize("n", range(2, 13))
def test_jeder_gegen_jeden(n):
    plan = runden(list(range(n)))
    paare = [tuple(sorted(p)) for r in plan for p in r]
    assert sorted(paare) == sorted(combinations(range(n), 2))
    for r in plan:  # niemand spielt zweimal in einer Runde
        spieler = [x for p in r for x in p]
        assert len(spieler) == len(set(spieler))


# ── Tabelle und Ränge ────────────────────────────────────────────────────────

def test_statistik_zaehlt_siege_tore_und_punkte():
    teams = [_team(1, "A"), _team(2, "B"), _team(3, "C")]
    w = _wettkampf("round_robin", teams, [
        _match(1, 2, winner=1, s1="3", s2="1"), _match(1, 3, s1="2", s2="2", draw=True), _match(2, 3)])
    s = statistik(w)
    assert s[1] == {"w": 1, "d": 1, "l": 0, "gf": 5, "ga": 3, "gd": 2, "pts": 4}
    assert s[2] == {"w": 0, "d": 0, "l": 1, "gf": 1, "ga": 3, "gd": -2, "pts": 0}
    assert s[3]["pts"] == 1


def test_gleichstand_teilt_den_platz():
    teams = [_team(1, "A"), _team(2, "B"), _team(3, "C")]
    w = _wettkampf("round_robin", teams, [
        _match(1, 2, draw=True), _match(1, 3, winner=1), _match(2, 3, winner=2)])
    assert raenge(w, teams) == {1: 1, 2: 1, 3: 3}


# ── Punkte je Wertung (Erwartungswerte wie in den TT-Tests) ──────────────────

def _jeder_gegen_jeden(wertungen, teilnehmer):
    """Wer früher in der Liste steht, gewinnt."""
    teams = [_team(i, *t) for i, t in enumerate(teilnehmer, start=1)]
    matches = [_match(a, b, winner=min(a, b)) for r in runden([t["id"] for t in teams]) for a, b in r]
    return vergebe_punkte(_wettkampf("round_robin", teams, matches, wertungen))


def _punkte(ergebnis):
    return {e["name"]: e["punkte"] for e in ergebnis["punkte"]}


def _plaetze(ergebnis):
    return {(e["name"], e["wertung"]): (e["platz"], e["teilnehmende"]) for e in ergebnis["platzierungen"]}


GESAMT_UND_GRUPPE = [{"art": "gesamt", "punkte": [100, 60], "trost": 5},
                     {"art": "gruppe", "punkte": [30], "trost": 2}]


def test_punkte_mehrerer_wertungen_addieren_sich():
    erg = _jeder_gegen_jeden(GESAMT_UND_GRUPPE, [("A", "X"), ("B", "Y"), ("C", "X"), ("D", "Y")])
    assert _punkte(erg) == {"A": 130, "B": 90, "C": 7, "D": 7}


def test_platz_je_wertung():
    got = _plaetze(_jeder_gegen_jeden(GESAMT_UND_GRUPPE, [("A", "X"), ("B", "Y"), ("C", "X"), ("D", "Y")]))
    assert got[("A", "Gesamt")] == (1, 4)
    assert got[("D", "Gesamt")] == (4, 4)
    assert got[("C", "Gruppe X")] == (2, 2)
    assert got[("B", "Gruppe Y")] == (1, 2)
    assert len(got) == 8


def test_geschlechter_getrennt():
    erg = _jeder_gegen_jeden([{"art": "gesamt_mf", "punkte": [50], "trost": 1}],
                             [("A", None, "m"), ("B", None, "m"), ("C", None, "f"), ("D", None, "f")])
    assert _punkte(erg) == {"A": 50, "B": 1, "C": 50, "D": 1}
    assert _plaetze(erg) == {("A", "Gesamt ♂"): (1, 2), ("B", "Gesamt ♂"): (2, 2),
                             ("C", "Gesamt ♀"): (1, 2), ("D", "Gesamt ♀"): (2, 2)}


def test_klassenstufe_fasst_parallelklassen_zusammen():
    erg = _jeder_gegen_jeden([{"art": "stufe", "punkte": [10], "trost": 1}],
                             [("7a", None, None, "7a"), ("7b", None, None, "7b"), ("Klasse 10a",)])
    assert _plaetze(erg) == {("7a", "Klassenstufe 7"): (1, 2), ("7b", "Klassenstufe 7"): (2, 2),
                             ("Klasse 10a", "Klassenstufe 10"): (1, 1)}


def test_punkte_von_hand():
    w = _wettkampf("pairing", [_team(1, "A"), _team(2, "B")], [])
    assert _punkte(vergebe_punkte(w, {1: 7})) == {"A": 7, "B": 0}


# ── Klassen-Ranking ──────────────────────────────────────────────────────────

def test_klassen_wertung_wie_in_tt():
    rows = [{"klasse": "7a", "jahrgang": 7, "teilnehmer": 20, "summe": 2000},
            {"klasse": "7b", "jahrgang": 7, "teilnehmer": 10, "summe": 1000}]
    got = {e["klasse"]: (e["platz"], e["wertung"]) for e in klassen_wertung(rows)}
    # Mittel 1500: 7a (20·2000 + 10·1500) / 30 / 10 = 183, 7b (10·1000 + 10·1500) / 20 / 10 = 125
    assert got == {"7a": (1, 183), "7b": (2, 125)}


def test_klassen_wertung_platziert_je_jahrgang():
    rows = [{"klasse": k, "jahrgang": j, "teilnehmer": 20, "summe": s}
            for k, j, s in (("7a", 7, 100), ("8a", 8, 900), ("7b", 7, 300))]
    assert [(e["klasse"], e["platz"]) for e in klassen_wertung(rows)] == [("7b", 1), ("7a", 2), ("8a", 1)]
    assert klassen_wertung([]) == []
