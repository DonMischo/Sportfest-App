import { useState, useEffect, useCallback } from "react";
import { api } from "../../api.js";
import Begegnungen, { Zwischenstand } from "./Begegnungen.jsx";
import Endstand from "./Endstand.jsx";
import Entwurf from "./Entwurf.jsx";
import { ConfirmButton, StatusBadge, TYP } from "./gemeinsam.jsx";

function ErgebnisModal({ w, match, onSave, onClose }) {
  const [sieger, setSieger] = useState(match.is_draw ? "remis" : match.winner_id);
  const [s1, setS1]         = useState(match.score_p1 ?? "");
  const [s2, setS2]         = useState(match.score_p2 ?? "");
  const teams = [match.p1_id, match.p2_id].map((id) => w.participants.find((t) => t.id === id));
  const wahl = teams.map((t) => ({ wert: t.id, text: `🏆 ${t.name} gewinnt` }));
  if (w.type !== "knockout" && w.draw_points > 0) wahl.push({ wert: "remis", text: "🤝 Unentschieden" });

  return (
    <div className="modal-bg" onClick={onClose}>
      <div className="card modal stack" role="dialog" aria-label="Ergebnis eintragen" onClick={(e) => e.stopPropagation()}>
        <strong>Ergebnis eintragen</strong>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
          {[[teams[0], s1, setS1], [teams[1], s2, setS2]].map(([t, wert, setze], i) => (
            <label key={t.id} className="hint">
              {t.name}
              <input type="text" value={wert} onChange={(e) => setze(e.target.value)} placeholder="Tore/Punkte" autoFocus={i === 0} />
            </label>
          ))}
        </div>
        {wahl.map((x) => (
          <button key={x.wert} className={`tile ${sieger === x.wert ? "on" : ""}`} aria-pressed={sieger === x.wert}
            onClick={() => setSieger(x.wert)}>
            {x.text}
          </button>
        ))}
        <div className="row" style={{ justifyContent: "flex-end" }}>
          <button className="btn btn-outline" onClick={onClose}>Abbrechen</button>
          <button className="btn btn-primary" disabled={!sieger}
            onClick={() => onSave({
              winner_id: sieger === "remis" ? null : sieger, is_draw: sieger === "remis",
              score_p1: s1.trim() || null, score_p2: s2.trim() || null,
            })}>
            Speichern
          </button>
        </div>
      </div>
    </div>
  );
}

function Abschluss({ w, offen, tue }) {
  const [vonHand, setVonHand] = useState(null); // Team-Id → Eingabe
  const abschliessen = (punkte) => tue(() => api.finishWettkampf(w.id, punkte));

  if (w.type !== "pairing" && offen > 0) {
    return <div className="hint">Noch {offen} Begegnung{offen === 1 ? "" : "en"} offen, danach lässt sich der Wettkampf abschließen.</div>;
  }
  const frage = offen > 0 ? `Noch ${offen} offen. Trotzdem abschließen?` : "Endgültig abschließen?";
  return (
    <div className="card stack">
      {vonHand && w.participants.map((t) => (
        <label key={t.id} className="row">
          <span style={{ width: 200 }}>{t.name}</span>
          <input type="number" min={0} className="num" placeholder="0" value={vonHand[t.id] ?? ""}
            onChange={(e) => setVonHand({ ...vonHand, [t.id]: e.target.value })} />
        </label>
      ))}
      <div className="row">
        <ConfirmButton className="btn btn-primary" frage={frage}
          onConfirm={() => abschliessen(vonHand && Object.fromEntries(
            w.participants.map((t) => [t.id, Math.round(Number(vonHand[t.id] ?? 0))])))}>
          {vonHand ? "Mit diesen Punkten abschließen 🏆" : "Abschließen und Punkte vergeben 🏆"}
        </ConfirmButton>
        {w.type === "pairing" && (
          <button className="btn btn-outline" onClick={() => setVonHand(vonHand ? null : {})}>
            {vonHand ? "Punkte doch berechnen" : "Punkte selbst eintragen …"}
          </button>
        )}
      </div>
    </div>
  );
}

function Spielbetrieb({ w, tue }) {
  const [match, setMatch] = useState(null);
  const gespielt = w.matches.filter((m) => m.p2_id === null && m.round_number === 0 ? false : m.winner_id || m.is_draw).length;
  const gesamt = w.matches.filter((m) => !(m.round_number === 0 && m.p2_id === null)).length;

  return (
    <div className="stack">
      {gesamt > 0 && (
        <div className="row">
          <div className="progress"><div style={{ width: `${(gespielt / gesamt) * 100}%` }} /></div>
          <span className="hint">{gespielt} / {gesamt} gespielt</span>
        </div>
      )}
      <Begegnungen w={w} onSelect={setMatch}
        onAdd={(m) => tue(() => api.addMatch(w.id, m))}
        onDelete={(id) => tue(() => api.deleteMatch(w.id, id))}
        onAutoPair={(gruppe) => tue(() => api.autoPair(w.id, gruppe))} />
      {w.type !== "knockout" && gespielt > 0 && <Zwischenstand w={w} />}
      <Abschluss w={w} offen={gesamt - gespielt} tue={tue} />
      {match && (
        <ErgebnisModal w={w} match={match} onClose={() => setMatch(null)}
          onSave={(ergebnis) => { setMatch(null); tue(() => api.setMatchResult(w.id, match.id, ergebnis)); }} />
      )}
    </div>
  );
}

export default function Detail({ id, klassen, onZurueck }) {
  const [w, setW]         = useState(null);
  const [error, setError] = useState(null);

  /** Führt eine Änderung aus und lädt neu; true, wenn alles geklappt hat. */
  const tue = useCallback(async (aktion) => {
    setError(null);
    try {
      await aktion?.();
      setW(await api.getWettkampf(id));
      return true;
    } catch (e) {
      setError(e.message);
      return false;
    }
  }, [id]);

  useEffect(() => { tue(); }, [tue]);

  return (
    <div>
      <button className="btn-link no-print" onClick={onZurueck}>← Wettkämpfe</button>
      {error && <div className="alert alert-error" style={{ marginTop: 10 }}>{error}</div>}
      {!w && !error && <div className="spinner" />}
      {w && (
        <>
          <div className="row" style={{ marginTop: 6 }}>
            <div className="page-title" style={{ marginBottom: 0 }}>{w.title}</div>
            <span className="no-print"><StatusBadge status={w.status} /></span>
          </div>
          <div className="hint" style={{ marginBottom: 18 }}>
            {TYP[w.type].label}{w.description && ` · ${w.description}`}
          </div>
          {w.status === "draft" && <Entwurf w={w} klassen={klassen} tue={tue} />}
          {w.status === "active" && <Spielbetrieb w={w} tue={tue} />}
          {w.status === "finished" && <Endstand w={w} />}
        </>
      )}
    </div>
  );
}
