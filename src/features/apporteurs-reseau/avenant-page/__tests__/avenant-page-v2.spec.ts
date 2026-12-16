/** Avenant « demandes-page-v2 » : texte validé au caractère près, v1 intacte, remplacement sans migration. */
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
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

describe("décision du 16/12/2026 : un seul avenant, à la fin — la v2 ne se propose ni ne s'accepte", () => {
  it("creerPropositionPage ne crée que la v1, en « propose »", async () => {
    m.prisma.teamPageAvenant.create.mockResolvedValue({ id: "n1" });
    await creerPropositionPage({ apporteurId: "a1", texte: "t", texteSha256: "s" });
    expect(m.prisma.teamPageAvenant.create.mock.calls[0]![0].data).toMatchObject({
      version: "demandes-page-v1",
      statut: "propose",
    });
    expect(m.prisma.teamPageAvenant.findFirst).not.toHaveBeenCalled();
  });
  it("une ligne « propose_v2 » héritée ne peut plus qu'être retirée", () => {
    expect(transitionAutoriseePage("propose_v2", "accepte")).toBe(false);
    expect(transitionAutoriseePage("propose_v2", "decline")).toBe(false);
    expect(transitionAutoriseePage("propose_v2", "retire")).toBe(true);
    expect(transitionAutoriseePage("accepte", "retire")).toBe(false);
  });
  it("changerStatutPage refuse d'accepter une v2 : aucune transaction, aucune écriture", async () => {
    await expect(changerStatutPage("v2id", "propose_v2", "accepte")).rejects.toMatchObject({
      code: "transition_interdite",
    });
    expect(m.prisma.$transaction).not.toHaveBeenCalled();
    expect(m.prisma.teamPageAvenant.updateMany).not.toHaveBeenCalled();
  });
  it("aucune action de proposition v2 dans la console, aucun bouton", () => {
    const lire = (f: string) => readFileSync(join(process.cwd(), f), "utf8");
    const actions = lire("src/features/apporteurs-reseau/avenant-page/console-actions.ts");
    const prop = lire("src/features/apporteurs-reseau/avenant-page/proposition.ts");
    const bloc = lire("src/components/admin/apporteurs/fiche/BlocAvenantPage.tsx");
    expect(actions).not.toMatch(/V2/);
    expect(prop).not.toMatch(/proposerAvenantPageV2|VERSION_AVENANT_PAGE_V2|TEXTE_AVENANT_PAGE_V2/);
    expect(bloc).not.toMatch(/version 2|V2/);
  });
});
