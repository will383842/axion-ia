/**
 * Aucune clé ni corps de réponse dans un message d'erreur. Valeur FICTIVE, avec un saut de ligne au
 * milieu : Node recopie alors la valeur entière dans son erreur d'en-tête.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", () => ({ prisma: {} }));
vi.mock("@/lib/redis", () => ({ redis: { mget: async () => [], set: async () => "OK" } }));
vi.mock("@/server/notifications", () => ({ notify: vi.fn() }));

import { appelerMessagesApi, verifierAffirmationsAvecClaude } from "../../clients/claude-search";
import { mapAnthropicError } from "../anthropic";

const DEBUT = "sk-ant-FICTIF0000";
const FIN = "SUITEFICTIVE1111";
const VALEUR = `${DEBUT}\n${FIN}`;

const erreurDe = async (p: Promise<unknown>): Promise<Error> => {
  try {
    await p;
  } catch (e) {
    return e as Error;
  }
  throw new Error("aurait dû échouer");
};
const verifier = () =>
  erreurDe(
    verifierAffirmationsAvecClaude(
      { jobId: "j", contentType: "blog_article", affirmations: ["Le taux est de 12 %."] },
      {
        reserver: async () =>
          ({
            model: "m",
            reservation: { id: "L1", cumulJourUsd: 0, cumulMoisBlogUsd: 0 },
            coutReserveUsd: 1.2,
          }) as never,
        solder: async () => undefined,
      },
    ),
  );

beforeEach(() => {
  vi.stubEnv("ANTHROPIC_API_KEY", VALEUR);
  vi.stubEnv("ANTHROPIC_API_KEY_2", "");
  vi.stubEnv("ANTHROPIC_API_KEY_3", "");
  vi.spyOn(console, "warn").mockImplementation(() => {});
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("clé mal saisie : jamais dans le message", () => {
  it.each([undefined, "true"])("recherche web, vraie erreur d'en-tête (réglage %s)", async (v) => {
    vi.stubEnv("CONTENU_PLAFOND_VERIFICATION_V1", v);
    // La vraie erreur de Node, sans réseau : la construction de la requête échoue avant tout envoi.
    vi.stubGlobal("fetch", async (url: string, init: RequestInit) => new Request(url, init));
    const brute = await erreurDe(appelerMessagesApi({}));
    expect(brute.message).toContain(FIN); // le défaut existe bien à la source
    const e = await verifier();
    for (const texte of [e.message, e.stack ?? ""]) {
      expect(texte).not.toContain(DEBUT);
      expect(texte).not.toContain(FIN);
    }
    expect(e.message).toContain("[clé masquée]");
  });

  it("texte via le fournisseur : message et pile masqués", () => {
    const e = mapAnthropicError(new TypeError(`Headers.append: "${VALEUR}" is invalid`));
    for (const texte of [e.message, e.stack ?? ""]) {
      expect(texte).not.toContain(DEBUT);
      expect(texte).not.toContain(FIN);
    }
  });
});

describe("réponse illisible : le corps n'est pas recopié", () => {
  const CORPS = "CORPS-FICTIF<html>";

  it("recherche web : réponse 200 qui n'est pas du JSON", async () => {
    vi.stubEnv("ANTHROPIC_API_KEY", "cle-fictive-de-test");
    vi.stubGlobal("fetch", async () => new Response(CORPS, { status: 200 }));
    const e = await verifier();
    expect(e.message).toContain("réponse illisible");
    expect(e.message).not.toContain("CORPS");
  });

  it("texte via le fournisseur : l'erreur de l'analyseur n'est pas reprise", () => {
    let brute: unknown;
    try {
      JSON.parse(CORPS);
    } catch (e) {
      brute = e;
    }
    expect((brute as Error).message).toContain("CORPS");
    expect(mapAnthropicError(brute).message).toBe("Anthropic : réponse illisible");
  });
});
