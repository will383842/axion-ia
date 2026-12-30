// Fiche 4 (#2464) : la requête HTTP réellement produite par la bibliothèque porte `If-Match`.
// Vrai SDK, seul le transport est remplacé : aucune connexion.
import { Readable } from "node:stream";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const transport = vi.hoisted(() => ({
  statut: 200,
  requetes: [] as Array<{ method: string; headers: Record<string, string> }>,
}));

vi.mock("@aws-sdk/client-s3", async (original) => {
  const reel = await original<typeof import("@aws-sdk/client-s3")>();
  class S3Client extends reel.S3Client {
    constructor(config: ConstructorParameters<typeof reel.S3Client>[0]) {
      super({
        ...config,
        maxAttempts: 1,
        requestHandler: {
          handle: async (requete: { method: string; headers: Record<string, string> }) => {
            transport.requetes.push(requete);
            const corps =
              transport.statut === 200
                ? ""
                : "<Error><Code>PreconditionFailed</Code><Message>x</Message></Error>";
            return {
              response: {
                statusCode: transport.statut,
                headers: { etag: '"neuf"' },
                body: Readable.from([Buffer.from(corps)]),
              },
            };
          },
        } as never,
      });
    }
  }
  return { ...reel, S3Client };
});

import { remplacerObjetR2SiInchange } from "@/lib/r2-storage";

const NOMS = ["R2_ACCOUNT_ID", "R2_ACCESS_KEY_ID", "R2_SECRET_ACCESS_KEY", "R2_BUCKET_NAME"];
const avant = NOMS.map((n) => process.env[n]);
beforeAll(() => NOMS.forEach((n) => (process.env[n] = "fictif")));
afterAll(() =>
  NOMS.forEach((n, i) =>
    avant[i] === undefined ? delete process.env[n] : (process.env[n] = avant[i]),
  ),
);
beforeEach(() => {
  transport.statut = 200;
  transport.requetes.length = 0;
});

const ecrire = (etag = '"abc"') =>
  remplacerObjetR2SiInchange("a/b.pdf", Buffer.from("octets"), etag, "application/octet-stream");

describe("remplacerObjetR2SiInchange", () => {
  it("envoie un PUT avec If-Match égal à l'etag, guillemets compris", async () => {
    expect(await ecrire()).toBe(true);
    expect(transport.requetes[0]?.method).toBe("PUT");
    expect(transport.requetes[0]?.headers["if-match"]).toBe('"abc"');
  });

  it.each([412, 404])("rend false sur %i", async (statut) => {
    transport.statut = statut;
    expect(await ecrire()).toBe(false);
  });

  it("laisse remonter une panne", async () => {
    transport.statut = 500;
    await expect(ecrire()).rejects.toThrow();
  });

  it("refuse un etag vide : jamais d'écriture sans condition", async () => {
    await expect(ecrire("")).rejects.toThrow();
    expect(transport.requetes).toEqual([]);
  });
});
