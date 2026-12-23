/**
 * Tests — L0-08 / LLMS-1 (W5) : les textes communs de `llms*.txt` ne nomment aucune ville.
 *
 * Décision de Will (2026-10-18) : Axion-IA.com se présente comme une entreprise qui intervient partout
 * en France ; « Grenoble » / « Grenoblois » ne figurent pas dans les textes communs. La ville propre d'un
 * collaborateur peut être Grenoble : elle n'apparaît alors QUE sur sa ligne, dans la section
 * « Collaboratrices et collaborateurs d'Axion-IA.com ». Les pages légales (siège) ne sont pas lues ici.
 */

import { describe, it, expect, vi } from "vitest";

vi.mock("@/lib/seo", () => ({ SITE_URL: "https://axion-ia.com" }));

const h = vi.hoisted(() => ({
  collab: [] as Array<{
    slug: string;
    titre: string;
    genre: "collaborateur" | "collaboratrice";
    prenom?: string;
    ville?: string;
    departement?: string;
  }>,
}));
vi.mock("@/app/_llms/collaborateurs", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/app/_llms/collaborateurs")>();
  return { ...actual, collaborateursPourLlms: async () => h.collab };
});

import { GET as getLlms } from "./llms.txt/route";
import { GET as getLlmsFull } from "./llms-full.txt/route";

const SORTIES = [
  ["llms.txt", await (await getLlms()).text()],
  ["llms-full.txt", await (await getLlmsFull()).text()],
] as const;

/** Le texte SANS la section « Collaboratrices et collaborateurs d'Axion-IA.com ». */
const sansSectionCollaborateurs = (t: string) =>
  t.replace(/\n## Collaboratrices et collaborateurs d'Axion-IA.com\n[\s\S]*?(?=\n## |$)/, "");

describe.each(SORTIES)("%s — sans ville, partout en France", (_nom, corps) => {
  it("ne contient ni « Grenoble » ni « Grenoblois » (insensible à la casse)", () => {
    expect(sansSectionCollaborateurs(corps)).not.toMatch(/grenobl/i);
  });

  it("dit que l'entreprise intervient partout en France", () => {
    expect(corps).toMatch(/partout en France/i);
  });
});

describe("un collaborateur à Grenoble", () => {
  it("Grenoble n'apparaît QUE sur la ligne de Paul", async () => {
    h.collab = [
      {
        slug: "paul",
        titre: "Paul, collaborateur Axion-IA.com à Grenoble",
        genre: "collaborateur",
        prenom: "Paul",
        ville: "Grenoble",
        departement: "38",
      },
    ];
    for (const get of [getLlms, getLlmsFull]) {
      const corps = await (await get()).text();
      const lignes = corps.split("\n").filter((l) => /grenobl/i.test(l));
      expect(lignes).toHaveLength(1);
      expect(lignes[0]).toContain("/fr/equipe/paul");
      expect(sansSectionCollaborateurs(corps)).not.toMatch(/grenobl/i);
    }
    h.collab = [];
  }, 30_000);
});
