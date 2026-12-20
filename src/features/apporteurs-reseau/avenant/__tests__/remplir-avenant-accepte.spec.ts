import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/prisma", () => ({ prisma: {} }));
vi.mock("@/lib/pii-crypto", () => ({ decryptPii: (v: string | null) => v }));
vi.mock("@/lib/r2-storage", () => ({ uploadToR2: vi.fn(), isR2Configured: () => false }));

import { remplirAvenantAccepte } from "../acceptation";
import { TEXTE_AVENANT_2_11, TEXTE_CONTRAT_2_11_SHA256 } from "../texte-avenant-2-11";

const dossier = {
  id: "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b",
  statut: "signe",
  prenom: "Camille",
  nom: "Essai",
  siren: "552100554",
  siret: null,
  statutJuridique: "micro_entrepreneur",
  adresse: "1 rue fictive, 38000 Grenoble",
  denomination: null,
  signeParSocieteAt: new Date("2026-06-01T10:00:00Z"),
  contratSigneSha256: "c".repeat(64),
} as unknown as Parameters<typeof remplirAvenantAccepte>[0];

const avenant = {
  texteAvenant: TEXTE_AVENANT_2_11,
  versionDepart: "2.8",
  texteContratSha256: TEXTE_CONTRAT_2_11_SHA256,
  versionCible: "2.11",
};

describe("date d'acceptation du texte de l'avenant n° 2", () => {
  const clic = new Date("2027-02-04T10:00:00Z");

  it("au clic (sans date affichée) : la vraie date du clic est figée dans le texte", () => {
    const r = remplirAvenantAccepte(dossier, avenant, clic);
    expect(r.texte).toContain("acceptation électronique du 4 février 2027");
    expect(r.texte).not.toContain("date de votre acceptation");
  });

  it("à la lecture : la date annoncée est celle de la formule donnée, jamais celle du jour", () => {
    const lu = remplirAvenantAccepte(
      dossier,
      avenant,
      new Date("2027-02-03T10:00:00Z"),
      "date de votre acceptation",
    );
    expect(lu.texte).toContain("acceptation électronique du date de votre acceptation");
    expect(lu.texte).not.toContain("3 février 2027");
  });

  it("le modèle stocké n'est jamais modifié : seule la date change entre lecture et clic", () => {
    const lu = remplirAvenantAccepte(dossier, avenant, clic, "XX").texte;
    const fige = remplirAvenantAccepte(dossier, avenant, clic).texte;
    expect(lu.replace("XX", "4 février 2027")).toBe(fige);
    expect(avenant.texteAvenant).toBe(TEXTE_AVENANT_2_11);
  });
});

describe("avenant n° 2 d'un apporteur signé avant la 2.8, avenant n° 1 en vigueur", () => {
  const clic = new Date("2027-02-04T10:00:00Z");
  const avenantUn = {
    versionDepart: "2.6",
    enregistreAt: new Date("2026-11-05T09:00:00Z"),
  };

  it("la version dite est celle signée, portée à la version en vigueur, avec la date d'effet du n° 1", () => {
    const { texte } = remplirAvenantAccepte(dossier, { ...avenant, avenantUn }, clic);
    expect(texte).toContain(
      "contrat d'apporteur d'affaires en version 2.6, portée à la version 2.8 par l'avenant n° 1 ayant pris effet le 5 novembre 2026**, conclu le 1 juin 2026",
    );
    // La date de contresignature et l'empreinte restent celles du contrat SIGNÉ.
    expect(texte).toContain("`" + "c".repeat(64) + "`");
    expect(texte).not.toContain("{{");
  });

  it("sans avenant n° 1 : rendu identique à celui d'avant", () => {
    const sans = remplirAvenantAccepte(dossier, avenant, clic).texte;
    expect(sans).toContain("en version 2.8**, conclu le");
    expect(sans).not.toContain("portée à la version");
    expect(remplirAvenantAccepte(dossier, { ...avenant, avenantUn: null }, clic).texte).toBe(sans);
  });

  it("l'écran (date annoncée) et le texte figé disent la même phrase", () => {
    const lu = remplirAvenantAccepte(dossier, { ...avenant, avenantUn }, clic, "XX").texte;
    const fige = remplirAvenantAccepte(dossier, { ...avenant, avenantUn }, clic).texte;
    expect(lu.replace("XX", "4 février 2027")).toBe(fige);
  });

  it("le contrôle des versions admises porte sur la version EN VIGUEUR", () => {
    expect(() =>
      remplirAvenantAccepte(dossier, { ...avenant, versionDepart: "2.6", avenantUn }, clic),
    ).toThrow();
    expect(() =>
      remplirAvenantAccepte(dossier, { ...avenant, versionDepart: "2.9", avenantUn }, clic),
    ).not.toThrow();
  });
});
