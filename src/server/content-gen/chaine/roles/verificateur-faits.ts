/**
 * R6 · Vérificateur de faits (conception § 3 ; PR C9). Modèle : Sonnet + web.
 *
 * Reprend CHAQUE affirmation vérifiable du texte final (chiffre, année, texte de loi) et la
 * rapproche du dossier de preuves, puis, si absente, de la source rouverte. « En cas de doute,
 * a_retirer ». Le modèle remplit le tableau ; le CODE :
 *  - extrait lui-même les phrases vérifiables : une phrase chiffrée que le modèle n'a pas
 *    examinée est À RETIRER (fail-closed) ;
 *  - rétrograde tout « confirme » dont la source n'est ni au dossier ni lue par l'outil, ou dont
 *    l'extrait est introuvable dans la source ;
 *  - teste les liens sortants (réponse 200, pas de redirection vers un autre domaine) ; une erreur
 *    de test = lien mort. Les liens internes ne sont pas testés ;
 *  - distingue le lien NON TESTABLE (site vivant qui refuse les robots : 401, 403, 429, ou 5xx, même
 *    domaine) : accepté, avec un avertissement, seulement si l'appelant le permet ET si l'adresse exacte
 *    a été lue (extrait au dossier, ou source lue avec texte pendant ce passage). Sinon : lien mort.
 * Toute affirmation non confirmée retourne en réécriture ciblée (corrections localisées).
 * L'appel au modèle et le test de lien sont injectés : aucune entrée-sortie ici.
 */

import {
  CONDITION_GARANTIE,
  GARANTIE_PHRASE,
  ZONE_LANGUES_JOURNEE_IA,
} from "@/content/journee-ia-commun";
import { JOURNEE_IA_TIER } from "@/content/pricing";
import { z } from "zod";
import { IDENTITE_ENTREPRISE } from "../../brand/guide-conviction";
import { motifsAutorite } from "../../fact-check/autorites-sans-source";
import { hote, hotePublic } from "../../fact-check/hote-public";
import type { CodeRefus } from "../codes-refus";
import type { FaitSource } from "./collecteur-faits";
import { dossierDePreuves } from "./dossier-de-preuves";
import {
  CONSIGNE_DONNEES,
  appelerRole,
  encadrerDonnees,
  diagnosticDe,
  lireJsonAvecUneCorrection,
  listeFermee,
  normaliserSection,
  type AppelModele,
  type CompteurCout,
  type Correction,
  hrefsDe,
  texteAffiche,
} from "./commun";
import { estOffre, estVerifiable, phrases } from "./phrases-verifiables";
import { LONGUEUR_MIN_AFFIRMATION, correspond } from "./correspondance-phrases";
import { schemaJsonDe } from "./schema-json";
import { nombresDe } from "./nombres";
import {
  CODE_NON_EXAMINEE,
  LIBELLE_NATURE,
  MOTIF_NUANCE_SENSIBLE,
  naturesSensibles,
} from "./natures-sensibles";
import { marquerBlocsExemple } from "./chiffres-admis";
import { avecReperes } from "./reperes-droit";
import {
  LIBELLE_CONDITION,
  MOTIF_CONDITION_ABSENTE,
  MOTIF_CONTRADICTION,
  MOTIF_REGLE_NON_CONFIRMEE,
  affinite,
  conditionsAbsentes,
  contredit,
  estMotifDeRegle,
  estPerimee,
  estRegle,
  ligneEstRegle,
  estSourceOfficielle,
  porteeConnue,
  prouveUneRegle,
} from "../../fact-check/regles-en-vigueur";
import { porteUnPrixMaison } from "./natures-sensibles";

import {
  ENGAGEANT,
  chiffresSeuls,
  estIdentite,
  lirePhrases,
  sansBalises,
  segmenterHtml,
  uneLigne,
  type Phrase,
  sansNumeroDActeProuve,
} from "./lecture-verification";

export { CODE_NON_EXAMINEE };
import { CODE_A_NUANCER, nuanceToleree, sansFamilleSensible } from "./nuance-sans-risque";
import { phraseSurLExemple } from "./phrase-sur-l-exemple";
import { nombresSansEquivalent } from "./nombres-equivalents";
import { decouperSections } from "./redacteur";
import { normaliserTitre } from "./structure-hn";

export { hotePublic };

export const PLAFOND_RECHERCHES_VERIFICATION = 6;
export const MAX_LECTURES_VERIFICATION = 6;

export const CODES_VERIF = [
  "fait_non_source",
  "chiffre_retire",
  "lien_mort",
] as const satisfies ReadonlyArray<CodeRefus>;
export type CodeRefusVerif = (typeof CODES_VERIF)[number];

export interface ResultatLien {
  readonly statut: number;
  readonly urlFinale: string;
}

export interface EntreeVerification {
  readonly directAnswer: string;
  readonly bodyHtml: string;
  readonly faq: ReadonlyArray<{ readonly question: string; readonly answer: string }>;
  readonly faits: ReadonlyArray<FaitSource>;
  /** Intertitres du plan, dans l'ordre : leurs nombres sont admis dans le H2 du même rang. */
  readonly intertitresDuPlan?: ReadonlyArray<string>;
  /**
   * Suit les redirections et rend le statut final et l'URL finale ; lève en cas d'erreur réseau.
   * CONTRAT (anti-SSRF) : l'implémentation suit les redirections À LA MAIN et refuse, à chaque saut,
   * `hotePublic` faux ou une adresse résolue privée (127/8, 10/8, 172.16/12, 192.168/16, 169.254/16).
   */
  readonly testerLien: (url: string) => Promise<ResultatLien>;
  /** Date de publication visée : une règle de droit doit valoir ce jour-là. */
  readonly maintenant?: Date;
  /** C44 : absent ou faux, un lien non testable reste un lien mort (voie dépôt inchangée). */
  readonly accepterLiensNonTestables?: boolean;
}

export type MotifLien =
  | "statut_http"
  | "redirection_autre_domaine"
  | "hote_non_public"
  | "aucune_reponse"
  | "non_testable_hors_dossier";

/** Refus d'un robot ou panne passagère : dit que le site répond, pas que la page est morte. */
export function statutNonTestable(statut: number): boolean {
  // 202 : EUR-Lex répond ainsi aux robots sur une page qui existe.
  return [202, 401, 403, 429].includes(statut) || (statut >= 500 && statut <= 599);
}

export type VerdictAffirmation = "confirme" | "a_retirer" | "a_nuancer";
export type MotifVerif =
  | "non_examinee"
  | "source_non_reconnue"
  | "extrait_introuvable"
  | "jugement_modele"
  | typeof MOTIF_REGLE_NON_CONFIRMEE
  | typeof MOTIF_CONDITION_ABSENTE;

export interface LigneVerification {
  readonly affirmation: string;
  readonly section: Correction["section"];
  readonly verdict: VerdictAffirmation;
  readonly sourceUrl: string | null;
  readonly motif: MotifVerif | null;
}

export type ResultatVerification =
  | {
      readonly verdict: "verifie" | "a_corriger";
      readonly tableau: ReadonlyArray<LigneVerification>;
      readonly corrections: ReadonlyArray<Correction>;
      readonly liensMorts: ReadonlyArray<string>;
      /**
       * C44 : liens non testables acceptés (à ouvrir par la personne qui relit), phrases « à nuancer »
       * et phrases non examinées. Jamais bloquant ; les deux dernières imposent la relecture humaine.
       */
      readonly avertissements?: ReadonlyArray<Correction>;
      readonly codeRefus: CodeRefusVerif | null;
    }
  | { readonly verdict: "illisible"; readonly raison: string; readonly diagnostic?: string };

export const VERDICTS_AFFIRMATION = ["confirme", "a_retirer", "a_nuancer"] as const;
export const SECTIONS_SPECIALES_VERIF = ["directAnswer", "faq", "global"] as const;

/** Plafond de sortie de l'appel du rôle, repris tel quel par son éventuelle correction JSON. */
const MAX_TOKENS_VERIFICATEUR = 12000;

const sortieSchema = z
  .object({
    affirmations: z
      .array(
        z
          .object({
            affirmation: z.string().trim().min(1),
            section: z.preprocess(
              (v) => normaliserSection(v, SECTIONS_SPECIALES_VERIF),
              z.union([
                z.number().int().min(0),
                z.literal("directAnswer"),
                z.literal("faq"),
                z.literal("global"),
              ]),
            ) as z.ZodType<number | (typeof SECTIONS_SPECIALES_VERIF)[number]>,
            verdict: listeFermee(VERDICTS_AFFIRMATION, {
              confirmee: "confirme",
              valide: "confirme",
              exact: "confirme",
              verifie: "confirme",
              retirer: "a_retirer",
              supprimer: "a_retirer",
              "a supprimer": "a_retirer",
              nuancer: "a_nuancer",
              nuance: "a_nuancer",
              "a nuancer": "a_nuancer",
            }),
            sourceUrl: z.string().nullable().optional(),
            extrait: z.string().nullable().optional(),
            // Commentaire du modèle : jamais recopié dans l'article ni dans un libellé ; il ne suit que la
            // cible d'un avis « à nuancer », pour l'éditeur.
            remarque: z.string().nullable().optional(),
          })
          .strict(),
      )
      .max(80),
    /** Deux phrases de l'article qui se contredisent ; mal formé : ignoré, sans perdre le reste. */
    contradictions: z
      .array(
        z.object({
          passageA: z.string().trim().min(1),
          passageB: z.string().trim().min(1),
          fait: z.string().trim().max(200).nullish(),
          fautif: z.enum(["A", "B"]).nullish().catch(null),
        }),
      )
      .max(10)
      .nullish()
      .catch(undefined),
  })
  .strict();

/** Faits de l'offre lus dans les constantes du code : langues, durée, remboursement. Aucun prix. */
const FAITS_MAISON = [
  `Journée IA : ${JOURNEE_IA_TIER.durationFr}, ${ZONE_LANGUES_JOURNEE_IA}.`,
  GARANTIE_PHRASE,
  CONDITION_GARANTIE,
].join("\n");

export const SYSTEM_VERIFICATEUR = [
  "Tu es le vérificateur de faits d'une équipe éditoriale. Tu reprends CHAQUE affirmation vérifiable de l'article (chiffre, date, nom propre, texte de loi) et tu la rapproches du dossier de preuves ; si elle n'y est pas, tu rouvres la source avec web_search et web_fetch.",
  "Pour chaque affirmation : affirmation (copie EXACTE d'une phrase de l'article, sans rien ajouter ni reformuler, jamais de commentaire entre parenthèses ; ton commentaire éventuel va dans remarque, un texte court), section (index du H2 en partant de 0, ou directAnswer, faq, global), verdict (confirme, a_retirer, a_nuancer), sourceUrl et extrait (copie exacte d'une phrase de la source) quand tu confirmes. En cas de doute : a_retirer.",
  `Valeurs admises (copie-les exactement) : verdict = ${VERDICTS_AFFIRMATION.join(", ")} ; section = un index de H2 (entier à partir de 0) ou ${SECTIONS_SPECIALES_VERIF.join(", ")}.`,
  "Examine aussi chaque phrase vérifiable de la FAQ, une par une.",
  "Une généralité sur des tiers (« Les éditeurs oublient… », « Les guides s'arrêtent… ») ou une phrase sur « nos cas » est une affirmation à prouver : sans source qui la porte, a_retirer.",
  "RÈGLE DE DROIT, fiscale, sociale ou tarif réglementé : ne la confirme que sur un site OFFICIEL (service-public.fr, impots.gouv.fr, legifrance.gouv.fr, urssaf.fr, cnil.fr, cre.fr, energie-mediateur.fr, autre .gouv.fr, europa.eu), ouvert si le dossier ne l'a pas, et seulement si elle vaut à la date de publication. Une page d'éditeur ou de cabinet ne suffit jamais. Un droit ou une obligation que la source réserve (taille, chiffre d'affaires, option à demander) sans que la phrase le dise : a_retirer, et nomme la condition dans remarque.",
  "COHÉRENCE : compare aussi les phrases de l'article ENTRE ELLES, FAQ et tableaux compris. Deux phrases qui ne peuvent pas être vraies ensemble (un poste dit fixe ici, compté au volume là ; deux seuils, deux dates pour la même chose) vont dans contradictions : passageA et passageB (copies EXACTES de deux phrases de l'article), fait (le point en cause), fautif (A ou B si le dossier ou une source lue contredit cette phrase, sinon absent). Une nuance ou une exception annoncée n'est pas une contradiction. Aucune : liste vide.",
  "Ne relève pas une définition de métier d'usage courant (« Une bavure est… »), sauf si elle est fausse.",
  "Le bloc identite-maison donne l'identité de l'éditeur : cette identité est connue, ne la relève pas. En revanche, tout chiffre, résultat, client, classement ou superlatif sur l'entreprise reste à vérifier.",
  "Le bloc faits-maison donne des faits établis sur l'offre de la maison : une affirmation qui les redit sans les changer n'est pas sans preuve, ne la relève pas. Toute autre affirmation sur l'offre reste à vérifier.",
  CONSIGNE_DONNEES,
  'Réponds uniquement par un objet JSON : {"affirmations":[...],"contradictions":[...]} (80 affirmations au plus, 10 contradictions au plus). Exemple : {"affirmations":[{"affirmation":"Le délai maximal est de 60 jours.","section":1,"verdict":"confirme","sourceUrl":"https://exemple.gouv.fr/page","extrait":"…phrase exacte de la source…","remarque":"La source précise une exception."}]}.',
].join("\n\n");

/**
 * L'affirmation couvre la phrase : elle lui correspond, ou la phrase est l'une de ses phrases
 * ENTIÈRES (ligne groupée).
 */
function couvre(phrase: string, affirmation: string, titres: ReadonlyArray<string>): boolean {
  // La première phrase d'une section est lue avec son intertitre : sans lui, seulement s'il ne
  // porte lui-même rien à vérifier.
  const titre = titres.find(
    (t) => phrase.startsWith(`${t} `) && !estVerifiable(t) && naturesSensibles(t).length === 0,
  );
  const cherche = normaliserTitre(titre === undefined ? phrase : phrase.slice(titre.length + 1));
  return (
    correspond(phrase, affirmation) ||
    phrases(affirmation).some((x) => normaliserTitre(x) === cherche)
  );
}

/** Au-delà, une ligne « confirme » est trop grosse pour prouver que chaque phrase a été jugée. */
const MAX_PHRASES_GROUPEES = 3;
const couvreLigne = (
  phrase: string,
  l: LigneVerification,
  titres: ReadonlyArray<string>,
): boolean =>
  !(l.verdict === "confirme" && phrases(l.affirmation).length > MAX_PHRASES_GROUPEES) &&
  couvre(phrase, l.affirmation, titres);

const intertitresDe = (html: string): string[] =>
  [...html.matchAll(/<h[23][^>]*>([\s\S]*?)<\/h[23]>/gi)]
    .map((m) => sansBalises(m[1] ?? ""))
    .filter((t) => t !== "");

/** Phrases du texte affiché, hors titres et blocs d'exemple, retenues par `garder`. */
function phrasesHorsExemple(e: EntreeVerification, garder: (p: string) => boolean): Phrase[] {
  const sortie: Phrase[] = [];
  const ajouter = (t: string, s: Correction["section"]) => {
    for (const p of phrases(t)) if (garder(p)) sortie.push({ texte: p, section: s });
  };
  const ajouterHtml = (html: string, s: Correction["section"]) => {
    const segs = segmenterHtml(html);
    const hyp = marquerBlocsExemple(
      segs,
      e.faits.map((f) => f.editeur),
    );
    segs.forEach((seg, k) => {
      if (!hyp[k] && !/^<h[23]/i.test(seg)) ajouter(sansBalises(seg), s);
    });
  };
  ajouter(texteAffiche(e.directAnswer), "directAnswer");
  const debuts = [...e.bodyHtml.matchAll(/<h2[\s>]/gi)].map((m) => m.index ?? 0);
  ajouterHtml(e.bodyHtml.slice(0, debuts[0] ?? e.bodyHtml.length), "global");
  debuts.forEach((d, i) => ajouterHtml(e.bodyHtml.slice(d, debuts[i + 1] ?? e.bodyHtml.length), i));
  for (const f of e.faq) ajouter(texteAffiche(f.answer), "faq");
  return sortie;
}

/** Règles affirmées hors des phrases : intertitres, et lignes de tableau lues avec leurs en-têtes. */
function reglesEnTitreOuTableau(e: EntreeVerification): Phrase[] {
  const sortie: Phrase[] = [];
  const debuts = [0, ...[...e.bodyHtml.matchAll(/<h2[\s>]/gi)].map((m) => m.index ?? 0)];
  debuts.forEach((d, i) => {
    const zone = e.bodyHtml.slice(d, debuts[i + 1] ?? e.bodyHtml.length);
    const section: Correction["section"] = i === 0 ? "global" : i - 1;
    for (const texte of intertitresDe(zone)) if (estRegle(texte)) sortie.push({ texte, section });
    for (const [table] of zone.matchAll(/<table(?=[\s>])[\s\S]*?<\/table>/gi)) {
      const [entete = [], ...lignes] = [
        ...table.matchAll(/<tr(?=[\s>])[^>]*>([\s\S]*?)<\/tr>/gi),
      ].map((l) =>
        [...(l[1] ?? "").matchAll(/<(t[hd])(?=[\s>])[^>]*>([\s\S]*?)<\/\1>/gi)].map((c) =>
          sansBalises(c[2] ?? ""),
        ),
      );
      for (const cases of lignes) {
        const texte = cases.map((c, k) => (entete[k] ? `${entete[k]} : ${c}` : c)).join(" ; ");
        if (ligneEstRegle(texte)) sortie.push({ texte, section });
      }
    }
  });
  return sortie;
}

/**
 * Phrases sensibles SANS chiffre ni texte de loi (organisme, financement, résultat, promesse, santé…),
 * hors blocs d'exemple : si le modèle ne les a pas examinées, elles sont signalées, jamais retirées.
 */
const phrasesSensiblesNonVerifiables = (e: EntreeVerification): Phrase[] =>
  phrasesHorsExemple(e, (p) => !estVerifiable(p) && naturesSensibles(p).length > 0);

const phrasesVerifiables = (e: EntreeVerification): Phrase[] => lirePhrases(e).verifiables;

/**
 * Phrase sans risque : ni chiffre, ni texte de loi, ni nature sensible, ni nom propre ou adresse, ni
 * client, certification, classement ou parole de la maison. Seule une telle phrase, confirmée par le
 * modèle mais sans source retrouvée, reste une note au lieu d'être retirée.
 */
const sansRisque = (phrase: string) => {
  const t = uneLigne(phrase);
  return (
    !estVerifiable(t) &&
    naturesSensibles(t).length === 0 &&
    !ENGAGEANT.test(t) &&
    sansFamilleSensible(t) &&
    // Majuscule ailleurs qu'en tête, chiffre, ou nom de domaine.
    !/.\p{Lu}|\p{Nd}|\p{L}\.\p{Ll}{2}/u.test(t)
  );
};

/** « Un/Une X[, ou Y,] est / désigne / reste… » */
const FORME_DEFINITION =
  /^(?:Un|Une)\s+[^,.;:!?]+(?:,\s*ou\s+[^,.;:!?]+,)?\s+(?:est|désigne|reste)\s/u;

/**
 * Vocabulaire FERMÉ d'une remarque qui dit seulement « pas de source au dossier ». Tout autre mot
 * (« faux », « inexact », « erroné », « contredit »…) garde la ligne bloquante.
 */
const MOTS_D_ABSENCE: ReadonlySet<string> = new Set(
  (
    "a absent absente affirmation article au aucun aucune ce cette confirme confirmée couvre dans de " +
    "des disponible dossier du elle en est figure figurent fourni fournie il l la le les mentionnée " +
    "n ne ni non pas pour présent présente preuve preuves retrouvée source sources sourcée trouvée " +
    "trouve un une vérifiable vérifiée y à étayée définition phrase"
  ).split(" "),
);

export function neDitQueLAbsenceDeSource(remarque: string): boolean {
  if (/[^\p{L}\s.,;:'’"«»()-]/u.test(remarque)) return false;
  const vus = remarque.toLowerCase().match(/\p{L}+/gu) ?? [];
  return (
    vus.every((m) => MOTS_D_ABSENCE.has(m)) &&
    vus.some((m) => /^(?:sources?|sourcée|dossier)$/.test(m)) &&
    vus.some((m) => /^(?:aucune?|pas|non|absente?|ne|n)$/.test(m))
  );
}

/** Les phrases de l'article qui contiennent cette affirmation (mots entiers). */
function phrasesPorteuses(e: EntreeVerification, affirmation: string): string[] {
  const blocs = [
    e.directAnswer,
    ...segmenterHtml(e.bodyHtml),
    ...e.faq.flatMap((f) => [f.question, f.answer]),
  ];
  const cherche = normaliserTitre(affirmation);
  return blocs
    .flatMap((b) => phrases(sansBalises(b)))
    .filter((p) => ` ${normaliserTitre(p)} `.includes(` ${cherche} `));
}

/** L'affirmation ET chaque phrase de l'article qui la contient ne disent que l'identité maison. */
function neDitQueLIdentite(e: EntreeVerification, affirmation: string): boolean {
  if (!estIdentite(affirmation)) return false;
  const porteuses = phrasesPorteuses(e, affirmation);
  return porteuses.length > 0 && porteuses.every(estIdentite);
}

/** Au-delà, une cellule est une phrase, pas un libellé. */
const MOTS_MAX_ETIQUETTE = 4;

/** Seules de vraies balises partent (« < 5 » reste) ; mêmes blancs que dans l'article. */
const sansBalisesRecopiees = (t: string) =>
  sansBalises(t.replace(/<!--[\s\S]*?-->|<\/?[a-z][^<>]*>/gi, " ").replace(/</g, "&lt;")).replace(
    /&lt;/g,
    "<",
  );

export async function verifierFaits(
  entree: EntreeVerification,
  appel: AppelModele,
  compteur: CompteurCout,
): Promise<ResultatVerification> {
  // Repères de droit et de normes au dossier, seulement si le texte en parle.
  const e = avecReperes(entree, [
    entree.directAnswer,
    entree.bodyHtml,
    ...entree.faq.map((f) => `${f.question} ${f.answer}`),
  ]);
  const reponse = await appelerRole(appel, compteur, "verificateur", {
    system: SYSTEM_VERIFICATEUR,
    user: [
      encadrerDonnees(
        "article",
        `${e.directAnswer}\n\n${e.bodyHtml}\n\n${e.faq.map((f) => `${f.question} ${f.answer}`).join("\n")}`,
      ),
      encadrerDonnees("identite-maison", IDENTITE_ENTREPRISE),
      encadrerDonnees("faits-maison", FAITS_MAISON),
      encadrerDonnees("dossier-de-preuves", dossierDePreuves(e.faits)),
    ].join("\n\n"),
    maxTokens: MAX_TOKENS_VERIFICATEUR,
    outils: ["web_search", "web_fetch"],
    maxRecherches: PLAFOND_RECHERCHES_VERIFICATION,
    maxLectures: MAX_LECTURES_VERIFICATION,
    schemaJson: schemaJsonDe(sortieSchema),
    // Le vérificateur confirme aussi avec les URL des faits du collecteur fournies dans sa consigne.
    urlsAutorisees: e.faits.map((f) => f.url),
  });
  const lu = await lireJsonAvecUneCorrection(
    appel,
    compteur,
    "verificateur",
    reponse,
    sortieSchema,
    MAX_TOKENS_VERIFICATEUR,
    // Jamais de raccourci des affirmations à vérifier : couper la fin laisserait passer un chiffre non vérifié.
    { tableauxIntacts: ["affirmations"] },
  );
  if (!lu.ok)
    return {
      verdict: "illisible",
      raison: `Vérification illisible (${lu.raison})`,
      ...diagnosticDe(lu),
    };

  const pages = new Map<string, string>([
    ...e.faits.map((f) => [f.url, f.extrait] as const),
    ...(reponse.sources ?? []).map((s) => [s.url, s.texte ?? ""] as const),
  ]);
  /** Années de publication des sources citées (datePublication du dossier) : une année tirée de là est admise. */
  const anneesDePublication = (urls: ReadonlyArray<string>) =>
    new Set(
      e.faits
        .filter((f) => urls.includes(f.url))
        .map((f) => Number(f.datePublication.slice(0, 4)))
        .filter((n) => Number.isInteger(n)),
    );
  const textePage = (url: string) =>
    normaliserTitre(
      [pages.get(url) ?? "", ...e.faits.filter((f) => f.url === url).map((f) => f.extrait)].join(
        " ",
      ),
    );

  /**
   * Texte où une phrase citée doit figurer en entier : la page réellement relue SEULE si elle a du texte,
   * sinon tous les extraits du dossier à cette adresse.
   */
  const textesDe = (url: string): string[] => {
    const relues = (reponse.sources ?? [])
      .filter((s) => s.url === url)
      .map((s) => s.texte ?? "")
      .filter((t) => t.trim() !== "");
    return relues.length > 0
      ? relues
      : e.faits
          .filter((f) => f.url === url)
          .map((f) => f.extrait)
          .filter((t) => t.trim() !== "");
  };

  const { hypotheses, reste, admises } = lirePhrases(e);
  /** Chaque phrase de l'article visée est sans risque, ou ne porte que des chiffres admis. */
  const notable = (affirmation: string) => {
    const porteuses = phrasesPorteuses(e, affirmation);
    return (
      porteuses.length > 0 &&
      porteuses.every(
        (p) => sansRisque(p) || (chiffresSeuls(p) && admises.some((a) => a.texte.endsWith(p))),
      )
    );
  };
  /**
   * Définition de métier écartée faute de source seulement : phrase ENTIÈRE, sans chiffre, loi,
   * obligation ni nom propre (`sansRisque`).
   */
  const definitionSansSource = (affirmation: string, remarque: string | null | undefined) => {
    const porteuses = phrasesPorteuses(e, affirmation);
    return (
      !!remarque &&
      neDitQueLAbsenceDeSource(remarque) &&
      porteuses.length > 0 &&
      porteuses.every(
        (p) =>
          normaliserTitre(p) === normaliserTitre(affirmation) &&
          FORME_DEFINITION.test(uneLigne(p)) &&
          sansRisque(p),
      )
    );
  };
  const contient = (texte: string, cherche: string) => ` ${texte} `.includes(` ${cherche} `);
  /** Phrase d'hypothèse, ou fragment (mots entiers) d'UNE d'elles absent du reste de l'article. */
  const estHypothese = (affirmation: string) => {
    if (hypotheses.some((h) => correspond(h, affirmation))) return true;
    const a = normaliserTitre(affirmation);
    return (
      a.length >= LONGUEUR_MIN_AFFIRMATION &&
      hypotheses.some((h) => contient(normaliserTitre(h), a)) &&
      !reste.some((t) => contient(t, a))
    );
  };
  /** Balises retirées DÈS la lecture : une phrase recopiée avec son lien retrouve la sienne. */
  const lues = lu.valeur.affirmations
    .map((a) => ({ ...a, affirmation: sansBalisesRecopiees(a.affirmation) }))
    .filter((a) => a.affirmation !== "");
  /** Remarque et extrait du modèle, par ligne du tableau (« à nuancer » : pour l'éditeur). */
  const dites = new Map<LigneVerification, (typeof lues)[number]>();
  /** Lignes « à nuancer » sur une phrase sans risque : avertissement seulement. */
  const tolerees = new Set<LigneVerification>();
  /** Libellés de tableau : rien à retirer ni à corriger, simple note. */
  const etiquettes = new Set<LigneVerification>();
  const cellules = new Set(
    [...e.bodyHtml.matchAll(/<(t[hd])(?=[\s>])[^>]*>([\s\S]*?)<\/\1>/gi)].map((m) =>
      normaliserTitre(sansBalises(m[2] ?? "")),
    ),
  );
  const estEtiquette = (affirmation: string) => {
    const n = normaliserTitre(affirmation);
    return (
      n !== "" &&
      n.split(" ").length <= MOTS_MAX_ETIQUETTE &&
      cellules.has(n) &&
      !/\p{Nd}/u.test(affirmation) &&
      nombresDe(affirmation).length === 0 &&
      // Organisme par son sigle, hors tailles d'entreprise.
      !/(?<!\p{L})(?!TPE|PME|ETI)\p{Lu}{3,}/u.test(affirmation) &&
      motifsAutorite(affirmation).length === 0 &&
      naturesSensibles(affirmation).length === 0
    );
  };
  /** Parmi elles, les phrases sur l'exemple chiffré : rien n'est demandé à l'éditeur. */
  const surExemple = new Set<LigneVerification>();
  const surLExemple = (a: { affirmation: string; remarque?: string | null | undefined }) => {
    const porteuses = phrasesPorteuses(e, a.affirmation);
    return (
      (!a.remarque || neDitQueLAbsenceDeSource(a.remarque)) &&
      porteuses.length > 0 &&
      porteuses.every(
        (p) =>
          normaliserTitre(p) === normaliserTitre(a.affirmation) &&
          phraseSurLExemple(
            e.bodyHtml,
            p,
            e.faits.map((f) => f.editeur),
          ),
      )
    );
  };
  const tableau: LigneVerification[] = lues
    .filter((a) => !estHypothese(a.affirmation))
    // Proposition de la maison, mot pour mot : un fait du code, pas une affirmation à sourcer.
    .filter((a) => {
      const porteuses = phrasesPorteuses(e, a.affirmation);
      return !(porteuses.length > 0 ? porteuses.every(estOffre) : estOffre(a.affirmation));
    })
    .map((a) => {
      let verdict: VerdictAffirmation = a.verdict;
      let motif: MotifVerif | null = a.verdict === "confirme" ? null : "jugement_modele";
      if (a.verdict === "confirme") {
        const url = a.sourceUrl ?? "";
        if (!url || !pages.has(url)) {
          verdict = "a_retirer";
          motif = "source_non_reconnue";
        } else if (
          !a.extrait ||
          normaliserTitre(a.extrait).length < 15 ||
          !textePage(url).includes(normaliserTitre(a.extrait))
        ) {
          verdict = "a_retirer";
          motif = "extrait_introuvable";
        } else {
          // Chaque chiffre et chaque année de l'affirmation doit figurer dans l'extrait confirmé.
          const anneePub = anneesDePublication([url]);
          const aProuver = sansNumeroDActeProuve(a.affirmation, e.faits, [url]);
          if (nombresSansEquivalent(aProuver, [a.extrait], anneePub, textesDe(url)).length > 0) {
            verdict = "a_retirer";
            motif = "extrait_introuvable";
          }
        }
      }
      // Confirmée par le modèle, sans risque, mais sans source retrouvée : note, jamais retrait.
      const noteSeule =
        a.verdict === "confirme" && verdict === "a_retirer" && notable(a.affirmation);
      const definition =
        a.verdict === "a_retirer" && definitionSansSource(a.affirmation, a.remarque);
      const etiquette = a.verdict !== "confirme" && estEtiquette(a.affirmation);
      if (noteSeule || definition || etiquette) verdict = "a_nuancer";
      const ligne: LigneVerification = {
        affirmation: a.affirmation,
        section: a.section,
        verdict,
        sourceUrl: a.sourceUrl ?? null,
        motif,
      };
      dites.set(ligne, a);
      if (noteSeule || definition || etiquette) tolerees.add(ligne);
      if (etiquette) etiquettes.add(ligne);
      if (
        verdict === "a_nuancer" &&
        motif === "jugement_modele" &&
        nuanceToleree(e, a.affirmation, a.remarque)
      )
        tolerees.add(ligne);
      // Phrase sur le calcul de sa section : pas un fait à sourcer, simple note.
      if (verdict === "a_nuancer" && motif === "jugement_modele" && surLExemple(a)) {
        tolerees.add(ligne);
        surExemple.add(ligne);
      }
      return ligne;
    })
    .filter((l) => !(l.motif === "jugement_modele" && neDitQueLIdentite(e, l.affirmation)));

  const titres = intertitresDe(e.bodyHtml);
  // Fail-closed : toute phrase vérifiable que le modèle n'a pas examinée est à retirer.
  // Une ligne tolérée ne couvre qu'elle-même, à l'identique : jamais un texte voisin.
  for (const p of phrasesVerifiables(e)) {
    const examinee = tableau.some((l) =>
      tolerees.has(l)
        ? normaliserTitre(l.affirmation) === normaliserTitre(p.texte)
        : couvreLigne(p.texte, l, titres),
    );
    if (!examinee) {
      tableau.push({
        affirmation: p.texte,
        section: p.section,
        verdict: "a_retirer",
        sourceUrl: null,
        motif: "non_examinee",
      });
    }
  }

  // Chaque phrase vérifiable couverte par une ligne « confirme » : TOUS ses chiffres doivent figurer
  // dans les extraits des lignes qui la couvrent (le contrôle porte sur la phrase de l'article).
  for (const p of phrasesVerifiables(e)) {
    const couvrantes = tableau.filter((l) => !tolerees.has(l) && couvreLigne(p.texte, l, titres));
    if (couvrantes.length === 0 || couvrantes.some((l) => l.verdict !== "confirme")) continue;
    const extraits = couvrantes.flatMap(
      (l) => lues.find((x) => x.affirmation === l.affirmation)?.extrait ?? [],
    );
    const urls = couvrantes.map((l) => l.sourceUrl).filter((u): u is string => u !== null);
    const anneesPub = anneesDePublication(urls);
    const aProuver = sansNumeroDActeProuve(p.texte, e.faits, urls);
    if (nombresSansEquivalent(aProuver, extraits, anneesPub, urls.flatMap(textesDe)).length > 0) {
      tableau.push({
        affirmation: p.texte,
        section: p.section,
        verdict: "a_retirer",
        sourceUrl: null,
        motif: "extrait_introuvable",
      });
    }
  }

  // Règle de droit : confirmée par une source OFFICIELLE valable ce jour-là, et dite avec ses conditions.
  // Le modèle ne suffit pas : un « confirme » sur une page d'éditeur ne prouve aucune règle.
  const manques = new Map<LigneVerification, string>();
  const lueIci = (url: string) =>
    (reponse.sources ?? []).some((s) => s.url === url && (s.texte ?? "").trim() !== "");
  const prouvees = e.faits.filter((f) => prouveUneRegle(f, e.maintenant));
  /** Ce que les sources officielles disent de la règle, et si le modèle l'a confirmée sur l'une d'elles. */
  const preuvesDeRegle = (p: string): { portees: string[]; confirmee: boolean } => {
    // Un fait officiel au moins aussi proche dit le contraire : rien ne prouve plus la phrase.
    const contraire = Math.max(
      0,
      ...prouvees.filter((f) => contredit(p, f.extrait, e.maintenant)).map((f) => affinite(p, f)),
    );
    const duModele = tableau.flatMap((l) => {
      const url = l.sourceUrl ?? "";
      const extrait = dites.get(l)?.extrait ?? "";
      const bonne =
        l.verdict === "confirme" &&
        couvreLigne(p, l, titres) &&
        estSourceOfficielle(url) &&
        !(e.maintenant && estPerimee(extrait, e.maintenant)) &&
        !contredit(p, extrait, e.maintenant) &&
        (contraire === 0 || affinite(p, { enonce: "", extrait }) > contraire) &&
        (lueIci(url) || prouvees.some((f) => f.url === url));
      return bonne ? [porteeConnue(extrait, url, e.faits)] : [];
    });
    if (duModele.length > 0) return { portees: duModele, confirmee: true };
    const proches = prouvees
      .map((f) => ({ f, n: affinite(p, f) }))
      .filter(
        ({ f, n }) =>
          n > contraire &&
          !contredit(p, f.extrait, e.maintenant) &&
          nombresSansEquivalent(
            sansNumeroDActeProuve(p, e.faits, [f.url]),
            [f.extrait],
            anneesDePublication([f.url]),
            textesDe(f.url),
          ).length === 0,
      )
      .sort((a, b) => b.n - a.n);
    return {
      portees: proches.slice(0, 1).map(({ f }) => porteeConnue(f.extrait, f.url, e.faits)),
      confirmee: false,
    };
  };
  /** Règles que le dossier officiel soutient sans que le modèle l'ait dit : au moins un doute. */
  const sansConfirmation: Phrase[] = [];
  const regles = phrasesHorsExemple(
    e,
    (p) => estRegle(p) && !estOffre(p) && !estIdentite(p) && !porteUnPrixMaison(p),
  );
  for (const p of regles) {
    const { portees: preuvesLues, confirmee } = preuvesDeRegle(p.texte);
    const absentes =
      preuvesLues.length === 0
        ? []
        : preuvesLues
            .map((source) => conditionsAbsentes(p.texte, source))
            .reduce((a, b) => (b.length < a.length ? b : a));
    if (preuvesLues.length > 0 && absentes.length === 0) {
      if (!confirmee) sansConfirmation.push(p);
      continue;
    }
    // Déjà « à nuancer », sensible : la correction ciblée puis la dernière vérification la traitent.
    if (
      tableau.some(
        (l) => l.verdict === "a_nuancer" && !tolerees.has(l) && couvreLigne(p.texte, l, titres),
      )
    )
      continue;
    const ligne: LigneVerification = {
      affirmation: p.texte,
      section: p.section,
      verdict: "a_retirer",
      sourceUrl: null,
      motif: preuvesLues.length === 0 ? MOTIF_REGLE_NON_CONFIRMEE : MOTIF_CONDITION_ABSENTE,
    };
    manques.set(ligne, absentes.map((f) => LIBELLE_CONDITION[f]).join(", "));
    // La phrase déjà refusée ou non examinée garde UNE ligne, avec le motif le plus précis.
    // (La première phrase d'une section est lue avec son intertitre.)
    const cle = normaliserTitre(p.texte);
    const deja = tableau.findIndex(
      (l) =>
        l.verdict === "a_retirer" &&
        !tolerees.has(l) &&
        !estMotifDeRegle(l.motif ?? undefined) &&
        l.section === p.section &&
        titres
          .map((t) => `${normaliserTitre(t)} ${cle}`)
          .concat(cle)
          .includes(normaliserTitre(l.affirmation)),
    );
    if (deja >= 0) tableau[deja] = ligne;
    else tableau.push(ligne);
  }

  // Intertitre ou ligne de tableau : rien ne se retire sans casser la page, donc un doute qui les nomme.
  for (const p of reglesEnTitreOuTableau(e)) {
    const { portees, confirmee } = preuvesDeRegle(p.texte);
    if (!confirmee || portees.every((s) => conditionsAbsentes(p.texte, s).length > 0))
      sansConfirmation.push(p);
  }

  // Seul « à retirer » par jugement ou par contrôle de la source bloque ; « à nuancer » et « non
  // examinée » sont des notes : elles n'arrêtent rien mais imposent qu'une personne relise.
  const bloquantes = tableau.filter(
    (l) => l.verdict === "a_retirer" && l.motif !== "non_examinee" && !tolerees.has(l),
  );
  const corrections: Correction[] = bloquantes.map((l) => ({
    section: l.section,
    probleme: `affirmation non confirmée : « ${l.affirmation} »`,
    attendu:
      l.motif === MOTIF_REGLE_NON_CONFIRMEE
        ? "Règle de droit sans source officielle valable aujourd'hui : la retirer, ou la remplacer par un conseil de vérification sans chiffre (« Vérifiez la règle en vigueur auprès de… »), dans le corps ET la FAQ"
        : l.motif === MOTIF_CONDITION_ABSENTE
          ? `Dire dans la même phrase à qui la règle s'applique, avec les chiffres de la source (il manque : ${manques.get(l) ?? "la condition"}) ; sinon retirer la phrase`
          : "Retirer l'affirmation, ou la réécrire avec une source du dossier",
    verification: { affirmation: l.affirmation, motif: l.motif ?? "jugement_modele" },
  }));

  // Deux phrases de l'article qui se contredisent : les deux doivent exister, mot pour mot.
  const contradictions: Correction[] = [];
  const textesSitues = phrasesHorsExemple(e, () => true);
  const passage = (dit: string) => {
    const texte = sansBalisesRecopiees(dit);
    const porteuse = phrasesPorteuses(e, texte)[0];
    if (normaliserTitre(texte).length < LONGUEUR_MIN_AFFIRMATION || porteuse === undefined)
      return null;
    const situe = textesSitues.find((p) => normaliserTitre(p.texte) === normaliserTitre(porteuse));
    return { texte: porteuse, section: situe?.section ?? null };
  };
  for (const c of lu.valeur.contradictions ?? []) {
    const a = passage(c.passageA);
    const b = passage(c.passageB);
    if (!a || !b || normaliserTitre(a.texte) === normaliserTitre(b.texte)) continue;
    const point = c.fait ? ` sur « ${c.fait} »` : "";
    const [fautif, autre] = c.fautif === "B" ? [b, a] : [a, b];
    const cible = {
      motif: MOTIF_CONTRADICTION,
      affirmation: fautif.texte,
      autrePassage: autre.texte,
    };
    if (c.fautif && fautif.section !== null) {
      corrections.push({
        section: fautif.section,
        probleme: `affirmation non confirmée : « ${fautif.texte} »`,
        attendu: `Les sources la contredisent, et l'article dit ailleurs${point} : « ${autre.texte} ». La corriger ou la retirer`,
        verification: cible,
      });
      continue;
    }
    contradictions.push({
      section: fautif.section ?? "global",
      probleme: `${MOTIF_CONTRADICTION} : deux passages se contredisent${point}`,
      attendu: `À trancher avant publication : « ${a.texte} » / « ${b.texte} »`,
      verification: cible,
    });
  }

  // Liens sortants.
  const liensMorts: string[] = [];
  const mort = new Map<string, { motif: MotifLien; statut: number | null }>();
  const nonTestables = new Map<string, number>();
  const signalerMort = (url: string, motif: MotifLien, statut: number | null) => {
    liensMorts.push(url);
    mort.set(url, { motif, statut });
  };
  /** Adresse EXACTE lue : au dossier avec un extrait, ou par l'outil avec du texte pendant ce passage. */
  const lueAlaCollecte = (url: string) =>
    e.faits.some((f) => f.url === url && f.extrait.trim() !== "");
  const pageLue = (url: string) =>
    lueAlaCollecte(url) ||
    (reponse.sources ?? []).some((s) => s.url === url && (s.texte ?? "").trim() !== "");
  const tout = `${e.directAnswer}\n${e.bodyHtml}\n${e.faq.map((f) => `${f.question} ${f.answer}`).join("\n")}`;
  const hrefs = [...new Set(hrefsDe(tout).filter((h) => /^https?:\/\//i.test(h)))];
  for (const url of hrefs) {
    if (!hotePublic(url)) {
      signalerMort(url, "hote_non_public", null);
      continue;
    }
    try {
      const r = await e.testerLien(url);
      if (hote(r.urlFinale) !== hote(url)) signalerMort(url, "redirection_autre_domaine", r.statut);
      else if (r.statut === 200) continue;
      else if (e.accepterLiensNonTestables !== true || !statutNonTestable(r.statut))
        signalerMort(url, "statut_http", r.statut);
      else if (pageLue(url)) nonTestables.set(url, r.statut);
      else signalerMort(url, "non_testable_hors_dossier", r.statut);
    } catch {
      signalerMort(url, "aucune_reponse", null);
    }
  }
  const sectionDuLien = (url: string): Correction["section"] => {
    const { sections } = decouperSections(e.bodyHtml);
    const idx = sections.findIndex((s) => s.includes(url));
    return e.directAnswer.includes(url)
      ? "directAnswer"
      : idx >= 0
        ? idx
        : e.faq.some((f) => f.answer.includes(url))
          ? "faq"
          : "global";
  };
  for (const url of liensMorts) {
    corrections.push({
      section: sectionDuLien(url),
      probleme: `lien mort ou détourné : ${url}`,
      attendu: "Remplacer par une source valide du dossier ou retirer le lien",
      verification: { url, ...mort.get(url)! },
    });
  }
  const aNuancer = tableau.filter((l) => l.verdict === "a_nuancer");
  const nuanceDe = (l: LigneVerification) => {
    const dit = dites.get(l);
    const url = dit?.sourceUrl ?? "";
    const extrait = dit?.extrait ?? "";
    const retrouve =
      pages.has(url) &&
      normaliserTitre(extrait).length >= 15 &&
      textePage(url).includes(normaliserTitre(extrait));
    return {
      remarque: dit?.remarque ?? "",
      ...(retrouve ? { extrait, sourceUrl: url } : {}),
    };
  };
  const nuances: Correction[] = aNuancer.map((l) => {
    if (etiquettes.has(l)) {
      return {
        section: l.section,
        probleme: `etiquette_de_tableau : « ${l.affirmation} »`,
        attendu:
          "Libellé d'une cellule de tableau, non confirmé par le vérificateur : rien à corriger",
        verification: { affirmation: l.affirmation, motif: "etiquette_de_tableau" },
      };
    }
    const anodine = tolerees.has(l);
    return {
      section: l.section,
      probleme: `${CODE_A_NUANCER} : affirmation à nuancer « ${l.affirmation} »`,
      attendu: anodine
        ? `Non bloquant, à nuancer à la relecture : « ${l.affirmation} »`
        : `Phrase sensible à nuancer avant publication : « ${l.affirmation} »`,
      verification: {
        affirmation: l.affirmation,
        motif: anodine ? CODE_A_NUANCER : MOTIF_NUANCE_SENSIBLE,
        ...(surExemple.has(l) ? {} : { nuance: nuanceDe(l) }),
      },
    };
  });
  const liens: Correction[] = [...nonTestables].map(([url, statut]) => ({
    section: sectionDuLien(url),
    probleme: "lien_non_testable",
    attendu: `Le site refuse les robots (HTTP ${statut}) ; page lue pendant la ${lueAlaCollecte(url) ? "collecte" : "vérification"}. À ouvrir à la main : ${url}`,
    verification: { url, statut, motif: "lien_non_testable" },
  }));
  const aExaminer: Phrase[] = [
    ...tableau
      .filter((l) => l.motif === "non_examinee")
      .map((l) => ({ texte: l.affirmation, section: l.section })),
    ...phrasesSensiblesNonVerifiables(e).filter(
      // Une ligne tolérée ne couvre pas un groupe : elle ne vaut que pour sa correspondance.
      (p) =>
        !tableau.some((l) =>
          tolerees.has(l) ? correspond(p.texte, l.affirmation) : couvreLigne(p.texte, l, titres),
        ),
    ),
  ];
  // Déjà refusée, à nuancer ou non examinée : la phrase porte déjà son avis.
  const dejaDite = (p: Phrase) =>
    aExaminer.some((x) => couvre(x.texte, p.texte, titres)) ||
    tableau.some((l) => l.verdict !== "confirme" && couvreLigne(p.texte, l, titres));
  const doutes: Correction[] = [...aExaminer, ...sansConfirmation.filter((p) => !dejaDite(p))].map(
    (q) => {
      // La phrase EXACTE : sans le titre qui la précède quand le code les a lus d'une traite.
      const titre = titres.find((t) => q.texte.startsWith(`${t} `));
      const suite = titre === undefined ? q.texte : q.texte.slice(titre.length + 1);
      // … sauf si c'est le titre qui porte ce qui est à vérifier, et pas la phrase.
      const duTitre =
        titre !== undefined && estRegle(titre) && !estVerifiable(suite) && !estRegle(suite);
      const p = { ...q, texte: duTitre ? titre : suite };
      const natures = naturesSensibles(p.texte).map((n) => LIBELLE_NATURE[n]);
      return {
        section: p.section,
        probleme: `${CODE_NON_EXAMINEE} : « ${p.texte} »`,
        attendu: `Phrase non vérifiée${natures.length > 0 ? ` (elle porte ${natures.join(", ")})` : ""} : à contrôler avant publication`,
        verification: { affirmation: p.texte, motif: "non_examinee" },
      };
    },
  );
  const nonExaminees = doutes.filter(
    (c, i) => doutes.findIndex((x) => x.probleme === c.probleme && x.section === c.section) === i,
  );
  const avertissements = [...liens, ...nuances, ...contradictions, ...nonExaminees];

  const chiffreRetire = tableau.some(
    (l) =>
      l.verdict === "a_retirer" &&
      estVerifiable(l.affirmation) &&
      nombresDe(l.affirmation).some((n) => n.notable),
  );
  const codeRefus: CodeRefusVerif | null =
    corrections.length === 0
      ? null
      : bloquantes.length > 0 ||
          corrections.some((c) => c.verification?.motif === MOTIF_CONTRADICTION)
        ? chiffreRetire
          ? "chiffre_retire"
          : "fait_non_source"
        : "lien_mort";
  return {
    verdict: corrections.length === 0 ? "verifie" : "a_corriger",
    tableau,
    corrections,
    liensMorts,
    ...(avertissements.length > 0 ? { avertissements } : {}),
    codeRefus,
  };
}

/** Schéma de lecture de la sortie du rôle (exporté pour les tests de valeurs admises). */
export { sortieSchema as schemaSortieVerificateur };
