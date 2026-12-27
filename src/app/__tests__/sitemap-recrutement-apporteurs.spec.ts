// @vitest-environment node
/** `/fr/apporteur-affaires` est indexable et canonique vers elle-même : elle doit figurer au plan recrutement. */
import { expect, it, vi } from "vitest";

import { GET } from "@/app/sitemap-recrutement.xml/route";
import { parseSitemap } from "@/lib/seo/plan-du-site-lecture";

// Base joignable et vide : aucune page d'apporteur ouverte par la base.
vi.mock("@/lib/prisma", () => ({ prisma: { setting: { findMany: async () => [] } } }));

it("la page des apporteurs figure une seule fois, datée, au plan recrutement", async () => {
  const urls = parseSitemap(await (await GET()).text());
  const page = urls.filter((u) => new URL(u.loc).pathname === "/fr/apporteur-affaires");
  expect(page).toHaveLength(1);
  expect(page[0]?.lastmod).toBeTruthy();
});

it("les pages sœurs en noindex restent hors du plan", async () => {
  const chemins = parseSitemap(await (await GET()).text()).map((u) => new URL(u.loc).pathname);
  expect(chemins).not.toContain("/fr/apporteur-affaires/commissions");
  expect(chemins).not.toContain("/fr/apporteur-affaires/video");
  expect(chemins).not.toContain("/fr/apporteur-affaires-independant-formation-ia-entreprise");
});
