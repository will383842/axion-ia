// @vitest-environment node
//
// Rendez-vous : la fiche d'une demande est confrontée aux fusions ; une adresse saisie par le widget
// est signalée comme non confirmée.
import { beforeEach, describe, expect, it, vi } from "vitest";

const d = vi.hoisted(() => ({
  rdv: {} as Record<string, unknown>,
  fusions: [] as { absorbeId: string; absorbantId: string; defaiteLe: Date | null }[],
}));

vi.mock("@/lib/pii-crypto", () => ({
  decryptPii: (v: string | null) => v,
  isDecryptedEmailUsable: (v: string) => /@/.test(v),
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    calendlyEvent: { findUnique: async () => d.rdv },
    clientContact: { findMany: async () => [], findFirst: async () => null },
    clientFusion: {
      findFirst: async ({ where }: { where: { absorbeId: string } }) =>
        d.fusions.find((f) => f.absorbeId === where.absorbeId && f.defaiteLe === null) ?? null,
    },
  },
}));

import { AVERTISSEMENT_ADRESSE_RDV, resoudreDestinataires } from "../destinataires";

const resoudre = async () => {
  const r = await resoudreDestinataires({ entiteType: "CalendlyEvent", entiteId: "cabcdefgh12" });
  if (!r.ok) throw new Error(r.motif);
  return r.choix[0]!;
};

beforeEach(() => {
  d.fusions = [];
  d.rdv = {
    inviteeEmail: "camille@exemple-fictif.fr",
    inviteeName: "Camille",
    source: "api_poll",
    rencontre: null,
    linkedSubmission: { ficheClientId: "a", contactEmail: null, contactEmailHash: null },
    linkedJobApplication: null,
  };
});

describe("rendez-vous", () => {
  it("suit les fusions non défaites de la fiche de la demande", async () => {
    d.fusions = [
      { absorbeId: "a", absorbantId: "b", defaiteLe: null },
      { absorbeId: "b", absorbantId: "c", defaiteLe: null },
      { absorbeId: "c", absorbantId: "d", defaiteLe: new Date() },
    ];
    expect((await resoudre()).clientId).toBe("c");
  });
  it("chaîne sans fin : à vérifier, jamais une fiche au hasard", async () => {
    d.fusions = [
      { absorbeId: "a", absorbantId: "b", defaiteLe: null },
      { absorbeId: "b", absorbantId: "a", defaiteLe: null },
    ];
    await expect(resoudre()).rejects.toThrow("a_verifier");
  });
  it.each([
    ["embed_js", AVERTISSEMENT_ADRESSE_RDV],
    ["api_poll", null],
  ])("source %s : avertissement %j", async (source, attendu) => {
    d.rdv = { ...d.rdv, source };
    expect((await resoudre()).avertissement).toBe(attendu);
  });
});
