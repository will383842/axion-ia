/**
 * Lecture des phrases de l'article et exemptions du vérificateur (identité maison, nombres admis hors
 * dossier). Partagé par le vérificateur de faits et la vérification ciblée. Module PUR.
 */

import { texteAffiche } from "./commun";
import { DEROULE_JOURNEE_IA, ZONE_LANGUES_JOURNEE_IA } from "@/content/journee-ia-commun";
import { OFFRE_JOURNEE_IA } from "@/content/offre";
import { IDENTITE_LEGALE } from "@/lib/identite-legale-ssot";
import { IDENTITE_ENTREPRISE } from "../../brand/guide-conviction";
import {
  chiffresAdmis,
  chiffresDeLIntertitre,
  chiffresPosesDansLExemple,
  cleAdmise,
  marquerBlocsExemple,
  refuseLAdmission,
} from "./chiffres-admis";
import type { Correction } from "./commun";
import { naturesSensibles, porteUnPrixMaison } from "./natures-sensibles";
import { nombresDe } from "./nombres";
import { LOI, PAIEMENT, estOffre, estVerifiable, phrases } from "./phrases-verifiables";
import { normaliserTitre } from "./structure-hn";
import type { EntreeVerification } from "./verificateur-faits";

export const sansBalises = (h: string) =>
  h
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/\s+/g, " ")
    .trim();

export const ENGAGEANT =
  /(?<![\p{L}])(?:nous|notre|nos|clients?|certifi\p{L}*|label\p{L}*|agréé\p{L}*|accrédit\p{L}*|homologu\p{L}*|primée?s?|leader|meilleure?s?|numéro un)(?![\p{L}])/iu;
/** Une phrase à chiffres admis ne porte rien d'autre de sensible, ni parole de la maison. */
export const chiffresSeuls = (phrase: string) =>
  naturesSensibles(phrase).every((n) => n === "chiffre") && !ENGAGEANT.test(phrase);

export interface Phrase {
  readonly texte: string;
  readonly section: Correction["section"];
}

const ACTE_OFFICIEL = /^https?:\/\/eur-lex\.europa\.eu\/eli\/reg\/(\d{4})\/(\d+)\/oj$/;

/**
 * Retire du texte le numéro « AAAA/N » des actes dont `url` est l'adresse officielle, au dossier comme
 * texte de référence : l'adresse le prouve. Lui seul : ni année seule, ni date, seuil ou montant.
 */
export function sansNumeroDActeProuve(
  texte: string,
  faits: ReadonlyArray<{ readonly url: string; readonly texteReference: boolean }>,
  urls: ReadonlyArray<string>,
): string {
  return urls.reduce((t, url) => {
    const m = ACTE_OFFICIEL.exec(url);
    if (!m || !faits.some((f) => f.url === url && f.texteReference)) return t;
    return t.replace(
      new RegExp(`(?<![\\p{N}/])${m[1]}/${m[2]}(?![\\p{N}/]|[.,]\\p{N})`, "gu"),
      " ",
    );
  }, texte);
}

export const segmenterHtml = (html: string): string[] =>
  html.split(/(?=<(?:p|li|td|h2|h3)[\s>])/i).filter((x) => x.trim() !== "");

type TexteLu = Pick<
  EntreeVerification,
  "directAnswer" | "bodyHtml" | "faq" | "faits" | "intertitresDuPlan"
>;

/**
 * Phrases vérifiables de l'article. Un exemple de calcul étiqueté « hypothèses » en est exclu
 * (ses chiffres sont posés, pas sourcés) ; `hypotheses` les rend pour écarter aussi les lignes
 * que le modèle aurait écrites sur elles. Hors de ce bloc, rien ne change. `reste` : tout le texte
 * hors bloc, normalisé, par zone (un fragment d'hypothèse qui y figure aussi n'est pas exempté).
 */
export function lirePhrases(e: TexteLu): {
  verifiables: Phrase[];
  hypotheses: string[];
  reste: string[];
  admises: Phrase[];
} {
  const sortie: Phrase[] = [];
  const hypotheses: string[] = [];
  const reste: string[] = [];
  /** Phrases dont tous les chiffres sont admis hors dossier (`chiffres-admis.ts`). */
  const admises: Phrase[] = [];
  const editeurs = e.faits.map((f) => f.editeur);
  const ajouter = (
    t: string,
    s: Correction["section"],
    admise: (p: string) => boolean = () => false,
  ) => {
    reste.push(normaliserTitre(t));
    for (const p of phrases(t)) {
      if (!estVerifiable(p) || estOffre(p)) continue;
      (admise(p) ? admises : sortie).push({ texte: p, section: s });
    }
  };
  const ajouterHtml = (html: string, s: Correction["section"]) => {
    const segs = segmenterHtml(html);
    const hyp = marquerBlocsExemple(segs, editeurs).map(
      (h, k) => h && !porteUnPrixMaison(sansBalises(segs[k]!)),
    );
    const poses = chiffresPosesDansLExemple(segs, editeurs);
    const titre = /^<h2[^>]*>[\s\S]*?<\/h2>/i.exec(html)?.[0];
    const intertitre = titre === undefined ? "" : sansBalises(titre);
    const duPlan = chiffresDeLIntertitre(
      typeof s === "number" ? (e.intertitresDuPlan?.[s] ?? "") : "",
    );
    const couverte = (texte: string, bloc: string, admis: ReadonlySet<string>) =>
      !refuseLAdmission(bloc, editeurs) &&
      nombresDe(texte).every(
        (n) => !n.annee && (!n.notable || chiffresAdmis(texte, admis).has(cleAdmise(n))),
      );
    const admise = (p: string) => {
      if (LOI.test(p.replace(PAIEMENT, " "))) return false;
      let corps = p;
      if (intertitre !== "" && (p === intertitre || p.startsWith(`${intertitre} `))) {
        if (!couverte(intertitre, titre!, new Set([...poses, ...duPlan]))) return false;
        corps = p.slice(intertitre.length).trim();
        if (corps === "") return true;
      }
      const porteurs = segs.filter((seg, k) => !hyp[k] && sansBalises(seg).includes(corps));
      if (nombresDe(corps).every((n) => !n.notable && !n.annee)) return true;
      return porteurs.length > 0 && porteurs.every((seg) => couverte(corps, seg, poses));
    };
    // Un tableau ne se colle pas au paragraphe suivant : la lecture est coupée après lui.
    const lu = segs.filter((_, k) => !hyp[k]).join("");
    for (const bloc of lu.split(/(?<=<\/table>)/i)) ajouter(sansBalises(bloc), s, admise);
    for (const seg of segs.filter((_, k) => hyp[k])) hypotheses.push(...phrases(sansBalises(seg)));
  };
  ajouter(texteAffiche(e.directAnswer), "directAnswer");
  const positions = [...e.bodyHtml.matchAll(/<h2[\s>]/gi)].map((m) => m.index ?? 0);
  ajouterHtml(e.bodyHtml.slice(0, positions[0] ?? e.bodyHtml.length), "global");
  positions.forEach((d, i) =>
    ajouterHtml(e.bodyHtml.slice(d, positions[i + 1] ?? e.bodyHtml.length), i),
  );
  for (const f of e.faq) ajouter(texteAffiche(`${f.question} ${f.answer}`), "faq");
  return { verifiables: sortie, hypotheses, reste, admises };
}

/**
 * Identité et faits maison : liste FERMÉE de MORCEAUX (séparés par des virgules, points-virgules ou
 * deux-points, dans n'importe quel ordre). Un seul morceau inconnu (chiffre, prix, client, résultat,
 * certification, autre siège, autre nom…) fait sortir la phrase : elle reste contrôlée.
 * `faits-maison-filtre.test.ts` échoue si une constante citée change.
 */
const APOSTROPHES = /['’]/g;
const motif = (t: string) => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(APOSTROPHES, "['’]");
const MAISON = "Axion-IA(?:\\.com)?";
const [NOM, NATURE, FONDATION] = IDENTITE_ENTREPRISE.split(", ").map(motif) as [
  string,
  string,
  string,
];
const FRANCAISE = `(?:${NATURE}|entreprise française)`;
const [ZONE, LANGUES] = ZONE_LANGUES_JOURNEE_IA.split(" ; ").map(motif) as [string, string];
/** `IDENTITE_LEGALE.ville` : le siège, et aucune autre ville. */
const VILLE = motif(IDENTITE_LEGALE.ville);
const JOURNEE = motif(OFFRE_JOURNEE_IA.nom);
const LOCAUX = "(?:vos locaux|les locaux (?:de l['’]entreprise|de vos équipes|des ateliers))";
const SUJET = `(?:(?:${MAISON}|elle) )?`;
/** Lieu, zone, ou les deux à la suite, sans virgule entre eux. */
const LIEU = `(?:dans ${LOCAUX}(?: ${ZONE})?|${ZONE}(?: dans ${LOCAUX})?)`;
/** « les équipes sur leurs tâches » : consigne du guide et `DESCRIPTION_SERVICE_JOURNEE_IA`. */
const TACHES = "sur leurs (?:propres )?tâches(?: réelles)?";
const morceaux = (...p: string[]) => p.map((x) => new RegExp(`^(?:et )?(?:${x})$`, "u"));
/** Lieu : `OFFRE_JOURNEE_IA.deroule.lieu` (content/offre.ts). */
const COMMUNS = [LIEU, LANGUES];
/** L'entreprise et la Journée IA ne se mélangent pas : « la Journée IA met en place » est faux. */
const MORCEAUX_ENTREPRISE = morceaux(
  ...COMMUNS,
  MAISON,
  NOM,
  `(?:${MAISON} est )?(?:une )?${FRANCAISE}`,
  `${MAISON} est une ${FRANCAISE}`,
  `(?:${MAISON}(?: a été| est)? )?${FONDATION}`,
  `Williams Jullin a fondé ${MAISON}`,
  `${SUJET}a son siège à ${VILLE}`,
  `Le siège d['’]${MAISON} est à ${VILLE}`,
  `depuis son siège (?:de|à) ${VILLE}`,
  `${SUJET}intervient ${LIEU}`,
  // Mise en place et formation : `DESCRIPTION_ENTITE_FR`, `DESCRIPTION_SERVICE_JOURNEE_IA`.
  `${SUJET}met en place des solutions sur mesure`,
  `${SUJET}forme (?:les|vos) équipes(?: ${TACHES})?`,
);
const MORCEAUX_JOURNEE = morceaux(
  ...COMMUNS,
  `${JOURNEE} (?:se (?:tient|déroule)|a lieu) ${LIEU}`,
  // Déroulé : consigne du guide (`brand/guide-conviction.ts`) et `OFFRE_JOURNEE_IA.deroule`.
  // « La Journée IA » seule : le sujet, quand le lieu le suit entre virgules.
  JOURNEE,
  "(?:(?:réunit|comprend|associe) l['’])?audit de toute l['’]entreprise le matin",
  `(?:la )?formation des équipes ${TACHES} l['’]après-midi`,
  "(?:un )?rapport chiffré en heures et en euros",
);
/** La phrase doit nommer la maison ou son offre : « Le siège est à Grenoble » reste contrôlé. */
const ANCRES = [
  [new RegExp(MAISON, "u"), MORCEAUX_ENTREPRISE],
  [new RegExp(JOURNEE, "u"), MORCEAUX_JOURNEE],
] as const;

export const uneLigne = (t: string) => t.replace(/\s+/g, " ").trim();
const nu = (t: string) => uneLigne(t).replace(APOSTROPHES, "’").replace(/ ?\.$/, "");
/** Les deux phrases du déroulé de la landing, reprises telles quelles (`DEROULE_JOURNEE_IA`). */
const PHRASES_DU_DEROULE = new Set(phrases(DEROULE_JOURNEE_IA).map(nu));

export function estIdentite(phrase: string): boolean {
  const t = nu(phrase);
  if (PHRASES_DU_DEROULE.has(t)) return true;
  const parts = t.split(/ ?[,;:] ?/);
  return ANCRES.some(
    ([ancre, liste]) => ancre.test(t) && parts.every((m) => liste.some((r) => r.test(m))),
  );
}

/**
 * Ce que ce rôle n'exige pas de sourcer, pour la vérification ciblée : l'identité maison, et une
 * phrase dont les seuls chiffres sont admis hors dossier (`chiffres-admis.ts`).
 */
export function exemptionsDuVerificateur(
  e: TexteLu,
): (phrase: string, section: Correction["section"]) => boolean {
  const { verifiables, admises } = lirePhrases(e);
  // La première phrase d'une section est lue avec son intertitre : d'où la fin de texte.
  const figure = (liste: Phrase[], p: string, s: Correction["section"]) =>
    liste.some((x) => x.section === s && (x.texte === p || x.texte.endsWith(` ${p}`)));
  return (p, s) =>
    estIdentite(p) || (figure(admises, p, s) && !figure(verifiables, p, s) && chiffresSeuls(p));
}
