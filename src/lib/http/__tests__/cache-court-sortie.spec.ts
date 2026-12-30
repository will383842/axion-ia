// @vitest-environment node

/** Vrai serveur `node:http` : le cache court de /fr/appel ne sort que sur une page (200 HTML). */
import { readFileSync } from "node:fs";
import { createServer, ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";
import { afterEach, describe, expect, it } from "vitest";
import {
  CACHE_COURT_APPEL,
  creneauxRecemmentIllisibles,
  DUREE_SANS_COPIE_MS,
  signalerCreneauxIllisibles,
} from "../cache-court-appel";
import { reserverLeCacheCourtAuxPages } from "../cache-court-sortie";

const origine = ServerResponse.prototype.writeHead;
afterEach(() => {
  ServerResponse.prototype.writeHead = origine;
  signalerCreneauxIllisibles(0);
});

async function cacheRecu(
  statut: number,
  entete: string,
  type = "text/html; charset=utf-8",
): Promise<string | null> {
  const serveur = createServer((_req, res) => {
    // Comme Next : en-tête posé d'avance, statut ensuite, `writeHead` implicite.
    res.setHeader("Cache-Control", entete);
    res.setHeader("Content-Type", type);
    res.statusCode = statut;
    res.end("x");
  });
  await new Promise<void>((ok) => serveur.listen(0, "127.0.0.1", ok));
  const { port } = serveur.address() as AddressInfo;
  const res = await fetch(`http://127.0.0.1:${port}/`, { redirect: "manual" });
  serveur.close();
  return res.headers.get("cache-control");
}

const ALLUME = { APPEL_CACHE_COURT: "true" };

describe("reserverLeCacheCourtAuxPages", () => {
  it.each([307, 404, 500, 503])("statut %i : le cache court est retiré", async (statut) => {
    reserverLeCacheCourtAuxPages(ALLUME);
    expect(await cacheRecu(statut, CACHE_COURT_APPEL)).toBe("private, no-store");
  });

  it("200 qui n'est pas du HTML (contenu RSC) : le cache court est retiré", async () => {
    reserverLeCacheCourtAuxPages(ALLUME);
    expect(await cacheRecu(200, CACHE_COURT_APPEL, "text/x-component")).toBe("private, no-store");
  });

  it("page 200 en HTML : le cache court reste", async () => {
    reserverLeCacheCourtAuxPages(ALLUME);
    expect(await cacheRecu(200, CACHE_COURT_APPEL)).toBe(CACHE_COURT_APPEL);
  });

  it("autre réponse en erreur : on n'y touche pas", async () => {
    reserverLeCacheCourtAuxPages(ALLUME);
    expect(await cacheRecu(500, "public, max-age=300")).toBe("public, max-age=300");
  });

  it("créneaux illisibles à l'instant : la page sans calendrier n'est pas mise en copie", async () => {
    reserverLeCacheCourtAuxPages(ALLUME);
    signalerCreneauxIllisibles();
    expect(await cacheRecu(200, CACHE_COURT_APPEL)).toBe("private, no-store");
  });

  it("l'échec est oublié après le délai", () => {
    signalerCreneauxIllisibles(1_000);
    expect(creneauxRecemmentIllisibles(1_000 + DUREE_SANS_COPIE_MS - 1)).toBe(true);
    expect(creneauxRecemmentIllisibles(1_000 + DUREE_SANS_COPIE_MS)).toBe(false);
  });

  it("le garde est posé au démarrage du serveur Node, avant tout autre travail", () => {
    const source = readFileSync("src/instrumentation.ts", "utf8");
    const branche = source.indexOf('process.env["NEXT_RUNTIME"] === "nodejs"');
    const appel = source.indexOf("\n    reserverLeCacheCourtAuxPages();");
    expect(branche).toBeGreaterThan(-1);
    expect(appel).toBeGreaterThan(branche);
    expect(appel).toBeLessThan(source.indexOf("await seedQualiopiReferenceDataOnBoot()"));
  });

  it("drapeau éteint : `writeHead` n'est pas remplacé", () => {
    reserverLeCacheCourtAuxPages({});
    expect(ServerResponse.prototype.writeHead).toBe(origine);
  });
});
