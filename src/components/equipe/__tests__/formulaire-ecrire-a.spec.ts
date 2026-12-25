import { describe, expect, it } from "vitest";
import { unifiedContactSchemaEquipe } from "@/features/unified-contact/schema-equipe";
import { corpsReussiteEquipe } from "@/lib/equipe/reussite-client";
import {
  etapesApres,
  motInforme,
  mentionTransmission,
  motRappele,
  rappelAnnonce,
  scinderNom,
  sousTitreEcrireA,
  validerEcrireA,
} from "@/lib/equipe/ecrire-a";

const bon = {
  nom: "Jean Martin",
  entreprise: "Boulangerie Martin",
  siret: "",
  email: "jean@exemple.fr",
  telephone: "",
  message: "Bonjour, j'aimerais en savoir plus sur vos formations.",
  consent: true,
};

describe("rappel annoncé après l'envoi", () => {
  it("seulement si la case est cochée et qu'un numéro est saisi", () => {
    expect(rappelAnnonce(true, "06 12 34 56 78")).toBe(true);
    expect(rappelAnnonce(true, "  ")).toBe(false);
    expect(rappelAnnonce(false, "06 12 34 56 78")).toBe(false);
  });
});

describe("validation du formulaire « Écrire à »", () => {
  it("accepte le minimum : SIRET et téléphone facultatifs", () => {
    expect(validerEcrireA(bon)).toEqual({});
  });
  it("refuse nom incomplet, entreprise vide, e-mail, message court, consentement absent", () => {
    const e = validerEcrireA({
      ...bon,
      nom: "Jean",
      entreprise: " ",
      email: "x",
      message: "court",
      consent: false,
    });
    expect(Object.keys(e).sort()).toEqual(["consent", "email", "entreprise", "message", "nom"]);
  });
  it("nom : mêmes bornes que le serveur (une lettre dans chaque partie, prénom ≤ 50, nom ≤ 80)", () => {
    expect(validerEcrireA({ ...bon, nom: "Jean 123" }).nom).toBeDefined();
    expect(validerEcrireA({ ...bon, nom: `${"a".repeat(51)} Martin` }).nom).toBeDefined();
    expect(validerEcrireA({ ...bon, nom: `Jean ${"b".repeat(81)}` }).nom).toBeDefined();
    expect(validerEcrireA({ ...bon, nom: "Jean de la Fontaine" }).nom).toBeUndefined();
    expect(scinderNom("  Jean   de la Fontaine ")).toEqual({
      prenom: "Jean",
      nomFamille: "de la Fontaine",
    });
  });
  it("SIRET : 14 chiffres ou vide ; téléphone lisible ou vide", () => {
    expect(validerEcrireA({ ...bon, siret: "123 456 789" }).siret).toBeDefined();
    expect(validerEcrireA({ ...bon, siret: "123 456 789 00012" }).siret).toBeUndefined();
    expect(validerEcrireA({ ...bon, telephone: "abc" }).telephone).toBeDefined();
    expect(validerEcrireA({ ...bon, telephone: "06 12 34 56 78" }).telephone).toBeUndefined();
  });
});

describe("schéma serveur de la page « Écrire à »", () => {
  const base = {
    prenom: "Jean",
    nomFamille: "Martin",
    email: "jean@exemple.fr",
    companyName: "Boulangerie Martin",
    message: "Bonjour, j'aimerais en savoir plus sur vos formations.",
    consent: true,
    telephone: "",
    ville: "",
    type: "autre",
  };
  it("accepte sans téléphone ni ville", () => {
    expect(unifiedContactSchemaEquipe.safeParse(base).success).toBe(true);
  });
  it("exige l'entreprise et le consentement, refuse un téléphone illisible", () => {
    expect(unifiedContactSchemaEquipe.safeParse({ ...base, companyName: "" }).success).toBe(false);
    expect(unifiedContactSchemaEquipe.safeParse({ ...base, consent: false }).success).toBe(false);
    expect(unifiedContactSchemaEquipe.safeParse({ ...base, telephone: "abc" }).success).toBe(false);
  });
});

describe.each([
  ["f", "informée", "rappelée"],
  ["m", "informé", "rappelé"],
  ["n", "informé(e)", "rappelé(e)"],
] as const)("accord %s", (accord, informe, rappele) => {
  it("textes accordés, sans nom de famille", () => {
    expect(motInforme(accord)).toBe(informe);
    expect(motRappele(accord)).toBe(rappele);
    // Sans promesse (défaut) : aucun délai, aucune information promise.
    expect(sousTitreEcrireA("Camille", accord)).toBe(
      "Quelques lignes suffisent. Votre message arrive chez Axion-IA.com, qui vous répond.",
    );
    expect(etapesApres("Camille", accord)).toHaveLength(3);
    for (const t of [sousTitreEcrireA("Camille", accord), ...etapesApres("Camille", accord)]) {
      expect(t).not.toMatch(/heures|prévenu|inform/);
    }
    // Promesse permise : toujours avec la condition entière du SIRET.
    expect(sousTitreEcrireA("Camille", accord, true)).toContain(
      "si vous indiquez le numéro SIRET d'une entreprise qui ne travaille pas encore avec Axion-IA.com",
    );
    expect(etapesApres("Camille", accord, true)[1]).toContain(
      "vous recontacte rapidement, " +
        "si vous indiquez le numéro SIRET d'une entreprise qui ne travaille pas encore avec Axion-IA.com",
    );
    expect(mentionTransmission("Camille")).toContain("coordonnées à Camille");
    expect(
      corpsReussiteEquipe(
        "Camille",
        { prenom: "Camille", informe: true, avecCoordonnees: false, rappelSouhaite: false },
        accord,
      ),
    ).toContain(`Camille en est ${informe}.`);
  });
});
