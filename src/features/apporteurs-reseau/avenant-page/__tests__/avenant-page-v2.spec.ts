/** Avenant « demandes-page-v2 » : texte validé au caractère près, v1 intacte, remplacement sans migration. */
import { createHash } from "node:crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => {
  const tx = {
    teamPageAvenant: { findUnique: vi.fn(), updateMany: vi.fn() },
  };
  return {
    tx,
    prisma: {
      teamPageAvenant: { create: vi.fn(), findFirst: vi.fn(), updateMany: vi.fn() },
      $transaction: vi.fn(async (f: (t: typeof tx) => unknown) => f(tx)),
    },
  };
});
vi.mock("@/lib/prisma", () => ({ prisma: m.prisma }));

import { changerStatutPage, creerPropositionPage, transitionAutoriseePage } from "../depot";
import { remplirTexteAvenantPage, TEXTE_AVENANT_PAGE_V1, VERSION_AVENANT_PAGE } from "../texte";
import { TEXTE_AVENANT_PAGE_V2, VERSION_AVENANT_PAGE_V2 } from "../texte-v2";

const sha = (t: string) => createHash("sha256").update(t, "utf8").digest("hex");
const PARTIES = {
  societeIdentite: "société",
  apporteurPartie: "Dupont",
  apporteurStatut: "micro-entrepreneur",
  apporteurSiren: "732829320",
  versionSignee: "2.10",
  dateContresignature: "1 décembre 2026",
  contratSigneSha256: "a".repeat(64),
};

beforeEach(() => vi.clearAllMocks());

describe("texte v2", () => {
  it("reprend le texte validé du 16/12/2026 au caractère près (empreinte)", () => {
    expect(sha(TEXTE_AVENANT_PAGE_V2)).toBe(
      "e5e9c7f2936c249eadb8d1471108d773d20b7ef8095f4d0f689e7f9e28255cdc",
    );
    expect(VERSION_AVENANT_PAGE_V2).toBe("demandes-page-v2");
  });
  it("la v1 n'est pas touchée : même version, même texte", () => {
    expect(VERSION_AVENANT_PAGE).toBe("demandes-page-v1");
    expect(TEXTE_AVENANT_PAGE_V1).toContain("Pendant dix jours à compter de son envoi");
    expect(TEXTE_AVENANT_PAGE_V1).not.toContain("version 2");
  });
  it("se remplit avec les champs de la v1, sans champ oublié", () => {
    const t = remplirTexteAvenantPage(PARTIES, TEXTE_AVENANT_PAGE_V2);
    expect(t).toContain("Dupont");
    expect(t).toContain("{{DATE_ACCEPTATION}}");
    expect(t).not.toMatch(/\{\{(?!DATE_ACCEPTATION|TEXTE_SHA256)/);
  });
  it("ne dit jamais que ne pas rappeler fait perdre la réservation", () => {
    expect(TEXTE_AVENANT_PAGE_V2).toContain("Ne pas rappeler n'est pas un manquement");
    expect(TEXTE_AVENANT_PAGE_V2).toContain("280 caractères au plus");
  });
});

describe("dépôt : la v2 se range hors de l'index unique partiel", () => {
  it("une proposition v2 est « propose_v2 », jamais « propose »", async () => {
    m.prisma.teamPageAvenant.findFirst.mockResolvedValue(null);
    m.prisma.teamPageAvenant.create.mockResolvedValue({ id: "n1" });
    await creerPropositionPage({
      apporteurId: "a1",
      texte: "t",
      texteSha256: "s",
      version: VERSION_AVENANT_PAGE_V2,
    });
    const data = m.prisma.teamPageAvenant.create.mock.calls[0]![0].data;
    expect(data).toMatchObject({ version: "demandes-page-v2", statut: "propose_v2" });
  });
  it("la v1 se propose comme avant", async () => {
    m.prisma.teamPageAvenant.create.mockResolvedValue({ id: "n1" });
    await creerPropositionPage({ apporteurId: "a1", texte: "t", texteSha256: "s" });
    expect(m.prisma.teamPageAvenant.create.mock.calls[0]![0].data).toMatchObject({
      version: "demandes-page-v1",
      statut: "propose",
    });
  });
  it("une v2 déjà proposée ou acceptée n'est pas proposée deux fois", async () => {
    m.prisma.teamPageAvenant.findFirst.mockResolvedValue({ id: "x" });
    await expect(
      creerPropositionPage({
        apporteurId: "a1",
        texte: "t",
        texteSha256: "s",
        version: VERSION_AVENANT_PAGE_V2,
      }),
    ).rejects.toMatchObject({ code: "deja_actif" });
  });
  it("transitions de la v2", () => {
    expect(transitionAutoriseePage("propose_v2", "accepte")).toBe(true);
    expect(transitionAutoriseePage("propose_v2", "decline")).toBe(true);
    expect(transitionAutoriseePage("accepte", "retire")).toBe(false);
  });
  it("accepter la v2 retire la v1 dans la MÊME transaction, avant d'activer la v2", async () => {
    const ordre: string[] = [];
    m.tx.teamPageAvenant.findUnique.mockResolvedValue({ apporteurId: "a1", statut: "propose_v2" });
    m.tx.teamPageAvenant.updateMany.mockImplementation(
      async (a: { where: { id?: string; version?: string } }) => {
        ordre.push(a.where.version === "demandes-page-v1" ? "retire-v1" : "active-v2");
        return { count: 1 };
      },
    );
    await changerStatutPage("v2id", "propose_v2", "accepte", { preuve: {} });
    expect(ordre).toEqual(["retire-v1", "active-v2"]);
    expect(m.prisma.$transaction).toHaveBeenCalledTimes(1);
  });
  it("une ligne qui a changé entre-temps : rien n'est retiré", async () => {
    m.tx.teamPageAvenant.findUnique.mockResolvedValue({ apporteurId: "a1", statut: "decline" });
    await expect(changerStatutPage("v2id", "propose_v2", "accepte")).rejects.toMatchObject({
      code: "ligne_changee",
    });
    expect(m.tx.teamPageAvenant.updateMany).not.toHaveBeenCalled();
  });
});
