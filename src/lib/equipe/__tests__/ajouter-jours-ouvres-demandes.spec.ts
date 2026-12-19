import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { ajouterJoursOuvresDemandes, lundiDePentecote } from "../jours-ouvres-demandes";
import { ajouterJoursOuvres } from "@/lib/jours-ouvres";

/** Dates ordinaires : aucun lundi de Pentecôte ne se trouve entre le départ et l'arrivée. */
const DEPARTS_ORDINAIRES = [
  "2026-01-12T09:30:00.000Z",
  "2026-02-03T14:05:00.000Z",
  "2026-03-02T07:00:00.000Z",
  "2026-06-10T22:45:00.000Z", // 00 h 45 le lendemain à Paris
  "2026-09-15T10:00:00.000Z",
  "2026-10-23T16:20:00.000Z",
  "2026-11-30T12:00:00.000Z",
  "2026-12-07T10:00:00.000Z",
  "2026-12-18T17:00:00.000Z", // traverse Noël et le 1er janvier
  "2027-04-09T08:15:00.000Z", // traverse le lundi de Pâques
];

describe("ajouterJoursOuvresDemandes : même sémantique que l'ancienne fonction hors Pentecôte", () => {
  for (const depart of DEPARTS_ORDINAIRES) {
    for (const n of [0, 1, 2, 5, 7, 10]) {
      it(`${depart} + ${n} jour(s) ouvré(s) : même instant`, () => {
        const d = new Date(depart);
        const neuf = ajouterJoursOuvresDemandes(d, n);
        const ancien = ajouterJoursOuvres(d, n);
        expect(neuf.toISOString()).toBe(ancien.toISOString());
        // L'entrée n'est jamais modifiée.
        expect(d.toISOString()).toBe(depart);
      });
    }
  }

  it("jour civil : même résultat que l'ancienne fonction", () => {
    for (const j of ["2026-01-12", "2026-09-21", "2026-12-18", "2026-12-24", "2027-04-09"]) {
      for (const n of [0, 1, 2, 7]) {
        expect(ajouterJoursOuvresDemandes(j, n)).toBe(ajouterJoursOuvres(j, n));
      }
    }
  });
});

describe("ajouterJoursOuvresDemandes : le calendrier des demandes", () => {
  it("le lundi de Pentecôte est travaillé", () => {
    const lundi = lundiDePentecote(2026); // 25 mai 2026
    expect(lundi).toBe("2026-05-25");
    expect(ajouterJoursOuvresDemandes("2026-05-22", 1)).toBe("2026-05-25");
    // L'ancienne fonction le saute : c'est bien l'écart voulu.
    expect(ajouterJoursOuvres("2026-05-22", 1)).toBe("2026-05-26");
    const r = ajouterJoursOuvresDemandes(new Date("2026-05-22T10:00:00.000Z"), 1);
    expect(r.toISOString()).toBe("2026-05-25T10:00:00.000Z");
  });

  it("les autres fériés restent fermés (Ascension, 1er mai)", () => {
    expect(ajouterJoursOuvresDemandes("2026-05-13", 1)).toBe("2026-05-15"); // jeudi 14 mai : Ascension
    expect(ajouterJoursOuvresDemandes("2026-04-30", 1)).toBe("2026-05-04"); // 1er mai, puis week-end
  });

  it("le 24 et le 31 décembre comptent comme jours ouvrés (la fermeture de l'après-midi relève des heures ouvrées)", () => {
    expect(ajouterJoursOuvresDemandes("2026-12-23", 1)).toBe("2026-12-24");
    expect(ajouterJoursOuvresDemandes("2026-12-30", 1)).toBe("2026-12-31");
  });

  it("zéro ou négatif : départ inchangé", () => {
    const d = new Date("2026-12-07T10:00:00.000Z");
    expect(ajouterJoursOuvresDemandes(d, 0).toISOString()).toBe(d.toISOString());
    expect(ajouterJoursOuvresDemandes(d, -3).toISOString()).toBe(d.toISOString());
    expect(ajouterJoursOuvresDemandes("2026-12-07", 0)).toBe("2026-12-07");
  });

  it("une date de départ illisible lève au lieu de boucler", () => {
    expect(() => ajouterJoursOuvresDemandes("pas-une-date", 1)).toThrow();
  });
});

describe("les demandes utilisent le calendrier des demandes", () => {
  const fichiers = [
    "src/server/equipe/demandes/relances.ts",
    "src/features/apporteurs-reseau/affectation-demande-regles.ts",
    "src/server/equipe/demandes/file-rappel.ts",
  ];
  for (const f of fichiers) {
    it(`${f} n'utilise plus l'ajout de jours ouvrés du calendrier général`, () => {
      const source = readFileSync(join(process.cwd(), f), "utf8");
      expect(source).not.toMatch(/\bajouterJoursOuvres\b/);
      expect(source).toMatch(/ajouterJoursOuvresDemandes/);
    });
  }
});
