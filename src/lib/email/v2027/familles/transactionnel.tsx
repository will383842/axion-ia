/**
 * Habillage de la famille « transactionnel » (lot E1, maquette 01) : un récapitulatif « Votre message »
 * (le sujet seulement) entre le titre et le corps, sur les accusés de réception, quand la charge le porte.
 *
 * Décisions du plan (§ 4.5, § 4.6, § 5.2 point 2) tenues AILLEURS, dans `regles.ts` et vérifiées par
 * `delivrabilite-2027.spec.tsx` :
 *   - sécurité (`*-magic-link`, `gdpr-export-link`) : aucun réseau, aucun lien d'opposition ;
 *   - confirmations de service : le lien « Ne plus recevoir » est GARDÉ (défaut du § 5.2) ;
 *   - le bouton « Réserver un appel » et la « Référence » restent ce que le gabarit passe (chantier S).
 *
 * ⛔ Cet habillage ne réécrit aucun texte du corps : voir `transactionnel-recap.ts`.
 */
import type { ReactNode } from "react";
import { Recapitulatif } from "../blocs";
import type { Habillage } from "../habillage";
import { recapTransactionnel } from "./transactionnel-recap";

export const HABILLAGE_TRANSACTIONNEL: Habillage = {
  avantCorps: (c): ReactNode => {
    const recap = recapTransactionnel(c.nom, c.payload, c.locale);
    return recap === null ? null : (
      <Recapitulatif titre={recap.titre} lignes={recap.lignes} locale={c.locale} />
    );
  },
};
