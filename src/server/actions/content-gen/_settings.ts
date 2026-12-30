/**
 * Content Generator — Helpers Setting/ContentGenConfig partagés.
 *
 * V1 stocke la majorité des réglages content-gen dans la table existante
 * `ContentGenConfig` (key/value Json). Quelques réglages globaux non-content-gen
 * (ex. flags admin) restent dans `Setting`. Le namespace `content_gen_*` est
 * réservé pour ce module (cf. § 12.5 master prompt).
 *
 * Pattern lecture : `readContentGenConfig<T>(key, defaultValue)`. La valeur
 * brute est sérialisée JSON Prisma — pas de validation Zod ici (les pages
 * d'édition valident en input avant écriture).
 */

// Pas de Server Action ici : les lectures n'ont pas de garde de session (workers). Les
// écritures gardent leur contrôle admin. Pas de `server-only` : le worker importe ce module.

import { prisma } from "@/lib/prisma";
import { persistContentGenConfig } from "@/server/content-gen/config-store";
import { CLE_CONFIG_SOUS_DOMAINES } from "@/server/seo-pilotage/hote/sous-domaines";
import { requireAdmin, requireAdminWriteRateLimited } from "./_auth";

/**
 * `readContentGenConfig` est volontairement **non-guardé** par requireAdmin.
 * Raison : appelée massivement depuis les workers BullMQ background (sans
 * session HTTP — content-gen-worker, content-orchestrator-worker,
 * content-news-lifecycle-worker, content-quality-improver-worker,
 * content-rss-fetch-worker). Ajouter requireAdmin ici casserait toute
 * l'orchestration content-gen. Les pages admin qui l'appellent (settings,
 * onboarding, rss, landing-variants) sont déjà protégées par le middleware
 * admin (cf. middleware.ts + layout admin requireSuperAdmin). Le risque
 * d'exposition publique reste théorique : la valeur retournée n'est
 * exploitable que si le client connaît la clé exacte.
 */
/** Un objet JSON simple — ni tableau, ni null, ni scalaire. */
function estObjetSimple(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

/**
 * 🔴 LES VALEURS PAR DÉFAUT NE SERVAIENT QUE SI LA LIGNE ÉTAIT ABSENTE.
 *
 * Dès qu'une ligne existait, elle était renvoyée telle quelle sous un
 * transtypage non vérifié : une clé manquante dans le JSON stocké devenait
 * `undefined` chez l'appelant, sans erreur ni trace. Constaté en production le
 * 2026-08-03 sur `search_intent_distribution` : la clé attendue s'appelait
 * `commercial`, la ligne portait `commercial_investigation`, et l'écran de
 * réglage affichait « Somme actuelle : NaN % ». Quarante-sept appels partagent
 * cette lecture, dont une trentaine attendent une forme d'objet précise.
 *
 * On fusionne donc le stocké PAR-DESSUS les valeurs par défaut quand les deux
 * sont des objets simples : une clé absente retrouve sa valeur par défaut au
 * lieu de disparaître. Le transtypage reste — on ne valide pas les types ici,
 * chaque appelant connaît sa forme — mais la classe entière des « champ
 * manquant → undefined → NaN » disparaît.
 *
 * Fusion de SURFACE, à dessein : une fusion profonde recomposerait des objets
 * imbriqués que l'appelant a pu vouloir remplacer en bloc.
 *
 * ⚠️ **NE PAS passer de valeurs par défaut pour une RÉPARTITION.** Quand les
 * clés forment un ensemble cohérent — des poids qui se lisent les uns par
 * rapport aux autres — une fusion partielle produit un hybride absurde. Vécu le
 * 2026-08-04 sur `search_intent_distribution` : la configuration stockée est en
 * fractions (somme 1), les défauts en pourcentages (somme 100) ; la fusion a
 * injecté `commercial: 25` au milieu de voisins à 0,1, et l'écran affichait
 * **97,1 %** pour la part commerciale. Pour ces configs, passer `{}` et
 * appliquer ses propres défauts si le résultat est vide.
 */
export async function readContentGenConfig<T>(key: string, defaultValue: T): Promise<T> {
  try {
    const row = await prisma.contentGenConfig.findUnique({ where: { key } });
    if (!row) return defaultValue;
    const stocke = row.value as unknown;
    if (estObjetSimple(defaultValue) && estObjetSimple(stocke)) {
      return { ...defaultValue, ...stocke } as T;
    }
    return stocke as T;
  } catch {
    return defaultValue;
  }
}

/**
 * Variante STRICTE de `readContentGenConfig` (C44 lot 2) : distingue « ligne absente » de « lecture
 * impossible » (erreur base), que `readContentGenConfig` confond en rendant le défaut. Pour les
 * interrupteurs qui doivent échouer FERMÉS. Même absence de garde admin (workers).
 */
export type LectureConfigStricte<T> =
  | { readonly lecture: "ok"; readonly valeur: T; readonly ligneAbsente: boolean }
  | { readonly lecture: "impossible" };

export async function readContentGenConfigStricte<T>(
  key: string,
  defaultValue: T,
): Promise<LectureConfigStricte<T>> {
  try {
    const row = await prisma.contentGenConfig.findUnique({ where: { key } });
    if (!row) return { lecture: "ok", valeur: defaultValue, ligneAbsente: true };
    return { lecture: "ok", valeur: row.value as unknown as T, ligneAbsente: false };
  } catch {
    return { lecture: "impossible" };
  }
}

export async function writeContentGenConfig(
  key: string,
  value: unknown,
  updatedBy: string,
  description?: string,
): Promise<void> {
  // Pass B fix P0-4 — défense en profondeur (auth admin).
  // City Domination 2026-05-18 P1-30 (audit A10) — rate-limit 60 writes/min/admin
  // sur le chokepoint settings. `key` est inclus dans actionId pour permettre
  // qu'un admin écrive sur plusieurs settings différents en parallèle sans se
  // bloquer (60/min PAR setting), tout en cappant les abus boucle script-like
  // sur un seul setting.
  const session = await requireAdminWriteRateLimited(`writeContentGenConfig:${key}`);

  // City Domination 2026-05-18 P1-9 (audit A10) — SOC2 audit trail diff.
  // L'upsert + l'audit trail vivent dans `config-store` (module serveur nu) : les
  // workers BullMQ écrivent via ce même chemin sans passer par le guard admin
  // ci-dessus, qui throw hors requête HTTP (cf. en-tête de config-store.ts).
  await persistContentGenConfig(key, value, updatedBy, description, {
    userId: session.userId,
    email: session.email,
  });
}

export async function listContentGenConfig(): Promise<
  ReadonlyArray<{ key: string; value: unknown; description: string | null; updatedAt: Date }>
> {
  await requireAdmin(); // Pass B fix P0-4 — défense en profondeur
  // R17 : les noms de sous-domaines ne sortent que par leur écran dédié.
  const rows = await prisma.contentGenConfig.findMany({
    where: { key: { not: CLE_CONFIG_SOUS_DOMAINES } },
    orderBy: { key: "asc" },
  });
  return rows.map((r) => ({
    key: r.key,
    value: r.value as unknown,
    description: r.description,
    updatedAt: r.updatedAt,
  }));
}
