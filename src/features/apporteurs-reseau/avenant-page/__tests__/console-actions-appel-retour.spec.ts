// Un refus du service arrive à l'écran, en français simple, sans terme technique ; une réussite aussi.
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@sentry/nextjs", () => ({ captureException: vi.fn() }));
vi.mock("@/lib/prisma", () => ({ prisma: { activityLog: { create: vi.fn() } } }));

const auth = vi.fn();
vi.mock("@/auth", () => ({ auth: () => auth() }));
vi.mock("@/server/auth/habilitations", () => ({
  estSuperAdmin: (r: string) => r === "super_admin",
  peutEngager: (r: string) => r === "super_admin" || r === "contresigner",
}));

const proposer = vi.fn();
vi.mock("../proposition-appel", () => ({
  proposerAvenantAppel: (id: string) => proposer(id),
  retirerPropositionAvenantAppel: vi.fn(),
  renvoyerConfirmationAvenantAppel: vi.fn(),
  enregistrerFinAvenantAppel: vi.fn(),
}));

import {
  enregistrerFinAvenantAppelAction,
  proposerAvenantAppelAction,
} from "../console-actions-appel";
import { ETAT_GESTE_INITIAL, TEXTES_GESTE_APPEL } from "../retour-geste-appel";

const ID = "11111111-1111-4111-8111-111111111111";
const fd = (id: string | null = ID) => {
  const f = new FormData();
  if (id) f.set("apporteurId", id);
  return f;
};

beforeEach(() => {
  vi.clearAllMocks();
  auth.mockResolvedValue({ user: { id: ID, role: "super_admin" } });
});

describe("retour des gestes de la console", () => {
  it("rend le message du service quand il refuse", async () => {
    proposer.mockResolvedValue({ ok: false, message: "Fonction éteinte." });
    const r = await proposerAvenantAppelAction(ETAT_GESTE_INITIAL, fd());
    expect(r).toEqual({ etat: "refus", message: "Fonction éteinte." });
  });

  it("traduit le refus « empreinte » en phrase simple", async () => {
    proposer.mockResolvedValue({
      ok: false,
      message: "dossier incomplet. L'empreinte du contrat signé n'est pas archivée",
    });
    const r = await proposerAvenantAppelAction(ETAT_GESTE_INITIAL, fd());
    expect(r).toEqual({ etat: "refus", message: TEXTES_GESTE_APPEL.contratIntrouvable });
    expect(JSON.stringify(r)).not.toMatch(/empreinte/i);
  });

  it("dit la réussite", async () => {
    proposer.mockResolvedValue({ ok: true, message: "Avenant proposé." });
    const r = await proposerAvenantAppelAction(ETAT_GESTE_INITIAL, fd());
    expect(r).toEqual({ etat: "ok", message: "Avenant proposé." });
  });

  it("dit le refus de droit, de demande illisible et de panne", async () => {
    auth.mockResolvedValue({ user: { id: ID, role: "lecteur" } });
    expect(await proposerAvenantAppelAction(ETAT_GESTE_INITIAL, fd())).toEqual({
      etat: "refus",
      message: TEXTES_GESTE_APPEL.droit,
    });
    auth.mockResolvedValue({ user: { id: ID, role: "super_admin" } });
    expect(await proposerAvenantAppelAction(ETAT_GESTE_INITIAL, fd(null))).toEqual({
      etat: "refus",
      message: TEXTES_GESTE_APPEL.demande,
    });
    proposer.mockRejectedValue(new Error("boom"));
    expect(await proposerAvenantAppelAction(ETAT_GESTE_INITIAL, fd())).toEqual({
      etat: "refus",
      message: TEXTES_GESTE_APPEL.panne,
    });
    expect((await enregistrerFinAvenantAppelAction(ETAT_GESTE_INITIAL, fd(null))).etat).toBe(
      "refus",
    );
  });
});
