// Décor des parcours de la galerie (Playwright), base LOCALE d'e2e seulement : semis par le vrai semeur du dépôt, puis
// lecture directe de la base. Les parcours comparent l'écran à la base, jamais à une copie du code testé.
import { execFileSync } from "node:child_process";
import { resolve } from "node:path";

import { Redis } from "ioredis";

import { baseLocaleDeTest } from "./visibilite-donnees";

/** Sème la galerie si elle ne l'est pas déjà (idempotent, verrou entre workers). */
export function semerGalerie(): void {
  execFileSync(process.execPath, [resolve("tests/e2e/fixtures/semer-galerie.mjs")], {
    stdio: ["ignore", "ignore", "pipe"],
    env: process.env,
  });
}

/** Slugs français des images publiées et actives d'une rubrique, masquées comprises. */
export function slugsPublies(module: string): string[] {
  const brut = process.env["DATABASE_URL"];
  if (!baseLocaleDeTest(brut)) throw new Error("base non locale ou hors bac à sable : refus");
  if (!/^[a-z0-9-]+$/.test(module)) throw new Error(`rubrique mal formée : ${module}`);
  const u = new URL(brut as string);
  u.search = ""; // `?schema=public` est un paramètre Prisma, pas libpq
  const sortie = execFileSync(
    "psql",
    [
      u.toString(),
      "-v",
      "ON_ERROR_STOP=1",
      "-At",
      "-c",
      `SELECT t.slug FROM image_assets i JOIN image_asset_translations t ON t.image_id = i.id
       WHERE i.module = '${module}' AND i.is_active AND i.deleted_at IS NULL AND i.published_at IS NOT NULL
         AND t.language_code = 'fr' AND t.is_published ORDER BY 1`,
    ],
    { encoding: "utf8" },
  );
  return sortie.split("\n").filter(Boolean);
}

/**
 * Remet à zéro la limite de 10 téléchargements par minute. Un lien `download` part sans les en-têtes posés par
 * Playwright : tous les essais partagent la même adresse, et le onzième de la minute recevrait un 429.
 */
export async function viderLimiteTelechargements(): Promise<void> {
  const url = process.env["REDIS_URL"];
  if (!url || !["localhost", "127.0.0.1"].includes(new URL(url).hostname)) return;
  const redis = new Redis(url);
  try {
    const cles = await redis.keys("*image-bank:download:ip:*");
    if (cles.length > 0) await redis.del(...cles);
  } finally {
    redis.disconnect();
  }
}
