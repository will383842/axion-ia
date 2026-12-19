// @vitest-environment node

/**
 * Garde — les pages qui affichent la notice des comptes rendus IA ne sont
 * JAMAIS figées au build (modèle : `tests/unit/ci/drapeau-runtime-jamais-fige-au-build.spec.ts`).
 *
 * `COMPTES_RENDUS_VISIO_ETAT` est posée dans Coolify, au runtime. Une page
 * statique ou à `revalidate` garderait la valeur du build (variable absente) :
 * la notice serait en retard sur le traitement réel.
 *
 * Les pages visées sont celles qui importent `legal.ts` pour la politique de
 * confidentialité, `subprocessors.ts` ou `visio-annonce-textes.ts`, hors
 * console admin. `rgpd` et `cookies` n'affichent pas ce texte : elles restent
 * hors liste (le test le vérifie, pour ne pas laisser passer une page qui le
 * ferait un jour).
 */

import { readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

const RACINE = process.cwd();
const LOCALE = path.join(RACINE, "src", "app", "[locale]");

const PAGES_DE_LA_NOTICE = ["politique-confidentialite", "sous-processeurs", "transparence"];
const PAGES_SANS_LA_NOTICE = ["rgpd", "cookies"];

function code(chemin: string): string {
  return readFileSync(chemin, "utf8")
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/^[ \t]*\/\/.*$/gm, "");
}

function sources(dossier: string): string[] {
  const out: string[] = [];
  for (const nom of readdirSync(dossier)) {
    if (nom === "__tests__") continue;
    const complet = path.join(dossier, nom);
    if (statSync(complet).isDirectory()) out.push(...sources(complet));
    else if (/\.tsx?$/.test(nom) && !/\.(spec|test)\./.test(nom)) out.push(complet);
  }
  return out;
}

describe("🔴 les pages de la notice sont calculées à chaque visite", () => {
  it.each(PAGES_DE_LA_NOTICE)("%s : force-dynamic, ni revalidate ni force-static", (page) => {
    const c = code(path.join(LOCALE, page, "page.tsx"));
    expect(c).toMatch(/export const dynamic\s*=\s*["']force-dynamic["']/);
    expect(c).not.toMatch(/export const revalidate\b/);
    expect(c).not.toMatch(/force-static/);
  });

  it("🔑 contre-témoin : rgpd et cookies n'affichent pas la notice (sinon les ajouter à la liste)", () => {
    for (const page of PAGES_SANS_LA_NOTICE) {
      for (const f of sources(path.join(LOCALE, page))) {
        expect(code(f), f).not.toMatch(/visio-annonce|content\/subprocessors/);
      }
      expect(code(path.join(LOCALE, page, "page.tsx"))).not.toMatch(/CN_FR|complementsNotice/);
    }
  });

  it("🔑 contre-témoin : un fichier figé serait refusé par la même règle", () => {
    const fige = "export const revalidate = 86400;\nexport default function P() { return null }";
    expect(/export const dynamic\s*=\s*["']force-dynamic["']/.test(fige)).toBe(false);
    expect(/export const revalidate\b/.test(fige)).toBe(true);
  });
});
