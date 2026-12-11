/**
 * `appelerMessagesApi` passe par la MÊME rotation de clés que la génération de texte.
 * Aucun réseau : `fetch` est simulé. Fausses clés volontairement non conformes au format réel.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", () => ({ prisma: {} }));
vi.mock("@/lib/redis", () => ({ redis: {} }));
vi.mock("@/server/notifications", () => ({ notify: vi.fn() }));
vi.mock("../../providers/anthropic-credit-alert", () => ({
  alerterCleAnthropic: vi.fn(async () => undefined),
}));

import { __simulerNouveauProcessusCles } from "../../providers/anthropic";
import { alerterCleAnthropic } from "../../providers/anthropic-credit-alert";
import { FactCheckClaudeError, appelerMessagesApi } from "../claude-search";

const CLE_A = "fausse-cle-test-aaaa";
const CLE_B = "fausse-cle-test-bbbb";
const OK = { content: [], usage: { input_tokens: 1, output_tokens: 1 } };

function http(status: number, corps: unknown): Response {
  return new Response(JSON.stringify(corps), { status });
}
const credit = () =>
  http(400, {
    type: "error",
    error: { type: "invalid_request_error", message: "Your credit balance is too low" },
  });

const ENV = [
  "ANTHROPIC_API_KEY",
  "ANTHROPIC_API_KEY_2",
  "ANTHROPIC_API_KEY_3",
  "ANTHROPIC_KEY_ORDER_CONTENT_GEN",
];

beforeEach(() => {
  for (const n of ENV) delete process.env[n];
  __simulerNouveauProcessusCles();
  vi.spyOn(console, "warn").mockImplementation(() => undefined);
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("appelerMessagesApi : rotation des clés", () => {
  it("clé 1 refusée pour crédit -> clé 2 utilisée, alerte posée", async () => {
    process.env["ANTHROPIC_API_KEY"] = CLE_A;
    process.env["ANTHROPIC_API_KEY_2"] = CLE_B;
    const fetchMock = vi.fn().mockResolvedValueOnce(credit()).mockResolvedValueOnce(http(200, OK));
    vi.stubGlobal("fetch", fetchMock);
    const rep = await appelerMessagesApi({ model: "m" });
    expect(rep).toEqual(OK);
    const cles = fetchMock.mock.calls.map(
      (c) => (c[1] as RequestInit).headers as Record<string, string>,
    );
    expect(cles.map((h) => h["x-api-key"])).toEqual([CLE_A, CLE_B]);
    expect(alerterCleAnthropic).toHaveBeenCalledWith(1, "epuisee");
  });

  it("toutes les clés refusées -> erreur 'appel' sans clé dans le message", async () => {
    process.env["ANTHROPIC_API_KEY"] = CLE_A;
    process.env["ANTHROPIC_API_KEY_2"] = CLE_B;
    vi.stubGlobal(
      "fetch",
      vi.fn().mockImplementation(async () => credit()),
    );
    const err = await appelerMessagesApi({}).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(Error);
    const texte = `${(err as Error).message} ${(err as Error).stack}`;
    expect(texte).not.toContain(CLE_A);
    expect(texte).not.toContain(CLE_B);
    // Une fois enveloppée par le vérificateur, elle devient 'appel' ; ici, jamais 'cle_absente'.
    expect((err as { code?: string }).code).not.toBe("cle_absente");
  });

  it("clé unique refusée -> FactCheckClaudeError 'appel' portant le statut", async () => {
    process.env["ANTHROPIC_API_KEY"] = CLE_A;
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(credit()));
    const err = (await appelerMessagesApi({}).catch((e: unknown) => e)) as FactCheckClaudeError;
    expect(err).toBeInstanceOf(FactCheckClaudeError);
    expect(err.code).toBe("appel");
    expect((err as unknown as { status: number }).status).toBe(400);
    expect(err.message).toContain("credit balance is too low");
  });

  it("aucune clé -> 'cle_absente', aucun appel réseau", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const err = (await appelerMessagesApi({}).catch((e: unknown) => e)) as FactCheckClaudeError;
    expect(err).toBeInstanceOf(FactCheckClaudeError);
    expect(err.code).toBe("cle_absente");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("clé de build (stub.invalid) -> 'cle_absente'", async () => {
    process.env["ANTHROPIC_API_KEY"] = "stub.invalid";
    vi.stubGlobal("fetch", vi.fn());
    const err = (await appelerMessagesApi({}).catch((e: unknown) => e)) as FactCheckClaudeError;
    expect(err.code).toBe("cle_absente");
  });
});
