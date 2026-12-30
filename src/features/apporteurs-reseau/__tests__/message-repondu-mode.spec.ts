// « Répondu » avec son moyen : enregistré tel quel, valeur inconnue non notée, jamais « sans réponse
// à donner » sur une contestation, et un second clic ne change rien. Base doublée, données inventées.
import { beforeEach, describe, expect, it, vi } from "vitest";

const ID = "11111111-1111-4111-8111-111111111111";
const h = vi.hoisted(() => ({ updateMany: vi.fn(async (_a: unknown) => ({ count: 1 })) }));
vi.mock("@/auth", () => ({
  auth: async () => ({
    user: { id: "22222222-2222-4222-8222-222222222222", role: "admin" },
  }),
}));
vi.mock("@/lib/prisma", () => ({
  prisma: { apporteurMessageRecu: { updateMany: h.updateMany } },
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({ redirect: vi.fn() }));

import { marquerMessageReponduAction } from "../actions-messages";

type Appel = { where: Record<string, unknown>; data: Record<string, unknown> };

async function cliquer(mode?: string): Promise<Appel> {
  const fd = new FormData();
  fd.set("id", ID);
  fd.set("apporteurId", ID);
  if (mode !== undefined) fd.set("mode", mode);
  await marquerMessageReponduAction(fd);
  return h.updateMany.mock.calls.at(-1)![0] as Appel;
}

beforeEach(() => h.updateMany.mockClear());

describe("moyen de la réponse", () => {
  it.each(["email", "telephone", "sans_reponse_a_donner"])("%s est enregistré", async (mode) => {
    expect((await cliquer(mode)).data.traiteMode).toBe(mode);
  });

  it("absent (fiche) ou inconnu : la colonne n'est pas écrite", async () => {
    expect((await cliquer()).data).not.toHaveProperty("traiteMode");
    expect((await cliquer("pigeon")).data).not.toHaveProperty("traiteMode");
  });

  it("« sans réponse à donner » écarte les contestations ; les autres moyens non", async () => {
    expect((await cliquer("sans_reponse_a_donner")).where).toHaveProperty("NOT");
    expect((await cliquer("email")).where).not.toHaveProperty("NOT");
  });

  it("double clic : seul un message encore sans réponse est changé", async () => {
    await cliquer("email");
    h.updateMany.mockResolvedValueOnce({ count: 0 });
    expect((await cliquer("telephone")).where).toMatchObject({ id: ID, traiteAt: null });
  });
});
