// « Retenu » sur un RDV sans fiche : la fiche est assurée AVANT d'écrire l'issue
// (PLAN-FICHE-MANQUANTE, voie 14). Sans e-mail et avec e-mail.

import { beforeEach, describe, expect, it, vi } from "vitest";

const auth = vi.fn();
vi.mock("@/auth", () => ({ auth: () => auth() }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn(), updateTag: vi.fn() }));
vi.mock("@sentry/nextjs", () => ({ captureException: vi.fn() }));
vi.mock("@/lib/admin-path", () => ({ adminPath: (_l: string, p: string) => `/fr/adm/${p}` }));
vi.mock("@/lib/rgpd-erase", () => ({ ERASED_PLACEHOLDER: "[effacé]" }));
vi.mock("@/lib/pii-crypto", () => ({ decryptPii: (v: string | null) => v }));

const ordre: string[] = [];
const upsert = vi.fn(async () => {
  ordre.push("upsert");
  return {};
});
vi.mock("@/lib/prisma", () => ({
  prisma: {
    calendlyEvent: {
      findUnique: vi.fn(async () => ({
        id: "evt_1",
        eventTypeName: "Échange apporteur",
        typeRendezVous: "apporteur",
        linkedSubmissionId: null,
        startTime: null,
      })),
    },
    rendezVousSuivi: {
      upsert: (...a: unknown[]) => upsert(...(a as [])),
      findUnique: vi.fn(async () => null),
    },
    activityLog: { create: vi.fn(async () => ({})) },
    apporteurReseau: { findUnique: vi.fn(async () => null), findMany: vi.fn(async () => []) },
  },
}));
const assurer = vi.fn(async (..._a: unknown[]) => {
  ordre.push("assurer");
  return { etat: "cree", submissionId: "sub_new" };
});
vi.mock("@/server/calendly/assurer-fiche-apporteur", () => ({
  assurerFicheApporteur: (...a: unknown[]) => assurer(...a),
}));
vi.mock("@/server/calendly/rattachement-orphelins", () => ({ NOTE_RATTACHEMENT_AUTO: " note" }));
vi.mock("../issue-apporteur-envoi", () => ({
  trouverFicheDuRendezVous: vi.fn(async () => null),
  preparerIssueApporteur: vi.fn(async () => ({ ok: true, envoi: null })),
  envoyerIssue: vi.fn(),
}));
vi.mock("@/features/admin-submissions/transitions", () => ({ appliquerTransition: vi.fn() }));
vi.mock("@/features/commercial-application/relances-lead-apporteur", () => ({
  annulerRelancesLeadApporteur: vi.fn(),
}));
vi.mock("@/features/apporteurs-reseau/donnees", () => ({
  ouvrirDossierDepuisCandidature: vi.fn(),
}));
vi.mock("@/features/apporteurs-reseau/verification", () => ({ envoyerLien: vi.fn() }));
vi.mock("@/server/queue/queues", () => ({ enqueueEmail: vi.fn() }));
vi.mock("@/lib/email/templates", () => ({ renderEmailTemplate: vi.fn() }));
vi.mock("../dossier-ouvert", () => ({ refusSiDossierOuvert: vi.fn(async () => null) }));

import { enregistrerIssueApporteurAction } from "../issue-apporteur-actions";

beforeEach(() => {
  ordre.length = 0;
  vi.clearAllMocks();
  auth.mockResolvedValue({ user: { id: "u_1", email: "a@axion-ia.com", role: "admin" } });
});

function formulaire(sansEmail: boolean): FormData {
  const fd = new FormData();
  fd.set("calendlyEventId", "evt_1");
  if (sansEmail) fd.set("issueSansEmail", "retenu");
  else fd.set("issue", "retenu");
  return fd;
}

describe("« Retenu » sur un RDV orphelin", () => {
  it("SANS e-mail : assure la fiche AVANT d'écrire l'issue", async () => {
    const r = await enregistrerIssueApporteurAction({ etat: "initial" } as never, formulaire(true));
    expect(r.etat).toBe("ok");
    expect(assurer).toHaveBeenCalledTimes(1);
    expect(assurer).toHaveBeenCalledWith(
      "evt_1",
      expect.objectContaining({ source: "issue", relireCalendly: true }),
    );
    expect(ordre).toEqual(["assurer", "upsert"]);
  });

  it("AVEC e-mail : la fiche est assurée avant que le dossier ne s'ouvre", async () => {
    await enregistrerIssueApporteurAction({ etat: "initial" } as never, formulaire(false));
    expect(assurer).toHaveBeenCalledTimes(1);
    expect(assurer.mock.calls[0]![0]).toBe("evt_1");
  });
});
