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

import { z } from "zod";
import { DEROULE_JOURNEE_IA, ZONE_LANGUES_JOURNEE_IA } from "@/content/journee-ia-commun";
import { OFFRE_JOURNEE_IA } from "@/content/offre";
import { IDENTITE_LEGALE } from "@/lib/identite-legale-ssot";
import { IDENTITE_ENTREPRISE } from "../../brand/guide-conviction";
import { hote, hotePublic } from "../../fact-check/hote-public";
import type { CodeRefus } from "../codes-refus";
import type { FaitSource } from "./collecteur-faits";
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
} from "./commun";
import { LOI, PAIEMENT, estOffre, estVerifiable, phrases } from "./phrases-verifiables";
import { LONGUEUR_MIN_AFFIRMATION, correspond } from "./correspondance-phrases";
import { schemaJsonDe } from "./schema-json";
import { nombresDe } from "./nombres";
import {
  CODE_NON_EXAMINEE,
  LIBELLE_NATURE,
  MOTIF_NUANCE_SENSIBLE,
  naturesSensibles,
  porteUnPrixMaison,
} from "./natures-sensibles";
import {
  chiffresAdmis,
  chiffresDeLIntertitre,
  chiffresPosesDansLExemple,
  marquerBlocsExemple,
  cleAdmise,
  refuseLAdmission,
} from "./chiffres-admis";

export { CODE_NON_EXAMINEE };
import { CODE_A_NUANCER, nuanceToleree, sansFamilleSensible } from "./nuance-sans-risque";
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
  return statut === 401 || statut === 403 || statut === 429 || (statut >= 500 && statut <= 599);
}

export type VerdictAffirmation = "confirme" | "a_retirer" | "a_nuancer";
export type MotifVerif =
  "non_examinee" | "source_non_reconnue" | "extrait_introuvable" | "jugement_modele";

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
  })
  .strict();

export const SYSTEM_VERIFICATEUR = [
  "Tu es le vérificateur de faits d'une équipe éditoriale. Tu reprends CHAQUE affirmation vérifiable de l'article (chiffre, date, nom propre, texte de loi) et tu la rapproches du dossier de preuves ; si elle n'y est pas, tu rouvres la source avec web_search et web_fetch.",
  "Pour chaque affirmation : affirmation (copie EXACTE d'une phrase de l'article, sans rien ajouter ni reformuler, jamais de commentaire entre parenthèses ; ton commentaire éventuel va dans remarque, un texte court), section (index du H2 en partant de 0, ou directAnswer, faq, global), verdict (confirme, a_retirer, a_nuancer), sourceUrl et extrait (copie exacte d'une phrase de la source) quand tu confirmes. En cas de doute : a_retirer.",
  `Valeurs admises (copie-les exactement) : verdict = ${VERDICTS_AFFIRMATION.join(", ")} ; section = un index de H2 (entier à partir de 0) ou ${SECTIONS_SPECIALES_VERIF.join(", ")}.`,
  "Examine aussi chaque phrase vérifiable de la FAQ, une par une.",
  "Le bloc identite-maison donne l'identité de l'éditeur : cette identité est connue, ne la relève pas. En revanche, tout chiffre, résultat, client, classement ou superlatif sur l'entreprise reste à vérifier.",
  CONSIGNE_DONNEES,
  'Réponds uniquement par un objet JSON : {"affirmations":[...]} (80 affirmations au plus). Exemple : {"affirmations":[{"affirmation":"Le délai maximal est de 60 jours.","section":1,"verdict":"confirme","sourceUrl":"https://exemple.gouv.fr/page","extrait":"…phrase exacte de la source…","remarque":"La source précise une exception."}]}.',
].join("\n\n");

const sansBalises = (h: string) =>
  h
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/\s+/g, " ")
    .trim();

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

const intertitresDe = (html: string): string[] =>
  [...html.matchAll(/<h[23][^>]*>([\s\S]*?)<\/h[23]>/gi)]
    .map((m) => sansBalises(m[1] ?? ""))
    .filter((t) => t !== "");

interface Phrase {
  readonly texte: string;
  readonly section: Correction["section"];
}

const segmenterHtml = (html: string): string[] =>
  html.split(/(?=<(?:p|li|td|h2|h3)[\s>])/i).filter((x) => x.trim() !== "");

/**
 * Phrases vérifiables de l'article. Un exemple de calcul étiqueté « hypothèses » en est exclu
 * (ses chiffres sont posés, pas sourcés) ; `hypotheses` les rend pour écarter aussi les lignes
 * que le modèle aurait écrites sur elles. Hors de ce bloc, rien ne change. `reste` : tout le texte
 * hors bloc, normalisé, par zone (un fragment d'hypothèse qui y figure aussi n'est pas exempté).
 */
function lirePhrases(e: EntreeVerification): {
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
    ajouter(sansBalises(segs.filter((_, k) => !hyp[k]).join("")), s, admise);
    for (const seg of segs.filter((_, k) => hyp[k])) hypotheses.push(...phrases(sansBalises(seg)));
  };
  ajouter(e.directAnswer, "directAnswer");
  const positions = [...e.bodyHtml.matchAll(/<h2[\s>]/gi)].map((m) => m.index ?? 0);
  ajouterHtml(e.bodyHtml.slice(0, positions[0] ?? e.bodyHtml.length), "global");
  positions.forEach((d, i) =>
    ajouterHtml(e.bodyHtml.slice(d, positions[i + 1] ?? e.bodyHtml.length), i),
  );
  for (const f of e.faq) ajouter(`${f.question} ${f.answer}`, "faq");
  return { verifiables: sortie, hypotheses, reste, admises };
}

/**
 * Phrases sensibles SANS chiffre ni texte de loi (organisme, financement, résultat, promesse, santé…),
 * hors blocs d'exemple : si le modèle ne les a pas examinées, elles sont signalées, jamais retirées.
 */
function phrasesSensiblesNonVerifiables(e: EntreeVerification): Phrase[] {
  const sortie: Phrase[] = [];
  const ajouter = (t: string, s: Correction["section"]) => {
    for (const p of phrases(t)) {
      if (!estVerifiable(p) && naturesSensibles(p).length > 0)
        sortie.push({ texte: p, section: s });
    }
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
  ajouter(e.directAnswer, "directAnswer");
  const debuts = [...e.bodyHtml.matchAll(/<h2[\s>]/gi)].map((m) => m.index ?? 0);
  ajouterHtml(e.bodyHtml.slice(0, debuts[0] ?? e.bodyHtml.length), "global");
  debuts.forEach((d, i) => ajouterHtml(e.bodyHtml.slice(d, debuts[i + 1] ?? e.bodyHtml.length), i));
  for (const f of e.faq) ajouter(f.answer, "faq");
  return sortie;
}

const phrasesVerifiables = (e: EntreeVerification): Phrase[] => lirePhrases(e).verifiables;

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
const morceaux = (...p: string[]) => p.map((x) => new RegExp(`^(?:et )?(?:${x})$`, "u"));
/** Lieu : `OFFRE_JOURNEE_IA.deroule.lieu` (content/offre.ts). */
const COMMUNS = [ZONE, LANGUES, `dans ${LOCAUX}`];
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
  `${SUJET}intervient (?:${ZONE}|dans ${LOCAUX})`,
  // Mise en place et formation : `DESCRIPTION_ENTITE_FR`, `DESCRIPTION_SERVICE_JOURNEE_IA`.
  `${SUJET}met en place des solutions sur mesure`,
  `${SUJET}forme (?:les|vos) équipes(?: sur leurs propres tâches)?`,
);
const MORCEAUX_JOURNEE = morceaux(
  ...COMMUNS,
  `${JOURNEE} (?:se (?:tient|déroule)|a lieu) (?:dans ${LOCAUX}|${ZONE})`,
  // Déroulé : consigne du guide (`brand/guide-conviction.ts`) et `OFFRE_JOURNEE_IA.deroule`.
  "audit de toute l['’]entreprise le matin",
  "formation des équipes sur leurs (?:propres )?tâches l['’]après-midi",
  "rapport chiffré en heures et en euros",
);
/** La phrase doit nommer la maison ou son offre : « Le siège est à Grenoble » reste contrôlé. */
const ANCRES = [
  [new RegExp(MAISON, "u"), MORCEAUX_ENTREPRISE],
  [new RegExp(JOURNEE, "u"), MORCEAUX_JOURNEE],
] as const;

const uneLigne = (t: string) => t.replace(/\s+/g, " ").trim();
const nu = (t: string) => uneLigne(t).replace(APOSTROPHES, "’").replace(/ ?\.$/, "");
/** Les deux phrases du déroulé de la landing, reprises telles quelles (`DEROULE_JOURNEE_IA`). */
const PHRASES_DU_DEROULE = new Set(phrases(DEROULE_JOURNEE_IA).map(nu));

function estIdentite(phrase: string): boolean {
  const t = nu(phrase);
  if (PHRASES_DU_DEROULE.has(t)) return true;
  const parts = t.split(/ ?[,;:] ?/);
  return ANCRES.some(
    ([ancre, liste]) => ancre.test(t) && parts.every((m) => liste.some((r) => r.test(m))),
  );
}

/**
 * Phrase sans risque : ni chiffre, ni texte de loi, ni nature sensible, ni nom propre ou adresse, ni
 * client, certification, classement ou parole de la maison. Seule une telle phrase, confirmée par le
 * modèle mais sans source retrouvée, reste une note au lieu d'être retirée.
 */
const ENGAGEANT =
  /(?<![\p{L}])(?:nous|notre|nos|clients?|certifi\p{L}*|label\p{L}*|agréé\p{L}*|accrédit\p{L}*|homologu\p{L}*|primée?s?|leader|meilleure?s?|numéro un)(?![\p{L}])/iu;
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

/** Une phrase à chiffres admis ne porte rien d'autre de sensible, ni parole de la maison. */
const chiffresSeuls = (phrase: string) =>
  naturesSensibles(phrase).every((n) => n === "chiffre") && !ENGAGEANT.test(phrase);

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

export async function verifierFaits(
  e: EntreeVerification,
  appel: AppelModele,
  compteur: CompteurCout,
): Promise<ResultatVerification> {
  const reponse = await appelerRole(appel, compteur, "verificateur", {
    system: SYSTEM_VERIFICATEUR,
    user: [
      encadrerDonnees(
        "article",
        `${e.directAnswer}\n\n${e.bodyHtml}\n\n${e.faq.map((f) => `${f.question} ${f.answer}`).join("\n")}`,
      ),
      encadrerDonnees("identite-maison", IDENTITE_ENTREPRISE),
      encadrerDonnees(
        "dossier-de-preuves",
        e.faits.map((f) => `- ${f.enonce} [${f.url}] « ${f.extrait} »`).join("\n") ||
          "(aucun fait)",
      ),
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

  /** Texte où une phrase citée doit figurer en entier : la page relue, à défaut les extraits du dossier. */
  const textesDe = (url: string): string[] =>
    pages.get(url)?.trim()
      ? [pages.get(url)!]
      : e.faits.filter((f) => f.url === url).map((f) => f.extrait);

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
  /** Remarque et extrait du modèle, par ligne du tableau (« à nuancer » : pour l'éditeur). */
  const dites = new Map<LigneVerification, (typeof lu.valeur.affirmations)[number]>();
  /** Lignes « à nuancer » sur une phrase sans risque : avertissement seulement. */
  const tolerees = new Set<LigneVerification>();
  const tableau: LigneVerification[] = lu.valeur.affirmations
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
          if (
            nombresSansEquivalent(a.affirmation, [a.extrait], anneePub, textesDe(url)).length > 0
          ) {
            verdict = "a_retirer";
            motif = "extrait_introuvable";
          }
        }
      }
      // Confirmée par le modèle, sans risque, mais sans source retrouvée : note, jamais retrait.
      const noteSeule =
        a.verdict === "confirme" && verdict === "a_retirer" && notable(a.affirmation);
      if (noteSeule) verdict = "a_nuancer";
      const ligne: LigneVerification = {
        affirmation: a.affirmation,
        section: a.section,
        verdict,
        sourceUrl: a.sourceUrl ?? null,
        motif,
      };
      dites.set(ligne, a);
      if (noteSeule) tolerees.add(ligne);
      if (
        verdict === "a_nuancer" &&
        motif === "jugement_modele" &&
        nuanceToleree(e, a.affirmation, a.remarque)
      )
        tolerees.add(ligne);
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
        : couvre(p.texte, l.affirmation, titres),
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
    const couvrantes = tableau.filter(
      (l) => !tolerees.has(l) && couvre(p.texte, l.affirmation, titres),
    );
    if (couvrantes.length === 0 || couvrantes.some((l) => l.verdict !== "confirme")) continue;
    const extraits = couvrantes.flatMap(
      (l) => lu.valeur.affirmations.find((x) => x.affirmation === l.affirmation)?.extrait ?? [],
    );
    const urls = couvrantes.map((l) => l.sourceUrl).filter((u): u is string => u !== null);
    const anneesPub = anneesDePublication(urls);
    if (nombresSansEquivalent(p.texte, extraits, anneesPub, urls.flatMap(textesDe)).length > 0) {
      tableau.push({
        affirmation: p.texte,
        section: p.section,
        verdict: "a_retirer",
        sourceUrl: null,
        motif: "extrait_introuvable",
      });
    }
  }

  // Seul « à retirer » par jugement ou par contrôle de la source bloque ; « à nuancer » et « non
  // examinée » sont des notes : elles n'arrêtent rien mais imposent qu'une personne relise.
  const bloquantes = tableau.filter(
    (l) => l.verdict === "a_retirer" && l.motif !== "non_examinee" && !tolerees.has(l),
  );
  const corrections: Correction[] = bloquantes.map((l) => ({
    section: l.section,
    probleme: `affirmation non confirmée : « ${l.affirmation} »`,
    attendu: "Retirer l'affirmation, ou la réécrire avec une source du dossier",
    verification: { affirmation: l.affirmation, motif: l.motif ?? "jugement_modele" },
  }));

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
        nuance: nuanceDe(l),
      },
    };
  });
  const liens: Correction[] = [...nonTestables].map(([url, statut]) => ({
    section: sectionDuLien(url),
    probleme: "lien_non_testable",
    attendu: `Le site refuse les robots (HTTP ${statut}) ; page lue pendant la ${lueAlaCollecte(url) ? "collecte" : "vérification"}. À ouvrir à la main : ${url}`,
    verification: { url, statut, motif: "lien_non_testable" },
  }));
  const nonExaminees: Correction[] = [
    ...tableau
      .filter((l) => l.motif === "non_examinee")
      .map((l) => ({ texte: l.affirmation, section: l.section })),
    ...phrasesSensiblesNonVerifiables(e).filter(
      // Une ligne tolérée ne couvre pas un groupe : elle ne vaut que pour sa correspondance.
      (p) =>
        !tableau.some((l) =>
          tolerees.has(l)
            ? correspond(p.texte, l.affirmation)
            : couvre(p.texte, l.affirmation, titres),
        ),
    ),
  ].map((q) => {
    // La phrase EXACTE : sans le titre qui la précède quand le code les a lus d'une traite.
    const titre = titres.find((t) => q.texte.startsWith(`${t} `));
    const p = titre === undefined ? q : { ...q, texte: q.texte.slice(titre.length + 1) };
    const natures = naturesSensibles(p.texte).map((n) => LIBELLE_NATURE[n]);
    return {
      section: p.section,
      probleme: `${CODE_NON_EXAMINEE} : « ${p.texte} »`,
      attendu: `Phrase non vérifiée${natures.length > 0 ? ` (elle porte ${natures.join(", ")})` : ""} : à contrôler avant publication`,
      verification: { affirmation: p.texte, motif: "non_examinee" },
    };
  });
  const avertissements = [...liens, ...nuances, ...nonExaminees];

  const chiffreRetire = tableau.some(
    (l) =>
      l.verdict === "a_retirer" &&
      estVerifiable(l.affirmation) &&
      nombresDe(l.affirmation).some((n) => n.notable),
  );
  const codeRefus: CodeRefusVerif | null =
    corrections.length === 0
      ? null
      : bloquantes.length > 0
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
