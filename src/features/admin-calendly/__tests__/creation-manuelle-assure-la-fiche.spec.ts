// Création manuelle d'un RDV apporteur (voie 10 du plan) : la fiche candidat est rattachée ou créée ;
// détacher à la main laisse une marque que le rattrapage respecte (PLAN-FICHE-MANQUANTE § 1-2).

import { beforeEach, describe, expect, it, vi } from "vitest";

const auth = vi.fn();
vi.mock("@/auth", () => ({ auth: () => auth() }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn(), updateTag: vi.fn() }));
vi.mock("@sentry/nextjs", () => ({ captureException: vi.fn() }));
vi.mock("@/lib/admin-path", () => ({ adminPath: (_l: string, p: string) => `/fr/adm/${p}` }));
vi.mock("@/server/crm-sync", () => ({ syncCalendlyEventToCrm: vi.fn() }));
vi.mock("@/server/calendly/enrich", () => ({ enrichCalendlyEvent: vi.fn() }));
vi.mock("../fiches-rattachables", () => ({ rechercherFichesRattachables: vi.fn() }));

const assurer = vi.fn();
vi.mock("@/server/calendly/assurer-fiche-apporteur", () => ({
  assurerFicheApporteur: (...a: unknown[]) => assurer(...a),
}));

const create = vi.fn();
const update = vi.fn();
const findUnique = vi.fn();
vi.mock("@/lib/prisma", () => ({
  prisma: {
    calendlyEvent: {
      create: (...a: unknown[]) => create(...a),
      update: (...a: unknown[]) => update(...a),
      findUnique: (...a: unknown[]) => findUnique(...a),
    },
  },
}));

import { createManualCalendlyEventAction, updateCalendlyEventAction } from "../actions";

const UUID = "11111111-1111-4111-8111-111111111111";

beforeEach(() => {
  vi.clearAllMocks();
  auth.mockResolvedValue({ user: { id: "adm_1", role: "admin" } });
  create.mockResolvedValue({ id: "evt_new" });
  update.mockResolvedValue({ inviteeEmail: null });
  assurer.mockResolvedValue({ etat: "cree", submissionId: "sub_1" });
});

const saisie = (over: Record<string, unknown> = {}) => ({
  eventTypeName: "Échange apporteur d'affaires (15 min)",
  eventTypeSlug: "echange-apporteur",
  inviteeName: "Léa",
  inviteeEmail: "lea@example.com",
  ...over,
});

describe("createManualCalendlyEventAction", () => {
  it("échange apporteur avec adresse : assure la fiche, l'adresse saisie par l'admin vaut confirmation", async () => {
    const r = await createManualCalendlyEventAction(saisie());
    expect(r).toEqual({ ok: true, eventId: "evt_new" });
    expect(assurer).toHaveBeenCalledWith(
      "evt_new",
      expect.objectContaining({ source: "console", adresseSaisieParAdmin: true }),
    );
    expect(assurer.mock.calls[0]![1].auteur).toMatchObject({ adminUserId: "adm_1" });
  });

  it("pas un échange apporteur : la fonction commune n'est pas appelée", async () => {
    const r = await createManualCalendlyEventAction(
      saisie({ eventTypeName: "Diagnostic IA (30 min)", eventTypeSlug: "diagnostic" }),
    );
    expect(r.ok).toBe(true);
    expect(assurer).not.toHaveBeenCalled();
  });

  it("sans adresse : rien à assurer", async () => {
    await createManualCalendlyEventAction(saisie({ inviteeEmail: undefined }));
    expect(assurer).not.toHaveBeenCalled();
  });

  it("la fonction commune échoue : la création du rendez-vous reste « ok »", async () => {
    assurer.mockRejectedValue(new Error("base injoignable"));
    const r = await createManualCalendlyEventAction(saisie());
    expect(r).toEqual({ ok: true, eventId: "evt_new" });
  });
});

describe("updateCalendlyEventAction : détacher à la main", () => {
  it("passer de « rattaché » à « aucun » pose _detacheALaMain (le rattrapage le respecte)", async () => {
    findUnique.mockResolvedValue({
      linkedSubmissionId: UUID,
      rawPayload: { _ipHash: "h", invitee: { email: "a@b.fr" } },
    });
    const r = await updateCalendlyEventAction({ id: "evt_1", linkedSubmissionId: null });
    expect(r).toEqual({ ok: true });
    const data = update.mock.calls[0]![0].data;
    expect(data.rawPayload._detacheALaMain).toMatchObject({ par: "adm_1" });
    // Les clés privées et l'invité sont conservés.
    expect(data.rawPayload._ipHash).toBe("h");
    expect(data.rawPayload.invitee).toEqual({ email: "a@b.fr" });
  });

  it("re-rattacher à la main retire la marque", async () => {
    findUnique.mockResolvedValue({
      linkedSubmissionId: null,
      rawPayload: { _detacheALaMain: { par: "adm_1" }, invitee: {} },
    });
    await updateCalendlyEventAction({ id: "evt_1", linkedSubmissionId: UUID });
    const data = update.mock.calls[0]![0].data;
    expect(data.rawPayload).toEqual({ invitee: {} });
  });

  it("une édition qui ne touche pas au lien ne touche pas à la charge brute", async () => {
    await updateCalendlyEventAction({ id: "evt_1", notes: "ok" });
    expect(update.mock.calls[0]![0].data.rawPayload).toBeUndefined();
  });
});
