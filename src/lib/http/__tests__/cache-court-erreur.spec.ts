// @vitest-environment node

/** Vrai serveur `node:http` : une 5xx ne sort jamais avec le cache court de /fr/appel. */
import { createServer, ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";
import { afterEach, describe, expect, it } from "vitest";
import { CACHE_COURT_APPEL } from "../cache-court-appel";
import { proteger5xxDuCacheCourt } from "../cache-court-erreur";

const origine = ServerResponse.prototype.writeHead;
afterEach(() => {
  ServerResponse.prototype.writeHead = origine;
});

async function cacheRecu(statut: number, entete: string): Promise<string | null> {
  const serveur = createServer((_req, res) => {
    // Comme Next : en-tête posé d'avance, statut ensuite, `writeHead` implicite.
    res.setHeader("Cache-Control", entete);
    res.statusCode = statut;
    res.end("x");
  });
  await new Promise<void>((ok) => serveur.listen(0, "127.0.0.1", ok));
  const { port } = serveur.address() as AddressInfo;
  const res = await fetch(`http://127.0.0.1:${port}/`);
  serveur.close();
  return res.headers.get("cache-control");
}

describe("proteger5xxDuCacheCourt", () => {
  it.each([500, 503])("statut %i : le cache court est retiré", async (statut) => {
    proteger5xxDuCacheCourt({ APPEL_CACHE_COURT: "true" });
    expect(await cacheRecu(statut, CACHE_COURT_APPEL)).toBe("private, no-store");
  });

  it("statut 200 : le cache court reste", async () => {
    proteger5xxDuCacheCourt({ APPEL_CACHE_COURT: "true" });
    expect(await cacheRecu(200, CACHE_COURT_APPEL)).toBe(CACHE_COURT_APPEL);
  });

  it("5xx d'une autre réponse : on n'y touche pas", async () => {
    proteger5xxDuCacheCourt({ APPEL_CACHE_COURT: "true" });
    expect(await cacheRecu(500, "public, max-age=300")).toBe("public, max-age=300");
  });

  it("drapeau éteint : `writeHead` n'est pas remplacé", () => {
    proteger5xxDuCacheCourt({});
    expect(ServerResponse.prototype.writeHead).toBe(origine);
  });
});
