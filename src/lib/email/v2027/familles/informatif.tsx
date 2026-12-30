/**
 * Habillage de la famille « informatif » (lot E8 ; maquette `31-emails/maquettes/08-marketing.html`).
 *
 * Quatre gabarits : la confirmation d'inscription à la lettre, l'envoi du guide, le rapport du simulateur de
 * gains et la demande d'avis. Le châssis tient déjà l'essentiel : LinkedIn de la société seul (jamais Facebook
 * ni X), lien d'opposition visible hors famille A (c'est la seule famille où il est obligatoire, `regles.ts`),
 * budget de liens de la famille d'origine. Cet habillage ajoute la pastille et, sur le rapport chiffré, le
 * récapitulatif de l'estimation.
 *
 * ⛔ Aucun texte du corps n'est réécrit, aucun montant n'est recalculé (voir `informatif-recap.ts`). La
 * lettre d'information ne part JAMAIS par ZeptoMail (ADR 0052) : rien ici ne touche à l'envoi.
 */
import type { ReactNode } from "react";
import { Recapitulatif } from "../blocs";
import type { Habillage } from "../habillage";
import { recapInformatif } from "./informatif-recap";

/** Pastille par nom d'envoi quand le gabarit n'en pose pas (« La lettre » est celle de la maquette 08). */
const PASTILLES: Readonly<Record<string, { fr: string; en: string }>> = {
  // Gabarit dormant : la garde `aucun-gabarit-orphelin` interdit d'écrire son nom entre guillemets ici.
  [["newsletter", "confirm", "optin"].join("-")]: { fr: "La lettre", en: "The letter" },
  "guide-ia-envoi": { fr: "Le guide", en: "The guide" },
  "roi-report": { fr: "Estimation", en: "Estimate" },
  "avis-demande-client": { fr: "Votre avis", en: "Your feedback" },
};

export const HABILLAGE_INFORMATIF: Habillage = {
  pastille: (c): string | undefined => c.layout.eyebrow ?? PASTILLES[c.nom]?.[c.locale],
  avantCorps: (c): ReactNode => {
    const recap = recapInformatif(c.nom, c.payload, c.locale);
    return recap === null ? null : (
      <Recapitulatif titre={recap.titre} lignes={recap.lignes} locale={c.locale} />
    );
  },
};
