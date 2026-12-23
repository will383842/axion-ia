import { beforeEach, describe, expect, it, vi } from "vitest";

// L4a — quand le dirigeant écarte une proposition de rendez-vous, le motif est transmis à
// l'apporteur par un gabarit dédié. L'émetteur enfile l'e-mail via `envoyer` (jamais un envoi
// direct) avec une clé d'idempotence par présentation.

const h = vi.hoisted(() => ({
  presentation: null as Record<string, unknown> | null,
  envoyer: vi.fn(),
}));

vi.mock("@/lib/pii-crypto", () => ({ decryptPii: (v: unknown) => v }));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    presentationEntreprise: { findUnique: vi.fn(async () => h.presentation) },
  },
}));
vi.mock("../envois", () => ({ envoyer: (...a: unknown[]) => h.envoyer(...a) }));
vi.mock("../signaler", () => ({ signalerErreurReseau: vi.fn() }));

import { annoncerPropositionEcarte, jobIdPropositionEcarte } from "../ecart-annonce";

const ID = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";

describe("annoncerPropositionEcarte", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    h.envoyer.mockResolvedValue("envoye");
    h.presentation = {
      id: ID,
      denomination: "Atelier Dumont",
      apporteur: { prenom: "Camille", email: "camille@exemple.fr" },
    };
  });

  it("enfile le gabarit avec le motif et la clé d'idempotence", async () => {
    expect(await annoncerPropositionEcarte(ID, "Ce n'est pas lui")).toBe(true);
    const e = h.envoyer.mock.calls[0]![0] as Record<string, unknown>;
    expect(e).toMatchObject({
      gabarit: "apporteur-proposition-ecartee",
      destinataire: "camille@exemple.fr",
      entityType: "PresentationEntreprise",
      entityId: ID,
      jobId: jobIdPropositionEcarte(ID),
      payload: { contactName: "Camille", entreprise: "Atelier Dumont", motif: "Ce n'est pas lui" },
    });
  });

  it("deux propositions écartées sur la même présentation : deux clés distinctes (audit n°18)", async () => {
    await annoncerPropositionEcarte(ID, "Premier motif", "prop-1");
    await annoncerPropositionEcarte(ID, "Second motif", "prop-2");
    const [a, b] = h.envoyer.mock.calls.map((c) => (c[0] as { jobId: string }).jobId);
    expect(a).not.toBe(b);
    expect(a).toBe(jobIdPropositionEcarte(ID, "prop-1"));
  });

  it("présentation introuvable : rien n'est enfilé", async () => {
    h.presentation = null;
    expect(await annoncerPropositionEcarte(ID, "Motif")).toBe(false);
    expect(h.envoyer).not.toHaveBeenCalled();
  });

  it("un échec d'envoi ne lève jamais", async () => {
    h.envoyer.mockRejectedValue(new Error("file indisponible"));
    await expect(annoncerPropositionEcarte(ID, "Motif")).resolves.toBe(false);
  });
});
