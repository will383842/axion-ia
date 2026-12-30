/**
 * Requêtes sortantes : contrôle de toutes les adresses d'un nom, redirections, délai.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const lookup = vi.hoisted(() => vi.fn());
vi.mock("node:dns/promises", () => ({ lookup, default: { lookup } }));

import { ssrfSafeFetch } from "../ssrf-safe-fetch";

const PUBLIQUE = "93.184.216.34";
const requete = vi.fn<(url: string, init?: RequestInit) => Promise<Response>>();

/** Comme le vrai `lookup` : toutes les adresses avec `all: true`, sinon la première. */
function resout(...adresses: string[]) {
  const liste = adresses.map((address) => ({ address, family: address.includes(":") ? 6 : 4 }));
  lookup.mockImplementation(async (_h: string, o?: { all?: boolean }) =>
    o?.all ? liste : liste[0],
  );
}

beforeEach(() => {
  lookup.mockReset();
  requete.mockReset();
  requete.mockImplementation(async () => new Response("ok"));
  vi.stubGlobal("fetch", requete);
});
afterEach(() => vi.unstubAllGlobals());

describe("toutes les adresses d'un nom", () => {
  it.each([
    "10.0.0.5",
    "127.0.0.1",
    "169.254.1.1",
    "203.0.113.7",
    "::1",
    "fd00::1",
    "fe80::1",
    "::ffff:10.0.0.5",
    "::ffff:7f00:1",
    "64:ff9b::a00:5",
    "2002:a00:5::1",
    "2001:db8::1",
    "ff02::1",
    "illisible",
  ])("refuse un nom dont une des adresses est %s", async (adresse) => {
    resout(PUBLIQUE, adresse);
    await expect(ssrfSafeFetch("https://nom.example/")).rejects.toThrow("private/reserved IP");
    expect(requete).not.toHaveBeenCalled();
  });

  it("refuse un nom sans adresse", async () => {
    resout();
    await expect(ssrfSafeFetch("https://nom.example/")).rejects.toThrow("DNS lookup failed");
    expect(requete).not.toHaveBeenCalled();
  });

  it("accepte un nom dont toutes les adresses sont publiques", async () => {
    resout(PUBLIQUE, "192.0.78.9", "2606:4700::1111", "::ffff:8.8.8.8");
    expect((await ssrfSafeFetch("https://nom.example/")).status).toBe(200);
    expect(requete).toHaveBeenCalledTimes(1);
  });
});

describe("redirections", () => {
  beforeEach(() => resout(PUBLIQUE));

  /** Un en-tête arrive octet par octet (latin1). */
  const enTete = (texte: string) => Buffer.from(texte, "utf8").toString("latin1");

  it("suit une adresse avec accents vers la bonne cible", async () => {
    requete.mockResolvedValueOnce(
      new Response(null, { status: 301, headers: { location: enTete("/métiers/été") } }),
    );
    await ssrfSafeFetch("https://nom.example/depart");
    expect(requete.mock.calls[1]?.[0]).toBe("https://nom.example/m%C3%A9tiers/%C3%A9t%C3%A9");
  });

  it("ferme le corps de la réponse de redirection", async () => {
    const redirection = new Response("déplacé", { status: 302, headers: { location: "/a" } });
    const fermer = vi.spyOn(redirection.body!, "cancel");
    requete.mockResolvedValueOnce(redirection);
    await ssrfSafeFetch("https://nom.example/");
    expect(fermer).toHaveBeenCalled();
  });
});

describe("délai de l'appelant", () => {
  it("couvre une résolution qui traîne", async () => {
    lookup.mockImplementation(() => new Promise(() => {}));
    await expect(
      ssrfSafeFetch("https://lent.example/", { signal: AbortSignal.timeout(20) }),
    ).rejects.toMatchObject({ name: "TimeoutError" });
    expect(requete).not.toHaveBeenCalled();
  }, 2000);
});
