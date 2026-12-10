// « Bien démarrer » (DS-16) : les textes. Aucun mot interdit hors la phrase de l'anneau.
import { describe, expect, it } from "vitest";

import { ETAPES, defEtape } from "@/features/apporteurs-reseau/demarrage/etapes";

import { TEXTES_DEMARRAGE as T } from "../textes-v10/demarrage";

describe("l'anneau : seul endroit où un décompte est permis", () => {
  it("0 et 1 s'écrivent au singulier, le reste au pluriel", () => {
    expect(T.etapesSur(0, 9)).toBe("0 étape sur 9");
    expect(T.etapesSur(1, 9)).toBe("1 étape sur 9");
    expect(T.etapesSur(4, 9)).toBe("4 étapes sur 9");
    expect(T.anneauAria(4, 9)).toBe("Bien démarrer : 4 étapes faites sur 9");
  });
});

describe("textes : aucun mot interdit (EXEC-DESIGN § 0 bis, point 7), hors la phrase de l'anneau", () => {
  const INTERDITS: ReadonlyArray<[RegExp, string]> = [
    [/depuis 2023/i, "depuis 2023"],
    [/Grenoble/i, "Grenoble"],
    [/Aucun gain garanti/i, "Aucun gain garanti"],
    [/[!！]/, "point d'exclamation"],
    [/il vous reste/i, "il vous reste"],
    [/plus que|encore \d+|jours? restants?/i, "décompte"],
    [/classement|palmar[èe]s|meilleur|compar(?:aison|er|ez)/i, "classement"],
    [/Axion-IA(?!\.com)/, "Axion-IA sans .com"],
    [/indépendant/i, "indépendant"],
    [/bravo|félicitations|objectif|record|score/i, "célébration ou objectif"],
  ];
  const texte = (): string[] => {
    const sortie: string[] = [];
    for (const e of ETAPES) {
      sortie.push(e.titre, e.pourquoi, e.ouvre.libelle, e.libelleDeja, ...e.pas);
      if (e.note) sortie.push(e.note);
      if (e.texteACopier)
        sortie.push(e.texteACopier.etiquette, e.texteACopier.texte("m"), e.texteACopier.texte("f"));
      if (e.lienOfficiel) sortie.push(e.lienOfficiel.libelle);
    }
    for (const v of Object.values(T)) if (typeof v === "string") sortie.push(v);
    return sortie;
  };

  it("passe les listes d'interdits", () => {
    const fautes: string[] = [];
    for (const t of texte())
      for (const [re, lib] of INTERDITS) if (re.test(t)) fautes.push(`${lib} : « ${t} »`);
    expect(fautes).toEqual([]);
  });

  it("les textes à copier suivent l'accord et ne nomment aucune ville", () => {
    const li = defEtape("linkedin")?.texteACopier;
    expect(li?.texte("f")).toContain("Collaboratrice");
    expect(li?.texte("m")).toContain("Collaborateur ");
    for (const e of ETAPES) {
      if (e.texteACopier) expect(e.texteACopier.texte("m")).not.toMatch(/Lyon|Paris|Grenoble/);
    }
  });

  it("aucun texte ne présente la personne comme indépendante ni ne promet une validation de sa part", () => {
    expect(texte().join(" ")).not.toMatch(/indépendant|vous validez/i);
  });
});

it.todo(
  "garde des textes : l'exception limitée à l'anneau (« n étapes sur N ») est à écrire par 34 (A0-18) ; demandée au journal",
);
