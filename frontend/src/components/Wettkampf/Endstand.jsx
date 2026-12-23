import Begegnungen from "./Begegnungen.jsx";
import Tabelle, { nachKlasse } from "./Tabelle.jsx";
import { medaille } from "./gemeinsam.jsx";

function Rangliste({ titel, eintraege }) {
  return (
    <div className="card">
      <div className="section-title">{titel}</div>
      <table>
        <thead><tr><th style={{ width: 36 }}>#</th><th>Team</th><th className="num">Punkte</th></tr></thead>
        <tbody>
          {eintraege.map((e) => (
            <tr key={e.participant_id}>
              <td>{medaille(e.platz)}</td>
              <td><strong>{e.name}</strong></td>
              <td className="num points">{e.punkte}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Auswertung eines abgeschlossenen Wettkampfs, druckbar (im Druckdialog auch als PDF). */
export default function Endstand({ w }) {
  const { punkte, platzierungen } = w.result;
  const wertungen = [...new Set(platzierungen.map((p) => p.wertung))];
  const jeTeam = Object.fromEntries(punkte.map((p) => [p.participant_id, p.punkte]));
  const klassen = w.type !== "knockout" && nachKlasse(w.participants, w.stats, jeTeam);

  return (
    <div className="stack">
      <div className="no-print">
        <button className="btn btn-primary" onClick={() => window.print()}>🖨 Drucken / als PDF speichern</button>
      </div>
      <Rangliste titel="Endstand" eintraege={punkte.map((p) => ({
        ...p, platz: 1 + punkte.filter((o) => o.punkte > p.punkte).length,
      }))} />
      {(wertungen.length > 1 || (wertungen.length === 1 && wertungen[0] !== "Gesamt")) && wertungen.map((name) => (
        <Rangliste key={name} titel={name} eintraege={platzierungen.filter((p) => p.wertung === name)} />
      ))}
      {klassen && (
        <div className="card">
          <div className="section-title">Klassen (♂ und ♀ zusammen)</div>
          <Tabelle {...klassen} />
        </div>
      )}
      {w.type !== "knockout" && (
        <div className="card">
          <div className="section-title">Spieltabelle</div>
          <Tabelle teams={w.participants} stats={w.stats} punkte={jeTeam} />
        </div>
      )}
      <Begegnungen w={w} />
    </div>
  );
}
