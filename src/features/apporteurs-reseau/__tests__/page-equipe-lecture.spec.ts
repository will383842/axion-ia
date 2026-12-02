/**
 * @vitest-environment node
 *
 * Lot 39, PR 4 — la lecture de l'état de la page : une fiche à valider sans photo ni motif n'est jamais
 * « en relecture » (l'apporteur serait bloqué sans pouvoir rien faire).
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  tm: { findUnique: vi.fn() },
  retrait: vi.fn(),
  version: vi.fn(),
}));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/prisma", () => ({ prisma: { teamMember: m.tm } }));
vi.mock("../retrait", () => ({ retraitDe: m.retrait }));
vi.mock("../page-equipe", () => ({ versionDuContrat: m.version }));
vi.mock("../page-equipe-regles", async (orig) => ({
  ...(await orig<typeof import("../page-equipe-regles")>()),
  peutDemanderSaPage: () => true,
}));

import { lireVuePageEquipe } from "../page-equipe-lecture";

const fiche = (over: Record<string, unknown> = {}) => ({
  status: "a_valider",
  slug: "julie",
  firstName: "Julie",
  photoStoragePath: "originaux/x",
  photoRefusMotif: null,
  withdrawnAt: null,
  ...over,
});

beforeEach(() => {
  vi.resetAllMocks();
  m.retrait.mockResolvedValue(null);
  m.version.mockResolvedValue("2.9");
});

describe("état de la page de l'apporteur", () => {
  const lire = () => lireVuePageEquipe({ id: "d1", statut: "signe" } as never);

  it("à valider sans photo ni motif : photo à refaire (jamais en relecture)", async () => {
    m.tm.findUnique.mockResolvedValue(fiche({ photoStoragePath: null }));
    expect(await lire()).toMatchObject({ etat: "photo_a_refaire", motifPhoto: null });
  });
  it("à valider avec photo : en relecture", async () => {
    m.tm.findUnique.mockResolvedValue(fiche());
    expect(await lire()).toMatchObject({ etat: "en_relecture" });
  });
  it("publiée : en ligne", async () => {
    m.tm.findUnique.mockResolvedValue(fiche({ status: "publie" }));
    expect(await lire()).toMatchObject({ etat: "en_ligne" });
  });
});
