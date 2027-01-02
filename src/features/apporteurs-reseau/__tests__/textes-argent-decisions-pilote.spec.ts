// Audit d'argent n° 4, 7 et 11 : le mot de l'aide-mémoire, le renvoi de la Journée IA, la prime du 2.13.
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

import {
  commentSelonContrat,
  PRIMES_2_13,
  TEXTES_ANCIENS,
} from "@/app/apporteur/dossier/[id]/[jeton]/_v10/textes-v10/commissions";

import { renvoiJourneeIa } from "../renvoi-journee-ia";
import { ficheAideMemoire } from "../supports/fiches/aide-memoire";
import { fichePaiement } from "../supports/fiches/paiement";

const source = (f: string) => readFileSync(path.join(process.cwd(), f), "utf8");

describe("n° 4 : l'aide-mémoire", () => {
  it.each([undefined, "reservation", "rendez_vous"] as const)("contrat : %s", (depart) => {
    const t = JSON.stringify(ficheAideMemoire("30/12/2026", depart).motJuste);
    expect(t).toContain("apporteur d’affaires indépendant");
    expect(t).not.toMatch(/collaborat|aucun autre/i);
  });
});

describe("n° 7 : la Journée IA renvoie au contrat, sans ligne dans la grille", () => {
  it("2.8 et suivants : article A1.1", () => {
    expect(
      renvoiJourneeIa({ contratDepuis2_8: true, articleProduitsNouveaux: "annexe 1, A1.8" }),
    ).toContain("annexe 1 de votre contrat, article A1.1");
  });
  it("2.8 par avenant : l'avenant", () => {
    expect(renvoiJourneeIa({ articleProduitsNouveaux: "annexe 1, A1.8" })).toContain(
      "dans votre avenant",
    );
  });
  it("2.6 et avant : hors annexe 1, article A1.7", () => {
    const t = renvoiJourneeIa({ articleProduitsNouveaux: "annexe 1, A1.7" });
    expect(t).toContain("ne figure pas à l'annexe 1");
    expect(t).toContain("A1.7");
  });
  it("contrat illisible : aucun numéro d'article", () => {
    expect(renvoiJourneeIa({ articleProduitsNouveaux: "annexe 1" })).not.toMatch(/A1\./);
  });
  it("la fiche « Comment je suis payé » et l'ancienne page de la grille le disent", () => {
    expect(fichePaiement().mise?.gauche).toContain("La Journée IA n'est pas dans cette grille");
    expect(source("src/app/apporteur/dossier/[id]/[jeton]/commissions/page.tsx")).toContain(
      "renvoiJourneeIa(dossier)",
    );
  });
  it("la grille du nouvel espace montre la carte avec le montant du contrat, sans renvoi", () => {
    const vue = source("src/app/apporteur/dossier/[id]/[jeton]/_v10/VueGrilleV10.tsx");
    expect(vue).not.toContain("renvoiJourneeIa");
    expect(vue).toContain("<CarteJourneeIa");
  });
});

describe("n° 11 : la prime versée, contrat 2.13 seulement", () => {
  it("2.13 : la phrase corrigée ; les autres : le texte actuel, au caractère près", () => {
    const nouvelle = commentSelonContrat(TEXTES_ANCIENS.comment, true);
    expect(nouvelle).toContain(PRIMES_2_13);
    expect(nouvelle.join(" ")).not.toContain("Dans presque tous les cas");
    expect(nouvelle).toHaveLength(TEXTES_ANCIENS.comment.length);
    expect(commentSelonContrat(TEXTES_ANCIENS.comment, false)).toBe(TEXTES_ANCIENS.comment);
  });
  it("la page transmet la version du contrat de la personne", () => {
    expect(source("src/app/apporteur/dossier/[id]/[jeton]/mes-commissions/page.tsx")).toContain(
      "contrat2_13={await contratAuDixDe(dossier.id)",
    );
  });
});
