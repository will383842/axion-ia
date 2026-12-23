/**
 * Visuel du héros du « Score IA TPE-PME » v2027 : une jauge de zéro à cent, en sept secteurs (les sept critères du
 * barème), sur une carte inclinée. Décoratif (`aria-hidden`) : les faits affichés (15 questions, sept critères,
 * sur 100) sont déjà dans le texte de la page. SVG en ligne, dessiné ici : aucune requête, dimensions réservées par
 * le `viewBox` (CLS 0). Couleurs : classes `sc-*` de `public/refonte/pages/score-ia.css`, jetons de la charte seulement.
 */
import type { ReactNode } from "react";

const CX = 200;
const CY = 205;
const RAYON = 150;
const SECTEURS = 7;
const JEU = 3.2; // degrés laissés vides entre deux secteurs

function point(angle: number, rayon: number): string {
  const a = (angle * Math.PI) / 180;
  return `${(CX + rayon * Math.cos(a)).toFixed(1)} ${(CY - rayon * Math.sin(a)).toFixed(1)}`;
}

/** Arc du secteur `i` (0 à gauche, 6 à droite) : la jauge se lit de gauche à droite, comme un score qui monte. */
function arc(i: number): string {
  const pas = 180 / SECTEURS;
  const debut = 180 - i * pas - JEU / 2;
  const fin = 180 - (i + 1) * pas + JEU / 2;
  return `M ${point(debut, RAYON)} A ${RAYON} ${RAYON} 0 0 1 ${point(fin, RAYON)}`;
}

export function JaugeScore(): ReactNode {
  return (
    <figure className="sc-fig" aria-hidden="true">
      <span className="sc-rond" />
      <div className="sc-carte">
        <svg className="sc-jauge" viewBox="0 0 400 262" width="400" height="262" focusable="false">
          {Array.from({ length: SECTEURS }, (_, i) => (
            <path key={i} className={`sc-s sc-s${i + 1}`} d={arc(i)} />
          ))}
          {Array.from({ length: 11 }, (_, i) => (
            <path
              key={i}
              className="sc-trait"
              d={`M ${point(180 - i * 18, RAYON - 34)} L ${point(180 - i * 18, RAYON - (i % 5 === 0 ? 50 : 42))}`}
            />
          ))}
          <g className="sc-aiguille">
            <path d={`M ${CX - 7} ${CY} L ${CX} ${CY - 118} L ${CX + 7} ${CY} Z`} />
          </g>
          <circle className="sc-moyeu" cx={CX} cy={CY} r="17" />
          <circle className="sc-moyeu-c" cx={CX} cy={CY} r="6" />
          <text className="sc-borne" x="38" y="250">
            0
          </text>
          <text className="sc-borne sc-borne--fin" x="362" y="250">
            100
          </text>
        </svg>
        <span className="sc-barres">
          {Array.from({ length: SECTEURS }, (_, i) => (
            <i key={i} className={`sc-b${i + 1}`} />
          ))}
        </span>
      </div>
      <span className="sc-pastille sc-pastille--q">15 questions</span>
      <span className="sc-pastille sc-pastille--c">7 critères</span>
    </figure>
  );
}
