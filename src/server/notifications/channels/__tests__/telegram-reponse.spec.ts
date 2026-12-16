/**
 * Canal « réponse forcée » et suppression du bot DÉDIÉ des paiements : jamais de repli sur le bot principal.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@sentry/nextjs", () => ({ captureMessage: vi.fn() }));

import { envoyerMessageForceReply, supprimerMessage } from "../telegram-reponse";

const JETON = "777:JETON-PAIEMENTS-CANARI";
const SALON = "-5279716584";
const fetchMock = vi.fn();

beforeEach(() => {
  fetchMock.mockReset();
  fetchMock.mockImplementation(
    async () =>
      new Response(JSON.stringify({ ok: true, result: { message_id: 12 } }), { status: 200 }),
  );
  vi.stubGlobal("fetch", fetchMock);
  vi.stubEnv("TELEGRAM_PAIEMENTS_BOT_TOKEN", JETON);
  vi.stubEnv("TELEGRAM_CHAT_ID_PAIEMENTS_APPORTEURS", SALON);
  vi.stubEnv("TELEGRAM_BOT_TOKEN", "111:BOT-PRINCIPAL");
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("telegram-reponse", () => {
  it("jeton et salon dédiés : les deux fonctions appellent l'API", async () => {
    expect(await envoyerMessageForceReply({ texte: "4 caractères" })).toEqual({
      ok: true,
      messageId: 12,
    });
    expect((await supprimerMessage(5)).ok).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(String(fetchMock.mock.calls[1]![0])).toContain(`/bot${JETON}/deleteMessage`);
  });

  it("jeton absent ou salon absent : non_configure, aucun appel", async () => {
    vi.stubEnv("TELEGRAM_PAIEMENTS_BOT_TOKEN", "");
    expect(await supprimerMessage(5)).toEqual({ ok: false, raison: "non_configure" });
    vi.stubEnv("TELEGRAM_PAIEMENTS_BOT_TOKEN", JETON);
    vi.stubEnv("TELEGRAM_CHAT_ID_PAIEMENTS_APPORTEURS", "");
    expect(await envoyerMessageForceReply({ texte: "x" })).toEqual({
      ok: false,
      raison: "non_configure",
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("jeton identique à celui du bot principal : non_configure dans les DEUX fonctions, aucun appel", async () => {
    vi.stubEnv("TELEGRAM_PAIEMENTS_BOT_TOKEN", "111:BOT-PRINCIPAL");
    expect(await envoyerMessageForceReply({ texte: "x" })).toEqual({
      ok: false,
      raison: "non_configure",
    });
    expect(await supprimerMessage(5)).toEqual({ ok: false, raison: "non_configure" });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("échec réseau : ok false, sans lever", async () => {
    fetchMock.mockRejectedValue(new Error("réseau"));
    expect((await supprimerMessage(5)).ok).toBe(false);
  });
});
