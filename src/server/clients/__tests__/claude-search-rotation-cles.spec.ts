/**
 * claude-search (fact-check / recherche) : bascule de clé Anthropic 1 -> 2 -> 3.
 * Preuve : clé 1 sans crédit (400) -> succès avec la clé 2 ; un 429 ne fait PAS tourner.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const etat = vi.hoisted(() => ({ marques: new Map<string, string>() }));

vi.mock("@/lib/redis", () => ({
  redis: {
    mget: async (...cles: string[]) => cles.map((c) => etat.marques.get(c) ?? null),
    set: async (cle: string, valeur: string) => {
      etat.marques.set(cle, valeur);
      return "OK";
    },
  },
}));
vi.mock("@/server/content-gen/providers/anthropic-credit-alert", () => ({
  alerterCleAnthropic: vi.fn().mockResolvedValue(true),
}));

import { claudeSearch, ClaudeSearchError } from "../claude-search";

const CLE_1 = "cle-test-un";
const CLE_2 = "cle-test-deux";
const CLE_3 = "cle-test-trois";

function reponseOk() {
  return new Response(
    JSON.stringify({
      content: [{ type: "text", text: "Source https://www.exemple.fr/a" }],
      model: "claude-sonnet-4-6",
      usage: { input_tokens: 10, output_tokens: 5 },
    }),
    { status: 200 },
  );
}

function reponseErreur(statut: number, message: string) {
  return new Response(JSON.stringify({ error: { message } }), { status: statut });
}

function cleUtilisee(appel: unknown[]): string {
  const init = appel[1] as { headers: Record<string, string> };
  return init.headers["x-api-key"]!;
}

describe("claudeSearch : bascule de clé", () => {
  const fetchMock = vi.fn();
  let journal: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    etat.marques.clear();
    fetchMock.mockReset();
    journal = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    vi.stubGlobal("fetch", fetchMock);
    vi.stubEnv("ANTHROPIC_API_KEY", CLE_1);
    vi.stubEnv("ANTHROPIC_API_KEY_2", CLE_2);
    vi.stubEnv("ANTHROPIC_API_KEY_3", CLE_3);
    vi.stubEnv("ANTHROPIC_KEY_ORDER_CONTENT_GEN", "");
  });
  afterEach(() => {
    journal.mockRestore();
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("clé 1 : « credit balance is too low » (400) -> l'appel réussit avec la clé 2", async () => {
    fetchMock
      .mockResolvedValueOnce(reponseErreur(400, "Your credit balance is too low to access the API"))
      .mockResolvedValueOnce(reponseOk());

    const r = await claudeSearch({ query: "q" });

    expect(r.urls).toEqual(["https://www.exemple.fr/a"]);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(cleUtilisee(fetchMock.mock.calls[0]!)).toBe(CLE_1);
    expect(cleUtilisee(fetchMock.mock.calls[1]!)).toBe(CLE_2);
    // Aucune valeur de clé dans le journal.
    const texte = JSON.stringify(journal.mock.calls);
    for (const cle of [CLE_1, CLE_2, CLE_3]) expect(texte).not.toContain(cle);
  });

  it("un 429 ne fait PAS tourner : erreur relancée avec son statut, une seule clé essayée", async () => {
    fetchMock.mockResolvedValue(reponseErreur(429, "rate limit"));

    const erreur = await claudeSearch({ query: "q" }).catch((e: unknown) => e);

    expect(erreur).toBeInstanceOf(ClaudeSearchError);
    expect((erreur as ClaudeSearchError).status).toBe(429);
    expect((erreur as ClaudeSearchError).retryable).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(cleUtilisee(fetchMock.mock.calls[0]!)).toBe(CLE_1);
  });

  it("toutes les clés sans crédit : ClaudeSearchError 402, non rejouable", async () => {
    fetchMock.mockImplementation(async () =>
      reponseErreur(400, "Your credit balance is too low to access the API"),
    );

    const erreur = await claudeSearch({ query: "q" }).catch((e: unknown) => e);

    expect(erreur).toBeInstanceOf(ClaudeSearchError);
    expect((erreur as ClaudeSearchError).status).toBe(402);
    expect((erreur as ClaudeSearchError).retryable).toBe(false);
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it("toutes les clés refusées (401) : ClaudeSearchError 401, non rejouable", async () => {
    fetchMock.mockImplementation(async () => reponseErreur(401, "invalid x-api-key"));

    const erreur = await claudeSearch({ query: "q" }).catch((e: unknown) => e);

    expect(erreur).toBeInstanceOf(ClaudeSearchError);
    expect((erreur as ClaudeSearchError).status).toBe(401);
    expect((erreur as ClaudeSearchError).retryable).toBe(false);
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it("seules les clés 2 et 3 présentes : la clé 2 est utilisée", async () => {
    vi.stubEnv("ANTHROPIC_API_KEY", "");
    fetchMock.mockResolvedValueOnce(reponseOk());

    await claudeSearch({ query: "q" });

    expect(cleUtilisee(fetchMock.mock.calls[0]!)).toBe(CLE_2);
  });

  it("clé de build (stub.invalid) : indisponible, aucun appel réseau", async () => {
    vi.stubEnv("ANTHROPIC_API_KEY", "stub.invalid");
    vi.stubEnv("ANTHROPIC_API_KEY_2", "");
    vi.stubEnv("ANTHROPIC_API_KEY_3", "");

    const erreur = await claudeSearch({ query: "q" }).catch((e: unknown) => e);

    expect((erreur as ClaudeSearchError).status).toBe(503);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
