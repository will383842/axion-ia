/**
 * B07 : apport original (§ 8). Au moins `apportsMin` apports DISTINCTS, marqués dans le texte
 * source et vérifiés. Un marqueur dont le contenu ne passe pas sa vérification ne compte pas.
 * Le type D ne compte que si une donnée réelle existe (`donneeProprePresente`), jamais simulée.
 * Qualiopi, CPF et RNCP ne sont jamais un « angle » : B01 les refuse déjà.
 */

import { extraireApports, type ApportMarque, type TypeApport } from "../apports";
import { compterMots, estExterne, liens, nettoyer, texteDe } from "../html";
import type { ReglagesPorte } from "../reglages";
import type { ContenuPorte, ContextePorte, ResultatBrut } from "../types";

// Nombres écrits en lettres, liste fermée : unités, dizaines, composés usuels et « -aine ».
const NOMBRE_LETTRES =
  "(?:(?:vingt|trente|quarante|cinquante|soixante)(?:[-\\s]+(?:et[-\\s]+)?(?:un|deux|trois|quatre|cinq|six|sept|huit|neuf|dix|onze|douze|treize|quatorze|quinze|seize))?|soixante[-\\s]+dix|quatre[-\\s]+vingts?(?:[-\\s]+(?:un|deux|trois|quatre|cinq|six|sept|huit|neuf|dix|onze|douze|treize|quatorze|quinze|seize))?|deux|trois|quatre|cinq|six|sept|huit|neuf|dix|onze|douze|treize|quatorze|quinze|seize|cent|deux\\s+cents?|trois\\s+cents?|quatre\\s+cents?|cinq\\s+cents?)";
const RE_EFFECTIF = new RegExp(
  "(?<![\\p{L}\\d])(?!20[12]\\d\\s)\\d{1,4}\\s*(?:salari[ée]s?|collaborateurs?|employ[ée]s?)(?![\\p{L}\\d])" +
    "|(?<![\\p{L}\\d])" +
    NOMBRE_LETTRES +
    "\\s+(?:salari[ée]s|collaborateurs|employ[ée]s)(?![\\p{L}\\d])" +
    "|(?<![\\p{L}\\d])une?\\s+(?:dizaine|douzaine|quinzaine|vingtaine|trentaine|quarantaine|cinquantaine|soixantaine|centaine)\\s+(?:de\\s+|d['’])(?:salari[ée]s|collaborateurs|employ[ée]s|personnes)(?![\\p{L}\\d])",
  "iu",
);
const RE_ETIQUETTE_TYPE = /\bexemple\s+type\b|\bcas\s+type\b|\bsituation\s+type\b/i;
const RE_RESULTAT = /\d+(?:[.,]\d+)?\s*(?:%|heures?|h\b|jours?|€|euros?|minutes?)/i;
const RE_ANNEE = /\b20[12]\d\b/;
const RE_ANNEE_G = /\b20[12]\d\b/g;
// Points propres au contexte français : liste fermée (un « employeur » seul n'en est pas un).
const RE_ANGLE = new RegExp(
  "(?<![\\p{L}\\d])(?:" +
    [
      "ai\\s*act",
      "r[èe]glement\\s+europ[ée]en",
      "obligations?\\s+de\\s+l['’]employeur",
      "droit\\s+du\\s+travail",
      "cse",
      "fiscalit[ée]",
      "code\\s+du\\s+travail",
      "calendrier\\s+fran[çc]ais",
      "r[éèe]glementation\\s+fran[çc]aise",
      "(?:droit|l[ée]gislation|cadre\\s+juridique|loi)\\s+fran[çc]ais(?:e)?",
      "rgpd",
      "cnil",
      "urssaf",
      "tva",
      "pme\\s+fran[çc]aises?",
      "(?:tpe|entreprises?|employeurs?|dirigeants?)\\s+fran[çc]ai[es]+s?",
      "march[ée]\\s+fran[çc]ais",
      "bpifrance",
      "france\\s+travail",
      "opco",
      "en\\s+euros",
    ].join("|") +
    ")(?![\\p{L}\\d])",
  "iu",
);

// Critère de FORME : un point seulement nommé (« Pensez à la TVA. ») n'est pas un apport.
export const MOTS_MIN_ANGLE = 12;
// Une abréviation (art., M., cf.…) ne termine pas la phrase ; « etc. » suivi d'une majuscule, si.
const RE_FIN_PHRASE =
  /(?<=[.!?])(?<!(?<![\p{L}\d])(?:[Aa]rt|[Aa]l|[Nn]|M|Mme|[Cc]f|[Ee]x)\.)\s+(?=\p{Lu})/u;
const phrases = (t: string): string[] => t.split(RE_FIN_PHRASE);
// Début qui reprend la phrase précédente. « Il » impersonnel (il faut, il y a…) ne reprend rien.
const RE_REPRISE =
  /^(?:(?:Elles?|Ils|Celle-ci|Celui-ci|Ce texte|Cette (?:règle|loi|obligation|taxe|aide)|Ces (?:règles|obligations|textes))(?![\p{L}-])|Il(?![\p{L}'’-])(?!\s+(?:(?:ne\s+|n['’])?(?:faut|est|y\s+a|convient|suffit|reste|existe)|(?:ne\s+)?s['’]agit)(?![\p{L}])))/u;

/** Phrase assez longue, ou phrase courte que la suivante reprend et développe. */
function developpee(p: string, suivante: string | undefined): boolean {
  if (compterMots(p) >= MOTS_MIN_ANGLE) return true;
  if (suivante === undefined || !RE_REPRISE.test(suivante)) return false;
  return compterMots(suivante) >= MOTS_MIN_ANGLE;
}

function hoteInterneOuSousDomaine(href: string, hotes: ReadonlyArray<string>): boolean {
  try {
    const h = new URL(href).hostname.toLowerCase().replace(/\.+$/, "");
    return hotes.some(
      (i) => h === i.toLowerCase() || h.endsWith(`.${i.toLowerCase().replace(/^www\./, "")}`),
    );
  } catch {
    return true;
  }
}

/** `null` = apport vérifié, sinon le motif du refus. Aussi lu par `preparer-sortie.ts`. */
export function verifierApport(
  a: ApportMarque,
  donneePropre: boolean,
  hotes: ReadonlyArray<string>,
): string | null {
  // Texte lu HORS commentaires, comme les liens : un nombre caché dans un commentaire ne compte pas.
  const t = texteDe(nettoyer(a.html));
  switch (a.type) {
    case "A":
      if (!RE_EFFECTIF.test(t)) return "exemple sans effectif de l'entreprise";
      if (!(RE_ETIQUETTE_TYPE.test(t) || RE_RESULTAT.test(t))) {
        return "exemple sans résultat chiffré ni étiquette « exemple type »";
      }
      return null;
    case "B": {
      // Un nombre qui n'est ni une année ni une date : « 2025 », « 12 mars 2024 » ne sont pas un chiffre.
      const sansDates = t
        .replace(
          /\b\d{1,2}\s+(?:janvier|f[ée]vrier|mars|avril|mai|juin|juillet|ao[ûu]t|septembre|octobre|novembre|d[ée]cembre)\s+20[12]\d\b/gi,
          " ",
        )
        .replace(/\b\d{1,2}\/\d{1,2}\/20[12]\d\b/g, " ")
        .replace(/\b20[12]\d-\d{1,2}-\d{1,2}\b/g, " ")
        .replace(
          /\b(?:1er|premier)\s+(?:janvier|f[ée]vrier|mars|avril|mai|juin|juillet|ao[ûu]t|septembre|octobre|novembre|d[ée]cembre)\s+20[12]\d\b/gi,
          " ",
        )
        .replace(RE_ANNEE_G, " ");
      if (!/\d/.test(sansDates)) return "chiffre sourcé sans nombre";
      // Liens lus hors commentaires ; un sous-domaine d'un hôte interne n'est pas une source externe.
      const externes = liens(nettoyer(a.html)).filter(
        (l) => estExterne(l.href, hotes) && !hoteInterneOuSousDomaine(l.href, hotes),
      );
      if (externes.length === 0) {
        return "chiffre sans lien vers une source externe";
      }
      if (!RE_ANNEE.test(t)) return "chiffre sans date de la source";
      return null;
    }
    case "C": {
      if (!RE_ANGLE.test(t)) return "angle sans point propre au contexte français";
      const ph = phrases(t);
      return ph.some((p, i) => RE_ANGLE.test(p) && developpee(p, ph[i + 1]))
        ? null
        : `angle seulement nommé : une phrase d'au moins ${MOTS_MIN_ANGLE} mots doit le développer`;
    }
    case "D":
      return donneePropre
        ? null
        : "donnée propre indisponible : aucune donnée réelle (jamais simulée)";
  }
}

const norme = (t: string): string => t.replace(/\s+/g, " ").trim().toLowerCase();

/**
 * Un apport conservé dans la sortie du job ne compte que si le corps publié le contient : son
 * texte en entier, et chacun de ses liens. Une sortie forgée ou un texte réécrit depuis ne passe pas.
 */
export function apportPresentDansLeCorps(a: ApportMarque, corpsHtml: string): boolean {
  const corps = nettoyer(corpsHtml);
  const t = norme(texteDe(nettoyer(a.html)));
  if (t === "" || !norme(texteDe(corps)).includes(t)) return false;
  const hrefs = new Set(liens(corps).map((l) => l.href));
  return liens(nettoyer(a.html)).every((l) => hrefs.has(l.href));
}

function apportsDuContenu(c: ContenuPorte): ApportMarque[] {
  const marques = extraireApports(c.corpsHtml);
  const vus = new Set(marques.map((a) => `${a.type}|${norme(a.html)}`));
  const conserves = (c.apportsConserves ?? []).filter(
    (a) => !vus.has(`${a.type}|${norme(a.html)}`) && apportPresentDansLeCorps(a, c.corpsHtml),
  );
  return [...marques, ...conserves];
}

export function evaluerB07(c: ContenuPorte, x: ContextePorte, r: ReglagesPorte): ResultatBrut {
  const apports = apportsDuContenu(c);
  if (apports.length === 0) {
    return {
      statut: "echec",
      raison: `Aucun apport original marqué : ${r.apportsMin} apports distincts exigés.`,
      preuves: [],
    };
  }
  const valides = new Set<TypeApport>();
  const preuves: string[] = [];
  for (const a of apports) {
    const refus = verifierApport(a, x.donneeProprePresente === true, x.hotesInternes);
    if (refus === null) {
      valides.add(a.type);
      preuves.push(`${a.type} : vérifié`);
    } else {
      preuves.push(`${a.type} : ${refus}`);
    }
  }
  // § 8 : « A seul ne suffit pas » ; D est un apport SUPPLÉMENTAIRE. Il faut au moins un B ou un C vérifié.
  if (!valides.has("B") && !valides.has("C")) {
    return {
      statut: "echec",
      raison:
        "Aucun chiffre sourcé (B) ni angle PME française (C) vérifié : A et D ne suffisent pas.",
      preuves,
    };
  }
  if (valides.size < r.apportsMin) {
    return {
      statut: "echec",
      raison: `${valides.size} apport(s) distinct(s) vérifié(s), ${r.apportsMin} exigés.`,
      preuves,
    };
  }
  return { statut: "ok", raison: null, preuves };
}
