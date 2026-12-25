/**
 * F131 — le lot de régénération montre ce qui est parti, ce qui est refusé et pourquoi.
 */
import { describe, expect, it } from "vitest";
import type { RegenerateBatchResult } from "../regenerate";
import { resumerLotRegeneration } from "../resume-lot-regeneration";

const lot = (results: RegenerateBatchResult["results"]): RegenerateBatchResult => ({
  requested: results.length,
  enqueued: 0,
  skipped: 0,
  results,
});

describe("resumerLotRegeneration", () => {
  it("tout est parti : nombre lancé, zéro refusé", () => {
    const r = resumerLotRegeneration(
      lot([
        { ok: true, articleId: "a", jobId: "j1" },
        { ok: true, articleId: "b", jobId: "j2" },
      ]),
    );
    expect(r).toEqual({ ok: true, message: "2 régénérations lancées, 0 refusée." });
  });
  it("refus mélangés : compte et motifs distincts (sans doublon)", () => {
    const r = resumerLotRegeneration(
      lot([
        { ok: true, articleId: "a", jobId: "j1" },
        { ok: false, articleId: "b", skippedReason: "file_indisponible", message: "File HS." },
        { ok: false, articleId: "c", skippedReason: "file_indisponible", message: "File HS." },
        { ok: true, articleId: "d", jobId: "j4", skippedReason: "refresh_in_flight" },
      ]),
    );
    expect(r).toEqual({
      ok: true,
      message:
        "1 régénération lancée, 3 refusées. Motifs : File HS. ; une régénération est déjà en cours pour cet article.",
    });
  });
  it("rien n'est parti : c'est un refus affiché comme tel", () => {
    const r = resumerLotRegeneration(
      lot([{ ok: false, articleId: "b", skippedReason: "envoi_file_echoue" }]),
    );
    expect(r.ok).toBe(false);
    expect(r.message).toContain("0 régénération lancée, 1 refusée");
    expect(r.message).toContain("envoi en file échoué");
  });
  it("lot vide : message clair", () => {
    expect(resumerLotRegeneration(lot([]))).toEqual({
      ok: true,
      message: "Aucun article tier-1 à régénérer.",
    });
  });
});
