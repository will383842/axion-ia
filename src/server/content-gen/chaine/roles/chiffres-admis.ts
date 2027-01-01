/**
 * Chiffres ADMIS hors du dossier de preuves, dans des limites étroites (module pur). Partagé par le
 * contrat de faits du rédacteur, la réparation mécanique et le vérificateur : une seule règle.
 *  - une taille de lot de l'intertitre du PLAN, dans cet intertitre (jamais d'un plan reconstruit) ;
 *  - un nombre posé ou calculé dans le bloc d'exemple étiqueté d'une section, dans le reste de LA MÊME
 *    section, s'il compte la même chose ;
 *  - le SEUL paragraphe qui suit immédiatement le tableau d'un exemple étiqueté appartient à
 *    l'exemple, si chacun de ses nombres en vient (`marquerBlocsExemple`).
 * Jamais pour un prix de la maison, un texte qui invoque une source, ni une année.
 */

import { nombresComptes, refuseLAdmission } from "../../fact-check/blocs-exemple";
import { marquerBlocsHypotheses } from "./nombres";
import { porteAutreSens } from "./nuance-sans-risque";

export { cleAdmise, marquerBlocsExemple, refuseLAdmission } from "../../fact-check/blocs-exemple";
export { montantsDesCellules } from "../../fact-check/phrase-stricte-tableau";

const texteDe = (html: string) =>
  html
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/\s+/g, " ")
    .trim();

/** « 1, 10 et 100 pièces » : des nombres nus énumérés devant la chose qu'ils comptent. */
const NB = "\\d+(?:[ \\u00a0\\u202f.]\\d{3})*";
const LISTE_DE_LOTS = new RegExp(
  // « de 50 à 500 pièces » seulement en fin de titre : « 45 à 100 pièces » peut être un prix.
  `(?<![\\d,.])(${NB}(?:(?:, | et | ou )${NB})+|(?<=(?<!\\p{L})[Dd]e )${NB} à ${NB}(?= \\p{L}+ ?(?:[?!.,:;]|$))) (pièces?|unités?|exemplaires?|lots?)(?!\\p{L})`,
  "gu",
);
/** La chose devant chaque nombre : « 10 pièces et 100 pièces ». */
const distribuer = (liste: string, chose: string) =>
  liste.replace(new RegExp(NB, "gu"), (n) => `${n} ${chose}`);
const marqueDeListe = (liste: string) => `liste|${liste}`;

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
    // Seule une liste relevée dans un intertitre du plan (`chiffresDeLIntertitre`) est distribuée.
    const p = phrase
      .trim()
      .normalize("NFKC")
      .replace(/\s+/g, " ")
      .replace(LISTE_DE_LOTS, (tout, liste: string, chose: string) =>
        comptes.has(marqueDeListe(tout)) ? distribuer(liste, chose) : tout,
      );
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
  const cles = nombresComptes(intitule).flatMap((n) => (n.lot && n.cle ? [n.cle] : []));
  // La liste est admise ici seulement : `nombresComptes` sert aussi au corps et à la porte.
  // Un même nombre écrit ailleurs avec une unité (« 100 € ») a une autre clé : il reste refusé.
  for (const m of intitule.normalize("NFKC").replace(/\s+/g, " ").matchAll(LISTE_DE_LOTS)) {
    const comptes = nombresComptes(distribuer(m[1]!, m[2]!));
    cles.push(marqueDeListe(m[0]), ...comptes.flatMap((n) => (n.cle ? [n.cle] : [])));
  }
  return new Set(cles);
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
