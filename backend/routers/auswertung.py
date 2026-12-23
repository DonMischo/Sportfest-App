from fastapi import APIRouter
from database import get_conn

router = APIRouter(prefix="/auswertung", tags=["auswertung"])

TOP_N = 3


def _top_n(rows: list[dict], n: int = TOP_N) -> list[dict]:
    seen = set()
    result = []
    for row in rows:
        sid = row["student_id"]
        if sid not in seen:
            seen.add(sid)
            result.append(row)
        if len(result) >= n:
            break
    return result


@router.get("/gesamt")
def gesamt_auswertung(alle: bool = False):
    """
    Top 3 per Jahrgang per Geschlecht, ranked by total points across all
    enabled disciplines.
    alle=true  → every student with results instead of the top 3
    """
    with get_conn() as conn:
        rows = conn.execute("""
            SELECT
                s.id          AS student_id,
                s.nachname,
                s.vorname,
                s.klasse,
                s.jahrgang,
                s.geschlecht,
                s.nummer,
                SUM(r.points) AS gesamt_punkte
            FROM students s
            JOIN results r ON r.student_id = s.id
            JOIN disciplines d ON d.id = r.discipline_id AND d.enabled = 1
            WHERE r.points IS NOT NULL
            GROUP BY s.id
            ORDER BY s.jahrgang, s.geschlecht, gesamt_punkte DESC
        """).fetchall()

    rows = [dict(r) for r in rows]

    # Group by (jahrgang, geschlecht) → top 3
    result: dict[str, dict] = {}
    for row in rows:
        key = f"{row['jahrgang']}-{row['geschlecht']}"
        result.setdefault(key, {"jahrgang": row["jahrgang"], "geschlecht": row["geschlecht"], "students": []})
        if alle or len(result[key]["students"]) < TOP_N:
            result[key]["students"].append(row)

    return sorted(result.values(), key=lambda x: (x["jahrgang"], x["geschlecht"]))


@router.get("/disziplin")
def disziplin_auswertung(overall: bool = False):
    """
    Top 3 per discipline per Geschlecht.
    overall=false  → grouped by Jahrgang (default)
    overall=true   → across all Jahrgänge combined
    """
    with get_conn() as conn:
        rows = conn.execute("""
            SELECT
                r.discipline_id,
                d.name         AS discipline_name,
                s.id           AS student_id,
                s.nachname,
                s.vorname,
                s.klasse,
                s.jahrgang,
                s.geschlecht,
                s.nummer,
                r.value,
                r.points
            FROM results r
            JOIN students s ON s.id = r.student_id
            JOIN disciplines d ON d.id = r.discipline_id AND d.enabled = 1
            WHERE r.points IS NOT NULL
            ORDER BY r.discipline_id, s.geschlecht, r.points DESC
        """).fetchall()

    rows = [dict(r) for r in rows]

    result: dict[str, dict] = {}
    for row in rows:
        key = (
            f"{row['discipline_id']}-{row['geschlecht']}"
            if overall
            else f"{row['discipline_id']}-{row['jahrgang']}-{row['geschlecht']}"
        )
        result.setdefault(key, {
            "discipline_id":   row["discipline_id"],
            "discipline_name": row["discipline_name"],
            "jahrgang":        None if overall else row["jahrgang"],
            "geschlecht":      row["geschlecht"],
            "students":        [],
        })
        if len(result[key]["students"]) < TOP_N:
            result[key]["students"].append(row)

    return sorted(
        result.values(),
        key=lambda x: (x["discipline_id"], x["geschlecht"])
        if overall
        else (x["discipline_id"], x["jahrgang"], x["geschlecht"]),
    )


PRIOR_STRENGTH = 10


def klassen_wertung(rows: list[dict]) -> list[dict]:
    """
    Class ranking per Jahrgang (same formula as TT - Teaching Tools).
    Each class total is pulled towards the average class total, small classes
    more than large ones (Bayesian shrinkage), then divided by 10.
    """
    if not rows:
        return []
    mittel = sum(r["summe"] for r in rows) / len(rows)
    result = []
    for r in rows:
        n = r["teilnehmer"]
        bereinigt = (n * r["summe"] + PRIOR_STRENGTH * mittel) / (n + PRIOR_STRENGTH)
        result.append({**r, "wertung": round(bereinigt / 10)})
    for r in result:
        r["platz"] = 1 + sum(x["jahrgang"] == r["jahrgang"] and x["wertung"] > r["wertung"] for x in result)
    return sorted(result, key=lambda r: (r["jahrgang"], r["platz"], r["klasse"]))


@router.get("/klassen")
def klassen_auswertung():
    """Class ranking over all enabled disciplines; classes without points are left out."""
    with get_conn() as conn:
        rows = conn.execute("""
            SELECT
                s.klasse,
                s.jahrgang,
                COUNT(DISTINCT s.id) AS teilnehmer,
                SUM(r.points)        AS summe
            FROM students s
            LEFT JOIN (
                results r JOIN disciplines d ON d.id = r.discipline_id AND d.enabled = 1
            ) ON r.student_id = s.id
            GROUP BY s.klasse, s.jahrgang
            HAVING SUM(r.points) > 0
        """).fetchall()
    return klassen_wertung(rows)
