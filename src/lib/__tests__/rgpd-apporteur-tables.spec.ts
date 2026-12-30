// Une table ou une colonne neuve du dossier d'apporteur doit dire ce qu'elle devient dans la copie (art. 15).
import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/prisma", () => ({ prisma: {} }));

import { autresRubriquesDe } from "../rgpd-apporteur-autres-rubriques";
import {
  COLONNES_FICHE_HORS_COPIE,
  HORS_COPIE_APPORTEUR,
  TABLES_DU_DOSSIER,
} from "../rgpd-apporteur-tables";
import { SELECTION_FICHE } from "../rgpd-reseau-apporteur";

const SCHEMA = readFileSync("prisma/schema.prisma", "utf8");
const modeles = [...SCHEMA.matchAll(/^model (\w+) \{([\s\S]*?)^\}/gm)].map((m) => ({
  nom: m[1]!,
  corps: m[2]!,
}));
const reliees = modeles
  .filter((m) => /^\s+(apporteurId|apporteurReseauId|presentateurId)\s/m.test(m.corps))
  .map((m) => /@@map\("([^"]+)"\)/.exec(m.corps)![1]!);

describe("copie d'un apporteur : rien n'échappe en silence", () => {
  it("chaque table reliée au dossier est rendue ou déclarée, et aucune entrée n'est morte", () => {
    expect(reliees.length).toBeGreaterThan(40);
    expect(reliees.filter((t) => !(t in TABLES_DU_DOSSIER))).toEqual([]);
    expect(Object.keys(TABLES_DU_DOSSIER).filter((t) => !reliees.includes(t))).toEqual([]);
  });

  it("chaque colonne de la fiche est rendue ou déclarée, jamais les deux", () => {
    const corps = modeles.find((m) => m.nom === "ApporteurReseau")!.corps;
    const colonnes = [...corps.matchAll(/^ {2}(\w+)\s+(\w+)(\[\])?/gm)]
      .filter((c) => !c[3] && c[2] !== "ApporteurReseau")
      .map((c) => c[1]!);
    expect(colonnes.length).toBeGreaterThan(30);
    const rendues = Object.keys(SELECTION_FICHE).filter((c) => c !== "id");
    const dites = Object.keys(COLONNES_FICHE_HORS_COPIE);
    expect(colonnes.filter((c) => !rendues.includes(c) && !dites.includes(c))).toEqual([]);
    expect(rendues.filter((c) => dites.includes(c))).toEqual([]);
  });

  it("une rubrique annoncée existe, une lecture en panne est nommée au lieu de passer pour vide", async () => {
    const r = await autresRubriquesDe("6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b");
    const annoncees = Object.values(TABLES_DU_DOSSIER).flatMap((s) =>
      "rubrique" in s && s.rubrique.startsWith("autresRubriques.") ? [s.rubrique.slice(16)] : [],
    );
    const { illisibles, ...rubriques } = r;
    expect(Object.keys(rubriques).sort()).toEqual([...new Set(annoncees)].sort());
    expect([...illisibles].sort()).toEqual(Object.keys(rubriques).sort());
  });

  it("les exclusions sont dites en phrases", () => {
    expect(HORS_COPIE_APPORTEUR.length).toBeGreaterThan(5);
    for (const p of HORS_COPIE_APPORTEUR) expect(p).toMatch(/\.$/);
  });
});
