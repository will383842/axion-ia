/**
 * Orchestration de la chaîne éditoriale IA (C10, § 4 de `CONCEPTION-CHAINE-EDITORIALE-IA.md`).
 *
 * Module PUR : tout ce qui touche au monde (modèle, porte, base, file de relecture, lecture
 * des liens) est INJECTÉ par `PortsChaine`. Rien n'est branché sur la publication, et la chaîne
 * ne publie JAMAIS : la seule issue favorable est la file de relecture humaine (`a_relire`).
 *
 * États : besoin → brief → faits → redige → critique → verifie → edite → porte
 *         → a_relire | abandonne (ou reporte / en_attente / a_trancher : le contenu attend).
 *
 * Règles :
 *  - réécritures plafonnées (fond et forme comptées à part ; la porte reçoit le TOTAL) ;
 *  - DÈS QU'UN TEXTE EXISTE, aucune issue ne le perd : plafond (réécritures ou dépense), verdict
 *    sévère, rôle illisible, porte en échec ou erreur inattendue le déposent en brouillon, relecture
 *    humaine obligatoire, doutes listés. Un abandon n'est possible que sans aucun texte ;
 *  - plafond de 3 $ par contenu : l'atteindre = plus aucun appel payant ;
 *  - porte fail-closed : ce qu'elle n'a pas jugé « ok » n'est jamais compté comme réussi ;
 *  - interrupteur général relu avant tout appel (éteint par défaut).
 */

import { estAnnulationJob } from "./est-annulation-job";
import { estCodeRefus, type CodeRefus } from "./codes-refus";
import { classerFondForme, CODES_FORME } from "./fond-forme";
import {
  actionApresVerdict,
  defautsCorrigeablesSeuls,
  estCritereBloquant,
  estCritereFond,
  noteValide,
  pointCleDepuis,
  SEUIL_PUBLICATION_DEPART,
  PLAFOND_COUT_USD,
  porteSansReserve,
  publicationAutorisee,
  refusDepuisVerdict,
  type EntreePorte,
  type ResultatAppelPorte,
  type SortiePorte,
} from "./contrat-porte";
import {
  CompteurCout,
  PLAFOND_ROLE_USD,
  avertissementDepassement,
  MAX_REECRITURES,
  MAX_REECRITURES_FORME,
  PLAFOND_COUT_ARTICLE_USD,
  PLAFOND_COUT_CONTENU_USD,
  estLotDeForme,
  PlafondAtteintError,
  peutSeReecrire,
  trierCorrections,
  couperTexte,
  ctaSeulementDansIntroduction,
  estCorrectionGrave,
  type AppelModele,
  type Correction,
  type RoleChaine,
} from "./roles/commun";
import { MARQUE_DESACCORD } from "./desaccord";
import { collecterFaits, type FaitSource } from "./roles/collecteur-faits";
import { controlerAnnonces } from "./roles/annonces-tenues";
import { completerFaqManquante } from "./roles/faq-manquante";
import { avecReperes } from "./roles/reperes-droit";
import {
  MOTIF_CONTRADICTION,
  affinite,
  estMotifDeRegle,
  CONSEILS_MAX,
  estRegle,
  nombreDeConseils,
  prouveUneRegle,
} from "./roles/regles-de-droit";
import type { ConsignesRedaction } from "./roles/consignes-editoriales";
import {
  ligneJournalConnaissances,
  type ConnaissancesInternes,
  type PortConnaissances,
} from "./roles/connaissances";
import {
  CODE_DOSSIER_SANS_SOURCE,
  CODE_PEU_DE_SOURCES,
  CODE_REGLEMENTATION_SANS_SOURCE,
  avertissementSources,
  sujetReglementaire,
} from "./roles/peu-de-sources";
import type { ExemplesRecents } from "./roles/exemples-recents";
import { critiquerArticle, type ResultatExpert } from "./roles/expert-critique";
import { secteurPourCritique } from "./roles/secteur-critique";
import { editerForme } from "./roles/editeur-forme";
import { dansTableauDHypotheses, retablirBlocs } from "./roles/fusion-edition";
import { phrases } from "./roles/phrases-verifiables";
import { phraseSurLExemple } from "./roles/phrase-sur-l-exemple";
import {
  controlerSeo,
  normaliserMarque,
  versCorrections,
  type ConstatSeo,
} from "./roles/seo-article";
import {
  FAQ_MINIMUM,
  creerControleChiffres,
  sujetDe,
  texteDeLArticle,
  redigerArticle,
  reecrireSections,
  type ArticleRedige,
  type EntreeRedaction,
} from "./roles/redacteur";
import {
  ciblesACorriger,
  corrigerPhrases,
  porteLaPhrase,
  type PhraseCorrigee,
} from "./roles/correction-ciblee";
import {
  strategeBrief,
  type EntreeStrateg,
  type ResultatStrateg,
  type StructureBrief,
} from "./roles/strateg-brief";
import {
  reparerDefautsDeFond,
  reparerDefautsDuVerificateur,
  retirerLiensMorts,
  PROBLEME_REPRISE_ORPHELINE,
  FAQ_MIN_APRES_RETRAIT,
  FAQ_MIN_APRES_RETRAIT_GABARIT_FAQ,
  type CumulRetraits,
  type ResultatReparationFond,
} from "./reparation-fond";
import { ChaineEteinteError, exigerChaineAllumee, roleAllume } from "./roles/interrupteur";
import {
  neDitQueLAbsenceDeSource,
  verifierFaits,
  type ResultatLien,
} from "./roles/verificateur-faits";
import {
  aSignaler,
  ciblesApresEdition,
  douteCible,
  situer,
  verifierPhrasesCiblees,
} from "./roles/verification-ciblee";
import { CODE_NON_EXAMINEE, MOTIF_NUANCE_SENSIBLE } from "./roles/natures-sensibles";
import { decouperEnPhrases } from "./roles/abreviations";
import { CODE_A_NUANCER } from "./roles/nuance-sans-risque";
import { critereDe, motifDe, motifIncomplet, phraseDe } from "./doutes";
import { GABARITS_REGLES, normaliserTitre, type Gabarit } from "./roles/structure-hn";
import {
  noterAmputationDeSection,
  noterAmputations,
  questionsVideesParRetrait,
  retirerSansReponse,
  type Amputations,
  type QuestionSansReponse,
} from "./roles/question-sans-reponse";

import {
  CODE_SOURCES_INSUFFISANTES,
  motifSourcesInsuffisantes,
  preuvesDuTableau,
  preuvesGardees,
  type PreuveConfirmee,
} from "./sources-citees";

const COUT_MAX_PORTE_DEFAUT_USD = 0.5;

export const ETATS_CONTENU = [
  "besoin",
  "brief",
  "faits",
  "redige",
  "critique",
  "verifie",
  "edite",
  "porte",
  "a_relire",
  "abandonne",
] as const;
export type EtatContenu = (typeof ETATS_CONTENU)[number];

export interface Besoin {
  readonly contenuId: string;
  readonly strateg: Omit<EntreeStrateg, "urlSite" | "urlCouvrante" | "pageProprietaire"> &
    Partial<Pick<EntreeStrateg, "urlSite">>;
  /** Sujet d'IA ou de réglementation : sources de moins de 18 mois. */
  readonly sujetSensible: boolean;
  /** Secteur du sujet (plan 365), `null` ou absent : pas d'exemples récents. */
  readonly secteurSlug?: string | null;
  /** Tâche déjà imposée par le titre du sujet : jamais présentée comme « déjà utilisée ». */
  readonly tacheSujet?: string | null;
}

export interface LigneRefusChaine {
  readonly contenuId: string;
  readonly role: RoleChaine | "porte" | "orchestrateur";
  readonly code: CodeRefus;
  readonly raison: string;
  readonly tentative: number;
  readonly coutUsd: number;
  readonly critere?: string;
  readonly section?: string;
  readonly preuve?: string;
  readonly versionPorte?: string;
}

export interface EvenementJournal {
  readonly contenuId: string;
  readonly etat: EtatContenu;
  readonly coutUsd: number;
  readonly parRole: Readonly<Partial<Record<RoleChaine, number>>>;
  readonly detail?: string;
  /**
   * C44 : défauts du vérificateur, phrase visée comprise. Pour l'essai seulement : le journal de
   * production (`ports-io.ts`) n'écrit que `detail`, jamais ce texte.
   */
  readonly defauts?: ReadonlyArray<DefautVerificateur>;
}

/** Un défaut du vérificateur, tel que montré dans le rapport de l'essai. */
export interface DefautVerificateur {
  readonly section: Correction["section"];
  readonly motif: string;
  /** Verdict du vérificateur sur la phrase ; absent pour un lien. */
  readonly verdict?: "a_retirer" | "a_nuancer";
  /** Phrase visée, 200 caractères au plus ; absente pour un lien. */
  readonly phrase?: string;
  readonly url?: string;
  /** Statut HTTP du lien ; `null` = aucune réponse. */
  readonly statut?: number | null;
}

const defautsVerificateur = (corrections: ReadonlyArray<Correction>): DefautVerificateur[] =>
  corrections.flatMap((c) => {
    const v = c.verification;
    if (v === undefined) return [];
    return [
      {
        section: c.section,
        motif: v.motif,
        ...(v.affirmation !== undefined
          ? {
              phrase: v.affirmation.slice(0, 200),
              verdict: c.probleme.startsWith("affirmation à nuancer")
                ? ("a_nuancer" as const)
                : ("a_retirer" as const),
            }
          : {}),
        ...(v.url !== undefined ? { url: v.url, statut: v.statut ?? null } : {}),
      },
    ];
  });

export interface ContenuARelire {
  readonly contenuId: string;
  readonly titre: string;
  /** metaTitre rédigé par le stratège (38-45, sans la marque) ; absent = repli sur la question. */
  readonly metaTitre?: string;
  readonly metaDescription: string;
  readonly article: ArticleRedige;
  readonly faits: ReadonlyArray<FaitSource>;
  /** Pages dont un fait a prouvé une phrase gardée (verdict confirmé) : listées dans « Sources ». */
  readonly sourcesProuvees?: ReadonlyArray<string>;
  readonly note: number;
  readonly versionPorte: string;
  readonly reecrituresFaites: number;
  readonly coutUsd: number;
  /** Appel Journée IA : relecture humaine obligatoire (règle existante). */
  readonly relectureObligatoire: boolean;
  /**
   * Posé quand la chaîne n'a RIEN à signaler : aucun défaut de fond, aucun doute ni avis noté, tous les
   * contrôles évalués. N'enlève pas `relectureObligatoire` : seul un réglage de console, éteint par
   * défaut, s'en sert au moment de publier (`quality/chaine-sans-relecture`).
   */
  readonly sansReserve?: true;
  /** C44 : posé quand la relecture ne tient QU'À un avis « à nuancer » (sinon : la note de fond). */
  readonly motifRelecture?: "avis_a_nuancer";
  /**
   * Voie dépôt sans réécriture : corrections demandées par les rôles ou la porte, NON appliquées,
   * à lire dans la console. Absent (ou vide) sur la voie API.
   */
  readonly correctionsARelire?: ReadonlyArray<CorrectionARelire>;
}

/** Une correction non appliquée, avec le rôle qui l'a demandée. */
export interface CorrectionARelire extends Correction {
  readonly demandeePar: LigneRefusChaine["role"];
  /** « doute » : impose la relecture humaine et rien ne l'efface. Absent : simple note. */
  readonly nature?: "doute";
  /** Motif en français simple, phrase exacte et code du critère (B01…B17), pour la console. */
  readonly motif?: string;
  readonly phrase?: string;
  readonly critere?: string;
}

/** Brief validé par R2 (verdict `brief_pret`) : ce qu'un point de reprise relit et réécrit. */
export type BriefPret = Extract<ResultatStrateg, { readonly verdict: "brief_pret" }>;

/** Ce que le port de réparation de forme reçoit (texte déjà écrit, rien d'autre). */
export interface EntreeReparation {
  readonly titre: string;
  readonly motCle: string;
  readonly metaTitre?: string;
  readonly metaTitreImpose?: string;
  readonly metaDescription: string;
  readonly article: ArticleRedige;
}

export interface ResultatReparationPorte {
  readonly article: ArticleRedige;
  readonly metaDescription: string;
  readonly metaTitre?: string;
  /** Un code court par geste posé ; vide = rien n'a changé. */
  readonly reparations: ReadonlyArray<string>;
}

export interface PortsChaine {
  readonly appel: AppelModele;
  /** Consignes éditoriales (LOT 2), lues à chaque contenu par l'appelant ; absent = prompts inchangés. */
  readonly consignes?: ConsignesRedaction;
  /** Base de connaissances interne, FACULTATIVE : absente = prompts identiques octet pour octet. */
  readonly connaissances?: PortConnaissances;
  /**
   * Exemples récents du secteur (LOT 7), FACULTATIF : absent = comportement identique octet pour
   * octet. La lecture se fait dans le port (jamais en base ici) ; un échec rend « aucun exemple »,
   * il ne casse jamais la génération. Appelé UNE fois par contenu.
   */
  readonly exemplesRecents?: (secteurSlug: string) => Promise<ExemplesRecents | null>;
  readonly maintenant: () => Date;
  readonly urlSite: string;
  /** Coût maximal estimé d'un appel à la porte (défaut 0,5 $) : réservé avant l'appel. */
  readonly coutMaxPorteUsd?: number;
  readonly urlCouvrante: (requete: string) => string | null;
  readonly pageProprietaire: (requete: string) => string | null;
  /**
   * Lot 6, FACULTATIF : vraies pages du site proches du titre (≤ 40 chemins « /fr/… »). Absent ou
   * vide, le stratège travaille comme avant.
   */
  readonly pagesReelles?: (titre: string) => ReadonlyArray<string>;
  /** Hôtes du site acceptés en URL absolue (lot 6) ; absent = hôtes d'origine. */
  readonly hotesSite?: ReadonlyArray<string>;
  readonly testerLien: (url: string) => Promise<ResultatLien>;
  /** Appel à la porte qualité ; une exception est traitée comme une erreur (échec fermé). */
  readonly appelerPorte: (entree: EntreePorte) => Promise<ResultatAppelPorte>;
  /**
   * C40, FACULTATIF : corrige la FORME de l'article (metaTitre, méta-description, réponse directe)
   * JUSTE AVANT la porte, sur du texte déjà présent. Le texte rendu est celui que la porte juge ET
   * celui qui sera déposé. Une exception laisse l'article inchangé (noté au journal).
   */
  readonly reparerAvantPorte?: (entree: EntreeReparation) => ResultatReparationPorte;
  /** Écrit un refus (table `ContenuRefus`) : un seul mécanisme pour la chaîne et la porte. */
  readonly enregistrerRefus: (ligne: LigneRefusChaine) => Promise<void>;
  readonly journaliser: (evenement: EvenementJournal) => Promise<void>;
  /**
   * Dépose dans la file de relecture humaine (jamais de publication). DOIT être idempotent par
   * `contenuId` : si le journal tombe juste après le dépôt, `PanneEcriture` remonte et l'appelant
   * peut relancer le même besoin sans créer un second dépôt.
   */
  readonly deposerEnRelecture: (contenu: ContenuARelire) => Promise<void>;
  /**
   * Points de reprise (§ 3.4 de BRANCHEMENT-CHAINE-2026-12.md), tous FACULTATIFS : absents, la
   * chaîne se comporte comme avant. L'orchestrateur reste pur, ce sont les ports qui lisent et
   * écrivent. Après une panne (BullMQ retente jusqu'à 5 fois), un brief ou des faits déjà écrits
   * sont RELUS au lieu d'être repayés : R2 et R3 ne sont pas rappelés. Une lecture ou une écriture
   * en échec remonte en `PanneEcriture` (jamais un abandon, jamais un second paiement à l'aveugle).
   * Ce qui est relu doit déjà être validé par le port (zod) : l'orchestrateur lui fait confiance.
   */
  /** Brief validé déjà écrit pour ce contenu, sinon `null`. */
  readonly relireBrief?: (contenuId: string) => Promise<BriefPret | null>;
  /** Dossier de preuves déjà écrit pour ce contenu, sinon `null` (ou vide : inutilisable). */
  readonly relireFaits?: (contenuId: string) => Promise<ReadonlyArray<FaitSource> | null>;
  /** Écrit le brief dès qu'il est validé (avant de payer R3). Idempotent par `contenuId`. */
  readonly memoriserBrief?: (contenuId: string, brief: BriefPret) => Promise<void>;
  /** Écrit le dossier dès qu'il est complet (avant de payer R4). Idempotent par `contenuId`. */
  readonly memoriserFaits?: (contenuId: string, faits: ReadonlyArray<FaitSource>) => Promise<void>;
  /**
   * R4 — points de reprise APRÈS l'écriture (article édité, avant la porte) et APRÈS le verdict de la
   * porte. Facultatifs et additifs : sans eux, rien ne change. Un report (plafond du jour, B17)
   * après l'écriture ne fait plus repayer rédaction, critique, vérification, édition ni porte.
   */
  readonly memoriserArticle?: (
    contenuId: string,
    article: ArticleRedige,
    reecritures: number,
    /** C44 : avis « à nuancer » de ce texte, relus à la reprise (absent : aucun). */
    avis?: ReadonlyArray<CorrectionARelire>,
    /** C44 : un autre motif que l'avis impose déjà la relecture de ce texte. */
    autreMotif?: true,
    /** Phrases confirmées de ce texte et leur source : la vérification n'est pas rejouée à la reprise. */
    preuves?: ReadonlyArray<PreuveConfirmee>,
  ) => Promise<void>;
  readonly memoriserVerdict?: (contenuId: string, sortie: SortiePorte) => Promise<void>;
  /** L'appel de correction ciblée a eu lieu : un seul par article, reprises comprises. */
  readonly memoriserCorrectionAppelee?: (contenuId: string) => Promise<void>;
  /** Faux si la mémoire du job ne le dit pas (mémoire ancienne comprise). */
  readonly relireCorrectionAppelee?: (contenuId: string) => Promise<boolean>;
  /** Contenu déposé en secours (arrêt, verdict, doutes) : écrit AVANT le refus et le dépôt. */
  readonly memoriserDepotSecours?: (contenuId: string, contenu: ContenuARelire) => Promise<void>;
  /** Dépôt de secours déjà mémorisé pour ce contenu, sinon `null`. */
  readonly relireDepotSecours?: (contenuId: string) => Promise<ContenuARelire | null>;
  /** Article (et verdict) déjà écrits pour le brief et les faits relus, sinon `null`. */
  /** Vrai si l'exécution en cours a dépassé son délai maximal. Absent : jamais. */
  readonly executionAbandonnee?: () => boolean;
  readonly relireReprise?: (contenuId: string) => Promise<RepriseApresEcriture | null>;
  /**
   * R4 — plafonds testés AVANT la première écriture payante : rend le motif d'un report (plafond du
   * jour atteint, coupe-circuit B17 actif), sinon `null`. Non appelé quand un article est repris.
   */
  readonly verifierAvantEcriture?: () => Promise<string | null>;
  /**
   * SEO : interrupteur de la correction PAYANTE (réécriture ciblée). ÉTEINT par défaut (absent ou
   * `false`) : les constats sont alors seulement journalisés (« non appliquée »), les
   * avertissements restent actifs. Voie API seulement. Note : `liensInternesMin` n'est pas branché.
   */
  readonly seoCorrection?: boolean;
  /** Dépense déjà enregistrée pour ce contenu, par rôle (reprise) : retrouve un plafond franchi avant. */
  readonly depensesAnterieures?: () => Promise<Partial<Record<RoleChaine, number>>>;
}

/** Ce qu'une reprise relit après l'écriture : l'article édité et, s'il existe, le verdict de la porte. */
export interface RepriseApresEcriture {
  readonly article: ArticleRedige;
  readonly reecritures: number;
  readonly verdict?: SortiePorte;
  readonly avis?: ReadonlyArray<CorrectionARelire>;
  /** C44 : la relecture était déjà imposée par un autre motif que l'avis (défaut de fond…). */
  readonly autreMotif?: true;
  readonly preuves?: ReadonlyArray<PreuveConfirmee>;
}

export type IssueContenu =
  | { readonly issue: "a_relire"; readonly contenu: ContenuARelire }
  | {
      readonly issue: "abandonne";
      readonly code: CodeRefus;
      readonly raison: string;
      readonly etatAtteint: EtatContenu;
      readonly coutUsd: number;
      /** Dernier texte payé, gardé à l'abandon (rien n'est perdu) ; absent si aucun texte n'avait été écrit. */
      readonly texteConserve?: ArticleRedige;
    }
  /** Plafond du jour ou coupe-circuit (B17) : le contenu attend, ni réécriture ni abandon. */
  | { readonly issue: "reporte"; readonly coutUsd: number; readonly detail?: string }
  /** Porte injoignable ou critère non évalué : rien n'est publié, rien n'est détruit. */
  | { readonly issue: "en_attente"; readonly raison: string; readonly coutUsd: number }
  /** Dérogation ou fusion (B05, B06, B07) : un humain tranche. */
  | {
      readonly issue: "a_trancher";
      readonly criteres: readonly string[];
      readonly coutUsd: number;
    };

/** Borne de la preuve gardée à l'abandon : erreur de schéma + 8 000 caractères de réponse brute + libellés. */
const PREUVE_MAX = 10500;

class Abandon extends Error {
  constructor(
    readonly code: CodeRefus,
    readonly raison: string,
    readonly role: LigneRefusChaine["role"],
    /** Le refus est déjà écrit (lignes de la porte) : ne pas le compter une seconde fois. */
    readonly dejaEnregistre = false,
    /** Diagnostic (erreur de schéma de la 1re lecture + extrait borné) : colonne `preuve` du refus. */
    readonly preuve?: string,
    /** Critère ou code du DERNIER contrôle raté (jamais vide pour un plafond de réécritures). */
    readonly critere?: string,
  ) {
    super(raison);
  }
}

/** Code d'une correction : « B10 : code » (porte) → « B10 » ; sinon le problème lui-même. */
function codeDeCorrection(c: Correction): string {
  const brut = (c.probleme.split(/\s*:\s*/)[0] ?? c.probleme).trim() || c.probleme;
  // Texte libre du vérificateur de faits (roles/verificateur-faits.ts) : rattaché à son code de FOND.
  if (brut === "affirmation non confirmée" || brut === "affirmation à nuancer") {
    return "fait_non_source";
  }
  if (brut === "lien mort ou détourné") return "lien_mort";
  return brut;
}

/** Corrections demandées par le vérificateur ou la porte : FOND, quel que soit leur libellé. */
const FOND_DE_DEMANDEUR = new WeakSet<Correction>();
function marquerFond(corrections: ReadonlyArray<Correction>, demandeur: string): void {
  if (demandeur !== "verificateur" && demandeur !== "porte") return;
  // Dans le doute : FOND. Seul un code de FORME explicitement connu reste de la forme.
  for (const c of corrections) {
    if (!CODES_FORME.has(codeDeCorrection(c))) FOND_DE_DEMANDEUR.add(c);
  }
}

/** Défaut de FOND selon fond-forme.ts ; `regle_de_marque` pour un appel à l'action en trop seul = FORME. */
function correctionDeFond(c: Correction): boolean {
  if (FOND_DE_DEMANDEUR.has(c)) return true;
  if (c.probleme === "regle_de_marque" && /^Retirer : cta_multiple(?![\w,])/.test(c.attendu)) {
    return false;
  }
  return classerFondForme(codeDeCorrection(c)) === "fond";
}

/** Score d'un jet : le fond pèse plus que toute la forme (moins = meilleur). */
function scoreDefauts(defauts: ReadonlyArray<Correction>): number {
  return defauts.reduce((n, c) => n + (correctionDeFond(c) ? 100 : 1), 0);
}

/** Critère et preuve courte du dernier contrôle raté (les défauts de fond d'abord). */
function critereEtPreuve(defauts: ReadonlyArray<Correction>): { critere: string; preuve: string } {
  const tries = [...defauts].sort(
    (a, b) => Number(correctionDeFond(b)) - Number(correctionDeFond(a)),
  );
  const premier = tries[0];
  return {
    critere: premier ? codeDeCorrection(premier) : "inconnu",
    preuve:
      tries
        .slice(0, 5)
        .map((c) => `${codeDeCorrection(c)} (section ${String(c.section)}) : ${c.attendu}`)
        .join(" | ")
        .slice(0, 800) || "aucun détail du contrôle",
  };
}

const estAvisANuancer = (c: Correction): boolean =>
  c.probleme.startsWith(`${CODE_A_NUANCER} :`) || c.probleme.startsWith(`${CODE_NON_EXAMINEE} :`);
const estDoute = (c: CorrectionARelire): boolean => c.nature === "doute";
/** Ce que la fiche garde pour la personne qui relit : doutes, avis du vérificateur, sources trop rares. */
export const estAvisPourRelecteur = (c: CorrectionARelire): boolean =>
  estDoute(c) ||
  estAvisANuancer(c) ||
  c.probleme === "phrase_retiree" ||
  c.probleme === CODE_PEU_DE_SOURCES;
/** Ce qu'une reprise doit retrouver : doutes, avis du vérificateur et phrases retirées. */
const aMemoriser = (c: CorrectionARelire): boolean =>
  estAvisANuancer(c) || estDoute(c) || c.probleme === "phrase_retiree";

const doute = (probleme: string, attendu: string): Correction => ({
  section: "global",
  probleme,
  attendu,
});

/**
 * Après un dépôt de secours, une relance redépose ce même texte, sans rejouer un seul rôle ni la
 * porte : rien n'est repayé et les doutes restent les mêmes.
 */
async function redeposerSecours(
  contenuId: string,
  ports: PortsChaine,
): Promise<IssueContenu | null> {
  if (ports.relireDepotSecours === undefined) return null;
  const contenu = await ecrire(() => ports.relireDepotSecours!(contenuId));
  if (contenu === null) return null;
  await ecrire(() => ports.deposerEnRelecture(contenu));
  await ecrire(() =>
    ports.journaliser({
      contenuId,
      etat: "a_relire",
      coutUsd: contenu.coutUsd,
      parRole: {},
      detail: "texte redéposé après un dépôt de secours : aucun appel payant",
    }),
  );
  return { issue: "a_relire", contenu };
}

/**
 * Identité d'une entrée à relire : section, problème, phrase visée (à défaut l'attendu) et, pour un
 * lien, son adresse (portée par `verification.url`, sinon par l'attendu). Seul un vrai doublon
 * strictement identique est confondu : deux phrases au même problème restent deux doutes.
 */
function cleDeRelecture(c: Correction & { readonly phrase?: string | undefined }): string {
  // Budget : un seul doute par rôle (ou pour le contenu), même si le montant a bougé d'un passage
  // à l'autre.
  const budget =
    c.probleme === "budget_depasse" ? /(rôle \S+|contenu) à /.exec(c.attendu)?.[1] : undefined;
  if (budget !== undefined) return JSON.stringify([c.probleme, budget]);
  const phrase = c.phrase ?? c.verification?.affirmation;
  const adresse = c.verification?.url ?? (c.probleme.startsWith("lien_") ? c.attendu : "");
  return JSON.stringify([c.section, c.probleme, phrase ?? c.attendu, adresse]);
}

/** Pages qui prouvent une phrase gardée, sans les liens morts. Champ absent s'il n'y en a aucune. */
function champSourcesProuvees(
  article: ArticleRedige,
  preuves: ReadonlyArray<PreuveConfirmee>,
  liensMorts: ReadonlyArray<string>,
): { sourcesProuvees?: ReadonlyArray<string> } {
  const urls = [...new Set(preuvesGardees(article, preuves).map((p) => p.url))].filter(
    (u) => !liensMorts.includes(u),
  );
  return urls.length > 0 ? { sourcesProuvees: urls } : {};
}

/** Trop peu de sources liées ou utiles alors que le dossier en avait : doute dit dès le dépôt (B11). */
function noterSourcesInsuffisantes(
  liste: CorrectionARelire[],
  c: Pick<ContenuARelire, "article" | "faits" | "sourcesProuvees">,
): void {
  for (let i = liste.length - 1; i >= 0; i--)
    if (liste[i]!.probleme === CODE_SOURCES_INSUFFISANTES) liste.splice(i, 1);
  const motif = motifSourcesInsuffisantes(c);
  if (motif === null) return;
  noter(
    liste,
    { section: "global", probleme: "sources_insuffisantes", attendu: motif },
    "orchestrateur",
    true,
    { motif, critere: "B11" },
  );
}

/** Ajoute à la liste de relecture, sans doublon ; un doute ne redevient jamais une note. */
function noter(
  liste: CorrectionARelire[],
  c: Correction,
  par: LigneRefusChaine["role"],
  doute: boolean,
  extra: Pick<CorrectionARelire, "motif" | "phrase" | "critere"> = {},
): void {
  const cle = cleDeRelecture({ ...c, ...extra });
  const i = liste.findIndex((a) => cleDeRelecture(a) === cle);
  if (i < 0) {
    liste.push({
      ...c,
      demandeePar: par,
      ...extra,
      ...(doute ? { nature: "doute" as const } : {}),
    });
  } else if (doute && !estDoute(liste[i]!)) {
    liste[i] = { ...liste[i]!, ...extra, nature: "doute" };
  }
}

const OBLIGATION_AFFIRMEE =
  /(?<![\p{L}])(?:doit|doivent|devez|devons|devra\p{L}*|faut|faudra\p{L}*|obligat\p{L}*|oblig\p{L}*|lois?|l[ée]gal\p{L}*|r[ée]glement\p{L}*|interdi\p{L}*|sanction\p{L}*|amendes?|exig\p{L}*|impos\p{L}*|tenue?s? de)(?![\p{L}])/iu;
const DITE_FAUSSE =
  /(?<![\p{L}])(?:faux|fausse|contredi\p{L}*|inexact\p{L}*|erron\p{L}*|contraire)(?![\p{L}])/iu;
/**
 * Phrase seulement « à nuancer », sans chiffre ni obligation affirmée, et que la remarque ne dit ni
 * fausse ni contredite : la réparation mécanique la garde.
 */
export const nuanceAGarder = (phrase: string, remarque: string | undefined): boolean =>
  !/\p{N}|%|€/u.test(phrase) &&
  !estRegle(phrase) &&
  !OBLIGATION_AFFIRMEE.test(phrase) &&
  !DITE_FAUSSE.test(remarque ?? "");

/** Un avis du vérificateur : une phrase non examinée est un doute, « à nuancer » une note. */
function noterAvis(liste: CorrectionARelire[], c: Correction): void {
  const doute =
    c.probleme.startsWith(`${CODE_NON_EXAMINEE} :`) ||
    c.verification?.motif === MOTIF_CONTRADICTION ||
    c.verification?.motif === MOTIF_NUANCE_SENSIBLE;
  noter(liste, c, "verificateur", doute);
}

/**
 * Reprise d'un article déjà écrit : des règles sont sorties du dossier relu, mais le texte les dit
 * peut-être encore. Chaque phrase de droit proche devient un doute ; à défaut, la règle sortie.
 */
function noterReglesSorties(
  liste: CorrectionARelire[],
  article: ArticleRedige,
  sorties: ReadonlyArray<FaitSource>,
): void {
  const phrases = situer(article, []).filter((p) => estRegle(p.phrase));
  for (const f of sorties) {
    const proches = phrases.filter((p) => affinite(p.phrase, f) > 0);
    const cibles =
      proches.length > 0 ? proches : [{ phrase: f.enonce, section: "global" as const }];
    for (const c of cibles)
      noter(
        liste,
        {
          section: c.section,
          probleme: `${CODE_NON_EXAMINEE} : « ${c.phrase} »`,
          attendu:
            "Règle de droit dont la source n'est plus confirmée à la date du jour : à vérifier sur le site officiel avant publication",
          verification: { affirmation: c.phrase, motif: "non_examinee" },
        },
        "orchestrateur",
        true,
      );
  }
}

/** Motif, phrase exacte et code de critère sur tout doute et tout avis, au moment du dépôt. */
function completer(
  c: CorrectionARelire,
  article: ArticleRedige,
  chiffres: ((texte: string) => boolean) | undefined,
): CorrectionARelire {
  if (!estDoute(c) && !estAvisANuancer(c)) return c;
  const vise = c.probleme.startsWith("chiffre_") ? chiffres : undefined;
  // Chercher la phrase ne doit jamais faire perdre le dépôt : à défaut, le doute porte sur la section.
  let phrase = c.phrase;
  try {
    phrase ??= phraseDe(c, article, vise);
  } catch {
    phrase = undefined;
  }
  return {
    ...c,
    motif: c.motif ?? motifDe(c),
    critere: c.critere ?? critereDe(c),
    ...(phrase !== undefined ? { phrase } : {}),
  };
}

/** Chaque lien mort retiré est un doute, avec son adresse et la phrase qui le portait. */
function noterLiensMorts(
  liste: CorrectionARelire[],
  liens: ReturnType<typeof retirerLiensMorts>["liens"],
): void {
  for (const l of liens) {
    noter(
      liste,
      { section: l.section, probleme: "lien_mort", attendu: `Lien mort retiré : ${l.url}` },
      "verificateur",
      true,
      l.phrase !== undefined ? { phrase: l.phrase } : {},
    );
  }
}

const PREFIXE_PERIME = "Sur la version précédente du texte : ";

/**
 * La porte a jugé un AUTRE texte que celui qui est déposé : ses critères restent listés, dits comme
 * portant sur la version précédente, sans leur ancienne phrase.
 */
function marquerCriteresPerimes(liste: CorrectionARelire[]): void {
  for (const [i, c] of liste.entries()) {
    if (c.demandeePar !== "porte" || !/^B\d{2}/.test(c.probleme)) continue;
    const { phrase: _perimee, ...reste } = c;
    liste[i] = {
      ...reste,
      attendu: `${PREFIXE_PERIME}${c.attendu}`,
      ...(c.motif !== undefined ? { motif: `${PREFIXE_PERIME}${c.motif}` } : {}),
    };
  }
}

/** Le texte déposé n'est-il plus celui que la porte a jugé ? (balises de liens morts à part) */
function texteChange(
  juge: ArticleRedige,
  depose: ArticleRedige,
  morts: ReadonlyArray<string>,
): boolean {
  const lu = (a: ArticleRedige) => {
    const { directAnswer, bodyHtml, faq } = retirerLiensMorts(a, new Set(morts)).article;
    return JSON.stringify([directAnswer, bodyHtml, faq.map((f) => [f.question, f.answer])]);
  };
  return lu(juge) !== lu(depose);
}

/** Critères de la porte qui ne sont pas « ok » : listés, jamais comptés comme réussis. */
function noterCriteres(liste: CorrectionARelire[], sortie: SortiePorte): void {
  for (const c of sortie.criteres) {
    if (c.etat === "ok" || !estCritereBloquant(c.id)) continue;
    const etatLu = c.etat === "echec" ? "en échec" : "non évalué";
    const deja = liste.some(
      (a) => a.section === sectionDePorte(c.section ?? "global") && a.probleme.startsWith(c.id),
    );
    if (deja) continue;
    noter(
      liste,
      {
        section: sectionDePorte(c.section ?? "global"),
        probleme: `${c.id} : ${c.raison}`.slice(0, 300),
        attendu: `Critère ${etatLu} : à vérifier avant toute publication`,
      },
      "porte",
      c.etat === "non_evalue" || estCritereFond(c.id),
      {
        critere: c.id,
        motif: c.raison || `Critère ${etatLu}`,
        ...(c.preuve ? { phrase: c.preuve.slice(0, 500) } : {}),
      },
    );
  }
}

/** La chaîne ne peut plus avancer mais un texte existe : il est déposé tel quel (jamais jeté). */
class DepotEnLEtat extends Error {
  constructor(
    readonly code: CodeRefus,
    readonly raison: string,
    readonly role: LigneRefusChaine["role"],
    readonly dejaEnregistre = false,
    readonly preuve?: string,
    readonly critere?: string,
  ) {
    super(raison);
  }
}

/** Bilan de la collecte, suivi des faits écartés : ce qu'on relit dans la trace d'un essai. */
const traceCollecte = (c: { bilan?: string; detailEcarts?: string }): string =>
  [c.bilan, c.detailEcarts].filter(Boolean).join("\n");

/** Panne d'un port d'écriture (journal, refus, file) : remonte, ne devient jamais un abandon. */
export class PanneEcriture extends Error {
  constructor(readonly origine: unknown) {
    super(
      `Panne d'un port d'écriture de la chaîne : ${origine instanceof Error ? origine.message : "inconnue"}`,
    );
    this.name = "PanneEcriture";
  }
}

/** Rôle qui tourne dans chaque état : son interrupteur est relu avant l'appel. */
const ROLE_DE_ETAT: Partial<Record<EtatContenu, RoleChaine>> = {
  brief: "strateg",
  faits: "collecteur",
  redige: "redacteur",
  critique: "expert",
  verifie: "verificateur",
  edite: "editeur",
};

async function ecrire<T>(f: () => Promise<T>): Promise<T> {
  try {
    return await f();
  } catch (e) {
    throw new PanneEcriture(e);
  }
}

/** Index de section lisible : « 2 », « directAnswer », « faq » ; tout le reste = global. */
/**
 * C44 : un code de refus est du FOND quand il touche (a) la matière, (b) la marque, (c) un fait ou un
 * chiffre sans source, (d) un contenu interdit ou à risque juridique. Tout autre code est de FORME.
 */
const CODES_REFUS_FOND: ReadonlySet<CodeRefus> = new Set<CodeRefus>([
  "pas_de_matiere",
  "dossier_insuffisant",
  "fait_non_source",
  "chiffre_retire",
  "texte_cache",
  "doctrine",
  "plagiat",
]);
function codeRefusEstFond(code: CodeRefus | null | undefined): boolean {
  if (code === undefined || code === null) return false;
  return CODES_REFUS_FOND.has(code) || classerFondForme(code) === "fond";
}

/**
 * C44 : l'expert abandonne pour le FOND dès que la question 3 (chiffre crédible et sourcé) est sous 3,
 * ou qu'un conseil « faire seul » (règle de doctrine) est relevé, quel que soit le code de la question
 * la plus faible. Les autres corrections de l'expert restent des avertissements (voulu).
 */
/** Note sous laquelle q3 abandonne (= NOTE_MIN_REFUS de l'expert ; recopiée : le rôle est mocké dans les tests). */
const NOTE_Q3_MIN_ABANDON = 3;
function abandonFondExpert(critique: ResultatExpert): CodeRefus | null {
  if (critique.verdict === "illisible" || critique.verdict === "ok") return null;
  if (critique.corrections.some((c) => c.probleme === "conseil_faire_seul")) return "doctrine";
  if (critique.notes.q3 < NOTE_Q3_MIN_ABANDON) return "fait_non_source";
  return null;
}

/** Note q3 basse, conseil de faire seul ou abandon de fond : le verdict sévère de l'expert. */
function verdictSevere(critique: ResultatExpert): { code: CodeRefus; raison: string } | null {
  if (critique.verdict === "illisible") return null;
  const fond = abandonFondExpert(critique);
  if (critique.verdict === "abandonner" && codeRefusEstFond(critique.codeRefus)) {
    return { code: critique.codeRefus ?? "autre", raison: "L'expert juge le contenu non sauvable" };
  }
  if (fond !== null) {
    return { code: fond, raison: "Expert : chiffre non crédible ou conseil de faire seul (FOND)" };
  }
  return null;
}

function sectionDePorte(section: string): Correction["section"] {
  const s = section.trim();
  if (/^\d+$/.test(s)) return Number(s);
  if (s === "directAnswer" || s === "faq") return s;
  // « intro » est l'étiquette de la porte pour la réponse directe sous le H1.
  if (s === "intro") return "directAnswer";
  return "global";
}

/** Début qui renvoie à la phrase d'avant : mot de reprise, ou participe (« Vendues au prix… »). */
const REPRISE =
  /^[«"“(\s]*(?:(?:ils?|elles?|cela|ça|ceci|ces?|cet|cette|celui-ci|celle-ci|ceux-ci|celles-ci)(?![\p{L}])|(?:mais|or|donc|ainsi|pourtant|cependant|toutefois|ensuite|puis|enfin|en revanche|par exemple|de plus)(?![\p{L}])|c['’]|\p{L}+(?:ées?|és|us?|ues?|is|ies?) (?:à|au|aux|en|par|sans|avec)(?![\p{L}]))/iu;

/** Première suite de phrases entières et consécutives de `min` à `max` caractères, sans reprise. */
function suiteDePhrases(
  texte: string,
  bouts: ReadonlyArray<number>,
  min: number,
  max: number,
): string | null {
  // Une fin suivie d'une minuscule ou d'un chiffre (« art. 5 ») n'ouvre ni ne ferme une phrase.
  const sures = bouts.filter((b) => /^\s[«"“(\s]*\p{Lu}/u.test(texte.slice(b)));
  const fins = /[.!?…»)"”]$/.test(texte) ? [...sures, texte.length] : sures;
  const suites = [0, ...sures].flatMap((debut) => {
    for (const fin of fins) {
      const suite = texte.slice(debut, fin).trim();
      if (suite.length >= min && suite.length <= max) return [suite];
    }
    return [];
  });
  return suites.find((s) => !REPRISE.test(s)) ?? suites[0] ?? null;
}

/**
 * Meta-description par défaut : la réponse directe, d'au plus 160 caractères (haut de la fourchette
 * `META_LENGTH.metaDescription`, contrôlée par la porte, B11).
 * Coupe à la dernière phrase entière, même sous 140 caractères (la longueur est un défaut léger,
 * une phrase coupée se voit). Si ce résultat fait moins de 110 : `suiteDePhrases`. Si la première phrase dépasse 160 : mot entier, sans mot de liaison
 * ni virgule en fin, puis un point.
 */
export function metaDescriptionDepuis(directAnswer: string): string {
  // Recopié de META_LENGTH : l'orchestrateur est pur (C10).
  const min = 110;
  const max = 160;
  // Les balises ne sont ni comptées ni recopiées dans la méta.
  const texte = directAnswer
    .replace(/<\/?[a-z][^<>]*>/gi, "")
    .replace(/\s+/g, " ")
    .trim();
  const fin = /[.!?…»)"”]$/;
  if (texte.length <= max) return fin.test(texte) || texte.length === 0 ? texte : `${texte}.`;
  // Fin de phrase : ponctuation suivie d'une espace. Ne comptent pas « M. Durand » (abréviations),
  // ni « etc. » ou « … » suivis d'une minuscule.
  const phrase = /(?<!(?<![\p{L}\p{N}])(?:M|MM|Me|Dr|St|cf|ex|p|env))[.!?…]+(?:\s?[»)"”])*(?=\s)/gu;
  const bouts: number[] = [];
  for (const m of texte.matchAll(phrase)) {
    const bout = m.index + m[0].length;
    const enSuspens = /(?:etc\.|…|\.\.\.)$/.test(texte.slice(0, bout));
    if (enSuspens && /^\s\p{Ll}/u.test(texte.slice(bout))) continue;
    bouts.push(bout);
  }
  const derniere = bouts.filter((b) => b <= max).at(-1) ?? 0;
  // Sous le bas de la fourchette (B11) : d'autres phrases entières de la réponse, si elles tiennent.
  if (derniere > 0 && derniere < min) {
    return suiteDePhrases(texte, bouts, min, max) ?? texte.slice(0, derniere);
  }
  if (derniere > 0) return texte.slice(0, derniere);
  // On garde un caractère pour le point ; on lit un caractère de plus pour ne pas couper un mot.
  const tranche = texte.slice(0, max);
  const espace = tranche.lastIndexOf(" ");
  let base = espace > 0 ? tranche.slice(0, espace) : texte.slice(0, max - 1);
  // Jusqu'à point fixe : « parce que la, » perd la virgule, puis « la », « que », « parce ».
  const queue =
    /(?:[\s,;:–—«("“-]+|\s(?:à|a|au|aux|afin|ainsi|alors|après|avant|avec|car|ce|ces|cet|cette|chaque|chez|comme|d[’']une?|dans|de|depuis|des|donc|dont|du|en|entre|et|jusqu[’']au?x?|la|le|les|leur|leurs|lorsque|mais|moins|mon|ma|mes|ne|ni|nos|notre|où|ou|par|parce|pendant|plus|pour|puis|quand|que|qui|sa|sans|se|selon|ses|si|soit|son|sous|sur|ta|tes|ton|très|un|une|vers|vos|votre))$/iu;
  while (queue.test(base)) base = base.replace(queue, "");
  return `${base}.`;
}

/** Corps transmis à la porte : réponse directe, corps, FAQ. */
export function corpsPourPorte(a: ArticleRedige): string {
  const faq = a.faq.map((f) => `<h3>${f.question}</h3><p>${f.answer}</p>`).join("");
  return `<p>${a.directAnswer}</p>${a.bodyHtml}${faq ? `<h2>Questions fréquentes</h2>${faq}` : ""}`;
}

/** Marque : « Axion IA » devient « Axion-IA.com » (nœuds texte seulement), sans réécriture payée. */
function articleMarqueNormalisee(a: ArticleRedige): ArticleRedige {
  return {
    ...a,
    directAnswer: normaliserMarque(a.directAnswer),
    bodyHtml: normaliserMarque(a.bodyHtml),
    faq: a.faq.map((f) => ({
      ...f,
      question: normaliserMarque(f.question),
      answer: normaliserMarque(f.answer),
    })),
  };
}

/** Texte de journal d'un constat SEO ; préfixe « seo: » (lu tel quel dans la console). */
const detailSeo = (c: ConstatSeo, suite = ""): string =>
  `seo: ${c.code}${c.section !== null ? ` [${String(c.section)}]` : ""} — ${c.detail}${suite}`;

function sansDoublonCorrections(cs: ReadonlyArray<Correction>): Correction[] {
  const vus = new Set<string>();
  return cs.filter((c) => {
    const cle = `${c.section}|${c.probleme}`;
    if (vus.has(cle)) return false;
    vus.add(cle);
    return true;
  });
}

/** Exemples récents du secteur du besoin ; `undefined` si rien à injecter. Ne lève jamais. */
async function lireExemplesRecents(
  besoin: Besoin,
  ports: PortsChaine,
): Promise<ExemplesRecents | undefined> {
  const secteur = besoin.secteurSlug;
  if (ports.exemplesRecents === undefined || typeof secteur !== "string" || secteur === "") {
    return undefined;
  }
  try {
    const lus = (await ports.exemplesRecents(secteur)) ?? undefined;
    if (lus === undefined || typeof besoin.tacheSujet !== "string") return lus;
    return {
      ...lus,
      tachesDejaUtilisees: lus.tachesDejaUtilisees.filter((t) => t !== besoin.tacheSujet),
    };
  } catch {
    return undefined;
  }
}

/** Connaissances internes, lues UNE fois par contenu. Port absent : `undefined`. Base en panne : dite. */
async function lireConnaissances(
  ports: PortsChaine,
  sujet: string,
  secteur: string | null | undefined,
): Promise<ConnaissancesInternes | undefined> {
  if (ports.connaissances === undefined) return undefined;
  try {
    return await ports.connaissances({ sujet, secteur: secteur || null });
  } catch (e) {
    if (estAnnulationJob(e)) throw e;
    return {
      passages: [],
      mode: "indisponible",
      erreur: e instanceof Error ? e.message : "erreur",
      ficheJourneeIA: "",
    };
  }
}

/** Ce qui manque au dossier : avertissement de forme ; doute si le dossier est vide ou le sujet de loi. */
interface ManqueDeSources {
  readonly avertissement: string;
  readonly dossierVide: boolean;
  readonly reglementaireSansFait: boolean;
}

function noterManqueDeSources(liste: CorrectionARelire[], m: ManqueDeSources | null): void {
  if (m === null) return;
  noter(
    liste,
    { section: "global", probleme: CODE_PEU_DE_SOURCES, attendu: m.avertissement },
    "collecteur",
    false,
    { motif: m.avertissement },
  );
  if (m.dossierVide) {
    const motif =
      "Aucune source retenue : relire toute étude, tout client ou toute obligation affirmés";
    noter(
      liste,
      { section: "global", probleme: CODE_DOSSIER_SANS_SOURCE, attendu: motif },
      "collecteur",
      true,
      { motif },
    );
  }
  if (m.reglementaireSansFait) {
    const motif = "Sujet de loi ou de réglementation sans aucune source retenue : à relire";
    noter(
      liste,
      { section: "global", probleme: CODE_REGLEMENTATION_SANS_SOURCE, attendu: motif },
      "collecteur",
      true,
      { motif },
    );
  }
}

/**
 * Un contenu, du besoin à la file de relecture. Toute erreur du cycle devient une issue (abandon
 * ou attente) ; seule une panne des ports d'écriture (journal, refus, file) remonte. Chaque
 * transition est journalisée.
 */
export async function lancerContenu(besoin: Besoin, ports: PortsChaine): Promise<IssueContenu> {
  exigerChaineAllumee();
  const redepose = await redeposerSecours(besoin.contenuId, ports);
  if (redepose !== null) return redepose;
  const compteur = new CompteurCout();
  const total = () => compteur.totalUsd;
  let reecritures = 0;
  /** Réécritures de FORME seule (corrections non graves) : plafond distinct, jamais un abandon. */
  let reecrituresForme = 0;
  /** Qui a demandé la réécriture en cours : les abandons lui sont imputés. */
  let demandeur: LigneRefusChaine["role"] = "redacteur";
  let etat: EtatContenu = "besoin";
  /** SEO : une seule tentative de correction ; chaque constat n'est journalisé qu'une fois. */
  let seoJournalises = new Set<string>();
  /**
   * Passe SEO SEULE (aucune autre correction en attente) : copie de l'article d'avant la passe et
   * constats appliqués. Tant qu'elle est posée, un défaut SEO ne doit jamais coûter l'article.
   */
  let seoRepli: { article: ArticleRedige; constats: ReadonlyArray<ConstatSeo> } | null = null;
  let seoPasseEnCours = false;
  /** Les corrections de l'expert sont notées comme avertissements : on ne le rappelle pas (payant). */
  let sautCritique = false;
  /** Défauts non graves non appliqués (lot porte) : joints à l'article déposé en relecture. */
  const avertissements: CorrectionARelire[] = [];
  /** C44 : avis « à nuancer » par jet vérifié (repris si un jet antérieur est gardé). */
  const nuancesDe = new WeakMap<ArticleRedige, CorrectionARelire[]>();
  /** Dernière porte appelée (avec le texte qu'elle a jugé), liens morts du dernier vérificateur. */
  let dernierePorte: {
    sortie: SortiePorte;
    article: ArticleRedige;
    metaDescription: string;
    metaTitre?: string;
  } | null = null;
  let liensMortsVus: ReadonlyArray<string> = [];
  let contexte: {
    readonly titre: string;
    readonly metaTitre?: string;
    readonly motCle: string;
    readonly faits: ReadonlyArray<FaitSource>;
    readonly chiffres: (texte: string) => boolean;
  } | null = null;
  const retirerNuances = (perime: (phrase: string) => boolean) => {
    for (let i = avertissements.length - 1; i >= 0; i--) {
      const a = avertissements[i]!;
      if (estAvisANuancer(a) && perime(a.verification?.affirmation ?? ""))
        avertissements.splice(i, 1);
    }
  };
  const retirerAvisDeLiens = (perime: (url: string) => boolean) => {
    for (let i = avertissements.length - 1; i >= 0; i--) {
      const a = avertissements[i]!;
      if (a.probleme === "lien_non_testable" && perime(a.verification?.url ?? "")) {
        avertissements.splice(i, 1);
      }
    }
  };
  /** Contradictions internes : `perimee` dit si l'un des deux passages a disparu du texte. */
  const retirerContradictions = (perimee: (passages: ReadonlyArray<string>) => boolean) => {
    for (let i = avertissements.length - 1; i >= 0; i--) {
      const v = avertissements[i]!.verification;
      if (v?.motif === MOTIF_CONTRADICTION && perimee([v.affirmation ?? "", v.autrePassage ?? ""]))
        avertissements.splice(i, 1);
    }
  };
  /** C44 : un défaut de FOND n'a pas pu être corrigé (plafond de coût) : relecture humaine obligatoire. */
  let fondNonCorrige = false;
  /** C44 : réparation mécanique au plafond : une seule tentative, puis relecture humaine obligatoire. */
  let reparationTentee = false;
  /** C44 : idem pour le vérificateur, possible même si celle du rédacteur a déjà servi. */
  let reparationVerificateurTentee = false;
  /** Mots retirés par les réparations : la borne de 20 % porte sur leur somme. */
  let cumulRetraits: CumulRetraits | undefined;
  /** Retraits seuls après la vérification : critique et vérificateur ne sont pas rappelés (une fois). */
  let sautVerification = false;
  let phrasesRetirees = false;
  /** Par question, les phrases retirées par les réparations : elles seules font juger une section. */
  const amputations: Amputations = new Map();
  /** Phrases confirmées par le vérificateur et leur source. */
  let preuves: ReadonlyArray<PreuveConfirmee> = [];
  /** Dernier argument de `memoriserArticle`, absent quand rien n'est prouvé. */
  const argPreuves = (a: ArticleRedige): [] | [ReadonlyArray<PreuveConfirmee>] => {
    const gardees = preuvesGardees(a, preuves);
    return gardees.length > 0 ? [gardees] : [];
  };
  /** Dernière vérification ciblée : un seul appel par contenu. */
  let verificationCibleeFaite = false;
  /** Correction ciblée : un seul appel par contenu. */
  let correctionTentee = false;
  /** Une phrase corrigée est entrée dans le texte : une personne relit, même confirmée. */
  let phraseCorrigee = false;
  /** Phrases corrigées que la dernière vérification n'a pas encore jugées. */
  let corrigees: ReadonlyArray<PhraseCorrigee> = [];
  /** Phrases fautives remplacées : aucun jet qui en porte une ne peut revenir. */
  const fautives: string[] = [];
  let entreeCourante: EntreeRedaction | null = null;
  /** Article d'avant l'édition tant que ce que l'éditeur a touché n'est pas rejugé. */
  let avantEditionEnAttente: ArticleRedige | null = null;
  /** Notes de la dernière édition (morceaux non gardés) : remplacées à chaque passage. */
  let notesEdition: CorrectionARelire[] = [];

  const aller = async (e: EtatContenu, detail?: string) => {
    // Interrupteur général et interrupteur du rôle relus avant CHAQUE étape payante.
    const role = ROLE_DE_ETAT[e];
    if (role !== undefined) {
      exigerChaineAllumee();
      if (!roleAllume(role)) throw new ChaineEteinteError(`Rôle ${role} éteint`);
    } else if (e === "porte") exigerChaineAllumee();
    etat = e;
    await journal(e, detail);
  };
  const ecrireJournal = (
    e: EtatContenu,
    detail?: string,
    defauts?: ReadonlyArray<DefautVerificateur>,
  ) =>
    ecrire(() =>
      ports.journaliser({
        contenuId: besoin.contenuId,
        etat: e,
        coutUsd: total(),
        parRole: { ...compteur.parRole },
        ...(detail !== undefined ? { detail } : {}),
        ...(defauts !== undefined ? { defauts } : {}),
      }),
    );
  /** Plafonds franchis déjà signalés : un doute (relecture humaine) et une ligne de journal chacun. */
  const budgetSignale = new Set<string>();
  const signalerBudget = async (message: string): Promise<void> => {
    if (budgetSignale.has(message)) return;
    budgetSignale.add(message);
    noter(avertissements, doute("budget_depasse", message), "orchestrateur", true, {
      motif: message,
    });
    await ecrireJournal(etat, `avertissement : ${message}`);
  };
  const signalerDepassements = async (): Promise<void> => {
    for (const message of compteur.avertissements) await signalerBudget(message);
  };
  const journal = async (
    e: EtatContenu,
    detail?: string,
    defauts?: ReadonlyArray<DefautVerificateur>,
  ): Promise<void> => {
    await signalerDepassements();
    await ecrireJournal(e, detail, defauts);
  };
  const refuser = (
    role: LigneRefusChaine["role"],
    code: CodeRefus,
    raison: string,
    preuve?: string,
    critere?: string,
  ): Promise<void> =>
    ecrire(() =>
      ports.enregistrerRefus({
        contenuId: besoin.contenuId,
        role,
        code,
        raison,
        ...(critere !== undefined && critere !== "" ? { critere: critere.slice(0, 120) } : {}),
        ...(preuve !== undefined && preuve !== ""
          ? { preuve: couperTexte(preuve, PREUVE_MAX) }
          : {}),
        tentative: reecritures + reecrituresForme + 1,
        coutUsd: total(),
      }),
    );
  /** Un texte existe : une ligne de refus qui ne s'écrit pas ne le fait jamais perdre ni repayer. */
  const refuserSansPerdre = async (...args: Parameters<typeof refuser>): Promise<void> => {
    try {
      await refuser(...args);
    } catch (e) {
      if (estAnnulationJob(e) || (e instanceof PanneEcriture && estAnnulationJob(e.origine)))
        throw e;
      await journal(
        etat,
        `ligne de refus (${args[1]}) non écrite : ${e instanceof Error ? e.message : String(e)}`,
      ).catch(() => undefined);
    }
  };
  /** Texte déjà porté par un point de reprise (mémorisé ou relu). */
  let articleMemorise: ArticleRedige | null = null;
  /**
   * Mémorise le texte en cours AVANT d'écrire un refus. Une reprise va droit à la porte : elle porte
   * donc un doute disant que les contrôles n'étaient pas terminés. Au mieux : un échec est journalisé.
   */
  const garderLeTexte = async (): Promise<void> => {
    if (articleCourant === null || ports.memoriserArticle === undefined) return;
    // Une phrase corrigée mais pas encore jugée ne survit pas à une coupure.
    const sansElles = sansCorrigees(articleCourant);
    const base = sansElles?.ok ? sansElles.article : articleCourant;
    const sansMorts = retirerLiensMorts(base, new Set(liensMortsVus));
    const gardes = avertissements.filter(aMemoriser);
    noterLiensMorts(gardes, sansMorts.liens);
    noter(
      gardes,
      doute("controles_non_termines", "Relecture automatique interrompue : contrôles à refaire"),
      "orchestrateur",
      true,
    );
    try {
      await ports.memoriserArticle(
        besoin.contenuId,
        sansMorts.article,
        reecritures,
        gardes,
        true,
        ...argPreuves(sansMorts.article),
      );
      articleMemorise = articleCourant;
    } catch (e) {
      if (estAnnulationJob(e)) throw e;
      await journal(
        etat,
        `texte non mémorisé : ${e instanceof Error ? e.message : String(e)}`,
      ).catch(() => undefined);
    }
  };
  /** Pourquoi la réécriture demandée ne peut pas avoir lieu ; `null` : elle peut. */
  const empechementReecriture = (
    corrections: ReadonlyArray<Correction>,
  ): { code: CodeRefus; raison: string } | null => {
    if (corrections.some((c) => !peutSeReecrire(c) && estCorrectionGrave(c, demandeur))) {
      return { code: "autre", raison: "Correction globale : non réécrivable par section" };
    }
    // Un lot purement de forme est envoyé en relecture par le tri (trierCorrections). Seul un lot
    // portant un défaut grave est borné par le plafond de fond.
    if (!estLotDeForme(corrections, demandeur) && reecritures >= MAX_REECRITURES) {
      return { code: "plafond_atteint", raison: "Plafond de réécritures atteint" };
    }
    return null;
  };
  /** Dernier contrôle raté (critère + preuve) : repris par tout refus « plafond atteint ». */
  let dernierControle: { critere: string; preuve: string } | null = null;
  /** C48 : jet gardé au plafond de réécritures sur des défauts de FORME seuls : relecture humaine. */
  let formeAuPlafond = false;
  /** C48 : les jets écrits et les défauts connus de chacun (union des contrôles qui l'ont vu). */
  const jets: Array<{ article: ArticleRedige; defauts: Correction[]; controles: Set<string> }> = [];
  const noterJet = (a: ArticleRedige, defauts: ReadonlyArray<Correction>, controle: string) => {
    let jet = jets.find((j) => j.article === a);
    if (jet === undefined) {
      jet = { article: a, defauts: [], controles: new Set() };
      jets.push(jet);
    }
    jet.controles.add(controle);
    marquerFond(defauts, controle);
    for (const c of defauts) {
      const existant = jet.defauts.find(
        (d) => d.section === c.section && d.probleme === c.probleme,
      );
      if (existant === undefined) jet.defauts.push(c);
      else if (FOND_DE_DEMANDEUR.has(c)) FOND_DE_DEMANDEUR.add(existant);
    }
  };

  // Reprise : un plafond franchi à un passage précédent impose toujours la relecture humaine.
  if (ports.depensesAnterieures !== undefined) {
    try {
      const depenses = await ports.depensesAnterieures();
      let cumul = 0;
      for (const [role, usd] of Object.entries(depenses) as Array<[RoleChaine, number]>) {
        if (role === "alt") continue;
        cumul += usd;
        if (usd > PLAFOND_ROLE_USD[role] + 1e-9) {
          await signalerBudget(avertissementDepassement(role, usd));
        }
      }
      if (cumul > PLAFOND_COUT_CONTENU_USD + 1e-9) {
        await signalerBudget(
          `Budget dépassé aux passages précédents : contenu à ${cumul.toFixed(2)} $ pour un plafond de ${PLAFOND_COUT_CONTENU_USD} $`,
        );
      }
    } catch (e) {
      if (estAnnulationJob(e)) throw e;
      // Registre illisible : un dépassement passé resterait invisible. L'article continue, une personne relit.
      await signalerBudget(
        "Dépenses des passages précédents illisibles : relecture humaine par prudence",
      );
    }
  }

  // LOT 7 : exemples récents du secteur, lus UNE fois par contenu. Port absent, sujet sans secteur
  // ou lecture en échec : aucun exemple, la génération continue comme avant.
  const exemples = await lireExemplesRecents(besoin, ports);

  /** Dernier article écrit (payé) : quoi qu'il arrive, il est déposé. */
  let articleCourant: ArticleRedige | null = null;

  /**
   * Une question de FAQ non prévue est DÉJÀ retirée par le code (`filtrerFaq`) : une note pour la
   * personne qui relit, jamais une réécriture payante ni un refus.
   */
  const sansDejaCorriges = (problemes: ReadonlyArray<Correction>): Correction[] =>
    problemes.filter((c) => {
      if (c.probleme !== "faq_question_inventee") return true;
      noter(avertissements, c, "redacteur", false);
      return false;
    });

  /** Les avis du vérificateur qui portent sur cette phrase (entière, ou un fragment d'elle). */
  const avisDeLaPhrase = (phrase: string): CorrectionARelire[] => {
    const cle = ` ${normaliserTitre(phrase)} `;
    return avertissements.filter((a) => {
      if (!estAvisANuancer(a)) return false;
      return decouperEnPhrases(a.verification?.affirmation ?? "", /(?<=[.!?])\s+/)
        .map(normaliserTitre)
        .some((m) => m !== "" && (` ${m} `.includes(cle) || cle.includes(` ${m} `)));
    });
  };

  /**
   * Correction ciblée, juste après le vérificateur : les phrases à retirer, à nuancer (sensibles) ou au
   * chiffre refusé sont ramenées à leur extrait par UN appel. Rend l'article et les corrections qui
   * restent à traiter par la réparation mécanique. Sautée ou en échec : rien ne change.
   */
  async function corrigerAvantEdition(
    article: ArticleRedige,
    corrections: ReadonlyArray<Correction>,
    entree: EntreeRedaction,
  ): Promise<{ article: ArticleRedige; restantes: ReadonlyArray<Correction> }> {
    const inchange = { article, restantes: corrections };
    // Sans dernière vérification possible, une phrase corrigée serait retirée : appel inutile.
    if (correctionTentee || verificationCibleeFaite || !roleAllume("verificateur")) return inchange;
    // Les nuances que la suite retirerait : sensibles, chiffrées, dites fausses. Les autres restent.
    const nuances = avertissements.filter((a) => {
      const v = a.verification;
      if (!a.probleme.startsWith(`${CODE_A_NUANCER} :`) || !v?.nuance) return false;
      return (
        v.motif === MOTIF_NUANCE_SENSIBLE || !nuanceAGarder(v.affirmation ?? "", v.nuance.remarque)
      );
    });
    // Un chiffre encore refusé est déjà un doute : la réparation du rédacteur n'a pas pu le retirer.
    const chiffreRefuse = avertissements.some((a) => a.probleme.startsWith("chiffre_"));
    if (corrections.length + nuances.length === 0 && !chiffreRefuse) return inchange;
    // Appel déjà fait à un passage précédent (mémoire du job) : jamais un second.
    if (
      ports.relireCorrectionAppelee !== undefined &&
      (await ecrire(() => ports.relireCorrectionAppelee!(besoin.contenuId)))
    ) {
      correctionTentee = true;
      return inchange;
    }
    // Noté juste avant l'envoi : une coupure pendant l'appel ne le fait pas repayer.
    const appel: PortsChaine["appel"] = async (requete) => {
      if (ports.memoriserCorrectionAppelee !== undefined) {
        await ecrire(() => ports.memoriserCorrectionAppelee!(besoin.contenuId));
      }
      return ports.appel(requete);
    };
    const avantAppel = total();
    let r: Awaited<ReturnType<typeof corrigerPhrases>>;
    try {
      const cibles = ciblesACorriger(entree, article, [...corrections, ...nuances]);
      if (cibles.length === 0) return inchange;
      r = await corrigerPhrases(entree, article, cibles, appel, compteur);
      correctionTentee = r.fait || total() > avantAppel;
    } catch (e) {
      if (estAnnulationJob(e) || e instanceof PanneEcriture) throw e;
      correctionTentee = true;
      r = { fait: false, motif: e instanceof Error ? e.message.slice(0, 160) : "erreur" };
    }
    if (!r.fait) {
      await journal("verifie", `avertissement : correction ciblée sautée (${r.motif})`);
      return inchange;
    }
    corrigees = r.corrigees;
    for (const c of r.corrigees) {
      phraseCorrigee = true;
      fautives.push(c.origine);
      await journal(
        "verifie",
        `phrase corrigée, à relire : avant « ${c.origine.slice(0, 280)} », après « ${c.phrase.slice(0, 280)} »`,
      );
    }
    for (const x of r.refus) {
      await journal(
        "verifie",
        `correction ciblée non gardée (${x.motif}) : « ${x.origine.slice(0, 280)} »`,
      );
    }
    if (r.corrigees.length === 0) return inchange;
    // L'avis de la phrase corrigée (même phrase, même place) part avec elle, et seulement si la
    // fautive n'est plus nulle part : la phrase corrigée sera jugée à sa place.
    const parties = r.corrigees.filter((c) => !porteLaPhrase(r.article, c.origine));
    for (let i = avertissements.length - 1; i >= 0; i--) {
      const a = avertissements[i]!;
      if (!estAvisANuancer(a)) continue;
      const cle = normaliserTitre(a.verification?.affirmation ?? "");
      const visee = parties.some(
        (c) =>
          cle === normaliserTitre(c.origine) &&
          (c.corrections.includes(a) || a.section === c.section),
      );
      if (visee) avertissements.splice(i, 1);
    }
    nuancesDe.set(r.article, avertissements.filter(estAvisANuancer));
    noterJet(r.article, [], "verificateur");
    const reglees = new Set(r.corrigees.flatMap((c) => c.corrections));
    return { article: r.article, restantes: corrections.filter((c) => !reglees.has(c)) };
  }

  /** L'article sans les phrases corrigées encore à juger ; `null` : il n'en porte aucune. */
  function sansCorrigees(
    article: ArticleRedige,
    liste: ReadonlyArray<PhraseCorrigee> = corrigees,
  ): ResultatReparationFond | null {
    const presentes = liste.filter((c) => porteLaPhrase(article, c.phrase));
    if (presentes.length === 0 || entreeCourante === null) return null;
    return reparerDefautsDuVerificateur(
      entreeCourante,
      article,
      presentes.map((c) => ({
        section: c.section,
        probleme: `affirmation non confirmée : « ${c.phrase} »`,
        attendu: "Phrase corrigée que la dernière vérification n'a pas confirmée",
        verification: { affirmation: c.phrase, motif: "correction_non_confirmee" },
      })),
      cumulRetraits,
    );
  }

  /** Retire les phrases corrigées non confirmées : retrait mécanique et relecture humaine. */
  async function retirerCorrigees(
    article: ArticleRedige,
    liste: ReadonlyArray<PhraseCorrigee>,
  ): Promise<ArticleRedige> {
    const reparation = sansCorrigees(article, liste);
    return reparation === null ? article : appliquerRetraits(article, reparation);
  }

  /** Suite d'une réparation après l'édition : gardes en doutes, retraits notés, article réparé. */
  async function appliquerRetraits(
    article: ArticleRedige,
    reparation: ResultatReparationFond,
  ): Promise<ArticleRedige> {
    // Retrait impossible : doute et relecture humaine, comme pour toute réparation.
    for (const g of reparation.gardes) {
      const orpheline = g.probleme === PROBLEME_REPRISE_ORPHELINE;
      const motif = orpheline
        ? g.motif
        : `Affirmation que les sources ne confirment pas (non retirée : ${g.motif})`;
      noter(
        avertissements,
        { section: g.section, probleme: g.probleme, attendu: motif },
        "verificateur",
        true,
        {
          motif,
          ...(orpheline ? {} : { critere: "B02" }),
          ...(g.phrase !== undefined ? { phrase: g.phrase } : {}),
        },
      );
      fondNonCorrige = true;
    }
    if (!reparation.ok) {
      await journal("edite", `réparation sans appel impossible : ${reparation.raison}`);
      return article;
    }
    cumulRetraits = reparation.cumul;
    phrasesRetirees = true;
    noterAmputations(amputations, article, reparation.article);
    for (const r of reparation.retraits) {
      const geste = r.nature === "phrase" ? "phrase retirée" : "lien retiré, texte gardé";
      const detail = `${geste} (${r.motif}) : « ${r.texte.slice(0, 280)} »`;
      await journal("edite", `réparation sans appel, section ${String(r.section)} : ${detail}`);
      avertissements.push({
        section: r.section,
        probleme: "phrase_retiree",
        attendu: detail,
        demandeePar: "verificateur",
      });
    }
    for (const c of reparation.problemes.filter((p) => estCorrectionGrave(p))) {
      noter(avertissements, c, "redacteur", true);
      fondNonCorrige = true;
    }
    return reparation.article;
  }

  /**
   * Suite d'une dernière vérification : une phrase ANCIENNE encore douteuse. Reprochée « à
   * nuancer » : retirée par la réparation existante (borne de mots commune), à défaut doute. Jamais
   * reprochée par le vérificateur complet : gardée, simple note. Ligne de tableau d'hypothèses :
   * jamais retirée.
   */
  async function traiterAnciennes(
    article: ArticleRedige,
    doutes: ReadonlyArray<Correction>,
    entree: EntreeRedaction,
  ): Promise<ArticleRedige> {
    const aRetirer: Array<{ correction: Correction; avis: CorrectionARelire }> = [];
    for (const d of doutes) {
      const phrase = d.verification?.affirmation ?? "";
      const avis = avisDeLaPhrase(phrase);
      const reproche = avis.find((a) => a.probleme.startsWith(`${CODE_A_NUANCER} :`));
      // Phrase sur le calcul de sa section : pas un fait à sourcer, elle reste (simple note).
      const remarque = reproche?.verification?.nuance?.remarque;
      const surExemple =
        (!remarque || neDitQueLAbsenceDeSource(remarque)) &&
        phraseSurLExemple(
          article.bodyHtml,
          phrase,
          entree.faits.map((f) => f.editeur),
        );
      // Seulement « à nuancer », sans chiffre ni obligation, et pas dite fausse : elle reste.
      const anodine = reproche !== undefined && nuanceAGarder(phrase, remarque);
      if (reproche === undefined || surExemple || anodine) {
        for (const a of avis) {
          const i = avertissements.indexOf(a);
          if (i < 0 || !estDoute(a)) continue;
          const { nature: _doute, ...note } = a;
          avertissements[i] = note;
          await journal("edite", `avertissement : phrase gardée, à vérifier : « ${phrase} »`);
        }
      } else if (!dansTableauDHypotheses(article, phrase)) {
        aRetirer.push({
          correction: {
            section: d.section,
            probleme: reproche.probleme,
            attendu: reproche.attendu,
            verification: { affirmation: phrase, motif: "a_nuancer" },
          },
          avis: reproche,
        });
      }
    }
    if (aRetirer.length === 0) return article;
    const reparation = reparerDefautsDuVerificateur(
      entree,
      article,
      aRetirer.map((r) => r.correction),
      cumulRetraits,
    );
    const repare = await appliquerRetraits(article, reparation);
    if (!reparation.ok) return article;
    // La phrase partie, son avis part avec elle.
    const reste = ` ${normaliserTitre(corpsPourPorte(repare).replace(/<[^>]*>/g, " "))} `;
    for (const { correction, avis } of aRetirer) {
      const i = avertissements.indexOf(avis);
      const phrase = normaliserTitre(correction.verification?.affirmation ?? "");
      if (i >= 0 && !reste.includes(` ${phrase} `)) avertissements.splice(i, 1);
    }
    return repare;
  }

  /**
   * Rejuge ce que l'éditeur a touché. Succès : les avis des phrases validées ou disparues sont levés ;
   * une phrase neuve douteuse rend sa place au bloc d'origine, une phrase ancienne suit
   * `traiterAnciennes`, le reste devient un doute. Sinon : tous les avis restent. Rend l'article.
   */
  async function verifierApresEdition(
    avant: ArticleRedige,
    apres: ArticleRedige,
    entree: EntreeRedaction,
    intertitresDuPlan: ReadonlyArray<string>,
  ): Promise<ArticleRedige> {
    const { faits } = entree;
    const origine = articleMarqueNormalisee(avant);
    /** Phrases corrigées avant l'édition : jugées ici, chacune avec le reproche d'origine. */
    const aJuger = corrigees.filter((c) => porteLaPhrase(apres, c.phrase));
    const { cibles, neuves, suivis } = ciblesApresEdition(
      origine,
      apres,
      avertissements.filter(estAvisANuancer),
      faits,
      intertitresDuPlan,
    );
    const corrigee = new Set(aJuger.map((c) => normaliserTitre(c.phrase)));
    const aVerifier = [
      ...cibles.filter((c) => !corrigee.has(normaliserTitre(c.phrase))),
      ...aJuger.map((c) => ({ phrase: c.phrase, section: c.section, remarque: c.reproche })),
    ];
    // Phrase ni vérifiable ni sensible : l'avis d'origine suffit, aucun doute de plus.
    const retenus = (doutes: ReadonlyArray<Correction>) =>
      doutes.filter((d) => aSignaler(d.verification?.affirmation ?? ""));
    const ajouterDoutes = (doutes: ReadonlyArray<Correction>) => {
      for (const d of retenus(doutes)) {
        const vise = d.verification?.affirmation;
        if (avertissements.some((a) => estAvisANuancer(a) && a.verification?.affirmation === vise))
          continue;
        noterAvis(avertissements, d);
      }
    };
    const garder = async (motif: string): Promise<ArticleRedige> => {
      ajouterDoutes(neuves.map(douteCible));
      await journal("edite", `avertissement : dernière vérification non faite (${motif})`);
      corrigees = [];
      return retirerCorrigees(apres, aJuger);
    };
    let validees: ReadonlyArray<string> = [];
    let doutes: ReadonlyArray<Correction> = [];
    if (aVerifier.length > 0) {
      if (verificationCibleeFaite) return garder("déjà passée pour ce contenu");
      if (!roleAllume("verificateur")) return garder("rôle éteint");
      if (total() >= PLAFOND_COUT_ARTICLE_USD) return garder("plafond de coût atteint");
      verificationCibleeFaite = true;
      try {
        const juge = await verifierPhrasesCiblees(
          avecReperes({ ...apres, faits }, [...sujetDe(entree), ...texteDeLArticle(apres)]),
          aVerifier,
          ports.appel,
          compteur,
          (p) => (preuves = [...preuves, p]),
        );
        validees = juge.validees;
        // Une phrase corrigée douteuse est retirée plus bas : elle ne passe pas par les doutes.
        doutes = juge.doutes.filter(
          (d) => !corrigee.has(normaliserTitre(d.verification?.affirmation ?? "")),
        );
      } catch (e) {
        if (estAnnulationJob(e)) throw e;
        return garder(e instanceof Error ? e.message.slice(0, 160) : "erreur");
      }
    }
    const bonnes = new Set(validees.map(normaliserTitre));
    const phraseDe = (d: Correction) => d.verification?.affirmation ?? "";
    const nouvelles = new Set(neuves.map((c) => normaliserTitre(c.phrase)));
    const estNeuve = (d: Correction) => nouvelles.has(normaliserTitre(phraseDe(d)));
    // Phrase neuve douteuse : le bloc d'origine revient.
    const retour = retablirBlocs(origine, apres, doutes.filter(estNeuve).map(phraseDe));
    let article = retour.article;
    const revenues = new Set(retour.retablies.map(normaliserTitre));
    const revenu = (a: Correction) => {
      // UNE phrase de l'affirmation revenue suffit : les autres peuvent être dans un autre bloc.
      const visees = phrases(a.verification?.affirmation ?? "")
        .map(normaliserTitre)
        .filter(Boolean);
      return retour.retablis.some((t) => visees.some((v) => normaliserTitre(t).includes(v)));
    };
    const leves = new Set(
      suivis
        .filter((s) => s.requises.every((r) => bonnes.has(r)) && !revenu(s.avis))
        .map((s) => s.avis),
    );
    for (let i = avertissements.length - 1; i >= 0; i--) {
      if (leves.has(avertissements[i]!)) avertissements.splice(i, 1);
    }
    for (const t of retour.retablis) {
      await journal(
        "edite",
        `avertissement : phrase de l'éditeur non confirmée, texte d'origine repris : « ${t.slice(0, 280)} »`,
      );
    }
    const anciennes = doutes.filter((d) => !estNeuve(d));
    // Sans avis d'origine, rien ne porte déjà la phrase : le doute est posé comme avant.
    const orphelines = anciennes.filter((d) => avisDeLaPhrase(phraseDe(d)).length === 0);
    article = await traiterAnciennes(article, anciennes, entree);
    ajouterDoutes([
      ...doutes.filter((d) => estNeuve(d) && !revenues.has(normaliserTitre(phraseDe(d)))),
      ...orphelines,
    ]);
    corrigees = [];
    article = await retirerCorrigees(
      article,
      aJuger.filter((c) => !bonnes.has(normaliserTitre(c.phrase))),
    );
    nuancesDe.set(article, avertissements.filter(estAvisANuancer));
    if (aVerifier.length > 0) {
      await journal(
        "edite",
        `dernière vérification : ${validees.length} phrase(s) confirmée(s), ${retenus(doutes).length} à relire`,
      );
    }
    return article;
  }

  /** Questions à qui une réparation a retiré une phrase, et auxquelles rien ne répond plus. */
  const questionsVidees = (article: ArticleRedige): QuestionSansReponse[] =>
    questionsVideesParRetrait(article, amputations);

  const noterSansReponse = (c: QuestionSansReponse) => {
    const motif = `Question restée sans réponse après les réparations : « ${c.question.slice(0, 200)} »`;
    if (avertissements.some((a) => a.attendu === motif)) return;
    noter(
      avertissements,
      {
        section: c.lieu === "h2" ? c.rang : "faq",
        probleme: "question_sans_reponse",
        attendu: motif,
      },
      "orchestrateur",
      true,
      { motif },
    );
  };

  /**
   * Après toutes les réparations : la correction ciblée d'abord (un seul appel par contenu, plafonds
   * inchangés), sinon retrait si le minimum de H2 ou de questions reste tenu, sinon doute.
   */
  async function traiterQuestionsSansReponse(
    article: ArticleRedige,
    entree: EntreeRedaction,
    gabarit: Gabarit,
    intertitresDuPlan: ReadonlyArray<string>,
  ): Promise<ArticleRedige> {
    let cas = questionsVidees(article);
    if (cas.length === 0) return article;
    const aCorriger = cas.flatMap((c) =>
      c.phrase === null
        ? []
        : [
            {
              section: c.lieu === "h2" ? c.rang : ("faq" as const),
              probleme: "question_sans_reponse",
              attendu: `Répondre à « ${c.question.slice(0, 200)} »`,
              verification: { affirmation: c.phrase, motif: "question_sans_reponse" },
            },
          ],
    );
    let courant = article;
    if (aCorriger.length > 0) {
      const r = await corrigerAvantEdition(courant, aCorriger, entree);
      if (r.article !== courant) {
        courant = await verifierApresEdition(r.article, r.article, entree, intertitresDuPlan);
        cas = questionsVidees(courant);
      }
    }
    const r = retirerSansReponse(courant, cas, {
      h2Min: GABARITS_REGLES[gabarit].h2Min,
      faqMin: gabarit === "faq" ? FAQ_MIN_APRES_RETRAIT_GABARIT_FAQ : FAQ_MIN_APRES_RETRAIT,
    });
    // Les avis notés par rang de H2 suivent leur section.
    for (let i = avertissements.length - 1; i >= 0; i--) {
      const a = avertissements[i]!;
      const s = a.section;
      if (typeof s !== "number") continue;
      if (r.sectionsRetirees.includes(s)) avertissements.splice(i, 1);
      else {
        const avant = r.sectionsRetirees.filter((x) => x < s).length;
        if (avant > 0) avertissements[i] = { ...a, section: s - avant };
      }
    }
    for (const c of r.retirees) {
      phrasesRetirees = true;
      const detail = `question sans réponse retirée : « ${c.question.slice(0, 280)} »`;
      await journal("edite", `réparation sans appel : ${detail}`);
      avertissements.push({
        section: "global",
        probleme: "phrase_retiree",
        attendu: detail,
        demandeePar: "orchestrateur",
      });
    }
    for (const c of r.gardees) noterSansReponse(c);
    return r.article;
  }

  /** Posé dès que le dossier est établi sous l'objectif de sources. */
  let manqueSources: ManqueDeSources | null = null;

  /** Dernier geste commun : liens morts retirés, texte incomplet signalé, doutes complétés, dépôt. */
  async function finaliser(d: {
    article: ArticleRedige;
    metaDescription: string;
    metaTitre: string | undefined;
    note: number;
    versionPorte: string;
    autreMotif: boolean;
    /** La porte et la chaîne n'ont rien à signaler (les avis notés sont vérifiés ici). */
    sansReserve?: boolean;
    memoriser?: boolean;
    /** Écritures de secours (journal, refus), après la mémorisation du texte et avant le dépôt. */
    avantDepot?: () => Promise<void>;
  }): Promise<IssueContenu> {
    const c = contexte!;
    const sansMorts = retirerLiensMorts(d.article, new Set(liensMortsVus));
    const article = sansMorts.article;
    articleCourant = article;
    noterLiensMorts(avertissements, sansMorts.liens);
    // Issue qui ne passe plus par la porte : rien n'est retiré ici, la question est signalée.
    for (const q of questionsVidees(article)) noterSansReponse(q);
    retirerContradictions((passages) => !passages.every((p) => porteLaPhrase(article, p)));
    noterManqueDeSources(avertissements, manqueSources);
    const prouvees = champSourcesProuvees(article, preuves, liensMortsVus);
    noterSourcesInsuffisantes(avertissements, { article, faits: c.faits, ...prouvees });
    const incomplet = motifIncomplet(article);
    if (incomplet !== null) {
      noter(
        avertissements,
        { section: "global", probleme: "texte_incomplet", attendu: incomplet },
        "orchestrateur",
        true,
        { motif: incomplet },
      );
    }
    const corrections = avertissements.map((a) => completer(a, article, c.chiffres));
    // C44 : un doute ou un avis n'arrête rien mais impose qu'une personne relise.
    const autreMotif = d.autreMotif || corrections.some(estDoute);
    const avis = corrections.some(estAvisANuancer);
    const contenu: ContenuARelire = {
      contenuId: besoin.contenuId,
      titre: c.titre,
      ...(d.metaTitre ? { metaTitre: d.metaTitre } : {}),
      metaDescription: d.metaDescription,
      article,
      faits: c.faits,
      ...prouvees,
      note: d.note,
      versionPorte: d.versionPorte,
      reecrituresFaites: reecritures + reecrituresForme,
      coutUsd: total(),
      // C44 : les avertissements de forme ne forcent plus la relecture humaine.
      relectureObligatoire: autreMotif || avis,
      ...(d.sansReserve === true && !corrections.some(estAvisPourRelecteur)
        ? { sansReserve: true as const }
        : {}),
      ...(avis && !autreMotif ? { motifRelecture: "avis_a_nuancer" as const } : {}),
      ...(corrections.length > 0 ? { correctionsARelire: corrections } : {}),
    };
    // Une reprise relit ce texte et ses doutes au lieu de repayer (et de les perdre).
    if (d.memoriser && ports.memoriserArticle !== undefined) {
      const gardes = corrections.filter(aMemoriser);
      await ecrire(() =>
        ports.memoriserArticle!(
          besoin.contenuId,
          article,
          reecritures,
          gardes,
          true,
          ...argPreuves(article),
        ),
      );
      articleMemorise = article;
    }
    if (d.memoriser && ports.memoriserDepotSecours !== undefined) {
      await ecrire(() => ports.memoriserDepotSecours!(besoin.contenuId, contenu));
    }
    await d.avantDepot?.();
    await ecrire(() => ports.deposerEnRelecture(contenu));
    await journal("a_relire");
    return { issue: "a_relire", contenu };
  }

  async function deposerEnLEtat(e: unknown, courant: ArticleRedige): Promise<IssueContenu> {
    const c = contexte!;
    const arret =
      e instanceof DepotEnLEtat || e instanceof Abandon
        ? e
        : e instanceof PlafondAtteintError
          ? new DepotEnLEtat("plafond_atteint", e.message, e.role ?? "orchestrateur")
          : e instanceof ChaineEteinteError
            ? new DepotEnLEtat("autre", e.message, "orchestrateur", true)
            : new DepotEnLEtat(
                "autre",
                `Erreur inattendue : ${e instanceof Error ? e.message : "inconnue"}`,
                "orchestrateur",
              );
    // Arrêt avant la dernière vérification : une phrase corrigée non jugée est retirée.
    const nonJugees = corrigees;
    corrigees = [];
    let article = articleMarqueNormalisee(await retirerCorrigees(courant, nonJugees));
    // Verdict, note et méta-description ne valent que pour le texte jugé.
    const perimee =
      dernierePorte !== null &&
      texteChange(articleMarqueNormalisee(dernierePorte.article), article, liensMortsVus);
    let metaDescription = perimee ? undefined : dernierePorte?.metaDescription;
    let metaTitre = dernierePorte?.metaTitre ?? c.metaTitre;
    if (metaDescription === undefined) {
      metaDescription = metaDescriptionDepuis(article.directAnswer);
      // Réparation de forme par le code (gratuite), comme avant la porte.
      try {
        const rep = ports.reparerAvantPorte?.({
          titre: c.titre,
          motCle: c.motCle,
          ...(metaTitre ? { metaTitre } : {}),
          metaDescription,
          article,
        });
        if (rep !== undefined && rep.reparations.length > 0) {
          article = rep.article;
          metaDescription = rep.metaDescription;
          metaTitre = rep.metaTitre || undefined;
        }
      } catch (err) {
        if (estAnnulationJob(err)) throw err;
      }
    }
    const sortie = perimee ? undefined : dernierePorte?.sortie;
    if (dernierePorte !== null) noterCriteres(avertissements, dernierePorte.sortie);
    if (perimee) marquerCriteresPerimes(avertissements);
    noter(
      avertissements,
      { section: "global", probleme: `arret_chaine : ${arret.code}`, attendu: arret.raison },
      arret.role,
      true,
      {
        motif: arret.raison,
        ...(sortie === undefined ? { critere: "B16" } : {}),
      },
    );
    const avantDepot = async (): Promise<void> => {
      if (!arret.dejaEnregistre) {
        await refuserSansPerdre(
          arret.role,
          arret.code,
          arret.raison,
          arret.preuve ?? (arret.code === "plafond_atteint" ? dernierControle?.preuve : undefined),
          arret.critere ??
            (arret.code === "plafond_atteint" ? dernierControle?.critere : undefined),
        );
      }
      await journal(etat, `texte déposé en l'état (${arret.code}) : ${arret.raison}`);
    };
    return finaliser({
      avantDepot,
      article,
      metaDescription,
      metaTitre,
      note: sortie !== undefined && noteValide(sortie.note) ? sortie.note : 0,
      versionPorte: sortie?.versionPorte ?? "porte_non_evaluee",
      autreMotif: true,
      memoriser: true,
    });
  }

  try {
    const question = besoin.strateg.besoin?.question ?? "";
    const connaissances = await lireConnaissances(ports, question, besoin.secteurSlug);
    if (connaissances !== undefined) {
      await journal("besoin", ligneJournalConnaissances(connaissances));
    }
    // ── brief ─────────────────────────────────────────────────────────────
    // Reprise : un brief déjà écrit est relu, R2 n'est pas rappelé (pas de second paiement).
    const briefRelu =
      ports.relireBrief !== undefined
        ? await ecrire(() => ports.relireBrief!(besoin.contenuId))
        : null;
    let brief: BriefPret;
    if (briefRelu !== null) {
      etat = "brief";
      await journal("brief", "brief relu (reprise)");
      brief = briefRelu;
    } else {
      await aller("brief");
      const pagesReelles = ports.pagesReelles?.(besoin.strateg.besoin.question) ?? [];
      const resultat = await strategeBrief(
        {
          ...besoin.strateg,
          ...(pagesReelles.length > 0 ? { pagesReelles } : {}),
          urlSite: besoin.strateg.urlSite ?? ports.urlSite,
          ...(ports.hotesSite !== undefined ? { hotesSite: ports.hotesSite } : {}),
          urlCouvrante: ports.urlCouvrante,
          pageProprietaire: ports.pageProprietaire,
          ...(ports.consignes !== undefined ? { consignes: ports.consignes } : {}),
          ...(exemples !== undefined ? { exemples } : {}),
          ...(connaissances !== undefined ? { connaissances } : {}),
        },
        ports.appel,
        compteur,
      );
      if (resultat.verdict === "pas_de_matiere" || resultat.verdict === "pas_d_angle") {
        throw new Abandon(
          resultat.codeRefus,
          resultat.raison,
          "strateg",
          false,
          resultat.diagnostic,
        );
      }
      if (resultat.verdict === "deja_couvert") {
        throw new Abandon(resultat.codeRefus, resultat.raison, "strateg");
      }
      if (resultat.verdict === "intention_hors_article") {
        throw new Abandon(
          resultat.codeRefus,
          resultat.raison,
          "strateg",
          false,
          resultat.diagnostic,
        );
      }
      if (resultat.verdict !== "brief_pret") {
        throw new Abandon(
          "autre",
          `Brief inutilisable : ${resultat.raison}`,
          "strateg",
          false,
          resultat.diagnostic,
        );
      }
      brief = resultat;
      if (ports.memoriserBrief !== undefined) {
        await ecrire(() => ports.memoriserBrief!(besoin.contenuId, resultat));
      }
    }
    const { structure } = brief;
    if (brief.avertissements !== undefined && brief.avertissements.length > 0) {
      await journal("brief", `avertissements SEO du brief : ${brief.avertissements.join(", ")}`);
    }

    // ── faits ─────────────────────────────────────────────────────────────
    // Reprise : relus seulement avec le brief relu (le dossier répond aux questions de CE brief).
    const faitsRelus =
      briefRelu !== null && ports.relireFaits !== undefined
        ? await ecrire(() => ports.relireFaits!(besoin.contenuId))
        : null;
    let faits: ReadonlyArray<FaitSource>;
    /** Règles du dossier relu qui ne prouvent plus rien : un article déjà écrit peut encore les dire. */
    let reglesSorties: ReadonlyArray<FaitSource> = [];
    /** Avertissement de sources du dossier (`null` : objectif tenu). */
    let manque: string | null = null;
    if (faitsRelus !== null) {
      etat = "faits";
      await journal("faits", "faits relus (reprise)");
      // Une règle relue trop tard, ou d'une autre année, ne prouve plus rien : elle sort, le reste demeure.
      faits = faitsRelus.filter(
        (f) =>
          !(estRegle(f.enonce) || estRegle(f.extrait)) || prouveUneRegle(f, ports.maintenant()),
      );
      const gardes = new Set(faits);
      reglesSorties = faitsRelus.filter((f) => !gardes.has(f));
      if (reglesSorties.length > 0)
        await journal(
          "faits",
          `${reglesSorties.length} règle(s) de droit non confirmée(s) retirée(s)`,
        );
      manque = avertissementSources(faits, besoin.sujetSensible, ports.maintenant());
    } else {
      await aller("faits");
      const collecte = await collecterFaits(
        {
          sujet: structure.h1,
          questionsFactuelles: structure.faitsACollecter,
          sujetSensible: besoin.sujetSensible,
          maintenant: ports.maintenant(),
        },
        ports.appel,
        compteur,
      );
      if (collecte.panne !== undefined) {
        // Le bilan des lectures déjà payées va au journal avant l'abandon.
        if (collecte.bilan !== undefined) await journal("faits", traceCollecte(collecte));
        throw new Abandon("panne_api", collecte.panne, "collecteur", false, collecte.diagnostic);
      }
      if (collecte.illisible) {
        throw new Abandon(
          "dossier_insuffisant",
          collecte.raison ?? "Dossier de preuves insuffisant",
          "collecteur",
          false,
          collecte.diagnostic,
        );
      }
      faits = collecte.faits;
      if (collecte.bilan !== undefined) await journal("faits", traceCollecte(collecte));
      if (collecte.verdict !== "dossier_complet") {
        manque =
          avertissementSources(faits, besoin.sujetSensible, ports.maintenant()) ?? collecte.raison;
      }
      if (ports.memoriserFaits !== undefined) {
        await ecrire(() => ports.memoriserFaits!(besoin.contenuId, collecte.faits));
      }
      for (const url of collecte.desaccordsSansPaire ?? []) {
        await journal("faits", `désaccord déclaré sans paire retrouvée : ${url.slice(0, 300)}`);
      }
    }
    if (manque !== null) {
      manqueSources = {
        avertissement: manque,
        dossierVide: faits.length === 0,
        reglementaireSansFait:
          faits.length === 0 && sujetReglementaire(structure.h1, brief.brief.motCle),
      };
      await journal("faits", `avertissement : ${manque}`);
    }
    // Sources en désaccord (faits relus compris) : l'article part en relecture humaine.
    const desaccord = faits.some((f) => f.enonce.startsWith(MARQUE_DESACCORD));
    if (desaccord) {
      fondNonCorrige = true;
      await journal(etat, "sources en désaccord : relecture humaine obligatoire");
    }
    const entreeRedaction: EntreeRedaction = {
      brief: brief.brief,
      structure,
      faits,
      maintenant: ports.maintenant(),
      // Sujet du plan : sa question est le titre commandé.
      ...(besoin.strateg.contextePlan !== undefined && besoin.strateg.besoin?.question
        ? { titreCommande: besoin.strateg.besoin.question }
        : {}),
      ...(ports.consignes !== undefined ? { consignes: ports.consignes } : {}),
      ...(exemples !== undefined ? { exemples } : {}),
      ...(connaissances !== undefined ? { connaissances } : {}),
    };

    entreeCourante = entreeRedaction;
    contexte = {
      titre: structure.h1,
      ...(structure.metaTitre ? { metaTitre: structure.metaTitre } : {}),
      motCle: brief.brief.motCle,
      faits,
      chiffres: (texte) => creerControleChiffres(entreeRedaction)(texte, null, "").length > 0,
    };

    // ── reprise après écriture (R4) : relue seulement avec le brief ET les faits relus ──
    const reprise =
      briefRelu !== null && faitsRelus !== null && ports.relireReprise !== undefined
        ? await ecrire(() => ports.relireReprise!(besoin.contenuId))
        : null;
    // Le verdict mémorisé n'est réutilisé qu'une fois, et jamais s'il demande un report (l'état du
    // plafond ou du coupe-circuit a pu changer depuis).
    let verdictRepris: SortiePorte | null = null;
    let article: ArticleRedige;
    let aCorriger: ReadonlyArray<Correction>;
    let auPorte = false;
    if (reprise !== null) {
      article = reprise.article;
      articleCourant = article;
      articleMemorise = article;
      aCorriger = [];
      reecritures = reprise.reecritures;
      // La vérification n'est pas rejouée : les avis mémorisés avec l'article reviennent.
      // Un dépassement déjà signalé depuis le registre n'est pas ajouté une seconde fois.
      const connus = new Set(avertissements.map(cleDeRelecture));
      avertissements.push(
        ...(reprise.avis ?? []).filter(
          (a) => a.probleme !== "budget_depasse" || !connus.has(cleDeRelecture(a)),
        ),
      );
      nuancesDe.set(article, [...(reprise.avis ?? [])]);
      for (const a of reprise.avis ?? []) {
        const phrase = /^phrase retirée [\s\S]*? : « ([\s\S]*) »$/.exec(a.attendu)?.[1];
        if (a.probleme === "phrase_retiree" && typeof a.section === "number" && phrase)
          noterAmputationDeSection(amputations, article, a.section, phrase);
      }
      preuves = reprise.preuves ?? [];
      if (reprise.autreMotif) fondNonCorrige = true;
      if (reglesSorties.length > 0) {
        noterReglesSorties(avertissements, article, reglesSorties);
        fondNonCorrige = true;
        await journal(
          "redige",
          "règle sortie du dossier après l'écriture : relecture humaine obligatoire",
        );
      }
      auPorte = true;
      etat = "redige";
      await journal("redige", "article relu (reprise)");
      if (
        reprise.verdict !== undefined &&
        actionApresVerdict(reprise.verdict, {
          reecrituresFaites: reecritures + reecrituresForme,
          coutUsd: total(),
        }).action !== "reporter"
      ) {
        verdictRepris = reprise.verdict;
      }
    } else {
      // Plafonds testés AVANT d'écrire : un report ici ne coûte rien.
      if (ports.verifierAvantEcriture !== undefined) {
        const motif = await ecrire(() => ports.verifierAvantEcriture!());
        if (motif !== null) {
          await journal(etat, `reporté avant l'écriture : ${motif}`);
          return { issue: "reporte", coutUsd: total() };
        }
      }
      // ── rédaction, puis boucle critique → vérification → édition → porte ──
      await aller("redige");
      const premiere = await redigerArticle(entreeRedaction, ports.appel, compteur);
      if (premiere.verdict !== "redige") {
        throw new Abandon("autre", premiere.raison, "redacteur", false, premiere.diagnostic);
      }
      article = premiere.article;
      articleCourant = article;
      aCorriger = sansDejaCorriges(premiere.problemes);
      noterJet(article, aCorriger, "redacteur");
      if (article.faq.length === 0 && premiere.bilanFaq !== undefined) {
        const f = premiere.bilanFaq;
        await journal(
          "redige",
          `FAQ vide : ${f.prevues} question(s) prévue(s) au brief, ${f.rendues} rendue(s) par le rédacteur, ${f.reconnues} reconnue(s) (3 au moins exigées)`,
        );
        // Le brief avait de quoi faire une FAQ : un appel court redemande les réponses manquantes.
        if (f.prevues >= FAQ_MINIMUM) {
          let motif: string;
          try {
            const r = await completerFaqManquante(
              entreeRedaction,
              article,
              premiere.faqReconnue ?? [],
              ports.appel,
              compteur,
            );
            article = r.article;
            motif = r.motif;
          } catch (e) {
            if (estAnnulationJob(e) || e instanceof ChaineEteinteError) throw e;
            motif = e instanceof Error ? e.message.slice(0, 160) : "erreur";
          }
          articleCourant = article;
          await journal(
            "redige",
            article.faq.length > 0 ? `FAQ complétée : ${motif}` : `FAQ non complétée : ${motif}`,
          );
        }
        if (article.faq.length === 0)
          noter(
            avertissements,
            {
              section: "faq",
              probleme: "faq_absente",
              attendu: `Aucune question en fin d'article (${f.prevues} prévue(s) au brief) : à compléter à la relecture`,
            },
            "redacteur",
            false,
          );
      }
    }
    demandeur = "redacteur";

    /** Avis de l'expert, confiés à l'éditeur : la forme n'a pas de réécriture payée. */
    let avisExpert: ReadonlyArray<Correction> = [];

    /** Revient à l'article d'avant la passe SEO seule et continue vers la porte (jamais d'abandon). */
    const reculerSeo = async (motif: string): Promise<void> => {
      const repli = seoRepli!;
      article = repli.article;
      articleCourant = article;
      aCorriger = [];
      auPorte = true;
      seoRepli = null;
      seoPasseEnCours = false;
      await journal("edite", `seo: correction annulée, ${motif}`);
      for (const c of repli.constats) {
        const cle = `${c.code}:${String(c.section)}`;
        if (seoJournalises.has(cle)) continue;
        await journal("edite", detailSeo(c, " (non appliquée)"));
        seoJournalises.add(cle);
      }
    };

    for (;;) {
      if (aCorriger.length > 0) {
        // Plafond atteint après une passe SEO seule : l'article d'avant la passe va à la porte.
        if (
          seoRepli !== null &&
          !seoPasseEnCours &&
          (estLotDeForme(aCorriger, demandeur)
            ? reecrituresForme >= MAX_REECRITURES_FORME
            : reecritures >= MAX_REECRITURES) &&
          aCorriger.every(peutSeReecrire)
        ) {
          await reculerSeo("plafond de réécritures atteint");
          continue;
        }
        // Lot porte : un défaut non grave (global, ou plafond atteint) n'abandonne jamais l'article ;
        // il est listé pour la relecture humaine. Les défauts graves gardent le refus.
        const tri = trierCorrections(aCorriger, {
          plafondAtteint: reecritures >= MAX_REECRITURES,
          plafondFormeAtteint: reecrituresForme >= MAX_REECRITURES_FORME,
          demandeur,
          ctaSeulementIntro: ctaSeulementDansIntroduction(article),
        });
        if (tri.aRelire.length > 0) {
          for (const c of tri.aRelire) noter(avertissements, c, demandeur, false);
          await journal(
            etat,
            `avertissement (relecture humaine) : ${tri.aRelire.map((c) => c.probleme).join(", ")}`,
          );
          aCorriger = tri.aAppliquer;
          if (aCorriger.length === 0) {
            // Rien d'autre à réécrire : un défaut venu d'une autre étape va droit à la porte.
            if (demandeur === "expert") sautCritique = true;
            else if (demandeur !== "redacteur") auPorte = true;
            continue;
          }
        }
        if (total() >= PLAFOND_COUT_ARTICLE_USD) {
          // C44 : plafond de coût atteint : la réécriture est sautée, l'article n'est pas abandonné.
          // Un défaut de FOND non corrigé impose la relecture humaine.
          for (const c of aCorriger) {
            noter(avertissements, c, demandeur, estCorrectionGrave(c, demandeur));
            if (estCorrectionGrave(c, demandeur)) fondNonCorrige = true;
          }
          await journal(
            etat,
            `plafond de coût (${PLAFOND_COUT_ARTICLE_USD} $) : réécriture sautée, à relire : ${aCorriger.map((c) => c.probleme).join(", ")}`,
          );
          aCorriger = [];
          // C44 : jamais `auPorte` quand la demande vient du rédacteur (texte réécrit, critique et
          // vérificateur à passer) ; l'expert saute sa critique une fois, comme à la branche de tri.
          if (demandeur === "expert") sautCritique = true;
          else if (demandeur !== "redacteur") auPorte = true;
          continue;
        }
        // AUD-L33d : sources en désaccord, phrase hors section réécrivable (avant le premier
        // intertitre) : listée pour la relecture humaine, jamais un abandon.
        if (desaccord && demandeur === "verificateur") {
          const horsSection = aCorriger.filter(
            (c) => !peutSeReecrire(c) && estCorrectionGrave(c, demandeur),
          );
          if (horsSection.length > 0) {
            for (const c of horsSection) noter(avertissements, c, demandeur, true);
            await journal(
              etat,
              `sources en désaccord, hors section réécrivable, à relire : ${horsSection.map((c) => codeDeCorrection(c)).join(", ")}`,
            );
            aCorriger = aCorriger.filter((c) => !horsSection.includes(c));
            if (aCorriger.length === 0) {
              article = articleMarqueNormalisee(article);
              articleCourant = article;
              auPorte = true;
              continue;
            }
          }
        }
        // Sources en désaccord : le vérificateur au plafond ne fait jamais perdre l'article.
        if (
          desaccord &&
          demandeur === "verificateur" &&
          reecritures >= MAX_REECRITURES &&
          !estLotDeForme(aCorriger, demandeur)
        ) {
          for (const c of aCorriger) noter(avertissements, c, demandeur, true);
          await journal(
            etat,
            `sources en désaccord, plafond de réécritures atteint, à relire : ${aCorriger.map((c) => codeDeCorrection(c)).join(", ")}`,
          );
          article = articleMarqueNormalisee(article);
          articleCourant = article;
          aCorriger = [];
          auPorte = true;
          continue;
        }
        marquerFond(aCorriger, demandeur);
        dernierControle = critereEtPreuve(aCorriger);
        if (
          !estLotDeForme(aCorriger, demandeur) &&
          reecritures >= MAX_REECRITURES &&
          !aCorriger.some(correctionDeFond)
        ) {
          // C48 : plafond atteint sur de la FORME seule : jamais d'abandon. On garde le meilleur jet
          // (le moins de défauts), défauts notés pour la relecture humaine, jamais publié seul.
          noterJet(article, aCorriger, demandeur);
          // Le jet EN COURS (le dernier réécrit), sauf un jet antérieur noté par exactement les mêmes
          // contrôles avec strictement moins de défauts.
          const courant = jets.find((j) => j.article === article)!;
          let gardee = courant;
          for (const j of jets) {
            if (
              j !== courant &&
              !fautives.some((f) => porteLaPhrase(j.article, f)) &&
              !j.defauts.some(correctionDeFond) &&
              j.controles.size === courant.controles.size &&
              [...j.controles].every((k) => courant.controles.has(k)) &&
              scoreDefauts(j.defauts) < scoreDefauts(gardee.defauts)
            ) {
              gardee = j;
            }
          }
          if (gardee.article !== article) {
            article = gardee.article;
            articleCourant = article;
            retirerNuances(() => true);
            avertissements.push(...(nuancesDe.get(article) ?? []));
          }
          const defauts: ReadonlyArray<Correction> = gardee.defauts;
          for (const c of defauts) noter(avertissements, c, demandeur, false);
          formeAuPlafond = true;
          try {
            await refuser(
              demandeur,
              "plafond_atteint",
              "Plafond de réécritures atteint sur des défauts de forme : meilleur jet gardé en relecture",
              dernierControle.preuve,
              dernierControle.critere,
            );
          } catch (e) {
            if (estAnnulationJob(e) || (e instanceof PanneEcriture && estAnnulationJob(e.origine)))
              throw e;
            await journal(
              etat,
              `ligne de refus (plafond de forme) non écrite : ${e instanceof Error ? e.message : String(e)}`,
            );
          }
          await journal(
            etat,
            `plafond de réécritures atteint, défauts de forme seuls : meilleur jet gardé, à relire : ${defauts.map((c) => codeDeCorrection(c)).join(", ")}`,
          );
          aCorriger = [];
          if (demandeur === "expert") sautCritique = true;
          else if (demandeur !== "redacteur") auPorte = true;
          continue;
        }
        // C44 : plafond atteint avec du FOND : une réparation mécanique (retraits seuls, aucun appel,
        // aucune réécriture comptée) avant l'abandon. Une fois pour le rédacteur, une fois pour le
        // vérificateur ; la borne de mots retirés est commune.
        const parVerificateur = demandeur === "verificateur";
        // Règle de droit ou contradiction seules : correction ciblée puis retrait, sans payer une
        // réécriture complète, sa critique et sa vérification.
        const sansReecriture =
          parVerificateur &&
          !reparationVerificateurTentee &&
          aCorriger.every(
            (c) =>
              estMotifDeRegle(c.verification?.motif) ||
              c.verification?.motif === MOTIF_CONTRADICTION,
          );
        if (
          (parVerificateur
            ? !reparationVerificateurTentee
            : demandeur === "redacteur" && !reparationTentee) &&
          (reecritures >= MAX_REECRITURES || sansReecriture) &&
          aCorriger.some(correctionDeFond)
        ) {
          if (parVerificateur) reparationVerificateurTentee = true;
          else reparationTentee = true;
          if (parVerificateur) {
            const r = await corrigerAvantEdition(article, aCorriger, entreeRedaction);
            article = r.article;
            articleCourant = article;
            aCorriger = r.restantes;
            if (aCorriger.length === 0) {
              // Rien à retirer : la dernière vérification jugera, après l'édition.
              sautVerification = true;
              continue;
            }
          }
          const reparation = (
            parVerificateur ? reparerDefautsDuVerificateur : reparerDefautsDeFond
          )(entreeRedaction, article, aCorriger, cumulRetraits);
          // Ce qui est gardé ou signalé par la réparation est un doute pour la personne qui relit.
          for (const g of reparation.gardes) {
            // Une affirmation du vérificateur gardée : la vraie raison et B02, pas le seul motif
            // technique du non-retrait.
            const affirmation =
              parVerificateur &&
              g.probleme !== "lien_mort" &&
              g.probleme !== PROBLEME_REPRISE_ORPHELINE;
            const motif = affirmation
              ? `Affirmation que les sources ne confirment pas (non retirée : ${g.motif})`
              : g.motif;
            noter(
              avertissements,
              { section: g.section, probleme: g.probleme, attendu: motif },
              demandeur,
              true,
              {
                motif,
                ...(affirmation ? { critere: "B02" } : {}),
                ...(g.phrase !== undefined ? { phrase: g.phrase } : {}),
              },
            );
            fondNonCorrige = true;
          }
          if (!reparation.ok) {
            await journal(etat, `réparation sans appel impossible : ${reparation.raison}`);
            if (sansReecriture) {
              // Déjà notées comme doutes ci-dessus : une personne tranche.
              aCorriger = [];
              sautVerification = true;
              continue;
            }
          } else {
            noterAmputations(amputations, article, reparation.article);
            article = reparation.article;
            articleCourant = article;
            cumulRetraits = reparation.cumul;
            phrasesRetirees = true;
            for (const r of reparation.retraits) {
              const geste = r.nature === "phrase" ? "phrase retirée" : "lien retiré, texte gardé";
              const detail = `${geste} (${r.motif}) : « ${r.texte.slice(0, 280)} »`;
              await journal(
                etat,
                `réparation sans appel, section ${String(r.section)} : ${detail}`,
              );
              avertissements.push({
                section: r.section,
                probleme: "phrase_retiree",
                attendu: detail,
                demandeePar: demandeur,
              });
            }
            noterJet(article, reparation.problemes, "redacteur");
            if (!parVerificateur) {
              aCorriger = reparation.problemes;
              continue;
            }
            // Tout ce qui reste a déjà été confirmé : on va droit à l'édition. Les défauts de forme
            // nés des retraits sont listés pour la relecture, comme au plafond de forme.
            noterJet(article, [], "verificateur");
            for (const c of reparation.problemes) {
              noter(avertissements, c, "redacteur", estCorrectionGrave(c));
              if (estCorrectionGrave(c)) fondNonCorrige = true;
            }
            const texte = JSON.stringify(article);
            retirerAvisDeLiens((url) => !texte.includes(url));
            const lu = normaliserTitre(corpsPourPorte(article).replace(/<[^>]*>/g, " "));
            retirerNuances((phrase) => !lu.includes(normaliserTitre(phrase)));
            aCorriger = [];
            sautVerification = true;
            continue;
          }
        }
        const empechement = empechementReecriture(aCorriger);
        if (empechement !== null) {
          marquerFond(aCorriger, demandeur);
          const { critere, preuve } = critereEtPreuve(aCorriger);
          await garderLeTexte();
          await refuserSansPerdre(demandeur, empechement.code, empechement.raison, preuve, critere);
          for (const c of aCorriger) noter(avertissements, c, demandeur, correctionDeFond(c));
          fondNonCorrige = true;
          await journal(etat, `${empechement.raison} : réécriture sautée, à relire`);
          // La porte a déjà jugé : on ne la repaie pas pour le même texte.
          if (demandeur === "porte") {
            throw new DepotEnLEtat(empechement.code, empechement.raison, demandeur, true);
          }
          aCorriger = [];
          if (demandeur === "expert") sautCritique = true;
          else if (demandeur !== "redacteur") {
            article = articleMarqueNormalisee(article);
            articleCourant = article;
            auPorte = true;
          }
          continue;
        }
        // C48 : chaque renvoi en réécriture laisse une ligne de refus (la porte a déjà écrit les siennes).
        if (demandeur !== "porte") {
          try {
            await refuser(
              demandeur,
              estCodeRefus(codeDeCorrection(aCorriger[0]!))
                ? (codeDeCorrection(aCorriger[0]!) as CodeRefus)
                : "autre",
              `Renvoi en réécriture (${estLotDeForme(aCorriger, demandeur) ? "forme" : "fond"}) : ${aCorriger.map((c) => codeDeCorrection(c)).join(", ")}`.slice(
                0,
                300,
              ),
              dernierControle.preuve,
              dernierControle.critere,
            );
          } catch (e) {
            if (estAnnulationJob(e) || (e instanceof PanneEcriture && estAnnulationJob(e.origine)))
              throw e;
            await journal(
              etat,
              `ligne de refus (renvoi) non écrite : ${e instanceof Error ? e.message : String(e)}`,
            );
          }
        }
        if (estLotDeForme(aCorriger, demandeur)) reecrituresForme += 1;
        else reecritures += 1;
        await aller("redige", `réécriture ${reecritures + reecrituresForme}`);
        sautVerification = false;
        const r = await reecrireSections(
          entreeRedaction,
          article,
          sansDoublonCorrections(aCorriger),
          ports.appel,
          compteur,
        );
        if (r.verdict === "redige" && r.reecrituresRefusees !== undefined) {
          await journal(
            etat,
            `réécriture coupée refusée, ancienne version gardée : ${r.reecrituresRefusees.map((x) => `section ${String(x.section)} (${x.raison})`).join(", ")}`,
          );
        }
        const passeSeo = seoPasseEnCours;
        seoPasseEnCours = false;
        // C37c : une réécriture déclenchée UNIQUEMENT par des défauts non graves qui échoue (illisible, ou
        // un défaut GRAVE nouveau) garde l'article d'avant ; ces défauts vont en relecture humaine.
        const echecSansGrave = reecritureSansGraveEnEchec(r, aCorriger, demandeur);
        if (echecSansGrave && !(passeSeo && seoRepli !== null)) {
          for (const c of aCorriger) noter(avertissements, c, demandeur, false);
          for (const c of gravesPerdus(r)) noter(avertissements, c, demandeur, true);
          await journal(
            etat,
            `avertissement (relecture humaine, article d'avant gardé) : ${aCorriger.map((c) => c.probleme).join(", ")}`,
          );
          aCorriger = [];
          if (demandeur === "expert") sautCritique = true;
          else if (demandeur !== "redacteur") auPorte = true;
          continue;
        }
        if (r.verdict !== "redige") {
          if (passeSeo && seoRepli !== null) {
            await reculerSeo("réécriture en échec");
            continue;
          }
          // La réécriture a échoué : le jet précédent est GARDÉ, les défauts demandés sont listés.
          await garderLeTexte();
          await refuserSansPerdre("redacteur", "autre", r.raison, r.diagnostic);
          marquerFond(aCorriger, demandeur);
          for (const c of aCorriger) noter(avertissements, c, demandeur, correctionDeFond(c));
          fondNonCorrige = true;
          await journal(etat, `réécriture en échec, jet précédent gardé : ${r.raison}`);
          if (demandeur === "porte") {
            throw new DepotEnLEtat("autre", r.raison, "redacteur", true);
          }
          aCorriger = [];
          if (demandeur === "expert") sautCritique = true;
          else if (demandeur !== "redacteur") auPorte = true;
          continue;
        }
        for (const c of r.nonReecrites ?? []) {
          noter(avertissements, c, demandeur, estCorrectionGrave(c, demandeur));
        }
        article = r.article;
        articleCourant = article;
        aCorriger = sansDejaCorriges(r.problemes);
        noterJet(article, aCorriger, "redacteur");
        demandeur = "redacteur";
        // Les problèmes de contrat se corrigent avant tout autre appel : on ne paie pas l'expert
        // pour un texte que le code sait déjà non conforme.
        if (aCorriger.length > 0) {
          if (passeSeo && seoRepli !== null) {
            await reculerSeo("la réécriture a produit un texte non conforme");
            continue;
          }
          continue;
        }
      }

      if (!auPorte) {
        // critique (sautée une fois quand ses corrections non graves sont déjà notées)
        const sauterVerification = sautVerification;
        sautVerification = false;
        const sauterCritique = sautCritique || sauterVerification;
        sautCritique = false;
        if (!sauterCritique) {
          await aller("critique");
          const critique = await critiquerArticle(
            {
              titre: structure.h1,
              lecteur: structure.lecteur,
              secteur: secteurPourCritique(besoin.secteurSlug),
              directAnswer: article.directAnswer,
              bodyHtml: article.bodyHtml,
              faq: article.faq,
              types: structure.planHn.map((p) => p.type),
              gabarit: structure.gabaritCible,
              ...(ports.consignes !== undefined ? { consignes: ports.consignes } : {}),
            },
            ports.appel,
            compteur,
          );
          if (critique.verdict !== "illisible" && critique.notes.q7 !== undefined) {
            await journal("critique", `verdict ${critique.verdict}, q7 ${critique.notes.q7}`);
          }
          if (critique.verdict === "illisible") {
            // C44 : illisible après la relance du rôle : l'article d'avant est gardé, la chose est notée.
            await journal(
              "critique",
              `avertissement : critique illisible, article gardé (${critique.raison})`,
            );
            const raison = `Critique non lue : ${critique.raison}`;
            noter(avertissements, doute("critique_illisible", raison), "expert", true, {
              motif: raison,
            });
          }
          avisExpert = critique.verdict === "reecrire" ? critique.corrections : [];
          // Verdict sévère (abandon, chiffre non crédible, conseil de faire seul) : plus d'abandon.
          // Le texte est gardé, rien n'est réécrit, tout est listé pour la relecture.
          const severe = verdictSevere(critique);
          if (severe !== null) {
            await garderLeTexte();
            await refuserSansPerdre("expert", severe.code, severe.raison);
            fondNonCorrige = true;
            noter(
              avertissements,
              { section: "global", probleme: severe.code, attendu: severe.raison },
              "expert",
              true,
              { motif: severe.raison },
            );
            if (critique.verdict !== "illisible") {
              for (const c of critique.verdict === "ok" ? [] : (critique.corrections ?? [])) {
                noter(avertissements, c, "expert", true);
              }
            }
          } else if (critique.verdict === "abandonner") {
            // C44 : un motif de forme devient un avertissement.
            await journal(
              "critique",
              `avertissement : motif de forme (${critique.codeRefus ?? "autre"}), article gardé`,
            );
          }
          if (
            severe === null &&
            critique.verdict === "reecrire" &&
            critique.q7Seule === true &&
            (reecritures >= MAX_REECRITURES || reecrituresForme >= MAX_REECRITURES_FORME)
          ) {
            // q7 seule cause et plafond atteint : jamais d'abandon pour elle, on continue.
            await journal("critique", "avertissement q7_basse : plafond de réécritures atteint");
          } else if (severe === null && critique.verdict === "reecrire") {
            aCorriger = critique.corrections;
            demandeur = "expert";
            noterJet(article, aCorriger, "expert");
            if (aCorriger.length === 0) {
              // C44 : rien de localisé à réécrire : avertissement, la chaîne continue.
              await journal(
                "critique",
                "avertissement : réécriture demandée sans correction localisée",
              );
            } else continue;
          }
        }

        // vérification des faits
        if (!sauterVerification) {
          await aller("verifie");
          const verif = await verifierFaits(
            {
              directAnswer: article.directAnswer,
              bodyHtml: article.bodyHtml,
              faq: article.faq,
              faits,
              intertitresDuPlan: structure.planHn.map((p) => p.intitule),
              testerLien: ports.testerLien,
              maintenant: ports.maintenant(),
              accepterLiensNonTestables: true,
            },
            ports.appel,
            compteur,
          );
          if (verif.verdict === "illisible") {
            // Les faits n'ont pas été vérifiés : le texte est gardé, et cela se dit.
            const raison = `Faits non vérifiés : ${verif.raison}`;
            await garderLeTexte();
            await refuserSansPerdre("verificateur", "autre", raison, verif.diagnostic);
            fondNonCorrige = true;
            noter(
              avertissements,
              { section: "global", probleme: "fait_non_source", attendu: raison },
              "verificateur",
              true,
              { motif: raison },
            );
          } else {
            // Vérification complète de ce texte : rien n'attend plus d'être rejugé.
            avantEditionEnAttente = null;
            preuves = preuvesDuTableau(verif.tableau);
            // Avis recalculés à chaque passage : un lien parti n'est plus signalé.
            retirerAvisDeLiens(() => true);
            retirerNuances(() => true);
            retirerContradictions(() => true);
            liensMortsVus = verif.liensMorts ?? [];
            for (const c of verif.avertissements ?? []) {
              noterAvis(avertissements, c);
              await journal("verifie", `avertissement : ${c.attendu}`);
            }
            nuancesDe.set(article, avertissements.filter(estAvisANuancer));
            const defauts = defautsVerificateur(verif.corrections);
            if (defauts.length > 0) {
              await journal("verifie", `vérificateur : ${defauts.length} défaut(s)`, defauts);
            }
            if (verif.verdict === "a_corriger") {
              aCorriger = verif.corrections;
              demandeur = "verificateur";
              noterJet(article, aCorriger, "verificateur");
              if (aCorriger.length === 0) {
                // C44 : seul un défaut de FOND (fait sans source…) retient l'article ; sinon avertissement.
                if (codeRefusEstFond(verif.codeRefus)) {
                  const raison = "Vérification en défaut sans correction localisée";
                  await garderLeTexte();
                  await refuserSansPerdre("verificateur", verif.codeRefus ?? "autre", raison);
                  fondNonCorrige = true;
                  noter(
                    avertissements,
                    { section: "global", probleme: "fait_non_source", attendu: raison },
                    "verificateur",
                    true,
                    { motif: raison },
                  );
                } else {
                  await journal(
                    "verifie",
                    "avertissement : vérification en défaut de forme sans correction localisée",
                  );
                }
              } else continue;
            }
          }
        }

        // Phrases à nuancer ou au chiffre refusé : corrigées sur leur extrait, avant l'éditeur.
        if (!sauterVerification) {
          const r = await corrigerAvantEdition(article, [], entreeRedaction);
          article = r.article;
          articleCourant = article;
        }

        // édition de forme
        await aller("edite");
        // La plus ancienne gagne : tout ce qui a changé depuis la dernière vérification compte.
        avantEditionEnAttente ??= article;
        const edition = await editerForme(
          {
            ...entreeRedaction,
            article,
            avis: avisExpert,
            // Les nuances que la correction ciblée n'a pas traitées reviennent à l'éditeur.
            nuances: avertissements.filter(
              (a) =>
                a.probleme.startsWith(`${CODE_A_NUANCER} :`) &&
                a.verification?.nuance &&
                !corrigees.some((c) => c.corrections.includes(a)),
            ),
            ...(corrigees.length > 0 ? { figees: corrigees.map((c) => c.phrase) } : {}),
          },
          ports.appel,
          compteur,
        );
        if (edition.verdict === "illisible") {
          // C44 : édition illisible : on garde l'article d'avant l'édition, noté.
          await journal(
            "edite",
            `avertissement : édition illisible, article gardé (${edition.raison})`,
          );
          const raison = `Édition de forme non lue : ${edition.raison}`;
          noter(avertissements, doute("edition_illisible", raison), "editeur", true, {
            motif: raison,
          });
          // C44 : la marque est normalisée aussi sur l'article gardé (« Axion IA » → « Axion-IA.com »).
          article = articleMarqueNormalisee(article);
          articleCourant = article;
        } else {
          const edite = articleMarqueNormalisee(edition.article);
          const source = article;
          // La fusion garde les phrases corrigées ; si l'une manque, l'édition entière est écartée.
          // De même si l'éditeur fait revenir une phrase fautive, où que ce soit.
          const perdue =
            corrigees.some(
              (c) => porteLaPhrase(source, c.phrase) && !porteLaPhrase(edite, c.phrase),
            ) || fautives.some((f) => porteLaPhrase(edite, f) && !porteLaPhrase(source, f));
          article = perdue ? articleMarqueNormalisee(source) : edite;
          articleCourant = article;
          if (perdue) {
            await journal(
              "edite",
              "avertissement : édition écartée, une phrase corrigée y était défaite",
            );
          }
        }
        // Ce que la correction de forme n'a pas gardé se lit : simples notes, jamais bloquantes.
        for (const n of notesEdition) {
          const i = avertissements.indexOf(n);
          if (i >= 0) avertissements.splice(i, 1);
        }
        notesEdition = [];
        if (edition.verdict !== "illisible") {
          const rejets = [
            ...(edition.motifRejet
              ? [
                  {
                    section: "global" as const,
                    motif: edition.motifRejet,
                    quoi: "Texte corrigé refusé en entier",
                  },
                ]
              : []),
            ...(edition.rejetsPartiels ?? []).map((r) => ({
              ...r,
              quoi: "Correction de forme non gardée en tout ou partie",
            })),
          ];
          for (const r of rejets) {
            const note: CorrectionARelire = {
              section: r.section,
              probleme: r.motif,
              attendu: `${r.quoi} : texte d'origine conservé`,
              demandeePar: "editeur",
            };
            notesEdition.push(note);
            avertissements.push(note);
            await journal(
              "edite",
              `avertissement : ${r.quoi.toLowerCase()} (${r.motif}, section ${String(r.section)})`,
            );
          }
        }
        const renvoi =
          edition.verdict === "illisible"
            ? []
            : [...edition.renvoiR4, ...edition.problemesResiduels];
        // SEO : les corrections rejoignent la MÊME passe de réécriture ; seule une liste vide
        // autorise une correction ciblée de plus (une fois, sous le plafond de réécritures).
        const seo = controlerSeo({
          article,
          motCle: brief.brief.motCle,
          requetesSecondaires: brief.brief.requetesSecondaires ?? [],
          planH2: structure.planHn.map((p) => p.intitule),
          faits,
        });
        const corrSeo = versCorrections(seo);
        // Payant : interrupteur allumé, une seule tentative, et — passe SEO seule — il doit rester
        // une réécriture AU-DELÀ de celle-ci pour qu'une étape suivante puisse en exiger une.
        // C44 : la passe SEO payante est retirée ; les constats à corriger deviennent des avertissements.
        const seoPossible = false as boolean;
        for (const c of corrSeo) {
          if (!avertissements.some((a) => a.section === c.section && a.probleme === c.probleme)) {
            avertissements.push({ ...c, demandeePar: "editeur" });
          }
        }
        // Constats recalculés à chaque passage : ceux qui ont disparu sont oubliés.
        const presents = new Set(seo.map((c) => `${c.code}:${String(c.section)}`));
        seoJournalises = new Set([...seoJournalises].filter((k) => presents.has(k)));
        for (const c of seo) {
          const cle = `${c.code}:${String(c.section)}`;
          if (seoJournalises.has(cle)) continue;
          if (c.niveau === "avertir" || !seoPossible) {
            await journal("edite", detailSeo(c, c.niveau === "corriger" ? " (non appliquée)" : ""));
            seoJournalises.add(cle);
          }
        }
        if (renvoi.length > 0 || seoPossible) {
          if (seoPossible) {
            if (renvoi.length === 0) {
              seoRepli = { article, constats: seo.filter((c) => c.niveau === "corriger") };
              seoPasseEnCours = true;
            }
          }
          aCorriger = [...renvoi, ...(seoPossible ? corrSeo : [])];
          demandeur = "editeur";
          noterJet(article, aCorriger, "editeur");
          continue;
        }
        seoRepli = null;
      }
      // Tout chemin vers la porte passe ici, renvoi de l'éditeur non réécrit compris.
      if (avantEditionEnAttente !== null || corrigees.length > 0) {
        const avant: ArticleRedige = avantEditionEnAttente ?? article;
        avantEditionEnAttente = null;
        const plan = structure.planHn.map((p) => p.intitule);
        const juge = article;
        article = await verifierApresEdition(avant, article, entreeRedaction, plan);
        if (article !== juge) {
          articleCourant = article;
          for (const j of jets) if (j.article === juge) j.article = article;
        }
      }
      auPorte = false;

      {
        const juge = article;
        article = await traiterQuestionsSansReponse(
          article,
          entreeRedaction,
          structure.gabaritCible,
          structure.planHn.map((p) => p.intitule),
        );
        if (article !== juge) {
          articleCourant = article;
          nuancesDe.set(article, avertissements.filter(estAvisANuancer));
        }
      }

      // « Trois cas » suivis de quatre éléments : compté après les retraits, qui changent les listes.
      // Jamais corrigé par le code : un point à lire.
      for (const c of controlerAnnonces(article)) {
        noter(avertissements, c, "orchestrateur", false);
        await journal("edite", `avertissement : ${c.attendu}`);
      }

      // Le même conseil de vérification partout : l'article ne dit plus rien, une personne tranche.
      const conseils = nombreDeConseils(
        [article.directAnswer, article.bodyHtml, ...article.faq.map((f) => f.answer)].join(" "),
      );
      if (conseils > CONSEILS_MAX)
        noter(
          avertissements,
          {
            section: "global",
            probleme: "conseils_de_verification_repetes",
            attendu: `${conseils} règles de droit remplacées par « Vérifiez la règle en vigueur » : à compléter ou à couper avant publication`,
          },
          "orchestrateur",
          true,
        );

      // Liens morts retirés AVANT la mémorisation : une reprise ne les connaîtrait plus.
      const sansMorts = retirerLiensMorts(article, new Set(liensMortsVus));
      if (sansMorts.liens.length > 0) {
        noterLiensMorts(avertissements, sansMorts.liens);
        const avant = article;
        article = sansMorts.article;
        articleCourant = article;
        for (const j of jets) if (j.article === avant) j.article = article;
        nuancesDe.set(article, nuancesDe.get(avant) ?? []);
      }

      // R4 — point de reprise : l'article édité est payé, il survit à un report ou une panne.
      if (ports.memoriserArticle !== undefined) {
        // Un dépassement de l'éditeur doit survivre à une coupure : noté avant la mémorisation.
        await signalerDepassements();
        const avis = avertissements.filter(aMemoriser);
        const autreMotif = fondNonCorrige || phrasesRetirees || formeAuPlafond || phraseCorrigee;
        const prouve = argPreuves(article);
        await ecrire(() =>
          prouve.length > 0
            ? ports.memoriserArticle!(
                besoin.contenuId,
                article,
                reecritures,
                avis,
                autreMotif ? true : undefined,
                ...prouve,
              )
            : autreMotif
              ? ports.memoriserArticle!(besoin.contenuId, article, reecritures, avis, true)
              : avis.length > 0
                ? ports.memoriserArticle!(besoin.contenuId, article, reecritures, avis)
                : ports.memoriserArticle!(besoin.contenuId, article, reecritures),
        );
        articleMemorise = article;
      }

      // ── porte (échec fermé) ───────────────────────────────────────────
      await aller("porte");
      // C40 : la forme est réparée JUSTE AVANT la porte ; la porte juge, et le dépôt garde,
      // exactement ce texte. En cas d'erreur : article inchangé, étape notée, rien n'est perdu.
      let metaTitreFinal: string | undefined = structure.metaTitre || undefined;
      let metaDescriptionFinale = metaDescriptionDepuis(article.directAnswer);
      if (ports.reparerAvantPorte !== undefined) {
        try {
          const rep = ports.reparerAvantPorte({
            titre: structure.h1,
            motCle: brief.brief.motCle,
            ...(metaTitreFinal ? { metaTitre: metaTitreFinal } : {}),
            ...(besoin.strateg.contextePlan?.metaTitreImpose
              ? { metaTitreImpose: besoin.strateg.contextePlan.metaTitreImpose }
              : {}),
            metaDescription: metaDescriptionFinale,
            article,
          });
          if (rep.reparations.length > 0) {
            // La méta-description est tirée de la réponse directe : si celle-ci vient d'être
            // posée, on la retire du texte réparé (même règle qu'avant la porte).
            metaDescriptionFinale =
              rep.article.directAnswer !== article.directAnswer
                ? metaDescriptionDepuis(rep.article.directAnswer)
                : rep.metaDescription;
            // Texte déjà mémorisé : la réparation, gratuite et refaite à la reprise, ne le remémorise pas.
            // Sinon un arrêt au délai effacerait le verdict de la porte, déjà payé.
            const dejaMemorise = articleMemorise === article;
            article = rep.article;
            articleCourant = article;
            if (dejaMemorise) articleMemorise = article;
            metaTitreFinal = rep.metaTitre || undefined;
            await journal("porte", `forme réparée avant la porte : ${rep.reparations.join(", ")}`);
          }
        } catch (e) {
          if (estAnnulationJob(e)) throw e;
          await journal(
            "porte",
            `réparation de forme ignorée (erreur) : ${e instanceof Error ? e.message.slice(0, 160) : "erreur"}`,
          ).catch(() => undefined);
        }
      }
      const entreePorte: EntreePorte = {
        contenuId: besoin.contenuId,
        titre: structure.h1,
        ...(besoin.strateg.contextePlan?.metaTitreImpose
          ? { metaTitreImpose: besoin.strateg.contextePlan.metaTitreImpose }
          : {}),
        ...(metaTitreFinal ? { metaTitreBrief: metaTitreFinal } : {}),
        metaDescription: metaDescriptionFinale,
        ...(pointCleDepuis(article.directAnswer)
          ? { pointCle: pointCleDepuis(article.directAnswer) as string }
          : {}),
        corps: corpsPourPorte(article),
        dossierPreuves: faits.map((f) => ({
          enonce: f.enonce,
          extrait: f.extrait,
          url: f.url,
          editeur: f.editeur ?? "",
          datePublication: f.datePublication,
        })),
        brief: { requetePrincipale: brief.brief.motCle, intention: brief.brief.intention },
        reecrituresFaites: reecritures + reecrituresForme,
      };
      // La porte a un coût (juge, sources) : il compte dans le plafond du contenu, et l'appel
      // n'est pas lancé si le plafond est déjà atteint.
      // Réserve : une valeur de port aberrante (NaN, négative, infinie) retombe sur le défaut.
      const reservePorte =
        typeof ports.coutMaxPorteUsd === "number" &&
        Number.isFinite(ports.coutMaxPorteUsd) &&
        ports.coutMaxPorteUsd >= 0
          ? ports.coutMaxPorteUsd
          : COUT_MAX_PORTE_DEFAUT_USD;
      if (total() + reservePorte > PLAFOND_COUT_ARTICLE_USD) {
        // C44 : le plafond ne fait pas perdre un article écrit ; la porte reste le juge du FOND.
        await journal(
          "porte",
          `plafond de coût (${PLAFOND_COUT_ARTICLE_USD} $) : plus de réécriture, la porte juge`,
        );
      }
      let appelPorte: ResultatAppelPorte;
      if (verdictRepris !== null) {
        appelPorte = { etat: "ok", sortie: verdictRepris };
        verdictRepris = null;
        await journal("porte", "verdict relu (reprise)");
      } else {
        try {
          appelPorte = await ports.appelerPorte(entreePorte);
        } catch (e) {
          if (estAnnulationJob(e)) throw e;
          appelPorte = { etat: "erreur", message: e instanceof Error ? e.message : "erreur" };
        }
      }
      if (typeof appelPorte.coutUsd === "number") compteur.ajouterExterne(appelPorte.coutUsd);
      // Le coût réel de la porte peut dépasser la réserve : le plafond atteint = abandon, quel que
      // soit le verdict (un contenu « publiable » à 3 $ ou plus n'entre pas en relecture).
      if (total() >= PLAFOND_COUT_ARTICLE_USD) {
        await journal(
          "porte",
          "plafond de coût atteint par la porte : verdict gardé, aucune réécriture",
        );
      }
      if (appelPorte.etat !== "ok") {
        await journal("porte", `porte non évaluée : ${appelPorte.message}`);
        throw new DepotEnLEtat(
          "panne_api",
          `Porte qualité non évaluée : ${appelPorte.message}`,
          "porte",
          true,
        );
      }
      const sortie: SortiePorte = appelPorte.sortie;
      dernierePorte = {
        sortie,
        article,
        metaDescription: entreePorte.metaDescription,
        ...(metaTitreFinal ? { metaTitre: metaTitreFinal } : {}),
      };
      if (ports.memoriserVerdict !== undefined) {
        await ecrire(() => ports.memoriserVerdict!(besoin.contenuId, sortie));
      }
      const ctx = {
        contenuId: besoin.contenuId,
        reecrituresFaites: reecritures + reecrituresForme,
        coutUsd: total(),
      };
      const lignesPorte = refusDepuisVerdict(sortie, ctx);
      for (const refus of lignesPorte) {
        try {
          await ports.enregistrerRefus({
            contenuId: refus.contenuId,
            role: "porte",
            code: refus.code,
            raison: refus.raison,
            tentative: refus.tentative,
            coutUsd: refus.coutUsd,
            preuve: refus.preuve,
            versionPorte: refus.versionPorte,
            ...(refus.critere !== undefined ? { critere: refus.critere } : {}),
            ...(refus.section !== undefined ? { section: refus.section } : {}),
          });
        } catch (e) {
          if (estAnnulationJob(e)) throw e;
          await journal(
            "porte",
            `ligne de refus (porte) non écrite : ${e instanceof Error ? e.message : String(e)}`,
          ).catch(() => undefined);
        }
      }
      const action = actionApresVerdict(sortie, {
        reecrituresFaites: reecritures + reecrituresForme,
        coutUsd: total(),
      });
      /** C44 : seuls des critères de FORME en échec : l'article n'est pas retenu pour cela. */
      let formeSeule = false;
      /** Dépose en relecture humaine (seule issue favorable), avertissements non appliqués joints. */
      const deposer = async (): Promise<IssueContenu> => {
        if (!noteValide(sortie.note)) {
          throw new DepotEnLEtat("autre", "Note de la porte illisible", "porte", true);
        }
        const reserveDeLaChaine =
          brief.relectureHumaineObligatoire ||
          fondNonCorrige ||
          phrasesRetirees ||
          formeAuPlafond ||
          phraseCorrigee;
        const autreMotif = reserveDeLaChaine || (!formeSeule && !publicationAutorisee(appelPorte));
        // Ce que la porte n'a pas évalué n'est jamais compté comme réussi.
        if (!formeSeule && !publicationAutorisee(appelPorte)) noterCriteres(avertissements, sortie);
        return finaliser({
          article,
          metaDescription: entreePorte.metaDescription,
          metaTitre: metaTitreFinal,
          note: sortie.note,
          versionPorte: sortie.versionPorte,
          autreMotif,
          sansReserve: !reserveDeLaChaine && porteSansReserve(sortie),
        });
      };
      // Lot porte : défauts non graves (échecs corrigeables seuls, note ≥ 75, plafond de coût tenu).
      // Les seuils 70/75 et les critères durs ou dérogeables restent stricts.
      const tolerables =
        noteValide(sortie.note) &&
        sortie.note >= SEUIL_PUBLICATION_DEPART &&
        total() < PLAFOND_COUT_USD
          ? defautsCorrigeablesSeuls(sortie)
          : null;
      const noterAvertissements = (
        defauts: ReadonlyArray<{ id: string; section?: string | undefined; raison: string }>,
      ) => {
        for (const d of defauts) {
          const section = sectionDePorte(d.section ?? "global");
          if (avertissements.some((a) => a.section === section && a.probleme.startsWith(d.id))) {
            continue;
          }
          noter(
            avertissements,
            {
              section,
              probleme: `${d.id} : ${d.raison}`.slice(0, 300),
              attendu: "Défaut non grave de la porte : à lire par la personne qui relit",
            },
            "porte",
            false,
          );
        }
      };
      if (
        tolerables !== null &&
        action.action === "abandonner" &&
        action.code === "plafond_atteint" &&
        reecritures + reecrituresForme >= MAX_REECRITURES
      ) {
        noterAvertissements(tolerables);
        await journal("porte", "avertissement : plafond de réécritures atteint, à relire");
        return deposer();
      }
      // Sources en désaccord : au plafond, les échecs de la porte sont listés, jamais un abandon.
      if (desaccord && action.action === "abandonner" && action.code === "plafond_atteint") {
        for (const c of sortie.criteres.filter((x) => x.etat === "echec")) {
          noter(
            avertissements,
            {
              section: sectionDePorte(c.section ?? "global"),
              probleme: `${c.id} : ${c.raison}`.slice(0, 300),
              attendu: "Défaut de la porte non corrigé : à lire avant toute publication",
            },
            "porte",
            estCritereBloquant(c.id) && estCritereFond(c.id),
          );
        }
        await journal("porte", "sources en désaccord, plafond atteint : à relire");
        return deposer();
      }
      switch (action.action) {
        case "relecture_humaine":
          return deposer();
        case "publier_apres_avertissements":
          noterAvertissements(
            sortie.criteres.filter(
              (c) => c.etat === "echec" && (action.criteres as readonly string[]).includes(c.id),
            ),
          );
          formeSeule = true;
          await journal(
            "porte",
            `avertissements de forme, FOND sans écart : ${action.criteres.join(", ")}`,
          );
          return deposer();
        case "reporter":
          await journal("porte", "reporté (plafond du jour ou coupe-circuit)");
          return { issue: "reporte", coutUsd: total() };
        case "mettre_en_attente":
          await journal("porte", `critères non évalués : ${action.criteres.join(", ") || "porte"}`);
          throw new DepotEnLEtat(
            "autre",
            `Critères non évalués : ${action.criteres.join(", ") || "note invalide"}`,
            "porte",
            true,
          );
        case "derogation_ou_fusion":
          await journal("porte", `à trancher : ${action.criteres.join(", ")}`);
          throw new DepotEnLEtat(
            "autre",
            `À trancher par une personne : ${action.criteres.join(", ")}`,
            "porte",
            true,
          );
        case "abandonner": {
          // Les lignes de la porte sont déjà écrites : pas de seconde ligne pour la même cause.
          const echecs = sortie.criteres.filter((c) => c.etat === "echec");
          const echec = echecs.find((c) => classerFondForme(c.id) === "fond") ?? echecs[0];
          throw new DepotEnLEtat(
            action.code,
            "La porte qualité refuse ce texte",
            "porte",
            lignesPorte.length > 0 && action.code !== "plafond_atteint",
            action.code === "plafond_atteint"
              ? (
                  echec?.preuve ||
                  echec?.raison ||
                  dernierControle?.preuve ||
                  "verdict de la porte sans détail"
                ).slice(0, 800)
              : undefined,
            action.code === "plafond_atteint"
              ? (echec?.id ?? dernierControle?.critere ?? "porte")
              : undefined,
          );
        }
        case "reecrire": {
          const globales = action.corrections.filter((c) => sectionDePorte(c.section) === "global");
          if (globales.length > 0 && tolerables !== null) {
            // Défaut de page entière non grave : avertissement, jamais un abandon.
            noterAvertissements(
              tolerables.filter((t) =>
                globales.some((g) => t.id === g.critere || t.id.startsWith(g.critere)),
              ),
            );
            const ciblees = action.corrections.filter(
              (c) => sectionDePorte(c.section) !== "global",
            );
            if (ciblees.length === 0) {
              await journal("porte", "avertissement : défaut de page entière, à relire");
              return deposer();
            }
            demandeur = "porte";
            aCorriger = ciblees.map((c) => ({
              section: sectionDePorte(c.section),
              probleme: `${c.critere} : ${c.code}`,
              attendu: "Corriger cette section selon la raison de la porte",
            }));
            continue;
          }
          const sansSection = globales[0];
          if (sansSection) {
            throw new DepotEnLEtat(
              sansSection.code,
              `Section « ${sansSection.section} » non réécrivable`,
              "porte",
              lignesPorte.length > 0,
            );
          }
          demandeur = "porte";
          aCorriger = action.corrections.map((c) => ({
            section: sectionDePorte(c.section),
            probleme: `${c.critere} : ${c.code}`,
            attendu: "Corriger cette section selon la raison de la porte",
          }));
          continue;
        }
      }
    }
  } catch (e) {
    // Annulé ou relancé : ni abandon, ni refus écrit (le brief reste valide, aucune dépense refaite).
    // Délai dépassé : un texte payé pas encore mémorisé est gardé (le port refuse après relance).
    if (
      estAnnulationJob(e) &&
      ports.executionAbandonnee?.() === true &&
      articleCourant !== articleMemorise
    ) {
      await garderLeTexte().catch(() => undefined);
    }
    if (e instanceof PanneEcriture || estAnnulationJob(e)) throw e;
    // Un texte existe : quelle que soit la cause, il est déposé. Aucun appel payant de plus.
    if (articleCourant !== null && contexte !== null) {
      return deposerEnLEtat(e, articleCourant);
    }
    if (e instanceof ChaineEteinteError) {
      // Éteinte avant tout texte : le contenu attend, aucune dépense de plus, aucun abandon.
      await journal(etat, `chaîne éteinte en cours de route : ${e.message}`);
      return { issue: "reporte", coutUsd: total(), detail: e.message };
    }
    const abandon =
      e instanceof Abandon
        ? e
        : e instanceof PlafondAtteintError
          ? new Abandon("plafond_atteint", e.message, e.role ?? "orchestrateur")
          : new Abandon(
              "autre",
              `Erreur inattendue : ${e instanceof Error ? e.message : "inconnue"}`,
              "orchestrateur",
            );
    const etatAtteint = etat;
    // Le plafond de coût est le dernier filet : un total au plafond ou au-delà = abandon motivé.
    if (!abandon.dejaEnregistre) {
      await refuser(
        abandon.role,
        abandon.code,
        abandon.raison,
        abandon.preuve ??
          (abandon.code === "plafond_atteint" ? dernierControle?.preuve : undefined),
        abandon.critere ??
          (abandon.code === "plafond_atteint" ? dernierControle?.critere : undefined),
      );
    }
    await journal("abandonne", `${abandon.code} : ${abandon.raison}`);
    return {
      issue: "abandonne",
      code: abandon.code,
      raison: abandon.raison,
      etatAtteint,
      coutUsd: total(),
    };
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Voie dépôt (L5) : un article déjà rédigé par un humain, hors application
// ─────────────────────────────────────────────────────────────────────────────

/** Décision du propriétaire (Q5, tranchée : OUI) : R4 peut réécrire un article déposé. */
export const REECRITURE_DEPOT_AUTORISEE_DEFAUT = true;

/** Au plus ce nombre de questions factuelles est transmis à R3 sur la voie dépôt. */
export const QUESTIONS_DEPOT_MAX = 15;
const SOURCES_DEPOT_MAX = 5;
const AFFIRMATIONS_DEPOT_MAX = 10;
const LONGUEUR_AFFIRMATION_MAX = 300;

/** Brief SEO (type repris de `EntreeRedaction`) : un import hors du dossier est interdit par la garde de pureté. */
type Brief = EntreeRedaction["brief"];

export interface ArticleDepose {
  readonly contenuId: string;
  /** Question du plan (imposée) : sert de H1 et de sujet à R3. */
  readonly titre: string;
  /** Réponse directe, corps HTML et FAQ tirés de la sortie du dépôt. */
  readonly article: ArticleRedige;
  /** Sources que l'auteur déclare : R3 les relit, il ne les croit pas sur parole. */
  readonly sourcesDeclarees: ReadonlyArray<{ readonly url: string; readonly titre: string }>;
  /** Reconstituée : planHn depuis les H2, liensInternes depuis les liens /fr/ présents. */
  readonly structure: StructureBrief;
  readonly sujetSensible: boolean;
  /** Secteur du sujet, quand il est connu (connaissances internes). */
  readonly secteurSlug?: string;
  /**
   * R4 peut-il réécrire des sections d'un texte humain ? Défaut : oui (Q5). Quand c'est faux, R4
   * n'est jamais appelé et les corrections sortent en `a_relire`, listées, sans être appliquées.
   */
  readonly reecritureAutorisee?: boolean;
  /** Requête principale du plan (défaut : le titre) : transmise à la porte. */
  readonly motCle?: string;
  /** Brief reconstitué par l'appelant ; à défaut, un brief minimal est déduit de la structure. */
  readonly brief?: Brief;
}

/** Texte brut d'un fragment HTML : balises retirées, espaces compactés. */
function texteBrut(html: string): string {
  return html
    .replace(/<[^>]*>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Questions factuelles de R3 sur la voie dépôt : d'abord relire les sources déclarées, puis
 * vérifier chaque phrase CHIFFRÉE du texte. Pure et bornée (15 au plus). Aucun fait n'est inventé
 * ici : ce sont des consignes de recherche, R3 ne retient que ce qu'il lit lui-même.
 */
export function questionsFactuellesDepot(d: ArticleDepose): string[] {
  const sources = d.sourcesDeclarees
    .slice(0, SOURCES_DEPOT_MAX)
    .map(
      (s) =>
        `Relire la source déclarée par l'auteur « ${s.titre} » (${s.url}) et en tirer les faits utiles à l'article`,
    );
  const texte = [d.article.directAnswer, texteBrut(d.article.bodyHtml)]
    .concat(d.article.faq.map((f) => f.answer))
    .join(" ");
  const vues = new Set<string>();
  const affirmations: string[] = [];
  for (const brute of decouperEnPhrases(texte, /(?<=[.!?])\s+/)) {
    const phrase = texteBrut(brute).slice(0, LONGUEUR_AFFIRMATION_MAX);
    if (!/\d/.test(phrase) || vues.has(phrase)) continue;
    vues.add(phrase);
    affirmations.push(`Trouver une source primaire datée pour : ${phrase}`);
    if (affirmations.length >= AFFIRMATIONS_DEPOT_MAX) break;
  }
  const questions = [...sources, ...affirmations, ...d.structure.faitsACollecter].slice(
    0,
    QUESTIONS_DEPOT_MAX,
  );
  return questions.length > 0 ? questions : [`Quels faits sourcés étayent « ${d.titre} » ?`];
}

/** Brief minimal pour R4 / R7 et la porte quand l'appelant n'en fournit pas. */
function briefDepuis(d: ArticleDepose, urlSite: string): Brief {
  const motCle = d.motCle ?? d.titre;
  return {
    motCle,
    intention:
      d.structure.intention === "commercial_investigation"
        ? "comparaison"
        : d.structure.intention === "transactional"
          ? "decision"
          : "information",
    requetesSecondaires: [],
    champSemantique: [],
    entites: [],
    questions: [],
    urlCible: `${urlSite}/fr`,
    cluster: motCle,
    type: "neuf",
  };
}

/**
 * Voie dépôt : relit un article déjà écrit par un humain. R2 n'est JAMAIS lancé (l'auteur est la
 * matière : `pas_de_matiere` ne s'applique pas). Ordre : R3 (dossier depuis les sources déclarées
 * et les affirmations chiffrées), R5, R6, R7, porte ; R4 réécrit par section, deux fois au plus,
 * seulement si `reecritureAutorisee` ; sinon les corrections sortent en `a_relire`, listées dans
 * `correctionsARelire`, sans être appliquées. Même plafond (3 $), même échec fermé de la porte,
 * mêmes interrupteurs que `lancerContenu`. Ne publie jamais. Les issues non favorables sont des
 * issues, pas des suppressions : l'appelant (L6) laisse l'article humain en relecture.
 */
export async function lancerRelecture(d: ArticleDepose, ports: PortsChaine): Promise<IssueContenu> {
  exigerChaineAllumee();
  const redepose = await redeposerSecours(d.contenuId, ports);
  if (redepose !== null) return redepose;
  const compteur = new CompteurCout();
  const total = () => compteur.totalUsd;
  const reecritureAutorisee = d.reecritureAutorisee ?? REECRITURE_DEPOT_AUTORISEE_DEFAUT;
  let reecritures = 0;
  /** Réécritures de FORME seule (corrections non graves) : plafond distinct, jamais un abandon. */
  let reecrituresForme = 0;
  let demandeur: LigneRefusChaine["role"] = "redacteur";
  let etat: EtatContenu = "besoin";
  const signalees: CorrectionARelire[] = [];
  /** Avis « à nuancer » de la dernière vérification (recalculés à chaque passage). */
  let nuancesSignalees: CorrectionARelire[] = [];
  /** Corrections SEO du dernier passage seulement (recalculées à chaque passage). */
  let seoSignalees: CorrectionARelire[] = [];
  let seoJournalises = new Set<string>();

  const ecrireJournal = (e: EtatContenu, detail?: string) =>
    ecrire(() =>
      ports.journaliser({
        contenuId: d.contenuId,
        etat: e,
        coutUsd: total(),
        parRole: { ...compteur.parRole },
        ...(detail !== undefined ? { detail } : {}),
      }),
    );
  /** Plafonds franchis déjà signalés : un doute (relecture humaine) et une ligne de journal chacun. */
  const budgetSignale = new Set<string>();
  const signalerBudget = async (message: string): Promise<void> => {
    if (budgetSignale.has(message)) return;
    budgetSignale.add(message);
    noter(signalees, doute("budget_depasse", message), "orchestrateur", true, { motif: message });
    await ecrireJournal(etat, `avertissement : ${message}`);
  };
  const signalerDepassements = async (): Promise<void> => {
    for (const message of compteur.avertissements) await signalerBudget(message);
  };
  const journal = async (e: EtatContenu, detail?: string): Promise<void> => {
    await signalerDepassements();
    await ecrireJournal(e, detail);
  };
  const aller = async (e: EtatContenu, detail?: string) => {
    const role = ROLE_DE_ETAT[e];
    if (role !== undefined) {
      exigerChaineAllumee();
      if (!roleAllume(role)) throw new ChaineEteinteError(`Rôle ${role} éteint`);
    } else if (e === "porte") exigerChaineAllumee();
    etat = e;
    await journal(e, detail);
  };
  // Voie dépôt : le texte existe toujours, une ligne de refus qui ne s'écrit pas ne coûte rien.
  const refuser = async (
    role: LigneRefusChaine["role"],
    code: CodeRefus,
    raison: string,
    preuve?: string,
    critere?: string,
  ): Promise<void> => {
    try {
      await ports.enregistrerRefus({
        contenuId: d.contenuId,
        role,
        code,
        raison,
        ...(critere !== undefined && critere !== "" ? { critere: critere.slice(0, 120) } : {}),
        ...(preuve !== undefined && preuve !== ""
          ? { preuve: couperTexte(preuve, PREUVE_MAX) }
          : {}),
        tentative: reecritures + reecrituresForme + 1,
        coutUsd: total(),
      });
    } catch (e) {
      if (estAnnulationJob(e)) throw e;
      await journal(
        etat,
        `ligne de refus (${code}) non écrite : ${e instanceof Error ? e.message : String(e)}`,
      ).catch(() => undefined);
    }
  };
  const empechementReecriture = (
    corrections: ReadonlyArray<Correction>,
  ): { code: CodeRefus; raison: string } | null => {
    if (corrections.some((c) => !peutSeReecrire(c) && estCorrectionGrave(c, demandeur))) {
      return { code: "autre", raison: "Correction globale : non réécrivable par section" };
    }
    if (!estLotDeForme(corrections, demandeur) && reecritures >= MAX_REECRITURES) {
      return { code: "plafond_atteint", raison: "Plafond de réécritures atteint" };
    }
    return null;
  };
  /** Le texte existe dès le départ (celui de l'auteur) : il est toujours rendu à la relecture. */
  let articleCourant: ArticleRedige = d.article;
  let faitsConnus: ReadonlyArray<FaitSource> = [];
  let manqueSources: ManqueDeSources | null = null;
  /** Phrases confirmées par le vérificateur et leur source. */
  let preuves: ReadonlyArray<PreuveConfirmee> = [];
  let liensMortsVus: ReadonlyArray<string> = [];
  /** Dernier verdict de la porte, avec le texte qu'elle a jugé. */
  let sortieConnue: { sortie: SortiePorte; article: ArticleRedige } | null = null;

  /** Dernier geste commun : liens morts retirés, texte incomplet signalé, doutes complétés, dépôt. */
  async function finaliser(
    note: number,
    versionPorte: string,
    avantDepot?: () => Promise<void>,
  ): Promise<IssueContenu> {
    const sansMorts = retirerLiensMorts(articleCourant, new Set(liensMortsVus));
    const article = sansMorts.article;
    noterLiensMorts(signalees, sansMorts.liens);
    noterManqueDeSources(signalees, manqueSources);
    const incomplet = motifIncomplet(article);
    if (incomplet !== null) {
      noter(
        signalees,
        { section: "global", probleme: "texte_incomplet", attendu: incomplet },
        "orchestrateur",
        true,
        { motif: incomplet },
      );
    }
    const prouvees = champSourcesProuvees(article, preuves, liensMortsVus);
    noterSourcesInsuffisantes(signalees, { article, faits: faitsConnus, ...prouvees });
    const toutes = [
      ...signalees,
      ...nuancesSignalees,
      ...seoSignalees.filter(
        (c) => !signalees.some((x) => x.section === c.section && x.probleme === c.probleme),
      ),
    ].map((c) => completer(c, article, undefined));
    const contenu: ContenuARelire = {
      contenuId: d.contenuId,
      titre: d.titre,
      metaDescription: metaDescriptionDepuis(article.directAnswer),
      article,
      faits: faitsConnus,
      ...prouvees,
      note,
      versionPorte,
      reecrituresFaites: reecritures + reecrituresForme,
      coutUsd: total(),
      // Un article déposé est relu par un humain, quoi que dise la porte.
      relectureObligatoire: true,
      ...(toutes.length > 0 ? { correctionsARelire: toutes } : {}),
    };
    // `avantDepot` n'est posé que sur le dépôt de secours : le texte est mémorisé d'abord.
    if (avantDepot !== undefined) {
      if (ports.memoriserDepotSecours !== undefined) {
        await ecrire(() => ports.memoriserDepotSecours!(d.contenuId, contenu));
      }
      await avantDepot();
    }
    await ecrire(() => ports.deposerEnRelecture(contenu));
    await journal("a_relire");
    return { issue: "a_relire", contenu };
  }

  const structure = d.structure;
  const brief = d.brief ?? briefDepuis(d, ports.urlSite);

  try {
    const connaissances = await lireConnaissances(ports, d.titre, d.secteurSlug);
    if (connaissances !== undefined) {
      await journal("besoin", ligneJournalConnaissances(connaissances));
    }
    // ── faits (R3, mode dossier) : jamais de R2 ────────────────────────────
    const faitsRelus =
      ports.relireFaits !== undefined ? await ecrire(() => ports.relireFaits!(d.contenuId)) : null;
    let faits: ReadonlyArray<FaitSource>;
    let manque: string | null = null;
    if (faitsRelus !== null) {
      etat = "faits";
      await journal("faits", "faits relus (reprise)");
      faits = faitsRelus;
      manque = avertissementSources(faits, d.sujetSensible, ports.maintenant());
    } else {
      await aller("faits");
      const collecte = await collecterFaits(
        {
          sujet: d.titre,
          questionsFactuelles: questionsFactuellesDepot(d),
          sujetSensible: d.sujetSensible,
          maintenant: ports.maintenant(),
        },
        ports.appel,
        compteur,
      );
      if (collecte.panne !== undefined) {
        // Le bilan des lectures déjà payées va au journal avant l'abandon.
        if (collecte.bilan !== undefined) await journal("faits", traceCollecte(collecte));
        throw new Abandon("panne_api", collecte.panne, "collecteur", false, collecte.diagnostic);
      }
      if (collecte.illisible) {
        throw new Abandon(
          "dossier_insuffisant",
          collecte.raison ?? "Dossier de preuves insuffisant",
          "collecteur",
          false,
          collecte.diagnostic,
        );
      }
      faits = collecte.faits;
      if (collecte.bilan !== undefined) await journal("faits", traceCollecte(collecte));
      if (collecte.verdict !== "dossier_complet") {
        manque =
          avertissementSources(faits, d.sujetSensible, ports.maintenant()) ?? collecte.raison;
      }
      if (ports.memoriserFaits !== undefined) {
        await ecrire(() => ports.memoriserFaits!(d.contenuId, collecte.faits));
      }
    }
    faitsConnus = faits;
    if (manque !== null) {
      manqueSources = {
        avertissement: manque,
        dossierVide: faits.length === 0,
        reglementaireSansFait: faits.length === 0 && sujetReglementaire(d.titre, d.motCle),
      };
      await journal("faits", `avertissement : ${manque}`);
    }
    const entreeRedaction: EntreeRedaction = {
      planReconstruit: true,
      brief,
      structure,
      faits,
      maintenant: ports.maintenant(),
      ...(ports.consignes !== undefined ? { consignes: ports.consignes } : {}),
      ...(connaissances !== undefined ? { connaissances } : {}),
    };

    let article: ArticleRedige = d.article;
    let aCorriger: ReadonlyArray<Correction> = [];

    /**
     * Des corrections sont demandées. Réécriture permise : on les renvoie à R4 (true = reboucler).
     * Sinon on les LISTE pour la relecture humaine, sans les appliquer (false = continuer).
     */
    const demander = (
      corrections: ReadonlyArray<Correction>,
      par: LigneRefusChaine["role"],
    ): boolean => {
      demandeur = par;
      if (reecritureAutorisee) {
        aCorriger = corrections;
        return true;
      }
      for (const c of corrections) noter(signalees, c, par, estCorrectionGrave(c, par));
      return false;
    };

    /** Après un tri ou un repli : critique sautée une fois (expert) / droit à la porte (autres). */
    let sautCritique = false;
    let auPorte = false;
    const enAvertissement = (corrections: ReadonlyArray<Correction>) => {
      for (const c of corrections) {
        noter(signalees, c, demandeur, estCorrectionGrave(c, demandeur));
      }
    };
    const apresAbsenceDeCorrection = () => {
      if (demandeur === "expert") sautCritique = true;
      else if (demandeur !== "redacteur") auPorte = true;
    };

    for (;;) {
      if (aCorriger.length > 0) {
        // Un défaut non grave (global, ou plafond atteint) n'abandonne jamais l'article : il est
        // listé pour la relecture humaine. Les défauts graves gardent le refus.
        const tri = trierCorrections(aCorriger, {
          plafondAtteint: reecritures >= MAX_REECRITURES,
          plafondFormeAtteint: reecrituresForme >= MAX_REECRITURES_FORME,
          demandeur,
          ctaSeulementIntro: ctaSeulementDansIntroduction(article),
        });
        if (tri.aRelire.length > 0) {
          enAvertissement(tri.aRelire);
          await journal(
            etat,
            `avertissement (relecture humaine) : ${tri.aRelire.map((c) => c.probleme).join(", ")}`,
          );
          aCorriger = tri.aAppliquer;
          if (aCorriger.length === 0) {
            apresAbsenceDeCorrection();
            continue;
          }
        }
        if (total() >= PLAFOND_COUT_ARTICLE_USD) {
          // C44 : plafond de coût atteint : réécriture sautée, défauts listés pour la relecture humaine.
          enAvertissement(aCorriger);
          await journal(
            etat,
            `plafond de coût (${PLAFOND_COUT_ARTICLE_USD} $) : réécriture sautée, à relire : ${aCorriger.map((c) => c.probleme).join(", ")}`,
          );
          aCorriger = [];
          // C44 : jamais `auPorte` quand la demande vient du rédacteur ; l'expert saute sa critique une fois.
          apresAbsenceDeCorrection();
          continue;
        }
        const empechement = empechementReecriture(aCorriger);
        if (empechement !== null) {
          marquerFond(aCorriger, demandeur);
          const { critere, preuve } = critereEtPreuve(aCorriger);
          await refuser(demandeur, empechement.code, empechement.raison, preuve, critere);
          enAvertissement(aCorriger);
          await journal(etat, `${empechement.raison} : réécriture sautée, à relire`);
          if ((demandeur as LigneRefusChaine["role"]) === "porte") {
            throw new DepotEnLEtat(empechement.code, empechement.raison, demandeur, true);
          }
          aCorriger = [];
          apresAbsenceDeCorrection();
          continue;
        }
        if (estLotDeForme(aCorriger, demandeur)) reecrituresForme += 1;
        else reecritures += 1;
        await aller("redige", `réécriture ${reecritures + reecrituresForme}`);
        const r = await reecrireSections(
          entreeRedaction,
          article,
          sansDoublonCorrections(aCorriger),
          ports.appel,
          compteur,
        );
        if (reecritureSansGraveEnEchec(r, aCorriger, demandeur)) {
          // C37c : article d'avant gardé, défauts non graves listés pour la relecture humaine.
          enAvertissement(aCorriger);
          // C37e : un défaut GRAVE vu à l'analyse de la réécriture écartée n'est jamais jeté en silence.
          enAvertissement(gravesPerdus(r));
          aCorriger = [];
          apresAbsenceDeCorrection();
        } else {
          if (r.verdict !== "redige") {
            await refuser("redacteur", "autre", r.raison, r.diagnostic);
            enAvertissement(aCorriger);
            await journal(etat, `réécriture en échec, texte précédent gardé : ${r.raison}`);
            if ((demandeur as LigneRefusChaine["role"]) === "porte") {
              throw new DepotEnLEtat("autre", r.raison, "redacteur", true);
            }
            aCorriger = [];
            apresAbsenceDeCorrection();
            continue;
          }
          enAvertissement(r.nonReecrites ?? []);
          article = r.article;
          articleCourant = article;
          aCorriger = r.problemes;
          demandeur = "redacteur";
          if (aCorriger.length > 0) continue;
        }
      }

      if (!auPorte) {
        // critique (R5), sautée une fois quand ses corrections non graves sont déjà notées
        const sauterCritique = sautCritique;
        sautCritique = false;
        if (!sauterCritique) {
          await aller("critique");
          const critique = await critiquerArticle(
            {
              titre: d.titre,
              lecteur: structure.lecteur,
              secteur: structure.lecteur.metier,
              directAnswer: article.directAnswer,
              bodyHtml: article.bodyHtml,
              faq: article.faq,
              types: structure.planHn.map((p) => p.type),
              gabarit: structure.gabaritCible,
              ...(ports.consignes !== undefined ? { consignes: ports.consignes } : {}),
            },
            ports.appel,
            compteur,
          );
          if (critique.verdict !== "illisible" && critique.notes.q7 !== undefined) {
            await journal("critique", `verdict ${critique.verdict}, q7 ${critique.notes.q7}`);
          }
          if (critique.verdict === "illisible") {
            await journal(
              "critique",
              `avertissement : critique illisible, article gardé (${critique.raison})`,
            );
            const raison = `Critique non lue : ${critique.raison}`;
            noter(signalees, doute("critique_illisible", raison), "expert", true, {
              motif: raison,
            });
          }
          const severe = verdictSevere(critique);
          if (severe !== null) {
            await refuser("expert", severe.code, severe.raison);
            noter(
              signalees,
              { section: "global", probleme: severe.code, attendu: severe.raison },
              "expert",
              true,
              { motif: severe.raison },
            );
            if (critique.verdict !== "illisible" && critique.verdict !== "ok") {
              for (const c of critique.corrections ?? []) noter(signalees, c, "expert", true);
            }
          } else if (critique.verdict === "abandonner") {
            await journal(
              "critique",
              `avertissement : motif de forme (${critique.codeRefus ?? "autre"}), article gardé`,
            );
          }
          if (
            severe === null &&
            critique.verdict === "reecrire" &&
            critique.q7Seule === true &&
            (reecritures >= MAX_REECRITURES || reecrituresForme >= MAX_REECRITURES_FORME)
          ) {
            // q7 seule cause et plafond atteint : jamais d'abandon pour elle, on continue.
            await journal("critique", "avertissement q7_basse : plafond de réécritures atteint");
          } else if (severe === null && critique.verdict === "reecrire") {
            if (critique.corrections.length === 0) {
              await journal(
                "critique",
                "avertissement : réécriture demandée sans correction localisée",
              );
            } else if (demander(critique.corrections, "expert")) continue;
          }
        }

        // vérification des faits (R6)
        await aller("verifie");
        const verif = await verifierFaits(
          {
            directAnswer: article.directAnswer,
            bodyHtml: article.bodyHtml,
            faq: article.faq,
            faits,
            testerLien: ports.testerLien,
            maintenant: ports.maintenant(),
          },
          ports.appel,
          compteur,
        );
        if (verif.verdict === "illisible") {
          const raison = `Faits non vérifiés : ${verif.raison}`;
          await refuser("verificateur", "autre", raison, verif.diagnostic);
          noter(
            signalees,
            { section: "global", probleme: "fait_non_source", attendu: raison },
            "verificateur",
            true,
            { motif: raison },
          );
        } else {
          liensMortsVus = verif.liensMorts ?? [];
          preuves = preuvesDuTableau(verif.tableau);
          nuancesSignalees = [];
          for (const c of verif.avertissements ?? []) noterAvis(nuancesSignalees, c);
          for (const c of nuancesSignalees)
            await journal("verifie", `avertissement : ${c.attendu}`);
          if (verif.verdict === "a_corriger") {
            if (verif.corrections.length === 0) {
              if (codeRefusEstFond(verif.codeRefus)) {
                const raison = "Vérification en défaut sans correction localisée";
                await refuser("verificateur", verif.codeRefus ?? "autre", raison);
                noter(
                  signalees,
                  { section: "global", probleme: "fait_non_source", attendu: raison },
                  "verificateur",
                  true,
                  { motif: raison },
                );
              } else {
                await journal(
                  "verifie",
                  "avertissement : vérification en défaut de forme sans correction localisée",
                );
              }
            } else if (demander(verif.corrections, "verificateur")) continue;
          }
        }

        // édition de forme (R7)
        await aller("edite");
        const edition = await editerForme({ ...entreeRedaction, article }, ports.appel, compteur);
        if (edition.verdict === "illisible") {
          await journal(
            "edite",
            `avertissement : édition illisible, article gardé (${edition.raison})`,
          );
          const raison = `Édition de forme non lue : ${edition.raison}`;
          noter(signalees, doute("edition_illisible", raison), "editeur", true, { motif: raison });
        } else {
          // Le texte de l'auteur n'est jamais modifié en silence : l'écart de marque est signalé.
          article = edition.article;
          articleCourant = article;
        }
        const renvoi =
          edition.verdict === "illisible"
            ? []
            : [...edition.renvoiR4, ...edition.problemesResiduels];
        if (JSON.stringify(articleMarqueNormalisee(article)) !== JSON.stringify(article)) {
          const marque: CorrectionARelire = {
            section: "global",
            probleme: "marque_non_normalisee",
            attendu:
              "Écrire « Axion-IA.com » à la place de « Axion IA » / « Axion-IA » (texte non modifié)",
            demandeePar: "editeur",
          };
          if (!signalees.some((s) => s.probleme === marque.probleme)) signalees.push(marque);
        }
        // SEO (voie dépôt) : rien n'est appliqué, tout est signalé à la relecture humaine.
        const constatsSeo = controlerSeo({
          article,
          motCle: brief.motCle,
          requetesSecondaires: brief.requetesSecondaires,
          planH2: structure.planHn.map((p) => p.intitule),
          faits,
        });
        // Constats recalculés à chaque passage : ceux qui ont disparu sont retirés.
        const presents = new Set(constatsSeo.map((c) => `${c.code}:${String(c.section)}`));
        seoJournalises = new Set([...seoJournalises].filter((k) => presents.has(k)));
        for (const c of constatsSeo) {
          const cle = `${c.code}:${String(c.section)}`;
          if (seoJournalises.has(cle)) continue;
          seoJournalises.add(cle);
          if (c.niveau === "avertir") {
            await journal("edite", detailSeo(c));
          }
        }
        seoSignalees = versCorrections(constatsSeo).map((c) => ({ ...c, demandeePar: "editeur" }));
        if (renvoi.length > 0 && demander(renvoi, "editeur")) continue;
      }
      auPorte = false;

      // ── porte (échec fermé) ───────────────────────────────────────────
      await aller("porte");
      const entreePorte: EntreePorte = {
        contenuId: d.contenuId,
        titre: d.titre,
        metaDescription: metaDescriptionDepuis(article.directAnswer),
        corps: corpsPourPorte(article),
        dossierPreuves: faits.map((f) => ({
          enonce: f.enonce,
          extrait: f.extrait,
          url: f.url,
          editeur: f.editeur ?? "",
          datePublication: f.datePublication,
        })),
        brief: { requetePrincipale: brief.motCle, intention: brief.intention },
        reecrituresFaites: reecritures + reecrituresForme,
      };
      const reservePorte =
        typeof ports.coutMaxPorteUsd === "number" &&
        Number.isFinite(ports.coutMaxPorteUsd) &&
        ports.coutMaxPorteUsd >= 0
          ? ports.coutMaxPorteUsd
          : COUT_MAX_PORTE_DEFAUT_USD;
      if (total() + reservePorte > PLAFOND_COUT_ARTICLE_USD) {
        // C44 : le plafond ne fait pas perdre un article écrit ; la porte reste le juge du FOND.
        await journal(
          "porte",
          `plafond de coût (${PLAFOND_COUT_ARTICLE_USD} $) : plus de réécriture, la porte juge`,
        );
      }
      let appelPorte: ResultatAppelPorte;
      try {
        appelPorte = await ports.appelerPorte(entreePorte);
      } catch (e) {
        if (estAnnulationJob(e)) throw e;
        appelPorte = { etat: "erreur", message: e instanceof Error ? e.message : "erreur" };
      }
      if (typeof appelPorte.coutUsd === "number") compteur.ajouterExterne(appelPorte.coutUsd);
      if (total() >= PLAFOND_COUT_ARTICLE_USD) {
        await journal(
          "porte",
          "plafond de coût atteint par la porte : verdict gardé, aucune réécriture",
        );
      }
      if (appelPorte.etat !== "ok") {
        await journal("porte", `en attente : ${appelPorte.message}`);
        throw new DepotEnLEtat(
          "panne_api",
          `Porte qualité non évaluée : ${appelPorte.message}`,
          "porte",
          true,
        );
      }
      const sortie: SortiePorte = appelPorte.sortie;
      sortieConnue = { sortie, article };
      const lignesPorte = refusDepuisVerdict(sortie, {
        contenuId: d.contenuId,
        reecrituresFaites: reecritures + reecrituresForme,
        coutUsd: total(),
      });
      for (const refus of lignesPorte) {
        try {
          await ports.enregistrerRefus({
            contenuId: refus.contenuId,
            role: "porte",
            code: refus.code,
            raison: refus.raison,
            tentative: refus.tentative,
            coutUsd: refus.coutUsd,
            preuve: refus.preuve,
            versionPorte: refus.versionPorte,
            ...(refus.critere !== undefined ? { critere: refus.critere } : {}),
            ...(refus.section !== undefined ? { section: refus.section } : {}),
          });
        } catch (e) {
          if (estAnnulationJob(e)) throw e;
          await journal(
            "porte",
            `ligne de refus (porte) non écrite : ${e instanceof Error ? e.message : String(e)}`,
          ).catch(() => undefined);
        }
      }
      const action = actionApresVerdict(sortie, {
        reecrituresFaites: reecritures + reecrituresForme,
        coutUsd: total(),
      });

      /** Dépose en relecture humaine (seule issue favorable), corrections non appliquées jointes. */
      const deposer = async (): Promise<IssueContenu> => {
        if (!noteValide(sortie.note)) {
          throw new DepotEnLEtat("autre", "Note de la porte illisible", "porte", true);
        }
        articleCourant = article;
        return finaliser(sortie.note, sortie.versionPorte);
      };

      // C37e : mêmes « tolérables » que la voie principale (lot porte) : défauts corrigeables seuls,
      // note ≥ 75, plafond de coût tenu. Les défauts graves, durs ou dérogeables gardent le refus.
      const tolerables =
        noteValide(sortie.note) &&
        sortie.note >= SEUIL_PUBLICATION_DEPART &&
        total() < PLAFOND_COUT_USD
          ? defautsCorrigeablesSeuls(sortie)
          : null;
      const noterAvertissements = (
        defauts: ReadonlyArray<{ id: string; section?: string | undefined; raison: string }>,
      ) => {
        for (const t of defauts) {
          const section = sectionDePorte(t.section ?? "global");
          if (signalees.some((a) => a.section === section && a.probleme.startsWith(t.id))) {
            continue;
          }
          noter(
            signalees,
            {
              section,
              probleme: `${t.id} : ${t.raison}`.slice(0, 300),
              attendu: "Défaut non grave de la porte : à lire par la personne qui relit",
            },
            "porte",
            false,
          );
        }
      };
      if (
        tolerables !== null &&
        action.action === "abandonner" &&
        action.code === "plafond_atteint" &&
        reecritures + reecrituresForme >= MAX_REECRITURES
      ) {
        noterAvertissements(tolerables);
        await journal("porte", "avertissement : plafond de réécritures atteint, à relire");
        return await deposer();
      }

      switch (action.action) {
        case "relecture_humaine":
          return await deposer();
        case "publier_apres_avertissements":
          noterAvertissements(
            sortie.criteres.filter(
              (c) => c.etat === "echec" && (action.criteres as readonly string[]).includes(c.id),
            ),
          );
          await journal(
            "porte",
            `avertissements de forme, FOND sans écart : ${action.criteres.join(", ")}`,
          );
          return await deposer();
        case "reporter":
          await journal("porte", "reporté (plafond du jour ou coupe-circuit)");
          return { issue: "reporte", coutUsd: total() };
        case "mettre_en_attente":
          await journal("porte", `critères non évalués : ${action.criteres.join(", ") || "porte"}`);
          throw new DepotEnLEtat(
            "autre",
            `Critères non évalués : ${action.criteres.join(", ") || "note invalide"}`,
            "porte",
            true,
          );
        case "derogation_ou_fusion":
          await journal("porte", `à trancher : ${action.criteres.join(", ")}`);
          throw new DepotEnLEtat(
            "autre",
            `À trancher par une personne : ${action.criteres.join(", ")}`,
            "porte",
            true,
          );
        case "abandonner":
          throw new DepotEnLEtat(
            action.code,
            "La porte qualité refuse ce texte",
            "porte",
            lignesPorte.length > 0 && action.code !== "plafond_atteint",
          );
        case "reecrire": {
          const sansSection = action.corrections.find(
            (c) => sectionDePorte(c.section) === "global",
          );
          const corrections: Correction[] = action.corrections.map((c) => ({
            section: sectionDePorte(c.section),
            probleme: `${c.critere} : ${c.code}`,
            attendu: "Corriger cette section selon la raison de la porte",
          }));
          if (!reecritureAutorisee) {
            // Rien n'est réécrit : le verdict de la porte est listé pour l'humain, qui tranche.
            demander(corrections, "porte");
            return await deposer();
          }
          if (sansSection && tolerables !== null) {
            // Défaut de page entière non grave : avertissement, jamais un abandon.
            noterAvertissements(
              tolerables.filter((t) =>
                action.corrections.some(
                  (g) =>
                    sectionDePorte(g.section) === "global" &&
                    (t.id === g.critere || t.id.startsWith(g.critere)),
                ),
              ),
            );
            const ciblees = corrections.filter((c) => c.section !== "global");
            if (ciblees.length === 0) {
              await journal("porte", "avertissement : défaut de page entière, à relire");
              return await deposer();
            }
            demander(ciblees, "porte");
            continue;
          }
          if (sansSection) {
            throw new DepotEnLEtat(
              sansSection.code,
              `Section « ${sansSection.section} » non réécrivable`,
              "porte",
              lignesPorte.length > 0,
            );
          }
          demander(corrections, "porte");
          continue;
        }
      }
    }
  } catch (e) {
    // Annulé ou relancé : ni abandon, ni refus écrit (le brief reste valide, aucune dépense refaite).
    if (e instanceof PanneEcriture || estAnnulationJob(e)) throw e;
    // Texte de l'auteur jamais réécrit et chaîne éteinte : il reste tel quel, à rejouer plus tard.
    if (e instanceof ChaineEteinteError && articleCourant === d.article) {
      await journal(etat, `chaîne éteinte en cours de route : ${e.message}`);
      return { issue: "reporte", coutUsd: total(), detail: e.message };
    }
    const arret =
      e instanceof DepotEnLEtat || e instanceof Abandon
        ? e
        : e instanceof PlafondAtteintError
          ? new DepotEnLEtat("plafond_atteint", e.message, e.role ?? "orchestrateur")
          : e instanceof ChaineEteinteError
            ? new DepotEnLEtat("autre", e.message, "orchestrateur", true)
            : new DepotEnLEtat(
                "autre",
                `Erreur inattendue : ${e instanceof Error ? e.message : "inconnue"}`,
                "orchestrateur",
              );
    // Verdict et note ne valent que pour le texte jugé.
    const perimee =
      sortieConnue !== null && texteChange(sortieConnue.article, articleCourant, liensMortsVus);
    const sortie = perimee ? undefined : sortieConnue?.sortie;
    if (sortieConnue !== null) noterCriteres(signalees, sortieConnue.sortie);
    if (perimee) marquerCriteresPerimes(signalees);
    noter(
      signalees,
      { section: "global", probleme: `arret_chaine : ${arret.code}`, attendu: arret.raison },
      arret.role,
      true,
      { motif: arret.raison },
    );
    const note = sortie !== undefined && noteValide(sortie.note) ? sortie.note : 0;
    return finaliser(note, sortie?.versionPorte ?? "porte_non_evaluee", async () => {
      if (!arret.dejaEnregistre) {
        await refuser(arret.role, arret.code, arret.raison, arret.preuve, arret.critere);
      }
      await journal(etat, `texte déposé en l'état (${arret.code}) : ${arret.raison}`);
    });
  }
}

/** C37e : défauts graves que l'article gardé au repli portait déjà (jamais jetés en silence). */
function gravesPerdus(r: Awaited<ReturnType<typeof reecrireSections>>): Correction[] {
  if (r.verdict !== "redige") return [];
  const avant = r.gravesAvant ?? [];
  return r.problemes.filter(
    (c) =>
      estCorrectionGrave(c) &&
      avant.some((a) => a.section === c.section && a.probleme === c.probleme),
  );
}

/**
 * C37c : la réécriture ciblée d'une correction qui n'avait QUE des défauts non graves a échoué
 * (illisible) ou a fait apparaître un défaut GRAVE absent de l'article d'avant. On garde alors
 * l'article d'avant. Un défaut grave déjà présent avant la réécriture garde le refus.
 */
function reecritureSansGraveEnEchec(
  r: Awaited<ReturnType<typeof reecrireSections>>,
  avant: ReadonlyArray<Correction>,
  demandeur: string,
): boolean {
  if (avant.length === 0 || avant.some((c) => estCorrectionGrave(c, demandeur))) return false;
  if (r.verdict !== "redige") return true;
  return r.problemes.some((c) => estCorrectionGrave(c));
}
