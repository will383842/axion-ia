// Passage unique : prévient Google (URL_UPDATED) que les offres en vivier sont
// publiées et indexables (page en 200, relue par Google). Essai à blanc par défaut : rien n'est envoyé sans `appliquer`.
import { SITE_URL } from "@/lib/seo";

export const QUOTA_JOUR = 200;

export interface NotifierViviersEntree {
  appliquer: boolean;
  /** Vrai si `GOOGLE_INDEXING_API_ENABLED === "true"`. */
  interrupteurAllume: boolean;
  /** Slugs des offres publiées, non pourvues, en vivier, non redirigées. */
  lister: () => Promise<string[]>;
  envoyer: (url: string) => Promise<void>;
}

export interface NotifierViviersSortie {
  adresses: string[];
  envoyees: number;
  restantes: number;
  refus?: string;
}

export async function notifierViviers(e: NotifierViviersEntree): Promise<NotifierViviersSortie> {
  const slugs = await e.lister();
  const adresses = slugs.map((s) => `${SITE_URL}/fr/carrieres/${s}`);
  if (!e.appliquer) return { adresses, envoyees: 0, restantes: adresses.length };
  if (!e.interrupteurAllume) {
    return {
      adresses,
      envoyees: 0,
      restantes: adresses.length,
      refus: "GOOGLE_INDEXING_API_ENABLED n'est pas à true : rien envoyé.",
    };
  }
  const aEnvoyer = adresses.slice(0, QUOTA_JOUR);
  for (const url of aEnvoyer) await e.envoyer(url);
  return { adresses, envoyees: aEnvoyer.length, restantes: adresses.length - aEnvoyer.length };
}
