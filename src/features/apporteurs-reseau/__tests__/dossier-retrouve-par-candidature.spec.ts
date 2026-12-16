/**
 * « Retenu » retrouve le dossier existant par sa candidature (12/12/2026, lot 0) :
 * après un changement d'e-mail, l'empreinte de la fiche (`emailHash`) n'est plus celle de la
 * candidature. Chercher par l'empreinte seule ouvrirait un doublon (P2002 sur `submissionId`).
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/pii-crypto", () => ({
  encryptPii: (v: string | null) => (v === null ? null : `enc:${v}`),
  decryptPii: (v: string | null) => (v ? v.replace(/^enc:/, "") : null),
}));
// Empreinte de l'adresse de la candidature (l'ancienne adresse).
vi.mock("@/lib/security/email-hash", () => ({ hashEmailForLookup: () => "empreinte-candidature" }));
vi.mock("../alerte-interne", () => ({ alerteInterne: vi.fn() }));
vi.mock("../signaler", () => ({ signalerErreurReseau: vi.fn() }));
vi.mock("../retrait", () => ({ retraitDe: vi.fn(), argentEnJeu: vi.fn() }));
vi.mock("@/server/careers/clamav", () => ({ analyserOctets: vi.fn() }));

const h = vi.hoisted(() => ({
  fiches: vi.fn(),
  creer: vi.fn(),
  transaction: vi.fn(),
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    submission: {
      findUnique: async () => ({
        id: "s1",
        contactName: "enc:Marie Test",
        contactEmail: "enc:ancienne@x.fr",
        contactPhone: null,
      }),
    },
    apporteurReseau: {
      // La fiche n'est filtrée que par ce que la requête demande : on rend ce que la base rendrait.
      findUnique: async () => null, // ancienne recherche : par empreinte seule
      findMany: (...a: unknown[]) => h.fiches(...a),
      create: (...a: unknown[]) => h.creer(...a),
    },
    $transaction: (...a: unknown[]) => h.transaction(...a),
  },
}));

import { ouvrirDossierDepuisCandidature } from "../donnees";

/** Fiche dont l'empreinte a changé : seule la candidature la relie encore à la personne. */
const FICHE_ADRESSE_CHANGEE = {
  id: "a1",
  versionLien: 3,
  prenom: "enc:Marie",
  statut: "dossier_en_cours",
  refuseAt: null,
  submissionId: "s1",
  email: "enc:nouvelle@x.fr",
};

/** Simule la base : une fiche n'est rendue que si la requête la cherche par ce qui la relie. */
function baseSimulee(where: { OR?: Array<Record<string, string>> }) {
  const cherche = where.OR ?? [];
  const parCandidature = cherche.some((c) => c.submissionId === "s1");
  const parEmpreinte = cherche.some((c) => c.emailHash === "empreinte-nouvelle");
  return parCandidature || parEmpreinte ? [FICHE_ADRESSE_CHANGEE] : [];
}

beforeEach(() => {
  vi.clearAllMocks();
  h.fiches.mockImplementation(async (arg: { where: { OR?: Array<Record<string, string>> } }) =>
    baseSimulee(arg.where),
  );
  h.creer.mockResolvedValue({ id: "doublon", versionLien: 1 });
  h.transaction.mockImplementation(async () => ({ cree: { id: "doublon", versionLien: 1 } }));
});

describe("ouvrirDossierDepuisCandidature : fiche à l'adresse changée", () => {
  it("🔴 retrouve le dossier par la candidature, sans en créer un second", async () => {
    const r = await ouvrirDossierDepuisCandidature("s1");
    expect(r).toMatchObject({ ok: true, apporteurId: "a1", versionLien: 3 });
    expect(h.transaction).not.toHaveBeenCalled();
    expect(h.creer).not.toHaveBeenCalled();
  });

  it("🔴 l'adresse rendue est celle de la FICHE, pas celle de la candidature", async () => {
    const r = await ouvrirDossierDepuisCandidature("s1");
    expect(r).toMatchObject({ ok: true, email: "nouvelle@x.fr" });
  });

  it("cherche par la candidature ET par l'empreinte", async () => {
    await ouvrirDossierDepuisCandidature("s1");
    const arg = h.fiches.mock.calls[0]![0] as { where: { OR: object[] } };
    expect(arg.where.OR).toEqual([{ submissionId: "s1" }, { emailHash: "empreinte-candidature" }]);
  });

  it("🔴 la candidature passe avant l'empreinte quand deux fiches répondent", async () => {
    h.fiches.mockResolvedValue([
      { ...FICHE_ADRESSE_CHANGEE, id: "autre", submissionId: "s9" },
      FICHE_ADRESSE_CHANGEE,
    ]);
    const r = await ouvrirDossierDepuisCandidature("s1");
    expect(r).toMatchObject({ ok: true, apporteurId: "a1" });
  });

  it("l'aperçu (creer: false) retrouve aussi le dossier, sans écrire", async () => {
    const r = await ouvrirDossierDepuisCandidature("s1", { creer: false });
    expect(r).toMatchObject({ ok: true, apporteurId: "a1" });
    expect(h.transaction).not.toHaveBeenCalled();
  });

  it("aucune fiche : le dossier est créé comme avant", async () => {
    h.fiches.mockResolvedValue([]);
    const r = await ouvrirDossierDepuisCandidature("s1");
    expect(r).toMatchObject({ ok: true, apporteurId: "doublon" });
    expect(h.transaction).toHaveBeenCalledTimes(1);
  });
});
