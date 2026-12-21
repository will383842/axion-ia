import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  EN_TETE_ORGANISATION,
  organisationEstCompteA,
  trouverCleCompteA,
  viderMemoireCompteA,
} from "../cle-compte-a";

const PREFIXE = "aaaaaaaa-1111";
const ENV = {
  ANTHROPIC_API_KEY: "cle-un",
  ANTHROPIC_API_KEY_2: "cle-deux",
  ANTHROPIC_API_KEY_3: "cle-trois",
  ANTHROPIC_ORG_COMPTE_A: PREFIXE,
};

function faux(orgParCle: Record<string, string | null>, statut = 200) {
  return vi.fn(async (_url: unknown, init?: { headers?: Record<string, string> }) => {
    const cle = init?.headers?.["x-api-key"] ?? "";
    const org = orgParCle[cle];
    const h = new Headers();
    if (org) h.set(EN_TETE_ORGANISATION, org);
    return new Response("{}", { status: statut, headers: h });
  }) as unknown as typeof fetch;
}

beforeEach(() => viderMemoireCompteA());

describe("trouverCleCompteA", () => {
  it("A en position 2 : elle est choisie", async () => {
    const f = faux({
      "cle-un": "bbbbbbbb-2222",
      "cle-deux": `${PREFIXE}-complet`,
      "cle-trois": "cccc",
    });
    const r = await trouverCleCompteA({ env: ENV, fetch: f });
    expect(r).toEqual({ ok: true, index: 2, cle: "cle-deux" });
  });
  it("sonde uniquement GET /v1/models, jamais /v1/messages", async () => {
    const f = faux({ "cle-un": `${PREFIXE}-x` });
    await trouverCleCompteA({ env: ENV, fetch: f });
    const appels = (f as unknown as ReturnType<typeof vi.fn>).mock.calls;
    expect(appels.length).toBeGreaterThan(0);
    for (const [url, init] of appels) {
      expect(String(url)).toContain("/v1/models");
      expect(String(url)).not.toContain("/v1/messages");
      expect((init as { method?: string }).method).toBe("GET");
    }
  });
  it("aucune concordance : refus, aucun appel /v1/messages", async () => {
    const f = faux({ "cle-un": "bbbbbbbb", "cle-deux": "cccccccc", "cle-trois": "dddddddd" });
    expect(await trouverCleCompteA({ env: ENV, fetch: f })).toEqual({
      ok: false,
      motif: "compte_a_introuvable",
    });
    for (const [url] of (f as unknown as ReturnType<typeof vi.fn>).mock.calls) {
      expect(String(url)).not.toContain("/v1/messages");
    }
  });
  it("en-tête absent ou clé refusée : refus", async () => {
    expect(
      await trouverCleCompteA({
        env: ENV,
        fetch: faux({ "cle-un": null, "cle-deux": null, "cle-trois": null }),
      }),
    ).toEqual({ ok: false, motif: "compte_a_introuvable" });
    viderMemoireCompteA();
    expect(
      await trouverCleCompteA({ env: ENV, fetch: faux({ "cle-un": `${PREFIXE}-x` }, 401) }),
    ).toEqual({ ok: false, motif: "compte_a_introuvable" });
  });
  it("variable absente ou préfixe trop court : aucun appel", async () => {
    for (const v of [undefined, "", "abc1234"]) {
      const f = faux({});
      const r = await trouverCleCompteA({ env: { ...ENV, ANTHROPIC_ORG_COMPTE_A: v }, fetch: f });
      expect(r).toEqual({ ok: false, motif: "compte_a_non_configure" });
      expect(f).not.toHaveBeenCalled();
    }
  });
  it("panne réseau sur une clé : on passe à la suivante", async () => {
    const f = vi.fn(async (_u: unknown, init?: { headers?: Record<string, string> }) => {
      if (init?.headers?.["x-api-key"] === "cle-un") throw new Error("réseau");
      const h = new Headers({ [EN_TETE_ORGANISATION]: `${PREFIXE}-x` });
      return new Response("{}", { status: 200, headers: h });
    }) as unknown as typeof fetch;
    const r = await trouverCleCompteA({ env: ENV, fetch: f });
    expect(r).toMatchObject({ ok: true, index: 2 });
  });
  it("mémorise l'index 10 min, puis sonde à nouveau", async () => {
    let t = 1_000_000;
    const f = faux({ "cle-un": "bbbbbbbb", "cle-deux": `${PREFIXE}-x` });
    const deps = { env: ENV, fetch: f, maintenant: () => t };
    await trouverCleCompteA(deps);
    const n = (f as unknown as ReturnType<typeof vi.fn>).mock.calls.length;
    t += 5 * 60 * 1000;
    expect(await trouverCleCompteA(deps)).toMatchObject({ ok: true, index: 2 });
    expect((f as unknown as ReturnType<typeof vi.fn>).mock.calls.length).toBe(n);
    t += 6 * 60 * 1000;
    await trouverCleCompteA(deps);
    expect((f as unknown as ReturnType<typeof vi.fn>).mock.calls.length).toBeGreaterThan(n);
  });
  it("ne journalise jamais la clé ni l'identifiant", async () => {
    const espions = [
      vi.spyOn(console, "log"),
      vi.spyOn(console, "warn"),
      vi.spyOn(console, "error"),
    ];
    await trouverCleCompteA({ env: ENV, fetch: faux({ "cle-deux": `${PREFIXE}-x` }) });
    for (const e of espions) {
      expect(JSON.stringify(e.mock.calls)).not.toMatch(/cle-deux|aaaaaaaa/);
      e.mockRestore();
    }
  });
});

describe("organisationEstCompteA", () => {
  it("compare au préfixe, refuse l'absence", () => {
    expect(organisationEstCompteA(`${PREFIXE}-x`, ENV)).toBe(true);
    expect(organisationEstCompteA("autre", ENV)).toBe(false);
    expect(organisationEstCompteA(null, ENV)).toBe(false);
    expect(organisationEstCompteA(`${PREFIXE}-x`, {})).toBe(false);
  });
});
