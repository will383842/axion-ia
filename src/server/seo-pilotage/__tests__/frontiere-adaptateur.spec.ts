// @vitest-environment node

/**
 * P-produit-4 — frontière moteur / site.
 *
 * Le pilotage SEO n'importe le site QUE par `src/server/seo-pilotage/adaptateur/`. La règle vit dans
 * `eslint.config.mjs` ; ce test la joue avec la VRAIE configuration (API ESLint) sur un fichier
 * factice placé dans le dossier, pour prouver qu'elle mord, et qu'elle laisse passer les autorisés
 * (`@/lib/prisma`, `@/server/queue`), l'adaptateur et les tests.
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";

import { ESLint } from "eslint";
import { describe, expect, it } from "vitest";

const RACINE = path.resolve(__dirname, "../../../..");
const DOSSIER = path.join(RACINE, "src/server/seo-pilotage");
const eslint = new ESLint({ cwd: RACINE });

async function erreursFrontiere(code: string, fichier: string): Promise<string[]> {
  const [r] = await eslint.lintText(code, { filePath: path.join(DOSSIER, fichier) });
  return (r?.messages ?? [])
    .filter((m) => m.message.includes("P-produit-4"))
    .map((m) => `${m.line}:${m.ruleId}`);
}

describe("frontière moteur / site (P-produit-4)", () => {
  it("refuse un import STATIQUE du site hors adaptateur", async () => {
    const code = [
      'import { SITE_URL } from "@/lib/seo";',
      'import { sendTelegram } from "@/lib/telegram";',
      'import type { GscEtat } from "@/server/content-gen/seo/gsc-client";',
      'import { a } from "@/lib/prisma-bis";',
      'import { b } from "@/server/queues";',
      "export const x = [SITE_URL, sendTelegram, a, b] as unknown as GscEtat;",
    ].join("\n");
    expect(await erreursFrontiere(code, "zz-essai/fichier.ts")).toEqual([
      "1:no-restricted-imports",
      "2:no-restricted-imports",
      "3:no-restricted-imports",
      "4:no-restricted-imports",
      "5:no-restricted-imports",
    ]);
  }, 60_000);

  it("refuse un import DYNAMIQUE du site hors adaptateur", async () => {
    const code = [
      "export async function f() {",
      '  return import("@/lib/telegram");',
      "}",
      "export async function g() {",
      '  return import("@/app/robots");',
      "}",
    ].join("\n");
    expect(await erreursFrontiere(code, "zz-essai/fichier.ts")).toEqual([
      "2:no-restricted-syntax",
      "5:no-restricted-syntax",
    ]);
  }, 60_000);

  it("refuse un import dynamique par gabarit et un `typeof import` du site", async () => {
    const code = [
      "export async function f() {",
      "  return import(`@/lib/telegram`);",
      "}",
      'export type T = typeof import("@/lib/seo");',
      'export type U = typeof import("@/lib/prisma");',
    ].join("\n");
    expect(await erreursFrontiere(code, "zz-essai/fichier.ts")).toEqual([
      "2:no-restricted-syntax",
      "4:no-restricted-syntax",
    ]);
  }, 60_000);

  it("laisse passer les autorisés, l'adaptateur, les paquets et les chemins relatifs internes", async () => {
    const code = [
      'import { prisma } from "@/lib/prisma";',
      'import { q } from "@/server/queue";',
      'import { c } from "@/server/queue/connection";',
      'import { Prisma } from "@prisma/client";',
      'import { SITE_URL } from "../adaptateur/axion-lib-seo";',
      "export const x = [prisma, q, c, Prisma, SITE_URL];",
      'export const y = () => [import("@/lib/prisma"), import("@/server/queue/x"), import("./z")];',
    ].join("\n");
    expect(await erreursFrontiere(code, "zz-essai/fichier.ts")).toEqual([]);
  }, 60_000);

  it("refuse un chemin RELATIF qui sort du moteur, sous toutes ses formes", async () => {
    const code = [
      'import { SITE_URL } from "../../../lib/seo";',
      'export * from "../../../lib/telegram";',
      'export { a } from "../../content-gen/seo/gsc-client";',
      'export type T = typeof import("../../../lib/seo");',
      "export async function f() {",
      '  return import("../../../app/robots");',
      "}",
      "export async function g() {",
      "  return import(`../../../lib/telegram`);",
      "}",
      "export const x = [SITE_URL] as unknown as T;",
    ].join("\n");
    expect(await erreursFrontiere(code, "zz-essai/fichier.ts")).toEqual(
      [1, 2, 3, 4, 6, 9].map((l) => `${l}:frontiere/relatif`),
    );
  }, 60_000);

  it("laisse passer en relatif le moteur lui-même, prisma et la file", async () => {
    const code = [
      'import { prisma } from "../../../lib/prisma";',
      'import type { Prisma } from "../../../../prisma/generated/client";',
      'import { q } from "../../queue/connection";',
      'import { SITE_URL } from "../adaptateur/axion-lib-seo";',
      'export * from "./voisin";',
      "export const x = [prisma, q, SITE_URL] as unknown as Prisma.JsonValue;",
    ].join("\n");
    expect(await erreursFrontiere(code, "zz-essai/fichier.ts")).toEqual([]);
  }, 60_000);

  it("n'applique pas la règle dans l'adaptateur ni dans les tests", async () => {
    const code = 'export * from "@/lib/seo";\nexport const f = () => import("@/lib/telegram");\n';
    expect(await erreursFrontiere(code, "adaptateur/axion-zz-essai.ts")).toEqual([]);
    expect(await erreursFrontiere(code, "zz-essai/__tests__/a.spec.ts")).toEqual([]);
  }, 60_000);

  it("aucun fichier du moteur (hors adaptateur et tests) n'importe le site directement", () => {
    const fautifs: string[] = [];
    const parcourir = (dir: string): void => {
      for (const nom of readdirSync(dir)) {
        const chemin = path.join(dir, nom);
        if (statSync(chemin).isDirectory()) {
          if (nom !== "__tests__" && nom !== "adaptateur") parcourir(chemin);
        } else if (/\.tsx?$/.test(nom)) {
          const code = readFileSync(chemin, "utf8");
          const imports = /(?:from\s+|import\s+|import\(\s*)["'`]((?:@\/|\.\.?\/)[^"'`]+)["'`]/g;
          for (const m of code.matchAll(imports)) {
            const spec = m[1] ?? "";
            const cible = spec.startsWith("@/")
              ? path.join(RACINE, "src", spec.slice(2))
              : path.resolve(path.dirname(chemin), spec);
            const interne = !spec.startsWith("@/") && cible.startsWith(DOSSIER + path.sep);
            const depuisSrc = path.relative(path.join(RACINE, "src"), cible).replace(/\\/g, "/");
            // `prisma/generated/` : client Prisma généré (une dépendance, pas le site).
            if (
              !interne &&
              !/^(lib\/prisma|server\/queue(\/.+)?|\.\.\/prisma\/generated\/.+)$/.test(depuisSrc)
            ) {
              fautifs.push(`${path.relative(RACINE, chemin)} → ${spec}`);
            }
          }
        }
      }
    };
    parcourir(DOSSIER);
    expect(fautifs).toEqual([]);
  });
});
