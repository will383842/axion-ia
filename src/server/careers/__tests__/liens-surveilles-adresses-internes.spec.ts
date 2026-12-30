/**
 * La lecture par défaut des liens ne joint que des adresses publiques, redirections comprises.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const appels = vi.hoisted(() => [] as string[]);

vi.mock("node:dns/promises", () => {
  const lookup = async (hote: string, o?: { all?: boolean }) => {
    const adresse = {
      address: hote === "interne.example" ? "10.0.0.5" : "93.184.216.34",
      family: 4,
    };
    return o?.all ? [adresse] : adresse;
  };
  return { lookup, default: { lookup } };
});
vi.mock("@/lib/prisma", () => ({ prisma: {} }));

import { etatDuLien } from "../liens-surveilles";

const REDIRECTIONS: Record<string, string> = {
  "https://public.example/vers-interne": "http://interne.example/x",
  "https://public.example/vers-public": "https://autre.example/ok",
};

/** Faux `fetch` : suit lui-même les redirections quand on le lui demande, comme le vrai. */
async function fauxFetch(url: string, init?: RequestInit): Promise<Response> {
  appels.push(url);
  const cible = REDIRECTIONS[url];
  if (!cible) return new Response("ok", { status: 200 });
  if (init?.redirect === "follow") return fauxFetch(cible, init);
  return new Response(null, { status: 302, headers: { location: cible } });
}

beforeEach(() => {
  appels.length = 0;
  vi.stubGlobal("fetch", vi.fn(fauxFetch));
});
afterEach(() => vi.unstubAllGlobals());

describe("liens surveillés : adresses internes", () => {
  it("n'appelle pas une adresse interne", async () => {
    const r = await etatDuLien("http://interne.example/x");
    expect(appels).toEqual([]);
    expect(r.statut).toBeNull();
  });

  it("ne suit pas une redirection vers une adresse interne", async () => {
    const r = await etatDuLien("https://public.example/vers-interne");
    expect(appels).toEqual(["https://public.example/vers-interne"]);
    expect(r.statut).toBeNull();
  });

  it("garde le résultat d'un lien public, redirigé ou non", async () => {
    expect((await etatDuLien("https://public.example/page")).statut).toBe(200);
    expect((await etatDuLien("https://public.example/vers-public")).statut).toBe(200);
  });
});
