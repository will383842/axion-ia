/**
 * Visuels du « Score IA TPE-PME » v2027 : le cadran de 0 à 100 et la barre des poids. SVG et HTML SERVEUR, aucun
 * JavaScript. Tout chiffre est LU du code : niveaux de `plagesNiveaux()`, poids de `POIDS` ; rien n'est recopié.
 * Aucune couleur écrite ici : chaque forme porte une classe `dg-*` dont la couleur est un jeton
 * (`public/refonte/pages/diagnostic.css`).
 */
import { CRITERES_LIBELLES } from "@/content/score-ia-pme/textes";
import { plagesNiveaux } from "@/lib/score-ia-pme/affichage-formule";
import { POIDS, type CritereId } from "@/lib/score-ia-pme/formule";

/** Les critères dans l'ordre de la formule, avec leur poids et leur libellé public. */
export const CRITERES = (Object.keys(POIDS) as CritereId[]).map((id) => ({
  id,
  poids: POIDS[id],
  nom: CRITERES_LIBELLES[id] ?? id,
}));
export const TOTAL_POIDS = CRITERES.reduce((s, c) => s + c.poids, 0);

/** Niveaux réels, avec la borne haute de la graduation (début du niveau suivant, ou 100). */
export function niveaux() {
  const p = plagesNiveaux();
  return p.map((n, i) => ({ ...n, fin: p[i + 1]?.de ?? 100, rang: i }));
}

const CX = 280;
const CY = 282;
const RAYON = 214;
const f = (n: number) => n.toFixed(1);
/** Point du cadran pour un score de 0 (à gauche) à 100 (à droite). */
function point(score: number, rayon: number): [number, number] {
  const a = Math.PI * (1 - score / 100);
  return [CX + rayon * Math.cos(a), CY - rayon * Math.sin(a)];
}
function arc(de: number, a: number, rayon: number): string {
  const [x1, y1] = point(de, rayon);
  const [x2, y2] = point(a, rayon);
  return `M${f(x1)} ${f(y1)}A${rayon} ${rayon} 0 0 1 ${f(x2)} ${f(y2)}`;
}

/** Grand cadran du score : quatre zones (les niveaux réels), graduations, aiguille au repos au milieu. */
export function Cadran({ compact = false }: { compact?: boolean }) {
  const zones = niveaux();
  const reperes = [...zones.map((z) => z.de), 100];
  const traits = Array.from({ length: 21 }, (_, i) => i * 5);
  return (
    <svg
      className={compact ? "dg-cad dg-cad--compact" : "dg-cad"}
      viewBox="0 34 560 278"
      width="560"
      height="278"
      role="img"
      aria-label={`Cadran du score, de 0 à 100 : ${zones
        .map((z) => `${z.niveau} de ${z.de} à ${z.a}`)
        .join(", ")}.`}
      xmlns="http://www.w3.org/2000/svg"
    >
      {zones.map((z) => (
        <path
          key={z.niveau}
          d={arc(z.de + (z.rang === 0 ? 0 : 0.7), z.fin - (z.fin === 100 ? 0 : 0.7), RAYON)}
          className={`dg-zone dg-z${z.rang}`}
        />
      ))}
      {traits.map((t) => {
        const long = t % 25 === 0;
        const [x1, y1] = point(t, RAYON - 34);
        const [x2, y2] = point(t, RAYON - (long ? 52 : 44));
        return (
          <path
            key={t}
            d={`M${f(x1)} ${f(y1)}L${f(x2)} ${f(y2)}`}
            className={long ? "dg-trait dg-trait--long" : "dg-trait"}
          />
        );
      })}
      {reperes.map((r) => {
        const [x, y] = point(r, RAYON - 76);
        return (
          <text key={r} x={f(x)} y={f(y + 9)} textAnchor="middle" className="dg-grad">
            {r}
          </text>
        );
      })}
      <g className="dg-aiguille">
        <path d={`M${CX - 9} ${CY}L${CX} ${CY - 122}L${CX + 9} ${CY}z`} className="dg-aig" />
      </g>
      <circle cx={CX} cy={CY} r="22" className="dg-moyeu" />
      <circle cx={CX} cy={CY} r="8" className="dg-moyeu-c" />
    </svg>
  );
}

/** Barre des poids : sept segments dont la largeur EST le poids du critère. */
export function BarrePoids() {
  return (
    <div
      className="dg-barre"
      role="img"
      aria-label={`${CRITERES.length} critères, ${TOTAL_POIDS} points : ${CRITERES.map(
        (c) => `${c.nom} ${c.poids}`,
      ).join(", ")}.`}
    >
      {CRITERES.map((c, i) => (
        <span key={c.id} className={`dg-seg dg-seg--${i}`} style={{ flexGrow: c.poids }} />
      ))}
    </div>
  );
}
