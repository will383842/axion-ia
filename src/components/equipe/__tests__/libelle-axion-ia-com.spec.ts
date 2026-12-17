import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { BRAND } from "@/lib/brand";

const lire = (chemin: string) => readFileSync(join(process.cwd(), chemin), "utf8");

describe("libellé « Axion-IA.com » du haut de page (GAB-2)", () => {
  for (const f of [
    "src/lib/equipe/reponse-courte.ts",
    "src/components/equipe/HeroCollaborateur.tsx",
  ]) {
    it(`${f} : jamais « Axion-IA à » ni « Axion-IA.com {dans »`, () => {
      const t = lire(f);
      expect(t).not.toMatch(/Axion-IA à/);
      expect(t).not.toMatch(/Axion-IA\.com\s*\{dans/);
    });
  }
  it("le nom d'organisation du JSON-LD reste « Axion-IA »", () => {
    expect(BRAND.name).toBe("Axion-IA");
  });
});

// G3 : garde étendue aux sources vues par le client (pages équipe et demande).
// Sont ignorées : les lignes de commentaire, « Axion IA SAS » (raison sociale) et les fichiers
// de garde ou de saisie (liste de mots interdits, formulaires internes de l'équipe).
describe("mots interdits côté client (G3)", () => {
  const racines = ["src/components/equipe", "src/app/[locale]/demande"];
  const fichiers: string[] = [];
  const parcourir = (c: string) => {
    const abs = join(process.cwd(), c);
    if (statSync(abs).isDirectory()) {
      for (const n of readdirSync(abs)) {
        if (n === "__tests__" || n === "provisoire" || n === "questionnaire") continue;
        parcourir(`${c}/${n}`);
      }
    } else if (/\.(ts|tsx)$/.test(c) && !/\.spec\./.test(c)) fichiers.push(c);
  };
  racines.forEach(parcourir);

  const lignesVisibles = (c: string) =>
    lire(c)
      .split("\n")
      .filter((l) => !/^\s*(\/\/|\*|\/\*)/.test(l));

  it("la liste de fichiers n'est pas vide", () => {
    expect(fichiers.length).toBeGreaterThan(20);
  });
  it("« Axion IA » (sans .com) ne figure dans aucun texte, sauf « Axion IA SAS »", () => {
    for (const f of fichiers) {
      const t = lignesVisibles(f).join("\n");
      expect(t.match(/Axion IA(?! SAS)/g), f).toBeNull();
    }
  });
  it("aucun « on vérifie l'apporteur » ni « Aucun gain garanti » dans un texte vu du client", () => {
    for (const f of fichiers) {
      const t = lignesVisibles(f).join("\n");
      expect(t, f).not.toMatch(/on vérifie l.apporteur|aucun gain garanti/i);
    }
  });
});
