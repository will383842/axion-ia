// @vitest-environment node
// Recueil retenu par la garde d'essai : l'écran le dit, sans promettre de renvoi.
import { describe, expect, it, vi } from "vitest";

const d = vi.hoisted(() => ({ enqueue: vi.fn(), lancer: vi.fn() }));

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/prisma", () => ({ prisma: {} }));
vi.mock("@/lib/admin-path", () => ({ adminPath: () => "/console" }));
vi.mock("@/lib/observability/sentry-capture", () => ({ capturerException: vi.fn() }));
vi.mock("@/server/queue/queues", () => ({ enqueueEmail: d.enqueue }));
vi.mock("@/server/actions/qualiopi/_guards", () => ({
  requireAdminWrite: async () => ({ userId: "u" }),
  requireHabilitation: vi.fn(),
}));
vi.mock("@/server/qualiopi/recueil/derogation", () => ({ accorderDerogation: vi.fn() }));
vi.mock("@/server/qualiopi/recueil/rattachement", () => ({ rattacherSessionAuProjet: vi.fn() }));
vi.mock("@/server/qualiopi/recueil/validation", () => ({ validerAnalyse: vi.fn() }));
vi.mock("@/server/qualiopi/recueil/lancement", () => ({ lancerRecueil: d.lancer }));

import { lancerRecueilAction } from "@/server/actions/qualiopi/recueil";

import { envoyerEmailRecueil } from "../envoi-email";

const demande = {
  sessionId: "s",
  clientId: null,
  questionnaireId: "q",
  destinataire: "client@entreprise.fr",
  nomDestinataire: null,
  raisonSociale: "Fictive",
  titreSession: "Session",
  url: "https://exemple.fr/q",
  rang: 0,
};

describe("recueil bloqué par la garde d'essai", () => {
  it("le port d'envoi remonte `essaiBloque`", async () => {
    d.enqueue.mockResolvedValueOnce({ enqueued: false, essaiBloque: true });
    await expect(envoyerEmailRecueil(demande)).resolves.toMatchObject({
      parti: false,
      essaiBloque: true,
    });
  });

  it("l'écran dit que l'e-mail ne partira pas", async () => {
    d.lancer.mockResolvedValueOnce({
      etat: "lance",
      questionnaireId: "q",
      envoye: false,
      essaiBloque: true,
    });
    await expect(lancerRecueilAction("11111111-1111-4111-8111-111111111111")).resolves.toEqual({
      data: {
        message:
          "Session d'essai : l'adresse n'est pas dans la liste des adresses d'essai, l'e-mail ne partira pas.",
      },
    });
  });
});
