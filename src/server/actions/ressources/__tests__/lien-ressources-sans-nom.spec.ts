// @vitest-environment node
// La charge de l'e-mail du lien ressources ne porte aucun nom : le gabarit n'en lit aucun.
import { describe, expect, it, vi } from "vitest";

const { enqueueEmail } = vi.hoisted(() => ({ enqueueEmail: vi.fn() }));
// `after` retenu par le test : le travail d'envoi part après la réponse.
const taches = vi.hoisted((): Array<() => Promise<void>> => []);
vi.mock("next/server", () => ({ after: (t: () => Promise<void>) => void taches.push(t) }));
vi.mock("@/lib/prisma", () => ({
  prisma: { documentRecipient: { findFirst: async () => ({ id: "r1", nom: "Camille Exemple" }) } },
}));
vi.mock("@/lib/client-ip", () => ({ getClientIp: async () => "127.0.0.1" }));
vi.mock("@/lib/rate-limit", () => ({ checkRateLimit: async () => ({ allowed: true }) }));
vi.mock("@/server/queue/queues", () => ({ enqueueEmail }));
vi.mock("@/server/ressources/magic-link", () => ({
  createRessourcesMagicLink: async () => "jeton",
}));
vi.mock("@/server/ressources/routes", () => ({
  buildRessourcesMagicLinkUrl: () => "https://axion-ia.com/lien",
}));
vi.mock("@/server/ressources/cookie", () => ({ clearRessourcesCookie: async () => undefined }));

import { sendRessourcesMagicLinkAction } from "../auth.actions";

describe("lien de connexion ressources", () => {
  it("la charge porte le lien et sa durée, rien d'autre", async () => {
    const fd = new FormData();
    fd.set("email", "camille@exemple-fictif.fr");
    enqueueEmail.mockResolvedValue({ enqueued: true });
    await sendRessourcesMagicLinkAction(undefined, fd);
    for (const tache of taches) await tache();
    expect(enqueueEmail.mock.calls[0]?.[3]).toStrictEqual({
      magicLink: "https://axion-ia.com/lien",
      expiresInMin: 15,
    });
  });
});
