import { medaille } from "./gemeinsam.jsx";

const NULL = { w: 0, d: 0, l: 0, gf: 0, ga: 0, gd: 0, pts: 0 };

/** Fasst Teams derselben Klasse (♂ und ♀) zusammen; null, wenn es nichts zusammenzufassen gibt. */
export function nachKlasse(teams, stats, punkte) {
  const klassen = {};
  for (const t of teams) {
    const name = t.klasse ?? t.name;
    const k = (klassen[name] ??= { team: { id: name, name }, stats: { ...NULL }, punkte: 0 });
    for (const feld in NULL) k.stats[feld] += (stats[t.id] ?? NULL)[feld];
    k.punkte += punkte?.[t.id] ?? 0;
  }
  const liste = Object.values(klassen);
  if (liste.length === teams.length) return null;
  return {
    teams: liste.map((k) => k.team),
    stats: Object.fromEntries(liste.map((k) => [k.team.id, k.stats])),
    punkte: punkte && Object.fromEntries(liste.map((k) => [k.team.id, k.punkte])),
  };
}

/** Spieltabelle; mit ``punkte`` (Id → Endpunkte) kommt eine Spalte für die Wertung dazu. */
export default function Tabelle({ teams, stats, punkte }) {
  const s = (t) => stats[t.id] ?? NULL;
  const besser = (a, b) => s(b).pts - s(a).pts || s(b).gd - s(a).gd || s(b).gf - s(a).gf;
  const sortiert = [...teams].sort((a, b) => besser(a, b) || a.name.localeCompare(b.name, "de", { numeric: true }));
  const remis = teams.some((t) => s(t).d > 0);
  const gruppen = teams.some((t) => t.gruppe);

  return (
    <table>
      <thead>
        <tr>
          <th style={{ width: 36 }}>#</th>
          <th>Team</th>
          {gruppen && <th>Gruppe</th>}
          <th className="num">Spiele</th>
          <th className="num">S</th>
          {remis && <th className="num">U</th>}
          <th className="num">N</th>
          <th className="num">Tore</th>
          <th className="num">Diff</th>
          <th className="num">Punkte</th>
          {punkte && <th className="num">Wertung</th>}
        </tr>
      </thead>
      <tbody>
        {sortiert.map((t) => {
          const x = s(t);
          return (
            <tr key={t.id}>
              <td>{medaille(1 + sortiert.filter((o) => besser(o, t) < 0).length)}</td>
              <td><strong>{t.name}</strong></td>
              {gruppen && <td>{t.gruppe ?? "—"}</td>}
              <td className="num">{x.w + x.d + x.l}</td>
              <td className="num">{x.w}</td>
              {remis && <td className="num">{x.d}</td>}
              <td className="num">{x.l}</td>
              <td className="num">{x.gf}:{x.ga}</td>
              <td className="num">{x.gd > 0 ? "+" : ""}{x.gd}</td>
              <td className="num"><strong>{x.pts}</strong></td>
              {punkte && <td className="num points">{punkte[t.id]}</td>}
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
