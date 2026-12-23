// 07/12/2026 : l'aperçu de « Retenu » disait « Aucune pièce jointe » alors que l'envoi joint la
// fiche des commissions, le livret, le guide et la fiche Loi IA. L'aperçu doit recevoir EXACTEMENT
// les pièces que l'envoi mettra en file (même liste, même ordre).

import { beforeEach, describe, expect, it, vi } from "vitest";

const auth = vi.fn();
vi.mock("@/auth", () => ({ auth: () => auth() }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn(), updateTag: vi.fn() }));
vi.mock("@sentry/nextjs", () => ({ captureException: vi.fn() }));
vi.mock("@/lib/admin-path", () => ({ adminPath: (_l: string, p: string) => `/fr/adm/${p}` }));
vi.mock("@/lib/rgpd-erase", () => ({ ERASED_PLACEHOLDER: "[effacé]" }));
vi.mock("@/lib/pii-crypto", () => ({ decryptPii: (v: string | null) => v }));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    calendlyEvent: {
      findUnique: vi.fn(async () => ({
        id: "evt_1",
        eventTypeName: "Échange apporteur d'affaires (15 min)",
        typeRendezVous: "apporteur",
        linkedSubmissionId: null,
      })),
    },
    rendezVousSuivi: { upsert: vi.fn() },
    activityLog: { create: vi.fn() },
  },
}));

const PIECES = [
  {
    filename: "Fiche-des-commissions-Axion-IA.com.pdf",
    r2Key: "k/fiche.pdf",
    contentType: "application/pdf",
  },
  {
    filename: "Livret-apporteur-Axion-IA.com.pdf",
    r2Key: "k/livret.pdf",
    contentType: "application/pdf",
  },
];
const preparer = vi.fn();
vi.mock("../issue-apporteur-envoi", () => ({
  preparerIssueApporteur: (...a: unknown[]) => preparer(...a),
  envoyerIssue: vi.fn(),
}));
const apercuMasque = vi.fn();
vi.mock("@/features/apporteurs-reseau/apercu-masque", () => ({
  apercuMasque: (...a: unknown[]) => apercuMasque(...a),
}));
vi.mock("@/server/queue/queues", () => ({ enqueueEmail: vi.fn() }));
vi.mock("@/features/admin-submissions/transitions", () => ({ appliquerTransition: vi.fn() }));
vi.mock("@/features/commercial-application/relances-lead-apporteur", () => ({
  annulerRelancesLeadApporteur: vi.fn(),
}));
vi.mock("@/lib/email/templates", () => ({ renderEmailTemplate: vi.fn() }));

import { apercuIssueApporteurAction } from "../issue-apporteur-actions";

beforeEach(() => {
  vi.clearAllMocks();
  auth.mockResolvedValue({ user: { id: "u_1", email: "x@axion-ia.com", role: "admin" } });
  apercuMasque.mockResolvedValue({
    sujet: "Bienvenue",
    html: "<p>x</p>",
    destinataire: "a@b.fr",
    apercu: { piecesJointes: [] },
  });
});

describe("aperçu de « Retenu »", () => {
  it("passe à l'aperçu les pièces que l'envoi joindra", async () => {
    preparer.mockResolvedValue({
      ok: true,
      envoi: {
        gabarit: "apporteur-issue-retenu",
        locale: "fr",
        payload: {},
        destinataire: "a@b.fr",
        attachments: PIECES,
      },
      sansEmail: null,
    });
    const r = await apercuIssueApporteurAction({ calendlyEventId: "evt_1", issue: "retenu" });
    expect(r.etat).toBe("apercu");
    expect(apercuMasque).toHaveBeenCalledTimes(1);
    expect(apercuMasque.mock.calls[0]?.[4]).toEqual(PIECES);
  });

  it("sans pièce à joindre, l'aperçu n'en reçoit pas (et le dit honnêtement)", async () => {
    preparer.mockResolvedValue({
      ok: true,
      envoi: {
        gabarit: "apporteur-issue-retenu",
        locale: "fr",
        payload: {},
        destinataire: "a@b.fr",
      },
      sansEmail: null,
    });
    await apercuIssueApporteurAction({ calendlyEventId: "evt_1", issue: "retenu" });
    expect(apercuMasque.mock.calls[0]?.[4]).toBeUndefined();
  });
});
