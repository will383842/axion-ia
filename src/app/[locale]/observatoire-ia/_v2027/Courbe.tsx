/**
 * Courbe d'évolution des constats phares : SVG serveur, un point par relevé daté, valeurs lues de l'historique.
 * Quatre séries distinguées par la couleur ET par le tracé (pointillés), et un tableau complet en dessous.
 */
const SERIES: ReadonlyArray<{ cle: string; nom: string; couleur: string; tirets?: string }> = [
  { cle: "competitors_use_ai", nom: "Concurrents équipés", couleur: "var(--color-terracotta)" },
  {
    cle: "no_formal_strategy",
    nom: "Sans stratégie IA",
    couleur: "var(--color-ink)",
    tirets: "10 6",
  },
  {
    cle: "rgpd_concern",
    nom: "Inquiets pour leurs données",
    couleur: "var(--color-terracotta-deep)",
    tirets: "3 5",
  },
  { cle: "investment_intent", nom: "Prêts à investir", couleur: "var(--color-pep-safran)" },
];

export interface PointHistorique {
  computedAt: string;
  totalResponses: number;
  insights: Record<string, number>;
}

const dateCourte = (iso: string) =>
  new Date(iso).toLocaleDateString("fr-FR", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });

export function Courbe({ points }: { points: ReadonlyArray<PointHistorique> }) {
  const L = 640;
  const H = 320;
  const px = 40;
  const py = 20;
  const x = (i: number) => px + (i * (L - 2 * px)) / Math.max(1, points.length - 1);
  const y = (v: number) => H - py - (Math.min(100, Math.max(0, v)) * (H - 2 * py)) / 100;
  const milieu = points[Math.floor((points.length - 1) / 2)];
  const reperes: ReadonlyArray<PointHistorique> =
    points.length >= 3 && milieu && milieu !== points[0]
      ? [points[0], milieu, points[points.length - 1]].filter((p): p is PointHistorique => !!p)
      : [points[0], points[points.length - 1]].filter((p): p is PointHistorique => !!p);
  return (
    <div>
      <svg
        className="cx-courbe"
        viewBox={`0 0 ${L} ${H}`}
        role="img"
        aria-label={`Évolution des quatre constats phares sur ${points.length} relevés datés, du ${dateCourte(points[0]?.computedAt ?? "")} au ${dateCourte(points[points.length - 1]?.computedAt ?? "")}`}
      >
        {[0, 50, 100].map((g) => (
          <line
            key={g}
            x1={px}
            x2={L - px}
            y1={y(g)}
            y2={y(g)}
            stroke="var(--color-sand-deep)"
            strokeWidth="2"
          />
        ))}
        {SERIES.map((s) => (
          <polyline
            key={s.cle}
            fill="none"
            stroke={s.couleur}
            strokeWidth="4"
            strokeDasharray={s.tirets}
            strokeLinecap="round"
            strokeLinejoin="round"
            points={points.map((p, i) => `${x(i)},${y(p.insights[s.cle] ?? 0)}`).join(" ")}
          />
        ))}
        {SERIES.map((s) =>
          points.map((p, i) => (
            <circle
              key={`${s.cle}-${p.computedAt}`}
              cx={x(i)}
              cy={y(p.insights[s.cle] ?? 0)}
              r="6"
              fill="var(--color-paper)"
              stroke={s.couleur}
              strokeWidth="3"
            />
          )),
        )}
      </svg>
      <div className="cx-axe" aria-hidden="true">
        {reperes.map((p) => (
          <span key={p.computedAt}>{dateCourte(p.computedAt)}</span>
        ))}
      </div>
      <p className="cx-n">Part des répondants, de 0 à 100 %, à chaque relevé daté.</p>
      <ul className="cx-legende">
        {SERIES.map((s) => (
          <li key={s.cle}>
            <svg width="36" height="12" viewBox="0 0 36 12" aria-hidden="true">
              <line
                x1="2"
                x2="34"
                y1="6"
                y2="6"
                stroke={s.couleur}
                strokeWidth="4"
                strokeDasharray={s.tirets}
                strokeLinecap="round"
              />
            </svg>
            {s.nom}
          </li>
        ))}
      </ul>
      <details className="cx-plie">
        <summary>Voir les valeurs de chaque relevé</summary>
        <div className="cx-defile-tab">
          <table className="cx-tab-simple">
            <caption className="cx-sr">Parts (en %) de chaque constat, relevé par relevé</caption>
            <thead>
              <tr>
                <th scope="col">Relevé</th>
                <th scope="col">Réponses</th>
                {SERIES.map((s) => (
                  <th key={s.cle} scope="col">
                    {s.nom}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {points.map((p) => (
                <tr key={p.computedAt}>
                  <th scope="row">{dateCourte(p.computedAt)}</th>
                  <td>{p.totalResponses.toLocaleString("fr-FR")}</td>
                  {SERIES.map((s) => (
                    <td key={s.cle}>{`${p.insights[s.cle] ?? 0}\u00a0%`}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </div>
  );
}
