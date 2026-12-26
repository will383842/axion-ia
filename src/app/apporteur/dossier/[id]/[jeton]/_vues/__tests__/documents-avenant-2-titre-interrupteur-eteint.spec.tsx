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
    enregistreAt: null as Date | null,
    versionDepart: "2.9",
    versionCible: "2.11",
    preuve: null,
    pdfCle: "cle/avenant-2.pdf",
    texteContratSha256: "a".repeat(64),
  };
  // Parcours complet : 2.6 → 2.8 (n° 1) puis 2.8 → 2.11 (n° 2), les deux enregistrés.
  const premiere = {
    ...ligne,
    id: "L1",
    numero: 1,
    statut: "enregistre",
    enregistreAt: new Date("2026-11-20T10:00:00Z"),
    accepteAt: new Date("2026-11-15T10:00:00Z"),
    versionDepart: "2.6",
    versionCible: "2.8",
    pdfCle: "cle/avenant-1.pdf",
  };
  const seconde = {
    ...ligne,
    statut: "enregistre",
    enregistreAt: new Date("2026-12-05T10:00:00Z"),
    versionDepart: "2.8",
  };
  return {
    ligne,
    premiere,
    seconde,
    lignes: [ligne],
    signer: vi.fn(async () => "https://r2.test/x.pdf"),
  };
});
vi.mock("server-only", () => ({}));
vi.mock("@/lib/r2-storage", () => ({ isR2Configured: () => true, getSignedUrlR2: h.signer }));
vi.mock("@/features/apporteurs-reseau/avenant/depot", () => ({
  avenantActif: vi.fn(async () => h.ligne),
  avenantsAcceptes: vi.fn(async () => h.lignes),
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

beforeEach(() => {
  vi.clearAllMocks();
  h.lignes = [h.ligne];
});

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

  it("n° 1 puis n° 2 enregistrés : les deux avenants restent listés, contrat signé « 2.6 »", async () => {
    delete process.env["APPORTEURS_CONTRAT_2_11"];
    h.lignes = [h.premiere, h.seconde];
    const page = renderToStaticMarkup(
      (await VueDocuments({
        ctx: CTX,
        dossierId: ID,
        sousContrat: true,
        aContratSigne: true,
      })) as React.ReactElement,
    );
    const texte = page.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
    expect(texte).toContain("Avenant 2.8 (accepté le 15 novembre 2026)");
    expect(texte).toContain("Avenant n° 2, version 2.11");
    expect(texte).toContain("Contrat signé, version 2.6");
    // « Contrat en vigueur » : sur la seconde ligne seulement.
    expect(texte.match(/Votre contrat en vigueur est la version/g)).toHaveLength(1);
    expect(texte).toContain("Votre contrat en vigueur est la version 2.11");
  });
});

const CLE_FICHE = `documents-apporteurs/fiche-commissions/${"a".repeat(64)}.pdf`;

describe("avenant n° 4 accepté : ses pièces et la fiche jointe", () => {
  const rendre = async (ctx: ContexteEspace) =>
    renderToStaticMarkup(
      (await VueDocuments({
        ctx,
        dossierId: ID,
        sousContrat: true,
        aContratSigne: true,
      })) as React.ReactElement,
    );

  it("apporteur : titre n° 4, contrat 2.13, et la fiche acceptée", async () => {
    delete process.env["APPORTEURS_CONTRAT_2_11"];
    const quatre = {
      ...h.seconde,
      id: "L4",
      versionDepart: "2.9",
      versionCible: "2.13",
      preuve: {
        ficheCommissions: { cle: CLE_FICHE, sha256: "a".repeat(64) },
      } as never,
    };
    h.lignes = [quatre];
    const page = await rendre(CTX);
    expect(page).toContain("Avenant n° 4, version 2.13");
    expect(page).toContain("Ouvrir le contrat 2.13 (PDF)");
    expect(page).toContain("Ouvrir la fiche des commissions jointe (PDF)");
    expect(JSON.stringify(h.signer.mock.calls)).toContain(CLE_FICHE);
    // Vu de la console : la même fiche, par la route de l'avenant et pour CETTE ligne.
    const console_ = { mode: "console", id: ID, base: `/fr/gestion/apporteurs/${ID}/espace` };
    expect(await rendre(console_ as unknown as ContexteEspace)).toContain(
      `/fr/gestion/apporteurs/${ID}/avenant/pdf?quel=fiche&amp;ligne=L4`,
    );
  });

  it("un avenant n° 2 n'a pas de fiche jointe", async () => {
    h.lignes = [h.seconde];
    expect(await rendre(CTX)).not.toContain("fiche des commissions jointe");
  });
});
