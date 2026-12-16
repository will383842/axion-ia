// T-PHO-08 : alerte Telegram « Message apporteur » à chaque publication et à chaque retour de photo.
// Prénom + initiale seulement, lien « Retirer cette photo » vers la console, dédoublonnée, jamais bloquante.
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const captureMessage = vi.fn();
vi.mock("@sentry/nextjs", () => ({
  captureMessage: (...a: unknown[]) => captureMessage(...a),
  captureException: vi.fn(),
}));
const sendTelegramRaw = vi.fn();
vi.mock("@/server/notifications/channels/telegram", () => ({
  sendTelegramRaw: (...a: unknown[]) => sendTelegramRaw(...a),
}));
const isDuplicate = vi.fn();
const libererDedup = vi.fn();
vi.mock("@/server/notifications/dedup", () => ({
  isDuplicate: (...a: unknown[]) => isDuplicate(...a),
  libererDedup: (...a: unknown[]) => libererDedup(...a),
}));

import { alerterPhotoApporteur } from "../alerte-telegram";

const SALON_MESSAGES = "-100000000002";
const E = {
  photoId: "ph-1",
  apporteurId: "ap-1",
  prenom: "Éloïse",
  nom: "Lefèvre",
  evenement: "publiee" as const,
};

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, "warn").mockImplementation(() => undefined);
  for (const k of Object.keys(process.env)) if (k.startsWith("TELEGRAM_")) delete process.env[k];
  process.env["TELEGRAM_BOT_TOKEN"] = "123:jeton-fictif";
  process.env["TELEGRAM_CHAT_ID_MESSAGES_APPORTEURS"] = SALON_MESSAGES;
  process.env["TELEGRAM_CHAT_ID_APPORTEURS"] = "-100000000001";
  isDuplicate.mockResolvedValue(false);
  sendTelegramRaw.mockResolvedValue(true);
});

describe("alerterPhotoApporteur", () => {
  it("un message par publication, dans « Message apporteur », prénom + initiale, lien de retrait", async () => {
    expect(await alerterPhotoApporteur(E)).toBe("envoye");
    expect(sendTelegramRaw).toHaveBeenCalledTimes(1);
    const arg = sendTelegramRaw.mock.calls[0]![0] as {
      text: string;
      chatId: string;
      silent: boolean;
    };
    expect(arg.chatId).toBe(SALON_MESSAGES);
    expect(arg.silent).toBe(false);
    expect(arg.text).toContain("Message apporteur");
    expect(arg.text).toContain("Photo d'apporteur mise à jour : Éloïse L.");
    expect(arg.text).toContain("Publiée après vérification automatique. Rien à valider.");
    expect(arg.text).toMatch(/Retirer cette photo : https?:\/\/\S+\/apporteurs\/ap-1/);
    expect(arg.text).not.toContain("Lefèvre");
    expect(arg.text).not.toMatch(/@|\+33|\b0[1-9]( ?\d\d){4}\b/);
  });

  it("un retour est annoncé comme tel", async () => {
    await alerterPhotoApporteur({ ...E, evenement: "revenue" });
    const arg = sendTelegramRaw.mock.calls[0]![0] as { text: string };
    expect(arg.text).toContain("remise, photo précédente");
    expect(arg.text).toContain("Retirer cette photo :");
  });

  it("dédoublonnée par photo et par événement", async () => {
    await alerterPhotoApporteur(E);
    await alerterPhotoApporteur({ ...E, evenement: "revenue" });
    expect(isDuplicate.mock.calls.map((c) => c[1])).toEqual([
      "photo:ph-1:publiee",
      "photo:ph-1:revenue",
    ]);
    isDuplicate.mockResolvedValueOnce(true);
    expect(await alerterPhotoApporteur(E)).toBe("deja_envoye");
    expect(sendTelegramRaw).toHaveBeenCalledTimes(2);
  });

  it("Telegram en panne ou en erreur : ne lève jamais", async () => {
    sendTelegramRaw.mockResolvedValue(false);
    await expect(alerterPhotoApporteur(E)).resolves.toBe("echec");
    sendTelegramRaw.mockRejectedValue(new Error("réseau"));
    await expect(alerterPhotoApporteur(E)).resolves.toBe("echec");
    expect(libererDedup).toHaveBeenCalled();
  });

  it("salon non configuré : rien n'est envoyé", async () => {
    for (const k of Object.keys(process.env))
      if (k.startsWith("TELEGRAM_CHAT")) delete process.env[k];
    delete process.env["TELEGRAM_BOT_TOKEN"];
    await expect(alerterPhotoApporteur(E)).resolves.toBe("non_configure");
    expect(sendTelegramRaw).not.toHaveBeenCalled();
  });
});
