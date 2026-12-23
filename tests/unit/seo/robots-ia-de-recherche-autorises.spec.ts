/**
 * G9 — Les robots IA de RECHERCHE (et les moteurs) restent AUTORISÉS dans robots.txt.
 *
 * Doctrine du dépôt (robots.ts) : aucun robot d'IA n'est nommé, tous héritent du groupe
 * `User-agent: *`. Ce qui compte n'est donc pas qu'un nom figure dans le fichier, mais que
 * chacun de ces agents soit, au final, autorisé sur les pages publiques. Le test résout les
 * règles comme un robot (groupe nommé s'il existe, sinon `*` ; plus longue règle gagnante,
 * `Allow` l'emportant à égalité) : il rougit si un `Disallow` ciblé ou un groupe qui exclut
 * l'un d'eux apparaît.
 *
 * Les règles H1 (`?_rsc`, `/appel?…`) doivent rester en place.
 */
import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/seo", () => ({ SITE_URL: "https://axion-ia.com" }));

import robots from "@/app/robots";

type Regle = {
  userAgent?: string | string[];
  allow?: string | string[];
  disallow?: string | string[];
};

const REGLES = robots().rules as Regle[];

const AGENTS_RECHERCHE = [
  "OAI-SearchBot",
  "ChatGPT-User",
  "PerplexityBot",
  "Perplexity-User",
  "Claude-SearchBot",
  "Claude-User",
  "Applebot",
  "Bingbot",
  "Googlebot",
] as const;

const tab = (v: string | string[] | undefined): string[] =>
  v === undefined ? [] : Array.isArray(v) ? v : [v];

function groupePour(agent: string): Regle {
  const nomme = REGLES.find((r) =>
    tab(r.userAgent).some((u) => u.toLowerCase() === agent.toLowerCase()),
  );
  const groupe = nomme ?? REGLES.find((r) => tab(r.userAgent).includes("*"));
  if (!groupe) throw new Error(`aucun groupe robots.txt pour ${agent}`);
  return groupe;
}

/** Motif robots.txt → RegExp (`*` = n'importe quoi, `$` = fin). */
function motif(p: string): RegExp {
  const echappe = p.replace(/[.+?^{}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*");
  return new RegExp(`^${echappe.endsWith("$") ? echappe : echappe}`);
}

function autorise(agent: string, chemin: string): boolean {
  const g = groupePour(agent);
  let meilleur = { longueur: -1, allow: true };
  for (const [liste, allow] of [
    [tab(g.allow), true],
    [tab(g.disallow), false],
  ] as const) {
    for (const p of liste) {
      if (p === "") continue;
      if (!motif(p).test(chemin)) continue;
      const longueur = p.length;
      if (longueur > meilleur.longueur || (longueur === meilleur.longueur && allow)) {
        meilleur = { longueur, allow };
      }
    }
  }
  return meilleur.longueur === -1 ? true : meilleur.allow;
}

const PAGES_PUBLIQUES = [
  "/",
  "/fr",
  "/fr/journee-ia",
  "/fr/blog/un-article",
  "/fr/guides/un-guide",
  "/fr/equipe/williams",
  "/fr/appel",
  "/fr/appel?depuis=entete",
  "/api/markdown/blog/un-article",
  "/_next/static/chunks/app.js",
];

describe("G9 — robots IA de recherche autorisés", () => {
  for (const agent of AGENTS_RECHERCHE) {
    it(`${agent} peut lire les pages publiques`, () => {
      for (const chemin of PAGES_PUBLIQUES) {
        expect(autorise(agent, chemin), `${agent} → ${chemin}`).toBe(true);
      }
    });

    it(`${agent} n'est visé par aucun « Disallow: / »`, () => {
      const g = groupePour(agent);
      expect(tab(g.disallow)).not.toContain("/");
    });
  }

  it("le résolveur reconnaît bien un robot bloqué (garde du test lui-même)", () => {
    expect(autorise("Bytespider", "/fr")).toBe(false);
  });

  it("les règles H1 restent en place pour tous les robots", () => {
    const g = groupePour("*");
    const dis = tab(g.disallow);
    expect(dis).toContain("/*?_rsc=");
    expect(dis).toContain("/*&_rsc=");
    expect(dis).toContain("/*/appel?*utm_");
    expect(dis).toContain("/*/appel/reserver");
    for (const agent of AGENTS_RECHERCHE) {
      expect(autorise(agent, "/fr/blog/x?_rsc=abc"), agent).toBe(false);
      expect(autorise(agent, "/fr/appel/reserver"), agent).toBe(false);
    }
  });
});
