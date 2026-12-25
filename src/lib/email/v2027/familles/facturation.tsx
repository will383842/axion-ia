/**
 * Habillage de la famille « facturation » (lot E4, maquette 04) : un récapitulatif numéro / date / montant
 * « tel qu'au document » entre le titre et le corps, et la note de sécurité après l'action.
 *
 * Décisions du plan (§ 4.6, § 5.1) tenues AILLEURS : aucun réseau et aucun lien d'opposition en facturation
 * (`regles.ts`, vérifié par `delivrabilite-2027.spec.tsx`), budget de liens du gabarit inchangé.
 *
 * ⛔ Cet habillage ne réécrit aucun texte du corps, ne recalcule aucun montant : voir `facturation-recap.ts`.
 */
import type { ReactNode } from "react";
import { NoteSecurite, Recapitulatif } from "../blocs";
import type { Habillage } from "../habillage";
import { NOTE_SECURITE_FACTURATION, recapFacturation } from "./facturation-recap";

/** La note de sécurité figure sur tous les noms de la famille ; le code de signature n'a pas de récapitulatif. */
export const HABILLAGE_FACTURATION: Habillage = {
  avantCorps: (c): ReactNode => {
    const recap = recapFacturation(c.nom, c.payload, c.locale);
    return recap === null ? null : <Recapitulatif titre={recap.titre} lignes={recap.lignes} />;
  },
  apresAction: (c): ReactNode => <NoteSecurite>{NOTE_SECURITE_FACTURATION[c.locale]}</NoteSecurite>,
};
