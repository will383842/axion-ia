/**
 * Illustrations de héros. « recu » (gabarit Argent) : les montants lus dans le code, posés sur un reçu dessiné en
 * HTML et CSS, pour que les caractères suivent l'échelle commune. Aucune image.
 */
import type { ChiffresPages } from "../chiffres";

export const ILLUSTRATIONS_DU_SOCLE = ["recu"] as const;

export function Illustration({ mots, c }: { mots: ReadonlyArray<string>; c: ChiffresPages }) {
  if (!c.affiches) return null;
  const [journee, service] = mots;
  return (
    <div className="aa-vis">
      <span className="aa-rond" aria-hidden="true" />
      <div className="aa-recu">
        <p className="aa-recu-l">{journee}</p>
        <p className="aa-recu-n">{c.commission}&nbsp;HT</p>
        <p className="aa-recu-l">{service}</p>
        <p className="aa-recu-n aa-recu-n--acc">
          {c.taux} <span>du montant HT</span>
        </p>
        <p className="aa-recu-m">À titre indicatif, selon le contrat</p>
      </div>
      <span className="aa-piece" aria-hidden="true" />
    </div>
  );
}
