/**
 * R2 · Stratège de brief (conception § 3, addendum § 8.1 ; PR C6). Modèle : Opus + web.
 *
 * Le brief est le contrat de tout le reste. Le modèle propose (angle unique, lacunes des
 * concurrents, plan adapté) ; le CODE valide et calcule : jamais le modèle pour
 *  - la page propriétaire d'une intention refusée (lue dans la carte des requêtes) ;
 *  - le nombre de mots des pages lues et le format dominant ;
 *  - l'origine des questions (une question sans origine réelle est écartée, jamais inventée) ;
 *  - la fourchette de longueur, les titres (H1/H2), la couverture des questions (L-4), les apports (B07).
 *
 * Verdicts : `pas_d_angle`, `pas_de_matiere` (aucune note de terrain réelle, ou apports B07
 * insuffisants), `intention_hors_article` (transactionnelle, locale, navigation : une page existe),
 * `deja_couvert` (une requête = une URL). Premier filtre qualité et le moins cher : les cas sans
 * matière ou déjà couverts ne coûtent aucun appel.
 *
 * Module sans entrée-sortie : appel au modèle, carte des requêtes et pages propriétaires sont injectés.
 */

import { financementPublicAutorise } from "./interrupteur";
import { sujetIndustriel } from "./sujet-industriel";
import { detecterInterdits } from "@/lib/contenu/interdits-publication";
import { nombresDe } from "./nombres";
import { masquerNormes } from "./noms-de-normes";
import { z } from "zod";
import { CONSIGNE_PDF } from "./adresses-pdf";
import { META_TITLE_RULE } from "../../shared/titre-unique";
import { H2_MAX, H2_MIN } from "../../quality/seo-avant-publication";
import { slugify } from "@/lib/slug";
import { ORIGINES_QUESTION, briefSchema, type Brief, type Question } from "../../equipe/brief";
import type { CodeRefus } from "../codes-refus";
import { avecConsignes, type ConsignesRedaction } from "./consignes-editoriales";
import { blocsConnaissances, systemeAvecFiche, type ConnaissancesInternes } from "./connaissances";
import { blocsExemplesRecents, type ExemplesRecents } from "./exemples-recents";
import { PROFILS_BESOIN, type ProfilBesoin } from "./chercheur-besoins";
import {
  HOTES_DEFAUT,
  completerLiensInternes,
  hotesDepuisUrl,
  normaliserLienInterne,
  retirerLiensHorsListe,
} from "./pages-reelles";
import { estAnnulationJob } from "../est-annulation-job";
import { questionDeLaPage } from "./question-de-page";
import { estAutonome } from "./question-autonome";
import { estPageEnAnglais, traductionFidele } from "./page-etrangere";
import { DOMAINES_TEXTE_REFERENCE } from "./domaines-reference";
import {
  CONSIGNE_DONNEES,
  PlafondAtteintError,
  REGLES_MARQUE_PROMPT,
  appelerRole,
  encadrerDonnees,
  hrefInterdit,
  lireJsonAvecUneCorrection,
  lireJson,
  tronquerProprement,
  extraitBorne,
  formaterDiagnostic,
  formeNormalisee,
  listeFermee,
  normaliserSurListe,
  verifierReglesMarque,
  type AppelModele,
  type CompteurCout,
  type LectureJson,
} from "./commun";
import { schemaJsonDe } from "./schema-json";
import {
  FORMATS_OBSERVES,
  GABARITS,
  GABARITS_REGLES,
  TYPES_SECTION,
  calculerFourchetteMots,
  compterMotsContenu,
  formatDominant,
  normaliserTitre,
  verifierTitres,
  motCleBrut,
  motCleRemplacable,
  type Gabarit,
  type PageLue,
  type ProblemeTitre,
  motsSignificatifs,
} from "./structure-hn";
import { presenceMotCle } from "./seo-article";

export const NOTE_TERRAIN_MIN_CARACTERES = 40;
/** Préfixe de la référence d'un besoin né du plan 365 (clé d'idempotence `plan365:v1:<id>`). */
export const PREFIXE_REFERENCE_PLAN365 = "plan365:v1:";
export const QUESTIONS_FAQ_MIN = 6;
/** Sous ce nombre, le rédacteur rend une FAQ vide (`filtrerFaq`) ; on en vise davantage. */
const FAQ_PREVUE_MIN = 3;
const FAQ_PREVUE_VISEE = 5;
/** Référence d'une question écartée faute d'origine, reprise en FAQ seulement. */
export const REFERENCE_FAQ_SEULE = "proposée sans page d'origine (FAQ seulement)";
const QUESTIONS_BRIEF_MAX = 20;

/** Articles et verbe « être » : « Quelle est la différence… ? » redit « Quelle différence… ? ». */
const MOTS_DE_LIAISON: ReadonlySet<string> = new Set(
  "le la les l un une des du de d est sont ce t il elle".split(" "),
);
/** Clé de comparaison de deux questions : une quasi-répétition donne la même. Module pur. */
export const cleQuestion = (q: string): string =>
  normaliserTitre(q)
    .split(/[\s-]+/)
    .filter((m) => m !== "" && !MOTS_DE_LIAISON.has(m))
    .join(" ");

/**
 * Complète la FAQ prévue avec les autres questions du brief qu'aucun H2 ne traite, dans leur ordre,
 * sans doublon ni la question principale. Une question déjà traitée par un H2 (`traitees`) est le
 * dernier recours : UNE au plus, seulement s'il en manque pour atteindre le minimum. Si le brief ne
 * permet pas d'atteindre le minimum, rien n'est ajouté au choix du modèle.
 */
function completerFaqPrevue(
  faqPrevue: number[],
  questions: ReadonlyArray<{ readonly question: string }>,
  principale: number,
  traitees: ReadonlySet<number>,
  ecartees: ReadonlySet<number> = new Set(),
): void {
  const reprises = faqPrevue.filter((i) => traitees.has(i));
  faqPrevue.splice(0, faqPrevue.length, ...faqPrevue.filter((i) => !traitees.has(i)));
  const cle = (i: number) => cleQuestion(questions[i]?.question ?? "");
  const vues = new Set([cle(principale)]);
  // Deux questions du modèle qui se redisent n'en font qu'une.
  faqPrevue.splice(
    0,
    faqPrevue.length,
    ...faqPrevue.filter((i) => {
      if (i === principale) return true;
      if (vues.has(cle(i))) return false;
      vues.add(cle(i));
      return true;
    }),
  );
  let distinctes = vues.size - 1;
  const ajouts: number[] = [];
  const prendre = (i: number, liste: number[]) => {
    if (ecartees.has(i) || distinctes >= FAQ_PREVUE_VISEE || vues.has(cle(i))) return false;
    vues.add(cle(i));
    liste.push(i);
    distinctes += 1;
    return true;
  };
  // La question principale, si le modèle l'a mise en FAQ, y reste sans compter dans la visée.
  if (reprises.includes(principale)) faqPrevue.push(principale);
  questions.forEach((_, i) => {
    if (!traitees.has(i)) prendre(i, ajouts);
  });
  // Dernier recours : UNE reprise d'un H2, le choix du modèle d'abord (gardé même si le minimum
  // n'est pas atteint), sinon la première du brief.
  if (
    distinctes < FAQ_PREVUE_MIN &&
    !reprises.some((i) => i !== principale && prendre(i, faqPrevue))
  )
    questions.some((_, i) => i !== principale && traitees.has(i) && prendre(i, ajouts));
  if (distinctes >= FAQ_PREVUE_MIN) faqPrevue.push(...ajouts);
}

/** Même condition que la porte pour le financement public. */
const porteInterdit = (t: string): boolean =>
  detecterInterdits(t, {
    actualite: false,
    financementPublicAutorise: financementPublicAutorise(),
  }).length > 0;

/** Chiffres notables d'un texte, hors années et noms de normes. */
const chiffresNotables = (t: string): string[] =>
  nombresDe(masquerNormes(t)).flatMap((n) => (n.notable && !n.annee ? [n.cle] : []));

const questionRefusee = (q: string): boolean => porteInterdit(q) || chiffresNotables(q).length > 0;

/**
 * Faits à collecter sans ceux des questions refusées : le fait lui-même interdit, ou qui reprend le
 * chiffre d'une telle question, ou les deux tiers de ses mots.
 */
function faitsPermis(faits: ReadonlyArray<string>, refusees: ReadonlyArray<string>): string[] {
  return faits.filter((f) => {
    if (porteInterdit(f)) return false;
    const mots = new Set(motsSignificatifs(f));
    const chiffres = new Set(chiffresNotables(f));
    return !refusees.some((q) => {
      const sujet = [...new Set(motsSignificatifs(q))];
      return (
        chiffresNotables(q).some((c) => chiffres.has(c)) ||
        (sujet.length > 0 && sujet.filter((m) => mots.has(m)).length * 3 >= sujet.length * 2)
      );
    });
  });
}

/** Un apport B chiffré et sourcé : son sujet doit être parmi les faits à collecter. */
const INDICE_DE_SOURCE =
  /https?:\/\/|\.gouv\.fr|(?<![\p{L}])(?:selon|d['’]après|source|étude|enquête|baromètre|rapport|publié|publiée|INSEE|DARES|Bpifrance|Banque de France|Eurostat|URSSAF|DGCCRF|France Num)(?![\p{L}])/iu;
/** Chiffre d'une donnée : ni une année, ni un numéro de norme. */
const aUnChiffre = (t: string) =>
  /\d/.test(
    t.replace(/(?<![\p{L}])(?:ISO|EN|NF)[ -]?\d+(?:[-:]\d+)*|(?<!\d)(?:19|20)\d\d(?!\d)/gu, ""),
  );
const FAITS_MAX = 20;

export function ajouterFaitsDesApports(
  faits: ReadonlyArray<string>,
  apports: ReadonlyArray<{ readonly type: string; readonly description: string }>,
): { faits: string[]; nonAjoutes: string[] } {
  const sortie = [...faits];
  const nonAjoutes: string[] = [];
  for (const a of apports) {
    if (a.type !== "B" || !aUnChiffre(a.description) || !INDICE_DE_SOURCE.test(a.description))
      continue;
    const sujet = new Set(motsSignificatifs(a.description));
    const present = sortie.some(
      (f) => motsSignificatifs(f).filter((m) => sujet.has(m)).length >= Math.ceil(sujet.size / 2),
    );
    if (present) continue;
    if (sortie.length >= FAITS_MAX) nonAjoutes.push(a.description);
    else sortie.push(tronquerProprement(`Quelle source datée confirme : ${a.description}`, 300));
  }
  return { faits: sortie, nonAjoutes };
}
/** Mots qui ne disent rien du sujet (sans accents). */
const MOTS_GENERIQUES: ReadonlySet<string> = new Set(
  (
    "comment quel quelle quels quelles quoi pourquoi combien quand pour avec dans sans sous chez vers " +
    "entre comme aussi bien mieux plus moins faut peut peuvent doit doivent etre avoir faire fait " +
    "sont vous votre notre leur leurs tout tous toute toutes cette elle elles entreprise entreprises"
  ).split(" "),
);
/** Vocabulaire d'un projet d'IA : toujours dans le sujet d'un article de ce blog. */
const TERMES_PROJET_IA = ["IA", "cas d'usage", "données", "automatisation"];
const TERMES_INDUSTRIE = ["confidentialité", "plans", "donneur d'ordre"];
const QUESTION_AU_FOURNISSEUR =
  /^\s*(?:(?:quels?|quelles?)\s+(?:est|sont)\s+(?:votre|vos)(?![\p{L}])|(?:proposez|livrez)-vous(?![\p{L}]))/iu;

/** Racines (5 premières lettres) des mots d'au moins 4 lettres, hors mots génériques ; « ia » admis. */
const racines = (t: string): string[] =>
  t
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((m) => m === "ia" || (m.length >= 4 && !MOTS_GENERIQUES.has(m)))
    .map((m) => m.slice(0, 5));

/**
 * Question lue dans une page concurrente qui n'est pas celle du lecteur de CET article : aucune racine
 * commune avec les termes du sujet (h1, mot-clé, requêtes, champ sémantique, entités), ou question
 * adressée à un fournisseur.
 */
export function horsSujet(question: string, termesDuSujet: ReadonlyArray<string>): boolean {
  if (QUESTION_AU_FOURNISSEUR.test(question)) return true;
  const industrie = sujetIndustriel(termesDuSujet) ? TERMES_INDUSTRIE : [];
  const connues = new Set([...termesDuSujet, ...TERMES_PROJET_IA, ...industrie].flatMap(racines));
  return !racines(question).some((r) => connues.has(r));
}

/** Pages concurrentes que le stratège doit avoir lues (en dessous : avertissement, jamais un refus). */
const PAGES_CONCURRENTES_ATTENDUES = 5;
/** Refus « apport insuffisant » sans relance : pages lues et longueur de raison minimales. */
const APPORT_PAGES_LUES_MIN = 3;
const APPORT_RAISON_MIN_CARACTERES = 40;
/** Liens internes attendus par la porte qualité (critère B13). */
const LIENS_INTERNES_ATTENDUS = 3;

export const INTENTIONS_RECHERCHE = [
  "informational",
  "commercial_investigation",
  "transactional",
  "navigational",
  "local",
] as const;
export const BESOINS_SOUS_INTENTION = ["comparaison", "decision"] as const;
export const TYPES_APPORT = ["A", "B", "C", "D"] as const;
export const APPELS_ACTION = ["diagnostic", "journee-ia"] as const;

const SYNONYMES_INTENTION: Readonly<Record<string, (typeof INTENTIONS_RECHERCHE)[number]>> = {
  informationnelle: "informational",
  informationnel: "informational",
  information: "informational",
  informational: "informational",
  transactionnelle: "transactional",
  transactionnel: "transactional",
  transactional: "transactional",
  navigationnelle: "navigational",
  navigationnel: "navigational",
  navigational: "navigational",
  locale: "local",
  local: "local",
  "investigation commerciale": "commercial_investigation",
  "commercial investigation": "commercial_investigation",
};

const SYNONYMES_SOUS_INTENTION: Readonly<Record<string, (typeof BESOINS_SOUS_INTENTION)[number]>> =
  {
    comparaison: "comparaison",
    decision: "decision",
    decisionnelle: "decision",
  };

/** Ramène un synonyme sûr de l'intention à sa valeur admise ; toute valeur inconnue reste inchangée (donc refusée). */
export function normaliserIntention(v: unknown): unknown {
  if (typeof v !== "string") return v;
  return SYNONYMES_INTENTION[formeNormalisee(v)] ?? normaliserSurListe(v, INTENTIONS_RECHERCHE);
}

/** Idem pour la sous-intention (comparaison / decision). */
export function normaliserSousIntention(v: unknown): unknown {
  if (typeof v !== "string") return v;
  return (
    SYNONYMES_SOUS_INTENTION[formeNormalisee(v)] ?? normaliserSurListe(v, BESOINS_SOUS_INTENTION)
  );
}

const intentionSchema = z.preprocess(
  normaliserIntention,
  z.enum(INTENTIONS_RECHERCHE),
) as z.ZodType<(typeof INTENTIONS_RECHERCHE)[number]>;
const sousIntentionSchema = z.preprocess(
  normaliserSousIntention,
  z.enum(BESOINS_SOUS_INTENTION),
) as z.ZodType<(typeof BESOINS_SOUS_INTENTION)[number]>;

const texte = (max: number) => z.string().trim().min(1).max(max);

/** Plafond de sortie de l'appel du rôle, repris tel quel par son éventuelle correction JSON. */
const MAX_TOKENS_STRATEG = 12000;

/** Un champ facultatif reçu à `null` vaut « absent » : le type de sortie reste `T | undefined`. */
const versUndefined = <T>(v: T | null | undefined): T | undefined => v ?? undefined;

const sortieObjet = z
  .object({
    verdict: listeFermee(["brief", "pas_d_angle", "intention_hors_article"] as const),
    /** OBLIGATOIRE pour `pas_d_angle` et `intention_hors_article` (vérifié plus bas). */
    raison: texte(500).nullish().transform(versUndefined),
    /**
     * `true` seulement avec `pas_d_angle`, quand AUCUNE source publique exploitable n'a été trouvée.
     * Sur un titre du plan, c'est la seule justification admise d'un `pas_d_angle`.
     */
    aucuneSourcePublique: z.boolean().nullish().transform(versUndefined),
    /** `true` seulement avec `pas_d_angle`, quand le sujet n'a aucun apport possible après lecture. */
    apportInsuffisant: z.boolean().nullish().transform(versUndefined),
    intention: intentionSchema.nullish().transform(versUndefined),
    sousIntention: sousIntentionSchema.nullish().transform(versUndefined),
    /** Toléré mais IGNORÉ : la page propriétaire est lue par le code, jamais saisie par le modèle. */
    pageProprietaire: z.string().nullish().transform(versUndefined),
    gabaritCible: listeFermee(GABARITS).nullish().transform(versUndefined),
    ecartFormat: texte(300).nullish().transform(versUndefined),
    motCle: texte(200).nullish().transform(versUndefined),
    h1: texte(200).nullish().transform(versUndefined),
    metaTitre: texte(80).nullish().transform(versUndefined),
    lecteur: z
      .object({ profil: listeFermee(PROFILS_BESOIN), metier: texte(200) })
      .strict()
      .nullish()
      .transform(versUndefined),
    angleUnique: texte(500).nullish().transform(versUndefined),
    lacunesConcurrents: z.array(texte(300)).max(10).nullish().transform(versUndefined),
    pagesLues: z
      .array(z.object({ url: texte(1000), format: z.string() }).strict())
      .max(5)
      .nullish()
      .transform(versUndefined),
    questions: z
      .array(
        z
          .object({
            question: texte(300),
            origine: listeFermee(ORIGINES_QUESTION),
            reference: texte(300),
            principale: z.boolean().nullish().transform(versUndefined),
          })
          .strict(),
      )
      .max(20)
      .nullish()
      .transform(versUndefined),
    faitsACollecter: z.array(texte(300)).max(20).nullish().transform(versUndefined),
    planHn: z
      .array(
        z
          .object({
            type: listeFermee(TYPES_SECTION),
            intitule: texte(200),
            question: z.number().int().min(0).nullable(),
            blocAttendu: texte(100).nullable(),
          })
          .strict(),
      )
      .max(20)
      .nullish()
      .transform(versUndefined),
    faqPrevue: z.array(z.number().int().min(0)).max(20).nullish().transform(versUndefined),
    apportsReserves: z
      .array(z.object({ type: listeFermee(TYPES_APPORT), description: texte(300) }).strict())
      .max(8)
      .nullish()
      .transform(versUndefined),
    appelAction: listeFermee(APPELS_ACTION).nullish().transform(versUndefined),
    liensInternes: z.array(texte(300)).max(10).nullish().transform(versUndefined),
    cluster: texte(200).nullish().transform(versUndefined),
    requetesSecondaires: z.array(texte(200)).max(20).nullish().transform(versUndefined),
    champSemantique: z.array(texte(100)).max(40).nullish().transform(versUndefined),
    entites: z.array(texte(100)).max(30).nullish().transform(versUndefined),
  })
  .strict();

const estObjet = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

/**
 * Tolérance sur la FORME seulement (C27quater), avant le schéma : rien de ce qui touche au fond
 * (verdict, intention, faits, plan, apports) n'est assoupli.
 *  - `pagesLues` coupé aux 5 premières ; textes trop longs tronqués proprement (angle, bloc attendu…) ;
 *  - `lecteur.secteur` / `lecteur.description` reçus à la place de `lecteur.metier` ;
 *  - `faqPrevue` écrit en questions (texte) : converti en index des questions correspondantes
 *    (une question introuvable est ignorée).
 */
/**
 * `trace` (facultative) : tableau propre à UN appel de `strategeBrief`, où sont versées les questions de
 * `faqPrevue` ignorées faute de correspondance (diagnostic). Aucun état global : deux appels en
 * parallèle ne se mélangent pas.
 */
export function normaliserFormeSortie(
  v: unknown,
  trace?: string[],
  traceMetier?: string[],
): unknown {
  if (!estObjet(v)) return v;
  const o: Record<string, unknown> = { ...v };
  const couper = (cle: string, max: number) => {
    if (typeof o[cle] === "string") o[cle] = tronquerProprement(o[cle], max);
  };
  couper("angleUnique", 500);
  couper("raison", 500);
  couper("ecartFormat", 300);
  if (Array.isArray(o["lacunesConcurrents"])) {
    o["lacunesConcurrents"] = o["lacunesConcurrents"].map((x) =>
      typeof x === "string" ? tronquerProprement(x, 300) : x,
    );
  }
  // Bornes de forme (comme le schéma : 20 faits, 300 caractères) : pas de correction payée pour cela.
  if (Array.isArray(o["faitsACollecter"])) {
    o["faitsACollecter"] = o["faitsACollecter"]
      .map((x) => (typeof x === "string" ? tronquerProprement(x, 300) : x))
      .slice(0, 20);
  }
  if (Array.isArray(o["pagesLues"])) o["pagesLues"] = o["pagesLues"].slice(0, 5);
  const lecteur = o["lecteur"];
  if (estObjet(lecteur)) {
    const { secteur, description, ...reste } = lecteur;
    const metier = [lecteur["metier"], secteur, description].find(
      (x): x is string => typeof x === "string" && x.trim() !== "",
    );
    if (metier !== undefined) {
      o["lecteur"] = { ...reste, metier: tronquerProprement(metier, 200) };
      if (!(typeof lecteur["metier"] === "string" && lecteur["metier"].trim() !== "")) {
        traceMetier?.push("lecteur.metier : rempli depuis lecteur.secteur ou lecteur.description");
      }
    }
  }
  if (Array.isArray(o["planHn"])) {
    o["planHn"] = o["planHn"].map((p) =>
      estObjet(p) && typeof p["blocAttendu"] === "string"
        ? { ...p, blocAttendu: tronquerProprement(p["blocAttendu"], 100) }
        : p,
    );
  }
  if (Array.isArray(o["apportsReserves"])) {
    o["apportsReserves"] = o["apportsReserves"].map((a) =>
      estObjet(a) && typeof a["description"] === "string"
        ? { ...a, description: tronquerProprement(a["description"], 300) }
        : a,
    );
  }
  if (Array.isArray(o["faqPrevue"])) {
    const questions = Array.isArray(o["questions"])
      ? o["questions"].map((q) =>
          estObjet(q) && typeof q["question"] === "string" ? formeNormalisee(q["question"]) : "",
        )
      : [];
    const index: unknown[] = [];
    const ignorees: string[] = [];
    for (const el of o["faqPrevue"]) {
      if (typeof el !== "string") {
        index.push(el);
        continue;
      }
      const n = formeNormalisee(el);
      const i = /^\d+$/.test(n)
        ? Number(n)
        : questions.findIndex(
            (q) =>
              q !== "" &&
              (q === n || (n.length >= 15 && q.includes(n)) || (q.length >= 15 && n.includes(q))),
          );
      if (i >= 0) index.push(i);
      else ignorees.push(el);
    }
    trace?.push(...ignorees);
    o["faqPrevue"] = [...new Set(index)];
  }
  return o;
}

/**
 * Schéma de lecture. `exigerFaits` : pour un titre du plan SANS note, `faitsACollecter` doit être non
 * vide sur un brief ; l'absence est alors une erreur de schéma, signalée dans l'UNIQUE correction JSON
 * déjà prévue (aucun appel payé en plus).
 */
function creerSortieSchema(exigerFaits: boolean, trace?: string[], traceMetier?: string[]) {
  return z.preprocess(
    (v) => normaliserFormeSortie(v, trace, traceMetier),
    sortieObjet.superRefine((o, ctx) => {
      // Schéma et prompt alignés : un verdict d'abandon sans raison est une réponse incomplète
      // (la correction JSON la complète ; sinon la lecture est refusée, jamais un texte par défaut).
      if ((o.verdict === "pas_d_angle" || o.verdict === "intention_hors_article") && !o.raison) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["raison"],
          message: `raison obligatoire pour le verdict ${o.verdict}`,
        });
      }
      if (exigerFaits && o.verdict === "brief" && (o.faitsACollecter ?? []).length === 0) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["faitsACollecter"],
          message:
            "faitsACollecter obligatoire et non vide : au moins une question factuelle (« Quel est… ? », « Combien… ? ») dont la réponse figure dans une source officielle",
        });
      }
    }),
  );
}

const sortieSchema = creerSortieSchema(false);

type Sortie = z.infer<typeof sortieSchema>;

/**
 * Cadrage fourni par le plan 365 (chaîne branchée sur le plan, lot L2). Ce sont des DONNÉES :
 * elles entrent dans le prompt par `encadrerDonnees`, jamais comme consigne ni comme constat.
 */
export interface ContextePlan365 {
  /** Angle proposé par le plan : une hypothèse éditoriale à vérifier dans les pages lues. */
  readonly angle: string | null;
  readonly longueurCible: number | null;
  /**
   * Gabarit du type du titre (`modele` du plan), quand il existe dans le catalogue des gabarits :
   * IMPOSÉ par le code. La fourchette de longueur et les règles de plan viennent de lui, jamais du
   * gabarit que le modèle aurait choisi (un comparatif ne se mesure pas avec la fourchette d'une analyse).
   */
  readonly gabaritImpose?: Gabarit;
  /** Chemins internes déjà préfixés par la langue (« /fr/… »), jamais /appel. */
  readonly liensInternes: ReadonlyArray<string>;
  /** Libellés de sources officielles à chercher (pas des pages lues). */
  readonly sourcesOfficielles: ReadonlyArray<string>;
  /**
   * Mot-clé SEO du plan : IMPOSÉ par le code. Il remplace `motCle` du stratège dans le brief (le
   * modèle ne l'invente plus). Absent = ancien comportement.
   */
  readonly motCle?: string;
  /**
   * metaTitre fixé par le plan (colonne `meta_titre` du CSV) : DONNÉE, le modèle le recopie tel quel
   * dans `metaTitre`. Absent = le stratège le rédige.
   */
  readonly metaTitreImpose?: string;
  /** Bloc DÉJÀ sérialisé (`serialiserSituations`, filtre public F149) ; absent si l'interrupteur est éteint. */
  readonly situations?: string;
  /** Identifiants des réalisations du catalogue dont `situations` est tirée (traçabilité de l'apport C). */
  readonly situationsIds?: ReadonlyArray<string>;
}

/** Vrai pour un besoin du plan 365 dont le contexte porte des situations du catalogue (matière valable). */
export function avecSituationsCatalogue(e: EntreeStrateg): boolean {
  return estBesoinPlan365(e.besoin) && (e.contextePlan?.situations ?? "").trim() !== "";
}

/** Consigne ajoutée quand le bloc plan-situations est fourni : une matière valable, jamais un client réel. */
export const CONSIGNE_SITUATIONS_CATALOGUE = [
  "Le bloc plan-situations contient des exemples TYPES du catalogue Axion-IA.com : c'est une matière VALABLE, en plus des pages lues. Réserve-la en apport de type C (angle PME française : situation type) et appuie l'angle dessus.",
  "Ces situations restent des exemples types, étiquetés comme tels : ne les présente JAMAIS comme un client réel ni comme un témoignage, et n'invente aucun client, aucun chiffre.",
].join("\n");

/**
 * Vrai pour un besoin né du plan 365, et lui seul : origine « plan » ET référence `plan365:v1:<id>`.
 * C'est la SEULE origine qui peut se passer de note de terrain (décision du propriétaire : aucune
 * note n'est demandée à personne). Toute autre origine garde l'exigence des 40 caractères.
 */
export function estBesoinPlan365(besoin: Question): boolean {
  return (
    besoin.origine === "plan-editorial" &&
    besoin.reference.startsWith(PREFIXE_REFERENCE_PLAN365) &&
    besoin.reference.length > PREFIXE_REFERENCE_PLAN365.length
  );
}

export interface EntreeStrateg {
  /** Consignes éditoriales (LOT 2) ; absent = prompt inchangé. */
  readonly consignes?: ConsignesRedaction;
  readonly besoin: Question;
  /**
   * Note de terrain réelle ou constat anonymisé ; sans elle, pas de contenu, SAUF pour un besoin du
   * plan 365 (`estBesoinPlan365`) : sa matière vient alors des pages publiques et officielles lues.
   */
  readonly noteTerrain: string | null;
  /** Cadrage du plan 365 (angle, longueur, liens, sources à chercher), en DONNÉES. */
  readonly contextePlan?: ContextePlan365;
  /** Exemples récents du secteur (LOT 7), en DONNÉES ; absent = prompt inchangé. */
  readonly exemples?: ExemplesRecents;
  /** Connaissances internes (hors dossier de preuves) ; absent = prompt inchangé. */
  readonly connaissances?: ConnaissancesInternes;
  /** Questions réelles disponibles (réserve de besoins, Search Console, plan éditorial). */
  readonly questionsConnues: ReadonlyArray<Question>;
  /**
   * Lot 6, FACULTATIF : vraies pages du site proches du titre (≤ 40 chemins « /fr/… »), en DONNÉES.
   * Absent ou vide, le prompt reste identique octet pour octet. Jamais stocké (reprises sans repayer).
   */
  readonly pagesReelles?: ReadonlyArray<string>;
  /** Carte des requêtes : URL qui couvre déjà cette requête, ou null. */
  readonly urlCouvrante: (requete: string) => string | null;
  /** Page qui sert une intention refusée (registre de la porte, sinon carte), ou null. */
  readonly pageProprietaire: (requete: string) => string | null;
  /** Une donnée réelle et agrégée d'Axion-IA existe (type D) ; sinon D est indisponible. */
  readonly donneePropreDisponible: boolean;
  readonly urlSite: string;
  /** Hôtes du site acceptés en URL absolue (lot 6) ; absent = hôtes d'origine. */
  readonly hotesSite?: ReadonlyArray<string>;
}

export interface StructureBrief {
  readonly versionStructure: 1;
  readonly intention: (typeof INTENTIONS_RECHERCHE)[number];
  readonly gabaritCible: Gabarit;
  readonly h1: string;
  /** Titre de la page dans Google (38-45, sans la marque), rédigé par le stratège ; jamais coupé. */
  readonly metaTitre?: string;
  readonly lecteur: { readonly profil: ProfilBesoin; readonly metier: string };
  readonly angleUnique: string;
  readonly lacunesConcurrents: ReadonlyArray<string>;
  readonly pagesLues: ReadonlyArray<PageLue>;
  readonly formatDominant: string;
  readonly ecartFormat: string | null;
  readonly questionPrincipale: number;
  readonly questionsEcartees: ReadonlyArray<{ question: string; motif: string }>;
  readonly faitsACollecter: ReadonlyArray<string>;
  readonly planHn: ReadonlyArray<{
    readonly type: (typeof TYPES_SECTION)[number];
    readonly intitule: string;
    readonly question: number | null;
    readonly blocAttendu: string | null;
  }>;
  readonly faqPrevue: ReadonlyArray<number>;
  readonly apportsReserves: ReadonlyArray<{
    readonly type: (typeof TYPES_APPORT)[number];
    readonly description: string;
  }>;
  readonly appelAction: (typeof APPELS_ACTION)[number];
  readonly liensInternes: ReadonlyArray<string>;
  readonly fourchetteMots: {
    readonly min: number;
    readonly max: number;
    readonly methode: "mesure" | "repli-gabarit";
    readonly mediane: number | null;
    readonly pagesRetenues: number;
  };
}

/**
 * `intention_hors_article` et `deja_couvert` sont deux VERDICTS distincts ; le code de refus enregistré
 * est `intention_couverte` (la liste fermée de C4 n'a pas de code propre : à ajouter à C4 si la console
 * doit les distinguer, décision à prendre avec la porte).
 * Codes de la liste fermée de C4 : le compilateur refuse tout autre nom. */
export const CODES_STRATEG = [
  "pas_d_angle",
  "pas_de_matiere",
  "intention_couverte",
] as const satisfies ReadonlyArray<CodeRefus>;
export type CodeRefusStrateg = (typeof CODES_STRATEG)[number];

export type ResultatStrateg =
  | {
      readonly verdict: "brief_pret";
      readonly brief: Brief;
      readonly structure: StructureBrief;
      /** Appel Journée IA : relecture humaine obligatoire (règle existante). */
      readonly relectureHumaineObligatoire: boolean;
      /** Règles SEO non tenues : au journal, jamais un refus. */
      readonly avertissements?: ReadonlyArray<string>;
    }
  | {
      readonly verdict: "pas_de_matiere";
      readonly raison: string;
      readonly codeRefus: "pas_de_matiere";
      readonly diagnostic?: string;
    }
  | {
      readonly verdict: "pas_d_angle";
      readonly raison: string;
      readonly codeRefus: "pas_d_angle";
      readonly diagnostic?: string;
    }
  | {
      readonly verdict: "deja_couvert";
      readonly raison: string;
      readonly urlCouvrante: string;
      readonly codeRefus: "intention_couverte";
    }
  | {
      readonly verdict: "intention_hors_article";
      readonly raison: string;
      readonly diagnostic?: string;
      /** Lue par le code, jamais saisie par le modèle. */
      readonly pageProprietaire: string | null;
      /** Sans page existante : signalement à Will, jamais un article de remplacement. */
      readonly signaler: boolean;
      readonly codeRefus: "intention_couverte";
    }
  | {
      readonly verdict: "brief_invalide";
      readonly raison: string;
      readonly problemes: string[];
      readonly diagnostic?: string;
    }
  | { readonly verdict: "illisible"; readonly raison: string; readonly diagnostic?: string };

/** Ajout au prompt SEULEMENT pour un besoin du plan 365 sans note de terrain. */
export const CONSIGNE_SANS_NOTE = [
  "AUCUNE note de terrain n'existe pour ce sujet, et personne n'en fournira. Ta matière est UNIQUEMENT ce que tu lis dans des pages publiques et officielles (textes de loi, administrations, statistiques publiques, éditeurs).",
  "N'invente JAMAIS une expérience vécue, un client, un témoignage, un cas réel, ni un chiffre : un apport de type A est un exemple type étiqueté comme tel, un apport de type B cite une page que tu as lue.",
  "Avant d'écrire le brief, LIS avec l'outil web_fetch au moins 2 des pages trouvées par web_search (les plus officielles) : un résultat de recherche seul ne suffit pas. pagesLues ne cite que des pages réellement ouvertes avec web_fetch.",
  "L'angle et les sources du bloc plan-* sont une HYPOTHÈSE éditoriale à vérifier dans les pages lues, jamais un constat. Si les pages lues n'étayent pas cette hypothèse, construis l'angle avec ce que tu as lu (voir la consigne du sujet du plan) ; si tu ne trouves AUCUNE source publique exploitable, écris quand même le brief (explications, méthodes, exemples étiquetés ; apports A et C ; aucun chiffre). Seul motif admis de « pas_d_angle » (avec apportInsuffisant à true) : au moins 3 pages lues disent déjà tout, aucun bloc plan-situations n'est fourni et tu n'as aucun apport à ajouter ; explique-le précisément dans raison.",
  "Remplis faitsACollecter (OBLIGATOIRE, jamais vide) avec les questions factuelles dont la réponse figure dans des sources officielles.",
].join("\n");

/** Ajout au prompt pour tout besoin du plan 365 (titre déjà validé par le propriétaire). */
export const CONSIGNE_ANGLE_PLAN = [
  "SUJET DU PLAN ÉDITORIAL : le titre est déjà validé, ce n'est pas à toi d'en juger l'intérêt. L'absence de source publique n'est PAS un motif de refus : écris alors le brief avec des explications, des méthodes et des exemples étiquetés (apports A et C, aucun chiffre). Seul motif admis de « pas_d_angle » : au moins 3 pages lues disent déjà tout, aucun bloc plan-situations n'est fourni et tu n'as aucun apport à ajouter ; mets alors apportInsuffisant à true et explique précisément dans raison (au moins 40 caractères).",
  "Dans tous les autres cas, CONSTRUIS l'angle avec ce que tu as lu, même si les concurrents couvrent déjà le sujet : un calcul détaillé sur un exemple type CLAIREMENT étiqueté comme exemple (jamais présenté comme un cas client réel ; les paramètres sont posés comme hypothèses ou tirés d'une page lue, aucun chiffre inventé), l'erreur courante, l'étape souvent sautée, les obligations et le calendrier français.",
].join("\n");

/** Ajout au prompt de l'UNE relance ciblée après un `pas_d_angle` non justifié sur un titre du plan. */
export const CONSIGNE_RELANCE_ANGLE =
  "RELANCE : ta réponse précédente concluait « pas_d_angle » alors que des pages publiques ont été lues (voir les blocs). Pour un titre du plan, ce verdict n'est admis que sans aucune source publique exploitable (aucuneSourcePublique à true) ou, sans bloc plan-situations, si au moins 3 pages lues disent déjà tout (apportInsuffisant à true). Construis maintenant le brief complet (verdict « brief ») avec ces pages : exemple type étiqueté, erreur courante, étape sautée, obligations et calendrier français. Tu n'as plus d'outil web : appuie-toi uniquement sur les pages fournies. Si, vraiment, aucune de ces pages n'est exploitable, réponds « pas_d_angle » avec aucuneSourcePublique à true et la raison.";

/** Relance quand le stratège refuse faute de toute source publique : peu de sources n'arrête rien. */
export const CONSIGNE_RELANCE_SANS_SOURCE =
  "RELANCE : ta réponse précédente concluait « pas_d_angle » faute de source publique. Ce n'est pas un motif de refus. Construis maintenant le brief complet (verdict « brief ») avec des explications, des méthodes et des exemples étiquetés comme tels : apports A et C, pagesLues vide si tu n'as lu aucune page, aucun chiffre, aucune règle de droit affirmée. Tu n'as plus d'outil web. Remplis faitsACollecter avec les questions à vérifier.";

/** Ajout au prompt SEULEMENT quand des pages réelles sont fournies (lot 6). */
const CONSIGNE_PAGES_REELLES =
  "Liens internes : choisis UNIQUEMENT parmi les chemins des blocs pages-reelles-du-site et plan-liens-internes. N'invente jamais un chemin : le code retire tout lien hors de ces listes.";

/** Valeurs admises de chaque liste fermée, construites depuis les constantes (jamais recopiées). */
export const CONSIGNE_VALEURS_ADMISES = [
  "Valeurs admises (copie-les EXACTEMENT, rien d'autre) :",
  `- intention : ${INTENTIONS_RECHERCHE.join(", ")} (en anglais, jamais « informationnelle » ni « commerciale »)`,
  `- sousIntention : ${BESOINS_SOUS_INTENTION.join(", ")}`,
  `- gabaritCible : ${GABARITS.join(", ")}`,
  `- lecteur.profil : ${PROFILS_BESOIN.join(", ")}`,
  `- questions[].origine : ${ORIGINES_QUESTION.join(", ")}`,
  `- planHn[].type : ${TYPES_SECTION.join(", ")}`,
  `- apportsReserves[].type : ${TYPES_APPORT.join(", ")}`,
  `- appelAction : ${APPELS_ACTION.join(", ")}`,
].join("\n");

/** Exemple COMPLET de la réponse attendue : clés exactes du schéma (testé contre `schemaSortieStrateg`). */
export const EXEMPLE_JSON_STRATEG = {
  verdict: "brief",
  raison: null,
  aucuneSourcePublique: null,
  apportInsuffisant: null,
  intention: "informational",
  sousIntention: null,
  gabaritCible: "guide",
  ecartFormat: null,
  motCle: "délai de paiement facture entreprise",
  h1: "Quel est le délai de paiement légal d'une facture entre entreprises ?",
  metaTitre: "Délai de paiement d'une facture : les règles",
  lecteur: { profil: "pme", metier: "dirigeant de PME de services" },
  angleUnique:
    "Le calcul des pénalités sur un exemple type, et l'erreur courante du point de départ.",
  lacunesConcurrents: ["Aucun exemple chiffré des pénalités."],
  pagesLues: [{ url: "https://exemple.gouv.fr/delais-de-paiement", format: "guide-etapes" }],
  questions: [
    {
      question: "Quel est le délai de paiement légal d'une facture entre entreprises ?",
      origine: "plan-editorial",
      reference: "plan365:v1:123",
      principale: true,
    },
    {
      question: "Comment calculer les pénalités de retard ?",
      origine: "autre-source",
      reference: "https://exemple.gouv.fr/delais-de-paiement",
    },
  ],
  faitsACollecter: [
    "Quel est le délai maximal légal de paiement entre professionnels ?",
    "Quel est le taux minimal des pénalités de retard ?",
  ],
  planHn: [
    {
      type: "informatif",
      intitule: "Quel est le délai de paiement légal entre entreprises ?",
      question: 0,
      blocAttendu: "Réponse directe puis texte de loi",
    },
    {
      type: "etape",
      intitule: "Comment calculer les pénalités de retard ?",
      question: 1,
      blocAttendu: "Exemple type étiqueté",
    },
  ],
  faqPrevue: [1],
  apportsReserves: [
    { type: "A", description: "Exemple type de calcul de pénalités, étiqueté comme exemple." },
    { type: "B", description: "Taux de pénalité lu dans la page officielle." },
  ],
  appelAction: "diagnostic",
  liensInternes: [],
  cluster: "gestion-administrative",
  requetesSecondaires: ["pénalités de retard facture", "délai paiement 60 jours"],
  champSemantique: ["facture", "échéance"],
  entites: ["Code de commerce"],
} as const;

/** Longueurs maximales et formes que le schéma impose (la consigne les écrit pour que le brief les tienne). */
export const CONSIGNE_FORMES_STRATEG = [
  "Formes imposées (une réponse qui les dépasse est coupée ou refusée) :",
  '- lecteur = {"profil":…, "metier":…} : la clé s\'appelle « metier » (200 caractères au plus), jamais « secteur » ni « description » ;',
  "- angleUnique 500 caractères au plus ; raison 500 ; ecartFormat 300 ; lacunesConcurrents 10 éléments de 300 ; pagesLues 5 éléments au plus ;",
  "- questions 20 au plus (question 300 caractères) ; planHn 20 au plus (intitule 200 ; blocAttendu 100 caractères au plus, ou null ; question = INDEX numérique dans questions, ou null) ;",
  "- faqPrevue = liste d'INDEX numériques (entiers à partir de 0) dans questions, jamais le texte des questions ;",
  "- faitsACollecter : OBLIGATOIRE et NON VIDE pour un brief (1 à 20 questions factuelles de 300 caractères au plus, dont la réponse figure dans une source officielle et change ce que le lecteur décide ; jamais un indicateur général de conjoncture).",
  "Exemple COMPLET d'une réponse valide (mêmes clés, mêmes types) :",
  JSON.stringify(EXEMPLE_JSON_STRATEG),
].join("\n");

export const SYSTEM_STRATEG = [
  "Tu es le stratège de brief d'une équipe éditoriale qui écrit pour les décideurs des TPE et PME de tous les métiers, associations, fédérations, groupements, collectivités et administrations, sans ordre de priorité ; chaque brief vise un public et un secteur précis (profil du lecteur : tpe, pme, eti, grand_groupe ou public). Ce sont de vraies questions de décideurs : concrètes, décisionnelles, sans jargon.",
  "Lis avec web_search puis web_fetch les 5 premières pages de résultats pour la question. Note pour chacune son format : " +
    FORMATS_OBSERVES.join(", ") +
    ". Tu ne comptes ni mots ni URL : le code le fait.",
  CONSIGNE_PDF,
  "Cherche l'ANGLE UNIQUE : ce que cette page dira que les concurrentes ne disent pas (chiffre absent, étape sautée, erreur courante). L'angle dit ce que le dirigeant y gagne et prend parti. Il n'affirme aucun ordre de grandeur sans source (« le coût vient rarement de… ») : pose-le comme un point à vérifier. Écris une lacune par page concurrente lue (ce qu'elle ne dit pas) dans lacunesConcurrents. Sans angle, réponds verdict « pas_d_angle » avec une raison. Si l'intention est transactionnelle (demande de prix incluse), locale ou de navigation, réponds « intention_hors_article » : une page existante la sert.",
  "Plan adapté au sujet (pas de plan fixe) : H2 formulés comme les vraies questions des dirigeants, terminés par « ? », 3 à 14 mots, jamais « Introduction », « Conclusion », « En résumé ». Chaque question du plan renvoie à l'index d'une question du brief. N'invente AUCUNE question : n'utilise que celles fournies ou lues dans une page (origine autre-source, référence = URL lue). La question principale est celle du H1 (principale: true). Dans questions, donne au moins cinq questions de lecteur qui ne sont PAS des intertitres du plan. faqPrevue : 5 à 8 questions réelles ; d'abord des questions nouvelles, qui ne reprennent ni un H2 ni une réponse du plan (relève-en assez dans les pages lues), et seulement s'il en manque pour atteindre 3, UNE question d'un H2 (la réponse, courte, sous un autre angle, ne répète pas la section) ; moins si tu n'en as pas assez, sans jamais en inventer.",
  "Questions de la FAQ : des questions que le lecteur se pose sur CE sujet, jamais sur la création d'un site ni adressées à un vendeur. En industrie ou sous-traitance, la confidentialité des plans et des données du donneur d'ordre est dans le sujet.",
  "Réserve dès le brief au moins 2 apports originaux distincts parmi : A exemple type étiqueté (jamais un client réel), B chiffre sourcé (seulement s'il aide à décider), C angle PME française (droit, obligations, calendrier), D donnée propre Axion-IA.com (seulement si fournie).",
  "Exemple chiffré (apport A) : prévois deux cas dans un même tableau, le départ et le proposé, colonnes nommées d'après ce qui change vraiment (« sans règle » et « avec règle », « prix actuel » et « prix relevé », « saisie à la main » et « saisie préparée par l'IA » ; « avec l'IA » seulement pour ce que l'outil fait lui-même), avec prix, coût de l'outil en hypothèse, marge, argent encaissé séparé des heures rendues (le temps d'un salaire payé de toute façon est une « valeur du temps », pas un coût économisé), et écris-le dans le blocAttendu de la section. Libellés de colonne ou de ligne et hypothèses de l'exemple : jamais « mise en place », « automatisation », « offre », « formation », « accompagnement » ni « demi-journée », qui s'y lisent comme une prestation de la maison : écris « coût de démarrage », « coût de l'outil », ou des heures. Aucun montant de l'exemple n'est égal à un tarif de la maison.",
  "Droit : d'une règle dont tu n'as lu que le titre d'un article ou d'un chapitre, ne tire ni H2 ni angle ; mets plutôt son contenu dans faitsACollecter.",
  "Règles de marque :\n- " + REGLES_MARQUE_PROMPT,
  CONSIGNE_DONNEES,
  "Titres : le H1 est imposé par le plan ; tu rédiges seulement metaTitre.\n" + META_TITLE_RULE,
  "Mot-clé SEO : quand le bloc plan-mot-cle est fourni, il est IMPOSÉ (recopie-le tel quel dans motCle). Le plan doit le faire apparaître dans au moins un H2, et le H1 le porte ; la réponse directe qui ouvre l'article le contiendra, ce que le rédacteur recevra comme consigne. Fournis 3 à 7 requetesSecondaires (jamais plus de 7), distinctes du mot-clé, proches de l'intention.",
  "Le mot-clé est une requête, pas une phrase : dans le H1, les H2 et les questions, emploie ses mots avec les articles et prépositions du français.",
  CONSIGNE_VALEURS_ADMISES,
  CONSIGNE_FORMES_STRATEG,
  'Réponds uniquement par un objet JSON (verdict "brief", "pas_d_angle" ou "intention_hors_article" ; raison : OBLIGATOIRE pour pas_d_angle et intention_hors_article, une phrase de 500 caractères au plus ; aucuneSourcePublique : booléen, true seulement pour pas_d_angle faute de toute source publique exploitable ; apportInsuffisant : booléen, true seulement pour pas_d_angle quand les pages lues disent déjà tout et qu’aucun apport n’est possible ; champs intention, sousIntention, gabaritCible, motCle, h1, metaTitre, lecteur, angleUnique, lacunesConcurrents, pagesLues[{url,format}], questions[{question,origine,reference,principale}], faitsACollecter, planHn[{type,intitule,question,blocAttendu}], faqPrevue, apportsReserves[{type,description}], appelAction "diagnostic" ou "journee-ia" (identifiants internes : ne les écris jamais dans le texte, aucun titre, aucune phrase ne les reprend), liensInternes, cluster, requetesSecondaires, champSemantique, entites).',
].join("\n\n");

const norme = (s: string) =>
  s
    .replace(/[\s  ]+/g, " ")
    .trim()
    .toLowerCase();

/** Même forme que `type-du-titre.ts` (« guide ») : la page numérote les `<h2>` « Étape n ». */
export const CONSIGNE_FORME_GUIDE =
  "Gabarit guide imposé : au moins 3 sections de type « etape » du planHn ont un intitulé « Étape 1 : verbe d'action… », puis « Étape 2 : … », « Étape 3 : … », en numérotation continue. Pour elles seules, cette forme remplace le titre en question.";

/** Ce que la page sait mettre en forme, demandé au plan pour chaque gabarit imposé qui en a besoin. */
export const CONSIGNES_FORME_GABARIT: Partial<Record<Gabarit, string>> = {
  guide: CONSIGNE_FORME_GUIDE,
  selection:
    "Gabarit sélection imposé : chaque option a sa section, dont l'intitulé la nomme (jamais une question) ; la dernière section du planHn, intitulée « Le tableau récapitulatif des options », demande en blocAttendu un tableau de synthèse des options.",
  comparatif:
    "Gabarit comparatif imposé : une section courte du planHn, intitulée « Quand choisir A, quand choisir B » (A et B remplacés par les options comparées), dit dans quel cas retenir chacune.",
  definition:
    "Gabarit définition imposé : la dernière section du planHn, intitulée « Les termes liés à connaître », demande en blocAttendu une liste des notions voisines réellement employées dans l'article.",
};

function blocsPlan(c: ContextePlan365): string[] {
  const blocs: string[] = [];
  const forme = c.gabaritImpose ? CONSIGNES_FORME_GABARIT[c.gabaritImpose] : undefined;
  if (forme) blocs.push(forme);
  if (c.motCle?.trim()) blocs.push(encadrerDonnees("plan-mot-cle", c.motCle.trim()));
  if (c.metaTitreImpose?.trim()) {
    blocs.push(
      encadrerDonnees("plan-meta-titre-impose", c.metaTitreImpose.trim()),
      "Recopie le bloc plan-meta-titre-impose tel quel dans metaTitre.",
    );
  }
  if (c.situations?.trim()) {
    blocs.push(
      "Situations concrètes liées au sujet : à utiliser pour illustrer le gain dans l'angle et le plan (au plus une) ; jamais de chiffre inventé.",
      encadrerDonnees("plan-situations", c.situations.trim()),
    );
  }
  if (c.angle) blocs.push(encadrerDonnees("plan-angle-propose", c.angle));
  if (c.longueurCible !== null) {
    blocs.push(encadrerDonnees("plan-longueur-cible-mots", String(c.longueurCible)));
  }
  if (c.liensInternes.length > 0) {
    blocs.push(encadrerDonnees("plan-liens-internes", c.liensInternes.join("\n")));
  }
  if (c.sourcesOfficielles.length > 0) {
    blocs.push(encadrerDonnees("plan-sources-officielles", c.sourcesOfficielles.join("\n")));
  }
  return blocs;
}

function avecPagesReelles(e: EntreeStrateg): boolean {
  return (e.pagesReelles?.length ?? 0) > 0;
}

function construireUser(e: EntreeStrateg, sansNote: boolean): string {
  const connues = e.questionsConnues
    .map((q, i) => `${i}. ${q.question} [${q.origine} : ${q.reference}]`)
    .join("\n");
  return [
    encadrerDonnees("question-a-traiter", e.besoin.question),
    // Hors plan 365 sans note, le prompt reste ce qu'il a toujours été.
    sansNote
      ? "Note de terrain : aucune. N'en suppose aucune."
      : encadrerDonnees("note-de-terrain", e.noteTerrain ?? ""),
    ...(e.contextePlan ? blocsPlan(e.contextePlan) : []),
    ...(avecPagesReelles(e)
      ? [encadrerDonnees("pages-reelles-du-site", e.pagesReelles!.join("\n"))]
      : []),
    ...blocsExemplesRecents(e.exemples),
    ...blocsConnaissances(e.connaissances),
    encadrerDonnees("questions-connues", connues),
    `Donnée propre Axion-IA.com (type D) disponible : ${e.donneePropreDisponible ? "oui" : "non"}.`,
  ].join("\n\n");
}

function texteCompletDe(s: Sortie): string {
  return [
    s.motCle,
    s.h1,
    s.angleUnique,
    ...(s.lacunesConcurrents ?? []),
    ...(s.faitsACollecter ?? []),
    ...(s.planHn ?? []).map((p) => p.intitule),
    ...(s.apportsReserves ?? []).map((a) => a.description),
    ...(s.liensInternes ?? []),
    s.cluster,
    ...(s.requetesSecondaires ?? []),
    ...(s.entites ?? []),
    ...(s.champSemantique ?? []),
    ...(s.questions ?? []).map((q) => q.question),
    s.lecteur?.metier,
    s.ecartFormat,
    s.raison,
  ]
    .filter((x): x is string => typeof x === "string")
    .join("\n");
}

export async function strategeBrief(
  e: EntreeStrateg,
  appelBrut: AppelModele,
  compteur: CompteurCout,
): Promise<ResultatStrateg> {
  // C44 : appels payants comptés. Règle : UNE redemande de qualité (angle OU brief) au total, la
  // correction JSON de la 1re lecture comptant pour la redemande de brief.
  let nbAppels = 0;
  const appel: AppelModele = (requete) => {
    nbAppels += 1;
    return appelBrut(requete);
  };
  // Filtres sans appel : les moins chers.
  const noteSuffisante =
    !!e.noteTerrain && e.noteTerrain.trim().length >= NOTE_TERRAIN_MIN_CARACTERES;
  // Seul un besoin du plan 365 peut se passer de note : sa matière vient des sources publiques lues.
  const sansNotePlan = !noteSuffisante && estBesoinPlan365(e.besoin);
  if (!noteSuffisante && !sansNotePlan) {
    return {
      verdict: "pas_de_matiere",
      raison: "Aucune note de terrain réelle ni constat anonymisé pour ce sujet.",
      codeRefus: "pas_de_matiere",
      diagnostic: `refus avant tout appel : note de terrain absente ou de moins de ${NOTE_TERRAIN_MIN_CARACTERES} caractères, et besoin hors plan 365 (origine « ${e.besoin.origine} »)`,
    };
  }
  const deja = e.urlCouvrante(e.besoin.question);
  if (deja) {
    return {
      verdict: "deja_couvert",
      raison: "Une requête = une URL : cette question est déjà couverte.",
      urlCouvrante: deja,
      codeRefus: "intention_couverte",
    };
  }

  const planBesoin = estBesoinPlan365(e.besoin);
  const avecSituations = avecSituationsCatalogue(e);
  const systemBase = [
    sansNotePlan ? `${SYSTEM_STRATEG}\n\n${CONSIGNE_SANS_NOTE}` : SYSTEM_STRATEG,
    ...(planBesoin ? [CONSIGNE_ANGLE_PLAN] : []),
    ...(avecSituations ? [CONSIGNE_SITUATIONS_CATALOGUE] : []),
  ].join("\n\n");
  const systemComplet = systemeAvecFiche(
    avecConsignes(
      avecPagesReelles(e) ? `${systemBase}\n\n${CONSIGNE_PAGES_REELLES}` : systemBase,
      e.consignes,
    ),
    e.connaissances,
  );
  const reponse = await appelerRole(appel, compteur, "strateg", {
    system: systemComplet,
    user: construireUser(e, sansNotePlan),
    maxTokens: MAX_TOKENS_STRATEG,
    schemaJson: schemaJsonDe(sortieSchema),
    outils: ["web_search", "web_fetch"],
    maxRecherches: 5,
    maxLectures: 5,
  });
  const appelsAvantLecture = nbAppels;
  // Trace propre à cet appel, passée par fermeture aux schémas (aucun état global).
  const traceFaqIgnorees: string[] = [];
  const traceMetier: string[] = [];
  const schemaLecture = creerSortieSchema(sansNotePlan, traceFaqIgnorees, traceMetier);
  const schemaRepli = creerSortieSchema(false, traceFaqIgnorees, traceMetier);
  let lu = await lireJsonAvecUneCorrection(
    appel,
    compteur,
    "strateg",
    reponse,
    // Titre du plan sans note : `faitsACollecter` vide est signalé à l'UNIQUE correction JSON.
    schemaLecture,
    MAX_TOKENS_STRATEG,
    // La correction JSON ne change jamais un verdict déjà lisible dans la 1re réponse.
    {
      champsIntangibles: ["verdict"],
      preparer: (v) => normaliserFormeSortie(v, traceFaqIgnorees, traceMetier),
    },
  );
  // Dernier recours (aucun appel de plus) : si seul `faitsACollecter` vide a fait échouer la lecture,
  // le brief est relu sans cette exigence, d'abord dans la 1re réponse puis dans la réponse de la
  // correction (qui peut réparer la forme et laisser les faits vides). Les faits vides aboutissent alors
  // à pas_de_matiere (diagnostic clair), jamais à « illisible » ; aucun fait n'est inventé.
  if (!lu.ok && sansNotePlan) {
    const textes = [
      reponse.texte,
      ...(lu.texteCorrection !== undefined ? [lu.texteCorrection] : []),
    ];
    for (const texteRelu of textes) {
      const repli = lireJson(texteRelu, schemaRepli, {
        preparer: (v) => normaliserFormeSortie(v, traceFaqIgnorees, traceMetier),
      });
      if (!repli.ok) continue;
      lu = lu.diagnostic
        ? { ok: true, valeur: repli.valeur, diagnostic: lu.diagnostic }
        : { ok: true, valeur: repli.valeur };
      break;
    }
  }
  // Diagnostic de tout abandon : erreur de schéma de la 1re lecture + extrait borné de la réponse brute,
  // arrêt du modèle (max_tokens = tronquée) et bilan des lectures de pages (erreurs web_fetch comptées).
  const bilan = bilanLectures(reponse);
  let diagnostic = formaterDiagnostic({
    ...(lu.diagnostic ?? {
      erreurSchema: "aucune (1re lecture conforme au schéma)",
      extrait: extraitBorne(reponse.texte),
      ...(reponse.arret !== undefined ? { arret: reponse.arret } : {}),
    }),
    lectures: libelleBilan(bilan),
  });
  // Dédoublonnage : le repli et la correction JSON rejouent la normalisation.
  const faqIgnoreesLues = [...new Set(traceFaqIgnorees)];
  if (faqIgnoreesLues.length > 0) {
    diagnostic += `\nfaqPrevue : ${faqIgnoreesLues.length} question(s) ignorée(s) faute de correspondance : ${faqIgnoreesLues
      .map((q) => q.slice(0, 80))
      .join(" | ")}`;
  }
  // Le métier du lecteur rempli depuis secteur / description est noté comme les autres corrections de forme.
  const formeNotee = lu.ok ? [...new Set([...(lu.formeCorrigee ?? []), ...traceMetier])] : [];
  if (formeNotee.length > 0) {
    diagnostic += `\nforme corrigée par le code (aucun abandon) : ${formeNotee.join(" | ")}`;
  }
  const avec = <R extends ResultatStrateg>(r: R): R =>
    r.verdict === "brief_pret" ? r : { ...r, diagnostic };
  if (!lu.ok) return avec({ verdict: "illisible", raison: `Brief illisible (${lu.raison})` });
  let s = lu.valeur;

  // Titre du plan : « pas_d_angle » n'est admis qu'avec la justification « aucune source publique
  // exploitable ». Sinon UNE relance ciblée (sans outil web, sous les plafonds de coût existants).
  // C44 : UNE seule relance payante pour tout le rôle (angle OU brief refusé), jamais les deux.
  let relanceFaite = false;
  if (s.verdict === "pas_d_angle" && planBesoin) {
    const lues = (reponse.sources ?? []).filter((p) => (p.texte ?? "").trim().length > 0);
    // Vrai refus d'un sujet sans apport : les QUATRE conditions, sinon la relance ci-dessous.
    const sansApport =
      s.apportInsuffisant === true &&
      new Set(lues.map((p) => cleUrl(p.url))).size >= APPORT_PAGES_LUES_MIN &&
      (s.raison ?? "").trim().length >= APPORT_RAISON_MIN_CARACTERES &&
      !avecSituations;
    if (sansApport) diagnostic += "\napport insuffisant établi : refus sans relance";
    // Aucune page lue : la relance demande un brief sans source (peu de sources n'arrête pas un article).
    else {
      relanceFaite = true;
      const relance = await relancerAngle(e, systemComplet, sansNotePlan, s, lues, appel, compteur);
      if (relance !== null) {
        diagnostic += `\nrelance ciblée après pas_d_angle non justifié (raison d'origine : ${s.raison ?? "?"}) : ${
          relance.ok ? `verdict ${relance.valeur.verdict}` : `illisible (${relance.raison})`
        }`;
        if (relance.ok) s = relance.valeur;
      } else {
        diagnostic += "\nrelance ciblée non lancée : plafond de coût ou erreur d'appel";
      }
    }
  }

  if (s.verdict === "pas_d_angle") {
    return avec({
      verdict: "pas_d_angle",
      raison: s.raison ?? "Aucun angle que les concurrents ne disent pas.",
      codeRefus: "pas_d_angle",
    });
  }
  const intention = s.intention;
  if (s.verdict === "brief" && intention === undefined) {
    return avec({
      verdict: "brief_invalide",
      raison: "Intention de recherche absente du brief.",
      problemes: ["intention_absente"],
    });
  }
  if (
    s.verdict === "intention_hors_article" ||
    (intention !== "informational" && intention !== "commercial_investigation")
  ) {
    const page = e.pageProprietaire(e.besoin.question);
    return avec({
      verdict: "intention_hors_article",
      raison: s.raison ?? "Cette intention est servie par une page existante, pas par un article.",
      pageProprietaire: page,
      signaler: page === null,
      codeRefus: "intention_couverte",
    });
  }
  const notesCode: string[] = [];
  if (sansNotePlan) {
    // Peu ou pas de source web n'arrête plus l'article : sans aucune source, le brief est gardé et le
    // collecteur cherche les faits depuis ses questions. Seul reste refusé le brief qui, AVEC des
    // sources, n'a aucun fait à collecter (sauf situations du catalogue, apport C de C44/C45).
    const nbFaits = (s.faitsACollecter ?? []).length;
    const aucuneSource = bilan.avecTexte === 0 && bilan.nonLues === 0;
    if (nbFaits === 0 && !avecSituations && !aucuneSource) {
      return avec({
        verdict: "pas_de_matiere",
        raison: `Aucune note de terrain et aucun fait à collecter pour ce sujet du plan. ${libelleBilan(bilan, nbFaits)}`,
        codeRefus: "pas_de_matiere",
      });
    }
    if (aucuneSource) {
      diagnostic += `\naucune source publique : ${libelleBilan(bilan, nbFaits)} ; le brief est gardé`;
    }
    if (nbFaits === 0) {
      const questionsBrief = (s.questions ?? []).map((q) => q.question);
      const questionsFaits = (questionsBrief.length > 0 ? questionsBrief : [e.besoin.question])
        .slice(0, 20)
        .map((q) => tronquerProprement(`Quelle source officielle datée répond à : ${q}`, 300));
      s = { ...s, faitsACollecter: questionsFaits };
      notesCode.push(
        `faitsACollecter vide : ${questionsFaits.length} question(s) du brief confiée(s) au collecteur`,
      );
    }
  }
  const premier = valider(e, s, intention, reponse.sources ?? [], notesCode);
  const noterCode = () => {
    const nouvelles = notesCode.splice(0);
    const refus = nouvelles.filter((n) => n.startsWith("B07 refusé"));
    const formes = nouvelles.filter((n) => !n.startsWith("B07 refusé"));
    for (const r of refus) diagnostic += `\n${r}`;
    if (formes.length > 0) {
      diagnostic += `\nforme corrigée par le code (aucun abandon) : ${formes.join(" | ")}`;
    }
  };
  noterCode();
  // Brief incomplet ou refusé par le schéma : UNE seule redemande au stratège, avec la liste des
  // problèmes, sous les plafonds de coût (un plafond atteint ou une erreur d'appel garde le refus).
  // La réparation JSON de la 1re lecture (appel de plus) compte : pas de redemande de brief ensuite.
  const reparationJsonFaite = nbAppels > appelsAvantLecture;
  if (
    !relanceFaite &&
    !reparationJsonFaite &&
    premier.verdict === "brief_invalide" &&
    premier.problemes.some(
      (p) => p === "champs_manquants" || p === "brief_schema" || p === "h2_nombre",
    )
  ) {
    const relu = await redemanderBrief(
      e,
      systemComplet,
      sansNotePlan,
      schemaLecture,
      premier.problemes,
      reponse.texte,
      appel,
      compteur,
    );
    if (relu !== null && relu.ok && relu.valeur.verdict === "brief") {
      const intentionRelue = relu.valeur.intention ?? intention;
      if (intentionRelue === "informational" || intentionRelue === "commercial_investigation") {
        diagnostic += `\nbrief redemandé une fois (problèmes : ${premier.problemes.join(", ")})`;
        const reponseRelue = valider(
          e,
          relu.valeur,
          intentionRelue,
          reponse.sources ?? [],
          notesCode,
        );
        noterCode();
        return avec(reponseRelue);
      }
    }
    diagnostic += `\nbrief redemandé une fois sans résultat utilisable (problèmes : ${premier.problemes.join(", ")})`;
  }
  return avec(premier);
}

export const CONSIGNE_REDEMANDE_BRIEF =
  "REDEMANDE : ton brief précédent a été refusé par le code pour une raison de FORME (liste dans le bloc problemes-du-code). Rends le brief COMPLET et conforme au schéma, en gardant le même fond. Tu n'as plus d'outil web.";

/** UNE redemande bornée : mêmes plafonds de coût que tout rôle, jamais d'outil web. */
async function redemanderBrief(
  e: EntreeStrateg,
  system: string,
  sansNote: boolean,
  schema: ReturnType<typeof creerSortieSchema>,
  problemes: ReadonlyArray<string>,
  texteAvant: string,
  appel: AppelModele,
  compteur: CompteurCout,
): Promise<LectureJson<Sortie> | null> {
  try {
    const reponse = await appelerRole(appel, compteur, "strateg", {
      system: `${system}\n\n${CONSIGNE_REDEMANDE_BRIEF}`,
      user: [
        construireUser(e, sansNote),
        encadrerDonnees(
          "problemes-du-code",
          problemes
            .map((p) =>
              p === "h2_nombre"
                ? `h2_nombre (le plan doit avoir entre ${H2_MIN} et ${H2_MAX} H2)`
                : p,
            )
            .join(", "),
        ),
        encadrerDonnees("reponse-precedente", texteAvant.slice(0, PAGE_RELANCE_MAX_CARACTERES)),
      ].join("\n\n"),
      maxTokens: MAX_TOKENS_STRATEG,
      schemaJson: schemaJsonDe(schema),
    });
    return lireJson(reponse.texte, schema, { preparer: normaliserFormeSortie });
  } catch (err) {
    if (estAnnulationJob(err)) throw err;
    return null;
  }
}

/** Bilan séparé des lectures de pages d'une réponse : jamais une seule raison fourre-tout. */
interface BilanLectures {
  readonly avecTexte: number;
  readonly sansTexte: number;
  readonly nonLues: number;
  readonly codesErreur: ReadonlyArray<string>;
}

function bilanLectures(reponse: {
  readonly sources?: ReadonlyArray<{ url: string; texte?: string }>;
  readonly erreursLecture?: ReadonlyArray<string>;
}): BilanLectures {
  const sources = reponse.sources ?? [];
  const lue = (p: { texte?: string }) => p.texte !== undefined;
  return {
    avecTexte: sources.filter((p) => lue(p) && (p.texte ?? "").trim().length > 0).length,
    sansTexte: sources.filter((p) => lue(p) && (p.texte ?? "").trim().length === 0).length,
    nonLues: sources.filter((p) => !lue(p)).length,
    codesErreur: reponse.erreursLecture ?? [],
  };
}

function libelleBilan(b: BilanLectures, faits?: number): string {
  const codes = [...new Set(b.codesErreur)];
  return [
    `pages lues avec texte : ${b.avecTexte}`,
    `pages lues sans texte : ${b.sansTexte}`,
    `résultats de recherche non lus : ${b.nonLues}`,
    `erreurs web_fetch : ${b.codesErreur.length}${codes.length > 0 ? ` (${codes.join(", ")})` : ""}`,
    ...(faits === undefined ? [] : [`faits à collecter : ${faits}`]),
  ].join(" ; ");
}

/**
 * UNE relance ciblée du stratège après un `pas_d_angle` non justifié sur un titre du plan. Sans outil
 * web : elle reçoit les pages DÉJÀ lues (tronquées) et l'extrait de sa réponse. Passe par `appelerRole` :
 * coût compté, plafond du rôle et du contenu respectés ; un plafond atteint ou une erreur d'appel rend
 * `null` (l'abandon d'origine reste, jamais un second paiement hors plafond). Seule l'annulation du job
 * traverse. Ce que la relance rend repasse par `valider`, comme tout brief.
 */
const PAGE_RELANCE_MAX_CARACTERES = 4000;
async function relancerAngle(
  e: EntreeStrateg,
  system: string,
  sansNote: boolean,
  precedente: Sortie,
  pages: ReadonlyArray<{ url: string; texte?: string }>,
  appel: AppelModele,
  compteur: CompteurCout,
): Promise<LectureJson<Sortie> | null> {
  let reponse;
  try {
    reponse = await appelerRole(appel, compteur, "strateg", {
      system: `${system}\n\n${pages.length > 0 ? CONSIGNE_RELANCE_ANGLE : CONSIGNE_RELANCE_SANS_SOURCE}`,
      user: [
        construireUser(e, sansNote),
        encadrerDonnees(
          "reponse-precedente",
          `verdict ${precedente.verdict} ; raison : ${precedente.raison ?? "(absente)"}`,
        ),
        ...pages
          .slice(0, 5)
          .map((p) =>
            encadrerDonnees(
              `page-lue ${p.url}`,
              (p.texte ?? "").slice(0, PAGE_RELANCE_MAX_CARACTERES),
            ),
          ),
      ].join("\n\n"),
      maxTokens: MAX_TOKENS_STRATEG,
      schemaJson: schemaJsonDe(sortieSchema),
    });
  } catch (err) {
    if (estAnnulationJob(err)) throw err;
    // Plafond atteint (avant ou après l'appel) ou erreur d'appel : l'abandon d'origine reste.
    if (err instanceof PlafondAtteintError) return null;
    return null;
  }
  return lireJson(reponse.texte, sortieSchema, { preparer: normaliserFormeSortie });
}

/** Clé d'une URL distincte : sans ancre ni barre oblique finale. */
function cleUrl(url: string): string {
  return url.replace(/#.*$/, "").replace(/\/+$/, "");
}

/** URL distinctes de pages concurrentes : ni .gouv.fr, ni texte de référence, ni notre site. */
function compterConcurrents(urls: ReadonlyArray<string>, e: EntreeStrateg): number {
  const notreSite = new Set([
    ...HOTES_DEFAUT,
    ...hotesDepuisUrl(e.urlSite),
    ...(e.hotesSite ?? []),
  ]);
  const exclus = ["gouv.fr", ...DOMAINES_TEXTE_REFERENCE];
  const gardees = urls.filter((url) => {
    let hote: string;
    try {
      hote = new URL(url).hostname.toLowerCase();
    } catch {
      return false;
    }
    return !notreSite.has(hote) && !exclus.some((d) => hote === d || hote.endsWith(`.${d}`));
  });
  return new Set(gardees.map(cleUrl)).size;
}

function valider(
  e: EntreeStrateg,
  sortieBrute: Sortie,
  intention: "informational" | "commercial_investigation",
  sourcesLues: ReadonlyArray<{ url: string; texte?: string }>,
  /** Corrections de forme faites par le code et raisons détaillées d'un refus : versées au diagnostic. */
  notes: string[] = [],
): ResultatStrateg {
  const problemes: string[] = [];
  const invalide = (raison: string): ResultatStrateg => ({
    verdict: "brief_invalide",
    raison,
    problemes: [...new Set(problemes)],
  });
  // Lot 6 : avec des pages réelles, tout lien interne hors liste est RETIRÉ (jamais d'abandon).
  let s: Sortie = sortieBrute;
  if (avecPagesReelles(e)) {
    const avant = sortieBrute.liensInternes ?? [];
    const gardes = retirerLiensHorsListe(
      avant,
      [...e.pagesReelles!, ...(e.contextePlan?.liensInternes ?? [])],
      e.hotesSite,
    );
    if (gardes.length < avant.length) {
      console.warn(
        JSON.stringify({
          evt: "chaine.liens_internes_retires",
          retires: avant.length - gardes.length,
          gardes: gardes.length,
        }),
      );
    }
    // B13 en exige 3 : le plan en donne parfois moins (dont la page d'offre, qui est un appel à
    // l'action). On complète depuis les pages réelles autorisées, jamais depuis un lien interdit.
    const complets = completerLiensInternes(
      gardes,
      [...(e.contextePlan?.liensInternes ?? []), ...e.pagesReelles!],
      e.hotesSite,
    );
    s = { ...sortieBrute, liensInternes: complets };
  } else if (sortieBrute.liensInternes !== undefined) {
    // Sans liste : un lien absolu du MÊME site est ramené à « /fr/… » au lieu de rendre le brief
    // invalide ; tout autre lien est laissé tel quel (refusé plus bas, comme avant).
    s = {
      ...sortieBrute,
      liensInternes: [
        ...new Set(
          sortieBrute.liensInternes.map((l) => normaliserLienInterne(l, e.hotesSite) ?? l),
        ),
      ],
    };
  }

  // Forme : le H1 est IMPOSÉ par le plan (la question du besoin) ; un H1 oublié par le modèle n'abandonne
  // pas un titre du plan déjà validé.
  if (s.h1 === undefined && estBesoinPlan365(e.besoin)) s = { ...s, h1: e.besoin.question };

  const requis = [
    s.gabaritCible,
    e.contextePlan?.motCle?.trim() ? "impose" : s.motCle,
    s.h1,
    s.lecteur,
    s.angleUnique,
    s.planHn,
    s.questions,
  ];
  if (requis.some((v) => v === undefined)) {
    problemes.push("champs_manquants");
    return invalide("Brief incomplet : champs obligatoires absents.");
  }
  const gabaritImpose = e.contextePlan?.gabaritImpose;
  let gabarit: Gabarit = gabaritImpose ?? (s.gabaritCible as Gabarit);
  // Mot-clé du plan : imposé par le code. Les règles SEO qui en découlent sont des AVERTISSEMENTS :
  // un brief refusé = un contenu payé abandonné.
  const motCleImpose = e.contextePlan?.motCle?.trim() || null;
  const motCle = motCleImpose ?? (s.motCle as string);
  const avertissements: string[] = [];
  const h1 = s.h1 as string;
  const plan = s.planHn!;

  // FORME : un lien interne fautif (hors /fr/…, ou vers /appel ou une réservation) est RETIRÉ avec un
  // avertissement ; un lien vers /appel ou une réservation n'est jamais gardé.
  if (s.liensInternes !== undefined) {
    const gardesLiens = s.liensInternes.filter((l) => /^\/fr(\/|$)/.test(l) && !hrefInterdit(l));
    if (gardesLiens.length < s.liensInternes.length) {
      avertissements.push("lien_interne_invalide");
      if (gardesLiens.length < LIENS_INTERNES_ATTENDUS)
        avertissements.push(
          `liens_internes_sous_le_minimum (${gardesLiens.length} gardé(s) sur ${LIENS_INTERNES_ATTENDUS} attendus)`,
        );
      s = { ...s, liensInternes: gardesLiens };
    }
  }
  // FOND : règles de marque, par le code.
  const marque = verifierReglesMarque(texteCompletDe(s));
  if (marque.length > 0) {
    problemes.push(...marque.map((m) => `marque_${m}`));
    return invalide(`Règle de marque violée : ${marque.join(", ")}.`);
  }

  // Pages lues : URL réellement lues, mots comptés par le code.
  const lues = new Map(sourcesLues.map((p) => [p.url, p.texte ?? ""]));
  // Toutes les pages réellement lues (sans doublon) : le modèle ne fournit que le format par URL.
  const formats = new Map((s.pagesLues ?? []).map((p) => [p.url, p.format]));
  const pagesLues: PageLue[] = [];
  for (const [url, contenu] of lues) {
    const brut = formats.get(url) ?? "autre";
    const format = (FORMATS_OBSERVES as ReadonlyArray<string>).includes(brut) ? brut : "autre";
    pagesLues.push({ url, format, mots: compterMotsContenu(contenu) });
  }
  pagesLues.sort((a, b) => Number(b.mots > 0) - Number(a.mots > 0));
  if (pagesLues.length > 5) pagesLues.length = 5;
  const dominant = formatDominant(pagesLues);

  // Pages concurrentes : moins de 5 lues = AVERTISSEMENT seulement, jamais un refus.
  const concurrentsLus = compterConcurrents(
    sourcesLues.filter((p) => (p.texte ?? "").trim().length > 0).map((p) => p.url),
    e,
  );
  if (concurrentsLus < PAGES_CONCURRENTES_ATTENDUES) {
    const vues = compterConcurrents(
      sourcesLues.map((p) => p.url),
      e,
    );
    avertissements.push(
      `concurrents_insuffisants (lues : ${concurrentsLus} ; vues : ${vues} ; attendu : ${PAGES_CONCURRENTES_ATTENDUES})`,
    );
  }

  // Questions : jamais sans origine réelle.
  const questionsEcartees: Array<{ question: string; motif: string }> = [];
  const gardees: Question[] = [];
  const ancienVersNouveau = new Map<number, number>();
  let principale = -1;
  const connues = new Set(
    [e.besoin, ...e.questionsConnues].map((q) => `${q.origine}|${norme(q.question)}`),
  );
  /** Questions de page déjà reprises : deux reformulations de la même n'en font qu'une. */
  const dejaReprises = new Map<string, number>();
  /** Index du modèle : ceux qu'il désigne principales, et les rangs où deux questions ont fusionné. */
  const designees = new Set<number>();
  const fusionnes = new Set<number>();
  (s.questions ?? []).forEach((q, i) => {
    let question = q.question;
    let clePage: string | null = null;
    let reelle: boolean;
    let rapprochee = false;
    if (q.origine === "autre-source") {
      const page = lues.get(q.reference) ?? "";
      const longue = normaliserTitre(q.question).length >= 15;
      reelle = longue && normaliserTitre(page).includes(normaliserTitre(q.question));
      // Page en anglais : comparer les mots n'a pas de sens, la question en est la traduction.
      const etrangere = longue && !reelle && estPageEnAnglais(page);
      if (etrangere && traductionFidele(q.question, page)) {
        reelle = true;
        rapprochee = true;
        avertissements.push(`question traduite d'une page en langue étrangère : « ${q.question} »`);
      }
      // Reformulée : la vraie question de la MÊME page, si elle est assez proche.
      const proche = longue && !reelle && !etrangere ? questionDeLaPage(q.question, page) : null;
      if (proche !== null) {
        reelle = true;
        rapprochee = true;
        question = proche.retenue;
        clePage = normaliserTitre(proche.page);
        avertissements.push(`question reformulée, reconnue d'après la page : « ${proche.page} »`);
      }
    } else reelle = connues.has(`${q.origine}|${norme(q.question)}`);
    if (!reelle) {
      questionsEcartees.push({ question: q.question, motif: "sans_origine_reelle" });
      return;
    }
    const cle = normaliserTitre(question);
    const deja =
      (clePage !== null ? dejaReprises.get(clePage) : undefined) ??
      (q.origine === "autre-source"
        ? gardees.findIndex((g) => normaliserTitre(g.question) === cle)
        : -1);
    const rang = deja >= 0 ? deja : gardees.length;
    ancienVersNouveau.set(i, rang);
    if (deja >= 0) fusionnes.add(rang);
    // Reconnue par rapprochement : jamais à la place de la question du besoin.
    if (q.principale && !rapprochee) {
      principale = rang;
      designees.add(i);
    }
    if (clePage !== null) dejaReprises.set(clePage, rang);
    if (deja < 0) gardees.push({ question, origine: q.origine, reference: q.reference });
  });
  // Forme : la question principale est celle du H1, donc celle du besoin. Le modèle a oublié
  // `principale: true`, ou l'a écrite avec une autre origine : on la rattache (ou on l'ajoute en fin de
  // liste, sans décaler les index du plan) au lieu d'abandonner.
  if (principale < 0) {
    const cible = norme(e.besoin.question);
    const i = gardees.findIndex((g) => norme(g.question) === cible);
    if (i >= 0) principale = i;
    else {
      gardees.push({
        question: e.besoin.question,
        origine: e.besoin.origine,
        reference: e.besoin.reference,
      });
      principale = gardees.length - 1;
    }
  }
  // Inatteignable (la question du besoin est rattachée plus haut) ; gardé comme garde-fou de FOND.
  if (gardees.length === 0 || principale < 0) problemes.push("question_principale_absente");

  // Plan : réindexation, titres, couverture (L-4).
  // FORME : une référence de H2 inconnue passe à null (avertissement).
  // FOND de la porte de publication : un nombre de H2 hors de ses bornes ferait retenir l'article payé.
  // Refus (ou redemande unique) ; jamais de coupe automatique du plan.
  const nbH2HorsBornes = plan.length < H2_MIN || plan.length > H2_MAX;
  if (nbH2HorsBornes) problemes.push("h2_nombre");
  // Titre au mot-clé recopié brut (H2 hors étape, mot-clé remplaçable) : le code prend la question réelle
  // à laquelle le H2 répond, sinon le mot-clé en étiquette (un seul titre de ce type), sans appel de plus.
  // Aucune forme ne convient : le titre reste, signalé par `verifierTitres`.
  const titresPris = new Set([h1, ...plan.map((p) => p.intitule)].map(normaliserTitre));
  const etiquette = `${motCle.charAt(0).toUpperCase()}${motCle.slice(1)} : ce que cela change pour votre entreprise`;
  const titreAdmis = (p: (typeof plan)[number], titre: string) =>
    !titresPris.has(normaliserTitre(titre)) &&
    verifierTitres({ h1, motCle, plan: [{ ...p, intitule: titre }], gabarit }).every(
      (t) => !["h2_longueur", "h2_generique", "motcle_brut"].includes(t),
    );
  const remplacables = plan.map(
    (p) =>
      p.type !== "etape" &&
      gabarit !== "selection" &&
      motCleRemplacable(motCle) &&
      motCleBrut(p.intitule, motCle),
  );
  const planRemappe = plan.map((p) => ({
    ...p,
    question: p.question === null ? null : (ancienVersNouveau.get(p.question) ?? null),
  }));
  /** Rangs des H2 qui ont pris leur question. */
  let parQuestion: number[] = [];
  const poserTitre = (rang: number, titre: string) => {
    titresPris.add(normaliserTitre(titre));
    planRemappe[rang] = { ...planRemappe[rang]!, intitule: titre };
    notes.push(`H2 au mot-clé recopié brut remplacé : « ${plan[rang]!.intitule} » → « ${titre} »`);
  };
  /** Étiquette, ou retour au titre d'origine (signalé) si elle est déjà prise ou ne convient pas. */
  const poserEtiquette = (rang: number) => {
    parQuestion = parQuestion.filter((r) => r !== rang);
    if (titreAdmis(plan[rang]!, etiquette)) poserTitre(rang, etiquette);
    else planRemappe[rang] = { ...planRemappe[rang]!, intitule: plan[rang]!.intitule };
  };
  planRemappe.forEach((p, rang) => {
    if (!remplacables[rang]) return;
    const question = p.question === null ? undefined : gardees[p.question]?.question;
    if (
      question !== undefined &&
      question.endsWith("?") &&
      estAutonome(question) &&
      !questionRefusee(question) &&
      titreAdmis(plan[rang]!, question)
    ) {
      parQuestion.push(rang);
      poserTitre(rang, question);
    } else poserEtiquette(rang);
  });
  // Le remplacement ne fait jamais perdre au plan son dernier H2 portant le mot-clé.
  const [premier] = parQuestion;
  if (premier !== undefined && !planRemappe.some((p) => presenceMotCle(p.intitule, motCle)))
    poserEtiquette(premier);
  for (const p of plan) {
    if (
      p.question !== null &&
      !ancienVersNouveau.has(p.question) &&
      p.question >= (s.questions ?? []).length
    ) {
      avertissements.push("question_inconnue");
    }
  }
  const faqDuModele = [
    ...new Set(
      (s.faqPrevue ?? [])
        // Une fusion ne fait pas entrer la question principale dans la FAQ.
        .filter((i) => {
          const rang = ancienVersNouveau.get(i);
          return rang !== principale || !fusionnes.has(principale) || designees.has(i);
        })
        .map((i) => ancienVersNouveau.get(i))
        .filter((i): i is number => i !== undefined),
    ),
  ];
  const traitees = new Set<number>(
    planRemappe.map((p) => p.question).filter((q): q is number => q !== null),
  );
  const termes = [
    h1,
    motCle,
    ...(s.requetesSecondaires ?? []),
    ...(s.champSemantique ?? []),
    ...(s.entites ?? []),
  ];
  const autres = (test: (question: string) => boolean) =>
    new Set<number>(
      gardees.flatMap((q, i) =>
        i !== principale && q.origine === "autre-source" && test(q.question) ? [i] : [],
      ),
    );
  // Jamais en FAQ, même par un repli : ce que la porte refuserait, et un chiffre que rien ne prouve.
  const interdites = new Set<number>(
    gardees.flatMap((q, i) => (questionRefusee(q.question) ? [i] : [])),
  );
  const horsDuSujet = autres((q) => horsSujet(q, termes));
  const incomprises = autres((q) => !estAutonome(q));
  // Une quasi-répétition d'un intertitre, ou d'une question qu'un H2 traite, est traitée elle aussi.
  const desH2 = new Set([
    ...planRemappe.map((p) => cleQuestion(p.intitule)),
    ...[...traitees].map((i) => cleQuestion(gardees[i]?.question ?? "")),
  ]);
  gardees.forEach((q, i) => {
    if (i !== principale && desH2.has(cleQuestion(q.question))) traitees.add(i);
  });
  // Avant de reprendre un H2 : une question écartée au seul motif « sans origine », dans le sujet et
  // compréhensible seule. Elle ne prétend à aucune origine et ne sert qu'en FAQ.
  const distinctesHorsH2 = () =>
    new Set(
      gardees.flatMap((q, i) =>
        i !== principale &&
        !traitees.has(i) &&
        !interdites.has(i) &&
        !horsDuSujet.has(i) &&
        !incomprises.has(i)
          ? [cleQuestion(q.question)]
          : [],
      ),
    ).size;
  const vuesBrief = new Set([...gardees.map((q) => cleQuestion(q.question)), ...desH2]);
  for (const q of questionsEcartees) {
    if (distinctesHorsH2() >= FAQ_PREVUE_VISEE || gardees.length >= QUESTIONS_BRIEF_MAX) break;
    const cle = cleQuestion(q.question);
    if (q.motif !== "sans_origine_reelle" || vuesBrief.has(cle)) continue;
    if (horsSujet(q.question, termes) || !estAutonome(q.question)) continue;
    if (questionRefusee(q.question)) continue;
    vuesBrief.add(cle);
    gardees.push({
      question: q.question,
      origine: "autre-source",
      reference: REFERENCE_FAQ_SEULE,
    });
    avertissements.push(`faq : question sans origine reprise en FAQ seulement : « ${q.question} »`);
  }
  const prevoirFaq = (ecartees: ReadonlySet<number>) => {
    const faq = faqDuModele.filter((i) => !ecartees.has(i));
    const couvertes = new Set<number>([...traitees, ...faq]);
    const nonCouvertes = gardees
      .map((_, i) => i)
      .filter(
        (i) =>
          i !== principale &&
          !couvertes.has(i) &&
          !ecartees.has(i) &&
          gardees[i]!.reference !== REFERENCE_FAQ_SEULE,
      );
    faq.push(...nonCouvertes);
    completerFaqPrevue(faq, gardees, principale, traitees, ecartees);
    return { faq, nonCouvertes: nonCouvertes.length };
  };
  // Sous le minimum : les hors sujet reviennent d'abord, les incompréhensibles en dernier recours.
  const sousLeMinimum = (faq: ReadonlyArray<number>) =>
    new Set(faq.filter((i) => i !== principale).map((i) => cleQuestion(gardees[i]?.question ?? "")))
      .size < FAQ_PREVUE_MIN;
  let ecartees = new Set<number>([...interdites, ...horsDuSujet, ...incomprises]);
  let prevue = prevoirFaq(ecartees);
  for (const repli of [incomprises, new Set<number>()]) {
    const suivant = new Set<number>([...interdites, ...repli]);
    if (ecartees.size === suivant.size || !sousLeMinimum(prevue.faq)) break;
    ecartees = suivant;
    prevue = prevoirFaq(ecartees);
  }
  for (const [motif, visees] of [
    ["interdites ou chiffrées", [...interdites]],
    ["hors sujet", [...horsDuSujet].filter((i) => !incomprises.has(i) && !interdites.has(i))],
    ["incompréhensibles seules", [...incomprises].filter((i) => !interdites.has(i))],
  ] as const) {
    const sorties = visees.filter((i) => ecartees.has(i));
    if (sorties.length > 0) {
      avertissements.push(
        `faq : questions ${motif} écartées (${sorties.map((i) => `« ${gardees[i]!.question} »`).join(" ; ")})`,
      );
    }
  }
  const faqPrevue = prevue.faq;
  // Un titre de remplacement ne se redit pas en FAQ : retiré s'il en reste assez, sinon étiquette.
  for (const rang of [...parQuestion]) {
    const cle = cleQuestion(planRemappe[rang]!.intitule);
    const autresEnFaq = faqPrevue.filter((i) => cleQuestion(gardees[i]!.question) !== cle);
    if (autresEnFaq.length === faqPrevue.length) continue;
    if (sousLeMinimum(autresEnFaq)) poserEtiquette(rang);
    else faqPrevue.splice(0, faqPrevue.length, ...autresEnFaq);
  }
  // FORME : une question non couverte est ajoutée à la FAQ prévue (avertissement).
  if (prevue.nonCouvertes > 0) avertissements.push("question_non_couverte");
  // FORME : FAQ trop courte. Gabarit libre : bascule sur « guide » ; gabarit imposé : avertissement.
  if (gabarit === "faq" && gardees.length - 1 < QUESTIONS_FAQ_MIN) {
    // Bascule permise seulement si le plan a déjà le minimum de H2 de la porte (sinon h2_nombre).
    if (gabaritImpose === undefined && plan.length >= H2_MIN) gabarit = "guide";
    avertissements.push("faq_questions_insuffisantes");
  }

  // FORME : format des pages lues différent de celui du gabarit. Avertissement ; la justification du
  // modèle est gardée, sinon le code en écrit une.
  const regles = GABARITS_REGLES[gabarit];
  const compatible =
    dominant === "mixte" || (regles.formatsCompatibles as ReadonlyArray<string>).includes(dominant);
  let ecartFormat: string | null = s.ecartFormat ?? null;
  if (!compatible && !ecartFormat) {
    avertissements.push("ecart_format_non_justifie");
    ecartFormat =
      gabaritImpose !== undefined
        ? `Format du gabarit imposé par le plan ; pages lues au format ${dominant}`
        : `Gabarit « ${gabarit} » retenu ; pages lues au format ${dominant}`;
  }

  // Titres : « Axion-IA » seul ou « | » dans le H1 est une règle de MARQUE (bloquante). Les autres
  // problèmes avertissent ; h2_nombre n'avertit ici que dans les bornes de la porte (préférence du gabarit).
  const titres: ProblemeTitre[] = verifierTitres({ h1, motCle, plan: planRemappe, gabarit });
  for (const t of titres) {
    if (t === "h1_marque_ou_separateur") problemes.push(t);
    else if (t !== "h2_nombre" || (plan.length >= H2_MIN && plan.length <= H2_MAX))
      avertissements.push(t);
  }
  const motsCle = new Set(motsSignificatifs(motCle));
  if (
    motsCle.size > 0 &&
    !planRemappe.some((p) => motsSignificatifs(p.intitule).some((m) => motsCle.has(m)))
  ) {
    avertissements.push("mot_cle_absent_h2");
  }
  // Secondaires : 7 au plus gardés (le schéma en admet 20), moins de 3 = avertissement.
  const vusSecondaires = new Set<string>([normaliserTitre(motCle)]);
  const secondaires = (s.requetesSecondaires ?? [])
    .map((q) => q.trim())
    .filter((q) => {
      if (q === "") return false;
      const n = normaliserTitre(q);
      if (n === "" || vusSecondaires.has(n)) return false;
      vusSecondaires.add(n);
      return true;
    })
    .slice(0, 7);
  if (secondaires.length < 3) avertissements.push("secondaires_insuffisants");

  // Apports originaux (B07), réservés dès le brief.
  const apports: Array<{ type: (typeof TYPES_APPORT)[number]; description: string }> = (
    s.apportsReserves ?? []
  ).filter((a) => a.type !== "D" || e.donneePropreDisponible);
  // Plan 365 avec situations du catalogue : elles comptent comme un apport original de type C (angle PME
  // française, exemple type étiqueté, jamais un client réel). Le modèle n'en a pas réservé : le code l'ajoute.
  const situations = avecSituationsCatalogue(e);
  if (situations && !apports.some((a) => a.type === "C")) {
    const ids = e.contextePlan?.situationsIds ?? [];
    apports.push({
      type: "C",
      description: tronquerProprement(
        `Situations types du catalogue Axion-IA.com : ${ids.length > 0 ? ids.join(", ") : "catalogue"}`,
        300,
      ),
    });
    notes.push("apport C ajouté (situations types du catalogue)");
    avertissements.push("apport_c_situations_catalogue_ajoute");
  }
  const types = new Set(apports.map((a) => a.type));
  if (types.size < 2 || (!types.has("B") && !types.has("C"))) {
    const avecTexte = sourcesLues.filter((p) => (p.texte ?? "").trim().length > 0).length;
    notes.push(
      `B07 refusé : apports reçus ${apports.length > 0 ? apports.map((a) => a.type).join(", ") : "aucun"} (${types.size} type(s) distinct(s)) ; pages lues avec texte : ${avecTexte} ; faits à collecter : ${(s.faitsACollecter ?? []).length} ; situations du catalogue : ${situations ? "oui" : "non"}`,
    );
    return {
      verdict: "pas_de_matiere",
      raison:
        "Moins de 2 apports originaux distincts, ou aucun chiffre sourcé ni angle PME française disponible.",
      codeRefus: "pas_de_matiere",
    };
  }

  const collecte = ajouterFaitsDesApports(s.faitsACollecter ?? [], apports);
  for (const a of collecte.nonAjoutes)
    avertissements.push(`faitsACollecter plein : sujet d'un apport B non ajouté (${a})`);

  // Appel à l'action et liens : jamais /appel, jamais de réservation.
  const appelAction = s.appelAction ?? "diagnostic";

  // Longueur.
  const calculee = calculerFourchetteMots({
    gabarit,
    pagesLues,
    nbH2: planRemappe.length,
    nbQuestions: gardees.length - 1,
  });
  // Fourchette impossible (plan trop long pour le gabarit) : jamais de repli, dont le maximum pourrait
  // passer sous le plancher du plan. Trop de H2 = h2_nombre (déjà levé) ; sinon refus.
  if (!calculee.ok) {
    problemes.push(nbH2HorsBornes ? "h2_nombre" : "fourchette_impossible");
    return invalide(
      nbH2HorsBornes
        ? `Brief refusé par le code : le plan doit avoir entre ${H2_MIN} et ${H2_MAX} H2 (${plan.length} reçus).`
        : `Brief refusé par le code : ${calculee.raison}.`,
    );
  }
  const fourchette = calculee;

  if (problemes.length > 0) {
    const h2 = problemes.includes("h2_nombre")
      ? ` Le plan doit avoir entre ${H2_MIN} et ${H2_MAX} H2 (${plan.length} reçus).`
      : "";
    return invalide(`Brief refusé par le code : ${[...new Set(problemes)].join(", ")}.${h2}`);
  }

  const intentionBrief: Brief["intention"] =
    intention === "informational" ? "information" : (s.sousIntention ?? "comparaison");
  const brief = briefSchema.safeParse({
    motCle,
    intention: intentionBrief,
    requetesSecondaires: secondaires,
    champSemantique: s.champSemantique ?? [],
    entites: s.entites ?? [],
    questions: gardees,
    urlCible: `${e.urlSite.replace(/\/+$/, "")}/fr/blog/${slugify(motCle)}`,
    cluster: s.cluster ?? "sans-rattachement",
    type: "neuf",
    planTitres: [
      { niveau: 1, titre: h1 },
      ...planRemappe.map((p) => ({ niveau: 2 as const, titre: p.intitule })),
    ],
    longueurMinMots: fourchette.min,
    longueurMaxMots: fourchette.max,
  });
  if (!brief.success) {
    problemes.push("brief_schema");
    return invalide("Le brief ne passe pas le schéma de brief existant.");
  }

  // metaTitre du CSV : repris tel quel (jamais coupé, contrôlé en aval par titre-unique).
  const metaTitreRetenu = e.contextePlan?.metaTitreImpose?.trim() || s.metaTitre?.trim() || null;

  const structure: StructureBrief = {
    versionStructure: 1,
    intention,
    gabaritCible: gabarit,
    h1,
    ...(metaTitreRetenu ? { metaTitre: metaTitreRetenu } : {}),
    lecteur: s.lecteur!,
    angleUnique: s.angleUnique!,
    lacunesConcurrents: s.lacunesConcurrents ?? [],
    pagesLues,
    formatDominant: dominant,
    ecartFormat,
    questionPrincipale: principale,
    questionsEcartees,
    faitsACollecter: faitsPermis(
      collecte.faits,
      [...interdites].map((i) => gardees[i]!.question),
    ),
    planHn: planRemappe,
    faqPrevue,
    apportsReserves: apports,
    appelAction,
    liensInternes: s.liensInternes ?? [],
    fourchetteMots: {
      min: fourchette.min,
      max: fourchette.max,
      methode: fourchette.methode,
      mediane: fourchette.mediane,
      pagesRetenues: fourchette.pagesRetenues,
    },
  };
  return {
    verdict: "brief_pret",
    brief: brief.data,
    structure,
    relectureHumaineObligatoire: appelAction === "journee-ia",
    ...(avertissements.length > 0 ? { avertissements: [...new Set(avertissements)] } : {}),
  };
}

/** Schéma de lecture de la sortie du rôle (exporté pour les tests de valeurs admises). */
export { sortieSchema as schemaSortieStrateg };
