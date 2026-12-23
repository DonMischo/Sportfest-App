/**
 * Wertungen eines Wettkampfs: mehrere zugleich wählbar, jede mit eigenen Punkten
 * je Platz und Trostpunkten für den Rest. Die Punkte aller Wertungen werden addiert.
 */
const ARTEN = [
  { art: "gesamt",    label: "🏆 Gesamt",           desc: "Eine Rangliste für alle." },
  { art: "gesamt_mf", label: "⚥ Gesamt ♂/♀",        desc: "Je eine Rangliste für ♂ und ♀.", braucht: "gender" },
  { art: "gruppe",    label: "👥 Pro Gruppe",       desc: "Jede Gruppe hat ihre eigene Rangliste.", braucht: "gruppe" },
  { art: "gruppe_mf", label: "👥 Gruppe ♂/♀",       desc: "Innerhalb jeder Gruppe je ♂ und ♀.", braucht: "gender" },
  { art: "stufe",     label: "🏫 Pro Klassenstufe", desc: "7a, 7b … bilden zusammen Klassenstufe 7." },
  { art: "stufe_mf",  label: "🏫 Klassenstufe ♂/♀", desc: "Innerhalb jeder Klassenstufe je ♂ und ♀.", braucht: "gender" },
];

/** Staffel aus dem ersten Platz: 100 %, 60 %, 20 %, dann halbierend, nie unter trost + 1. */
function staffel(n, max, trost) {
  return Array.from({ length: n }, (_, i) =>
    i === 0 ? max : Math.max(trost + 1, Math.round(i === 1 ? max * 0.6 : max * 0.2 * 0.5 ** (i - 2))));
}

export function neueWertung(art) {
  const [max, trost] = art === "gesamt" ? [100, 5] : [50, 2];
  return { art, punkte: staffel(3, max, trost), trost };
}

/** ``teams`` (im Entwurf) blendet Hinweise ein, wenn Geschlecht oder Gruppen noch fehlen. */
export default function WertungenEditor({ value, onChange, teams }) {
  const setze = (art, neu) => onChange(value.map((x) => (x.art === art ? { ...x, ...neu } : x)));

  const umschalten = (art) =>
    onChange(ARTEN.flatMap((a) => {
      const da = value.filter((x) => x.art === a.art);
      if (a.art !== art) return da;
      return da.length ? [] : [neueWertung(art)];
    }));

  const plaetze = (x, eingabe) => {
    const n = Math.max(1, Math.min(30, eingabe || 1));
    const vorschlag = staffel(n, x.punkte[0], x.trost);
    setze(x.art, { punkte: vorschlag.map((v, i) => x.punkte[i] ?? v) });
  };

  return (
    <div className="stack">
      <div>
        <span className="field-label">
          Wertungen <span className="hint">(mehrere möglich, die Punkte werden addiert)</span>
        </span>
        <div className="row">
          {ARTEN.map((a) => {
            const on = value.some((x) => x.art === a.art);
            return (
              <button key={a.art} type="button" title={a.desc} aria-pressed={on}
                className={`chip ${on ? "on" : ""}`} onClick={() => umschalten(a.art)}>
                {on ? "✓ " : ""}{a.label}
              </button>
            );
          })}
        </div>
      </div>

      {value.map((x) => {
        const a = ARTEN.find((b) => b.art === x.art);
        const fehlt = teams && a.braucht && !teams.some((t) => t[a.braucht]);
        return (
          <div key={x.art} className="box">
            <div className="row" style={{ marginBottom: 10 }}>
              <strong>{a.label}</strong>
              <span className="hint" style={{ flex: 1 }}>{a.desc}</span>
              {fehlt && (
                <span className="badge" style={{ background: "#fee2e2", color: "#991b1b" }}>
                  {a.braucht === "gender" ? "noch kein Geschlecht eingetragen" : "noch keine Gruppen"}
                </span>
              )}
              <label className="row hint">
                Plätze
                <input type="number" min={1} max={30} className="num" value={x.punkte.length}
                  onChange={(e) => plaetze(x, Number(e.target.value))} />
              </label>
            </div>
            <div className="row" style={{ alignItems: "flex-end" }}>
              {x.punkte.map((p, i) => (
                <label key={i} className="hint num">
                  {["🥇", "🥈", "🥉"][i] ?? `${i + 1}.`}<br />
                  <input type="number" min={0} className="num" value={p} aria-label={`${a.label} Platz ${i + 1}`}
                    onChange={(e) => setze(x.art, { punkte: x.punkte.map((q, j) => (j === i ? Number(e.target.value) : q)) })} />
                </label>
              ))}
              <label className="hint num">
                Rest<br />
                <input type="number" min={0} className="num" value={x.trost} aria-label={`${a.label} Rest`}
                  onChange={(e) => setze(x.art, { trost: Number(e.target.value) })} />
              </label>
              <button type="button" className="btn-link" style={{ paddingBottom: 6 }}
                title="Plätze ab 2 aus dem 1. Platz staffeln (60 %, 20 %, dann halbierend)"
                onClick={() => setze(x.art, { punkte: staffel(x.punkte.length, x.punkte[0], x.trost) })}>
                staffeln
              </button>
            </div>
          </div>
        );
      })}
    </div>
  );
}
