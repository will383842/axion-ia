import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

const sentry = vi.hoisted(() => vi.fn());
vi.mock("@sentry/nextjs", () => ({ captureMessage: (...a: unknown[]) => sentry(...a) }));

import { sendTelegramRaw } from "../telegram";
import { envoyerAvecBoutons, editerMessage, repondreAuClic } from "../telegram-interactif";
import { envoyerMessageForceReply } from "../telegram-reponse";

// Valeurs au format de pii-crypto, fabriquées : elles ne chiffrent rien.
const CHIFFRE = `enc:v1:${"ab".repeat(12)}:${"cd".repeat(7)}:${"ef".repeat(16)}`;
const REMPLACEMENT_ECHAPPE = "\\[encrypted — key missing\\]";

const appels = vi.fn();
const envoye = () => String(JSON.parse(String(appels.mock.calls[0]?.[1]?.body)).text);

beforeEach(() => {
  vi.clearAllMocks();
  appels.mockResolvedValue(
    new Response(JSON.stringify({ ok: true, result: { message_id: 1 } }), { status: 200 }),
  );
  vi.stubGlobal("fetch", appels);
  vi.stubEnv("TELEGRAM_PAIEMENTS_BOT_TOKEN", "jeton-factice-paiements");
  vi.stubEnv("TELEGRAM_CHAT_ID_PAIEMENTS_APPORTEURS", "-100");
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("Telegram : le texte part, sans le motif", () => {
  it.each([
    ["mise en forme", false],
    ["brut", true],
  ])("sendTelegramRaw (%s)", async (_n, brut) => {
    const ok = await sendTelegramRaw({
      text: `Contact : ${CHIFFRE} et ${REMPLACEMENT_ECHAPPE}`,
      chatId: "-1",
      botToken: "jeton-factice",
      brut,
    });
    expect(ok).toBe(true);
    expect(envoye()).toBe("Contact : non communiqué et non communiqué");
    expect(sentry).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(sentry.mock.calls)).not.toContain("enc:v1");
  });

  it.each([
    ["envoyerAvecBoutons", () => envoyerAvecBoutons({ texte: `Nom ${CHIFFRE}` })],
    ["editerMessage", () => editerMessage({ messageId: 1, texte: `Nom ${CHIFFRE}` })],
    ["repondreAuClic", () => repondreAuClic({ callbackQueryId: "q", texte: `Nom ${CHIFFRE}` })],
    ["envoyerMessageForceReply", () => envoyerMessageForceReply({ texte: `Nom ${CHIFFRE}` })],
  ])("%s", async (_n, envoyer) => {
    expect((await envoyer()).ok).toBe(true);
    expect(envoye()).toBe("Nom non communiqué");
    expect(sentry).toHaveBeenCalledTimes(1);
  });

  it("un message normal part inchangé, sans signalement", async () => {
    await sendTelegramRaw({ text: "Le préfixe enc:v1: cité", chatId: "-1", botToken: "j" });
    expect(envoye()).toBe("Le préfixe enc:v1: cité");
    expect(sentry).not.toHaveBeenCalled();
  });
});
