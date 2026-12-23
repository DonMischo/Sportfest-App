import { useState } from "react";

export const TYP = {
  knockout:    { label: "🏆 K.O.-System", desc: "Wer verliert, scheidet aus." },
  round_robin: { label: "🔄 Jeder gegen Jeden", desc: "Jedes Team spielt gegen jedes andere." },
  pairing:     { label: "🤝 Paarungsturnier", desc: "Freie Paarungen, auf Wunsch in Gruppen." },
};

const STATUS = { draft: "Entwurf", active: "läuft", finished: "beendet" };

export function StatusBadge({ status }) {
  return <span className={`badge badge-${status}`}>{STATUS[status]}</span>;
}

/** Fragt vor dem Ausführen im Knopf selbst nach (native Dialoge nehmen Electron den Eingabefokus). */
export function ConfirmButton({ onConfirm, frage, className = "btn-link", children, ...rest }) {
  const [scharf, setScharf] = useState(false);
  return (
    <button
      type="button"
      className={className}
      onBlur={() => setScharf(false)}
      onClick={(e) => {
        e.stopPropagation();
        setScharf(!scharf);
        if (scharf) onConfirm();
      }}
      {...rest}
    >
      {scharf ? <span style={className === "btn-link" ? { color: "var(--danger)" } : undefined}>{frage}</span> : children}
    </button>
  );
}

export const medaille = (platz) => ["🥇", "🥈", "🥉"][platz - 1] ?? platz ?? "—";

/** Die verschiedenen Gruppen der Teams, "ohne Gruppe" (null) zuletzt. */
export function gruppenVon(teams) {
  const namen = [...new Set(teams.map((t) => t.gruppe).filter(Boolean))].sort((a, b) => a.localeCompare(b, "de", { numeric: true }));
  return teams.some((t) => !t.gruppe) ? [...namen, null] : namen;
}
