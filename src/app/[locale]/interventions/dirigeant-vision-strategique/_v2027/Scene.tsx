/**
 * Visuel du premier écran de /fr/interventions/dirigeant-vision-strategique v2027 : la carte des leviers.
 * Deux axes (impact, effort), sept repères numérotés, une zone « à lancer d'abord ». Exemple dessiné, sans valeur.
 * Les repères sont placés par classe (`vs-p1` à `vs-p7`, `interventions-vision.css`).
 */
import { CARTE } from "./scene-2027";

const REPERES = [1, 2, 3, 4, 5, 6, 7] as const;

export function CarteLeviers() {
  return (
    <div className="vs-carte">
      <p className="vs-carte-t">
        <b>{CARTE.titre}</b>
        <span>{CARTE.mention}</span>
      </p>
      <div className="vs-plan" role="img" aria-label={CARTE.lecture}>
        <span className="vs-zone" aria-hidden="true">
          <i>{CARTE.zone}</i>
        </span>
        {REPERES.map((n) => (
          <span key={n} className={`vs-p vs-p${n}`} aria-hidden="true">
            {n}
          </span>
        ))}
        <span className="vs-axe vs-axe--y" aria-hidden="true">
          {CARTE.axeY}
        </span>
        <span className="vs-axe vs-axe--x" aria-hidden="true">
          {CARTE.axeX}
        </span>
      </div>
    </div>
  );
}
