import { describe, expect, it } from "vitest";

import { DOSSIER_ADMIN } from "../../exploration/dossiers";
import { agreger404, GABARIT_AUTRES, GABARITS_404_MAX, gabarit404 } from "../robots-404";

const CONSOLE = "console-secrete-42";
const META = "meta-externalagent/1.1 (+https://developers.facebook.com/docs/sharing/webmasters)";
const l = (chemin: string, nombre: number, statut = 404, userAgent = META) => ({
  date: "2026-12-24",
  userAgent,
  chemin,
  nombre,
  statut,
});

describe("404 par robot : forme d'adresse", () => {
  it.each([
    ["/fr/blog/un-article", "/fr/blog/*"],
    ["/api/markdown/faq/une-question", "/api/markdown/faq/*"],
    ["/_next/static/chunks/abc.js", "/_next/*/*/*"],
    ["/fr/blog/x?utm_source=mail&email=a@b.fr", "/fr/blog/*"],
    ["/compte?email=a@b.fr", "/compte"],
    ["/", "/"],
  ])("%s → %s", (chemin, forme) => {
    expect(gabarit404(chemin, CONSOLE)).toBe(forme);
  });

  it("aucune donnée personnelle : e-mail, téléphone, jeton ou texte encodé dans le premier dossier", () => {
    for (const s of ["jean.dupont@exemple.fr", "0612345678", "a".repeat(41), "J%C3%A9r%C3%B4me"]) {
      expect(gabarit404(`/${s}`, CONSOLE)).toBe("/*");
      expect(gabarit404(`/fr/${s}/x`, CONSOLE)).toBe("/fr/*/*");
    }
  });

  it("la console est masquée où qu'elle soit et quelle que soit la casse", () => {
    for (const c of [
      `/fr/${CONSOLE}/x`,
      `/${CONSOLE}`,
      `/${CONSOLE.toUpperCase()}/y`,
      `/${CONSOLE}.php`,
    ])
      expect(gabarit404(c, CONSOLE)).toBe(DOSSIER_ADMIN);
  });

  it("une adresse très profonde reste bornée", () => {
    expect(gabarit404(`/x${"/y".repeat(500)}`, CONSOLE).length).toBeLessThan(40);
  });
});

describe("404 par robot : agrégat", () => {
  it("compte les seules 404 des robots d'IA, par robot et par forme, les plus demandées d'abord", () => {
    expect(
      agreger404(
        [
          l("/fr/blog/a", 2),
          l("/fr/blog/b", 3),
          l("/api/markdown/faq/x", 40),
          l("/fr/blog/c", 100, 200),
          l("/fr/blog/d", 100, 410),
          l("/fr/blog/e", 7, 404, "Mozilla/5.0 Chrome"),
          l("/fr/blog/f", 1, 404, "GPTBot/1.2"),
        ],
        CONSOLE,
      ),
    ).toEqual([
      {
        robot: "meta-externalagent",
        total: 45,
        gabarits: [
          { gabarit: "/api/markdown/faq/*", nombre: 40 },
          { gabarit: "/fr/blog/*", nombre: 5 },
        ],
      },
      { robot: "gptbot", total: 1, gabarits: [{ gabarit: "/fr/blog/*", nombre: 1 }] },
    ]);
  });

  it("borné : au-delà du plafond, le reste est additionné, jamais perdu", () => {
    const [r] = agreger404(
      Array.from({ length: 5_000 }, (_, i) => l(`/dossier-${i}/x`, 1)),
      CONSOLE,
    );
    expect(r!.gabarits).toHaveLength(GABARITS_404_MAX + 1);
    expect(r!.gabarits.at(-1)!.gabarit).toBe(GABARIT_AUTRES);
    expect(r!.gabarits.reduce((s, g) => s + g.nombre, 0)).toBe(5_000);
    expect(r!.total).toBe(5_000);
  });
});
