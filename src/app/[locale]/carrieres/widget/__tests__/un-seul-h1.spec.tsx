/** Widget d'offres : un H1 et un seul, dans les deux versions, avec ou sans ville. */
import { readFileSync } from "node:fs";
import type { ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({ nouvelle: false, offres: [] as unknown[] }));

vi.mock("@/lib/refonte/choix", () => ({ pageNouvelle: async () => m.nouvelle }));
vi.mock("@/lib/careers/job-offers", async (original) => ({
  ...(await original<typeof import("@/lib/careers/job-offers")>()),
  listPublishedJobOffers: async () => m.offres,
}));
vi.mock("@/components/careers/EmbedAutoResize", () => ({ EmbedAutoResize: () => null }));
vi.mock("next-intl/server", () => ({ setRequestLocale: () => undefined }));
vi.mock("next/navigation", () => ({ notFound: vi.fn() }));

import Page, { metadata } from "../page";

async function h1(nouvelle: boolean, city?: string): Promise<string[]> {
  m.nouvelle = nouvelle;
  const page: ReactElement = await Page({
    params: Promise.resolve({ locale: "fr" }),
    searchParams: Promise.resolve(city ? { city } : {}),
  });
  const html = renderToStaticMarkup(page);
  expect(html).toContain("axion-offers-embed-shell");
  return [...html.matchAll(/<h1[^>]*>(.*?)<\/h1>/g)].map((x) => x[1] ?? "");
}

describe("widget d'offres : titre de page", () => {
  it.each([
    ["version 2027", true],
    ["ancienne version", false],
  ])("%s", async (_nom, nouvelle) => {
    expect(await h1(nouvelle)).toEqual(["Offres d’emploi Axion-IA.com"]);
    expect(await h1(nouvelle, "Lyon")).toEqual(["Offres d’emploi Axion-IA.com à Lyon"]);
  });
});

describe("widget d'offres : métadonnées", () => {
  it("titre d'onglet propre, page toujours en noindex", () => {
    expect(metadata.title).toEqual({ absolute: "Offres d'emploi · Axion-IA.com" });
    expect(metadata.robots).toEqual({ index: false, follow: false });
  });
});

describe("widget d'offres 2027 : logo", () => {
  it("logo officiel rectangle, le même fichier que l'en-tête du site, dans un lien nommé", async () => {
    m.nouvelle = true;
    const html = renderToStaticMarkup(
      await Page({ params: Promise.resolve({ locale: "fr" }), searchParams: Promise.resolve({}) }),
    );
    const src = readFileSync("src/components/nav/v2027/HeaderV2027.tsx", "utf8").match(
      /SRC_LOGO = "([^"]+)"/,
    )?.[1];
    expect(src).toBeTruthy();
    const lien = html.match(/<header class="cwi-tete">(<a [\s\S]*?<\/a>)/)?.[1] ?? "";
    expect(lien).toContain('aria-label="Axion-IA.com, carrières"');
    expect(lien).toContain(`src="${src}"`);
    expect(lien).toContain('width="104" height="44"');
  });
});

describe("widget d'offres : offres ouvertes seulement", () => {
  const offre = (id: string, extra: object = {}) => ({
    id,
    slug: id,
    status: "published",
    filledAt: null,
    validThrough: null,
    titleFr: `Poste ${id}`,
    titleEn: null,
    summaryFr: "Résumé.",
    summaryEn: null,
    category: "tech",
    city: null,
    workMode: "remote",
    contractLabel: "CDI",
    datePosted: new Date("2026-01-01"),
    ...extra,
  });

  it.each([true, false])("pourvue ou expirée : ni affichée ni comptée (2027 : %s)", async (v) => {
    m.nouvelle = v;
    m.offres = [
      offre("ouverte"),
      offre("pourvue", { filledAt: new Date("2026-02-01") }),
      offre("expiree", { validThrough: new Date("2026-02-01") }),
    ];
    const html = renderToStaticMarkup(
      await Page({ params: Promise.resolve({ locale: "fr" }), searchParams: Promise.resolve({}) }),
    );
    m.offres = [];
    expect(html).toContain("Poste ouverte");
    expect(html).not.toMatch(/Poste (?:pourvue|expiree)/);
    if (v) expect(html).toContain("<b>1</b> métier<");
  });
});
