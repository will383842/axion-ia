/** Petites corrections d'affichage de la recette : pièces (N2), date du premier du mois (N5), consigne sur le prix. */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";

import { textesAideMemoire } from "@/features/apporteurs-reseau/supports/fiches";

import { dateEspace } from "../textes-v10/challenge";

describe("N2 : pièces à déposer au téléphone", () => {
  it("une longue adresse ou un long nom de fichier se coupe", () => {
    const css = readFileSync(join(process.cwd(), "src/app/apporteur/espace-apporteur.css"), "utf8");
    expect(css).toMatch(/li\[aria-busy\] p \{\s*overflow-wrap: anywhere;/);
    expect(css).toMatch(/li\[aria-busy\] p\.truncate \{\s*white-space: normal;/);
  });
});

describe("N5 : le premier du mois", () => {
  it("« 1ᵉʳ », au jour de Paris ; les autres jours sans changement", () => {
    expect(dateEspace(new Date("2027-10-31T23:30:00Z"))).toBe("1ᵉʳ novembre 2027");
    expect(dateEspace(new Date("2027-11-11T10:00:00Z"))).toBe("11 novembre 2027");
  });
});

describe("aide-mémoire : la consigne sur le prix suit les flyers", () => {
  afterEach(() => {
    delete process.env.APPORTEUR_FLYERS_PRIX_ENABLED;
  });

  it("flyers à prix éteints : texte inchangé", () => {
    expect(textesAideMemoire().nePasDire).toEqual({
      titre: "Ce que vous ne dites pas",
      liste: ["Le prix", "Le remboursement", "Les détails de la mission"],
      note: "Axion-IA.com les présente au dirigeant. Vous n’avez rien à chiffrer ni à négocier.",
    });
  });

  it("flyers à prix allumés : le prix du flyer, aucun autre, aucun remboursement promis", () => {
    process.env.APPORTEUR_FLYERS_PRIX_ENABLED = "true";
    const d = textesAideMemoire().nePasDire;
    expect(d.liste).not.toContain("Le prix");
    expect(d.note).toContain("Le prix est celui du flyer : n’en annoncez aucun autre.");
    expect(d.note).toContain("renvoyez aux conditions écrites, sans le promettre");
  });
});
