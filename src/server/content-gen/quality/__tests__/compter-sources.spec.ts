import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { compterSourcesCitees } from "../compter-sources";

const a = (url: string) => `<p>Voir <a href="${url}">la source</a>.</p>`;
const DGCCRF = a("https://www.economie.gouv.fr/dgccrf");
const SERVICE_PUBLIC = a("https://www.service-public.fr/");

describe("compterSourcesCitees", () => {
  it("article approuvé par une personne : les sites officiels comptent", () => {
    expect(compterSourcesCitees(DGCCRF + SERVICE_PUBLIC, true)).toBe(2);
  });

  it("sans approbation humaine : seul le catalogue fait foi", () => {
    expect(compterSourcesCitees(DGCCRF + SERVICE_PUBLIC, false)).toBe(0);
  });

  it("la même adresse citée deux fois ne compte qu'une fois", () => {
    expect(compterSourcesCitees(DGCCRF + DGCCRF, true)).toBe(1);
  });

  it("deux écritures de la même page ne font qu'une source", () => {
    const html =
      SERVICE_PUBLIC +
      a("https://service-public.fr") +
      a("http://www.service-public.fr/#aide") +
      a("https://www.service-public.fr/?utm_source=x");
    expect(compterSourcesCitees(html, true)).toBe(1);
  });

  it("une adresse illisible est ignorée, sans erreur", () => {
    expect(compterSourcesCitees(a("https://[illisible") + DGCCRF, true)).toBe(1);
  });

  it("un site inconnu, exclu ou qui imite un site officiel ne compte pas", () => {
    const html =
      a("https://blog-inconnu.example/ia") +
      a("https://www.reddit.com/r/france") +
      a("https://economie.gouv.fr.exemple.com/dgccrf");
    expect(compterSourcesCitees(html, true)).toBe(0);
  });

  it("le worker de publication s'en sert avec l'approbation de la fiche", () => {
    const src = readFileSync(
      join(process.cwd(), "src/server/queue/workers/content-publish-worker.ts"),
      "utf8",
    );
    expect(src).toMatch(
      /compterSourcesPourPorte\(\s*output\.sourceActualiteAbsente === true,\s*bodyHtml,\s*!!review\.reviewedBy,?\s*\)/,
    );
  });
});
