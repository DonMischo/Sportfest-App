"""
Wettkämpfe: K.O., Jeder gegen Jeden und Paarungsturnier.

Ablauf: Entwurf (draft) → Teams und Wertungen festlegen → starten (active) →
Ergebnisse eintragen → abschließen (finished, Punkte werden gespeichert).
"""
import json
from typing import Literal

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field

from database import get_conn
from wettkampf_logik import (
    SPIELWERTUNGEN, WERTUNG_ARTEN, ko_plan, runden, statistik, vergebe_punkte,
)

router = APIRouter(prefix="/wettkampf", tags=["wettkampf"])


class Wertung(BaseModel):
    art: str
    punkte: list[int]  # Punkte für Platz 1..n
    trost: int = 0     # alle anderen in der Rangliste


class WettkampfIn(BaseModel):
    title: str = Field(min_length=1)
    description: str | None = None
    type: Literal["knockout", "round_robin", "pairing"]
    scoring_system: Literal["soccer", "classic", "tennis", "custom"] = "soccer"
    win_points: int = 3
    draw_points: int = 1
    loss_points: int = 0
    wertungen: list[Wertung]


class TeamIn(BaseModel):
    name: str = Field(min_length=1)
    klasse: str | None = None
    gender: Literal["m", "f"] | None = None


class TeamUpdate(BaseModel):
    id: int
    gruppe: str | None = None
    gender: Literal["m", "f"] | None = None


class ErgebnisIn(BaseModel):
    winner_id: int | None = None
    is_draw: bool = False
    score_p1: str | None = None
    score_p2: str | None = None


class MatchIn(BaseModel):
    round_number: int
    p1_id: int
    p2_id: int


class AutoPaarungIn(BaseModel):
    gruppe: str | None = None


class AbschlussIn(BaseModel):
    punkte: dict[int, int] | None = None  # Team-Id → Punkte von Hand


# ---------------------------------------------------------------------------
# Hilfen
# ---------------------------------------------------------------------------

def _lade(conn, wid: int, *status: str) -> dict:
    """Wettkampf mit Teams und Begegnungen; 409, wenn er nicht in ``status`` ist."""
    w = conn.execute("SELECT * FROM wettkampf WHERE id = %s", (wid,)).fetchone()
    if not w:
        raise HTTPException(404, "Wettkampf nicht gefunden")
    if status and w["status"] not in status:
        raise HTTPException(409, "Das geht in diesem Stand des Wettkampfs nicht mehr")
    w["participants"] = conn.execute(
        "SELECT id, name, klasse, gruppe, gender FROM wettkampf_team WHERE wettkampf_id = %s ORDER BY id", (wid,)
    ).fetchall()
    w["matches"] = conn.execute(
        "SELECT * FROM wettkampf_match WHERE wettkampf_id = %s ORDER BY round_number, match_number, id", (wid,)
    ).fetchall()
    return w


def _pruefe_wertungen(wertungen: list[Wertung]) -> str:
    """Prüft die Wertungen und gibt sie als JSON zum Speichern zurück."""
    if not wertungen:
        raise HTTPException(400, "Mindestens eine Wertung wählen")
    if len({x.art for x in wertungen}) != len(wertungen):
        raise HTTPException(400, "Jede Wertung nur einmal")
    for x in wertungen:
        if x.art not in WERTUNG_ARTEN:
            raise HTTPException(400, f"Ungültige Wertung: {x.art}")
        if not x.punkte or min(x.punkte) < 0 or x.trost < 0:
            raise HTTPException(400, f"{WERTUNG_ARTEN[x.art]}: Punkte fehlen oder sind negativ")
    return json.dumps([x.model_dump() for x in wertungen])


def _neue_matches(conn, wid: int, matches: list[dict]):
    conn.executemany(
        "INSERT INTO wettkampf_match(wettkampf_id, round_number, match_number, p1_id, p2_id, winner_id) "
        "VALUES (%s, %s, %s, %s, %s, %s)",
        [(wid, m["round_number"], m["match_number"], m["p1_id"], m["p2_id"], m.get("winner_id")) for m in matches],
    )


# ---------------------------------------------------------------------------
# Wettkampf
# ---------------------------------------------------------------------------

@router.get("")
def list_wettkampf():
    with get_conn() as conn:
        return conn.execute("""
            SELECT w.id, w.title, w.type, w.status,
                   (SELECT COUNT(*) FROM wettkampf_team t WHERE t.wettkampf_id = w.id) AS teams
            FROM wettkampf w ORDER BY w.id DESC
        """).fetchall()


@router.post("")
def create_wettkampf(body: WettkampfIn):
    sieg, remis, niederlage = SPIELWERTUNGEN.get(
        body.scoring_system, (body.win_points, body.draw_points, body.loss_points))
    with get_conn() as conn:
        return conn.execute(
            "INSERT INTO wettkampf(title, description, type, win_points, draw_points, loss_points, wertungen) "
            "VALUES (%s, %s, %s, %s, %s, %s, CAST(%s AS JSONB)) RETURNING id",
            (body.title, body.description, body.type, sieg, remis, niederlage, _pruefe_wertungen(body.wertungen)),
        ).fetchone()


@router.get("/{wid}")
def get_wettkampf(wid: int):
    with get_conn() as conn:
        w = _lade(conn, wid)
    return {**w, "stats": statistik(w)}


@router.delete("/{wid}")
def delete_wettkampf(wid: int):
    with get_conn() as conn:
        conn.execute("DELETE FROM wettkampf WHERE id = %s", (wid,))
    return {"ok": True}


@router.put("/{wid}/wertungen")
def set_wertungen(wid: int, body: list[Wertung]):
    with get_conn() as conn:
        _lade(conn, wid, "draft")
        conn.execute("UPDATE wettkampf SET wertungen = CAST(%s AS JSONB) WHERE id = %s",
                     (_pruefe_wertungen(body), wid))
    return {"ok": True}


# ---------------------------------------------------------------------------
# Teams
# ---------------------------------------------------------------------------

@router.post("/{wid}/teams")
def add_teams(wid: int, body: list[TeamIn]):
    """Legt Teams an; schon vorhandene Namen werden übersprungen."""
    with get_conn() as conn:
        vorhanden = {p["name"] for p in _lade(conn, wid, "draft")["participants"]}
        neu = {t.name: t for t in body if t.name not in vorhanden}
        conn.executemany(
            "INSERT INTO wettkampf_team(wettkampf_id, name, klasse, gender) VALUES (%s, %s, %s, %s)",
            [(wid, t.name, t.klasse, t.gender) for t in neu.values()],
        )
    return {"added": len(neu)}


@router.patch("/{wid}/teams")
def update_teams(wid: int, body: list[TeamUpdate]):
    """Ändert Gruppe und/oder Geschlecht mehrerer Teams; fehlende Felder bleiben."""
    with get_conn() as conn:
        _lade(conn, wid, "draft")
        for team in body:
            for feld in team.model_fields_set - {"id"}:  # nur "gruppe" und "gender" möglich
                conn.execute(f"UPDATE wettkampf_team SET {feld} = %s WHERE id = %s AND wettkampf_id = %s",
                             (getattr(team, feld) or None, team.id, wid))
    return {"ok": True}


@router.delete("/{wid}/teams/{tid}")
def delete_team(wid: int, tid: int):
    with get_conn() as conn:
        _lade(conn, wid, "draft")
        conn.execute("DELETE FROM wettkampf_team WHERE id = %s AND wettkampf_id = %s", (tid, wid))
    return {"ok": True}


# ---------------------------------------------------------------------------
# Spielbetrieb
# ---------------------------------------------------------------------------

@router.post("/{wid}/start")
def start_wettkampf(wid: int):
    with get_conn() as conn:
        w = _lade(conn, wid, "draft")
        ids = [p["id"] for p in w["participants"]]
        if len(ids) < 2:
            raise HTTPException(400, "Mindestens 2 Teams benötigt")
        if w["type"] == "knockout":
            _neue_matches(conn, wid, ko_plan(ids))
        elif w["type"] == "round_robin":
            _neue_matches(conn, wid, [
                {"round_number": r, "match_number": nr, "p1_id": a, "p2_id": b}
                for r, paare in enumerate(runden(ids)) for nr, (a, b) in enumerate(paare)
            ])
        conn.execute("UPDATE wettkampf SET status = 'active' WHERE id = %s", (wid,))
    return {"ok": True}


@router.put("/{wid}/matches/{mid}/result")
def set_result(wid: int, mid: int, body: ErgebnisIn):
    with get_conn() as conn:
        w = _lade(conn, wid, "active")
        m = next((m for m in w["matches"] if m["id"] == mid), None)
        if not m:
            raise HTTPException(404, "Begegnung nicht gefunden")
        teams = (m["p1_id"], m["p2_id"])
        if None in teams:
            raise HTTPException(409, "Die Begegnung steht noch nicht fest")
        if body.is_draw and w["type"] == "knockout":
            raise HTTPException(400, "Im K.O.-System braucht jede Begegnung einen Sieger")
        if not body.is_draw and body.winner_id not in teams:
            raise HTTPException(400, "Der Sieger muss eines der beiden Teams sein")

        sieger = None if body.is_draw else body.winner_id
        conn.execute(
            "UPDATE wettkampf_match SET winner_id = %s, is_draw = %s, score_p1 = %s, score_p2 = %s WHERE id = %s",
            (sieger, body.is_draw, body.score_p1, body.score_p2, mid),
        )

        if w["type"] == "knockout" and sieger != m["winner_id"]:
            folge = next((f for f in w["matches"] if f["round_number"] == m["round_number"] + 1
                          and f["match_number"] == m["match_number"] // 2), None)
            if folge:
                if folge["winner_id"]:
                    raise HTTPException(409, "Die nächste Runde ist schon gespielt, der Sieger steht fest")
                platz = "p1_id" if m["match_number"] % 2 == 0 else "p2_id"
                conn.execute(f"UPDATE wettkampf_match SET {platz} = %s WHERE id = %s", (sieger, folge["id"]))
    return {"ok": True}


@router.post("/{wid}/matches")
def add_match(wid: int, body: MatchIn):
    with get_conn() as conn:
        w = _lade(conn, wid, "active")
        if w["type"] != "pairing":
            raise HTTPException(409, "Eigene Begegnungen gibt es nur im Paarungsturnier")
        ids = {p["id"] for p in w["participants"]}
        if body.p1_id == body.p2_id or not {body.p1_id, body.p2_id} <= ids:
            raise HTTPException(400, "Zwei verschiedene Teams wählen")
        nr = sum(m["round_number"] == body.round_number for m in w["matches"])
        _neue_matches(conn, wid, [{**body.model_dump(), "match_number": nr}])
    return {"ok": True}


@router.delete("/{wid}/matches/{mid}")
def delete_match(wid: int, mid: int):
    with get_conn() as conn:
        if _lade(conn, wid, "active")["type"] != "pairing":
            raise HTTPException(409, "Begegnungen lassen sich nur im Paarungsturnier löschen")
        conn.execute("DELETE FROM wettkampf_match WHERE id = %s AND wettkampf_id = %s", (mid, wid))
    return {"ok": True}


@router.post("/{wid}/auto-pair")
def auto_pair(wid: int, body: AutoPaarungIn):
    """Jeder gegen jeden innerhalb einer Gruppe; schon angesetzte Paare bleiben."""
    with get_conn() as conn:
        w = _lade(conn, wid, "active")
        if w["type"] != "pairing":
            raise HTTPException(409, "Auto-Paarung gibt es nur im Paarungsturnier")
        ids = [p["id"] for p in w["participants"] if p["gruppe"] == body.gruppe]
        if len(ids) < 2:
            raise HTTPException(400, "Mindestens 2 Teams in der Gruppe benötigt")
        angesetzt = {frozenset((m["p1_id"], m["p2_id"])) for m in w["matches"]}
        start = max((m["round_number"] for m in w["matches"]), default=-1) + 1
        offen = [[p for p in paare if frozenset(p) not in angesetzt] for paare in runden(ids)]
        _neue_matches(conn, wid, [
            {"round_number": start + r, "match_number": nr, "p1_id": a, "p2_id": b}
            for r, paare in enumerate(filter(None, offen)) for nr, (a, b) in enumerate(paare)
        ])
    return {"ok": True}


@router.post("/{wid}/finish")
def finish_wettkampf(wid: int, body: AbschlussIn):
    with get_conn() as conn:
        w = _lade(conn, wid, "active")
        offen = sum(not m["winner_id"] and not m["is_draw"] for m in w["matches"])
        if offen and w["type"] != "pairing":
            raise HTTPException(409, f"Noch {offen} offene Begegnung(en)")
        conn.execute("UPDATE wettkampf SET status = 'finished', result = CAST(%s AS JSONB) WHERE id = %s",
                     (json.dumps(vergebe_punkte(w, body.punkte)), wid))
    return {"ok": True}
