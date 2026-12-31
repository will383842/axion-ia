/**
 * Qualiopi — Seed du référentiel (offres_site + config SiteSetting + grilles qualité).
 *
 * LOGIQUE UNIQUE réutilisée par :
 *   1. le démarrage serveur (`src/instrumentation.ts`) — seed AUTOMATIQUE au boot ;
 *   2. la console d'admin (`reseedReferenceDataAction` → page /qualiopi/config) — seed MANUEL piloté.
 *
 * Réutilise les fonctions de seed canoniques de `prisma/seeds/qualiopi/**` (mêmes
 * données que `pnpm qualiopi:seed`). 100 % idempotent et non destructif : crée ce
 * qui manque, préserve l'existant (valeurs légales saisies par Will, éditions
 * admin). Protégé par un verrou applicatif Postgres pour éviter toute course
 * entre instances/processus concurrents.
 *
 * 🔴 Cet en-tête affirmait « zéro divergence » avec le CLI. C'était FAUX, et le
 * fichier qui l'affirmait était précisément celui qui divergeait : le CLI
 * appelait `reconcileOffresFromSkeleton`, pas lui.
 *
 * ⚠️ Les deux chemins ne sont PAS équivalents, et ne doivent pas l'être. Le CLI
 * importe aussi le catalogue (`seedCatalogFormations`, `runCatalogueCleanup`,
 * offres v2) : faire tourner un import de catalogue à CHAQUE démarrage serait
 * une mauvaise idée, pas un progrès. Ce qui manquait ici, c'est la seule étape
 * qui CORRIGE une dérive déjà en base — la réconciliation des offres.
 *
 * La garde `reconciliation-offres-au-demarrage.spec.ts` tient exactement cela :
 * la réconciliation est appelée dans les deux chemins, et les étapes d'import
 * de catalogue restent hors du démarrage.
 *
 * Contrat build : ne JAMAIS être exécuté quand DATABASE_URL contient "stub.invalid"
 * (cf. ADR 0026). Les appelants doivent garder ce check ; `seedQualiopiReferenceData`
 * le re-vérifie par sécurité.
 */

import type { PrismaClient, Prisma } from "../../../../prisma/generated/client";
import {
  QUALIOPI_CONFIG_REGISTRY,
  QUALIOPI_CONFIG_KEY_PREFIX,
} from "@/server/qualiopi/config/registry";
import {
  seedOffresSite,
  reconcileOffresFromSkeleton,
} from "../../../../prisma/seeds/qualiopi/offres";
import { seedGrilleQualite } from "../../../../prisma/seeds/qualiopi/grille";
import { seedGrilleV2 } from "../../../../prisma/seeds/qualiopi/grille-v2";
import { seedGrilleV3 } from "../../../../prisma/seeds/qualiopi/grille-v3";

/** Clé du verrou consultatif Postgres (paire arbitraire stable, propre à ce seed). */
const ADVISORY_LOCK_KEY: readonly [number, number] = [4242, 1];

export interface QualiopiReferenceDataReport {
  /** Le seed a-t-il réellement tourné (true) ou été ignoré car verrou non acquis (false) ? */
  readonly ran: boolean;
  /** Nombre d'offres présentes après seed. */
  readonly offresCount: number;
  /** Nombre de clés de config qualiopi présentes après seed. */
  readonly configKeysSet: number;
  /** Nombre total de clés de config attendues (registre). */
  readonly configKeysTotal: number;
  /** Clé de la grille qualité active (ou null si aucune). */
  readonly grilleActiveCle: string | null;
}

function isStub(): boolean {
  return process.env["DATABASE_URL"]?.includes("stub.invalid") ?? false;
}

/** Seed idempotent de la config qualiopi (préserve les valeurs existantes). */
async function seedQualiopiConfig(client: Prisma.TransactionClient | PrismaClient): Promise<void> {
  const keys = Object.keys(QUALIOPI_CONFIG_REGISTRY) as (keyof typeof QUALIOPI_CONFIG_REGISTRY)[];
  for (const key of keys) {
    const entry = QUALIOPI_CONFIG_REGISTRY[key];
    const fullKey = `${QUALIOPI_CONFIG_KEY_PREFIX}${key}`;
    const existing = await client.siteSetting.findUnique({ where: { key: fullKey } });
    if (existing) {
      // Préserver la valeur — synchroniser seulement description/catégorie.
      await client.siteSetting.update({
        where: { key: fullKey },
        data: { description: entry.description, category: "qualiopi" },
      });
    } else {
      await client.siteSetting.create({
        data: {
          key: fullKey,
          value: entry.default as Prisma.InputJsonValue,
          description: entry.description,
          category: "qualiopi",
        },
      });
    }
  }
}

/** Compte l'état courant du référentiel (pour affichage admin / rapport). */
export async function getQualiopiReferenceDataStatus(
  client: PrismaClient,
): Promise<Omit<QualiopiReferenceDataReport, "ran">> {
  const configKeysTotal = Object.keys(QUALIOPI_CONFIG_REGISTRY).length;
  const [offresCount, configKeysSet, grilleActive] = await Promise.all([
    client.offreSite.count(),
    // Seulement les clés du registre : d'autres lignes de la même catégorie (clés retirées,
    // marqueurs techniques) feraient dépasser le total (« 82/79 »).
    client.siteSetting.count({
      where: {
        key: {
          in: Object.keys(QUALIOPI_CONFIG_REGISTRY).map((k) => `${QUALIOPI_CONFIG_KEY_PREFIX}${k}`),
        },
      },
    }),
    client.grilleQualiteConfig.findFirst({
      where: { actif: true },
      orderBy: { createdAt: "desc" },
      select: { cleUnique: true },
    }),
  ]);
  return {
    offresCount,
    configKeysSet,
    configKeysTotal,
    grilleActiveCle: grilleActive?.cleUnique ?? null,
  };
}

/**
 * Seed complet du référentiel qualiopi, protégé par un verrou Postgres.
 *
 * Le verrou et les écritures vivent dans UNE transaction, via
 * `pg_try_advisory_xact_lock` : (a) le lock et les upserts sont épinglés sur la
 * même connexion (la tx épingle une connexion), (b) le lock est relâché
 * AUTOMATIQUEMENT au COMMIT/ROLLBACK (plus de verrou de session coincé si
 * l'unlock partait sur une autre connexion du pool), (c) config + offres +
 * grilles sont atomiques (fini l'état « config présente / grille absente »). Si
 * une autre instance seed déjà, `try_lock` échoue → on n'attend pas et on
 * retourne `ran: false`. Ne throw jamais pour cause de verrou ; relaie les
 * erreurs de seed réelles à l'appelant.
 */
export async function seedQualiopiReferenceData(
  client: PrismaClient,
): Promise<QualiopiReferenceDataReport> {
  if (isStub()) {
    // Contexte build (stub.invalid) : ne rien muter.
    return {
      ran: false,
      offresCount: 0,
      configKeysSet: 0,
      configKeysTotal: Object.keys(QUALIOPI_CONFIG_REGISTRY).length,
      grilleActiveCle: null,
    };
  }

  // ⚠️ Postgres n'expose `pg_try_advisory_xact_lock` qu'en deux signatures :
  // `(bigint)` ou `(int4, int4)`. Prisma binde les nombres JS en `bigint`, donc
  // la forme deux-arguments DOIT caster explicitement en `int4`, sinon Postgres
  // throw `42883 function pg_try_advisory_xact_lock(bigint, bigint) does not exist`.
  //
  // Timeout/maxWait explicites : le défaut Prisma des transactions interactives
  // (~5 s) est insuffisant pour seedOffresSite + les grilles → la tx échouerait
  // et rollback tout. On laisse une marge large (verrou bref, une fois par boot).
  const ran = await client.$transaction(
    async (tx) => {
      const [lock] = await tx.$queryRaw<{ locked: boolean }[]>`
        SELECT pg_try_advisory_xact_lock(${ADVISORY_LOCK_KEY[0]}::int4, ${ADVISORY_LOCK_KEY[1]}::int4) AS locked
      `;
      if (!lock?.locked) return false; // une autre instance seed déjà
      await seedQualiopiConfig(tx);
      await seedOffresSite(tx);
      // 🔴 `D9-4-01` (2026-08-21) — CETTE LIGNE MANQUAIT.
      //
      // `prisma/seeds/qualiopi/index.ts` (le CLI `pnpm qualiopi:seed`) appelle
      // `seedOffresSite` PUIS `reconcileOffresFromSkeleton`. Ce module-ci, qui
      // sert le démarrage serveur ET le bouton de la console, n'appelait que la
      // première. La réconciliation décidée le 2026-06-11 ne tournait donc que
      // si un humain lançait le CLI à la main — c'est-à-dire jamais en prod.
      //
      // Conséquence concrète : durée, public visé et modalités d'une offre
      // pouvaient DIVERGER du squelette de `src/content/formations` sans que
      // rien ne les réaligne. C'est exactement la dérive que l'alerte
      // `offres_site_non_verifiees` demande à un humain de traquer à la main
      // tous les 30 jours — sur des informations publiées au public (RNQ, ind. 1).
      //
      // ⚠️ Elle ne touche QUE ces trois champs. Titre, promesse et nombre de
      // modules restent éditables en console sans être écrasés : la
      // réconciliation aligne ce que le squelette pilote, pas ce que l'humain
      // rédige.
      await reconcileOffresFromSkeleton(tx);
      await seedGrilleQualite(tx);
      await seedGrilleV2(tx);
      // v3 « Standard Axion-IA » en dernier : c'est elle qui reste active
      // (chaque seed désactive les autres). promptVersion 3 → cache IA neuf.
      await seedGrilleV3(tx);
      return true;
    },
    { timeout: 60_000, maxWait: 15_000 },
  );

  // Auto-réparation de l'existant : si un ancien verrou de session resté coincé
  // (bug historique `pg_advisory_lock` + unlock sur une autre connexion) a
  // empêché les boots précédents de seeder la grille, on la repose hors verrou.
  // Idempotent (findUnique sur cleUnique) ; best-effort pour ne pas casser le
  // rapport si deux instances réparent en même temps.
  let status = await getQualiopiReferenceDataStatus(client);
  if (status.grilleActiveCle == null) {
    try {
      await seedGrilleV3(client);
      // seedGrilleV3 early-return si la ligne EXISTE déjà — même inactive.
      // Sans cette réactivation explicite, « aucune grille active » restait
      // irréparé et le moteur plantait en fail-loud à l'évaluation.
      await client.grilleQualiteConfig.updateMany({
        where: { cleUnique: "grille_qualite_v3" },
        data: { actif: true },
      });
      await client.grilleQualiteConfig.updateMany({
        where: { cleUnique: { not: "grille_qualite_v3" } },
        data: { actif: false },
      });
      status = await getQualiopiReferenceDataStatus(client);
    } catch (err) {
      console.warn(
        "[qualiopi:seed] auto-réparation grille échouée (best-effort) :",
        err instanceof Error ? err.message : String(err),
      );
    }
  }
  return { ran, ...status };
}
