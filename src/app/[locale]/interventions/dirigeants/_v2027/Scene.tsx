/**
 * Visuel du premier écran de /fr/interventions/dirigeants v2027 : le tableau de bord du dirigeant, trois cadrans
 * sans valeur et une pile de priorités. Dessin en ligne, classes à jetons (`interventions-dirigeants.css`).
 */
import { TABLEAU } from "./scene-2027";

/** Un cadran : l'aiguille penche du côté voulu (hausse à droite, baisse à gauche). Aucune graduation chiffrée. */
function Cadran({ sens }: { sens: "hausse" | "baisse" }) {
  const angle = sens === "hausse" ? 52 : -52;
  return (
    <svg
      className={`di-cadran di-cadran--${sens}`}
      viewBox="0 0 120 78"
      width={120}
      height={78}
      aria-hidden="true"
      focusable="false"
    >
      <path className="di-s-piste" d="M12 66a48 48 0 0 1 96 0" />
      <path
        className="di-s-zone"
        d={sens === "hausse" ? "M60 18a48 48 0 0 1 48 48" : "M12 66a48 48 0 0 1 48-48"}
      />
      <g transform={`rotate(${angle} 60 66)`}>
        <path className="di-s-aiguille" d="M60 66V26" />
      </g>
      <circle className="di-s-axe" cx="60" cy="66" r="7" />
    </svg>
  );
}

export function TableauDeBord() {
  return (
    <div className="di-tableau">
      <p className="di-tb-t">
        <b>{TABLEAU.titre}</b>
        <span>{TABLEAU.mention}</span>
      </p>
      <ul className="di-cadrans">
        {TABLEAU.cadrans.map((c) => (
          <li key={c.nom}>
            <Cadran sens={c.sens} />
            <b>{c.nom}</b>
            <span className={`di-sens di-sens--${c.sens}`}>{c.lecture}</span>
          </li>
        ))}
      </ul>
      <div className="di-pile">
        <p>{TABLEAU.priorites}</p>
        <ol aria-hidden="true">
          <li>1</li>
          <li>2</li>
          <li>3</li>
        </ol>
      </div>
    </div>
  );
}
