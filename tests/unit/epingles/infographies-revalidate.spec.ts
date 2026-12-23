import { describe, expect, it } from "vitest";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { ROUTES_AVEC_INFOGRAPHIES } from "../../../src/server/epingles/routes-avec-infographies";

/**
 * Plan § 3.2 et décision D7 : les 9 sous-pages `implementation/<x>` et les 13 pages
 * `implementation/par-fonction/[slug]` étaient figées au build (base bouchon). Pour que l'image
 * y apparaisse sans nouveau déploiement, elles passent en ISR 3600 ; `dynamicParams = false`
 * reste en place pour les 13.
 */
const lire = (f: string) => readFileSync(join(process.cwd(), f), "utf8");
const APP = "src/app/[locale]/implementation";

const SOUS_PAGES = [
  "agents",
  "chatbot",
  "crm-erp",
  "documents",
  "ia-custom",
  "integrations",
  "no-code",
  "processus",
  "structuration",
];

describe("ISR sur les pages d'implémentation (D7)", () => {
  for (const s of SOUS_PAGES)
    it(`implementation/${s} : export const revalidate = 3600`, () => {
      expect(lire(`${APP}/${s}/page.tsx`)).toMatch(/^export const revalidate = 3600;/m);
    });

  it("implementation/par-fonction/[slug] : revalidate 3600 ET dynamicParams = false", () => {
    const code = lire(`${APP}/par-fonction/[slug]/page.tsx`);
    expect(code).toMatch(/^export const revalidate = 3600;/m);
    expect(code).toMatch(/^export const dynamicParams = false;/m);
  });
});

describe("toutes les pages de la liste fermée restent en ISR (aucune ne passe en dynamique)", () => {
  for (const r of ROUTES_AVEC_INFOGRAPHIES) {
    it(`${r.motif}`, () => {
      expect(existsSync(join(process.cwd(), r.fichierPage))).toBe(true);
      const code = lire(r.fichierPage);
      expect(code).toMatch(/^export const revalidate = (3600|86400);/m);
      expect(code).not.toMatch(/export const dynamic\s*=\s*["']force-dynamic["']/);
    });
  }
});
