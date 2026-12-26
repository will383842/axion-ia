// Règles communes aux textes d'e-mails MODIFIABLES en console (modèles apporteurs et texte de
// base du questionnaire avant audit). Module PUR : ni base, ni React, ni Next (le worker le charge).
//
// Deux niveaux :
//   · `erreurContenuDeBase` : règles d'origine, vérifiées à l'enregistrement ET à la lecture ;
//   · `erreurContenuAjoutee` : règles ajoutées ensuite, vérifiées à l'ENREGISTREMENT seulement,
//     pour qu'une ligne déjà en base ne change pas un e-mail sans clic.

import { createHash } from "node:crypto";

import { GRENOBLE_SANS_FRANCE } from "@/lib/grenoble-siege";

/** Délai écrit en dur. Règle partagée avec les tests du châssis (`templates/__tests__`). */
export const DELAI_EN_DUR =
  /\b(sous|dans|d['’]ici|en|within|under)\s+\d+\s*(h|heures?|jours?|semaines?|minutes?|hours?|days?|weeks?)\b|jours ouvrés|business days|\d+\s*(à|-)\s*\d+\s*(jours|semaines|weeks|days)/i;

// Ce que DELAI_EN_DUR ne voit pas : « dans les 30 jours », « sous trente jours », « sous un mois ».
const DELAI_AVEC_ARTICLE_OU_EN_LETTRES =
  /\b(?:sous|dans|d['’]ici|en)\s+(?:les\s+)?(?:\d+|un|une|deux|trois|quatre|cinq|six|sept|huit|neuf|dix|quinze|vingt|trente|quelques)\s*(?:h|heures?|jours?|semaines?|mois|minutes?)(?![\p{L}])/iu;

const ADRESSE =
  /(https?:\/\/|www\.|\b[a-z0-9-]+\.(?:fr|com|net|org|io|eu)\/|\b[a-z0-9-]+\.(?:fr|com|net|org|io|eu)\b)/i;
const SOURCES_PUBLIQUES =
  /\b(?:data\.inpi\.fr|annuaire-entreprises\.data\.gouv\.fr|avis-situation-sirene\.insee\.fr)\b/gi;
// Le nom de la marque s'écrit « Axion-IA.com » : ce n'est pas une adresse web à refuser.
const NOM_DE_MARQUE = /(?<![\w@./-])Axion-IA\.com(?![\w/@:?#-]|\.[a-z])/g;
const MONTANT = /€|\b\d[\d\s.,]*\s?(?:euros?|eur)\b/i;
const INTERDITS: ReadonlyArray<[RegExp, string]> = [
  [GRENOBLE_SANS_FRANCE, "Grenoble sans « partout en France »"],
  [/OÜ/, "OÜ"],
  [/estonie/i, "Estonie"],
  [
    /(?:g[ée]n[ée]r[ée]e?s?\s+par\s+(?:l['’]\s?)?(?:ia|intelligence artificielle))/i,
    "« généré par IA »",
  ],
];
const INTERDITS_AJOUTES: ReadonlyArray<[RegExp, string]> = [
  [/diagnostics?[\s-]+(?:ia\b|intelligence artificielle)/i, "« Diagnostic IA »"],
  [/(?<![\p{L}])(?:ré)?abonn(?:ements?|er|ez|é)/iu, "« abonnement »"],
  [/—/, "le tiret long (—)"],
];

/** Adresse web, montant et mentions interdites d'origine. `null` = rien à redire. */
export function erreurContenuDeBase(
  valeur: string,
  consigneAdresse = "le lien personnel se place avec {lien}, il ne s'écrit jamais dans le texte.",
): string | null {
  if (ADRESSE.test(valeur.replace(SOURCES_PUBLIQUES, "").replace(NOM_DE_MARQUE, ""))) {
    return `Aucune adresse web dans un modèle : ${consigneAdresse}`;
  }
  if (MONTANT.test(valeur)) return "Aucun prix ni montant dans un modèle d'e-mail.";
  for (const [re, nom] of INTERDITS) {
    if (re.test(valeur)) return `Mention interdite dans un modèle : ${nom}.`;
  }
  return null;
}

const plat = (s: string): string => s.replace(/\s+/g, " ").toLowerCase();

/**
 * Mentions ajoutées et délais de réponse. Un délai déjà écrit, mot pour mot, dans le texte
 * d'origine (`origine`) reste admis.
 */
export function erreurContenuAjoutee(valeur: string, origine: string): string | null {
  for (const [re, nom] of INTERDITS_AJOUTES) {
    if (re.test(valeur)) return `Mention interdite dans un modèle : ${nom}.`;
  }
  const admis = plat(origine);
  for (const re of [DELAI_EN_DUR, DELAI_AVEC_ARTICLE_OU_EN_LETTRES]) {
    for (const m of valeur.matchAll(new RegExp(re.source, `${re.flags}g`))) {
      if (!admis.includes(plat(m[0]))) {
        return `Aucun délai dans un modèle d'e-mail : « ${m[0]} ».`;
      }
    }
  }
  return null;
}

/** Empreinte (sha256) d'un texte en plusieurs parties (objet, corps…). */
export function empreinteTexte(...parties: readonly string[]): string {
  return createHash("sha256").update(JSON.stringify(parties), "utf8").digest("hex");
}
