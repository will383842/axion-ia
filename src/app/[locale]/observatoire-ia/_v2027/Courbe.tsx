/**
 * Courbe d'évolution des constats phares : SVG serveur, un point par relevé daté, valeurs lues de l'historique.
 * Quatre séries distinguées par la couleur ET par le tracé (tirets, pointillés, liseré), et un tableau complet en dessous.
 * Le tracé s'étire dans une zone dont la hauteur est fixée par la feuille (`preserveAspectRatio="none"`) : les traits et
 * les points gardent leur épaisseur à toute largeur (`non-scaling-stroke`) ; les graduations et les dates sont du texte
 * HTML (16 px), jamais du texte réduit avec le dessin.
 */
const SERIES: ReadonlyArray<{
  cle: string;
  nom: string;
  couleur: string;
  tirets?: string;
  /** Liseré encre sous le trait : le safran seul n'atteint pas 3:1 sur le papier. */
  lisere?: boolean;
}> = [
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
  {
    cle: "investment_intent",
    nom: "Prêts à investir",
    couleur: "var(--color-pep-safran)",
    lisere: true,
  },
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

const GRADUATIONS = [100, 75, 50, 25, 0] as const;

export function Courbe({ points }: { points: ReadonlyArray<PointHistorique> }) {
  const x = (i: number) => (points.length > 1 ? (i * 100) / (points.length - 1) : 50);
  const y = (v: number) => 100 - Math.min(100, Math.max(0, v));
  // Dates de l'axe : premier et dernier relevé aux deux bords, relevé médian posé à SA position (pas au centre).
  const iMilieu = Math.floor((points.length - 1) / 2);
  const milieu = points.length >= 3 && iMilieu > 0 ? points[iMilieu] : undefined;
  const premier = points[0];
  const dernier = points[points.length - 1];
  const trace = (cle: string) =>
    points.map((p, i) => `${x(i)},${y(p.insights[cle] ?? 0)}`).join(" ");
  return (
    <div>
      <div className="cx-graphe">
        <div className="cx-graphe-y" aria-hidden="true">
          {GRADUATIONS.filter((g) => g % 50 === 0).map((g) => (
            <span key={g} style={{ top: `${100 - g}%` }}>{`${g}\u00a0%`}</span>
          ))}
        </div>
        <svg
          className="cx-courbe"
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          role="img"
          aria-label={`Évolution des quatre constats phares sur ${points.length} relevés datés, du ${dateCourte(points[0]?.computedAt ?? "")} au ${dateCourte(points[points.length - 1]?.computedAt ?? "")}`}
        >
          {GRADUATIONS.map((g) => (
            <line
              key={g}
              x1="0"
              x2="100"
              y1={y(g)}
              y2={y(g)}
              stroke="var(--color-sand-deep)"
              strokeWidth={g % 50 === 0 ? 2 : 1}
              vectorEffect="non-scaling-stroke"
            />
          ))}
          {SERIES.map((s) => (
            <g key={s.cle} fill="none" strokeLinecap="round" strokeLinejoin="round">
              {s.lisere ? (
                <polyline
                  stroke="var(--color-ink)"
                  strokeWidth="7"
                  vectorEffect="non-scaling-stroke"
                  points={trace(s.cle)}
                />
              ) : null}
              <polyline
                stroke={s.couleur}
                strokeWidth="4"
                strokeDasharray={s.tirets}
                vectorEffect="non-scaling-stroke"
                points={trace(s.cle)}
              />
            </g>
          ))}
          {/* Points : segments de longueur nulle à bouts ronds, donc des disques qui ne se déforment pas. */}
          {SERIES.map((s) =>
            points.map((p, i) => {
              const d = `M${x(i)} ${y(p.insights[s.cle] ?? 0)}h0`;
              return (
                <g key={`${s.cle}-${p.computedAt}`} fill="none" strokeLinecap="round">
                  <path
                    d={d}
                    stroke={s.lisere ? "var(--color-ink)" : s.couleur}
                    strokeWidth="13"
                    vectorEffect="non-scaling-stroke"
                  />
                  <path
                    d={d}
                    stroke={s.lisere ? s.couleur : "var(--color-paper)"}
                    strokeWidth="7"
                    vectorEffect="non-scaling-stroke"
                  />
                </g>
              );
            }),
          )}
        </svg>
        <div className="cx-axe" aria-hidden="true">
          {premier ? <span>{dateCourte(premier.computedAt)}</span> : null}
          {milieu ? (
            <span className="cx-axe-m" style={{ left: `${x(iMilieu)}%` }}>
              {dateCourte(milieu.computedAt)}
            </span>
          ) : null}
          {dernier && dernier !== premier ? <span>{dateCourte(dernier.computedAt)}</span> : null}
        </div>
      </div>
      <p className="cx-n">Part des répondants, de 0 à 100 %, à chaque relevé daté.</p>
      <ul className="cx-legende">
        {SERIES.map((s) => (
          <li key={s.cle}>
            <svg width="36" height="12" viewBox="0 0 36 12" aria-hidden="true">
              {s.lisere ? (
                <line
                  x1="4"
                  x2="32"
                  y1="6"
                  y2="6"
                  stroke="var(--color-ink)"
                  strokeWidth="7"
                  strokeLinecap="round"
                />
              ) : null}
              <line
                x1="4"
                x2="32"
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
        <div
          className="cx-defile-tab"
          role="region"
          aria-label="Valeurs de chaque relevé"
          tabIndex={0}
        >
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
