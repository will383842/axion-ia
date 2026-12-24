// La page d'acceptation, avenant n° 3 (2.12) : résumé, avenant rempli, contrat 2.12 complet, deux cases. Contrat
// 2.12 éteint : rien à accepter.
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  allume: true,
  allume12: true,
  dossier: null as Record<string, unknown> | null,
  avenant: null as Record<string, unknown> | null,
}));

vi.mock("server-only", () => ({}));
vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
  useParams: () => ({}),
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    apporteurAvenant: {
      findFirst: vi.fn(async () => h.avenant),
      findMany: vi.fn(async () => []),
    },
  },
}));
vi.mock("@/features/apporteurs-reseau/donnees", () => ({
  etatLienDossier: vi.fn(async () => "invalide"),
  lireDossierParLien: vi.fn(async () => h.dossier),
}));
vi.mock("@/features/apporteurs-reseau/interrupteur-contrat-2-11", () => ({
  contrat2_11Actif: () => h.allume,
}));
vi.mock("@/features/apporteurs-reseau/interrupteur-contrat-2-12", () => ({
  contrat2_12Actif: () => h.allume12,
}));
vi.mock("./AcceptationAvenant", () => ({
  AcceptationAvenant: ({ cases, version }: { cases?: { cle: string }[]; version: string }) => (
    <div
      data-testid="acceptation"
      data-version={version}
      data-cases={(cases ?? []).map((c) => c.cle).join(",")}
    />
  ),
}));

import Page from "./page";
import { RESUME_CE_QUI_CHANGE } from "@/features/apporteurs-reseau/avenant/resume-changements";
import {
  TEXTE_AVENANT_2_12,
  TEXTE_AVENANT_2_12_SHA256,
  TEXTE_CONTRAT_2_12_SHA256,
} from "@/features/apporteurs-reseau/avenant/texte-avenant-2-12";

const ID = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";
const params = () => ({ params: Promise.resolve({ id: ID, jeton: "jeton-valide" }) });

beforeEach(() => {
  h.allume = true;
  h.allume12 = true;
  h.dossier = {
    id: ID,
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
  };
  h.avenant = {
    id: "avenant-3",
    apporteurId: ID,
    statut: "propose",
    numero: 1,
    versionDepart: "2.11",
    versionCible: "2.12",
    texteAvenant: TEXTE_AVENANT_2_12,
    texteAvenantSha256: TEXTE_AVENANT_2_12_SHA256,
    texteContratSha256: TEXTE_CONTRAT_2_12_SHA256,
    proposeAt: new Date("2027-02-01T10:00:00Z"),
    enregistreAt: null,
  };
});

const rendre = async () => renderToStaticMarkup(await Page(params()));

describe("page de l'avenant n° 3", () => {
  it("résumé en trois phrases, avenant rempli, contrat 2.12, deux cases", async () => {
    const html = await rendre();
    expect(RESUME_CE_QUI_CHANGE["2.12"]).toHaveLength(3);
    expect(html).toContain("Avenant n° 3 — mise à jour du paragraphe");
    expect(html).toContain("Le contrat version 2.12 (texte complet)");
    expect(html).toContain("peut être moins favorable");
    expect(html).not.toMatch(/\{\{[A-Z_0-9]+\}\}/);
    expect(html).toContain('data-cases="resume_lu,avenant_accepte"');
    expect(html).toContain('data-version="2.12"');
  });

  it("contrat 2.12 éteint : rien à accepter", async () => {
    h.allume12 = false;
    const html = await rendre();
    expect(html).toContain("Cette mise à jour n&#x27;est pas encore prête à être lue");
    expect(html).not.toContain('data-testid="acceptation"');
  });
});
