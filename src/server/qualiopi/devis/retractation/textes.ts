/**
 * Règles de délai des devis — le paragraphe ajouté aux conditions particulières.
 *
 * Module PUR. Toute retouche du texte crée une nouvelle version : l'ancienne passe dans
 * `TEXTES_DROIT_DE_RENONCER_ANCIENS`, pour être remplacée ou retirée d'un texte déjà enregistré.
 */

import {
  CONDITIONS_PARTICULIERES_LIGNES_MAX,
  CONDITIONS_PARTICULIERES_MAX,
  nombreDeLignes,
} from "@/server/qualiopi/devis/conditions-particulieres";

export const VERSION_TEXTE_DROIT_DE_RENONCER = "1";

export const TEXTE_DROIT_DE_RENONCER =
  "Votre droit de renoncer. Si vous employez cinq salariés au plus et si vous signez ce devis lors d'une rencontre avec nous hors de nos locaux (dans votre entreprise, sur un salon, à un événement), ou à distance juste après que nous vous avons sollicité en personne lors d'une telle rencontre, vous pouvez y renoncer sans donner de raison pendant 14 jours à compter de la signature du devis par les deux parties. Si le dernier jour est un samedi, un dimanche ou un jour férié, vous avez jusqu'au jour ouvrable suivant. Écrivez à contact@axion-ia.com ou renvoyez le formulaire joint. Nous ne vous demandons et ne recevons aucun paiement pendant les 7 premiers jours : un versement prévu « à la signature » n'est dû qu'ensuite. Si vous voulez que nous commencions avant la fin des 14 jours, demandez-le par écrit et reconnaissez que vous perdrez ce droit une fois la prestation entièrement faite. Si vous renoncez après le début, vous payez seulement la part déjà faite, au prorata du prix. Nous remboursons le reste des sommes versées dans les 14 jours suivant la réception de votre renonciation.";

const TEXTES_DROIT_DE_RENONCER_ANCIENS: readonly string[] = [];

/**
 * Pose (`true`, à la fin, une seule fois) ou retire (`false`) le paragraphe. Sur le modèle de
 * `avecGarantieJourneeIa`. Le contrôle des limites est fait par `poserDroitDeRenoncer`.
 */
export function avecDroitDeRenoncer(texte: string | null, actif: boolean): string | null {
  const connus = [TEXTE_DROIT_DE_RENONCER, ...TEXTES_DROIT_DE_RENONCER_ANCIENS];
  const present = connus.find((t) => (texte ?? "").includes(t));
  if (actif && present === TEXTE_DROIT_DE_RENONCER) return texte;
  if (!actif && present === undefined) return texte;
  if (actif && present !== undefined) {
    return (texte ?? "").replace(present, TEXTE_DROIT_DE_RENONCER);
  }
  if (!actif) {
    const reste = (texte ?? "")
      .replace(present!, "")
      .replace(/\n{3,}/g, "\n\n")
      .trim();
    return reste === "" ? null : reste;
  }
  const base = (texte ?? "").trim();
  return base === "" ? TEXTE_DROIT_DE_RENONCER : `${base}\n\n${TEXTE_DROIT_DE_RENONCER}`;
}

export type TexteAvecDroit = { ok: true; texte: string | null } | { ok: false; message: string };

/**
 * Le paragraphe posé ou retiré, ou un refus explicite si le total dépasse les limites des
 * conditions particulières. Jamais de coupe. Le retrait n'est jamais refusé.
 */
export function poserDroitDeRenoncer(base: string | null, actif: boolean): TexteAvecDroit {
  const texte = avecDroitDeRenoncer(base, actif);
  if (
    actif &&
    texte !== null &&
    (texte.length > CONDITIONS_PARTICULIERES_MAX ||
      nombreDeLignes(texte) > CONDITIONS_PARTICULIERES_LIGNES_MAX)
  ) {
    return {
      ok: false,
      message: `Les conditions particulières sont trop longues pour y ajouter le paragraphe « Votre droit de renoncer » (${CONDITIONS_PARTICULIERES_MAX} caractères et ${CONDITIONS_PARTICULIERES_LIGNES_MAX} lignes au plus).`,
    };
  }
  return { ok: true, texte };
}
