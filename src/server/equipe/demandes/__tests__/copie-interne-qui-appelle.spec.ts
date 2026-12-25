import { beforeEach, describe, expect, it, vi } from "vitest";

const mises: Array<{ payload: { lignes: string[] } }> = [];
vi.mock("@sentry/nextjs", () => ({ captureMessage: vi.fn() }));
vi.mock("@/lib/destinataires-internes", () => ({
  destinataireAlertesClients: () => "interne@axion.test",
}));
vi.mock("@/lib/pii-crypto", () => ({ decryptPii: (v: string) => v }));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    apporteurReseau: { findUnique: async () => ({ prenom: "Dominique", nom: "Démo" }) },
    teamMember: { findFirst: async () => ({ locationLabel: "Lyon" }) },
  },
}));
vi.mock("@/server/notifications/format", () => ({ formatParisDateTime: () => "7 décembre" }));
vi.mock("@/server/notifications/personne", () => ({
  lienConsole: (c: string) => `https://x.test/${c}`,
}));
vi.mock("@/lib/equipe/collaborateurs", () => ({ resoudreFicheEquipe: async () => null }));
vi.mock("@/server/queue/queues", () => ({
  enqueueEmail: async (_t: string, _to: string, _l: string, payload: { lignes: string[] }) => {
    mises.push({ payload });
    return { enqueued: true };
  },
}));

import { envoyerCopieInterne } from "../copie-interne";

const args = {
  submissionId: "s1",
  slug: "camille",
  apporteurId: "a1",
  message: "Bonjour",
  visiteur: "Alex Démo",
};

describe("copie interne : ligne « Qui appelle »", () => {
  beforeEach(() => {
    mises.length = 0;
  });

  it("sans ligne (régime éteint) : le texte est celui d'avant", async () => {
    await envoyerCopieInterne(args);
    await envoyerCopieInterne({ ...args, quiAppelle: null });
    expect(mises[0]!.payload.lignes).toEqual(mises[1]!.payload.lignes);
    expect(mises[0]!.payload.lignes.some((l) => l.includes("Qui appelle"))).toBe(false);
  });

  it("avec ligne : elle est ajoutée avant le message, le reste est inchangé", async () => {
    await envoyerCopieInterne(args);
    await envoyerCopieInterne({
      ...args,
      quiAppelle: "👤 Qui appelle : à vérifier dans la fiche.",
    });
    const [sans, avec] = [mises[0]!.payload.lignes, mises[1]!.payload.lignes];
    expect(avec.filter((l) => !l.includes("Qui appelle"))).toEqual(sans);
    expect(avec.findIndex((l) => l.includes("Qui appelle"))).toBeLessThan(
      avec.findIndex((l) => l.startsWith("Message")),
    );
  });
});
