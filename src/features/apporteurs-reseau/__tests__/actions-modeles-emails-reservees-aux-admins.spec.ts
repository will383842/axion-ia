// Les actions des modèles d'e-mails sont réservées aux administrateurs (même droit que
// « contresigner ») : refusées sans session et pour un rôle qui ne peut pas engager.

import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ auth: vi.fn(), enregistrer: vi.fn(), reinit: vi.fn() }));
vi.mock("@/auth", () => ({ auth: () => h.auth() }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@sentry/nextjs", () => ({ captureException: vi.fn() }));
vi.mock("@/lib/prisma", () => ({ prisma: {} }));
vi.mock("../apercu-masque", () => ({ apercuMasque: vi.fn() }));
vi.mock("../modeles-emails", async (orig) => ({
  ...(await orig<typeof import("../modeles-emails")>()),
  enregistrerModele: (...a: unknown[]) => h.enregistrer(...a),
  reinitialiserModele: (...a: unknown[]) => h.reinit(...a),
}));

import {
  apercuModeleAction,
  enregistrerModeleAction,
  reinitialiserModeleAction,
} from "../actions-modeles-emails";
import { empreinteApercu } from "../modeles-emails";

const base = { gabarit: "apporteur-dossier-lien", objet: "Salut", texte: "Merci." };
const saisie = { ...base, empreinte: empreinteApercu(base.gabarit, base) };

beforeEach(() => {
  vi.clearAllMocks();
  h.enregistrer.mockResolvedValue({ ok: true });
  h.reinit.mockResolvedValue({ ok: true });
});

describe.each([
  ["sans session", null],
  ["rôle lecteur", { user: { id: "u1", role: "reader" } }],
  ["rôle éditeur", { user: { id: "u1", role: "editor" } }],
])("%s", (_nom, session) => {
  it("refuse les trois actions, sans rien écrire", async () => {
    h.auth.mockResolvedValue(session);
    for (const r of [
      await enregistrerModeleAction(saisie),
      await reinitialiserModeleAction({ gabarit: saisie.gabarit }),
      await apercuModeleAction(saisie),
    ]) {
      expect(r.ok).toBe(false);
    }
    expect(h.enregistrer).not.toHaveBeenCalled();
    expect(h.reinit).not.toHaveBeenCalled();
  });
});

describe("administrateur", () => {
  it("enregistre", async () => {
    h.auth.mockResolvedValue({ user: { id: "u1", role: "admin" } });
    expect((await enregistrerModeleAction(saisie)).ok).toBe(true);
    expect(h.enregistrer).toHaveBeenCalledTimes(1);
  });
});
