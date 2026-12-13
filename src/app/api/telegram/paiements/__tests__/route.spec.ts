import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  redisSet: vi.fn(),
  adminUser: vi.fn(),
  traiterClic: vi.fn(),
  traiterReponse: vi.fn(),
  sentry: vi.fn(),
  lireJeton: vi.fn(),
  saisieEnAttentePour: vi.fn(),
  supprimerMessage: vi.fn(),
  envoyerAvecBoutons: vi.fn(),
}));

vi.mock("@/server/notifications/channels/telegram-interactif", () => ({
  envoyerAvecBoutons: h.envoyerAvecBoutons,
}));

vi.mock("@/lib/redis", () => ({ redis: { set: h.redisSet } }));
vi.mock("@/lib/prisma", () => ({ prisma: { adminUser: { findUnique: h.adminUser } } }));
vi.mock("@sentry/nextjs", () => ({ captureException: h.sentry }));
vi.mock("@/features/apporteurs-reseau/paiement-telegram/payer", () => ({
  traiterClic: h.traiterClic,
  traiterReponse: h.traiterReponse,
}));

vi.mock("@/features/apporteurs-reseau/paiement-telegram/jetons", () => ({
  jetonDeSaisie: (chat: string, id: number) => `fin4:${chat}:${id}`,
  lireJeton: h.lireJeton,
  saisieEnAttentePour: h.saisieEnAttentePour,
}));
vi.mock("@/server/notifications/channels/telegram-reponse", () => ({
  supprimerMessage: h.supprimerMessage,
}));

import { POST } from "../route";

const SECRET = "secret-de-test";
const SALON = "-5279716584";
const ADMIN_UUID = "123e4567-e89b-42d3-a456-426614174000";

function requete(corps: unknown, secret: string | null = SECRET): Request {
  const headers: Record<string, string> = { "content-type": "application/json" };
  if (secret !== null) headers["x-telegram-bot-api-secret-token"] = secret;
  return new Request("http://localhost/api/telegram/paiements", {
    method: "POST",
    headers,
    body: JSON.stringify(corps),
  });
}

const clic = (over: { from?: number; chat?: number; update?: number; data?: string } = {}) => ({
  update_id: over.update ?? 1,
  callback_query: {
    id: "cq1",
    from: { id: over.from ?? 111 },
    data: over.data ?? "p:AAAAAAAAAAAAAAAAAAAAAA",
    message: { message_id: 10, chat: { id: over.chat ?? Number(SALON) } },
  },
});

const appeler = (r: Request) => POST(r as never);

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("TELEGRAM_PAIEMENTS_WEBHOOK_SECRET", SECRET);
  vi.stubEnv("APPORTEUR_PAIEMENT_TELEGRAM_BOUTON_ENABLED", "true");
  vi.stubEnv("TELEGRAM_CHAT_ID_PAIEMENTS_APPORTEURS", SALON);
  vi.stubEnv("APPORTEUR_PAIEMENT_TELEGRAM_ADMINS", `111:${ADMIN_UUID}`);
  h.redisSet.mockResolvedValue("OK");
  h.adminUser.mockResolvedValue({ status: "active", role: "admin", name: "Will Jullin" });
  h.lireJeton.mockResolvedValue(null);
  h.saisieEnAttentePour.mockResolvedValue(false);
  h.supprimerMessage.mockResolvedValue({ ok: true });
  h.envoyerAvecBoutons.mockResolvedValue({ ok: true });
});

describe("webhook Telegram des paiements", () => {
  it("secret faux → 401, secret absent → 401, rien n'est lu", async () => {
    expect((await appeler(requete(clic(), "faux"))).status).toBe(401);
    expect((await appeler(requete(clic(), null))).status).toBe(401);
    expect(h.redisSet).not.toHaveBeenCalled();
    expect(h.traiterClic).not.toHaveBeenCalled();
  });

  it("secret non configuré côté serveur → 401", async () => {
    vi.stubEnv("TELEGRAM_PAIEMENTS_WEBHOOK_SECRET", "");
    expect((await appeler(requete(clic(), ""))).status).toBe(401);
  });

  it("interrupteur éteint → 200 sans rien", async () => {
    vi.stubEnv("APPORTEUR_PAIEMENT_TELEGRAM_BOUTON_ENABLED", "false");
    expect((await appeler(requete(clic()))).status).toBe(200);
    expect(h.redisSet).not.toHaveBeenCalled();
    expect(h.traiterClic).not.toHaveBeenCalled();
  });

  it("chemin nominal : le clic arrive à traiterClic avec l'administrateur", async () => {
    const r = await appeler(requete(clic()));
    expect(r.status).toBe(200);
    expect(h.redisSet).toHaveBeenCalledWith("telegram-paiements:update:1", "1", "EX", 86400, "NX");
    expect(h.traiterClic).toHaveBeenCalledTimes(1);
    expect(h.traiterClic.mock.calls[0]![1]).toMatchObject({
      fromId: "111",
      adminId: ADMIN_UUID,
      prenom: "Will",
    });
  });

  it("update_id déjà vu → rien", async () => {
    h.redisSet.mockResolvedValue(null);
    expect((await appeler(requete(clic()))).status).toBe(200);
    expect(h.traiterClic).not.toHaveBeenCalled();
  });

  it("autre salon → rien", async () => {
    await appeler(requete(clic({ chat: -999 })));
    expect(h.traiterClic).not.toHaveBeenCalled();
    expect(h.adminUser).not.toHaveBeenCalled();
  });

  it("from.id hors liste → rien (aucune lecture de l'administrateur)", async () => {
    await appeler(requete(clic({ from: 222 })));
    expect(h.traiterClic).not.toHaveBeenCalled();
    expect(h.adminUser).not.toHaveBeenCalled();
  });

  it("administrateur inactif, introuvable ou sans droit → rien", async () => {
    h.adminUser.mockResolvedValue({ status: "disabled", role: "admin", name: "W" });
    await appeler(requete(clic({ update: 2 })));
    h.adminUser.mockResolvedValue(null);
    await appeler(requete(clic({ update: 3 })));
    h.adminUser.mockResolvedValue({ status: "active", role: "reader", name: "W" });
    await appeler(requete(clic({ update: 4 })));
    expect(h.traiterClic).not.toHaveBeenCalled();
  });

  it("un message libre (sans réponse) n'atteint pas traiterReponse ; une réponse y part", async () => {
    await appeler(
      requete({
        update_id: 5,
        message: { message_id: 1, from: { id: 111 }, chat: { id: Number(SALON) }, text: "salut" },
      }),
    );
    expect(h.traiterReponse).not.toHaveBeenCalled();
    await appeler(
      requete({
        update_id: 6,
        message: {
          message_id: 2,
          from: { id: 111 },
          chat: { id: Number(SALON) },
          text: "ab12",
          reply_to_message: { message_id: 1, from: { id: 9, is_bot: true } },
        },
      }),
    );
    expect(h.traiterReponse).toHaveBeenCalledTimes(1);
  });

  it("erreur interne → 200 neutre + Sentry sans le texte saisi ni les données", async () => {
    h.traiterReponse.mockRejectedValue(new Error("boum AB12 secret"));
    const r = await appeler(
      requete({
        update_id: 9,
        message: {
          message_id: 2,
          from: { id: 111 },
          chat: { id: Number(SALON) },
          text: "AB12",
          reply_to_message: { message_id: 1, from: { id: 9, is_bot: true } },
        },
      }),
    );
    expect(r.status).toBe(200);
    expect(await r.text()).toBe("");
    expect(h.sentry).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(h.sentry.mock.calls)).not.toMatch(/AB12|secret|boum/);
  });

  it("corps illisible → 200", async () => {
    const r = await appeler(
      new Request("http://localhost/x", {
        method: "POST",
        headers: { "x-telegram-bot-api-secret-token": SECRET },
        body: "pas du json",
      }),
    );
    expect(r.status).toBe(200);
  });

  it("Redis en panne : on continue (l'idempotence est en base)", async () => {
    h.redisSet.mockRejectedValue(new Error("redis down"));
    await appeler(requete(clic()));
    expect(h.traiterClic).toHaveBeenCalledTimes(1);
  });
});

const reponse = (over: { from?: number; chat?: number; update?: number } = {}) => ({
  update_id: over.update ?? 20,
  message: {
    message_id: 77,
    from: { id: over.from ?? 111 },
    chat: { id: over.chat ?? Number(SALON) },
    text: "ab12",
    reply_to_message: { message_id: 5, from: { id: 9, is_bot: true } },
  },
});

describe("les 4 caractères tapés sont toujours supprimés", () => {
  it("réponse à une demande fin4 : supprimée AVANT la liste blanche et l'administrateur", async () => {
    h.lireJeton.mockResolvedValue({ action: "fin4" });
    await appeler(requete(reponse({ from: 222 }))); // hors liste
    expect(h.lireJeton).toHaveBeenCalledWith(`fin4:${SALON}:5`);
    expect(h.supprimerMessage).toHaveBeenCalledWith(77);
    expect(h.adminUser).not.toHaveBeenCalled();
    expect(h.traiterReponse).not.toHaveBeenCalled();
  });

  it("suppression impossible + auteur hors liste : « Supprime ton message » est envoyé", async () => {
    h.lireJeton.mockResolvedValue({ action: "fin4" });
    h.supprimerMessage.mockResolvedValue({ ok: false });
    await appeler(requete(reponse({ from: 222, update: 61 })));
    expect(h.traiterReponse).not.toHaveBeenCalled();
    expect(JSON.stringify(h.envoyerAvecBoutons.mock.calls)).toContain("Supprime ton message");
  });

  it("administrateur inactif : la réponse fin4 est quand même supprimée", async () => {
    h.lireJeton.mockResolvedValue({ action: "fin4" });
    h.adminUser.mockResolvedValue({ status: "disabled", role: "admin", name: "W" });
    await appeler(requete(reponse({ update: 21 })));
    expect(h.supprimerMessage).toHaveBeenCalledWith(77);
    expect(h.traiterReponse).not.toHaveBeenCalled();
  });

  it("autre salon : rien n'est lu ni supprimé", async () => {
    h.lireJeton.mockResolvedValue({ action: "fin4" });
    await appeler(requete(reponse({ chat: -999, update: 22 })));
    expect(h.lireJeton).not.toHaveBeenCalled();
    expect(h.supprimerMessage).not.toHaveBeenCalled();
  });

  it("réponse valide : traiterReponse reçoit le résultat de la suppression déjà faite", async () => {
    h.lireJeton.mockResolvedValue({ action: "fin4" });
    await appeler(requete(reponse({ update: 23 })));
    expect(h.traiterReponse).toHaveBeenCalledTimes(1);
    expect(h.traiterReponse.mock.calls[0]![0]).toMatchObject({ dejaSupprime: true });
    h.supprimerMessage.mockResolvedValue({ ok: false });
    await appeler(requete(reponse({ update: 24 })));
    expect(h.traiterReponse.mock.calls[1]![0]).toMatchObject({ dejaSupprime: false });
  });

  it("réponse sans jeton fin4 : rien supprimé, traiterReponse l'ignore", async () => {
    await appeler(requete(reponse({ update: 25 })));
    expect(h.supprimerMessage).not.toHaveBeenCalled();
    expect(h.traiterReponse.mock.calls[0]![0]).not.toHaveProperty("dejaSupprime");
  });

  it("message simple d'un administrateur listé pendant une saisie en attente : supprimé, refusé", async () => {
    h.saisieEnAttentePour.mockResolvedValue(true);
    const r = await appeler(
      requete({
        update_id: 26,
        message: { message_id: 31, from: { id: 111 }, chat: { id: Number(SALON) }, text: "ab12" },
      }),
    );
    expect(r.status).toBe(200);
    expect(h.saisieEnAttentePour.mock.calls[0]![0]).toBe("111");
    expect(h.supprimerMessage).toHaveBeenCalledWith(31);
    expect(h.traiterReponse).not.toHaveBeenCalled();
    expect(h.traiterClic).not.toHaveBeenCalled();
    // Consigne neutre, sans reprendre le texte tapé.
    expect(h.envoyerAvecBoutons).toHaveBeenCalledTimes(1);
    const consigne = JSON.stringify(h.envoyerAvecBoutons.mock.calls[0]![0]);
    expect(consigne).toContain("Réponds au message de demande");
    expect(consigne).not.toContain("ab12");
  });

  it("réponse à un AUTRE message du bot pendant une saisie en attente : supprimée, avant la vérification admin", async () => {
    h.lireJeton.mockResolvedValue({ action: "payer" });
    h.saisieEnAttentePour.mockResolvedValue(true);
    await appeler(requete(reponse({ update: 40 })));
    expect(h.supprimerMessage).toHaveBeenCalledWith(77);
    expect(h.envoyerAvecBoutons).toHaveBeenCalledTimes(1);
    expect(h.adminUser).not.toHaveBeenCalled();
    expect(h.traiterReponse).not.toHaveBeenCalled();
  });

  it("réponse à un autre message du bot sans saisie en attente : traitée normalement", async () => {
    h.lireJeton.mockResolvedValue({ action: "payer" });
    await appeler(requete(reponse({ update: 41 })));
    expect(h.supprimerMessage).not.toHaveBeenCalled();
    expect(h.traiterReponse).toHaveBeenCalledTimes(1);
  });

  it("lireJeton lève : la réponse est quand même supprimée", async () => {
    h.lireJeton.mockRejectedValue(new Error("panne"));
    await appeler(requete(reponse({ update: 42 })));
    expect(h.supprimerMessage).toHaveBeenCalledWith(77);
    expect(h.traiterReponse.mock.calls[0]![0]).toMatchObject({ dejaSupprime: true });
  });

  it("message simple sans saisie en attente : rien", async () => {
    await appeler(
      requete({
        update_id: 27,
        message: { message_id: 32, from: { id: 111 }, chat: { id: Number(SALON) }, text: "salut" },
      }),
    );
    expect(h.supprimerMessage).not.toHaveBeenCalled();
  });

  it("message MODIFIÉ pendant une saisie : supprimé, jamais enregistré", async () => {
    h.saisieEnAttentePour.mockResolvedValue(true);
    await appeler(
      requete({
        update_id: 28,
        edited_message: {
          message_id: 77,
          from: { id: 111 },
          chat: { id: Number(SALON) },
          text: "ab12",
          reply_to_message: { message_id: 5, from: { id: 9, is_bot: true } },
        },
      }),
    );
    expect(h.supprimerMessage).toHaveBeenCalledWith(77);
    expect(h.traiterReponse).not.toHaveBeenCalled();
  });

  it("message simple d'un identifiant hors liste : jamais de lecture de saisie", async () => {
    await appeler(
      requete({
        update_id: 29,
        message: { message_id: 33, from: { id: 222 }, chat: { id: Number(SALON) }, text: "x" },
      }),
    );
    expect(h.saisieEnAttentePour).not.toHaveBeenCalled();
  });

  it("saisieEnAttentePour lève (réponse à un autre message) : supprimé quand même, consigne envoyée", async () => {
    h.lireJeton.mockResolvedValue({ action: "payer" });
    h.saisieEnAttentePour.mockRejectedValue(new Error("base down AB12"));
    await appeler(requete(reponse({ update: 50 })));
    expect(h.supprimerMessage).toHaveBeenCalledWith(77);
    expect(h.envoyerAvecBoutons).toHaveBeenCalledTimes(1);
    expect(h.traiterReponse).not.toHaveBeenCalled();
    expect(h.sentry).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(h.sentry.mock.calls)).not.toMatch(/AB12|base down/);
  });

  it("saisieEnAttentePour lève (message libre) : supprimé quand même, consigne envoyée", async () => {
    h.saisieEnAttentePour.mockRejectedValue(new Error("base down"));
    await appeler(
      requete({
        update_id: 51,
        message: { message_id: 34, from: { id: 111 }, chat: { id: Number(SALON) }, text: "ab12" },
      }),
    );
    expect(h.supprimerMessage).toHaveBeenCalledWith(34);
    expect(h.envoyerAvecBoutons).toHaveBeenCalledTimes(1);
    expect(h.sentry).toHaveBeenCalledTimes(1);
  });

  it("suppression impossible : « Supprime ton message » au lieu de la consigne neutre", async () => {
    h.saisieEnAttentePour.mockResolvedValue(true);
    h.supprimerMessage.mockResolvedValue({ ok: false });
    await appeler(
      requete({
        update_id: 52,
        message: { message_id: 35, from: { id: 111 }, chat: { id: Number(SALON) }, text: "ab12" },
      }),
    );
    expect(h.envoyerAvecBoutons).toHaveBeenCalledTimes(1);
    const texte = JSON.stringify(h.envoyerAvecBoutons.mock.calls[0]![0]);
    expect(texte).toContain("Supprime ton message");
    expect(texte).not.toContain("Réponds au message de demande");
    expect(texte).not.toContain("ab12");
  });

  it("message libre pendant une saisie, administrateur désactivé : supprimé quand même", async () => {
    h.saisieEnAttentePour.mockResolvedValue(true);
    h.adminUser.mockResolvedValue({ status: "disabled", role: "admin", name: "W" });
    await appeler(
      requete({
        update_id: 53,
        message: { message_id: 36, from: { id: 111 }, chat: { id: Number(SALON) }, text: "ab12" },
      }),
    );
    expect(h.supprimerMessage).toHaveBeenCalledWith(36);
    expect(h.adminUser).not.toHaveBeenCalled();
  });
});
