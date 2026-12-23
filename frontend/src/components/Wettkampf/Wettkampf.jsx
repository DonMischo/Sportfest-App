import { useState, useEffect } from "react";
import { api } from "../../api.js";
import Neu from "./Neu.jsx";
import Detail from "./Detail.jsx";
import { ConfirmButton, StatusBadge, TYP } from "./gemeinsam.jsx";

function Liste({ onSeite }) {
  const [liste, setListe] = useState(null);
  const [error, setError] = useState(null);

  const laden = () => api.getWettkaempfe().then(setListe).catch((e) => setError(e.message));
  useEffect(() => { laden(); }, []);

  const loeschen = (id) => api.deleteWettkampf(id).then(laden).catch((e) => setError(e.message));

  return (
    <div>
      <div className="row" style={{ justifyContent: "space-between", marginBottom: 20 }}>
        <div className="page-title" style={{ marginBottom: 0 }}>Wettkämpfe</div>
        <button className="btn btn-primary" onClick={() => onSeite("neu")}>+ Neuer Wettkampf</button>
      </div>
      {error && <div className="alert alert-error">{error}</div>}
      {!liste && !error && <div className="spinner" />}
      {liste?.length === 0 && (
        <div className="alert alert-info">
          Noch keine Wettkämpfe. Turniere zwischen Klassen oder Teams: K.O., Jeder gegen Jeden oder freie Paarungen.
        </div>
      )}
      {liste?.length > 0 && (
        <div className="card" style={{ padding: 0 }}>
          <table>
            <thead>
              <tr><th>Titel</th><th>Art</th><th>Teams</th><th>Stand</th><th /></tr>
            </thead>
            <tbody>
              {liste.map((w) => (
                <tr key={w.id} className="klick" onClick={() => onSeite(w.id)}>
                  <td><button className="btn-link" style={{ color: "var(--text)", fontWeight: 700 }}>{w.title}</button></td>
                  <td>{TYP[w.type].label}</td>
                  <td>{w.teams}</td>
                  <td><StatusBadge status={w.status} /></td>
                  <td style={{ textAlign: "right" }}>
                    <ConfirmButton onConfirm={() => loeschen(w.id)} frage="Wirklich löschen?">Löschen</ConfirmButton>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

export default function Wettkampf({ seite, onSeite, klassen }) {
  if (seite === "neu") return <Neu onSeite={onSeite} />;
  if (seite) return <Detail key={seite} id={seite} klassen={klassen} onZurueck={() => onSeite(undefined)} />;
  return <Liste onSeite={onSeite} />;
}
