import { describe, expect, it } from "vitest";
import { alertesRendu } from "../../alertes/detecteurs";
import { sondeRendu } from "../rendu";

const page = (h1: string, extra = "") =>
  `<html><head><title>T</title><meta name="viewport" content="width=device-width">
  <link rel="canonical" href="https://exemple.fr/fr"><link rel="stylesheet" href="/_next/a.css">
  <script src="/_next/a.js"></script><script type="application/ld+json">{"@type":"Organization"}</script>
  </head><body><h1>${h1}</h1><p>${"mot ".repeat(250)}</p><a href="/fr/x">x</a>${extra}</body></html>`;

const faux = (robots: string, mobile: string, bureau = mobile) =>
  (async (u: string | URL, init?: RequestInit) => {
    if (String(u).endsWith("/robots.txt")) return new Response(robots);
    const ua = String((init?.headers as Record<string, string>)["User-Agent"]);
    return new Response(ua.includes("Mobile") ? mobile : bureau);
  }) as typeof fetch;

const sonder = (fetcher: typeof fetch) =>
  sondeRendu({ fetcher, hote: "exemple.fr", chemins: ["/fr"] });

describe("vue des robots (R13)", () => {
  it("page saine", async () => {
    const r = await sonder(faux("User-agent: *\nAllow: /", page("Titre")));
    expect(r).toEqual({ statut: "ok", pages: 1, ressourcesBloquees: 0, defauts: [] });
  });

  it("ressource bloquée et parité : signalées, et alerte", async () => {
    const r = await sonder(faux("User-agent: *\nDisallow: /_next/", page("Titre"), page("Autre")));
    expect(r).toMatchObject({
      statut: "signale",
      ressourcesBloquees: 2,
      defauts: [{ chemin: "/fr", motifs: ["parite_h1", "ressource_bloquee"] }],
    });
    const T = new Date("2026-12-23T08:00:00Z");
    const a = alertesRendu({ releveLe: "2026-12-22T08:00:00Z", rendu: r }, T);
    expect(a.map((x) => x.cle)).toEqual(["rendu-robots:parite_h1+ressource_bloquee"]);
    expect(alertesRendu({ releveLe: "2026-12-01T08:00:00Z", rendu: r }, T)).toEqual([]);
  });

  it("HTML vide sans JavaScript = défauts ; site muet = indisponible", async () => {
    const vide = await sonder(faux("", "<html><body><div id=app></div></body></html>"));
    expect(vide).toMatchObject({
      defauts: [{ motifs: ["h1_absent", "texte_court", "liens_absents", "viewport_absent"] }],
    });
    const muet = (async () => {
      throw new Error("réseau");
    }) as typeof fetch;
    expect(await sonder(muet)).toMatchObject({ statut: "indisponible" });
  });
});
