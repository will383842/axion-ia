/**
 * Réserve de besoins (R1, C11) : lectures et écritures.
 *
 * Trois responsabilités, chacune isolée pour être testée sans base :
 *  - `lireRequetesSearchConsole` : requêtes réelles de l'ingestion du pilotage (P2 à P5 de
 *    `DECOUPAGE.md`). L'ingestion existe dans ce dépôt (`src/server/seo-pilotage/ingestion/`) :
 *    la source est branchée quand `gsc_import_runs` porte au moins un jour réussi. Sinon elle
 *    rend `null` (« indisponible », jamais 0).
 *  - `enregistrerBesoins` : écrit la réserve une seule fois par question (dédoublonnage).
 *  - `alimenterReserveBesoins` : passe R1 sur les sources disponibles et remplit la réserve.
 *    ÉTEINT par défaut : l'interrupteur général et celui du rôle « chercheur » sont exigés.
 *
 * Rien ici ne publie : la réserve est une table de travail. Les thèmes agrégés restent derrière
 * `CONTENT_CHAINE_THEMES_AGREGES` (décision de Will à venir) et n'entrent jamais dans un prompt
 * tant que l'interrupteur est éteint.
 */

import type { PrismaClient } from "../../../../prisma/generated/client";
import { buildStub, estTableAbsente } from "@/server/seo-pilotage/interrupteur";
import {
  STATUT_NOUVEAU,
  filtrerNouvelles,
  ligneDepuisBesoin,
  type LigneReserve,
} from "./reserve-besoins";
import {
  chercherBesoins,
  contientDonneePersonnelle,
  type BesoinPropose,
  type SourceBesoin,
} from "./roles/chercheur-besoins";
import { CompteurCout, type AppelModele, type SourceLue } from "./roles/commun";
import { chaineAllumee, roleAllume, themesAgregesActives } from "./roles/interrupteur";

const TYPE_RECHERCHE = "web";
const JOURS_FENETRE = 28;
const JOUR_MS = 86_400_000;
/** Même plancher que l'écran du pilotage : une requête rare peut contenir un nom. */
export const PLANCHER_IMPRESSIONS = 3;
export const MAX_REQUETES = 200;
export const MAX_QUESTIONS_EXISTANTES = 5000;

// ── Search Console ──────────────────────────────────────────────────────────

/** Cumul d'une requête sur la fenêtre (colonnes `_sum` de `gsc_page_requete_jours`). */
export interface GroupeRequeteSearchConsole {
  readonly requeteId: number;
  readonly clics: number;
  readonly impressions: number;
  readonly positionSum: number;
}

export interface RequeteSearchConsole {
  readonly requete: string;
  readonly impressions: number;
}

/**
 * Requêtes « à impressions sans clic ou en positions 8-30 » (§ 3 R1). En dessous du plancher
 * d'impressions, rien n'est retenu ; une requête portant une donnée personnelle est écartée.
 */
export function composerRequetesSearchConsole(
  groupes: ReadonlyArray<GroupeRequeteSearchConsole>,
  textes: ReadonlyMap<number, string>,
): RequeteSearchConsole[] {
  const parTexte = new Map<string, { clics: number; impressions: number; positionSum: number }>();
  for (const g of groupes) {
    const texte = textes.get(g.requeteId)?.trim();
    if (!texte) continue;
    const cumul = parTexte.get(texte) ?? { clics: 0, impressions: 0, positionSum: 0 };
    cumul.clics += g.clics;
    cumul.impressions += g.impressions;
    cumul.positionSum += g.positionSum;
    parTexte.set(texte, cumul);
  }
  const sortie: RequeteSearchConsole[] = [];
  for (const [requete, c] of parTexte) {
    if (c.impressions < PLANCHER_IMPRESSIONS) continue;
    if (contientDonneePersonnelle(requete)) continue;
    const position = c.impressions > 0 ? c.positionSum / c.impressions : null;
    const sansClic = c.clics === 0;
    const enPositionUtile = position !== null && position >= 8 && position <= 30;
    if (sansClic || enPositionUtile) sortie.push({ requete, impressions: c.impressions });
  }
  return sortie
    .sort((a, b) => b.impressions - a.impressions || a.requete.localeCompare(b.requete))
    .slice(0, MAX_REQUETES);
}

export type PrismaSearchConsole = Pick<
  PrismaClient,
  "gscImportRun" | "gscPageRequeteJour" | "gscRequete"
>;

/**
 * Lit la Search Console **si l'ingestion a déjà produit un jour réussi**. Rend `null` quand la
 * source n'existe pas encore (aucun passage, table absente, build stub, panne) : l'appelant
 * l'affiche « indisponible ». Une fenêtre sans requête rend `[]`, jamais `null`.
 */
export async function lireRequetesSearchConsole(
  prisma: PrismaSearchConsole,
  opts: {
    readonly env?: Readonly<Record<string, string | undefined>>;
    readonly maintenant?: () => Date;
  } = {},
): Promise<ReadonlyArray<RequeteSearchConsole> | null> {
  const env = opts.env ?? process.env;
  if (buildStub(env)) return null;
  try {
    const dernier = await prisma.gscImportRun.findFirst({
      where: { typeRecherche: TYPE_RECHERCHE, statut: "reussi" },
      orderBy: { jour: "desc" },
      select: { jour: true },
    });
    if (!dernier) return null;

    const maintenant = (opts.maintenant ?? (() => new Date()))();
    const depuis = new Date(maintenant.getTime() - JOURS_FENETRE * JOUR_MS);
    const groupes = await prisma.gscPageRequeteJour.groupBy({
      by: ["requeteId"],
      where: { date: { gte: depuis }, typeRecherche: TYPE_RECHERCHE },
      _sum: { clics: true, impressions: true, positionSum: true },
    });
    if (groupes.length === 0) return [];

    const ids = [...new Set(groupes.map((g) => g.requeteId))];
    const textes = await prisma.gscRequete.findMany({
      where: { id: { in: ids } },
      select: { id: true, texte: true },
    });
    return composerRequetesSearchConsole(
      groupes.map((g) => ({
        requeteId: g.requeteId,
        clics: g._sum.clics ?? 0,
        impressions: g._sum.impressions ?? 0,
        positionSum: g._sum.positionSum ?? 0,
      })),
      new Map(textes.map((t) => [t.id, t.texte] as const)),
    );
  } catch (e) {
    if (estTableAbsente(e)) return null;
    console.warn("[chaine-r1] lecture Search Console en échec : source indisponible.");
    return null;
  }
}

// ── Écriture de la réserve ──────────────────────────────────────────────────

export type PrismaReserveBesoins = Pick<PrismaClient, "contenuBesoin" | "$transaction">;

export interface ResultatEcritureReserve {
  readonly inseres: number;
  readonly ids: ReadonlyArray<string>;
  readonly ignorees: ReadonlyArray<{ readonly question: string; readonly raison: string }>;
}

/**
 * Écrit les lignes nouvelles ; une question déjà présente n'est jamais dupliquée.
 * Toutes les insertions passent par UNE transaction : un échec en cours de route
 * annule l'ensemble, la réserve ne contient jamais une écriture partielle.
 */
export async function enregistrerBesoins(
  prisma: PrismaReserveBesoins,
  lignes: ReadonlyArray<LigneReserve>,
): Promise<ResultatEcritureReserve> {
  if (lignes.length === 0) return { inseres: 0, ids: [], ignorees: [] };
  const existantes = await prisma.contenuBesoin.findMany({
    select: { question: true },
    orderBy: { createdAt: "desc" },
    take: MAX_QUESTIONS_EXISTANTES,
  });
  const { aInserer, ignorees } = filtrerNouvelles(
    lignes,
    existantes.map((e) => e.question),
  );
  if (aInserer.length === 0) return { inseres: 0, ids: [], ignorees };
  const ids = await prisma.$transaction(async (tx) => {
    const ecrits: string[] = [];
    for (const ligne of aInserer) {
      const cree = await tx.contenuBesoin.create({ data: ligne });
      ecrits.push(cree.id);
    }
    return ecrits;
  });
  return { inseres: ids.length, ids, ignorees };
}

// ── Questions connues du stratège (GEO-D, C64) ──────────────────────────────

export const MAX_BESOINS_NOUVEAUX_LUS = 200;

export interface SourcesQuestionsConnues {
  /** Requêtes Search Console déjà stockées (lecture base, aucun appel réseau). */
  readonly requetesSearchConsole: ReadonlyArray<RequeteSearchConsole>;
  /** Besoins de la réserve au statut « nouveau ». */
  readonly besoinsReserve: ReadonlyArray<{ readonly question: string; readonly id: string }>;
}

/**
 * Lit les deux sources de questions réelles pour le stratège. Interrupteur de la chaîne éteint :
 * AUCUNE lecture (ni base, ni Search Console). Source indisponible = liste vide, jamais d'erreur.
 * La réserve n'a pas de colonne « secteur » : le tri par secteur/sujet se fait à l'assemblage
 * (`questionsConnuesDepuis`, mot significatif commun avec le mot-clé).
 */
export async function lireSourcesQuestionsConnues(
  prisma: PrismaReserveBesoins & PrismaSearchConsole,
  opts: {
    readonly env?: Readonly<Record<string, string | undefined>>;
    readonly maintenant?: () => Date;
  } = {},
): Promise<SourcesQuestionsConnues> {
  const env = opts.env ?? process.env;
  const vide: SourcesQuestionsConnues = { requetesSearchConsole: [], besoinsReserve: [] };
  if (!chaineAllumee(env)) return vide;
  const requetes = await lireRequetesSearchConsole(prisma, {
    env,
    ...(opts.maintenant ? { maintenant: opts.maintenant } : {}),
  });
  let besoins: SourcesQuestionsConnues["besoinsReserve"] = [];
  try {
    const lus = await prisma.contenuBesoin.findMany({
      where: { statut: STATUT_NOUVEAU },
      select: { id: true, question: true },
      orderBy: { createdAt: "desc" },
      take: MAX_BESOINS_NOUVEAUX_LUS,
    });
    besoins = lus;
  } catch {
    console.warn("[chaine-r1] lecture de la réserve en échec : source indisponible.");
  }
  return { requetesSearchConsole: requetes ?? [], besoinsReserve: besoins };
}

// ── Passage R1 ──────────────────────────────────────────────────────────────

export interface DependancesAlimenterReserve {
  readonly prisma: PrismaReserveBesoins & PrismaSearchConsole;
  readonly appel: AppelModele;
  readonly urlCouvrante: (requete: string) => string | null;
  /** Liste courte fournie par Will ou l'équipe (questions déjà relues). */
  readonly questionsDirigeants?: ReadonlyArray<{
    readonly question: string;
    readonly reference: string;
  }>;
  /** Thèmes agrégés et anonymisés ; ignorés tant que l'interrupteur est éteint. */
  readonly themesAgreges?: ReadonlyArray<{
    readonly theme: string;
    readonly nombre: number;
    readonly sur: number;
  }>;
  readonly pagesLues?: ReadonlyArray<SourceLue>;
  readonly env?: Readonly<Record<string, string | undefined>>;
  readonly maintenant?: () => Date;
}

export interface BilanAlimenterReserve {
  readonly arret: "eteint" | "termine";
  readonly besoins: ReadonlyArray<BesoinPropose>;
  readonly rejetes: ReadonlyArray<{ readonly question: string; readonly raison: string }>;
  readonly sourcesIndisponibles: ReadonlyArray<SourceBesoin>;
  readonly inseres: number;
  readonly ignorees: ReadonlyArray<{ readonly question: string; readonly raison: string }>;
  readonly erreur: string | null;
}

/**
 * Passe R1 et alimente la réserve. Éteint par défaut : sans l'interrupteur général ET
 * `CONTENT_CHAINE_ROLE_CHERCHEUR="true"`, aucun prompt, aucune écriture.
 */
export async function alimenterReserveBesoins(
  d: DependancesAlimenterReserve,
): Promise<BilanAlimenterReserve> {
  const env = d.env ?? process.env;
  const vide: BilanAlimenterReserve = {
    arret: "eteint",
    besoins: [],
    rejetes: [],
    sourcesIndisponibles: [],
    inseres: 0,
    ignorees: [],
    erreur: null,
  };
  if (!chaineAllumee(env) || !roleAllume("chercheur", env)) return vide;

  const maintenant = (d.maintenant ?? (() => new Date()))();
  const searchConsole = await lireRequetesSearchConsole(d.prisma, {
    env,
    maintenant: () => maintenant,
  });
  const themesDisponibles = themesAgregesActives(env);

  const resultat = await chercherBesoins(
    {
      questionsDirigeants: d.questionsDirigeants ?? [],
      themesAgreges: themesDisponibles ? (d.themesAgreges ?? []) : [],
      searchConsole,
      pagesLues: d.pagesLues ?? [],
      urlCouvrante: d.urlCouvrante,
    },
    d.appel,
    new CompteurCout(),
  );

  const sourcesIndisponibles = [...resultat.sourcesIndisponibles];
  if (!themesDisponibles) sourcesIndisponibles.push("demandes-agregees");

  const ecriture = await enregistrerBesoins(
    d.prisma,
    resultat.besoins.map((b) => ligneDepuisBesoin(b, maintenant)),
  );

  return {
    arret: "termine",
    besoins: resultat.besoins,
    rejetes: resultat.rejetes,
    sourcesIndisponibles,
    inseres: ecriture.inseres,
    ignorees: ecriture.ignorees,
    erreur: resultat.erreur,
  };
}
