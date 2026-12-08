// C9e (L5) : UN seul appel `query` de Plausible ; les anciens appelants (visites d'une page, visites
// des IA) passent par lui et gardent leurs comportements.
import { describe, expect, it, vi } from "vitest";
import { lireVisitesPage } from "@/server/equipe/chiffres/plausible-page";
import { configPlausible, ErreurHttpPlausible, interrogerPlausible } from "../plausible";

const ENV = { PLAUSIBLE_API_KEY: "k", PLAUSIBLE_SITE_ID: "axion-ia.com" };
const rep = (corps: unknown, status = 200) =>
  vi.fn().mockResolvedValue({ ok: status < 400, status, json: async () => corps });

describe("plausible : primitive partagée", () => {
  it("configuration absente ⇒ null (indisponible, jamais zéro)", () => {
    expect(configPlausible({})).toBeNull();
    expect(configPlausible({ PLAUSIBLE_API_KEY: "k" })).toBeNull();
  });
  it("adresse par défaut, barre finale retirée", () => {
    expect(configPlausible(ENV)?.api).toBe("https://plausible.axion-ia.com");
    expect(
      configPlausible({ ...ENV, NEXT_PUBLIC_PLAUSIBLE_API_URL: "https://p.test//" })?.api,
    ).toBe("https://p.test");
  });
  it("POST sur /api/v2/query, clé en porteur, jamais mise en cache", async () => {
    const appel = rep({ results: [1] });
    await interrogerPlausible(configPlausible(ENV)!, { a: 1 }, { appel });
    const [url, init] = appel.mock.calls[0]!;
    expect(url).toBe("https://plausible.axion-ia.com/api/v2/query");
    expect(init).toMatchObject({
      method: "POST",
      cache: "no-store",
      headers: { authorization: "Bearer k" },
    });
  });
  it("statut HTTP gardé sans la clé ni le corps (404 = API v2 absente)", async () => {
    const err = await interrogerPlausible(configPlausible(ENV)!, {}, { appel: rep({}, 404) }).catch(
      (e: unknown) => e,
    );
    expect(err).toBeInstanceOf(ErreurHttpPlausible);
    expect((err as ErreurHttpPlausible).statut).toBe(404);
    expect((err as Error).message).toBe("http_404");
  });
});

describe("visites d'une page : mêmes nombres qu'avant", () => {
  it("lit visiteurs et visites", async () => {
    const r = await lireVisitesPage("/fr/a", ENV, rep({ results: [{ metrics: [12, 15] }] }));
    expect(r).toEqual({ statut: "ok", visiteurs: 12, visites: 15 });
  });
  it("aucune ligne = zéro visite réel ; réponse sans `results` = indisponible ; HTTP en erreur = indisponible", async () => {
    expect(await lireVisitesPage("/fr/a", ENV, rep({ results: [] }))).toEqual({
      statut: "ok",
      visiteurs: 0,
      visites: 0,
    });
    expect(await lireVisitesPage("/fr/a", ENV, rep({}))).toEqual({ statut: "indisponible" });
    expect(await lireVisitesPage("/fr/a", ENV, rep({}, 500))).toEqual({ statut: "indisponible" });
    expect(await lireVisitesPage("/fr/a", {})).toEqual({ statut: "indisponible" });
  });
});
