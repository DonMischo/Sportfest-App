import { useState } from "react";
import { api } from "../../api.js";
import { ConfirmButton, gruppenVon } from "./gemeinsam.jsx";
import WertungenEditor from "./WertungenEditor.jsx";

const VARIANTEN = [
  { gender: null, suffix: "",   label: "Gesamt" },
  { gender: "m",  suffix: " ♂", label: "♂" },
  { gender: "f",  suffix: " ♀", label: "♀" },
];

function TeamsWaehlen({ teams, klassen, onAdd }) {
  const [auswahl, setAuswahl] = useState([]); // Teamnamen
  const [eigene, setEigene]   = useState("");

  const vorhanden = new Set(teams.map((t) => t.name));
  const angebot = klassen.flatMap((klasse) =>
    VARIANTEN.map((v) => ({ name: klasse + v.suffix, klasse, gender: v.gender })));
  angebot.push({ name: "Lehrerteam", klasse: null, gender: null });

  const umschalten = (namen, an) =>
    setAuswahl((alt) => (an ? [...new Set([...alt, ...namen])] : alt.filter((n) => !namen.includes(n))));

  const chip = (name, label) => {
    const on = auswahl.includes(name);
    return (
      <button key={name} type="button" className={`chip ${on ? "on" : ""}`} disabled={vorhanden.has(name)}
        aria-pressed={on} aria-label={name} onClick={() => umschalten([name], !on)}>
        {vorhanden.has(name) ? "✓ " : ""}{label}
      </button>
    );
  };

  const hinzufuegen = async () => {
    const frei = eigene.split(";").map((n) => n.trim()).filter(Boolean).map((name) => ({ name }));
    if (await onAdd([...angebot.filter((t) => auswahl.includes(t.name)), ...frei])) {
      setAuswahl([]);
      setEigene("");
    }
  };

  return (
    <div className="card stack">
      <div className="section-title" style={{ marginBottom: 0 }}>Teams hinzufügen</div>
      {klassen.length === 0 && (
        <div className="hint">Klassen erscheinen hier, sobald unter »Setup« eine Schülerliste importiert ist.</div>
      )}
      {klassen.length > 0 && (
        <div className="row">
          <span className="hint">Alle Klassen:</span>
          {VARIANTEN.map((v) => {
            const namen = klassen.map((k) => k + v.suffix).filter((n) => !vorhanden.has(n));
            const alle = namen.length > 0 && namen.every((n) => auswahl.includes(n));
            return (
              <button key={v.label} type="button" className={`chip ${alle ? "on" : ""}`} disabled={!namen.length}
                onClick={() => umschalten(namen, !alle)}>
                {v.label}
              </button>
            );
          })}
        </div>
      )}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(220px, 1fr))", gap: 8 }}>
        {klassen.map((k) => (
          <div key={k} className="row">
            <strong style={{ width: 40 }}>{k}</strong>
            {VARIANTEN.map((v) => chip(k + v.suffix, v.label))}
          </div>
        ))}
      </div>
      <div className="row">{chip("Lehrerteam", "👩‍🏫 Lehrerteam")}</div>
      <label>
        <span className="field-label">Eigene Teams <span className="hint">(mehrere mit Semikolon trennen)</span></span>
        <input type="text" value={eigene} placeholder="z. B. Die Adler; Die Falken"
          onChange={(e) => setEigene(e.target.value)} onKeyDown={(e) => e.key === "Enter" && hinzufuegen()} />
      </label>
      <div>
        <button className="btn btn-primary" onClick={hinzufuegen} disabled={!auswahl.length && !eigene.trim()}>
          Hinzufügen{auswahl.length > 0 && ` (${auswahl.length})`}
        </button>
      </div>
    </div>
  );
}

function TeamListe({ teams, onUpdate, onDelete }) {
  const [markiert, setMarkiert] = useState([]); // Team-Ids
  const [gruppe, setGruppe]     = useState("");

  const stufe = (t) => (t.klasse ?? t.name).match(/\d+/)?.[0];
  const nachStufe = (mitGeschlecht) =>
    onUpdate(teams.filter(stufe).map((t) => ({
      id: t.id,
      gruppe: `Stufe ${stufe(t)}${mitGeschlecht && t.gender ? (t.gender === "m" ? " ♂" : " ♀") : ""}`,
    })));

  const zuweisen = async () => {
    const ids = markiert.filter((id) => teams.some((t) => t.id === id));
    if (await onUpdate(ids.map((id) => ({ id, gruppe: gruppe.trim() })))) setMarkiert([]);
  };

  return (
    <div className="card stack">
      <div className="section-title" style={{ marginBottom: 0 }}>Teams ({teams.length}) und Gruppen</div>
      <div className="row">
        <span className="hint">Gruppen bilden:</span>
        <button className="chip" onClick={() => nachStufe(false)}>nach Klassenstufe</button>
        <button className="chip" onClick={() => nachStufe(true)}>nach Klassenstufe und ♂/♀</button>
        <input type="text" style={{ width: 170 }} placeholder="Gruppe für markierte" value={gruppe}
          onChange={(e) => setGruppe(e.target.value)} />
        <button className="btn btn-outline" onClick={zuweisen} disabled={!markiert.length || !gruppe.trim()}>Zuweisen</button>
      </div>
      <datalist id="wk-gruppen">
        {gruppenVon(teams).filter(Boolean).map((g) => <option key={g} value={g} />)}
      </datalist>
      <table>
        <thead><tr><th style={{ width: 30 }} /><th>Name</th><th>♂/♀</th><th>Gruppe</th><th /></tr></thead>
        <tbody>
          {teams.map((t) => (
            <tr key={t.id}>
              <td>
                <input type="checkbox" aria-label={`${t.name} markieren`} checked={markiert.includes(t.id)}
                  onChange={(e) => setMarkiert(e.target.checked ? [...markiert, t.id] : markiert.filter((id) => id !== t.id))} />
              </td>
              <td><strong>{t.name}</strong></td>
              <td>
                <div className="row">
                  {[["m", "♂"], ["f", "♀"]].map(([g, zeichen]) => (
                    <button key={g} className={`chip ${t.gender === g ? "on" : ""}`} aria-pressed={t.gender === g}
                      onClick={() => onUpdate([{ id: t.id, gender: t.gender === g ? null : g }])}>{zeichen}</button>
                  ))}
                </div>
              </td>
              <td>
                <input key={t.gruppe} type="text" list="wk-gruppen" style={{ width: 170 }} defaultValue={t.gruppe ?? ""}
                  placeholder="keine" aria-label={`Gruppe von ${t.name}`}
                  onKeyDown={(e) => e.key === "Enter" && e.target.blur()}
                  onBlur={(e) => {
                    const neu = e.target.value.trim();
                    if (neu !== (t.gruppe ?? "")) onUpdate([{ id: t.id, gruppe: neu }]);
                  }} />
              </td>
              <td style={{ textAlign: "right" }}>
                <button className="btn-link" onClick={() => onDelete(t.id)}>Entfernen</button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function Entwurf({ w, klassen, tue }) {
  const [wertungen, setWertungen]     = useState(w.wertungen);
  const [gespeichert, setGespeichert] = useState(true);
  const teams = w.participants;

  const speichern = async () => {
    if (await tue(() => api.setWertungen(w.id, wertungen))) setGespeichert(true);
  };

  const starten = () => tue(async () => {
    if (!gespeichert) await api.setWertungen(w.id, wertungen);
    await api.startWettkampf(w.id);
  });

  return (
    <div className="stack">
      <TeamsWaehlen teams={teams} klassen={klassen} onAdd={(neue) => tue(() => api.addTeams(w.id, neue))} />
      {teams.length > 0 && (
        <TeamListe teams={teams} onUpdate={(t) => tue(() => api.updateTeams(w.id, t))}
          onDelete={(id) => tue(() => api.deleteTeam(w.id, id))} />
      )}
      <div className="card stack">
        <WertungenEditor value={wertungen} teams={teams}
          onChange={(neu) => { setWertungen(neu); setGespeichert(false); }} />
        <div>
          <button className="btn btn-outline" onClick={speichern} disabled={gespeichert}>
            {gespeichert ? "Wertungen gespeichert ✓" : "Wertungen speichern"}
          </button>
        </div>
      </div>
      <div className="row">
        <ConfirmButton className="btn btn-primary" onConfirm={starten} disabled={teams.length < 2}
          frage="Jetzt starten? Teams und Wertungen stehen dann fest.">
          Turnier starten →
        </ConfirmButton>
        {teams.length < 2 && <span className="hint">Mindestens 2 Teams nötig.</span>}
      </div>
    </div>
  );
}
