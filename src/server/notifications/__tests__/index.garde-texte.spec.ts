// Message Telegram découpé : le masquage se fait AVANT la découpe (valeur fictive).

import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

import { notify, flushPendingDispatches } from "../index";
import {
  __reinitialiserPourTests as reinitialiserEnfileur,
  poserChargeurEnfileurEmail,
} from "../enfileur-email";

const sentry = vi.hoisted(() => vi.fn());
vi.mock("@sentry/nextjs", () => ({
  captureMessage: (...a: unknown[]) => sentry(...a),
  addBreadcrumb: vi.fn(),
}));
vi.mock("@/lib/redis", () => ({
  redis: {
    set: vi.fn(async () => "OK"),
    del: vi.fn(async () => 1),
    incr: vi.fn(async () => 1),
    expire: vi.fn(async () => 1),
  },
}));

const fetchMock = vi.fn();
const originalFetch = globalThis.fetch;
const saved = { ...process.env };

const CHIFFRE = `enc:v1:${"ab".repeat(12)}:${"cd".repeat(3000)}:${"ef".repeat(16)}`;

beforeEach(() => {
  reinitialiserEnfileur();
  poserChargeurEnfileurEmail(async () => vi.fn(async () => ({ enqueued: true })) as never);
  sentry.mockClear();
  fetchMock.mockReset().mockImplementation(async () => new Response('{"ok":true}'));
  globalThis.fetch = fetchMock as unknown as typeof fetch;
  for (const k of Object.keys(process.env)) if (k.startsWith("TELEGRAM_")) delete process.env[k];
  process.env.TELEGRAM_BOT_TOKEN = "bot-principal";
  process.env.TELEGRAM_CHAT_ID_MESSAGES = "-messages";
  process.env.TELEGRAM_CHAT_ID_CLIENTS = "-clients";
  process.env.REDIS_URL = "redis://localhost:6381";
});

afterEach(async () => {
  reinitialiserEnfileur();
  await flushPendingDispatches();
  globalThis.fetch = originalFetch;
  process.env = { ...saved };
});

describe("notify : message de détail découpé", () => {
  it("valeur chiffrée plus longue qu'un morceau : masquée partout, un seul signalement", async () => {
    await notify({
      category: "CONTACT_FORM_SUBMITTED",
      payload: {
        submissionId: "sub_1",
        contactName: "Camille Exemple",
        contactEmail: "camille@exemple.fr",
        formType: "formation",
        message: `Avant ${CHIFFRE} après`,
        submittedAt: "2026-10-15T12:30:00.000Z",
        locale: "fr",
      },
    } as never);
    await flushPendingDispatches();

    const textes = fetchMock.mock.calls.map((c) =>
      String((JSON.parse((c[1] as { body: string }).body) as { text: string }).text),
    );
    expect(textes.length).toBeGreaterThan(0);
    expect(fetchMock.mock.calls.some((c) => String(c[1].body).includes('"-clients"'))).toBe(true);
    const tout = textes.join("\n");
    expect(tout).toContain("non communiqué");
    expect(tout).not.toMatch(/enc:v1|cdcdcdcd|efefefef/);
    const signalements = sentry.mock.calls.filter((c) => String(c[0]).includes("garde-texte"));
    expect(signalements).toHaveLength(1);
    expect(JSON.stringify(sentry.mock.calls)).not.toContain("cdcd");
  });
});
