// « Mes documents » : le titre et le nom du fichier d'un avenant n° 2 viennent de la version ENREGISTRÉE sur la ligne,
// jamais de l'état de l'interrupteur. Rougit si la page revient à `avenant28Affiche` ou au nom de fichier fixe.
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => {
  const ligne = {
    id: "L2",
    numero: 2,
    statut: "accepte",
    accepteAt: new Date("2026-12-02T10:00:00Z"),
    enregistreAt: null,
    versionDepart: "2.9",
    versionCible: "2.11",
    preuve: null,
    pdfCle: "cle/avenant-2.pdf",
    texteContratSha256: "a".repeat(64),
  };
  return { ligne, signer: vi.fn(async () => "https://r2.test/x.pdf") };
});
vi.mock("server-only", () => ({}));
vi.mock("@/lib/r2-storage", () => ({ isR2Configured: () => true, getSignedUrlR2: h.signer }));
vi.mock("@/features/apporteurs-reseau/avenant/depot", () => ({
  avenantActif: vi.fn(async () => h.ligne),
  avenantsAcceptes: vi.fn(async () => [h.ligne]),
}));
vi.mock("@/features/apporteurs-reseau/documents-prives", async (orig) => ({
  ...(await orig<typeof import("@/features/apporteurs-reseau/documents-prives")>()),
  lireLivret: vi.fn(async () => Buffer.from("%PDF")),
}));
vi.mock("@/features/apporteurs-reseau/interrupteur-challenges-espace", () => ({
  challengesEspaceActifs: () => true,
}));

import type { ContexteEspace } from "../contexte";
import { VueDocuments } from "../VueDocuments";

const ID = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";
const CTX: ContexteEspace = {
  mode: "apporteur",
  id: ID,
  jeton: "jeton-essai",
  base: `/apporteur/dossier/${ID}/jeton-essai`,
};

beforeEach(() => vi.clearAllMocks());

describe("avenant n° 2 accepté, interrupteur éteint depuis", () => {
  it("titre « n° 2, version 2.11 » et fichier nommé 2.11, jamais « 2.8 »", async () => {
    delete process.env["APPORTEURS_CONTRAT_2_11"];
    const page = renderToStaticMarkup(
      (await VueDocuments({
        ctx: CTX,
        dossierId: ID,
        sousContrat: true,
        aContratSigne: true,
      })) as React.ReactElement,
    );
    expect(page).toContain("Avenant n° 2, version 2.11");
    expect(page).not.toContain("Avenant 2.8");
    const noms = h.signer.mock.calls.map((c) => JSON.stringify(c));
    expect(noms.some((n) => n.includes("Avenant-2.8"))).toBe(false);
  });
});
