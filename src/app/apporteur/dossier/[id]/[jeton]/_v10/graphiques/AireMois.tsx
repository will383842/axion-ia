// Aire lissée d'un chiffre par mois : dégradé brique vers transparent, un point focalisable par mois
// avec info-bulle CSS (:hover, :focus), « mois d'avant » en pointillé si l'appelant le fournit.
// SERVEUR, aucun JavaScript. Aucun pourcentage d'évolution, aucun objectif, aucune moyenne d'autres apporteurs.
import {
  abscisses,
  cheminLisse,
  couleurGraphique,
  DECALAGE_ZERO,
  ancrageInfobulle,
  maximumLisible,
  ordonnee,
  type Cadre,
  type Point,
  type PointMois,
} from "./echelle";
import { TEXTES_GRAPHIQUES } from "../textes-v10/graphiques";
import { TableauEquivalent } from "./TableauEquivalent";

export const L = 320;
export const H = 200;
export const CADRE_BASE = { haut: 30, bas: H - 34 } as const;

export type Avant = { valeur: number; texte: string } | null;

/** Colonnes de survol : une par mois, focalisable, avec son info-bulle (CSS seulement). */
export function Survol({
  mois,
  xs,
  ys,
  avant,
  libelleAvant,
}: {
  mois: readonly PointMois[];
  xs: readonly number[];
  ys: readonly number[];
  avant?: readonly Avant[] | undefined;
  libelleAvant?: string;
}): React.JSX.Element {
  const n = mois.length;
  const w = 100 / n;
  return (
    <div className="absolute inset-0">
      {mois.map((m, i) => {
        const gauche = Math.max(0, Math.min(100 - w, (xs[i]! / L) * 100 - w / 2));
        const ancrage = ancrageInfobulle(xs[i]! / L);
        return (
          <span
            key={m.cle}
            role="group"
            aria-label={`${m.libelle} : ${m.texte}`}
            tabIndex={0}
            className="group absolute top-0 bottom-0 rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-terracotta)]"
            style={{ left: `${gauche.toFixed(2)}%`, width: `${w.toFixed(2)}%` }}
          >
            <span
              role="tooltip"
              className={`pointer-events-none absolute z-10 hidden w-max max-w-[min(12rem,calc(100vw-2rem))] -translate-y-full rounded-xl bg-[var(--color-mocha)] px-3 py-2 text-[18px] whitespace-normal text-[var(--color-paper)] shadow-lg group-hover:block group-focus:block ${ancrage === "milieu" ? "-translate-x-1/2" : ""}`}
              style={{
                ...(ancrage === "debut"
                  ? { left: 0 }
                  : ancrage === "fin"
                    ? { right: 0 }
                    : { left: `${(((xs[i]! / L) * 100 - gauche) / w) * 100}%` }),
                top: `${((ys[i]! - 10) / H) * 100}%`,
              }}
            >
              <b className="block">{m.libelle}</b>
              {m.texte}
              {avant?.[i] ? (
                <span className="block">
                  {libelleAvant ?? TEXTES_GRAPHIQUES.avant} : {avant[i]!.texte}
                </span>
              ) : null}
            </span>
          </span>
        );
      })}
    </div>
  );
}

/** Les mois sous le dessin, en HTML : une lettre sur téléphone, le mois (un sur deux au-delà de six) ensuite. */
export function AxeMois({ mois, xs }: { mois: readonly PointMois[]; xs: readonly number[] }) {
  const n = mois.length;
  return (
    <div
      aria-hidden="true"
      className="text-fg-soft absolute inset-x-0 text-[18px] leading-none"
      style={{ top: `${((CADRE_BASE.bas + 4) / H) * 100}%` }}
    >
      {mois.map((m, i) => {
        // Sous son point ou sa barre ; collé au bord seulement quand le point y est déjà.
        const part = xs[i]! / L;
        const place =
          part < 0.06
            ? { left: 0 }
            : part > 0.94
              ? { right: 0 }
              : { left: `${part * 100}%`, transform: "translateX(-50%)" };
        return (
          <span key={m.cle} className="absolute whitespace-nowrap" style={place}>
            <span className="sm:hidden">{m.lettre}</span>
            {n <= 6 || (n - 1 - i) % 2 === 0 ? (
              <span className="max-sm:hidden">{m.libelle}</span>
            ) : null}
          </span>
        );
      })}
    </div>
  );
}

export function AireMois({
  id,
  titre,
  mois,
  precedent,
  libelleAvant = TEXTES_GRAPHIQUES.avant,
  colonne = TEXTES_GRAPHIQUES.colonneValeur,
}: {
  id: string;
  titre: string;
  mois: readonly PointMois[];
  precedent?: readonly Avant[];
  libelleAvant?: string;
  colonne?: string;
}): React.JSX.Element {
  const n = mois.length;
  const toutes = [...mois.map((m) => m.valeur), ...(precedent ?? []).map((p) => p?.valeur ?? 0)];
  const cadre: Cadre = {
    ymax: maximumLisible(Math.max(...toutes, 1)),
    ...CADRE_BASE,
    decalage: DECALAGE_ZERO,
  };
  const xs = abscisses(n, L, 14);
  const ys = mois.map((m) => ordonnee(m.valeur, cadre));
  const pts: Point[] = xs.map((x, i) => [x, ys[i]!]);
  const d = cheminLisse(pts);
  const c = couleurGraphique(1);
  const prevPts: Point[] = (precedent ?? []).flatMap((p, i) =>
    p ? [[xs[i]!, ordonnee(p.valeur, cadre)] as Point] : [],
  );
  const dernier = mois[n - 1];
  return (
    <figure className="m-0 mx-auto w-full max-w-2xl">
      <div className="relative w-full" style={{ aspectRatio: `${L}/${H}` }}>
        <svg
          viewBox={`0 0 ${L} ${H}`}
          role="img"
          aria-labelledby={`${id}-t`}
          className="block h-auto w-full"
        >
          <title id={`${id}-t`}>{titre}</title>
          <defs>
            <linearGradient id={`${id}-g`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" style={{ stopColor: c }} stopOpacity=".5" />
              <stop offset="1" style={{ stopColor: c }} stopOpacity="0" />
            </linearGradient>
          </defs>
          {[0.5, 1].map((fr) => {
            const y = (
              cadre.bas -
              DECALAGE_ZERO -
              (cadre.bas - cadre.haut - DECALAGE_ZERO) * fr
            ).toFixed(1);
            return (
              <line
                key={fr}
                x1={0}
                x2={L}
                y1={y}
                y2={y}
                style={{ stroke: "var(--color-border)" }}
                strokeWidth={1}
              />
            );
          })}
          <line
            x1={0}
            x2={L}
            y1={cadre.bas}
            y2={cadre.bas}
            style={{ stroke: "var(--color-border-strong)" }}
            strokeWidth={1.5}
          />
          {n > 0 && (
            <path d={`${d} V${cadre.bas} H${pts[0]![0].toFixed(1)} Z`} fill={`url(#${id}-g)`} />
          )}
          <path d={d} fill="none" style={{ stroke: c }} strokeWidth={3.5} strokeLinecap="round" />
          {prevPts.length > 1 && (
            <path
              d={cheminLisse(prevPts)}
              fill="none"
              style={{ stroke: "var(--color-fg-soft)" }}
              strokeWidth={2.5}
              strokeDasharray="1 7"
              strokeLinecap="round"
            />
          )}
          {mois.map((m, i) => (
            <circle
              key={m.cle}
              cx={xs[i]!.toFixed(1)}
              cy={ys[i]!.toFixed(1)}
              r={i === n - 1 ? 6.5 : 4.5}
              style={{ fill: "var(--color-paper)", stroke: c }}
              strokeWidth={3}
            >
              <title>{`${m.libelle} : ${m.texte}`}</title>
            </circle>
          ))}
        </svg>
        {/* Textes posés par-dessus le dessin : ils restent à 18 px quelle que soit la largeur. */}
        {dernier && dernier.valeur > 0 ? (
          <span
            aria-hidden="true"
            className="text-fg absolute -translate-y-full text-[18px] leading-none font-bold whitespace-nowrap"
            style={{
              right: `${((L - Math.min(xs[n - 1]!, L - 14)) / L) * 100}%`,
              top: `${((ys[n - 1]! - 10) / H) * 100}%`,
            }}
          >
            {dernier.texte}
          </span>
        ) : null}
        <AxeMois mois={mois} xs={xs} />
        <Survol mois={mois} xs={xs} ys={ys} avant={precedent} libelleAvant={libelleAvant} />
      </div>
      <TableauEquivalent
        titre={titre}
        colonne={colonne}
        lignes={mois.map((m) => ({ libelle: m.libelle, texte: m.texte }))}
      />
    </figure>
  );
}
