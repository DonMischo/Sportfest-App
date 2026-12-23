import { useState } from "react";
import { ConfirmButton, gruppenVon } from "./gemeinsam.jsx";
import Tabelle, { nachKlasse } from "./Tabelle.jsx";

const fertig = (m) => m.winner_id !== null || m.is_draw;
const RUNDEN = ["Finale", "Halbfinale", "Viertelfinale", "Achtelfinale", "Sechzehntelfinale"];

/** Begegnungen nach Rundennummer: [[nummer, matches], …] */
function nachRunden(matches) {
  const nummern = [...new Set(matches.map((m) => m.round_number))];
  return nummern.map((r) => [r, matches.filter((m) => m.round_number === r)]);
}

function Baum({ matches, name, onSelect }) {
  const runden = nachRunden(matches);
  return (
    <div className="card bracket">
      {runden.map(([r, spiele]) => (
        <div key={r} className="bracket-runde">
          <div className="section-title">{RUNDEN[runden.length - 1 - r] ?? `Runde ${r + 1}`}</div>
          <div className="bracket-spiele">
            {spiele.map((m) => {
              const spielbar = onSelect && m.p1_id && m.p2_id;
              const slot = (id, tore) => (
                <div className={id && id === m.winner_id ? "sieger" : undefined}>
                  <span>{id ? name(id) : <span className="hint">{r === 0 ? "Freilos" : "offen"}</span>}</span>
                  <span>{tore}</span>
                </div>
              );
              return (
                <div key={m.id} role={spielbar ? "button" : undefined}
                  className={`bracket-match ${spielbar ? "klick" : ""} ${spielbar && !fertig(m) ? "offen" : ""}`}
                  onClick={spielbar ? () => onSelect(m) : undefined}>
                  {slot(m.p1_id, m.score_p1)}
                  {slot(m.p2_id, m.score_p2)}
                </div>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}

function Zeile({ m, name, onSelect, onDelete }) {
  const team = (id) => <span className={`team ${id === m.winner_id ? "sieger" : ""}`}>{name(id)}</span>;
  return (
    <div className={`match ${onSelect ? "klick" : ""} ${onSelect && !fertig(m) ? "offen" : ""}`}
      role={onSelect ? "button" : undefined} onClick={onSelect ? () => onSelect(m) : undefined}>
      {team(m.p1_id)}
      <span className="stand">
        {m.score_p1 || m.score_p2 ? `${m.score_p1 || "–"} : ${m.score_p2 || "–"}` : m.is_draw ? "unentsch." : fertig(m) ? "✓" : "vs"}
      </span>
      {team(m.p2_id)}
      {onDelete && <ConfirmButton onConfirm={() => onDelete(m.id)} frage="Wirklich?" title="Begegnung löschen">🗑</ConfirmButton>}
    </div>
  );
}

function Runden({ matches, ...rest }) {
  return nachRunden(matches).map(([r, spiele], i) => (
    <div key={r}>
      <div className="hint" style={{ margin: "8px 0 5px" }}>Runde {i + 1}</div>
      {spiele.map((m) => <Zeile key={m.id} m={m} {...rest} />)}
    </div>
  ));
}

function NeueBegegnung({ teams, matches, neueRunde, onAdd }) {
  const [p1, setP1]       = useState("");
  const [p2, setP2]       = useState("");
  const [runde, setRunde] = useState("neu");
  const auswahl = (wert, setze, ohne, text) => (
    <select value={wert} onChange={(e) => setze(e.target.value)} aria-label={text}>
      <option value="">{text}</option>
      {teams.filter((t) => String(t.id) !== ohne).map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
    </select>
  );
  const anlegen = async () => {
    if (await onAdd({ round_number: runde === "neu" ? neueRunde : Number(runde), p1_id: Number(p1), p2_id: Number(p2) })) {
      setP1("");
      setP2("");
    }
  };
  return (
    <div className="row" style={{ marginTop: 10 }}>
      {auswahl(p1, setP1, p2, "Team 1")}
      <span className="hint">gegen</span>
      {auswahl(p2, setP2, p1, "Team 2")}
      <select value={runde} onChange={(e) => setRunde(e.target.value)} aria-label="Runde">
        {nachRunden(matches).map(([r], i) => <option key={r} value={r}>in Runde {i + 1}</option>)}
        <option value="neu">in neuer Runde</option>
      </select>
      <button className="btn btn-outline" onClick={anlegen} disabled={!p1 || !p2}>+ Paarung</button>
    </div>
  );
}

function Paarungen({ w, name, onSelect, onAdd, onDelete, onAutoPair }) {
  const teams = w.participants;
  const gruppe = Object.fromEntries(teams.map((t) => [t.id, t.gruppe]));
  const gruppen = gruppenVon(teams);
  const neueRunde = Math.max(-1, ...w.matches.map((m) => m.round_number)) + 1;
  const quer = w.matches.filter((m) => gruppe[m.p1_id] !== gruppe[m.p2_id]);

  const abschnitte = gruppen.map((g) => ({
    key: g ?? "", titel: g ?? (gruppen.length > 1 ? "Ohne Gruppe" : "Begegnungen"), gruppe: g,
    teams: teams.filter((t) => t.gruppe === g),
    matches: w.matches.filter((m) => gruppe[m.p1_id] === g && gruppe[m.p2_id] === g),
  }));
  if (gruppen.length > 1 && (onAdd || quer.length)) {
    abschnitte.push({ key: "quer", titel: "Gruppenübergreifend", teams, matches: quer, quer: true });
  }

  return abschnitte.map((a) => (
    <details key={a.key} className="card" open>
      <summary className="klick">
        <strong>{a.titel}</strong>{" "}
        <span className="hint">
          {a.quer ? "" : `${a.teams.length} Teams · `}{a.matches.filter(fertig).length}/{a.matches.length} gespielt
        </span>
      </summary>
      {onAutoPair && !a.quer && a.matches.length === 0 && a.teams.length >= 2 && (
        <button className="btn btn-outline" style={{ marginTop: 10 }} onClick={() => onAutoPair(a.gruppe)}>
          ⚡ Jeder gegen Jeden ansetzen
        </button>
      )}
      <Runden matches={a.matches} name={name} onSelect={onSelect} onDelete={onDelete} />
      {onAdd && a.teams.length >= 2 && (
        <NeueBegegnung teams={a.teams} matches={a.matches} neueRunde={neueRunde} onAdd={onAdd} />
      )}
      {!a.quer && gruppen.length > 1 && a.matches.some(fertig) && (
        <div style={{ marginTop: 14 }}>
          <Tabelle teams={a.teams.map((t) => ({ ...t, gruppe: null }))} stats={w.stats} />
        </div>
      )}
    </details>
  ));
}

export function Zwischenstand({ w }) {
  const [zusammen, setZusammen] = useState(false);
  const klassen = nachKlasse(w.participants, w.stats);
  return (
    <div className="card">
      <div className="row" style={{ justifyContent: "space-between", marginBottom: 12 }}>
        <div className="section-title" style={{ marginBottom: 0 }}>Tabelle</div>
        {klassen && (
          <button className={`chip ${zusammen ? "on" : ""}`} aria-pressed={zusammen} onClick={() => setZusammen(!zusammen)}>
            ♂ + ♀ je Klasse zusammenfassen
          </button>
        )}
      </div>
      {zusammen && klassen ? <Tabelle {...klassen} /> : <Tabelle teams={w.participants} stats={w.stats} />}
    </div>
  );
}

/** Alle Begegnungen eines Wettkampfs; ohne die on…-Funktionen nur zum Ansehen. */
export default function Begegnungen({ w, ...aktionen }) {
  const namen = Object.fromEntries(w.participants.map((t) => [t.id, t.name]));
  const name = (id) => namen[id];
  if (w.type === "knockout") return <Baum matches={w.matches} name={name} onSelect={aktionen.onSelect} />;
  if (w.type === "pairing") return <Paarungen w={w} name={name} {...aktionen} />;
  return <div className="card"><Runden matches={w.matches} name={name} onSelect={aktionen.onSelect} /></div>;
}
