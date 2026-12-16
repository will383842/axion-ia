// Primitives graphiques de la console — refonte tableau de bord 2026-08-02.
//
// SVG pur, rendu SERVEUR : zéro bibliothèque, zéro octet de JavaScript client,
// CLS nul (dimensions fixées), budget First Load intact. Les couleurs passent
// exclusivement par les jetons `--color-admin-*` (contrat anti-hex + charte).
//
// Specs de marque appliquées (référentiel dataviz) :
//   - ligne 2 px (Sparkline) ; AdminCourbe : 3 px série 1, 2,5 px série 2 en pointillés,
//     joints et bouts ronds ; aplat de série à ~10 % d'opacité ;
//   - point terminal r=4 (Sparkline) / r=5 (AdminCourbe, carré de 10 px pour la série 2),
//     cerclé de 2 px de surface (lisible sur la ligne) ;
//   - barres ≤ 24 px, sommet arrondi 4 px, base CARRÉE sur la ligne de base ;
//   - écart de 2 px entre barres adjacentes — l'air sépare, jamais un trait ;
//   - grille/axes en gris discret, 1 px plein, jamais pointillé ;
//   - le texte porte les jetons de texte, jamais la couleur de série.
//
// Interaction : chaque marque embarque un <title> SVG — l'infobulle native du
// navigateur, sans JavaScript. Suffisant pour un tableau de bord serveur ; les
// valeurs exactes vivent de toute façon dans le texte adjacent.

interface SparklineProps {
  /** Série ordonnée (le plus ancien d'abord). Deux points minimum. */
  points: ReadonlyArray<number>;
  /**
   * Libellés COMPLETS par point (« août : 2 400 € »), pour l'infobulle
   * native — la valeur brute de `points` n'est jamais affichée telle quelle
   * (elle peut être en centimes).
   */
  labels?: ReadonlyArray<string>;
  width?: number;
  height?: number;
  className?: string;
}

/**
 * Micro-courbe de tendance d'une tuile KPI.
 *
 * Teinte discrète (la valeur voisine reste le sujet), période courante marquée
 * d'un point accent cerclé de surface. Décorative : la valeur et le delta
 * textuels portent l'information — `aria-hidden` assumé.
 */
export function Sparkline({
  points,
  labels,
  width = 128,
  height = 36,
  className,
}: SparklineProps): React.ReactElement | null {
  if (points.length < 2) return null;

  const PAD = 5; // laisse la place du point terminal (r=4) + son cercle
  const min = Math.min(...points);
  const max = Math.max(...points);
  const span = max - min || 1;
  const x = (i: number): number => PAD + (i / (points.length - 1)) * (width - PAD * 2);
  const y = (v: number): number => PAD + (1 - (v - min) / span) * (height - PAD * 2);

  const d = points
    .map((v, i) => `${i === 0 ? "M" : "L"}${x(i).toFixed(1)},${y(v).toFixed(1)}`)
    .join(" ");
  const dernier = points[points.length - 1] as number;
  const aire = `${d} L${x(points.length - 1).toFixed(1)},${height - PAD} L${PAD},${height - PAD} Z`;

  return (
    <svg
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      aria-hidden="true"
      className={className}
      style={{ overflow: "visible" }}
    >
      {labels ? <title>{labels.join(" · ")}</title> : null}
      <path d={aire} style={{ fill: "var(--color-admin-accent)", opacity: 0.1 }} />
      <path
        d={d}
        style={{
          fill: "none",
          stroke: "var(--color-admin-fg-disabled)",
          strokeWidth: 2,
          strokeLinecap: "round",
          strokeLinejoin: "round",
        }}
      />
      <circle
        cx={x(points.length - 1)}
        cy={y(dernier)}
        r={4}
        style={{
          fill: "var(--color-admin-accent)",
          stroke: "var(--color-admin-paper)",
          strokeWidth: 2,
        }}
      />
    </svg>
  );
}

export interface AdminCourbeSerie {
  /** Nom court (« Clics »), repris par la légende et le texte alternatif. */
  nom: string;
  /** Valeurs ordonnées, la plus ancienne d'abord. Une valeur non finie crée une coupure. */
  valeurs: ReadonlyArray<number>;
}

interface AdminCourbeProps {
  /** Titre : première phrase du texte alternatif. */
  titre: string;
  /** Une ou deux séries. Les séries peuvent différer de longueur : le point i de
   *  chaque série correspond à l'étiquette i (une série plus courte s'arrête plus tôt). */
  series: ReadonlyArray<AdminCourbeSerie>;
  /** Étiquettes de dates, une par point (« 5 oct. »). Première, médiane et dernière sont tracées. */
  etiquettes?: ReadonlyArray<string>;
  /** Deuxième série sur son propre axe (à droite) : pour des ordres de grandeur très différents. */
  axeSecondaire?: boolean;
  /** Mise en forme d'une valeur (axes, légende, texte alternatif). Défaut : nombre fr-FR. */
  format?: (v: number) => string;
  /** Texte de l'état vide. */
  vide?: string;
  /**
   * Repères posés SUR la courbe (mises à jour de Google, mises en ligne…) : une bande verticale
   * de `debut` à `fin` (indices de points, `fin` facultative = un seul jour) et une infobulle native.
   * Le genre `google` est plein, les autres en pointillés : on les distingue sans la couleur.
   */
  reperes?: ReadonlyArray<AdminCourbeRepere>;
  className?: string;
}

export interface AdminCourbeRepere {
  /** Texte de l'infobulle (« Mise à jour de fond, mars 2025 »). */
  libelle: string;
  /** Indice du premier point couvert (borné à la courbe). */
  debut: number;
  /** Indice du dernier point couvert (défaut : `debut`). */
  fin?: number;
  genre: "google" | "site" | "indexation" | "incident";
}

const COURBE_L = 640;
const COURBE_H = 260;
const COURBE_X0 = 56;
const COURBE_X1 = 584;
const COURBE_Y0 = 24;
const COURBE_Y1 = 212;

const formatDefaut = (v: number): string => v.toLocaleString("fr-FR", { maximumFractionDigits: 1 });

function estFini(v: number | undefined): v is number {
  return typeof v === "number" && Number.isFinite(v);
}

/** Variation en % entre première et dernière valeur finies ; null si indéfinie (départ à 0). */
function variationPct(valeurs: ReadonlyArray<number>): number | null {
  const finies = valeurs.filter(estFini);
  const premier = finies[0];
  const dernier = finies[finies.length - 1];
  if (premier === undefined || dernier === undefined || finies.length < 2 || premier === 0) {
    return null;
  }
  return ((dernier - premier) / Math.abs(premier)) * 100;
}

function texteVariation(pct: number | null): string {
  if (pct === null) return "variation non calculable";
  const arrondi = Math.round(pct);
  if (arrondi === 0) return "stable";
  return `${arrondi > 0 ? "+" : "−"}${Math.abs(arrondi).toLocaleString("fr-FR")} % sur la période`;
}

/**
 * Courbe d'évolution (clics / affichages…), 1 ou 2 séries.
 *
 * SVG pur rendu SERVEUR — aucun JavaScript client. Responsive par `viewBox`
 * (largeur 100 %, hauteur auto, CLS nul). La série 1 est pleine (accent), la
 * série 2 en pointillés (texte) : on distingue les deux sans la couleur.
 * Texte alternatif = titre + dernière valeur + variation de chaque série.
 * Sans donnée : un état vide explicite, jamais un axe nu.
 */
export function AdminCourbe({
  titre,
  series,
  etiquettes = [],
  axeSecondaire = false,
  format = formatDefaut,
  vide = "Aucune donnée sur la période.",
  reperes = [],
  className,
}: AdminCourbeProps): React.ReactElement {
  const visibles = series.slice(0, 2);
  const aDesPoints = visibles.some((s) => s.valeurs.some(estFini));
  if (!aDesPoints) {
    return (
      <p
        className={className}
        role="status"
        style={{
          border: "1px dashed var(--color-admin-border-strong)",
          borderRadius: "var(--radius-admin-xl)",
          background: "var(--color-admin-surface-sunken)",
          padding: "var(--space-admin-7)",
          textAlign: "center",
          color: "var(--color-admin-fg-soft)",
        }}
      >
        <strong style={{ display: "block", color: "var(--color-admin-fg)" }}>{titre}</strong>
        {vide}
      </p>
    );
  }

  const n = Math.max(...visibles.map((s) => s.valeurs.length), etiquettes.length, 2);
  const x = (i: number): number => COURBE_X0 + (i / (n - 1)) * (COURBE_X1 - COURBE_X0);
  const deux = visibles.length === 2 && axeSecondaire;

  // Échelle par axe : de 0 (ou du minimum s'il est négatif) au maximum.
  const echelle = (vals: ReadonlyArray<number>): { min: number; max: number } => {
    const f = vals.filter(estFini);
    const min = Math.min(0, ...f);
    const max = Math.max(...f, min + 1);
    return { min, max };
  };
  const echelleCommune = echelle(visibles.flatMap((s) => s.valeurs));
  const echelles = visibles.map((s) => (deux ? echelle(s.valeurs) : echelleCommune));
  const y = (v: number, e: { min: number; max: number }): number =>
    COURBE_Y1 - ((v - e.min) / (e.max - e.min)) * (COURBE_Y1 - COURBE_Y0);

  /** Segments continus : une valeur non finie coupe la ligne. */
  const chemin = (vals: ReadonlyArray<number>, e: { min: number; max: number }): string => {
    let d = "";
    let enCours = false;
    vals.forEach((v, i) => {
      if (!estFini(v)) {
        enCours = false;
        return;
      }
      d += `${enCours ? "L" : "M"}${x(i).toFixed(1)},${y(v, e).toFixed(1)} `;
      enCours = true;
    });
    return d.trim();
  };

  const resumes = visibles.map((s) => {
    const finies = s.valeurs.filter(estFini);
    const dernier = finies[finies.length - 1];
    return {
      nom: s.nom,
      dernier: dernier === undefined ? null : dernier,
      variation: variationPct(s.valeurs),
    };
  });
  const alt = `${titre}. ${resumes
    .map((r) =>
      r.dernier === null
        ? `${r.nom} : aucune valeur`
        : `${r.nom} : dernière valeur ${format(r.dernier)}, ${texteVariation(r.variation)}`,
    )
    .join(". ")}.`;

  const graduations = [0, 0.5, 1];
  const posEtiquettes: Array<{ i: number; ancre: "start" | "middle" | "end" }> = [];
  if (etiquettes.length > 0) {
    const dernierI = etiquettes.length - 1;
    posEtiquettes.push({ i: 0, ancre: "start" });
    if (dernierI >= 2) posEtiquettes.push({ i: Math.round(dernierI / 2), ancre: "middle" });
    if (dernierI >= 1) posEtiquettes.push({ i: dernierI, ancre: "end" });
  }
  const texteAxe = {
    fill: "var(--color-admin-fg-soft)",
    // viewBox de 640 affiché à ~360 px sur mobile (facteur ~0,56) : 16 donne ~9 px. La valeur utile
    // vit de toute façon dans la légende textuelle, en CSS.
    fontSize: 16,
    fontFamily: "inherit",
  } as const;

  return (
    <figure className={className} style={{ margin: 0 }}>
      <svg
        viewBox={`0 0 ${COURBE_L} ${COURBE_H}`}
        role="img"
        aria-label={alt}
        style={{ display: "block", width: "100%", height: "auto" }}
      >
        {graduations.map((g) => {
          const gy = COURBE_Y1 - g * (COURBE_Y1 - COURBE_Y0);
          const e0 = echelles[0] as { min: number; max: number };
          const e1 = echelles[1];
          return (
            <g key={g}>
              <line
                x1={COURBE_X0}
                y1={gy}
                x2={COURBE_X1}
                y2={gy}
                style={{ stroke: "var(--color-admin-border)", strokeWidth: 1 }}
              />
              <text x={COURBE_X0 - 8} y={gy + 4} textAnchor="end" style={texteAxe}>
                {format(e0.min + g * (e0.max - e0.min))}
              </text>
              {deux && e1 ? (
                <text x={COURBE_X1 + 8} y={gy + 4} textAnchor="start" style={texteAxe}>
                  {format(e1.min + g * (e1.max - e1.min))}
                </text>
              ) : null}
            </g>
          );
        })}
        {reperes.map((r, i) => {
          const a = Math.max(0, Math.min(n - 1, r.debut));
          const b = Math.max(a, Math.min(n - 1, r.fin ?? r.debut));
          // Hors de la courbe : rien à poser.
          if (r.debut > n - 1 || (r.fin ?? r.debut) < 0) return null;
          const demi = (COURBE_X1 - COURBE_X0) / Math.max(1, n - 1) / 2;
          return (
            <g key={`${r.genre}-${r.libelle}-${i}`}>
              <title>{r.libelle}</title>
              <rect
                x={x(a) - demi}
                y={COURBE_Y0}
                width={x(b) - x(a) + demi * 2}
                height={COURBE_Y1 - COURBE_Y0}
                style={{
                  fill: "var(--color-admin-fg)",
                  opacity: r.genre === "google" ? 0.12 : 0.05,
                  stroke: r.genre === "google" ? "none" : "var(--color-admin-fg-soft)",
                  strokeDasharray:
                    r.genre === "google"
                      ? undefined
                      : r.genre === "indexation"
                        ? "1 3"
                        : r.genre === "incident"
                          ? "2 2"
                          : "4 3",
                  strokeWidth: 1,
                }}
              />
            </g>
          );
        })}
        {visibles.map((s, k) => {
          const e = echelles[k] as { min: number; max: number };
          const d = chemin(s.valeurs, e);
          const dernierI = (() => {
            for (let i = s.valeurs.length - 1; i >= 0; i--) if (estFini(s.valeurs[i])) return i;
            return -1;
          })();
          const dernierV = dernierI >= 0 ? (s.valeurs[dernierI] as number) : 0;
          return (
            <g key={s.nom + String(k)}>
              {d ? (
                <path
                  d={d}
                  style={{
                    fill: "none",
                    stroke: k === 0 ? "var(--color-admin-accent)" : "var(--color-admin-fg)",
                    strokeWidth: k === 0 ? 3 : 2.5,
                    strokeDasharray: k === 0 ? undefined : "8 5",
                    strokeLinecap: "round",
                    strokeLinejoin: "round",
                  }}
                />
              ) : null}
              {dernierI >= 0 ? (
                // Point terminal : rond (série 1) ou carré (série 2), cerclé de surface.
                k === 0 ? (
                  <circle
                    cx={x(dernierI)}
                    cy={y(dernierV, e)}
                    r={5}
                    style={{
                      fill: "var(--color-admin-accent)",
                      stroke: "var(--color-admin-paper)",
                      strokeWidth: 2,
                    }}
                  />
                ) : (
                  <rect
                    x={x(dernierI) - 5}
                    y={y(dernierV, e) - 5}
                    width={10}
                    height={10}
                    style={{
                      fill: "var(--color-admin-fg)",
                      stroke: "var(--color-admin-paper)",
                      strokeWidth: 2,
                    }}
                  />
                )
              ) : null}
            </g>
          );
        })}
        <line
          x1={COURBE_X0}
          y1={COURBE_Y1}
          x2={COURBE_X1}
          y2={COURBE_Y1}
          style={{ stroke: "var(--color-admin-border-strong)", strokeWidth: 1 }}
        />
        {posEtiquettes.map(({ i, ancre }) => (
          <text key={i} x={x(i)} y={COURBE_Y1 + 24} textAnchor={ancre} style={texteAxe}>
            {etiquettes[i]}
          </text>
        ))}
      </svg>
      <figcaption
        style={{
          display: "flex",
          flexWrap: "wrap",
          gap: "var(--space-admin-2) var(--space-admin-6)",
          marginTop: "var(--space-admin-3)",
          fontSize: "var(--text-admin-sm)",
          color: "var(--color-admin-fg-soft)",
        }}
      >
        {resumes.map((r, k) => (
          <span key={r.nom + String(k)}>
            <span aria-hidden="true">{k === 0 ? "● " : "■ "}</span>
            {r.nom}
            {k === 0 ? " (ligne pleine)" : " (pointillés)"} :{" "}
            {r.dernier === null ? "indisponible" : format(r.dernier)}
          </span>
        ))}
      </figcaption>
    </figure>
  );
}

interface BarreMensuelle {
  /** Libellé court (« jan. », « fév. »…) — axe et infobulle. */
  label: string;
  value: number;
  /** Texte d'infobulle complet (sinon `label : value`). */
  title?: string;
  /** Marque la période courante (barre en accent, les autres en discret). */
  courant?: boolean;
}

interface BarresMensuellesProps {
  barres: ReadonlyArray<BarreMensuelle>;
  height?: number;
  /** Formatte la valeur pour l'infobulle (euros, heures…). */
  format?: (v: number) => string;
  className?: string;
}

/**
 * Colonnes mensuelles (12 points typiques) — CA par mois, prestations par mois.
 *
 * Forme « emphase » : la période courante seule porte l'accent, le reste est en
 * teinte discrète — le regard va au présent. Ligne de base 1 px pleine en gris
 * de bordure ; libellés d'axe en jetons de texte.
 */
export function BarresMensuelles({
  barres,
  height = 72,
  format,
  className,
}: BarresMensuellesProps): React.ReactElement | null {
  if (barres.length === 0) return null;

  // 2026-09-06 : douze mois a zero ne rendaient AUCUNE barre (`b.value > 0`
  // conditionne le trace), il ne restait que la ligne de base et les lettres
  // de mois. Vu en production sur les trois colonnes du bloc « Activite » du
  // tableau de bord. Un axe nu ne dit pas « aucune donnee » : il ressemble a
  // un graphique qui a echoue. On le dit, a hauteur constante pour ne pas
  // deplacer la mise en page quand les donnees arrivent.
  if (barres.every((b) => b.value <= 0)) {
    return (
      <p className={className} style={{ height, display: "flex", alignItems: "center" }}>
        <span className="text-[length:var(--text-admin-xs)] text-[color:var(--color-admin-fg-muted)]">
          Aucune donnée sur la période.
        </span>
      </p>
    );
  }

  const GAP = 2;
  const AXE = 16; // bande des libellés sous la ligne de base
  const n = barres.length;
  // Largeur logique : barres plafonnées à 24 px, gaps de 2 px.
  const barW = Math.min(24, 14);
  const width = n * barW + (n - 1) * GAP;
  const plotH = height - AXE;
  const max = Math.max(...barres.map((b) => b.value), 1);

  /** Sommet arrondi (4 px), base carrée — clampe le rayon sur les petites barres. */
  const cheminBarre = (bx: number, h: number): string => {
    const yTop = plotH - h;
    const r = Math.min(4, h, barW / 2);
    return [
      `M${bx},${plotH}`,
      `L${bx},${yTop + r}`,
      `Q${bx},${yTop} ${bx + r},${yTop}`,
      `L${bx + barW - r},${yTop}`,
      `Q${bx + barW},${yTop} ${bx + barW},${yTop + r}`,
      `L${bx + barW},${plotH}`,
      "Z",
    ].join(" ");
  };

  const fmt = format ?? ((v: number): string => String(v));

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      role="img"
      aria-label={barres.map((b) => `${b.label} : ${fmt(b.value)}`).join(", ")}
      className={className}
      style={{ width: "100%", height: "auto", maxWidth: width * 1.75 }}
    >
      {barres.map((b, i) => {
        const bx = i * (barW + GAP);
        const h = b.value <= 0 ? 0 : Math.max(2, (b.value / max) * (plotH - 4));
        return (
          <g key={b.label + String(i)}>
            <title>{b.title ?? `${b.label} : ${fmt(b.value)}`}</title>
            {/* zone de survol pleine hauteur — cible plus large que la marque */}
            <rect x={bx} y={0} width={barW} height={plotH} style={{ fill: "transparent" }} />
            {b.value > 0 ? (
              <path
                d={cheminBarre(bx, h)}
                style={{
                  fill: b.courant
                    ? "var(--color-admin-accent)"
                    : "var(--color-admin-border-strong)",
                }}
              />
            ) : null}
            <text
              x={bx + barW / 2}
              y={height - 3}
              textAnchor="middle"
              style={{
                fill: "var(--color-admin-fg-muted)",
                fontSize: 8.5,
                fontFamily: "inherit",
              }}
            >
              {b.label}
            </text>
          </g>
        );
      })}
      <line
        x1={0}
        y1={plotH}
        x2={width}
        y2={plotH}
        style={{ stroke: "var(--color-admin-border)", strokeWidth: 1 }}
      />
    </svg>
  );
}

interface BarreRepartitionProps {
  label: string;
  value: number;
  max: number;
  /** Valeur affichée en bout de barre (sinon `value`). */
  affichage?: string;
}

/**
 * Barre horizontale de comparaison (répartition par activité, top heures…).
 *
 * Une seule teinte — comparer des grandeurs est un travail séquentiel, pas
 * d'identité : l'accent porte la donnée, la piste est le même ton éclairci
 * (jamais un gris étranger, l'état se lit sur toute la longueur).
 */
export function BarreRepartition({
  label,
  value,
  max,
  affichage,
}: BarreRepartitionProps): React.ReactElement {
  const pct = max <= 0 ? 0 : Math.round((value / max) * 100);
  return (
    <div className="flex items-center gap-[var(--space-admin-4)]">
      <span className="w-24 shrink-0 truncate text-[length:var(--text-admin-sm)] text-[color:var(--color-admin-fg-soft)]">
        {label}
      </span>
      <span
        className="h-[10px] flex-1 overflow-hidden rounded-[var(--radius-admin-pill)]"
        style={{ background: "var(--color-admin-accent-track)" }}
        role="img"
        aria-label={`${label} : ${affichage ?? value}`}
      >
        <span
          className="block h-full rounded-[var(--radius-admin-pill)]"
          style={{ width: `${pct}%`, background: "var(--color-admin-accent)" }}
        />
      </span>
      <span className="w-10 shrink-0 text-right text-[length:var(--text-admin-sm)] font-medium text-[color:var(--color-admin-fg)] tabular-nums">
        {affichage ?? value}
      </span>
    </div>
  );
}
