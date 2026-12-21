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
  const H = 260;
  const px = 40;
  const py = 20;
  const x = (i: number) => px + (i * (L - 2 * px)) / Math.max(1, points.length - 1);
  const y = (v: number) => H - py - (Math.min(100, Math.max(0, v)) * (H - 2 * py)) / 100;
  return (
    <div>
      <svg
        className="cx-courbe"
        viewBox={`0 0 ${L} ${H}`}
        role="img"
        aria-label={`Évolution des quatre constats phares sur ${points.length} relevés datés, du ${dateCourte(points[0]?.computedAt ?? "")} au ${dateCourte(points[points.length - 1]?.computedAt ?? "")}`}
      >
        {[0, 50, 100].map((g) => (
          <g key={g}>
            <line
              x1={px}
              x2={L - px}
              y1={y(g)}
              y2={y(g)}
              stroke="var(--color-sand-deep)"
              strokeWidth="1"
            />
            <text
              x={px - 8}
              y={y(g) + 5}
              textAnchor="end"
              fontSize="16"
              fill="var(--color-fg-soft)"
            >
              {g}
            </text>
          </g>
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
      </svg>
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
