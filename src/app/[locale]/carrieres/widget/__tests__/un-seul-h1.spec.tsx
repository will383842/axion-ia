/** Widget d'offres : un H1 et un seul, dans les deux versions, avec ou sans ville. */
import { readFileSync } from "node:fs";
import type { ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({ nouvelle: false }));

vi.mock("@/lib/refonte/choix", () => ({ pageNouvelle: async () => m.nouvelle }));
vi.mock("@/lib/careers/job-offers", () => ({ listPublishedJobOffers: async () => [] }));
vi.mock("@/components/careers/EmbedAutoResize", () => ({ EmbedAutoResize: () => null }));
vi.mock("next-intl/server", () => ({ setRequestLocale: () => undefined }));
vi.mock("next/navigation", () => ({ notFound: vi.fn() }));

import Page from "../page";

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
