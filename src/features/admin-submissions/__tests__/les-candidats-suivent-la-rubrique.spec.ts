// @vitest-environment node
// Candidats apporteurs : mêmes droits que la rubrique, au serveur, rôle par rôle, export compris.

import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  role: "editor" as string,
  lister: vi.fn(async (_: unknown) => ({ items: [] })),
  parOnglet: vi.fn(async () => ({ items: [] })),
  trouver: vi.fn(),
  plusieurs: vi.fn(async (_: unknown) => [] as unknown[]),
  creer: vi.fn(),
  inviter: vi.fn(),
  redirect: vi.fn((url: string) => {
    throw new Error(`REDIRECT:${url}`);
  }),
}));
vi.mock("@/auth", () => ({ auth: async () => ({ user: { id: "a1", role: h.role } }) }));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    submission: { findUnique: h.trouver, findMany: h.plusieurs, create: h.creer },
    activityLog: { create: vi.fn() },
  },
}));
vi.mock("@sentry/nextjs", () => ({ captureException: vi.fn(), captureMessage: vi.fn() }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({ redirect: h.redirect }));
vi.mock("next/headers", () => ({ headers: async () => new Headers() }));
vi.mock("@/server/queue/queues", () => ({ enqueueEmail: vi.fn() }));
vi.mock("../reads", () => ({ listSubmissions: h.lister }));
vi.mock("@/features/commercial-application/liste-apporteurs-par-etape", () => ({
  listerCandidatsParOnglet: h.parOnglet,
}));
vi.mock("@/features/commercial-application/invitation-apporteur", () => ({
  envoyerInvitationApporteur: h.inviter,
}));

import {
  exportSubmissionsCsvAction,
  getSubmissionDetailAction,
  listCandidatsParOngletAction,
  listSubmissionsAction,
} from "../actions";
import {
  chercherTracesExistantes,
  creerContactManuelAction,
} from "@/features/commercial-application/saisie-manuelle-actions";
import { envoyerInvitationDepuisFicheAction } from "@/features/commercial-application/invitation-actions";

const ID = "11111111-1111-4111-8111-111111111111";
const APPORTEUR = { unifiedType: "recrutement", subType: "candidature-commerciale" };

beforeEach(() => {
  vi.clearAllMocks();
  h.trouver.mockResolvedValue({ id: ID, details: APPORTEUR });
});

describe.each(["editor", "reader"])("rôle %s : les candidats apporteurs sont fermés", (role) => {
  beforeEach(() => {
    h.role = role;
  });

  it("liste par onglet refusée", async () => {
    await expect(listCandidatsParOngletAction({}, {} as never)).rejects.toThrow("forbidden");
    expect(h.parOnglet).not.toHaveBeenCalled();
  });

  it("liste des demandes : périmètre apporteurs refusé, sinon sans les apporteurs", async () => {
    await expect(listSubmissionsAction({ perimetre: "apporteurs" })).rejects.toThrow("forbidden");
    await listSubmissionsAction();
    await listSubmissionsAction({ unifiedType: "recrutement" });
    expect(h.lister).toHaveBeenCalledTimes(2);
    for (const [entree] of h.lister.mock.calls) {
      expect(entree).toMatchObject({ perimetre: "hors-apporteurs" });
    }
  });

  it("fiche d'un candidat : rien", async () => {
    await expect(getSubmissionDetailAction(ID)).resolves.toBeNull();
  });

  it("saisie, recherche et invitation refusées", async () => {
    await expect(chercherTracesExistantes("a@example.com")).rejects.toThrow("forbidden");
    expect((await creerContactManuelAction({})).ok).toBe(false);
    const f = new FormData();
    f.set("submissionId", ID);
    await expect(envoyerInvitationDepuisFicheAction(f)).rejects.toThrow("non-autorise");
    expect(h.creer).not.toHaveBeenCalled();
    expect(h.inviter).not.toHaveBeenCalled();
  });
});

describe("export des demandes", () => {
  beforeEach(() => {
    h.role = "editor";
  });

  it("rédacteur : le fichier des candidats est refusé", async () => {
    await expect(exportSubmissionsCsvAction({ perimetre: "apporteurs" })).rejects.toThrow(
      "forbidden",
    );
    expect(h.plusieurs).not.toHaveBeenCalled();
  });

  it("rédacteur : un export sans périmètre ne sort aucun candidat", async () => {
    await exportSubmissionsCsvAction();
    expect(JSON.stringify(h.plusieurs.mock.calls[0]?.[0])).toContain("candidature-commerciale");
  });

  it.each(["admin", "super_admin"])("%s : exporte les candidats", async (role) => {
    h.role = role;
    await expect(exportSubmissionsCsvAction({ perimetre: "apporteurs" })).resolves.toBeTruthy();
  });
});

describe.each(["super_admin", "admin", "responsable_qualite", "secretaire"])(
  "rôle %s : la lecture reste ouverte",
  (role) => {
    it("liste, onglets et fiche", async () => {
      h.role = role;
      await listSubmissionsAction({ perimetre: "apporteurs" });
      expect(h.lister).toHaveBeenCalledWith({ perimetre: "apporteurs" });
      await listCandidatsParOngletAction({}, {} as never);
      expect(h.parOnglet).toHaveBeenCalledOnce();
      await expect(getSubmissionDetailAction(ID)).resolves.toMatchObject({ id: ID });
    });
  },
);
