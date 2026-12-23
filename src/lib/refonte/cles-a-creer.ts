import type { Metadata } from "next";

import { REFONTE } from "./pages";

/**
 * Pages 2027 conçues sans maquette (accord de Will du 22/12/2026). Leurs clés ont été créées dans `pages.ts`
 * à l'allumage du lot 4 : à « nouvelle » (le public voit ces pages), sauf `livres` et `livre-fiche`, laissées
 * à « ancienne ». Ce fichier LIT l'interrupteur, il ne le modifie jamais : une clé repassée à « ancienne » (ou retirée) rend l'ancienne page au public, la nouvelle ne
 * s'affichant plus qu'en aperçu admin, en `noindex`.
 *
 * SERVEUR seulement. `apercu.ts` (donc `@/auth`) n'est chargé qu'à la demande : sans cookie d'aperçu, rien
 * n'est lu et la page garde son mode de rendu.
 */
export const CLES_A_CREER = [
  "apporteur-commissions",
  "apporteur-video",
  "apporteur-video-merci",
  "livres",
  "livre-fiche",
  "departement",
] as const;

export type CleACreer = (typeof CLES_A_CREER)[number];

function valeur(cle: CleACreer): string | undefined {
  return (REFONTE.pages as Readonly<Record<string, string>>)[cle];
}

/** Vrai si la clé vaut « nouvelle », ou en aperçu admin. Ne jette jamais : en cas de doute, l'ancienne page. */
export async function pageACreerNouvelle(cle: CleACreer, locale: string): Promise<boolean> {
  if (locale !== "fr") return false;
  if (valeur(cle) === "nouvelle") return true;
  try {
    const { lireApercu } = await import("./apercu");
    return await lireApercu();
  } catch {
    return false;
  }
}

/** Métadonnées de la version nouvelle : `noindex, nofollow` tant que la clé n'est pas à « nouvelle » (aperçu). */
export function avecApercuACreer(cle: CleACreer, meta: Metadata): Metadata {
  if (valeur(cle) === "nouvelle") return meta;
  return { ...meta, robots: { index: false, follow: false } };
}
