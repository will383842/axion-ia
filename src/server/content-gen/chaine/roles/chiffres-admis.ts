/**
 * Chiffres ADMIS hors du dossier de preuves, dans des limites étroites (module pur). Partagé par le
 * contrat de faits du rédacteur, la réparation mécanique et le vérificateur : une seule règle.
 *  - une taille de lot de l'intertitre du PLAN, dans cet intertitre (jamais d'un plan reconstruit) ;
 *  - un nombre posé ou calculé dans le bloc d'exemple étiqueté d'une section, dans le reste de LA MÊME
 *    section, s'il compte la même chose.
 * Jamais pour un prix de la maison, un texte qui invoque une source, ni une année.
 */

import { motifsAutorite } from "../../fact-check/autorites-sans-source";
import { porteUnPrixMaison } from "./natures-sensibles";
import { marquerBlocsHypotheses, nombresSitues, type NombreTrouve } from "./nombres";
import { porteAutreSens } from "./nuance-sans-risque";

const SOURCE_INVOQUEE =
  /(?<![\p{L}])(?:selon|d['’]après|études?|enquêtes?|sondages?|baromètres?|rapports? (?:de|du|des|d['’])|publié\p{L}* par|observ\p{L}*|observatoires?|instituts?|cabinets?|chercheu(?:rs?|ses?)|expert(?:e|es|s)?|sources?|estim\p{L}*|révèl\p{L}*|indiqu\p{L}*|soulign\p{L}*|constat\p{L}*|recommand\p{L}*|affirm\p{L}*|montrent|en moyenne|\d\s*% des)(?![\p{L}])/iu;
/** Sigle d'organisme (INSEE, CNIL, OCDE…), hors sigles courants des comptes. */
const SIGLE = /(?<![\p{L}\p{N}-])(?!TPE|PME|ETI|FAQ|RGPD|TTC|TVA)\p{Lu}{3,}(?![\p{L}\p{N}-])/u;

const texteDe = (html: string) =>
  html
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/\s+/g, " ")
    .trim();

/** Le bloc (HTML ou texte) interdit-il toute admission : source invoquée, lien externe, prix maison. */
export function refuseLAdmission(
  bloc: string,
  editeurs: ReadonlyArray<string | null | undefined> = [],
): boolean {
  const texte = texteDe(bloc);
  const bas = texte.toLowerCase();
  return (
    /href=["']?https?:/i.test(bloc) ||
    porteUnPrixMaison(texte) ||
    SOURCE_INVOQUEE.test(texte) ||
    SIGLE.test(texte) ||
    motifsAutorite(texte).length > 0 ||
    editeurs.some((e) => e && bas.includes(e.toLowerCase()))
  );
}

/** Valeur et unité : « 65,00 € » et « 65 € » sont le même nombre, « 50 » et « 50 % » non. */
export const cleAdmise = (n: NombreTrouve): string =>
  n.cle.startsWith("txt:") ? n.cle : `${n.valeur}|${n.cle.replace(/^[\d.]+/, "")}`;

/** Mots-outils : après un nombre, ils ne disent pas ce qu'il compte. */
const MOT_OUTIL =
  /^(?:à|au|aux|et|ou|en|pour|sur|dans|contre|plus|moins|soit|chacun|chacune|le|la|les|un|une|ce|que|qui|où|est|sont|avec|sans)$/u;
const NOMBRE_EN_TETE =
  /^\d+(?:[ \u00a0\u202f.]\d{3})*(?:,\d+)?(?:\s?(?:%|€|k€|m€|millions?|milliards?))?/iu;
/** « lot de 10 », « en série de 10 ou de 50 » : des pièces. */
const LOT_DE = /(?<![\p{L}])(?:lots?|séries?) de (?:\d+ ou (?:de )?)?$/iu;

/**
 * Chaque nombre avec le MOT QU'IL COMPTE (« 50|pièce »). Un montant ou un pourcentage seul reste
 * admissible ; un nombre nu dont on ignore ce qu'il compte ne l'est pas (`cle` : `null`).
 */
function nombresComptes(texte: string) {
  const t = texte.normalize("NFKC").replace(/\s+/g, " ");
  return nombresSitues(t)
    .filter((n) => !n.annee)
    .map((n) => {
      const valeur = cleAdmise(n);
      if (n.cle.startsWith("txt:")) return { valeur, cle: valeur, lot: false };
      const apres = t.slice(n.position).replace(NOMBRE_EN_TETE, "");
      const suivant = /^ ?(?:(?:de|des|par) |d['’])?(?:(?:la|le|les) |l['’])?(\p{L}+)/u
        .exec(apres)?.[1]
        ?.toLowerCase();
      const nomme = suivant !== undefined && !MOT_OUTIL.test(suivant);
      const lot = !nomme && LOT_DE.test(t.slice(0, n.position));
      const mot = nomme ? suivant.replace(/(?<=..)[sx]$/u, "") : lot ? "pièce" : "";
      const admissible = mot !== "" || /[%€]|milli/u.test(n.cle);
      return { valeur, cle: admissible ? `${valeur}|${mot}` : null, lot };
    });
}

/**
 * Valeurs (`cleAdmise`) admises dans ce texte : même nombre comptant la même chose que `comptes`,
 * dans une phrase sans gain, client, obligation, sanction, sécurité ni nom propre après le début.
 */
export function chiffresAdmis(texte: string, comptes: ReadonlySet<string>): Set<string> {
  // Un montant seul doit au moins parler d'une chose que l'exemple compte (« pièce », « heure »).
  const choses = [...comptes].map((c) => c.split("|")[2] ?? "").filter((m) => m !== "");
  const parleDeLExemple = (p: string) =>
    choses.some((m) => new RegExp(`(?<![\\p{L}])${m}[sx]?(?![\\p{L}])`, "iu").test(p));
  const admises = new Set<string>();
  const refusees = new Set<string>();
  for (const phrase of texte.split(/(?<=[.!?…])\s+/)) {
    const p = phrase.trim();
    const autreSens = porteAutreSens(p) || /.\p{Lu}/u.test(p);
    for (const n of nombresComptes(p)) {
      const admis =
        !autreSens &&
        n.cle !== null &&
        comptes.has(n.cle) &&
        (!n.cle.endsWith("|") || parleDeLExemple(p));
      (admis ? admises : refusees).add(n.valeur);
    }
  }
  return new Set([...admises].filter((valeur) => !refusees.has(valeur)));
}

/** Intertitre du PLAN : seulement une taille de lot, jamais un %, un gain, un client, une proportion. */
export function chiffresDeLIntertitre(intitule: string): Set<string> {
  if (porteAutreSens(intitule) || /%|(?<![\p{L}])sur(?![\p{L}])/iu.test(intitule)) return new Set();
  return new Set(nombresComptes(intitule).flatMap((n) => (n.lot && n.cle ? [n.cle] : [])));
}

/** `segments` : ceux d'UNE section (coupés avant p, li, td, h2, h3). */
export function chiffresPosesDansLExemple(
  segments: ReadonlyArray<string>,
  editeurs: ReadonlyArray<string | null | undefined> = [],
): Set<string> {
  const hypotheses = marquerBlocsHypotheses(segments);
  return new Set(
    segments
      .filter((seg, k) => hypotheses[k] && !refuseLAdmission(seg, editeurs))
      .flatMap((seg) => nombresComptes(texteDe(seg)).flatMap((n) => (n.cle ? [n.cle] : []))),
  );
}
