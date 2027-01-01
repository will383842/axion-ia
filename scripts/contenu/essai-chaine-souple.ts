/**
 * C44, lot 3 : essai de la chaîne souple sur 5 titres, avec affichage du coût (plan § 3.4 et § 6).
 *
 * NE PUBLIE RIEN : aucune écriture de publication, aucun appel au worker de publication. Les ports
 * d'écriture de la chaîne (refus, journal, dépôt en relecture) sont des ports EN MÉMOIRE. Le script
 * n'est lancé par aucune CI.
 *
 *   --sec   (défaut) appels SIMULÉS : aucun réseau, aucune clé, aucune base, aucun coût.
 *   --vrai  vrais appels au modèle (payants). Clé Anthropic lue dans l'environnement du processus
 *           (jamais dans le dépôt). À lancer par le pilote seulement.
 *
 *   --ids=C496,C497,...   les titres choisis (identifiants du catalogue 2027, 200 titres)
 *   --graine=44           sinon : 5 titres tirés avec cette graine fixe (défaut 44)
 *   --nombre=5            nombre de titres tirés (défaut 5)
 *   --sortie=chemin.md    résumé markdown (défaut docs/contenu/C44-ESSAI-RESULTAT.md)
 *   --rejeu=<dossier>     REJEU GRATUIT d'un essai passé : ni clé, ni réseau, ni base. Lit les
 *                         C44-TRACE-*.json, à défaut les C44-TEXTE-CONSERVE-*.txt, avec le brief et les
 *                         faits de C44-DOSSIER-*.json quand ils sont là, rejoue les contrôles
 *                         faits par code et la réparation. Ne dit jamais qu'un article est bon.
 *                         Code : 1 motif bloquant ; 3 aucun motif mais contrôles non rejoués ; 2 rien à lire.
 *
 * Garde-fou : PLAFOND_ESSAI_USD (3 $). Aucun appel ne part si le reste du budget est inférieur à son PIRE
 * coût calculé (`pireCoutAppelUsd` : écriture et relectures du cache, résultats de recherche, pages lues,
 * mise en forme). Un appel payé puis perdu compte à sa réservation. Dès que le total atteint le plafond,
 * le script s'arrête proprement et dit ce qui reste à faire.
 *
 * Code de sortie 1 si : un titre est bloqué pour la FORME (anomalie), un titre non retenu porte un
 * problème de FOND (« FOND publié sans relecture »), un incident technique, ou (en --vrai) un titre
 * « non jugé ». Trois états : « erreur à corriger » (un défaut de FOND reste dans le texte), « à relire »
 * (`relectureObligatoire` pour des phrases retirées, des avis ou des doutes seulement), « rien à
 * signaler ». La publication (content-publish-worker.ts) ne change pas.
 *
 * SEULE EXCEPTION, propre au compte rendu de l'essai (la porte et la production ne changent pas) :
 * sans base, B06 est toujours « non évalué » avec la raison « non branchée ». Cette ligne est rangée
 * sous « non jugé dans l'essai », jamais comptée dans le FOND. Si elle est la seule cause de la
 * relecture, le verdict est « bon, sauf B06 non jugé dans l'essai » (code de sortie inchangé, donc 0).
 * Le B05 « non branché » (critère de FORME, lui aussi sans source dans l'essai) reste affiché sous
 * FORME et n'empêche pas ce verdict. Toute autre cause de relecture, ou tout doute, retient l'article.
 *
 * CE QUE L'ESSAI NE REPRODUIT PAS (répété en tête du résumé) : les réglages de la porte lus en base
 * (porte évaluée avec `reglagesDepuisConfig(null)`), la preuve des faits du worker de publication
 * (`verifierPreuveDesFaits`), le CostLedger et les plafonds jour/mois (réservation et solde en
 * mémoire, `assertPlafondsClaude` jamais appelé).
 *
 * En --vrai, les interrupteurs de la chaîne manquants sont POSÉS dans le processus de l'essai (hors
 * prod, écritures en mémoire) et listés en tête de sortie ; DATABASE_URL et REDIS_URL sont forcés à
 * l'URL stub.
 */
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, isAbsolute, join } from "node:path";
import { PLAN_COMPLET } from "@/server/content-gen/plan-365/plan-complet";
import { SUJETS_ESSAI_HORS_PLAN } from "../content-gen/sujets-essai-hors-plan";
import { besoinDepuisSujetPlan365 } from "@/server/content-gen/chaine/branchement/adaptateurs";
import { consigneJourneeIA } from "@/server/content-gen/knowledge/journee-ia-fiche";
import { CODES_FOND, CODES_FORME } from "@/server/content-gen/chaine/fond-forme";
import { MARQUE_DESACCORD } from "@/server/content-gen/chaine/desaccord";
import {
  PlafondAtteintError,
  MODELE_OPUS,
  MODELE_SONNET,
  estimerCoutMax,
  estimerCoutSecondAppel,
  type AppelModele,
  type MesureAppel,
  type RequeteModele,
  type RoleChaine,
} from "@/server/content-gen/chaine/roles/commun";
import {
  ChaineEteinteError,
  INTERRUPTEUR_CHAINE,
  chaineAllumee,
  roleAllume,
} from "@/server/content-gen/chaine/roles/interrupteur";
import type {
  Besoin,
  DefautVerificateur,
  BriefPret,
  IssueContenu,
  LigneRefusChaine,
  PortsChaine,
} from "@/server/content-gen/chaine/orchestrateur";
import type { FaitSource } from "@/server/content-gen/chaine/roles/collecteur-faits";
import type { Correction } from "@/server/content-gen/chaine/roles/commun";
import type { ArticleRedige } from "@/server/content-gen/chaine/roles/redacteur";
import type { SujetPlan365 } from "@/server/content-gen/plan-365/types";

/** Plafond GLOBAL de l'essai, en dur : jamais lu dans l'environnement, jamais relevé sans décision. */
export const PLAFOND_ESSAI_USD = 3;
export const NOMBRE_TITRES_DEFAUT = 5;
export const GRAINE_DEFAUT = 44;
export const SORTIE_DEFAUT = "docs/contenu/C44-ESSAI-RESULTAT.md";
const CSV_TITRES = "docs/contenu/titres-2027-priorite.csv";
/** Sujets que l'essai sait traiter : le plan, plus les sujets hors plan (jamais tirés au sort). */
const PLAN_ESSAI: ReadonlyArray<SujetPlan365> = [...PLAN_COMPLET, ...SUJETS_ESSAI_HORS_PLAN];

export type VerdictEssai =
  /** Rien ne retient l'article. */
  | "rien à signaler"
  | "bon, sauf B06 non jugé dans l'essai"
  /** Un défaut de FOND reste dans le texte. */
  | "erreur à corriger"
  /** Retenu pour des phrases retirées, des avis ou des doutes seulement. */
  | "à relire"
  | "bloqué pour la FORME"
  | "arrêté par le plafond de l'essai"
  | "incident technique"
  | "cause non déterminée"
  | "non jugé";

/** Une ligne passée à `enregistrerRefus`, secrets masqués et textes bornés. */
export interface RefusEssai {
  readonly role: string;
  readonly code: string;
  readonly motif: string;
  readonly critere?: string;
  readonly preuve?: string;
}

/** Borne de la preuve recopiée dans le rapport et le journal. */
export const PREUVE_RAPPORT_MAX = 1500;

/** Retire tout ce qui ressemble à un secret, et les valeurs des variables sensibles de l'environnement. */
export function masquerSecrets(texte: string, env: EnvEssai = process.env): string {
  let t = texte;
  for (const [nom, valeur] of Object.entries(env)) {
    // Une adresse `_URL` publique reste lisible : seule une base, un Redis ou des identifiants se masquent.
    const sensible =
      /KEY|TOKEN|SECRET|PASSWORD/i.test(nom) ||
      (/_URL$/i.test(nom) &&
        (/DATABASE|REDIS/i.test(nom) || /:\/\/[^\s/@:]*:[^\s/@]+@/.test(valeur ?? "")));
    if (valeur && valeur.length >= 8 && sensible) {
      t = t.split(valeur).join("[masqué]");
    }
  }
  return t
    .replace(/\bsk-[A-Za-z0-9_-]{8,}/g, "[masqué]")
    .replace(/\b(?:ghp|gho|ghs|github_pat)_[A-Za-z0-9_]{8,}/g, "[masqué]")
    .replace(/\bBearer\s+[A-Za-z0-9._~+/=-]{8,}/gi, "Bearer [masqué]")
    .replace(/\b((?:postgres(?:ql)?|redis|https?):\/\/)[^\s/@:]+:[^\s/@]+@/gi, "$1[masqué]@");
}

const surUneLigne = (s: string, max: number): string => {
  const t = masquerSecrets(s).replace(/\s+/g, " ").trim();
  return t.length > max ? `${t.slice(0, max)}…` : t;
};

export function refusDepuisLigne(l: LigneRefusChaine): RefusEssai {
  return {
    role: l.role,
    code: l.code,
    motif: surUneLigne(l.raison ?? "", 600),
    ...(l.critere ? { critere: surUneLigne(l.critere, 120) } : {}),
    ...(l.preuve ? { preuve: surUneLigne(l.preuve, PREUVE_RAPPORT_MAX) } : {}),
  };
}

/** Un défaut du vérificateur : phrase visée (200 caractères au plus) et motif, ou url morte et statut. */
export function ligneDefautVerificateur(d: DefautVerificateur): string {
  const cible =
    d.url !== undefined
      ? `url : ${surUneLigne(d.url, 300)} · statut : ${d.statut ?? "aucune réponse"}`
      : `phrase : « ${surUneLigne((d.phrase ?? "").slice(0, 200), 200)} »`;
  const verdict = d.verdict ? ` · verdict : ${d.verdict}` : "";
  return `vérificateur, section ${String(d.section)} · motif : ${d.motif}${verdict} · ${cible}`;
}

/** Détails du journal repris tels quels dans le rapport, en plus des réparations. */
const DETAILS_REPRIS =
  /^(?:FAQ vide|réécriture coupée refusée|connaissances internes|avertissement : (?:Le site refuse les robots|Peu de sources|Aucune source))/;

const ARRET_BUDGET: VerdictEssai = "arrêté par le plafond de l'essai";
export const DRAPEAU_FOND_PUBLIE = "FOND publié sans relecture";
export const PLAFOND_REEL_TEXTE =
  "3 $ ; aucun appel ne part si son pire coût calculé dépasse le reste du budget";
/** Ce que l'essai ne reproduit pas : en tête du résumé markdown et du bilan. */
export const NON_REPRODUIT: readonly string[] = [
  "Les réglages de la porte lus en base (la porte est évaluée avec les réglages par défaut).",
  "La preuve des faits du worker de publication : un titre « rien à signaler » ici peut être retenu en production.",
  "Le CostLedger et les plafonds jour/mois : réservation et solde en mémoire, la dépense de l'essai leur est invisible.",
];

// ── Pire coût d'un appel ────────────────────────────────────────────────────────────────────────

/** Tarifs $ par million de jetons, cache compris (mêmes valeurs que `computeCost`, vérifié par un test). */
export const TARIFS_ESSAI: Readonly<
  Record<string, { entree: number; sortie: number; ecriture: number; relecture: number }>
> = {
  [MODELE_OPUS]: { entree: 4, sortie: 20, ecriture: 5, relecture: 0.2 },
  [MODELE_SONNET]: { entree: 2, sortie: 10, ecriture: 2.5, relecture: 0.1 },
};
const PRIX_RECHERCHE_USD = 0.01;
/** L'API ne borne pas un résultat de recherche : hypothèse HAUTE de la relecture (3 000 à 10 000). */
export const JETONS_PAR_RECHERCHE = 10_000;
/** `max_content_tokens` vaut 8 000, limite « approximative » d'après la documentation : 10 % de marge. */
export const JETONS_PAR_PAGE = 8_800;
/** Prudent : le français fait plutôt 3 à 4 caractères par jeton. */
const CARACTERES_PAR_JETON = 2;

/**
 * Pire coût calculé d'un appel de rôle. Avec des outils web, la boucle du serveur relit à chaque tour tout
 * ce qui précède : chaque résultat est écrit une fois en cache, puis relu à chaque tour suivant (pire
 * ordre : les plus gros d'abord, toute la sortie au premier tour). La mise en forme éventuelle est
 * comprise. `reprise` : suite d'un `pause_turn`, dont tout le contexte est réécrit en cache.
 * Limite : un PDF lu n'est PAS borné par l'API ; il est compté ici comme une page.
 */
export function pireCoutAppelUsd(
  modele: string,
  requete: Pick<
    RequeteModele,
    "system" | "user" | "maxTokens" | "outils" | "maxRecherches" | "maxLectures" | "schemaJson"
  >,
  reprise = false,
): number {
  const t = TARIFS_ESSAI[modele] ?? { entree: 15, sortie: 75, ecriture: 18.75, relecture: 1.5 };
  const invite = (requete.system.length + requete.user.length) / CARACTERES_PAR_JETON;
  const sortie = requete.maxTokens;
  const outils = requete.outils ?? [];
  if (outils.length === 0) return (invite * t.entree + sortie * t.sortie) / 1e6;
  const recherches = outils.includes("web_search") ? Math.max(1, requete.maxRecherches ?? 1) : 0;
  const lectures = outils.includes("web_fetch") ? Math.max(1, requete.maxLectures ?? 1) : 0;
  const resultats = [
    ...Array.from({ length: recherches }, () => JETONS_PAR_RECHERCHE),
    ...Array.from({ length: lectures }, () => JETONS_PAR_PAGE),
  ];
  const tousResultats = resultats.reduce((a, b) => a + b, 0);
  let ecrits = invite + sortie;
  let relus = 0;
  if (reprise) {
    ecrits += sortie + tousResultats;
    relus = ecrits * resultats.length;
  } else {
    for (const r of resultats) {
      relus += ecrits;
      ecrits += r;
    }
  }
  const appel1 =
    (ecrits * t.ecriture + relus * t.relecture + sortie * t.sortie) / 1e6 +
    recherches * PRIX_RECHERCHE_USD;
  // Mise en forme : couverte par la réservation du premier appel ; une reprise allonge le texte à relire.
  const miseEnForme = reprise
    ? (sortie * t.entree) / 1e6
    : estimerCoutSecondAppel(modele, requete) + ((invite / 2) * t.entree) / 1e6;
  return appel1 + miseEnForme;
}

/** Rôles de la chaîne appelés par `lancerContenu` : leurs interrupteurs doivent être allumés. */
export const ROLES_ESSAI: readonly RoleChaine[] = [
  "strateg",
  "collecteur",
  "redacteur",
  "expert",
  "verificateur",
  "editeur",
];

/** Un appel de rôle de l'essai, à son coût RÉEL (y compris s'il a échoué après avoir été payé). */
export interface AppelEssai {
  readonly role: RoleChaine;
  readonly coutUsd: number;
  readonly jetonsEntree: number;
  readonly jetonsSortie: number;
  /** Absente si l'appel a échoué. */
  readonly mesure?: MesureAppel;
}

export interface LigneEssai {
  readonly id: string;
  readonly titre: string;
  readonly etat: IssueContenu["issue"];
  readonly coutUsd: number;
  readonly jetonsEntree: number;
  readonly jetonsSortie: number;
  readonly reecritures: number;
  readonly problemesFond: readonly string[];
  /** Pourquoi une ligne « à relire » l'est. */
  readonly aRelire?: readonly string[];
  /** Critère que l'essai ne peut pas juger (B06 sans voisins) : affiché à part, hors FOND. */
  readonly nonJuges?: readonly string[];
  readonly avertissementsForme: readonly string[];
  readonly verdict: VerdictEssai;
  /** Vrai si rien ne retient la ligne alors qu'un problème de FOND est signalé. */
  readonly fondPublieSansRelecture: boolean;
  readonly appels?: readonly AppelEssai[];
  /** Diagnostic de la collecte de faits (faits écartés par motif, pages lues, relance). */
  readonly diagnosticCollecte?: string;
  /** Abandon dont le critère réel est inconnu : ni FOND ni FORME. */
  readonly causesNonDeterminees?: readonly string[];
  /** Toutes les lignes passées à `enregistrerRefus`, dans l'ordre. */
  readonly refus?: readonly RefusEssai[];
  /** Gestes de la réparation mécanique, tels qu'écrits au journal de la chaîne. */
  readonly reparations?: readonly string[];
  /** Défauts du vérificateur, FAQ vide et sa cause, réécritures refusées, liens non testables. */
  readonly traces?: readonly string[];
  /** Texte payé gardé à l'abandon (écrit dans un fichier à côté du rapport). */
  readonly texteConserve?: string;
  /** Texte d'un article déposé en relecture (écrit dans un fichier à côté du rapport). */
  readonly texteARelire?: string;
  /** Trace JSON du titre (secrets masqués), écrite à côté du rapport, même à l'abandon. */
  readonly trace?: string;
  /** Brief, faits et sources du titre en JSON (secrets masqués), même à l'abandon. */
  readonly dossier?: string;
}

// ── Trace d'un titre ────────────────────────────────────────────────────────────────────────────

/** Borne des extraits du dossier et des pages lues recopiés dans la trace. */
export const EXTRAIT_TRACE_MAX = 4000;

export interface EchangeTrace {
  readonly role: RoleChaine;
  /** Réponse ENTIÈRE du modèle. */
  readonly reponse: string;
  readonly sources?: ReadonlyArray<{ url: string; texte: string }>;
  /** Vérificateur : l'article tel qu'il l'a reçu. */
  readonly article?: ArticleRedige;
}

export interface TraceMesure {
  readonly date: string;
  readonly brief?: BriefPret;
  readonly faits?: ReadonlyArray<FaitSource & { readonly extraitTronque?: boolean }>;
  readonly echanges: ReadonlyArray<EchangeTrace>;
  readonly verdictsVerificateur: ReadonlyArray<DefautVerificateur>;
  /** Dernier texte écrit par la chaîne (après édition), repli si l'issue n'en porte pas. */
  readonly dernierArticle?: ArticleRedige;
}

export interface TraceTitre extends Omit<TraceMesure, "dernierArticle"> {
  readonly id: string;
  readonly titre: string;
  /** Texte reçu par le dernier vérificateur : avant toute réparation de ses défauts. */
  readonly articleAvantReparation: ArticleRedige | null;
  readonly articleFinal: ArticleRedige | null;
}

export const nomTrace = (id: string): string => `C44-TRACE-${id}.json`;

/**
 * Ce qu'il faut au rejeu, gardé à part de la trace : extraits des faits ENTIERS, et écrit dès la
 * collecte (un titre abandonné ou un essai coupé en route ne le perd pas). Jamais de clé ni de
 * réponse d'authentification : seulement le brief, les faits et les pages lues.
 */
export interface DossierTitre {
  readonly id: string;
  readonly date: string;
  readonly brief?: BriefPret;
  /** Absent si la collecte n'a pas abouti : le rejeu dit alors NON REJOUÉ, jamais un dossier vide. */
  readonly faits?: ReadonlyArray<FaitSource>;
  /** Pages lues par le collecteur, texte borné. */
  readonly sources: ReadonlyArray<{ readonly url: string; readonly texte: string }>;
}

export const nomDossier = (id: string): string => `C44-DOSSIER-${id}.json`;

const jsonMasque = (v: unknown): string =>
  `${JSON.stringify(v, (_, x: unknown) => (typeof x === "string" ? masquerSecrets(x) : x), 2)}\n`;

/** Relit l'article dans la demande du vérificateur (réponse directe, corps, FAQ « question réponse »). */
export function articleDepuisDemande(user: string): ArticleRedige | undefined {
  const bloc = /<([\w-]+) source="article">\n([\s\S]*?)\n<\/\1>/.exec(user)?.[2];
  if (bloc === undefined) return undefined;
  const debut = bloc.indexOf("\n\n");
  const fin = bloc.lastIndexOf("\n\n");
  if (debut < 0 || fin <= debut) return undefined;
  const faq = bloc
    .slice(fin + 2)
    .split("\n")
    .filter((l) => l.trim() !== "")
    .map((l) => {
      const i = l.indexOf("? ");
      return i < 0
        ? { question: "", answer: l }
        : { question: l.slice(0, i + 1), answer: l.slice(i + 2) };
    });
  return {
    directAnswer: bloc.slice(0, debut),
    bodyHtml: bloc.slice(debut + 2, fin),
    faq,
    h1DansSortieBrute: false,
  };
}

function texteTrace(id: string, titre: string, m: TraceMesure, issue: IssueContenu): string {
  const { dernierArticle, ...reste } = m;
  const verifie = [...m.echanges].reverse().find((e) => e.article !== undefined)?.article;
  const final =
    issue.issue === "a_relire"
      ? issue.contenu.article
      : issue.issue === "abandonne"
        ? (issue.texteConserve ?? dernierArticle)
        : dernierArticle;
  const trace: TraceTitre = {
    id,
    titre,
    ...reste,
    articleAvantReparation: verifie ?? null,
    articleFinal: final ?? null,
  };
  return jsonMasque(trace);
}

/** Titre demandé mais non traité : jamais lancé, ou arrêté en cours par le plafond (`coutUsd`). */
export interface TitreRestant {
  readonly id: string;
  readonly titre: string;
  readonly coutUsd?: number;
}

export interface BilanEssai {
  readonly mode: "sec" | "vrai";
  readonly lignes: readonly LigneEssai[];
  readonly totalUsd: number;
  readonly plafondUsd: number;
  readonly arretPlafond: boolean;
  /** Titres choisis mais non traités (plafond atteint), y compris ceux arrêtés en cours. */
  readonly restants: readonly TitreRestant[];
  /** Interrupteurs posés dans le processus de l'essai (mode vrai). */
  readonly interrupteursPoses: readonly string[];
}

/** Mesure d'un titre rendue par le lanceur (réel ou simulé). */
export interface MesureTitre {
  readonly issue: IssueContenu;
  readonly jetonsEntree: number;
  readonly jetonsSortie: number;
  /** Réécritures réellement faites (relevées au journal, y compris pour un abandon). */
  readonly reecritures?: number;
  /** Vrai si un appel a été refusé par le garde de l'essai (plafond de l'essai). */
  readonly arretEssai?: boolean;
  readonly appels?: readonly AppelEssai[];
  readonly diagnosticCollecte?: string;
  readonly refus?: readonly RefusEssai[];
  readonly reparations?: readonly string[];
  readonly traces?: readonly string[];
  readonly trace?: TraceMesure;
  readonly dossier?: DossierTitre;
  /** Dépense à retenir sur le budget : soldes réels, plus la réservation des appels jamais soldés. */
  readonly depenseUsd?: number;
}
export type Lanceur = (
  besoin: Besoin,
  sujet: SujetPlan365,
  budgetRestantUsd: number,
) => Promise<MesureTitre>;

// ── Choix des titres ────────────────────────────────────────────────────────────────────────────

/** Générateur pseudo-aléatoire à graine fixe (mulberry32) : même graine, même tirage. */
export function aleatoireAvecGraine(graine: number): () => number {
  let a = graine >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function lireIdentifiantsCatalogue(csv: string): string[] {
  const lignes = csv.split(/\r?\n/).filter((l) => l.trim() !== "");
  return lignes.slice(1).map((l) => l.split(";")[0]!.trim());
}

export function choisirTitres(
  catalogue: readonly string[],
  opts: {
    readonly ids?: readonly string[] | undefined;
    readonly graine?: number | undefined;
    readonly nombre?: number | undefined;
  },
): string[] {
  if (opts.ids && opts.ids.length > 0) {
    const inconnus = opts.ids.filter(
      (i) => !catalogue.includes(i) && !SUJETS_ESSAI_HORS_PLAN.some((s) => s.id === i),
    );
    if (inconnus.length > 0)
      throw new Error(`Titres absents du catalogue : ${inconnus.join(", ")}`);
    return [...opts.ids];
  }
  const alea = aleatoireAvecGraine(opts.graine ?? GRAINE_DEFAUT);
  const pioche = [...catalogue];
  const n = Math.min(opts.nombre ?? NOMBRE_TITRES_DEFAUT, pioche.length);
  const choisis: string[] = [];
  for (let i = 0; i < n; i++) {
    choisis.push(pioche.splice(Math.floor(alea() * pioche.length), 1)[0]!);
  }
  return choisis;
}

// ── Lecture d'une issue ─────────────────────────────────────────────────────────────────────────

function jeton(probleme: string): string {
  return probleme.trim().split(/[\s:]/)[0] ?? "";
}

/** Textes libres du vérificateur qui disent un défaut de FOND (même rattachement que la chaîne). */
const LIBELLE_DE_FOND = /^(?:affirmation non confirmée|lien mort ou détourné)(?![\p{L}])/u;

function classerProbleme(probleme: string): "fond" | "forme" | null {
  if (LIBELLE_DE_FOND.test(probleme.trim())) return "fond";
  const code = jeton(probleme);
  if (CODES_FOND.has(code)) return "fond";
  return CODES_FORME.has(code) ? "forme" : null;
}

/** Codes qui disent COMMENT l'article s'est arrêté, pas quel contrôle il a raté. */
const CODES_SANS_CAUSE: ReadonlySet<string> = new Set(["plafond_atteint", "plafond", "autre"]);
/** Raisons d'un `plafond_atteint` dont le critère joint est bien le contrôle raté (pas un plafond de coût). */
const RAISONS_AVEC_CRITERE: ReadonlySet<string> = new Set([
  "Plafond de réécritures atteint",
  "Abandon décidé après le verdict de la porte",
]);

/** Cause réelle d'un abandon : le critère du dernier refus, sinon le code s'il nomme un contrôle. */
function causeAbandon(
  code: string,
  raison: string,
  refus: readonly RefusEssai[],
): { classe: "fond" | "forme" | null; texte: string } {
  const ligne = [...refus].reverse().find((r) => r.code === code && r.critere !== undefined);
  const critereFiable =
    ligne !== undefined && (code !== "plafond_atteint" || RAISONS_AVEC_CRITERE.has(raison));
  const critere = critereFiable ? ligne.critere! : CODES_SANS_CAUSE.has(code) ? null : code;
  const classe =
    critere === null || CODES_SANS_CAUSE.has(critere) ? null : classerProbleme(critere);
  let texte = `${code} : ${raison}`;
  if (critereFiable) {
    texte += ` · critère ${ligne.critere} · preuve : ${ligne.preuve ?? "aucune"}`;
  }
  return { classe, texte };
}

/** Raisons exactes de la porte quand une source n'est pas branchée (cas de l'essai, sans base). */
const B06_NON_BRANCHE = "B06 : Comparaison sémantique non branchée : aucun voisin fourni.";
const B05_NON_BRANCHE = "B05 : Registre des intentions non branché : aucune intention fournie.";
/** Arrêt de la chaîne dû aux seuls critères non branchés. */
const ARRET_NON_BRANCHE = /^Critères non évalués : (?:B05, )?B06$/;

const estB06NonBranche = (c: Correction & { readonly demandeePar: string }): boolean =>
  c.demandeePar === "porte" && c.probleme === B06_NON_BRANCHE;

/**
 * Vrai si la relecture obligatoire ne tient QU'À la comparaison B06 non branchée. Au moindre autre
 * indice (doute, avis, phrase retirée, refus d'un rôle, brief à relire, sources en désaccord), faux.
 */
function retenuPourB06Seul(
  contenu: Extract<IssueContenu, { issue: "a_relire" }>["contenu"],
  mesure: MesureTitre,
): boolean {
  const corrections = contenu.correctionsARelire ?? [];
  if (!corrections.some(estB06NonBranche) || contenu.motifRelecture !== undefined) return false;
  if (mesure.trace?.brief?.relectureHumaineObligatoire === true) return false;
  if (mesure.trace?.faits?.some((f) => f.enonce.startsWith(MARQUE_DESACCORD))) return false;
  // Un renvoi en réécriture dit un défaut demandé, pas resté : ce qui reste est dans les corrections.
  if (
    mesure.refus?.some((r) => r.role !== "porte" && !r.motif.startsWith("Renvoi en réécriture ("))
  )
    return false;
  return corrections.every((c) => {
    if (c.probleme === "phrase_retiree" || c.probleme.startsWith("affirmation_")) return false;
    if (c.probleme.startsWith("arret_chaine")) return ARRET_NON_BRANCHE.test(c.attendu);
    if (c.nature !== "doute") return true;
    return c.demandeePar === "porte" && [B05_NON_BRANCHE, B06_NON_BRANCHE].includes(c.probleme);
  });
}

export function analyserIssue(
  id: string,
  titre: string,
  mesure: MesureTitre,
): Omit<LigneEssai, "id" | "titre"> {
  const { issue } = mesure;
  const base = { jetonsEntree: mesure.jetonsEntree, jetonsSortie: mesure.jetonsSortie };
  if (issue.issue === "a_relire") {
    const c = issue.contenu;
    const fond: string[] = [];
    const forme: string[] = [];
    const nonJuges: string[] = [];
    for (const corr of c.correctionsARelire ?? []) {
      const texte = `${corr.demandeePar} : ${corr.probleme}`;
      if (estB06NonBranche(corr)) {
        nonJuges.push(texte);
        continue;
      }
      // Code inconnu d'une correction d'un article DÉPOSÉ : classé comme avant (la chaîne : forme).
      (classerProbleme(corr.probleme) === "fond" ? fond : forme).push(texte);
    }
    const saufB06 =
      c.relectureObligatoire === true && fond.length === 0 && retenuPourB06Seul(c, mesure);
    // Même règle que content-publish-worker.ts : seul `relectureObligatoire` retient l'article.
    const retenu = c.relectureObligatoire === true && !saufB06;
    const aRelire =
      retenu && fond.length === 0
        ? [
            (c.correctionsARelire ?? []).some((x) => x.probleme === "phrase_retiree")
              ? "phrases retirées par la réparation mécanique (relecture obligatoire)"
              : c.motifRelecture === "avis_a_nuancer"
                ? "avis « à nuancer » (relecture obligatoire)"
                : "doute à lever (relecture obligatoire)",
          ]
        : [];
    return {
      ...base,
      etat: "a_relire",
      coutUsd: c.coutUsd,
      reecritures: c.reecrituresFaites,
      problemesFond: fond,
      ...(aRelire.length > 0 ? { aRelire } : {}),
      ...(nonJuges.length > 0 ? { nonJuges } : {}),
      avertissementsForme: forme,
      verdict:
        fond.length > 0
          ? "erreur à corriger"
          : retenu
            ? "à relire"
            : saufB06
              ? "bon, sauf B06 non jugé dans l'essai"
              : "rien à signaler",
      fondPublieSansRelecture: !retenu && fond.length > 0,
    };
  }
  if (issue.issue === "abandonne") {
    const reecritures = mesure.reecritures ?? 0;
    const abandon = { ...base, etat: "abandonne" as const, coutUsd: issue.coutUsd, reecritures };
    if (mesure.arretEssai === true) {
      return {
        ...abandon,
        problemesFond: [],
        avertissementsForme: [],
        verdict: "arrêté par le plafond de l'essai",
        fondPublieSansRelecture: false,
      };
    }
    if (issue.code === "autre" && issue.raison.startsWith("Erreur inattendue")) {
      return {
        ...abandon,
        problemesFond: [],
        avertissementsForme: [],
        verdict: "incident technique",
        fondPublieSansRelecture: false,
      };
    }
    const { classe, texte } = causeAbandon(issue.code, issue.raison, mesure.refus ?? []);
    return {
      ...abandon,
      problemesFond: classe === "fond" ? [texte] : [],
      avertissementsForme: classe === "forme" ? [texte] : [],
      ...(classe === null ? { causesNonDeterminees: [texte] } : {}),
      verdict:
        classe === "fond"
          ? "erreur à corriger"
          : classe === "forme"
            ? "bloqué pour la FORME"
            : "cause non déterminée",
      fondPublieSansRelecture: false,
    };
  }
  void id;
  void titre;
  return {
    ...base,
    etat: issue.issue,
    coutUsd: issue.coutUsd,
    reecritures: mesure.reecritures ?? 0,
    problemesFond: [],
    avertissementsForme: [],
    verdict: "non jugé",
    fondPublieSansRelecture: false,
  };
}

function texteDArticle(a: {
  readonly directAnswer: string;
  readonly bodyHtml: string;
  readonly faq: ReadonlyArray<{ readonly question: string; readonly answer: string }>;
}): string {
  const faq = a.faq.map((f) => `Q : ${f.question}\nR : ${f.answer}`).join("\n\n");
  return masquerSecrets(
    `RÉPONSE DIRECTE\n${a.directAnswer}\n\nCORPS\n${a.bodyHtml}\n\nFAQ\n${faq || "(aucune)"}\n`,
  );
}

export const nomTexteConserve = (id: string): string => `C44-TEXTE-CONSERVE-${id}.txt`;

export const nomTexteARelire = (id: string): string => `C44-TEXTE-A-RELIRE-${id}.txt`;

/** Écrit les textes gardés ou à relire à côté du rapport (le workflow envoie tout ce dossier en artefact). */
export function ecrireTextesConserves(b: BilanEssai, dossier: string): string[] {
  return b.lignes.flatMap((x) =>
    [
      [nomTexteConserve(x.id), x.texteConserve],
      [nomTexteARelire(x.id), x.texteARelire],
      [nomTrace(x.id), x.trace],
      [nomDossier(x.id), x.dossier],
    ].flatMap(([nom, texte]) => {
      if (texte === undefined) return [];
      writeFileSync(join(dossier, nom!), texte);
      return [nom!];
    }),
  );
}

// ── Exécution ───────────────────────────────────────────────────────────────────────────────────

export async function executerEssai(args: {
  readonly mode: "sec" | "vrai";
  readonly ids: readonly string[];
  readonly lancer: Lanceur;
  readonly plafondUsd?: number;
  readonly plan?: ReadonlyArray<SujetPlan365>;
  readonly interrupteursPoses?: readonly string[];
}): Promise<BilanEssai> {
  // Le plafond ne peut qu'être resserré par l'appelant (tests), jamais relevé au-delà du 3 $ en dur.
  const plafond = Math.min(args.plafondUsd ?? PLAFOND_ESSAI_USD, PLAFOND_ESSAI_USD);
  const plan = args.plan ?? PLAN_ESSAI;
  const lignes: LigneEssai[] = [];
  const restants: TitreRestant[] = [];
  let total = 0;
  let arret = false;
  for (const id of args.ids) {
    const sujet = plan.find((s) => s.id === id);
    if (!sujet) throw new Error(`Titre inconnu du plan : ${id}`);
    if (arret || total >= plafond - 1e-9) {
      arret = true;
      restants.push({ id, titre: sujet.question });
      continue;
    }
    const besoin = besoinDepuisSujetPlan365(sujet, `essai-${id}`);
    const mesure = await args.lancer(besoin, sujet, plafond - total);
    const ligne: LigneEssai = {
      id,
      titre: sujet.question,
      ...analyserIssue(id, sujet.question, mesure),
      ...(mesure.appels ? { appels: mesure.appels } : {}),
      ...(mesure.diagnosticCollecte ? { diagnosticCollecte: mesure.diagnosticCollecte } : {}),
      ...(mesure.refus?.length ? { refus: mesure.refus } : {}),
      ...(mesure.reparations?.length ? { reparations: mesure.reparations } : {}),
      ...(mesure.traces?.length ? { traces: mesure.traces } : {}),
      ...(mesure.issue.issue === "abandonne" && mesure.issue.texteConserve
        ? { texteConserve: texteDArticle(mesure.issue.texteConserve) }
        : {}),
      ...(mesure.trace
        ? { trace: texteTrace(id, sujet.question, mesure.trace, mesure.issue) }
        : {}),
      ...(mesure.dossier ? { dossier: jsonMasque(mesure.dossier) } : {}),
      // En mode sec, l'article est simulé : aucun texte à écrire.
      ...(args.mode === "vrai" && mesure.issue.issue === "a_relire"
        ? { texteARelire: texteDArticle(mesure.issue.contenu.article) }
        : {}),
    };
    lignes.push(ligne);
    // Un appel payé puis perdu n'est pas dans le coût de l'article, mais il est bien dépensé.
    const depense = Math.max(ligne.coutUsd, mesure.depenseUsd ?? 0);
    total += depense;
    if (ligne.verdict === ARRET_BUDGET)
      restants.push({ id, titre: sujet.question, coutUsd: depense });
  }
  return {
    mode: args.mode,
    lignes,
    totalUsd: total,
    plafondUsd: plafond,
    arretPlafond: restants.length > 0,
    restants,
    interrupteursPoses: args.interrupteursPoses ?? [],
  };
}

// ── Affichage et résumé ─────────────────────────────────────────────────────────────────────────

const usd = (v: number): string => `${v.toFixed(2)} $`;
const ligneRestante = (r: TitreRestant): string =>
  r.coutUsd === undefined
    ? `${r.titre} (jamais lancé)`
    : `${r.titre} (arrêté en cours, ${usd(r.coutUsd)} dépensés)`;

/** Détail d'un titre : coût par rôle, puis par appel, puis diagnostic de la collecte. */
export function detailLigne(x: LigneEssai): string[] {
  const l: string[] = [];
  const parRole = new Map<RoleChaine, { cout: number; appels: number }>();
  for (const a of x.appels ?? []) {
    const r = parRole.get(a.role) ?? { cout: 0, appels: 0 };
    parRole.set(a.role, { cout: r.cout + a.coutUsd, appels: r.appels + 1 });
  }
  if (parRole.size > 0) {
    const roles = [...parRole].map(([r, v]) => `${r} ${usd(v.cout)} (${v.appels} appel(s))`);
    l.push(`coût par rôle : ${roles.join(", ")}`);
  }
  (x.appels ?? []).forEach((a, i) => {
    const m = a.mesure;
    const detail = m
      ? `entrée ${m.jetonsEntree} plein tarif + ${m.jetonsCacheEcrits} écrits en cache + ${m.jetonsCacheLus} relus du cache, sortie ${m.jetonsSortie} ; ` +
        `${m.recherches} recherche(s), ${m.lectures} lecture(s), ${m.requetes} requête(s)${m.miseEnForme ? " dont la mise en forme" : ""}`
      : `entrée ${a.jetonsEntree}, sortie ${a.jetonsSortie} ; appel en échec, compté à sa réservation s'il n'a pas été soldé`;
    l.push(`appel ${i + 1}, ${a.role} : ${usd(a.coutUsd)} ; ${detail}`);
  });
  (x.refus ?? []).forEach((r, i) => {
    l.push(
      `refus ${i + 1} : rôle ${r.role} · code ${r.code} · motif : ${r.motif} · ` +
        `critère : ${r.critere ?? "aucun"} · preuve : ${r.preuve ?? "aucune"}`,
    );
  });
  l.push(...(x.traces ?? []));
  l.push(...(x.reparations ?? []));
  if (x.texteConserve !== undefined) l.push(`texte conservé : fichier ${nomTexteConserve(x.id)}`);
  if (x.texteARelire !== undefined) l.push(`texte à relire : fichier ${nomTexteARelire(x.id)}`);
  if (x.trace !== undefined) l.push(`trace : fichier ${nomTrace(x.id)}`);
  if (x.dossier !== undefined) l.push(`dossier : fichier ${nomDossier(x.id)}`);
  if (x.diagnosticCollecte) l.push(...masquerSecrets(x.diagnosticCollecte).split("\n"));
  return l;
}

export function afficherBilan(b: BilanEssai): string {
  const l: string[] = [];
  l.push(`Essai de la chaîne souple (mode ${b.mode === "sec" ? "SEC, appels simulés" : "VRAI"})`);
  if (b.interrupteursPoses.length > 0)
    l.push(`Interrupteurs posés dans ce processus : ${b.interrupteursPoses.join(", ")}`);
  l.push(`Plafond réel : ${PLAFOND_REEL_TEXTE}.`);
  l.push("L'essai ne reproduit pas :");
  for (const n of NON_REPRODUIT) l.push(`  - ${n}`);
  for (const x of b.lignes) {
    l.push(
      `- ${x.id} · ${x.etat} · ${usd(x.coutUsd)} (${x.jetonsEntree} jetons entrée, ${x.jetonsSortie} sortie) · ` +
        `${x.reecritures} réécriture(s) · FOND : ${x.problemesFond.length} · FORME : ${x.avertissementsForme.length} · ${x.verdict}${x.fondPublieSansRelecture ? ` · ⚠ ${DRAPEAU_FOND_PUBLIE}` : ""}`,
    );
    for (const p of x.problemesFond) l.push(`    FOND   ${p}`);
    for (const p of x.aRelire ?? []) l.push(`    À RELIRE  ${p}`);
    for (const p of x.nonJuges ?? []) l.push(`    NON JUGÉ DANS L'ESSAI  ${p}`);
    for (const p of x.avertissementsForme) l.push(`    FORME  ${p}`);
    for (const p of x.causesNonDeterminees ?? []) l.push(`    CAUSE NON DÉTERMINÉE  ${p}`);
    for (const d of detailLigne(x)) l.push(`    ${d}`);
  }
  l.push(`TOTAL : ${usd(b.totalUsd)} sur un plafond de ${usd(b.plafondUsd)}`);
  if (b.arretPlafond) {
    l.push(`ARRÊT : plafond atteint. Reste à faire (${b.restants.length}) :`);
    for (const r of b.restants) l.push(`  - ${r.id} ${ligneRestante(r)}`);
  }
  return l.join("\n");
}

const echapper = (s: string): string => s.replace(/\|/g, "\\|").replace(/\r?\n/g, " ");

/** Résumé markdown : titre, coût, avertissements, verdict. Aucun nom de client, aucune adresse de console. */
export function resumeMarkdown(b: BilanEssai, date: string): string {
  const l: string[] = [];
  l.push("# C44 : résultat de l'essai de la chaîne souple", "");
  l.push(
    `Mode : ${b.mode === "sec" ? "SEC (appels simulés, aucun coût réel)" : "VRAI (appels payants)"} · date : ${date}`,
    "",
  );
  if (b.restants.length > 0)
    l.push(
      `**${b.restants.length} titre(s) demandé(s) non traité(s) (plafond atteint)** : voir « Reste à faire ».`,
      "",
    );
  l.push("## Ce que l'essai ne reproduit pas", "");
  for (const n of NON_REPRODUIT) l.push(`- ${n}`);
  l.push(`- Plafond réel : ${PLAFOND_REEL_TEXTE}.`);
  if (b.interrupteursPoses.length > 0)
    l.push(`- Interrupteurs posés dans ce processus : ${b.interrupteursPoses.join(", ")}.`);
  l.push("");
  const traites = b.lignes.filter((x) => x.verdict !== ARRET_BUDGET);
  l.push("## Publiés avec avertissements", "");
  l.push("| Identifiant | Titre | Coût | Avertissements de FORME | Verdict |");
  l.push("| --- | --- | --- | --- | --- |");
  for (const x of traites.filter((t) => t.etat === "a_relire")) {
    const av =
      x.avertissementsForme.length > 0 ? x.avertissementsForme.map(echapper).join(" ; ") : "aucun";
    const verdict = x.fondPublieSansRelecture ? `${x.verdict} ⚠ ${DRAPEAU_FOND_PUBLIE}` : x.verdict;
    l.push(`| ${x.id} | ${echapper(x.titre)} | ${usd(x.coutUsd)} | ${av} | ${verdict} |`);
  }
  l.push("");
  const autres = traites.filter((t) => t.etat !== "a_relire");
  if (autres.length > 0) {
    l.push("## Abandonnés ou non jugés (rien n'est déposé)", "");
    l.push("| Identifiant | Titre | Coût | État | Verdict |");
    l.push("| --- | --- | --- | --- | --- |");
    for (const x of autres) {
      l.push(`| ${x.id} | ${echapper(x.titre)} | ${usd(x.coutUsd)} | ${x.etat} | ${x.verdict} |`);
    }
    l.push("");
  }
  const fonds = b.lignes.filter((x) => x.problemesFond.length > 0);
  l.push("## Erreurs à corriger", "");
  if (fonds.length === 0) l.push("Aucune.");
  for (const x of fonds) l.push(`- ${x.id} : ${x.problemesFond.map(echapper).join(" ; ")}`);
  l.push("");
  const aRelire = b.lignes.filter((x) => x.verdict === "à relire");
  l.push("## À relire", "");
  if (aRelire.length === 0) l.push("Aucun.");
  for (const x of aRelire) l.push(`- ${x.id} : ${(x.aRelire ?? []).map(echapper).join(" ; ")}`);
  l.push("");
  const nonJugees = b.lignes.filter((x) => (x.nonJuges?.length ?? 0) > 0);
  if (nonJugees.length > 0) {
    l.push("## Non jugé dans l'essai", "");
    for (const x of nonJugees) l.push(`- ${x.id} : ${x.nonJuges!.map(echapper).join(" ; ")}`);
    l.push("");
  }
  const inconnues = b.lignes.filter((x) => (x.causesNonDeterminees?.length ?? 0) > 0);
  if (inconnues.length > 0) {
    l.push("## Cause non déterminée", "");
    for (const x of inconnues)
      l.push(`- ${x.id} : ${x.causesNonDeterminees!.map(echapper).join(" ; ")}`);
    l.push("");
  }
  l.push("## Coût", "");
  l.push(
    `Total : ${usd(b.totalUsd)} sur un plafond de ${usd(b.plafondUsd)} (${PLAFOND_REEL_TEXTE}).`,
  );
  if (traites.length > 0) {
    const tries = traites.map((x) => x.coutUsd).sort((a, c) => a - c);
    l.push(`Médiane par article : ${usd(tries[Math.floor(tries.length / 2)]!)}.`);
  }
  const details = b.lignes.filter((x) => detailLigne(x).length > 0);
  if (details.length > 0) l.push("", "## Détail par titre : coût et collecte de faits");
  for (const x of details) {
    // Bloc de code : ni lien ni mise en forme ne viennent d'un texte lu sur le web.
    l.push("", `### ${x.id}`, "", "```text");
    l.push(...detailLigne(x).map((d) => d.replace(/`{3,}/g, "…")));
    l.push("```");
  }
  if (b.arretPlafond) {
    l.push("", "## Reste à faire (plafond atteint)", "");
    for (const r of b.restants) l.push(`- ${r.id} : ${echapper(ligneRestante(r))}`);
  }
  l.push("");
  return l.join("\n");
}

/**
 * Code de sortie : 1 si un titre demandé n'est pas traité (plafond), ou si une ligne est bloquée pour la
 * FORME, non retenue avec du FOND (drapeau), en incident technique, ou « non jugé » en mode vrai.
 */
export function codeSortie(b: BilanEssai): 0 | 1 {
  return b.restants.length > 0 ||
    b.lignes.some(
      (x) =>
        x.verdict === "bloqué pour la FORME" ||
        x.verdict === "incident technique" ||
        x.verdict === "cause non déterminée" ||
        x.fondPublieSansRelecture ||
        (b.mode === "vrai" && x.verdict === "non jugé"),
    )
    ? 1
    : 0;
}

// ── Mode SEC : appels simulés, déterministes ────────────────────────────────────────────────────

function empreinte(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

/** Lanceur simulé : coût, réécritures et avertissements dérivés de l'identifiant. Aucun appel externe. */
export function creerLanceurSec(coutSimuleUsd?: number): Lanceur {
  return async (besoin, sujet) => {
    const h = empreinte(sujet.id);
    const cout = coutSimuleUsd ?? 0.3 + (h % 40) / 100;
    const entree = 60000 + (h % 20000);
    const sortie = 9000 + (h % 4000);
    const contenu = {
      contenuId: besoin.contenuId,
      titre: sujet.question,
      metaDescription: "Description simulée.",
      article: {
        directAnswer: "Réponse simulée.",
        bodyHtml: "<p>Simulé.</p>",
        faq: [],
        h1DansSortieBrute: false,
      },
      faits: [],
      note: 80,
      versionPorte: "simulee",
      reecrituresFaites: h % 2,
      coutUsd: cout,
      relectureObligatoire: false,
      correctionsARelire:
        h % 3 === 0
          ? []
          : [
              {
                section: "global" as const,
                probleme: "meta_longueur",
                attendu: "160 caractères",
                demandeePar: "editeur" as const,
              },
            ],
    };
    return { issue: { issue: "a_relire", contenu }, jetonsEntree: entree, jetonsSortie: sortie };
  };
}

// ── Mode VRAI : ports réels de lecture, ports d'écriture en mémoire ─────────────────────────────

type EnvEssai = Record<string, string | undefined>;

/**
 * Vérifie l'interrupteur général et ceux des rôles utilisés ; POSE ceux qui manquent dans cet
 * environnement (celui du seul processus de l'essai : hors prod, écritures en mémoire). Rend la liste
 * des variables posées, à afficher en tête de sortie.
 */
export function preparerInterrupteursEssai(env: EnvEssai = process.env): string[] {
  const poses: string[] = [];
  if (!chaineAllumee(env)) {
    env[INTERRUPTEUR_CHAINE] = "true";
    poses.push(INTERRUPTEUR_CHAINE);
  }
  for (const r of ROLES_ESSAI) {
    if (!roleAllume(r, env)) {
      const nom = `CONTENT_CHAINE_ROLE_${r.toUpperCase()}`;
      env[nom] = "true";
      poses.push(nom);
    }
  }
  const manquants = ROLES_ESSAI.filter((r) => !roleAllume(r, env));
  if (!chaineAllumee(env) || manquants.length > 0)
    throw new Error(`Interrupteurs de la chaîne impossibles à poser : ${manquants.join(", ")}`);
  return poses;
}

/** Force les URL stub : l'essai ne touche jamais une vraie base ni un vrai Redis. */
export function forcerUrlsStub(env: EnvEssai = process.env): void {
  env["DATABASE_URL"] = "postgresql://stub:stub@stub.invalid:5432/stub";
  env["REDIS_URL"] = "redis://stub.invalid:6379";
  env["SKIP_ENV_VALIDATION"] = "true";
  env["BULLMQ_DISABLED"] = "true";
}

/** Réservation et solde injectés dans l'appel réel (factices, en mémoire, gardés par le budget). */
export interface PortsFinanciersEssai {
  readonly reserver: (
    req: { model: string; systemPrompt: string; userPrompt: string; maxTokens: number },
    role: unknown,
    maintenant: Date,
    fraisFixesUsd: number,
    roleLedger: string,
  ) => Promise<unknown>;
  readonly solder: (
    id: string,
    cout: number,
    jetons: { input: number; output: number },
  ) => Promise<void>;
}

export interface DependancesLanceurVrai {
  readonly lancerContenu: (besoin: Besoin, ports: PortsChaine) => Promise<IssueContenu>;
  /** Construit l'appel modèle ; `appeler` injectable (le vrai : `creerAppelModeleChaine`). */
  readonly creerAppel: (financiers: PortsFinanciersEssai) => AppelModele;
  readonly portsLecture: Pick<PortsChaine, "testerLien" | "reparerAvantPorte" | "appelerPorte">;
  /** Écrit le dossier d'un titre au fil de l'eau (mode vrai : à côté du rapport). */
  readonly conserverDossier?: (id: string, json: string) => void;
}

/**
 * Lanceur du mode vrai, à dépendances injectables. Chaque appel est refusé AVANT départ si dépense
 * soldée + réservations en cours + pire coût > budget restant ; la même vérification est faite dans la
 * réservation factice, ce qui couvre aussi les reprises `pause_turn`. Une réservation jamais soldée
 * (appel en échec, reprise refusée) reste comptée : un appel a pu être payé.
 */
export function creerLanceurAvecDependances(deps: DependancesLanceurVrai): Lanceur {
  return async (besoin, sujet, budgetRestantUsd) => {
    let entree = 0;
    let sortie = 0;
    let depense = 0;
    let reecritures = 0;
    let arretEssai = false;
    const appels: AppelEssai[] = [];
    let diagnosticCollecte: string | undefined;
    const refus: RefusEssai[] = [];
    const reparations: string[] = [];
    const traces: string[] = [];
    const echanges: EchangeTrace[] = [];
    const verdictsVerificateur: DefautVerificateur[] = [];
    let briefVu: BriefPret | undefined;
    let faitsVus: TraceMesure["faits"];
    let dernierArticle: ArticleRedige | undefined;
    let faitsEntiers: DossierTitre["faits"];
    const pagesLues = new Map<string, string>();
    const dossierCourant = (): DossierTitre | undefined =>
      briefVu === undefined && faitsEntiers === undefined && pagesLues.size === 0
        ? undefined
        : {
            id: sujet.id,
            date: new Date().toISOString(),
            ...(briefVu ? { brief: briefVu } : {}),
            ...(faitsEntiers ? { faits: faitsEntiers } : {}),
            sources: [...pagesLues].map(([url, texte]) => ({ url, texte })),
          };
    const conserver = (): void => {
      const d = dossierCourant();
      if (!d || !deps.conserverDossier) return;
      try {
        deps.conserverDossier(sujet.id, jsonMasque(d));
      } catch (e) {
        // Le dossier sert au rejeu : son échec d'écriture n'arrête pas un essai déjà payé.
        console.warn(
          `Dossier ${sujet.id} non écrit : ${e instanceof Error ? e.message : "erreur"}`,
        );
      }
    };
    /** Réservations prises et pas encore soldées. */
    const enCours = new Map<string, number>();
    let reservations = 0;
    let courante: { readonly requete: RequeteModele; passes: number } | null = null;
    const engage = () => depense + [...enCours.values()].reduce((a, b) => a + b, 0);
    const refuser = (coutMax: number, role: RoleChaine | null): void => {
      if (engage() + coutMax > budgetRestantUsd + 1e-9) {
        arretEssai = true;
        throw new PlafondAtteintError("Plafond de l'essai atteint", role);
      }
    };
    const appelReel = deps.creerAppel({
      reserver: async (req, _role, _m, fraisFixesUsd) => {
        const production =
          estimerCoutMax(req.model, {
            system: req.systemPrompt,
            user: req.userPrompt,
            maxTokens: req.maxTokens,
          }) + fraisFixesUsd;
        // Première passe : l'appel entier, mise en forme comprise. Suivantes : reprises d'un tour en pause.
        const pire = courante
          ? pireCoutAppelUsd(req.model, courante.requete, courante.passes > 0)
          : 0;
        const montant = Math.max(production, pire);
        refuser(montant, null);
        if (courante) courante.passes += 1;
        reservations += 1;
        const id = `essai-${reservations}`;
        enCours.set(id, montant);
        return { reservation: { id } };
      },
      solder: async (id, cout, jetons) => {
        enCours.delete(id);
        depense += cout;
        entree += jetons.input;
        sortie += jetons.output;
      },
    });
    const appel: AppelModele = async (requete) => {
      refuser(pireCoutAppelUsd(requete.modele, requete), requete.role);
      courante = { requete, passes: 0 };
      const avant = { depense: engage(), entree, sortie };
      let mesure: MesureAppel | undefined;
      try {
        const reponse = await appelReel(requete);
        mesure = reponse.mesure;
        const recu =
          requete.role === "verificateur" ? articleDepuisDemande(requete.user) : undefined;
        echanges.push({
          role: requete.role,
          reponse: reponse.texte,
          ...(reponse.sources?.length
            ? {
                sources: reponse.sources.map((p) => ({
                  url: p.url,
                  texte: (p.texte ?? "").slice(0, EXTRAIT_TRACE_MAX),
                })),
              }
            : {}),
          ...(recu ? { article: recu } : {}),
        });
        if (requete.role === "collecteur" && reponse.sources?.length) {
          for (const p of reponse.sources) {
            const texte = (p.texte ?? "").slice(0, EXTRAIT_TRACE_MAX);
            if (texte.length >= (pagesLues.get(p.url)?.length ?? 0)) pagesLues.set(p.url, texte);
          }
          conserver();
        }
        return reponse;
      } finally {
        courante = null;
        appels.push({
          role: requete.role,
          coutUsd: engage() - avant.depense,
          jetonsEntree: entree - avant.entree,
          jetonsSortie: sortie - avant.sortie,
          ...(mesure ? { mesure } : {}),
        });
      }
    };
    const ports: PortsChaine = {
      appel,
      consignes: { conviction: true, registre: "direct" },
      // Base factice : aucun passage, et le compte rendu le dit. La fiche Journée IA sert quand même.
      connaissances: async ({ sujet: titre }) => ({
        passages: [],
        mode: "aucun, essai sans base",
        ficheJourneeIA: consigneJourneeIA(titre),
      }),
      maintenant: () => new Date(),
      urlSite: "https://axion-ia.com",
      urlCouvrante: () => null,
      pageProprietaire: () => null,
      ...deps.portsLecture,
      enregistrerRefus: async (ligne) => {
        refus.push(refusDepuisLigne(ligne));
        if (ligne.role === "collecteur" && ligne.preuve) diagnosticCollecte = ligne.preuve;
      },
      journaliser: async (e) => {
        const m = /^réécriture (\d+)/.exec(e.detail ?? "");
        if (m) reecritures = Math.max(reecritures, Number(m[1]));
        if (e.detail?.startsWith("collecte :")) diagnosticCollecte = e.detail;
        if (e.detail?.startsWith("réparation sans appel"))
          reparations.push(surUneLigne(e.detail, 600));
        if (e.detail && DETAILS_REPRIS.test(e.detail)) traces.push(surUneLigne(e.detail, 600));
        traces.push(...(e.defauts ?? []).map(ligneDefautVerificateur));
        verdictsVerificateur.push(...(e.defauts ?? []));
      },
      deposerEnRelecture: async () => undefined,
      // Écritures en mémoire, pour la trace seulement.
      memoriserBrief: async (_, b) => {
        briefVu = b;
        conserver();
      },
      memoriserFaits: async (_, f) => {
        faitsEntiers = f;
        conserver();
        faitsVus = f.map((x) =>
          x.extrait.length > EXTRAIT_TRACE_MAX
            ? { ...x, extrait: x.extrait.slice(0, EXTRAIT_TRACE_MAX), extraitTronque: true }
            : x,
        );
      },
      memoriserArticle: async (_, a) => {
        dernierArticle = a;
      },
    };
    let issue: IssueContenu;
    try {
      issue = await deps.lancerContenu(besoin, ports);
    } catch (e) {
      if (e instanceof ChaineEteinteError)
        throw new Error(`Chaîne éditoriale éteinte malgré les interrupteurs posés : ${e.message}`);
      throw e;
    }
    const dossierFinal = dossierCourant();
    return {
      issue,
      ...(dossierFinal ? { dossier: dossierFinal } : {}),
      jetonsEntree: entree,
      jetonsSortie: sortie,
      reecritures,
      arretEssai,
      depenseUsd: engage(),
      appels,
      ...(diagnosticCollecte !== undefined ? { diagnosticCollecte } : {}),
      ...(refus.length > 0 ? { refus } : {}),
      ...(reparations.length > 0 ? { reparations } : {}),
      ...(traces.length > 0 ? { traces } : {}),
      trace: {
        date: new Date().toISOString(),
        ...(briefVu ? { brief: briefVu } : {}),
        ...(faitsVus ? { faits: faitsVus } : {}),
        echanges,
        verdictsVerificateur,
        ...(dernierArticle ? { dernierArticle } : {}),
      },
    };
  };
}

async function creerLanceurVrai(dossierSortie: string): Promise<Lanceur> {
  // Imports tardifs : le mode sec ne charge ni client Anthropic ni base.
  forcerUrlsStub();
  const { lancerContenu } = await import("@/server/content-gen/chaine/orchestrateur");
  const { creerAppelModeleChaine } =
    await import("@/server/content-gen/chaine/branchement/appel-modele-io");
  const { testerLienExterne } = await import("@/server/content-gen/chaine/branchement/ports-io");
  const { contenuPorteDepuisEntree, sortiePorteDepuisVerdict } =
    await import("@/server/content-gen/chaine/branchement/porte-adaptateur");
  const { reparerFormeAvantPorte } =
    await import("@/server/content-gen/chaine/branchement/reparation-forme");
  const { evaluerPorte } = await import("@/server/content-gen/porte-qualite/porte");
  const { contexteDepuisEnv, reglagesDepuisConfig } =
    await import("@/server/content-gen/porte-qualite/observation");

  const maintenant = new Date();
  return creerLanceurAvecDependances({
    lancerContenu,
    conserverDossier: (id, json) => writeFileSync(join(dossierSortie, nomDossier(id)), json),
    creerAppel: (f) =>
      creerAppelModeleChaine("essai-c44", "blog_article", {
        env: { ...process.env, DATABASE_URL: "essai-sans-base" },
        reserver: f.reserver as never,
        solder: f.solder as never,
      }),
    portsLecture: {
      testerLien: (url) => testerLienExterne(url),
      reparerAvantPorte: (e) => reparerFormeAvantPorte(e, "blog_article"),
      appelerPorte: async (e) => {
        try {
          const contenu = contenuPorteDepuisEntree(e, "blog_article", maintenant);
          if (!contenu) return { etat: "erreur", message: "contenu inexploitable pour la porte" };
          const ctx = contexteDepuisEnv(reglagesDepuisConfig(null), maintenant, process.env);
          return {
            etat: "ok",
            sortie: sortiePorteDepuisVerdict(evaluerPorte(contenu, ctx)),
            coutUsd: 0,
          };
        } catch (err) {
          return {
            etat: "erreur",
            message: err instanceof Error ? err.message.slice(0, 200) : "erreur",
          };
        }
      },
    },
  });
}

// ── Rejeu gratuit ───────────────────────────────────────────────────────────────────────────────

export interface RejeuTitre {
  readonly id: string;
  readonly source: string;
  readonly bloquants: string[];
  readonly avertissements: string[];
  /** Avis du vérificateur qui sont des doutes (phrase sensible à nuancer ou non examinée). */
  readonly doutes: string[];
  readonly reparations: string[];
  readonly nonRejoue: string[];
  /** B03 passe avec les marqueurs et échoue sans eux ; `null` si non calculé. */
  readonly retenuPointFinal: boolean | null;
}

/** Ancien fichier « texte conservé » : blocs RÉPONSE DIRECTE, CORPS, FAQ (Q : / R :). */
export function articleDepuisTexte(texte: string): ArticleRedige | null {
  const m = /^RÉPONSE DIRECTE\n([\s\S]*?)\n\nCORPS\n([\s\S]*?)\n\nFAQ\n([\s\S]*)$/.exec(
    texte.replace(/\r\n/g, "\n"),
  );
  if (!m) return null;
  const faq = [...m[3]!.matchAll(/^Q : (.*)\nR : ([\s\S]*?)(?=\n\nQ : |\s*$)/gm)].map((x) => ({
    question: x[1]!,
    answer: x[2]!.trim(),
  }));
  return { directAnswer: m[1]!, bodyHtml: m[2]!, faq, h1DansSortieBrute: false };
}

/** Codes du contrôle du rédacteur qui n'ont pas de sens sans le dossier ou sans le plan. */
const SANS_DOSSIER: ReadonlySet<string> = new Set([
  "chiffre_hors_dossier",
  "chiffre_sans_source",
  "lien_non_autorise",
]);
const SANS_PLAN: ReadonlySet<string> = new Set([
  "ordre_plan",
  "longueur_hors_fourchette",
  "ouverture_absente",
  "ouverture_non_autonome",
]);

async function chargerControles() {
  // Un import à la fois : lancés ensemble, ils se bloquent sous vitest (modules qui s'importent en rond).
  return {
    redacteur: await import("@/server/content-gen/chaine/roles/redacteur"),
    commun: await import("@/server/content-gen/chaine/roles/commun"),
    verif: await import("@/server/content-gen/chaine/roles/verificateur-faits"),
    reparation: await import("@/server/content-gen/chaine/reparation-fond"),
    orchestrateur: await import("@/server/content-gen/chaine/orchestrateur"),
    seo: await import("@/server/content-gen/chaine/roles/seo-article"),
    porte: await import("@/server/content-gen/chaine/branchement/porte-adaptateur"),
    forme: await import("@/server/content-gen/chaine/branchement/reparation-forme"),
    obs: await import("@/server/content-gen/porte-qualite/observation"),
    evaluation: await import("@/server/content-gen/porte-qualite/porte"),
    contrat: await import("@/server/content-gen/chaine/contrat-porte"),
    doctrine: await import("@/server/content-gen/porte-qualite/criteres/doctrine"),
  };
}

type Controles = Awaited<ReturnType<typeof chargerControles>>;

/** B03 passe avec les marqueurs d'apport et échoue sans eux, comme au point final de publication. */
function retenuAuPointFinal(
  c: Controles,
  contenu: Parameters<Controles["doctrine"]["evaluerB03"]>[0],
): boolean {
  const nu = (h: string): string => h.replace(/<!--(?:apport:[A-D]|\/apport)-->/g, "");
  const sansMarqueurs = {
    ...contenu,
    corpsHtml: nu(contenu.corpsHtml),
    champsSupplementaires: Object.fromEntries(
      Object.entries(contenu.champsSupplementaires).map(([k, v]) => [k, nu(v ?? "")]),
    ),
  };
  return (
    c.doctrine.evaluerB03(contenu).statut === "ok" &&
    c.doctrine.evaluerB03(sansMarqueurs).statut === "echec"
  );
}

/** Information seule : ni le classement ni le code de sortie n'en dépendent. */
const lignePointFinal = (retenu: boolean | null): string =>
  `Point final (B03 sans marqueurs) : ${
    retenu === null ? "non calculé" : retenu ? "retenu pour relecture" : "pas de retenue ajoutée"
  }.`;

/** Tous les contrôles faits par code sur un titre : tous les motifs, jamais le premier seulement. */
async function rejouerTitre(
  c: Controles,
  id: string,
  source: string,
  trace: TraceTitre | null,
  article: ArticleRedige,
  conserve: DossierTitre | null,
): Promise<RejeuTitre> {
  const bloquants: string[] = [];
  const avertissements: string[] = [];
  const doutes: string[] = [];
  const reparations: string[] = [];
  const nonRejoue: string[] = [];
  let retenuPointFinal: boolean | null = null;
  const sujet = PLAN_ESSAI.find((s) => s.id === id);
  // Le dossier conservé prime : ses extraits sont entiers. Ancien essai : la trace seule.
  const brief = conserve?.brief ?? trace?.brief;
  const faitsGardes = conserve?.faits ?? trace?.faits;
  const faits = faitsGardes ?? [];
  const dossier = faitsGardes !== undefined;
  const date = trace?.date ?? conserve?.date;
  const maintenant = date ? new Date(date) : new Date();
  const titre = brief?.structure.h1 ?? trace?.titre ?? sujet?.question ?? id;
  const motCle = brief?.brief.motCle ?? sujet?.motCle ?? titre;
  if (!dossier)
    nonRejoue.push(
      "dossier de faits absent : chiffres et liens non confrontés aux sources, réparation non rejouée",
    );
  if (!brief)
    nonRejoue.push("brief absent : plan, longueur et ouvertures des sections non contrôlés");

  // 1. Contrôles du rédacteur (`analyserArticle`).
  const { sections } = c.redacteur.decouperSections(article.bodyHtml);
  const entree = {
    brief: brief?.brief ?? { motCle, intention: "information", questions: [] },
    structure: brief?.structure ?? {
      h1: titre,
      planHn: sections.map((s) => ({
        type: "analyse",
        intitule: /<h2[^>]*>([\s\S]*?)<\/h2>/i.exec(s)?.[1] ?? "",
      })),
      gabaritCible: "guide",
      liensInternes: [],
      fourchetteMots: { min: 0, max: 100_000 },
      faqPrevue: [],
    },
    faits,
    maintenant,
    consignes: { conviction: true, registre: "direct" },
  } as unknown as Parameters<Controles["redacteur"]["analyserArticle"]>[0];
  const analyse = c.redacteur
    .analyserArticle(entree, article)
    .filter((p) => dossier || !SANS_DOSSIER.has(p.probleme))
    .filter((p) => brief || !SANS_PLAN.has(p.probleme));
  // Sans dossier, le nom d'une source citée dans un lien peut seul déclencher le code « avocat ».
  const texteArticle = [
    article.directAnswer,
    article.bodyHtml,
    ...article.faq.map((f) => `${f.question} ${f.answer}`),
  ].join(" ");
  const avocatDesSeulsLiens =
    !dossier &&
    !c.commun.verifierReglesMarque(texteArticle, c.commun.hrefsDe(texteArticle)).includes("avocat");
  for (const p of analyse)
    (c.commun.estCorrectionGrave(p) ? bloquants : avertissements).push(
      `rédaction, section ${String(p.section)} : ${p.probleme} (${p.attendu})` +
        (avocatDesSeulsLiens && p.probleme === "regle_de_marque" && /\bavocat\b/.test(p.attendu)
          ? " (code avocat venu du nom d'une source citée, dossier absent : à confirmer)"
          : ""),
    );

  // 2. Contrôle SEO (constats, jamais bloquants).
  for (const s of c.seo.controlerSeo({
    article,
    motCle,
    requetesSecondaires: [],
    planH2: brief?.structure.planHn.map((p) => p.intitule) ?? [],
    faits,
  }))
    avertissements.push(`seo : ${s.code} (${s.detail})`);

  // 3. Réparation de forme puis porte.
  try {
    let a = article;
    let metaDescription = c.orchestrateur.metaDescriptionDepuis(a.directAnswer);
    let metaTitre = brief?.structure.metaTitre;
    const rep = c.forme.reparerFormeAvantPorte(
      {
        titre,
        motCle,
        ...(metaTitre ? { metaTitre } : {}),
        metaDescription,
        article: a,
      },
      "blog_article",
    );
    if (rep.reparations.length > 0) {
      reparations.push(`forme avant la porte : ${rep.reparations.join(", ")}`);
      a = rep.article;
      metaDescription = rep.metaDescription;
      metaTitre = rep.metaTitre || undefined;
    }
    const pointCle = c.contrat.pointCleDepuis(a.directAnswer);
    const contenu = c.porte.contenuPorteDepuisEntree(
      {
        contenuId: id,
        titre,
        ...(metaTitre ? { metaTitreBrief: metaTitre } : {}),
        ...(sujet?.metaTitre ? { metaTitreImpose: sujet.metaTitre } : {}),
        metaDescription,
        ...(pointCle ? { pointCle } : {}),
        corps: c.orchestrateur.corpsPourPorte(a),
        dossierPreuves: faits.map((f) => ({
          enonce: f.enonce,
          extrait: f.extrait,
          url: f.url,
          editeur: f.editeur ?? "",
          datePublication: f.datePublication,
        })),
        brief: { requetePrincipale: motCle, intention: brief?.brief.intention ?? "information" },
        reecrituresFaites: 0,
      },
      "blog_article",
      maintenant,
    );
    if (!contenu) throw new Error("contenu inexploitable pour la porte");
    retenuPointFinal = retenuAuPointFinal(c, contenu);
    const sortie = c.porte.sortiePorteDepuisVerdict(
      c.evaluation.evaluerPorte(
        contenu,
        c.obs.contexteDepuisEnv(c.obs.reglagesDepuisConfig(null), maintenant, process.env),
      ),
    );
    const reserve = dossier && brief ? "" : " (dossier ou brief absent : à confirmer)";
    // Décision de la chaîne : seul le FOND bloque ; un critère de forme est un avertissement.
    for (const x of sortie.criteres) {
      if (x.etat === "ok") continue;
      const preuve = x.preuve ? ` · preuve : ${x.preuve}` : "";
      const ligne = `porte ${x.id} : ${x.raison}${preuve}${reserve}`;
      if (x.etat !== "echec") nonRejoue.push(ligne);
      else {
        const fond = c.contrat.estCritereBloquant(x.id) && c.contrat.estCritereFond(x.id);
        (fond ? bloquants : avertissements).push(ligne);
      }
    }
    nonRejoue.push("porte : réglages lus en base non rejoués (réglages par défaut)");
  } catch (e) {
    nonRejoue.push(`porte : ${e instanceof Error ? e.message.slice(0, 160) : "erreur"}`);
  }

  // 4. Jugement ENREGISTRÉ du vérificateur, contrôles du code, puis réparation.
  const recu = trace?.articleAvantReparation ?? null;
  const echanges = trace?.echanges.filter((e) => e.role === "verificateur") ?? [];
  const depuis = echanges.map((e) => e.article !== undefined).lastIndexOf(true);
  let duVerificateur: ReadonlyArray<Correction> = [];
  if (!recu || depuis < 0) {
    nonRejoue.push("jugement du modèle absent : faits non vérifiés");
  } else {
    const reponses = echanges.slice(depuis);
    let n = 0;
    try {
      const r = await c.verif.verifierFaits(
        {
          directAnswer: recu.directAnswer,
          bodyHtml: recu.bodyHtml,
          faq: recu.faq,
          faits,
          testerLien: async (url) => ({ statut: 200, urlFinale: url }),
          accepterLiensNonTestables: true,
        },
        async () => {
          const e = reponses[n++];
          if (!e) throw new Error("réponse enregistrée manquante");
          const sources = (e.sources ?? []).map((p) => ({ ...p, titre: "" }));
          return { texte: e.reponse, coutUsd: 0, sources };
        },
        new c.commun.CompteurCout(),
      );
      if (r.verdict === "illisible") bloquants.push(`vérificateur : ${r.raison}`);
      else {
        duVerificateur = r.corrections;
        for (const x of r.corrections)
          bloquants.push(`vérificateur (texte reçu, avant réparation) : ${x.probleme}`);
        for (const x of r.avertissements ?? []) {
          const doute = ["non_examinee", "a_nuancer_sensible"].includes(
            x.verification?.motif ?? "",
          );
          (doute ? doutes : avertissements).push(`vérificateur : ${x.probleme}`);
        }
      }
    } catch (e) {
      nonRejoue.push(
        `jugement du vérificateur : ${e instanceof Error ? e.message.slice(0, 160) : "erreur"}`,
      );
    }
    if (faits.some((f) => (f as { extraitTronque?: boolean }).extraitTronque))
      nonRejoue.push("extraits bornés dans la trace : un « extrait introuvable » est à confirmer");
  }

  // 5. Réparation mécanique (retraits seuls), essayée même si la chaîne ne l'a pas atteinte.
  if (dossier && brief) {
    const noter = (nom: string, r: ReturnType<Controles["reparation"]["reparerDefautsDeFond"]>) => {
      if (!r.ok) reparations.push(`réparation (${nom}) impossible : ${r.raison}`);
      else {
        reparations.push(`réparation (${nom}) possible : ${r.retraits.length} retrait(s)`);
        for (const x of r.retraits) reparations.push(`  ${x.nature} (${x.motif}) : « ${x.texte} »`);
      }
    };
    if (analyse.some((p) => c.commun.estCorrectionGrave(p)))
      noter("rédaction", c.reparation.reparerDefautsDeFond(entree, article, analyse));
    if (recu && duVerificateur.length > 0)
      noter(
        "vérificateur",
        c.reparation.reparerDefautsDuVerificateur(entree, recu, duVerificateur),
      );
  }

  const tout = [article.directAnswer, article.bodyHtml, ...article.faq.map((f) => f.answer)].join(
    " ",
  );
  const liens = [...new Set(tout.match(/https?:\/\/[^\s"'<>)]+/g) ?? [])];
  if (liens.length > 0) nonRejoue.push(`liens non testés (aucun réseau) : ${liens.join(" ")}`);
  nonRejoue.push("jugement de l'expert (modèle) non rejoué");
  return {
    id,
    source,
    bloquants,
    avertissements,
    doutes,
    reparations,
    nonRejoue,
    retenuPointFinal,
  };
}

function texteRejeu(r: RejeuTitre): string[] {
  const l = [`- ${r.id} (lu : ${r.source})`];
  for (const x of r.bloquants) l.push(`    BLOQUANT      ${x}`);
  for (const x of r.doutes) l.push(`    DOUTE         ${x}`);
  for (const x of r.avertissements) l.push(`    AVERTISSEMENT ${x}`);
  for (const x of r.reparations) l.push(`    ${x}`);
  for (const x of r.nonRejoue) l.push(`    NON REJOUÉ    ${x}`);
  l.push(`    ${lignePointFinal(r.retenuPointFinal)}`);
  l.push(`    ${bilanRejeu(r.bloquants.length)}`);
  l.push(`    ${ligneBrouillon(r)}`);
  return l;
}

/**
 * Règle de la chaîne : un texte qui existe sort toujours en brouillon. « Sans aucun doute » n'est dit
 * que si aucun doute n'est trouvé ET qu'aucun contrôle n'a été sauté.
 */
export function ligneBrouillon(
  r: Pick<RejeuTitre, "bloquants" | "doutes" | "avertissements" | "nonRejoue">,
): string {
  const doutes = r.bloquants.length + r.doutes.length;
  const sans =
    doutes > 0
      ? "non"
      : r.nonRejoue.length > 0
        ? `non (${r.nonRejoue.length} contrôle(s) non rejoué(s))`
        : "oui";
  return `Sorti en brouillon : oui · doutes : ${doutes} · notes : ${r.avertissements.length} · sans aucun doute : ${sans}`;
}

/** Aucun motif trouvé ne veut pas dire « bon » : le rejeu ne joue jamais tous les contrôles. */
export function bilanRejeu(bloquants: number): string {
  return bloquants > 0
    ? `Bilan : ${bloquants} motif(s) bloquant(s).`
    : "Bilan : aucun motif bloquant parmi les contrôles rejoués ; aucune conclusion possible sur l'article.";
}

/** Rejoue un dossier d'essai. Aucune clé, aucun réseau, aucune base, aucune écriture. */
export async function rejouerDossier(dossier: string): Promise<{ texte: string; code: 1 | 2 | 3 }> {
  if (!existsSync(dossier))
    return { texte: `Dossier absent : ${dossier}. Rien n'a été rejoué.`, code: 2 };
  const fichiers = readdirSync(dossier).sort();
  const ids = [
    ...new Set(
      fichiers.flatMap(
        (f) => /^C44-(?:TRACE|TEXTE-CONSERVE|DOSSIER)-(.+)\.(?:json|txt)$/.exec(f)?.[1] ?? [],
      ),
    ),
  ];
  if (ids.length === 0)
    return { texte: `Aucune trace ni texte conservé dans ${dossier} : rien à rejouer.`, code: 2 };
  forcerUrlsStub();
  const controles = await chargerControles();
  const lignes = ["Rejeu gratuit (aucun appel, aucun réseau, aucune base)."];
  let bloque = false;
  let lus = 0;
  let retenus = 0;
  for (const id of ids) {
    let trace: TraceTitre | null = null;
    if (fichiers.includes(nomTrace(id))) {
      try {
        trace = JSON.parse(readFileSync(join(dossier, nomTrace(id)), "utf8")) as TraceTitre;
      } catch {
        lignes.push(`- ${id} : ${nomTrace(id)} illisible.`);
      }
    }
    let conserve: DossierTitre | null = null;
    if (fichiers.includes(nomDossier(id))) {
      try {
        conserve = JSON.parse(readFileSync(join(dossier, nomDossier(id)), "utf8")) as DossierTitre;
      } catch {
        lignes.push(`- ${id} : ${nomDossier(id)} illisible.`);
      }
    }
    let article = trace?.articleFinal ?? trace?.articleAvantReparation ?? null;
    let source = nomTrace(id);
    if (!article && fichiers.includes(nomTexteConserve(id))) {
      article = articleDepuisTexte(readFileSync(join(dossier, nomTexteConserve(id)), "utf8"));
      source = nomTexteConserve(id);
    }
    if (!article) {
      lignes.push(
        `- ${id} : aucun texte lisible, NON REJOUÉ. Sorti en brouillon : non · sans aucun doute : non.`,
      );
      continue;
    }
    const r = await rejouerTitre(controles, id, source, trace, article, conserve);
    lus += 1;
    bloque ||= r.bloquants.length > 0;
    if (r.retenuPointFinal) retenus += 1;
    lignes.push(...texteRejeu(r));
  }
  lignes.push(
    `Total retenu pour relecture au point final (B03) : ${String(retenus)} sur ${String(lus)} article(s).`,
  );
  return { texte: masquerSecrets(lignes.join("\n")), code: lus === 0 ? 2 : bloque ? 1 : 3 };
}

// ── Point d'entrée ──────────────────────────────────────────────────────────────────────────────

function entier(nom: string, v: string | undefined): number | undefined {
  if (v === undefined) return undefined;
  if (!/^\d+$/.test(v.trim())) throw new Error(`--${nom} doit être un entier positif : « ${v} »`);
  return Number(v);
}

export function lireOptions(argv: readonly string[]) {
  const val = (nom: string): string | undefined =>
    argv.find((a) => a.startsWith(`--${nom}=`))?.slice(nom.length + 3);
  const vrai = argv.includes("--vrai");
  if (vrai && argv.includes("--sec")) throw new Error("--sec et --vrai s'excluent");
  const rejeu = val("rejeu");
  if (vrai && rejeu !== undefined) throw new Error("--rejeu et --vrai s'excluent");
  return {
    mode: (vrai ? "vrai" : "sec") as "sec" | "vrai",
    ids: val("ids")
      ?.split(",")
      .map((s) => s.trim())
      .filter(Boolean),
    graine: entier("graine", val("graine")),
    nombre: entier("nombre", val("nombre")),
    sortie: val("sortie") ?? SORTIE_DEFAUT,
    rejeu,
  };
}

async function main(): Promise<void> {
  const o = lireOptions(process.argv.slice(2));
  if (o.rejeu !== undefined) {
    const r = await rejouerDossier(o.rejeu);
    console.log(r.texte);
    process.exitCode = r.code;
    return;
  }
  const catalogue = lireIdentifiantsCatalogue(
    readFileSync(join(process.cwd(), CSV_TITRES), "utf8"),
  );
  const ids = choisirTitres(catalogue, { ids: o.ids, graine: o.graine, nombre: o.nombre });
  const interrupteursPoses = o.mode === "vrai" ? preparerInterrupteursEssai() : [];
  if (interrupteursPoses.length > 0)
    console.log(`Interrupteurs posés dans ce processus : ${interrupteursPoses.join(", ")}`);
  const sortie = isAbsolute(o.sortie) ? o.sortie : join(process.cwd(), o.sortie);
  const lancer = o.mode === "vrai" ? await creerLanceurVrai(dirname(sortie)) : creerLanceurSec();
  const bilan = await executerEssai({ mode: o.mode, ids, lancer, interrupteursPoses });
  console.log(afficherBilan(bilan));
  writeFileSync(sortie, resumeMarkdown(bilan, new Date().toISOString().slice(0, 10)));
  for (const nom of ecrireTextesConserves(bilan, dirname(sortie)))
    console.log(`Texte écrit : ${nom}`);
  console.log(`Résumé écrit : ${o.sortie}`);
  process.exitCode = codeSortie(bilan);
}

if (process.argv[1] && /essai-chaine-souple\.[cm]?[tj]s$/.test(process.argv[1])) {
  main().catch((e) => {
    console.error(e instanceof Error ? e.message : e);
    process.exit(2);
  });
}
