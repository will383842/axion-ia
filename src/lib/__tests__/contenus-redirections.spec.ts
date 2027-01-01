import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { cheminContenus, ecransTechniques } from "../contenus-redirections";

const P = "admin-x";
const G = `/fr/${P}/content-gen`;
const C = `/fr/${P}/contenus`;

function renvoi(adresse: string): string | null {
  const u = new URL(adresse, "https://exemple.invalid");
  return cheminContenus(u.pathname, u.searchParams, P);
}

const NOUVELLE = `${C}/campagnes?nouvelle=1#nouvelle`;

describe("anciens écrans du générateur → console contenus", () => {
  it.each([
    ["", C],
    ["/", C],
    ["/coverage", `${C}/campagnes`],
    ["/campaigns", `${C}/campagnes`],
    ["/geo/batches", `${C}/campagnes`],
    ["/geo/history", `${C}/campagnes`],
    ["/coverage/new", NOUVELLE],
    ["/coverage/presets", NOUVELLE],
    ["/campaigns/new", NOUVELLE],
    ["/geo/batches/new", NOUVELLE],
    ["/coverage/c1", `${C}/campagnes/c1`],
    ["/coverage/c1/", `${C}/campagnes/c1`],
    ["/geo/batches/c1", `${C}/campagnes/c1`],
    ["/coverage/c1?ajouter=5&autre=1", `${C}/campagnes/c1?ajouter=5`],
    ["/coverage/c1?ajoute=5", `${C}/campagnes/c1?ajoute=5`],
    ["/review-queue", `${C}/relire`],
    ["/review-queue/r1", `${C}/relecture/r1`],
    ["/publications", `${C}/publies`],
    ["/publications-status", `${C}/publies`],
    ["/publications-status?tier=tier_1", `${C}/publies`],
    ["/publications/a1/edit", `${C}/article/a-a1`],
    ["/settings/kill-switch", `${C}/reglages`],
    ["/plan-365", `${C}/reglages/rythme`],
    ["/costs", `${C}/reglages/rythme`],
    ["/rss", `${C}/reglages/sources`],
    ["/rss/new", `${C}/reglages/sources`],
    ["/rss/import", `${C}/reglages/sources`],
    ["/rss/s1", `${C}/reglages/sources`],
    ["/hero-images", `${C}/reglages/photos`],
    ["/kb-readonly", `${C}/reglages/connaissances`],
    ["/kb-readonly/k1", `${C}/reglages/connaissances`],
    ["/settings/banned-phrases", `${C}/reglages/phrases`],
    ["/jobs?echecs=recents", `${C}/relire#en-panne`],
    ["/jobs?echecs=recents&_rsc=abc", `${C}/relire#en-panne`],
  ])("content-gen%s → %s", (depuis, vers) => {
    expect(renvoi(`${G}${depuis}`)).toBe(vers);
  });

  it("/en/… arrive directement sur la page en français", () => {
    expect(renvoi(`/en/${P}/content-gen/coverage`)).toBe(`${C}/campagnes`);
  });

  it.each([
    // « Visibilité » : jamais.
    "/pilotage",
    "/pilotage?onglet=google",
    "/pilotage/donnees-structurees",
    "/keyword-tracking",
    "/keyword-strategy",
    // Écrans techniques : adresse gardée.
    "/jobs",
    "/jobs/j1",
    "/jobs?status=waiting",
    // La liste technique des échecs, toutes dates : elle reste (seul « échecs récents » bouge).
    "/jobs?status=failed",
    "/jobs?status=failed&_rsc=abc",
    "/jobs?status=failed&queue=content-indexnow",
    "/jobs?slug=x",
    "/monitoring",
    "/quality",
    "/plan-2027",
    "/settings",
    "/settings/providers",
    "/settings/policies",
    "/settings/quality-loop",
    "/city-equity",
    "/geo",
    "/geo/coverage-table",
    "/geo/coverage-table/export.csv",
    "/geo/nantes/generate",
    "/templates/t1",
    "/orchestrator/adhoc",
    "/queue",
    "/orchestrator",
    "/author/manon",
    "/campaigns/inconnue",
    "/publications/a1",
    "/constructor",
  ])("content-gen%s ne bouge pas", (chemin) => {
    expect(renvoi(`${G}${chemin}`)).toBeNull();
  });

  it("?ancien=1 garde l'ancien écran", () => {
    for (const chemin of ["", "/coverage", "/coverage/c1", "/jobs?echecs=recents&x=1", "/costs"]) {
      const sep = chemin.includes("?") ? "&" : "?";
      expect(renvoi(`${G}${chemin}${sep}ancien=1`), chemin).toBeNull();
    }
  });

  it("préfixe faux ou hors console : rien", () => {
    expect(renvoi("/fr/autre/content-gen/coverage")).toBeNull();
    expect(renvoi("/fr/content-gen/coverage")).toBeNull();
    expect(renvoi(`/fr/${P}/content-genx`)).toBeNull();
    expect(cheminContenus("/fr/adminXx/content-gen", new URLSearchParams(), "admin.x")).toBeNull();
  });

  it("aucune boucle : aucune destination n'est elle-même renvoyée", () => {
    for (const chemin of ["", "/coverage", "/coverage/new", "/review-queue/r1", "/costs"]) {
      expect(renvoi(renvoi(`${G}${chemin}`)!), chemin).toBeNull();
    }
  });
});

describe("gestes gardés sur les anciens écrans", () => {
  it.each([
    "/campaigns/new?ville=nantes",
    "/coverage/new?preset=villes",
    "/coverage/new?ville=nantes&x=1",
    "/coverage/presets?preset=villes",
  ])("content-gen%s ne bouge pas (la demande porte une ville ou un modèle)", (chemin) => {
    expect(renvoi(`${G}${chemin}`)).toBeNull();
  });

  it("chaque écran technique s'ouvre : jamais renvoyé, et la page existe", () => {
    const liens = ecransTechniques(P);
    expect(liens.map((l) => l.href)).toEqual(
      ["publications", "publications-status", "hero-images", "rss/import", "coverage/presets"].map(
        (e) => `${G}/${e}?ancien=1`,
      ),
    );
    for (const l of liens) {
      expect(renvoi(l.href), l.href).toBeNull();
      const dossier = l.href.slice(G.length + 1).split("?")[0]!;
      const page = `src/app/[locale]/(admin)/[adminPrefix]/content-gen/${dossier}/page.tsx`;
      expect(existsSync(page), page).toBe(true);
    }
  });
});
