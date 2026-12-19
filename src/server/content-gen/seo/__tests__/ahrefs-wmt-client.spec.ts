import { describe, expect, it, vi } from "vitest";
import {
  ahrefsLireLiensCasses,
  ahrefsLireLiensEntrants,
  ahrefsLireSante,
} from "../ahrefs-wmt-client";

const reponse = (corps: unknown, status = 200) =>
  ({ ok: status < 400, status, json: async () => corps }) as unknown as Response;

describe("ahrefs-wmt-client", () => {
  it("jeton absent : aucun appel réseau, raison jeton_absent, sans lever", async () => {
    const fetchImpl = vi.fn();
    const r = await ahrefsLireLiensEntrants({ jeton: undefined, fetchImpl });
    expect(r).toEqual({ ok: false, raison: "jeton_absent" });
    expect(await ahrefsLireSante({ jeton: "", fetchImpl })).toEqual({
      ok: false,
      raison: "jeton_absent",
    });
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("liens entrants : envoie le jeton en Bearer et filtre les lignes invalides", async () => {
    const fetchImpl = vi.fn(async () =>
      reponse({
        backlinks: [
          { url_from: "https://src.test/p1", url_to: "https://exemple.test/a" },
          { url_from: 12, url_to: "https://exemple.test/b" },
        ],
      }),
    );
    const r = await ahrefsLireLiensEntrants({
      jeton: "jeton-fictif-7",
      fetchImpl,
      site: "https://exemple.test/",
    });
    expect(r).toEqual({
      ok: true,
      donnees: [{ urlSource: "https://src.test/p1", urlCible: "https://exemple.test/a" }],
    });
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toContain("target=exemple.test");
    expect((init.headers as Record<string, string>)["Authorization"]).toBe("Bearer jeton-fictif-7");
  });

  it("liens cassés : lit le code HTTP", async () => {
    const fetchImpl = vi.fn(async () =>
      reponse({
        backlinks: [
          { url_from: "https://src.test/q", url_to: "https://exemple.test/c", http_code: 410 },
        ],
      }),
    );
    const r = await ahrefsLireLiensCasses({ jeton: "t", fetchImpl });
    expect(r).toEqual({
      ok: true,
      donnees: [
        { urlSource: "https://src.test/q", urlCible: "https://exemple.test/c", codeHttp: 410 },
      ],
    });
  });

  it("note de santé : lue, ou réponse inattendue", async () => {
    const bonne = await ahrefsLireSante({
      jeton: "t",
      fetchImpl: vi.fn(async () => reponse({ health_score: 87.3 })),
    });
    expect(bonne).toEqual({ ok: true, donnees: { note: 87.3 } });
    const mauvaise = await ahrefsLireSante({
      jeton: "t",
      fetchImpl: vi.fn(async () => reponse({ x: 1 })),
    });
    expect(mauvaise).toEqual({ ok: false, raison: "reponse_inattendue" });
  });

  it("statut HTTP en erreur et panne réseau : résultat en échec, sans lever", async () => {
    const http = await ahrefsLireLiensCasses({
      jeton: "t",
      fetchImpl: vi.fn(async () => reponse({}, 429)),
    });
    expect(http).toEqual({ ok: false, raison: "http", statut: 429 });
    const reseau = await ahrefsLireLiensCasses({
      jeton: "t",
      fetchImpl: vi.fn(async () => {
        throw new Error("coupure");
      }),
    });
    expect(reseau).toEqual({ ok: false, raison: "reseau" });
  });
});
