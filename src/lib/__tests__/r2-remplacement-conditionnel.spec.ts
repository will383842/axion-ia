// Fiche 4 (#2464) : la requête HTTP réellement produite par la bibliothèque porte `If-Match`.
// Vrai SDK, seul le transport est remplacé : aucune connexion.
import { Readable } from "node:stream";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const transport = vi.hoisted(() => ({
  statut: 200,
  /** Corps rendu avec un 200 (XML d'une liste). */
  reponse: "",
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
                ? transport.reponse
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

import { listerObjetsR2, remplacerObjetR2SiInchange } from "@/lib/r2-storage";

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
  transport.reponse = "";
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

describe("listerObjetsR2 : une liste tronquée n'est jamais prise pour complète", () => {
  const page = (suite: string) =>
    `<?xml version="1.0"?><ListBucketResult><IsTruncated>true</IsTruncated>${suite}<Contents><Key>a/1</Key><Size>3</Size></Contents></ListBucketResult>`;

  it("tronquée sans jeton de suite : erreur", async () => {
    transport.reponse = page("");
    await expect(listerObjetsR2("a/")).rejects.toThrow(/tronquée/);
  });

  it("tronquée avec jeton : le jeton est rendu", async () => {
    transport.reponse = page("<NextContinuationToken>t2</NextContinuationToken>");
    expect((await listerObjetsR2("a/")).suite).toBe("t2");
  });
});
