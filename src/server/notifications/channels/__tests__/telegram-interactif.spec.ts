/**
 * Canal Telegram à boutons (bot DÉDIÉ des paiements apporteurs).
 * Plan : _TIRELIRE-COMMISSIONS-2026-12-10/PLAN-PAIEMENTS-TELEGRAM.md (F2).
 */
import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const captureMessage = vi.fn();
vi.mock("@sentry/nextjs", () => ({ captureMessage: (...a: unknown[]) => captureMessage(...a) }));

import { editerMessage, envoyerAvecBoutons, repondreAuClic } from "../telegram-interactif";

const JETON = "777:JETON-PAIEMENTS-CANARI";
const SALON = "-5279716584";

const fetchMock = vi.fn();

function reponseOk(result: unknown): Response {
  return new Response(JSON.stringify({ ok: true, result }), { status: 200 });
}

function corpsAppel(i: number): Record<string, unknown> {
  const init = fetchMock.mock.calls[i]![1] as RequestInit;
  return JSON.parse(String(init.body)) as Record<string, unknown>;
}

beforeEach(() => {
  fetchMock.mockReset();
  captureMessage.mockReset();
  vi.stubGlobal("fetch", fetchMock);
  vi.stubEnv("TELEGRAM_PAIEMENTS_BOT_TOKEN", JETON);
  vi.stubEnv("TELEGRAM_CHAT_ID_PAIEMENTS_APPORTEURS", SALON);
  vi.stubEnv("TELEGRAM_BOT_TOKEN", "111:BOT-PRINCIPAL");
  vi.stubEnv("TELEGRAM_CHAT_ID", "-100999");
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("telegram-interactif : configuration", () => {
  it("sans jeton dédié : rien n'est appelé, même avec le bot principal", async () => {
    vi.stubEnv("TELEGRAM_PAIEMENTS_BOT_TOKEN", "");
    const r = await envoyerAvecBoutons({ texte: "Bonjour" });
    expect(r).toEqual({ ok: false, raison: "non_configure" });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("sans salon dédié : rien n'est appelé, pas de repli sur TELEGRAM_CHAT_ID", async () => {
    vi.stubEnv("TELEGRAM_CHAT_ID_PAIEMENTS_APPORTEURS", "");
    const r = await envoyerAvecBoutons({ texte: "Bonjour" });
    expect(r).toEqual({ ok: false, raison: "non_configure" });
    expect((await editerMessage({ messageId: 1, texte: "x" })).raison).toBe("non_configure");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("sans jeton : repondreAuClic ne fait aucun appel", async () => {
    vi.stubEnv("TELEGRAM_PAIEMENTS_BOT_TOKEN", "");
    expect(await repondreAuClic({ callbackQueryId: "abc" })).toEqual({
      ok: false,
      raison: "non_configure",
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("n'utilise jamais le bot principal ni son salon", async () => {
    fetchMock.mockImplementation(async () => reponseOk({ message_id: 42 }));
    await envoyerAvecBoutons({ texte: "Bonjour" });
    await editerMessage({ messageId: 42, texte: "Bonjour 2" });
    await repondreAuClic({ callbackQueryId: "abc" });
    expect(fetchMock).toHaveBeenCalledTimes(3);
    for (const [url, init] of fetchMock.mock.calls) {
      expect(String(url)).toContain(`/bot${JETON}/`);
      expect(String(url)).not.toContain("BOT-PRINCIPAL");
      expect(String((init as RequestInit).body)).not.toContain("-100999");
    }
  });

  it("lit les variables à chaque appel (pas de cache au chargement)", async () => {
    fetchMock.mockImplementation(async () => reponseOk({ message_id: 1 }));
    vi.stubEnv("TELEGRAM_CHAT_ID_PAIEMENTS_APPORTEURS", "-42");
    await envoyerAvecBoutons({ texte: "a" });
    expect(corpsAppel(0).chat_id).toBe("-42");
  });
});

describe("telegram-interactif : envoi", () => {
  it("envoie le texte, les boutons et renvoie le messageId", async () => {
    fetchMock.mockImplementation(async () => reponseOk({ message_id: 42 }));
    const r = await envoyerAvecBoutons({
      texte: "Virement à faire",
      boutons: [
        [
          { texte: "Payé", callbackData: "pay:abc" },
          { texte: "Console", url: "https://x.fr/a" },
        ],
      ],
      repondreA: 7,
    });
    expect(r).toEqual({ ok: true, messageId: 42 });
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(String(url)).toBe(`https://api.telegram.org/bot${JETON}/sendMessage`);
    const corps = corpsAppel(0) as {
      chat_id: string;
      text: string;
      reply_markup: unknown;
      reply_parameters: { message_id: number };
    };
    expect(corps.chat_id).toBe(SALON);
    expect(corps.text).toBe("Virement à faire");
    expect(corps.reply_markup).toEqual({
      inline_keyboard: [
        [
          { text: "Payé", callback_data: "pay:abc" },
          { text: "Console", url: "https://x.fr/a" },
        ],
      ],
    });
    expect(corps.reply_parameters.message_id).toBe(7);
    expect((init as RequestInit).signal).toBeInstanceOf(AbortSignal);
  });

  it("refuse un callback_data de plus de 64 octets, sans appel réseau", async () => {
    const r = await envoyerAvecBoutons({
      texte: "x",
      boutons: [[{ texte: "Payé", callbackData: "a".repeat(65) }]],
    });
    expect(r).toEqual({ ok: false, raison: "callback_data_trop_long" });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("compte les octets et non les caractères (accents)", async () => {
    // 33 x « é » = 66 octets pour 33 caractères
    const r = await envoyerAvecBoutons({
      texte: "x",
      boutons: [[{ texte: "Payé", callbackData: "é".repeat(33) }]],
    });
    expect(r.raison).toBe("callback_data_trop_long");
  });

  it("accepte exactement 64 octets", async () => {
    fetchMock.mockImplementation(async () => reponseOk({ message_id: 1 }));
    const r = await envoyerAvecBoutons({
      texte: "x",
      boutons: [[{ texte: "Payé", callbackData: "a".repeat(64) }]],
    });
    expect(r.ok).toBe(true);
  });

  it("refuse un bouton sans action ou avec deux actions", async () => {
    expect((await envoyerAvecBoutons({ texte: "x", boutons: [[{ texte: "Vide" }]] })).raison).toBe(
      "bouton_invalide",
    );
    expect(
      (
        await envoyerAvecBoutons({
          texte: "x",
          boutons: [[{ texte: "Deux", callbackData: "a", url: "https://x.fr" }]],
        })
      ).raison,
    ).toBe("bouton_invalide");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("timeout : ok:false sans exception", async () => {
    fetchMock.mockRejectedValue(new DOMException("timeout", "TimeoutError"));
    await expect(envoyerAvecBoutons({ texte: "x" })).resolves.toEqual({
      ok: false,
      raison: "erreur_reseau",
    });
    await expect(editerMessage({ messageId: 1, texte: "x" })).resolves.toMatchObject({ ok: false });
    await expect(repondreAuClic({ callbackQueryId: "a" })).resolves.toMatchObject({ ok: false });
  });

  it("réponse HTTP en erreur : ok:false, Sentry sans texte ni jeton", async () => {
    fetchMock.mockImplementation(
      async () =>
        new Response(JSON.stringify({ ok: false, description: "Bad Request: Marie Dupont" }), {
          status: 400,
        }),
    );
    const r = await envoyerAvecBoutons({ texte: "Marie Dupont doit 1234 €" });
    expect(r).toEqual({ ok: false, raison: "http_400" });
    expect(captureMessage).toHaveBeenCalledTimes(1);
    const message = String(captureMessage.mock.calls[0]![0]);
    expect(message).not.toContain(JETON);
    expect(message).not.toContain("Dupont");
    expect(message).not.toContain("1234");
  });

  it("réponse illisible : ok:false sans exception", async () => {
    fetchMock.mockImplementation(async () => new Response("<html>", { status: 200 }));
    await expect(envoyerAvecBoutons({ texte: "x" })).resolves.toMatchObject({ ok: false });
  });
});

describe("telegram-interactif : cas limites Telegram", () => {
  it("editMessageText 400 « message is not modified » : ok:true, rien à Sentry", async () => {
    fetchMock.mockImplementation(
      async () =>
        new Response(
          JSON.stringify({ ok: false, description: "Bad Request: message is not modified" }),
          { status: 400 },
        ),
    );
    await expect(editerMessage({ messageId: 1, texte: "x" })).resolves.toEqual({ ok: true });
    expect(captureMessage).not.toHaveBeenCalled();
  });

  it("un autre 400 d'édition reste un échec signalé", async () => {
    fetchMock.mockImplementation(
      async () =>
        new Response(JSON.stringify({ ok: false, description: "autre" }), { status: 400 }),
    );
    await expect(editerMessage({ messageId: 1, texte: "x" })).resolves.toMatchObject({
      ok: false,
    });
    expect(captureMessage).toHaveBeenCalledTimes(1);
  });

  it("HTTP 429 : limite_debit avec retryAfter", async () => {
    fetchMock.mockImplementation(
      async () =>
        new Response(
          JSON.stringify({
            ok: false,
            description: "Too Many Requests",
            parameters: { retry_after: 7 },
          }),
          { status: 429 },
        ),
    );
    await expect(envoyerAvecBoutons({ texte: "x" })).resolves.toEqual({
      ok: false,
      raison: "limite_debit",
      retryAfter: 7,
    });
  });

  it("coupe à 4096 caractères complets, sans casser un emoji (3 endroits)", async () => {
    fetchMock.mockImplementation(async () => reponseOk({ message_id: 1 }));
    const long = "😀".repeat(4100);
    await envoyerAvecBoutons({ texte: long });
    await editerMessage({ messageId: 1, texte: long });
    await repondreAuClic({ callbackQueryId: "a", texte: "😀".repeat(250) });
    for (const [i, max] of [
      [0, 4096],
      [1, 4096],
      [2, 200],
    ] as const) {
      const t = String(corpsAppel(i).text);
      expect(Array.from(t)).toHaveLength(max);
      expect(t).toBe("😀".repeat(max));
    }
  });
});

describe("telegram-interactif : édition et réponse au clic", () => {
  it("editerMessage envoie message_id, texte et boutons (vides = retirés)", async () => {
    fetchMock.mockImplementation(async () => reponseOk({ message_id: 42 }));
    const r = await editerMessage({ messageId: 42, texte: "Versé", boutons: [] });
    expect(r.ok).toBe(true);
    expect(String(fetchMock.mock.calls[0]![0])).toContain("/editMessageText");
    const corps = corpsAppel(0);
    expect(corps.message_id).toBe(42);
    expect(corps.chat_id).toBe(SALON);
    expect(corps.reply_markup).toEqual({ inline_keyboard: [] });
  });

  it("editerMessage refuse aussi un callback_data trop long", async () => {
    const r = await editerMessage({
      messageId: 1,
      texte: "x",
      boutons: [[{ texte: "a", callbackData: "z".repeat(70) }]],
    });
    expect(r.raison).toBe("callback_data_trop_long");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("repondreAuClic envoie answerCallbackQuery avec le texte", async () => {
    fetchMock.mockImplementation(async () => reponseOk(true));
    const r = await repondreAuClic({ callbackQueryId: "cb1", texte: "Déjà traité" });
    expect(r.ok).toBe(true);
    expect(String(fetchMock.mock.calls[0]![0])).toContain("/answerCallbackQuery");
    expect(corpsAppel(0)).toMatchObject({ callback_query_id: "cb1", text: "Déjà traité" });
  });
});

describe("telegram-interactif : garde du fichier source", () => {
  const source = readFileSync("src/server/notifications/channels/telegram-interactif.ts", "utf-8");
  const code = source
    .split("\n")
    .filter((l) => !/^\s*(\/\/|\*|\/\*)/.test(l))
    .join("\n");

  it("ne lit jamais le bot principal ni un autre salon", () => {
    // Seul usage permis du bot principal : le REFUSER (jeton identique), jamais s'en servir.
    const sansRefus = code.replace(
      /if \(jeton === lire\("TELEGRAM_BOT_TOKEN"\)\) return undefined;/,
      "",
    );
    expect(sansRefus).not.toMatch(/TELEGRAM_BOT_TOKEN/);
    expect(code).not.toMatch(/TELEGRAM_CHAT_ID\b(?!_PAIEMENTS)/);
    expect(code).not.toMatch(/resolveTelegramTarget|sendTelegram/);
  });

  it("Sentry ne reçoit que méthode + code, jamais texte ni jeton (test de comportement)", async () => {
    fetchMock.mockImplementation(
      async () =>
        new Response(JSON.stringify({ ok: false, description: `Marie Dupont ${JETON}` }), {
          status: 403,
        }),
    );
    await envoyerAvecBoutons({ texte: "Marie Dupont 1234 €" });
    fetchMock.mockImplementation(async () => new Response(JSON.stringify({ ok: false })));
    await editerMessage({ messageId: 1, texte: "Marie Dupont" });
    fetchMock.mockRejectedValue(new DOMException("Marie Dupont", "TimeoutError"));
    await repondreAuClic({ callbackQueryId: "a", texte: "Marie Dupont" });
    expect(captureMessage).toHaveBeenCalledTimes(3);
    for (const [msg] of captureMessage.mock.calls) {
      const m = /^\[notif:telegram-interactif\] \w+ : (.*)$/.exec(String(msg));
      expect(m, String(msg)).not.toBeNull();
      expect(m![1]).toMatch(/^(HTTP \d{3}|réponse ok=false|erreur \w+)$/);
      expect(String(msg)).not.toMatch(/Dupont|1234|JETON/);
    }
  });
});

describe("correctifs F4 (jeton distinct, clic périmé)", () => {
  it("refuse un jeton identique à celui du bot principal : aucun appel", async () => {
    vi.stubEnv("TELEGRAM_BOT_TOKEN", JETON);
    expect(await envoyerAvecBoutons({ texte: "x" })).toEqual({
      ok: false,
      raison: "non_configure",
    });
    expect(await repondreAuClic({ callbackQueryId: "a" })).toMatchObject({ ok: false });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("answerCallbackQuery 400 « query is too old » : pas de Sentry", async () => {
    fetchMock.mockResolvedValue(
      new Response(
        JSON.stringify({
          ok: false,
          description: "Bad Request: query is too old and response timeout expired",
        }),
        { status: 400 },
      ),
    );
    const r = await repondreAuClic({ callbackQueryId: "a" });
    expect(r).toEqual({ ok: false, raison: "clic_trop_ancien" });
    expect(captureMessage).not.toHaveBeenCalled();
  });

  it("answerCallbackQuery 400 autre : Sentry comme avant", async () => {
    fetchMock.mockResolvedValue(
      new Response(JSON.stringify({ ok: false, description: "autre" }), { status: 400 }),
    );
    await repondreAuClic({ callbackQueryId: "a" });
    expect(captureMessage).toHaveBeenCalledTimes(1);
  });

  it("le script refuse un jeton identique et se lance après la route", () => {
    const src = readFileSync("scripts/telegram-paiements-webhook.ts", "utf8");
    expect(src).toContain("identique au jeton du bot principal");
    expect(src).toContain("APRÈS la mise en ligne de la route /api/telegram/paiements");
  });
});
