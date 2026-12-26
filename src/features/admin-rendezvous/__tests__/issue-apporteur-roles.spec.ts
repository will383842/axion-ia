// Les quatre actions d'issue d'un échange apporteur : administrateurs seulement, action par action.
// Un refus ne lit rien, n'écrit rien et ne rend aucune donnée.
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ auth: vi.fn(), acces: vi.fn(async () => null) }));

vi.mock("@/auth", () => ({ auth: h.auth }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn(), updateTag: vi.fn() }));
vi.mock("@sentry/nextjs", () => ({ captureException: vi.fn() }));
vi.mock("@/lib/admin-path", () => ({ adminPath: (_l: string, p: string) => `/fr/adm/${p}` }));
vi.mock("@/lib/pii-crypto", () => ({ decryptPii: (v: string | null) => v }));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    calendlyEvent: { findUnique: h.acces },
    rendezVousSuivi: { findUnique: h.acces, upsert: h.acces },
    activityLog: { create: h.acces },
  },
}));
vi.mock("../issue-apporteur-envoi", () => ({
  preparerIssueApporteur: vi.fn(async () => {
    await h.acces();
    return { ok: false, message: "témoin" };
  }),
  envoyerIssue: h.acces,
  trouverFicheDuRendezVous: h.acces,
}));

import {
  apercuIssueApporteurAction,
  creerFicheEtPreparerContratAction,
  enregistrerIssueApporteurAction,
  ouvrirDossierEtEnvoyerLienAction,
} from "../issue-apporteur-actions";

const INITIAL = { etat: "initial" } as const;
const RDV = { calendlyEventId: "evt_1" };

function fd(): FormData {
  const f = new FormData();
  f.set("calendlyEventId", "evt_1");
  f.set("issueSansEmail", "non_retenu");
  return f;
}

const ACTIONS: ReadonlyArray<[string, () => Promise<unknown>]> = [
  ["apercuIssueApporteurAction", () => apercuIssueApporteurAction({ ...RDV, issue: "non_retenu" })],
  ["enregistrerIssueApporteurAction", () => enregistrerIssueApporteurAction(INITIAL, fd())],
  ["ouvrirDossierEtEnvoyerLienAction", () => ouvrirDossierEtEnvoyerLienAction(RDV)],
  ["creerFicheEtPreparerContratAction", () => creerFicheEtPreparerContratAction(RDV)],
];

const MESSAGE = "Votre rôle ne permet pas d'enregistrer l'issue d'un échange.";

beforeEach(() => {
  vi.clearAllMocks();
});

describe.each(ACTIONS)("%s", (nom, action) => {
  it.each(["editor", "reader", "secretaire", "responsable_qualite", "inconnu", undefined])(
    "rôle %s : refus seul, aucune donnée touchée",
    async (role) => {
      h.auth.mockResolvedValue({ user: { id: "u1", role } });
      expect(await action()).toEqual({
        etat: "erreur",
        message: MESSAGE,
        ...(nom === "creerFicheEtPreparerContratAction" ? { ficheCreee: false } : {}),
      });
      expect(h.acces).not.toHaveBeenCalled();
    },
  );

  it.each(["admin", "super_admin"])("rôle %s : la garde laisse passer", async (role) => {
    h.auth.mockResolvedValue({ user: { id: "u1", role } });
    const r = (await action().catch(() => null)) as { message?: string } | null;
    expect(r?.message).not.toBe(MESSAGE);
  });
});
