/**
 * Tout statut proposé par l'écran d'un accompagnement est accepté par le serveur
 * (recette des pages à lien personnel, défaut 4 : « Reportée » était refusée).
 */
import { beforeEach, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ update: vi.fn() }));

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/server/formateur/guard", () => ({
  requireFormateurAction: vi.fn(async () => ({ trainerId: "formateur-1" })),
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    coachingSession: { findFirst: vi.fn(async () => ({ id: "s" })), update: h.update },
  },
}));

import { SESSION_STATUTS } from "@/server/formateur/coaching-options";
import { updateSessionStatutAction } from "../coaching.actions";

const sessionId = "11111111-1111-4111-8111-111111111111";
type Statut = Parameters<typeof updateSessionStatutAction>[0]["statut"];

beforeEach(() => h.update.mockClear());

it.each(SESSION_STATUTS.map((s) => s.value))("« %s » est enregistré", async (value) => {
  expect(await updateSessionStatutAction({ sessionId, statut: value as Statut })).toEqual({
    ok: true,
  });
  expect(h.update).toHaveBeenCalledWith({ where: { id: sessionId }, data: { statut: value } });
});

it("un statut inconnu reste refusé, sans écriture", async () => {
  expect(await updateSessionStatutAction({ sessionId, statut: "inconnu" as Statut })).toEqual({
    ok: false,
    error: "Statut invalide.",
  });
  expect(h.update).not.toHaveBeenCalled();
});
