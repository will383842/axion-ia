import { aVille } from "@/content/villes/journee-ia-locale";
import type { VilleServiceKey } from "@/lib/seo/ville-service-jsonld";

/**
 * Meta description d'une page service × ville.
 *
 * En français : ne répète pas le titre, et ne garde que des phrases ENTIÈRES du `hero`, sous
 * 155 caractères, sans « … ». Quand le `hero` gardé ne dit pas la ville, elle est dite en tête
 * (les `hero` d'une même offre partagent leur début d'une ville à l'autre : sans elle, les
 * descriptions seraient identiques). Quand aucune phrase entière ne tient, une phrase courte
 * propre au service prend le relais.
 *
 * En anglais : règle d'avant (préfixe puis coupe à 157).
 */
export const LONGUEUR_MAX_DESCRIPTION = 157;
export const LONGUEUR_MAX_DESCRIPTION_FR = 155;

const PHRASE_DE_REPLI: Record<VilleServiceKey, string> = {
  audit:
    "nous repérons les tâches que l’IA peut prendre dans votre entreprise. Sur devis, après un échange.",
  interventions: "nous formons vos équipes à l’IA sur leurs tâches de tous les jours. Sur devis.",
  implementation: "nous mettons l’IA en place dans vos outils. Sur devis, après un échange.",
  "un-a-un": "le dirigeant apprend l’IA sur ses propres dossiers. Sur devis, après un échange.",
  "sites-web-augmentes":
    "nous créons des sites web avec l’IA intégrée. Sur devis, après un échange.",
};

/** Les premières phrases entières de `texte` qui tiennent dans `max` caractères (ou rien). */
function phrasesEntieres(texte: string, max: number): string {
  let garde = "";
  // La coupe suit une ponctuation PUIS une espace : « Axion-IA.com » reste entier.
  for (const phrase of texte.trim().split(/(?<=[.!?])\s+/)) {
    const suite = garde ? `${garde} ${phrase}` : phrase;
    if (suite.length > max || !/[.!?]$/.test(phrase)) break;
    garde = suite;
  }
  return garde;
}

export function descriptionVilleService(args: {
  service: VilleServiceKey;
  serviceName: string;
  villeName: string;
  departement?: string | undefined;
  hero: string;
  isFr: boolean;
}): string {
  const { service, serviceName, villeName, departement, hero, isFr } = args;
  const dep = departement ? ` (${departement})` : "";
  if (!isFr) {
    const texte = `${serviceName} in ${villeName}${dep}: ${hero}`;
    return texte.length > LONGUEUR_MAX_DESCRIPTION
      ? texte.slice(0, LONGUEUR_MAX_DESCRIPTION) + "…"
      : texte;
  }
  const seules = phrasesEntieres(hero, LONGUEUR_MAX_DESCRIPTION_FR);
  if (seules.includes(villeName)) return seules;
  const aLaVille = aVille(villeName);
  // « à Lyon » → « À Lyon » ; « au Mans » → « Au Mans ».
  const lieu = `${aLaVille.charAt(0).toLocaleUpperCase("fr")}${aLaVille.slice(1)}${dep}`;
  const prefixe = `${lieu} : `;
  const phrases = phrasesEntieres(hero, LONGUEUR_MAX_DESCRIPTION_FR - prefixe.length);
  return phrases ? `${prefixe}${phrases}` : `${lieu}, ${PHRASE_DE_REPLI[service]}`;
}
