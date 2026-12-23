import { useState } from "react";
import { api } from "../../api.js";
import { TYP } from "./gemeinsam.jsx";
import WertungenEditor, { neueWertung } from "./WertungenEditor.jsx";

const SPIELWERTUNGEN = [
  { key: "soccer",  label: "⚽ Fußball",   desc: "Sieg 3 · Unentschieden 1 · Niederlage 0" },
  { key: "classic", label: "🏅 Klassisch", desc: "Sieg 2 · Unentschieden 1 · Niederlage 0" },
  { key: "tennis",  label: "🎾 Tennis",    desc: "Sieg 1 · kein Unentschieden" },
  { key: "custom",  label: "⚙️ Eigene",    desc: "Punkte selbst festlegen" },
];

function Tile({ on, onClick, label, desc }) {
  return (
    <button type="button" className={`tile ${on ? "on" : ""}`} aria-pressed={on} onClick={onClick}>
      <strong>{label}</strong><span className="hint">{desc}</span>
    </button>
  );
}

export default function Neu({ onSeite }) {
  const [title, setTitle]             = useState("");
  const [description, setDescription] = useState("");
  const [type, setType]               = useState("knockout");
  const [scoring, setScoring]         = useState("soccer");
  const [eigene, setEigene]           = useState({ win_points: 3, draw_points: 1, loss_points: 0 });
  const [wertungen, setWertungen]     = useState([neueWertung("gesamt")]);
  const [error, setError]             = useState(null);
  const [saving, setSaving]           = useState(false);

  const anlegen = async () => {
    if (!title.trim()) return setError("Bitte einen Titel eingeben");
    setSaving(true);
    setError(null);
    try {
      const { id } = await api.createWettkampf({
        title: title.trim(), description: description.trim() || null,
        type, scoring_system: scoring, ...eigene, wertungen,
      });
      onSeite(id);
    } catch (e) {
      setError(e.message);
      setSaving(false);
    }
  };

  return (
    <div style={{ maxWidth: 860 }}>
      <button className="btn-link" onClick={() => onSeite(undefined)}>← Wettkämpfe</button>
      <div className="page-title">Neuer Wettkampf</div>
      <div className="stack">
        <div className="card stack">
          <label>
            <span className="field-label">Titel</span>
            <input type="text" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="z. B. Völkerball Klasse 5–7" autoFocus />
          </label>
          <label>
            <span className="field-label">Beschreibung (optional)</span>
            <input type="text" value={description} onChange={(e) => setDescription(e.target.value)} />
          </label>
          <div>
            <span className="field-label">Art</span>
            <div className="tiles">
              {Object.entries(TYP).map(([key, t]) => (
                <Tile key={key} on={type === key} onClick={() => setType(key)} label={t.label} desc={t.desc} />
              ))}
            </div>
          </div>
        </div>

        {type !== "knockout" && (
          <div className="card stack">
            <div>
              <span className="field-label">Punkte je Spiel</span>
              <div className="tiles">
                {SPIELWERTUNGEN.map((s) => (
                  <Tile key={s.key} on={scoring === s.key} onClick={() => setScoring(s.key)} label={s.label} desc={s.desc} />
                ))}
              </div>
            </div>
            {scoring === "custom" && (
              <div className="row">
                {[["win_points", "Sieg"], ["draw_points", "Unentschieden"], ["loss_points", "Niederlage"]].map(([key, label]) => (
                  <label key={key} className="row hint">
                    {label}
                    <input type="number" min={0} className="num" value={eigene[key]}
                      onChange={(e) => setEigene({ ...eigene, [key]: Number(e.target.value) })} />
                  </label>
                ))}
              </div>
            )}
          </div>
        )}

        <div className="card">
          <WertungenEditor value={wertungen} onChange={setWertungen} />
        </div>

        {error && <div className="alert alert-error" style={{ marginBottom: 0 }}>{error}</div>}
        <div>
          <button className="btn btn-primary" onClick={anlegen} disabled={saving}>Anlegen und Teams wählen →</button>
        </div>
      </div>
    </div>
  );
}
