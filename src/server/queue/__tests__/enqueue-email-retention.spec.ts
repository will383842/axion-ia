/** `enqueueEmail` : la rétention propre à un envoi (ADR 0086, lot L4), sans rien changer aux autres. */
import { beforeEach, describe, expect, it, vi } from "vitest";

const d = vi.hoisted(() => ({ add: vi.fn(async () => ({ id: "1" })) }));
vi.mock("bullmq", async (o) => ({
  ...(await o<typeof import("bullmq")>()),
  Queue: class {
    add = d.add;
    on() {}
  },
}));
vi.mock("../connection", async (o) => ({
  ...(await o<typeof import("../connection")>()),
  getBullConnection: () => ({ status: "ready" }),
}));
vi.mock("@/server/email/outbox-service", () => ({
  resoudreMode: vi.fn(async () => "auto"),
  garerPourValidation: vi.fn(),
}));
vi.mock("@/server/email/verdict-envoi", async (o) => ({
  ...(await o<typeof import("@/server/email/verdict-envoi")>()),
  verdictAvantEnvoi: vi.fn(async () => ({ retenu: false })),
}));

import { OPTIONS_TACHE_LIEN_ESPACE_CLIENT } from "../options-lien-espace-client";
import { enqueueEmail } from "../queues";

const optionsDe = () => (d.add.mock.calls[0] as unknown[] | undefined)?.[2];
beforeEach(() => d.add.mockClear());

describe("rétention d'une tâche d'e-mail", () => {
  it("lien d'accès : rien après succès, une heure après échec", async () => {
    const r = await enqueueEmail(
      "espace-client-lien",
      "a@exemple.invalid",
      "fr",
      {},
      { ...OPTIONS_TACHE_LIEN_ESPACE_CLIENT },
    );
    expect(r).toEqual({ enqueued: true });
    expect(optionsDe()).toEqual({
      jobId: expect.any(String),
      removeOnComplete: true,
      removeOnFail: { age: 3600, count: 20 },
    });
  });

  it("tout autre envoi : aucune des deux clés, la file garde ses réglages", async () => {
    await enqueueEmail("contact-confirmed", "a@exemple.invalid", "fr", {}, { priority: 5 });
    expect(optionsDe()).toEqual({ jobId: expect.any(String), priority: 5 });
  });
});
