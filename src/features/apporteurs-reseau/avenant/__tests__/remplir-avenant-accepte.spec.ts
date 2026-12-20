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
