/**
 * Les cinq pages « L'IA pour <public> » (refonte 2027) au plan du site : une adresse FR par page dont la clé
 * `pour-<public>` vaut « nouvelle », aucune quand elle est éteinte, jamais d'adresse EN, et chaque adresse
 * correspond à une page qui existe sur disque.
 */
import { existsSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", () => ({
  prisma: {
    article: { findMany: vi.fn(async () => []), findFirst: vi.fn(async () => null) },
    category: { findMany: vi.fn(async () => []) },
    knowledgeEntry: { findMany: vi.fn(async () => []), count: vi.fn(async () => 0) },
    jobOffer: { findMany: vi.fn(async () => []) },
  },
}));

import sitemap from "../sitemap";
import { SLUGS_POUR, clePour } from "../[locale]/pour/[public]/cles";
import { PAGES_POUR } from "../[locale]/pour/[public]/_v2027/contenu-2027";
import { SITE_URL } from "@/lib/seo";
import { REFONTE } from "@/lib/refonte/pages";

const pages = REFONTE.pages as Record<string, string>;
const initial = Object.fromEntries(SLUGS_POUR.map((s) => [clePour(s), pages[clePour(s)]]));
afterEach(() => {
  for (const [k, v] of Object.entries(initial)) pages[k] = v as string;
});

const urlsPour = async () =>
  (await sitemap({ id: Promise.resolve("pages") }))
    .map((e) => e.url)
    .filter((u) => u.includes("/pour/"));

describe("pages.xml : les 5 pages « pour »", () => {
  it("la liste du plan est celle des pages (cinq, sans doublon)", () => {
    expect(PAGES_POUR.map((p) => p.slug).sort()).toEqual([...SLUGS_POUR].sort());
    expect(SLUGS_POUR).toHaveLength(5);
  });

  it("clés allumées : les 5 adresses FR sont au plan, aucune adresse EN", async () => {
    for (const s of SLUGS_POUR) pages[clePour(s)] = "nouvelle";
    const urls = await urlsPour();
    expect(urls.sort()).toEqual(SLUGS_POUR.map((s) => `${SITE_URL}/fr/pour/${s}`).sort());
    expect(urls.some((u) => u.includes("/en/"))).toBe(false);
  });

  it("clés éteintes : aucune adresse au plan", async () => {
    for (const s of SLUGS_POUR) pages[clePour(s)] = "ancienne";
    expect(await urlsPour()).toEqual([]);
  });

  it("une seule clé allumée : seule sa page est au plan", async () => {
    for (const s of SLUGS_POUR) pages[clePour(s)] = "ancienne";
    pages["pour-pme"] = "nouvelle";
    expect(await urlsPour()).toEqual([`${SITE_URL}/fr/pour/pme`]);
  });

  it("chaque adresse du plan correspond à une page existante", async () => {
    for (const s of SLUGS_POUR) pages[clePour(s)] = "nouvelle";
    expect(existsSync(join(__dirname, "../[locale]/pour/[public]/page.tsx"))).toBe(true);
    for (const u of await urlsPour()) {
      const slug = u.replace(`${SITE_URL}/fr/pour/`, "");
      expect(
        PAGES_POUR.some((p) => p.slug === slug),
        u,
      ).toBe(true);
    }
  });
});
