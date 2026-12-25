/**
 * Visuel du héros de « Demander un audit IA » v2027 : les six questions, en six cartes numérotées tenues en éventail,
 * et la réponse qui en sort (« devis écrit »). Décoratif (`aria-hidden`) : « six questions » et « devis écrit » sont
 * déjà dans le texte. HTML et CSS seulement (tailles en em), aucune image à charger.
 * Styles : `public/refonte/pages/audit-demande.css`, jetons de la charte.
 */
import type { ReactNode } from "react";

export function SixQuestions(): ReactNode {
  return (
    <figure className="ad-fig" aria-hidden="true">
      <span className="ad-eventail">
        {[1, 2, 3, 4, 5, 6].map((n) => (
          <span key={n} className={`ad-c ad-c${n}`}>
            <b>{n}</b>
            <i />
            <i />
          </span>
        ))}
      </span>
      <span className="ad-reponse">Devis écrit</span>
    </figure>
  );
}
