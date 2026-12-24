/**
 * Plan 365 — décision pure (docs/contenu/PROD-365-BRANCHEMENT.md § 4.2).
 *
 * PUR : aucun import Prisma, BullMQ, Next. Les entrées-sorties passent par `PortsPlan365`.
 * Éteint par défaut (`CONTENT_PLAN_365` valant exactement « true »), au plus CINQ sujets par
 * jour de Paris, jamais le même sujet deux fois, une place du plafond global du jour.
 */

import { detecterInterditsSurface } from "@/lib/contenu/interdits-publication";
import { FILE_RELECTURE_MAX } from "../chaine/journee";
import { slugSeo } from "../chaine/branchement/slug-seo";
import {
  detecterDoublonSujet,
  pageCiteeDe,
  type ContenuExistant,
  type PageCitee,
} from "../quality/garde-doublon-sujet";
import { evaluerSujetCible } from "../sujet-cible";
import { normaliserRequete } from "../strategie/carte-requetes";
import {
  budgetPermetUnArticle,
  jobsAReprendre,
  diagnostiquerJobPlan,
  resumeVide,
  signatureEtat,
  type BudgetCout,
  type JobPlanVue,
  type ResumeEtatPlan,
} from "./reprise";
import { TACHES_PAR_SECTEUR } from "../kb/taches-secteurs";
import {
  etatPlan2027,
  PLAN_PAR_JOUR,
  parJourEffectif,
  type ReglagesPlan2027,
} from "./reglages-console";
import { debutJourParis, jourParis, msDepuisDebutJourParis } from "./jour";
import { placesOuvertes } from "./etalement";
import { ErreurSujetIsole } from "./erreur-sujet";
import { appliquerJoursDeplaces } from "./jours-deplaces";
import type { SujetPlan365 } from "./types";

export { debutJourParis, jourParis, msDepuisDebutJourParis };

export const INTERRUPTEUR_PLAN_365 = "CONTENT_PLAN_365";
export const PREFIXE_CLE_PLAN_365 = "plan365:v1:";
export const CLE_VERROU_JOUR_PLAN_365 = "plan365_dernier_jour";
/** Cadence par défaut (sujets par jour de Paris). Réglable : `CONTENT_PLAN_365_PAR_JOUR`. */
export const SUJETS_PLAN_PAR_JOUR = 5;
/** Plafond de sujets par jour : UNE source, `PLAN_PAR_JOUR.max` (reglages-console), imposée par le code. */
export const SUJETS_PLAN_PAR_JOUR_BORNE = PLAN_PAR_JOUR.max;
export const ENV_PLAN_365_PAR_JOUR = "CONTENT_PLAN_365_PAR_JOUR";
/** Jours d'avance autorisés sur `jourCible` (0 par défaut : seuls les sujets échus sont dus). */
export const ENV_PLAN_365_AVANCE_JOURS = "CONTENT_PLAN_365_AVANCE_JOURS";
export const AVANCE_PLAN_365_BORNE_JOURS = 30;
/**
 * Fenêtre (jours) des contenus du plan en attente de relecture qui arrêtent la génération (L2) :
 * un refus plus ancien ne bloque plus le plan pour toujours, il reste en file pour un humain et
 * visible en console.
 */
export const FILE_RELECTURE_FENETRE_JOURS = 7;

function entierDans(v: string | undefined, min: number, max: number, defaut: number): number {
  if (v === undefined || !/^\d+$/.test(v.trim())) return defaut;
  const n = Number(v.trim());
  return n >= min && n <= max ? n : defaut;
}

/** Cadence réglable ; toute valeur absente ou hors bornes retombe sur le défaut (5 par jour, 0 d'avance). */
export function cadencePlan365(env: Readonly<Record<string, string | undefined>>): {
  readonly parJour: number;
  readonly avanceJours: number;
} {
  return {
    parJour: entierDans(
      env[ENV_PLAN_365_PAR_JOUR],
      1,
      SUJETS_PLAN_PAR_JOUR_BORNE,
      SUJETS_PLAN_PAR_JOUR,
    ),
    avanceJours: entierDans(env[ENV_PLAN_365_AVANCE_JOURS], 0, AVANCE_PLAN_365_BORNE_JOURS, 0),
  };
}

function plusJours(jour: string, n: number): string {
  return new Date(Date.parse(`${jour}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
}
export const FILE_RELECTURE_MAX_PLAN = FILE_RELECTURE_MAX;
export const PEREMPTION_TITRE_DATE_JOURS = 14;
export const ESSAIS_PAR_TICK_MAX = 3;

export function plan365Allume(env: Readonly<Record<string, string | undefined>>): boolean {
  return env[INTERRUPTEUR_PLAN_365] === "true";
}

export function cleIdempotencePlan365(id: string): string {
  return `${PREFIXE_CLE_PLAN_365}${id}`;
}

/**
 * Cadence effective par jour : la demande du plan, bornée par la capacité de la voie API de la
 * chaîne quand elle traite les jobs du plan (`null` = la chaîne ne les traite pas : pas de borne).
 * Sans cette borne, le plan enfile plus que la voie n'en accepte (2 par jour par défaut) et le
 * surplus part en « chaine_reportee », invisible.
 */
export function cadenceEffectivePlan365(
  parJour: number,
  capaciteVoieApi: number | null,
): { readonly parJour: number; readonly borneeParVoieApi: boolean } {
  if (capaciteVoieApi === null || !Number.isFinite(capaciteVoieApi)) {
    return { parJour, borneeParVoieApi: false };
  }
  const capacite = Math.max(0, Math.floor(capaciteVoieApi));
  return capacite < parJour
    ? { parJour: capacite, borneeParVoieApi: true }
    : { parJour, borneeParVoieApi: false };
}

/** Minuit (heure de Paris) du 1er du mois courant, en instant UTC. */
export function debutMoisParisPlan365(maintenant: Date): Date {
  return debutJourParis(new Date(`${jourParis(maintenant).slice(0, 7)}-01T12:00:00.000Z`));
}

function ecartEnJours(depuis: string, jusqua: string): number {
  return Math.round(
    (Date.parse(`${jusqua}T00:00:00Z`) - Date.parse(`${depuis}T00:00:00Z`)) / 86_400_000,
  );
}

/** Un titre daté périme depuis sa date d'ORIGINE : déplacer le sujet ne rafraîchit pas le titre. */
function estPerime(s: SujetPlan365, aujourdhui: string): boolean {
  return (
    s.titreDate &&
    ecartEnJours(s.jourOrigine ?? s.jourCible, aujourdhui) > PEREMPTION_TITRE_DATE_JOURS
  );
}

/**
 * Sujets dus : jour cible atteint, pas encore enfilés. Un titre daté périmé n'est PAS jeté : il
 * sort d'ici (jamais envoyé tel quel) mais `sujetsPerimes` le rend visible, et une remise en jeu
 * à la main (`remisEnJeu`) le rend de nouveau dû.
 */
export function sujetsDus(
  plan: ReadonlyArray<SujetPlan365>,
  aujourdhui: string,
  dejaEnfiles: ReadonlySet<string>,
  remisEnJeu: ReadonlySet<string> = new Set(),
  avanceJours = 0,
  volumes?: ReadonlyMap<string, number>,
): ReadonlyArray<SujetPlan365> {
  const horizon = avanceJours > 0 ? plusJours(aujourdhui, avanceJours) : aujourdhui;
  return plan
    .filter((s) => s.jourCible <= horizon && !dejaEnfiles.has(s.id))
    .filter((s) => remisEnJeu.has(s.id) || !estPerime(s, aujourdhui))
    .slice()
    .sort(comparerSujets(volumes));
}

/**
 * Liste prioritaire (titres 2027) AVANT le plan 365, dans l'ordre de la liste ; puis le plan par
 * jour cible. Aucune limite n'est relevée : les deux listes partagent les mêmes places du jour.
 */
function comparerSujets(
  volumes?: ReadonlyMap<string, number>,
): (a: SujetPlan365, b: SujetPlan365) => number {
  // F158 : à jour cible égal, le mot-clé le plus cherché d'abord (absent = -1), puis `n`.
  const vol = (s: SujetPlan365): number =>
    volumes && volumes.size > 0 ? (volumes.get(normaliserRequete(s.motCle)) ?? -1) : -1;
  return (a, b) => {
    const pa = a.prioritaire === true;
    const pb = b.prioritaire === true;
    if (pa !== pb) return pa ? -1 : 1;
    if (pa) return a.n - b.n;
    if (a.jourCible !== b.jourCible) return a.jourCible < b.jourCible ? -1 : 1;
    const d = vol(b) - vol(a);
    return d !== 0 ? d : a.n - b.n;
  };
}

/** Sujets au titre daté périmé, jamais enfilés, pas remis en jeu : à montrer en console. */
export function sujetsPerimes(
  plan: ReadonlyArray<SujetPlan365>,
  aujourdhui: string,
  dejaEnfiles: ReadonlySet<string>,
  remisEnJeu: ReadonlySet<string> = new Set(),
): ReadonlyArray<SujetPlan365> {
  return plan.filter(
    (s) =>
      s.jourCible <= aujourdhui &&
      !dejaEnfiles.has(s.id) &&
      !remisEnJeu.has(s.id) &&
      estPerime(s, aujourdhui),
  );
}

export type RefusPreControle =
  | { readonly code: "regle_de_marque"; readonly detail: string }
  | { readonly code: "interdit_publication"; readonly detail: string }
  | {
      readonly code: "doublon_publie" | "doublon_en_file";
      readonly detail: string;
      /** Article ou FAQ publiés cités par le doublon (repère relu à la reprise). */
      readonly page?: PageCitee;
    };

function normaliserTexte(t: string): string {
  return t
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/**
 * Tâche du secteur qui correspond au sujet (étiquette pure, jamais un refus) : le premier libellé
 * (texte avant « : » ou « → ») dont tous les mots de plus de 4 lettres figurent dans la question
 * et le mot-clé. `null` si aucun, ou si le sujet n'a pas de secteur.
 */
export function tacheDuSujet(s: SujetPlan365): string | null {
  if (!s.secteurSlug) return null;
  if (!Object.prototype.hasOwnProperty.call(TACHES_PAR_SECTEUR, s.secteurSlug)) return null;
  const taches = TACHES_PAR_SECTEUR[s.secteurSlug as keyof typeof TACHES_PAR_SECTEUR];
  const sujet = ` ${normaliserTexte(`${s.question} ${s.motCle}`)} `;
  for (const t of taches) {
    const libelle = t.split(/\s*(?::|→)\s*/)[0]!.trim();
    const mots = normaliserTexte(libelle)
      .split(" ")
      .filter((m) => m.length > 4);
    if (mots.length > 0 && mots.every((m) => sujet.includes(` ${m} `))) return libelle;
  }
  return null;
}

/** Page du site qui n'est pas un article du blog : FAQ, terme du glossaire, guide, cas concret. */
export interface AutrePagePubliee {
  readonly titre: string;
  /**
   * Toujours "" pour la détection (règles 2 et 3 de la garde) : le slug d'une FAQ automatique vaut
   * `article-slug(question)`, il contient les mots d'une question quelconque et écarterait des
   * sujets à vie. Même traitement que le glossaire et les guides.
   */
  readonly slug: string;
  /** Slug réel de la page, pour le détail seulement ; jamais lu par la détection. */
  readonly slugReel?: string;
  readonly genre: "faq" | "glossaire" | "guide" | "cas_concret";
}

export function preControleSujet(
  s: SujetPlan365,
  publies: ReadonlyArray<{ readonly titre: string; readonly slug: string }>,
  opts: {
    readonly financementPublicAutorise: boolean;
    /** Contenus déjà en file (jobs non publiés) : un sujet ne double pas ce qui va sortir. */
    readonly enFile?: ReadonlyArray<{ readonly titre: string; readonly slug: string }>;
    /**
     * Autres pages publiées du site (questions de la FAQ, termes du glossaire, guides) : un sujet
     * ne double pas une page qui répond déjà. Même code de refus que pour un article publié
     * (`doublon_publie`), contrôle gratuit, avant tout appel payant.
     */
    readonly autresPages?: ReadonlyArray<AutrePagePubliee>;
  },
): RefusPreControle | null {
  // 1. Règles de marque. `sans_lien_ia` est ignoré : filtre écrit pour le vivier automatique
  //    de mots-clés, pas pour un plan choisi (mesuré, plan § 7.2). Les autres raisons bloquent.
  for (const [champ, valeur] of [
    ["question", s.question],
    ["motCle", s.motCle],
  ] as const) {
    const v = evaluerSujetCible(valeur);
    if (!v.accepte && v.raison !== "sans_lien_ia") {
      return { code: "regle_de_marque", detail: `${champ}: ${v.raison}` };
    }
  }
  // 2. Motifs interdits de publication.
  const interdits = detecterInterditsSurface(
    { question: s.question, motCle: s.motCle },
    { actualite: false, financementPublicAutorise: opts.financementPublicAutorise },
  );
  if (interdits.length > 0) {
    const i = interdits[0]!;
    return { code: "interdit_publication", detail: `${i.champ}: ${i.code}` };
  }
  // 3. Doublon ou cannibalisation d'un contenu publié ou déjà en file (garde étendue, mêmes règles
  //    qu'avant l'écriture payante et avant la publication : `quality/garde-doublon-sujet`).
  const corpus: ContenuExistant[] = [
    ...publies.map((p) => ({ titre: p.titre, slug: p.slug, source: "publie" as const })),
    ...(opts.enFile ?? []).map((p) => ({
      titre: p.titre,
      slug: p.slug,
      source: "en_file" as const,
    })),
    ...(opts.autresPages ?? []).map((p) => ({
      titre: p.titre,
      slug: "", // jamais le slug d'une autre page (voir AutrePagePubliee.slug)
      ...(p.slugReel ? { slugReel: p.slugReel } : {}),
      source: "publie" as const,
      genre: p.genre,
    })),
  ];
  const doublon = detecterDoublonSujet({ titre: s.question, motCle: s.motCle }, corpus);
  if (doublon) {
    const page = pageCiteeDe(doublon);
    return { code: doublon.code, detail: doublon.detail, ...(page ? { page } : {}) };
  }
  // 4. Slug déjà pris : refus AVANT tout appel payant. La publication d'un nouvel article ne doit
  //    jamais produire un « -2 » ; le slug testé est celui que la chaîne donnera (`slugSeo`).
  const slug = slugSeo(s.motCle);
  const pris = corpus.find((c) => c.slug === slug);
  if (pris) {
    return {
      code: pris.source === "publie" ? "doublon_publie" : "doublon_en_file",
      detail: `slug « ${slug} » déjà pris par ${pris.source === "publie" ? "un article publié" : "un contenu déjà en file"}`,
    };
  }
  return null;
}

export function chargeUtilePlan365(s: SujetPlan365): {
  readonly contentType: "blog_from_title";
  readonly targetSearchIntent: "informational" | "commercial_investigation";
  readonly targetAudienceSize: "PME" | "TPE";
  readonly inputPayload: {
    readonly title: string;
    readonly primaryKeyword: string;
    readonly allowKeywordIntent: false;
    readonly plan365: {
      readonly id: string;
      readonly n: number;
      readonly jourCible: string;
      readonly motCle: string;
      readonly cta: string;
      readonly modele: string;
      /** F145 : repère lu par `modeleDuPayload` ; absent = job d'avant, forme inchangée. */
      readonly typeDuTitre: 1;
    };
  };
} {
  return {
    contentType: "blog_from_title",
    targetSearchIntent:
      s.intention === "information" ? "informational" : "commercial_investigation",
    targetAudienceSize: s.cible,
    inputPayload: {
      title: s.question,
      primaryKeyword: s.question, // contrat de blog_from_title : titre imposé
      allowKeywordIntent: false,
      plan365: {
        id: s.id,
        n: s.n,
        jourCible: s.jourCible,
        motCle: s.motCle,
        cta: s.cta,
        modele: s.modele,
        typeDuTitre: 1,
      },
    },
  };
}

export interface PortsPlan365 {
  readonly env: Readonly<Record<string, string | undefined>>;
  readonly maintenant: () => Date;
  /** Jobs du plan seuls en attente de relecture : c'est ce compte qui arrête le tick. */
  readonly compterEnAttenteRelecture: () => Promise<number>;
  /** Tous les jobs en attente de relecture (RSS, campagnes, dépôts compris) : alerte seulement. */
  readonly compterFileRelectureTotale: () => Promise<number>;
  readonly compterPlanCreesDepuis: (debut: Date) => Promise<number>;
  readonly identifiantsDejaEnfiles: () => Promise<ReadonlySet<string>>;
  /** F158 : volume indice par mot-clé normalisé (facultatif ; absent ou en erreur = ordre d'avant). */
  readonly volumesMotsCles?: () => Promise<ReadonlyMap<string, number>>;
  /** Prend UNE des places du jour (compteur atomique, au plus `maxParJour`). */
  readonly prendreVerrouJour: (jour: string, maxParJour: number) => Promise<boolean>;
  readonly articlesPublies: () => Promise<ReadonlyArray<{ titre: string; slug: string }>>;
  /** FAQ publiée, glossaire, guides (facultatif : absent = comparaison aux seuls articles). */
  readonly autresPages?: () => Promise<ReadonlyArray<AutrePagePubliee>>;
  /** Contenus en file (jobs en attente, en cours ou en relecture, tous sujets confondus). */
  readonly contenusEnFile?: () => Promise<ReadonlyArray<{ titre: string; slug: string }>>;
  readonly ecarter: (s: SujetPlan365, refus: RefusPreControle) => Promise<void>;
  readonly enfiler: (s: SujetPlan365) => Promise<"enfile" | "deja_present">;
  /** Rend la place du jour prise par `prendreVerrouJour` quand aucun job n'a été créé ni repris. */
  readonly rendreVerrouJour: (jour: string) => Promise<void>;
  /** Jobs du plan `failed` ou `cancelled` (≤ 365 lignes). */
  readonly jobsPlanTermines: () => Promise<ReadonlyArray<JobPlanVue>>;
  /** Remet UN job interrompu en file (même ligne, même clé). `false` = déjà en vol, rien fait. */
  readonly reprendreJob: (job: JobPlanVue) => Promise<boolean>;
  /** Sujets au titre daté périmé remis en jeu à la main. */
  readonly remisEnJeu: () => Promise<ReadonlySet<string>>;
  /** Budget en dollars (jour et mois) ; `non_applicable` hors chemin Claude ; `null` = illisible. */
  readonly budget: () => Promise<BudgetCout | "non_applicable" | null>;
  readonly derniereSignatureAlerte: () => Promise<string | null>;
  readonly alerter: (signature: string, resume: ResumeEtatPlan, jour: string) => Promise<void>;
  /**
   * Capacité de la voie API de la chaîne (contenus par jour) quand elle traite les jobs du plan,
   * `null` sinon (facultatif : absent = pas de borne). Une erreur de lecture vaut `null` côté réel.
   */
  readonly capaciteVoieApi?: () => Promise<number | null>;
  /**
   * Jobs du plan en file (`queued`) dont le message commence par `chaine_reportee` : ils se
   * réveillent seuls à 7 h et prennent une place de la voie API sans passer par le plan
   * (facultatif : absent = 0). Une erreur de lecture vaut 0 côté appelant.
   */
  readonly compterReportesVoieApi?: (debutJour: Date) => Promise<number>;
  /**
   * Places Redis du jour moins les jobs du plan créés aujourd'hui (déjà comptés par
   * `compterPlanCreesDepuis` et le verrou) ; les reprises d'un job d'un jour précédent sont aussi
   * exclues (déjà au verrou). `null` = lecture impossible (facultatif : absent = 0).
   */
  readonly placesPrisesHorsPlanAujourdhui?: (debutJour: Date) => Promise<number | null>;
  /** Mémorise la dernière issue du tick (facultatif ; ne fait jamais échouer le tick). */
  readonly enregistrerIssue?: (
    r: IssueTickDetaillee,
    jour: string,
    maintenant: Date,
  ) => Promise<void>;
  readonly journal: (evenement: string, detail: Record<string, unknown>) => void;
  /**
   * C33 — dit qu'un budget arrête la journée du plan (Telegram + bannière). Facultatif ; l'alerte ne
   * décide jamais : un échec ou une exception est avalé, l'issue `budget_insuffisant` reste la même.
   */
  readonly signalerBudget?: (b: {
    readonly budget: "jour_generateur" | "blog_mois" | "registre_depenses";
    readonly niveau: "bloque" | "illisible";
  }) => Promise<void>;
  /** C33 — le budget permet de nouveau un article : efface les bannières « bloqué ». */
  readonly leverBudget?: () => Promise<void>;
  /**
   * Réglages de la console (interrupteur, sujets par jour). Absent = comportement d'avant
   * (environnement seul). Présent : le plan exige l'interrupteur de la console EN PLUS du
   * coupe-circuit d'environnement ; une lecture qui échoue le laisse éteint.
   */
  readonly reglagesConsole?: () => Promise<ReglagesPlan2027>;
  /**
   * Taille de la file de relecture réglée dans `chaine_editoriale.fileRelectureMax` (C31).
   * Absent, ou lecture qui échoue = `FILE_RELECTURE_MAX_PLAN` (10).
   */
  readonly fileRelectureMax?: () => Promise<number>;
  /**
   * Jours déplacés depuis la console (F156 L8) : `id → AAAA-MM-JJ`. Absent = plan tel quel.
   * Une lecture qui échoue lève : issue « erreur », rien n'est enfilé (échec fermé).
   */
  readonly joursDeplaces?: () => Promise<ReadonlyMap<string, string>>;
}

export type IssueTickPlan365 =
  | "eteint"
  | "pas_de_place"
  | "file_relecture_pleine"
  | "deja_fait_aujourdhui"
  | "verrou_perdu"
  | "rien_a_faire"
  | "enfile"
  | "repris"
  | "budget_insuffisant"
  /** La voie API de la chaîne n'accepte aucun contenu aujourd'hui (réglage à 0). */
  | "voie_api_fermee"
  /** Les places de la voie API du jour sont déjà prises par des jobs reportés (ils passent d'abord). */
  | "reportes_prioritaires"
  /** Le tick a levé une exception (relancée) : l'issue est mémorisée pour l'écran. */
  | "erreur"
  | "tous_ecartes"
  /** Étalement allumé : les places déjà ouvertes à cette heure sont prises, la suivante ouvre plus tard. */
  | "etalement";

export interface IssueTickDetaillee {
  readonly issue: IssueTickPlan365;
  readonly placesConsommees: 0 | 1;
  readonly id?: string;
  /** Précision lisible (jamais de texte de contenu) : raison du budget, cadence bornée… */
  readonly detail?: string;
  /** Identifiants des sujets en erreur passés pendant ce tick : visibles, et alertés par le worker. */
  readonly sujetsEnErreur?: ReadonlyArray<string>;
}

/**
 * Un tick. Ordre : reprise des jobs interrompus (PRIORITAIRE, plus ancien d'abord), puis sujets
 * dus (les plus anciens d'abord : ce qui a été reporté passe devant, le reste se décale). Les deux
 * prennent une place du jour (compteur atomique, au plus `SUJETS_PLAN_PAR_JOUR`) : jamais de
 * rafale. Aucun sujet n'est perdu : budget insuffisant, file pleine, kill switch, erreur → il reste
 * dû ou repris, et la place du jour est RENDUE si rien n'a été créé ni repris.
 */
export async function tickPlan365(
  ports: PortsPlan365,
  plan: ReadonlyArray<SujetPlan365>,
  placesDuJour: number,
): Promise<IssueTickDetaillee> {
  let r: IssueTickDetaillee;
  let planEffectif = plan;
  try {
    if (ports.joursDeplaces && plan365Allume(ports.env)) {
      planEffectif = appliquerJoursDeplaces(plan, await ports.joursDeplaces());
    }
    r = await tickInterne(ports, planEffectif, placesDuJour);
  } catch (e) {
    // L'écran doit voir l'échec (sinon il garde l'issue d'avant) ; l'exception est relancée telle quelle.
    const message = e instanceof Error ? e.message : String(e);
    if (ports.enregistrerIssue) {
      try {
        const maintenant = ports.maintenant();
        await ports.enregistrerIssue(
          { issue: "erreur", placesConsommees: 0, detail: message.slice(0, 200) },
          jourParis(maintenant),
          maintenant,
        );
      } catch {
        // une écriture perdue ne masque jamais l'exception d'origine
      }
    }
    throw e;
  }
  if (r.issue !== "eteint" && ports.enregistrerIssue) {
    // Mémorisée pour l'écran ; une écriture perdue ne fait jamais échouer le tick.
    try {
      const maintenant = ports.maintenant();
      await ports.enregistrerIssue(r, jourParis(maintenant), maintenant);
    } catch (e) {
      ports.journal("plan365_issue_non_enregistree", {
        erreur: e instanceof Error ? e.message : String(e),
      });
    }
  }
  if (r.issue !== "eteint") {
    // Le signalement ne fait jamais échouer le tick : une alerte perdue vaut mieux qu'un sujet perdu.
    try {
      await signalerEtat(ports, planEffectif);
    } catch (e) {
      ports.journal("plan365_signalement_echoue", {
        erreur: e instanceof Error ? e.message : String(e),
      });
    }
  }
  return r;
}

async function signalerEtat(ports: PortsPlan365, plan: ReadonlyArray<SujetPlan365>): Promise<void> {
  const jour = jourParis(ports.maintenant());
  const [jobs, enfiles, remis] = await Promise.all([
    ports.jobsPlanTermines(),
    ports.identifiantsDejaEnfiles(),
    ports.remisEnJeu(),
  ]);
  const fileTotale = await ports.compterFileRelectureTotale();
  const resume: ResumeEtatPlan = {
    ...(fileTotale >= FILE_RELECTURE_MAX_PLAN ? { fileRelectureTotale: fileTotale } : {}),
    // La liste prioritaire attend par construction derrière la cadence : pas un « report ».
    reportes: sujetsDus(plan, jour, enfiles, remis).filter(
      (s) => s.jourCible < jour && s.prioritaire !== true,
    ).length,
    perimes: sujetsPerimes(plan, jour, enfiles, remis).length,
    bloques: jobs.filter((j) => !diagnostiquerJobPlan(j).reprenable).length,
    enReprise: jobs.filter((j) => diagnostiquerJobPlan(j).reprenable).length,
  };
  if (resumeVide(resume)) return;
  const signature = signatureEtat(jour, resume);
  if ((await ports.derniereSignatureAlerte()) === signature) return;
  await ports.alerter(signature, resume, jour);
}

async function tickInterne(
  ports: PortsPlan365,
  plan: ReadonlyArray<SujetPlan365>,
  placesDuJour: number,
): Promise<IssueTickDetaillee> {
  if (!plan365Allume(ports.env)) return { issue: "eteint", placesConsommees: 0 };
  let reglages: ReglagesPlan2027 | null = null;
  if (ports.reglagesConsole) {
    try {
      reglages = await ports.reglagesConsole();
    } catch (e) {
      // Échec fermé : réglage illisible = plan éteint, rien n'est enfilé.
      ports.journal("plan365_reglages_illisibles", {
        erreur: e instanceof Error ? e.message : String(e),
      });
      return { issue: "eteint", placesConsommees: 0 };
    }
    if (!etatPlan2027({ coupeCircuitEnvAllume: true, reglages }).allume) {
      return { issue: "eteint", placesConsommees: 0 };
    }
  }
  if (!(placesDuJour >= 1)) return { issue: "pas_de_place", placesConsommees: 0 };

  let fileMax = FILE_RELECTURE_MAX_PLAN;
  if (ports.fileRelectureMax) {
    try {
      fileMax = await ports.fileRelectureMax();
    } catch {
      fileMax = FILE_RELECTURE_MAX_PLAN;
    }
  }
  if ((await ports.compterEnAttenteRelecture()) >= fileMax) {
    return { issue: "file_relecture_pleine", placesConsommees: 0 };
  }
  const cadence = cadencePlan365(ports.env);
  const { avanceJours } = cadence;
  // Plafond de 20 imposé par le code, quelle que soit la source (console, environnement).
  const parJourDemande = reglages ? parJourEffectif(reglages, cadence.parJour) : cadence.parJour;
  const maintenant = ports.maintenant();
  // La voie API de la chaîne borne la cadence (lecture fermée : illisible = pas de borne ajoutée
  // ici, la voie API reporte elle-même le surplus, ce qui reste visible dans la vue).
  let capacite: number | null = null;
  if (ports.capaciteVoieApi) {
    try {
      capacite = await ports.capaciteVoieApi();
    } catch {
      capacite = null;
    }
  }
  // Capacité RESTANTE = capacité - places déjà prises aujourd'hui HORS jobs du plan (déjà comptés par
  // `compterPlanCreesDepuis` et le verrou du jour ; compteur Redis : les reportés
  // réveillés à 7 h y sont passés et ne figurent plus « en file ») - reportés qui se réveillent
  // encore aujourd'hui (en file, reportés AVANT aujourd'hui ; ceux reportés aujourd'hui se
  // réveillent demain). Lecture illisible = 0 : le surplus reste alors reporté par la voie API,
  // visible dans la vue, et le tick n'est jamais bloqué par une panne de lecture.
  let reportesEnFile = 0;
  let placesPrises = 0;
  if (capacite !== null) {
    if (ports.compterReportesVoieApi) {
      try {
        reportesEnFile = Math.max(
          0,
          await ports.compterReportesVoieApi(debutJourParis(maintenant)),
        );
      } catch {
        reportesEnFile = 0;
      }
    }
    if (ports.placesPrisesHorsPlanAujourdhui) {
      try {
        placesPrises = Math.max(
          0,
          (await ports.placesPrisesHorsPlanAujourdhui(debutJourParis(maintenant))) ?? 0,
        );
      } catch {
        placesPrises = 0;
      }
    }
  }
  const capaciteEffective =
    capacite === null || !Number.isFinite(capacite)
      ? capacite
      : Math.max(0, Math.floor(capacite) - placesPrises - reportesEnFile);
  const { parJour, borneeParVoieApi } = cadenceEffectivePlan365(parJourDemande, capaciteEffective);
  if (borneeParVoieApi) {
    ports.journal("plan365_cadence_bornee_voie_api", {
      demande: parJourDemande,
      capacite: parJour,
      reportes: reportesEnFile,
      placesPrises,
    });
    if (parJour < 1) {
      if (reportesEnFile > 0 || placesPrises > 0) {
        return {
          issue: "reportes_prioritaires",
          placesConsommees: 0,
          detail: `${placesPrises} place(s) déjà prise(s) aujourd'hui et ${reportesEnFile} contenu(x) reporté(s) qui se réveillent occupent la voie API (capacité ${capacite}) : ils passent d'abord`,
        };
      }
      return {
        issue: "voie_api_fermee",
        placesConsommees: 0,
        detail: `la voie API n'accepte aucun contenu par jour (${parJourDemande} demandés)`,
      };
    }
  }
  const creesAujourdhui = await ports.compterPlanCreesDepuis(debutJourParis(maintenant));
  if (creesAujourdhui >= parJour) {
    return { issue: "deja_fait_aujourdhui", placesConsommees: 0 };
  }
  // C20 : étalement facultatif (éteint par défaut : `ouvertes` vaut alors `parJour`).
  const ouvertes = placesOuvertes(ports.env, parJour, msDepuisDebutJourParis(maintenant));
  const attendre: IssueTickDetaillee = {
    issue: "etalement",
    placesConsommees: 0,
    detail: `${ouvertes} place(s) ouverte(s) à cette heure sur ${parJour} : la suivante ouvre plus tard`,
  };
  if (creesAujourdhui >= ouvertes) return attendre;
  const [jobs, enfiles, remis, volumes] = await Promise.all([
    ports.jobsPlanTermines(),
    ports.identifiantsDejaEnfiles(),
    ports.remisEnJeu(),
    ports.volumesMotsCles
      ? ports.volumesMotsCles().catch((): ReadonlyMap<string, number> => new Map())
      : Promise.resolve<ReadonlyMap<string, number>>(new Map()),
  ]);
  const aReprendre = jobsAReprendre(jobs, plan);
  const dus = sujetsDus(plan, jourParis(maintenant), enfiles, remis, avanceJours, volumes);
  if (aReprendre.length === 0 && dus.length === 0) {
    return { issue: "rien_a_faire", placesConsommees: 0 };
  }

  // Réserve pilotage (RESERVE_PILOTAGE_JOUR_USD, 2 $) : volontairement NON déduite ici. Le reste du
  // jour compare le plafond « jour » du chemin blog à la dépense des seuls jobs de contenu
  // (`sommeAnthropicUsd(..., true)`) ; la dépense de pilotage n'y est pas comptée, donc la réserve
  // n'est pas entamée par ce reste. La chaîne, elle, déduit la réserve d'un budget global.
  // Pas d'enfilement (ni de reprise) si le budget restant ne permet pas un article : le sujet
  // reste dû, rien n'est consommé, aucun job ne naît pour mourir au premier appel.
  const vueBudget = await ports.budget();
  const budget = budgetPermetUnArticle(vueBudget);
  if (!budget.ok) {
    // C33 — le plafond du jour, celui du mois du blog ou un budget illisible arrête la journée.
    if (ports.signalerBudget) {
      try {
        await ports
          .signalerBudget(
            budget.cause === "illisible"
              ? { budget: "registre_depenses", niveau: "illisible" }
              : budget.cause === "mois"
                ? { budget: "blog_mois", niveau: "bloque" }
                : { budget: "jour_generateur", niveau: "bloque" },
          )
          .catch(() => undefined);
      } catch {
        // l'alerte ne décide jamais
      }
    }
    ports.journal("plan365_budget_insuffisant", {
      raison: budget.raison,
      repris: aReprendre.length,
      dus: dus.length,
    });
    return {
      issue: "budget_insuffisant",
      placesConsommees: 0,
      // La raison (illisible ou insuffisant) est toujours donnée à l'écran.
      detail: budget.raison,
    };
  }

  // C33 — le budget passe : les bannières « bloqué » du plan s'effacent (sans écriture si rien n'était affiché).
  if (ports.leverBudget) {
    try {
      await ports.leverBudget().catch(() => undefined);
    } catch {
      // best-effort
    }
  }

  // Lecture fermée AVANT le verrou : une erreur passagère ici fait lever le tick sans
  // avoir pris le jour (D2), rien n'est enfilé.
  // Un échec de lecture ci-dessous lève le tick (rien d'enfilé). À l'inverse, une lecture ouverte
  // de la capacité (`null`) laisse passer le surplus, qui finit en `chaine_reportee` côté voie API.
  const publies = await ports.articlesPublies();
  const enFile = ports.contenusEnFile ? await ports.contenusEnFile() : [];
  const autresPages = ports.autresPages ? await ports.autresPages() : [];

  const jour = jourParis(maintenant);
  // Le compteur du verrou voit AUSSI les reprises : l'étalement les espace comme les sujets neufs.
  if (!(await ports.prendreVerrouJour(jour, ouvertes))) {
    return ouvertes < parJour ? attendre : { issue: "verrou_perdu", placesConsommees: 0 };
  }

  // À partir d'ici une place du jour est prise : elle est RENDUE si ni reprise ni enfilement
  // n'aboutit (sinon le sujet perdrait sa place sans job créé).
  let aboutit = false;
  // C20 : un sujet ou un job qui échoue SEUL est journalisé et on passe au suivant (sinon, premier de
  // la liste à chaque tick, il bloquerait tout le plan). Si rien d'autre n'aboutit, l'erreur remonte.
  const erreurs: unknown[] = [];
  const enErreur: string[] = [];
  const noterErreur = (id: string, e: unknown): void => {
    erreurs.push(e);
    enErreur.push(id);
    ports.journal("plan365_sujet_en_erreur", {
      id,
      erreur: (e instanceof Error ? e.message : String(e)).slice(0, 200),
    });
  };
  /** L'issue porte les sujets en erreur : sinon ils ne laisseraient qu'une ligne de journal. */
  const avecErreurs = (r: IssueTickDetaillee): IssueTickDetaillee =>
    enErreur.length === 0
      ? r
      : { ...r, detail: `sujet(s) en erreur : ${enErreur.join(", ")}`, sujetsEnErreur: enErreur };
  try {
    for (const j of aReprendre.slice(0, ESSAIS_PAR_TICK_MAX)) {
      let repris = false;
      try {
        repris = await ports.reprendreJob(j);
      } catch (e) {
        // Même règle qu'à l'enfilage : une ligne déjà remise `queued` ou une file en panne arrête le tick.
        if (!(e instanceof ErreurSujetIsole)) throw e;
        noterErreur(j.idSujet, e);
        continue;
      }
      if (repris) {
        aboutit = true;
        ports.journal("plan365_repris", { id: j.idSujet, job: j.id, essais: j.retryCount + 1 });
        return avecErreurs({ issue: "repris", placesConsommees: 1, id: j.idSujet });
      }
    }
    for (const s of dus.slice(0, ESSAIS_PAR_TICK_MAX)) {
      let r: "enfile" | "deja_present";
      try {
        const refus = preControleSujet(s, publies, {
          financementPublicAutorise: false,
          enFile,
          autresPages,
        });
        if (refus) {
          await ports.ecarter(s, refus);
          ports.journal("plan365_ecarte", { id: s.id, code: refus.code, detail: refus.detail });
          continue;
        }
      } catch (e) {
        noterErreur(s.id, e);
        continue;
      }
      try {
        r = await ports.enfiler(s);
      } catch (e) {
        // Seul un échec AVANT toute écriture passe au suivant. Une panne de la file, elle, laisse déjà
        // une ligne en base : continuer en créerait d'autres pour rien.
        if (!(e instanceof ErreurSujetIsole)) throw e;
        noterErreur(s.id, e);
        continue;
      }
      if (r === "deja_present") {
        return avecErreurs({ issue: "rien_a_faire", placesConsommees: 0 });
      }
      aboutit = true;
      return avecErreurs({ issue: "enfile", placesConsommees: 1, id: s.id });
    }
    if (erreurs.length > 0) throw erreurs[0];
    return { issue: "tous_ecartes", placesConsommees: 0 };
  } finally {
    if (!aboutit) {
      try {
        await ports.rendreVerrouJour(jour);
      } catch (e) {
        ports.journal("plan365_place_non_rendue", {
          erreur: e instanceof Error ? e.message : String(e),
        });
      }
    }
  }
}
