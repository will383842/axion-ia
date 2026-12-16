// P-obs-3a — journal des déploiements. Écriture sous SEO_JOURNAL_DEPLOIEMENTS_ENABLED,
// relevé sous SEO_DEPLOIEMENTS_RELEVE_ENABLED, tous deux éteints par défaut.
import { describe, it, expect, vi } from "vitest";
import {
  journalActif,
  releveActif,
  cleDeploiement,
  enregistrerDeploiement,
  releverDeploiements,
} from "../journal";

const ENTREE = { sha: "abc12345", success: true, runId: "123", cible: "site", prs: [12, 13] };

function faux() {
  return {
    seoDeploiement: {
      upsert: vi.fn().mockResolvedValue({}),
      findMany: vi.fn().mockResolvedValue([]),
    },
  };
}

describe("interrupteurs", () => {
  it("éteints par défaut, « true » exact seulement", () => {
    expect(journalActif({})).toBe(false);
    expect(journalActif({ SEO_JOURNAL_DEPLOIEMENTS_ENABLED: "1" })).toBe(false);
    expect(journalActif({ SEO_JOURNAL_DEPLOIEMENTS_ENABLED: "true" })).toBe(true);
    expect(releveActif({})).toBe(false);
    expect(releveActif({ SEO_DEPLOIEMENTS_RELEVE_ENABLED: "true" })).toBe(true);
  });
});

describe("cleDeploiement", () => {
  it("est stable pour une même entrée (idempotence)", () => {
    expect(cleDeploiement(ENTREE)).toBe(cleDeploiement({ ...ENTREE }));
    expect(cleDeploiement(ENTREE)).not.toBe(cleDeploiement({ ...ENTREE, runId: "124" }));
  });
});

describe("enregistrerDeploiement", () => {
  it("ne touche pas la base quand l'interrupteur est éteint", async () => {
    const p = faux();
    const r = await enregistrerDeploiement(p as never, ENTREE, {});
    expect(r).toEqual({ issue: "saute", motif: "interrupteur_eteint" });
    expect(p.seoDeploiement.upsert).not.toHaveBeenCalled();
  });

  it("ne touche pas la base au build (stub.invalid)", async () => {
    const p = faux();
    const r = await enregistrerDeploiement(p as never, ENTREE, {
      SEO_JOURNAL_DEPLOIEMENTS_ENABLED: "true",
      DATABASE_URL: "postgresql://stub:stub@stub.invalid:5432/stub",
    });
    expect(r.issue).toBe("saute");
    expect(p.seoDeploiement.upsert).not.toHaveBeenCalled();
  });

  it("écrit par upsert sur la clé ; un succès remplace un échec", async () => {
    const p = faux();
    const r = await enregistrerDeploiement(p as never, ENTREE, {
      SEO_JOURNAL_DEPLOIEMENTS_ENABLED: "true",
    });
    expect(r.issue).toBe("fait");
    const arg = p.seoDeploiement.upsert.mock.calls[0]![0];
    expect(arg.where).toEqual({ cle: cleDeploiement(ENTREE) });
    expect(arg.update).toEqual({ succes: true, creeLe: expect.any(Date) });
    expect(arg.create).toMatchObject({
      sha: "abc12345",
      succes: true,
      cible: "site",
      runId: "123",
    });
  });

  it("un échec ne remplace jamais une ligne existante (update vide)", async () => {
    const p = faux();
    await enregistrerDeploiement(
      p as never,
      { ...ENTREE, success: false },
      {
        SEO_JOURNAL_DEPLOIEMENTS_ENABLED: "true",
      },
    );
    const arg = p.seoDeploiement.upsert.mock.calls[0]![0];
    expect(arg.update).toEqual({});
    expect(arg.create).toMatchObject({ succes: false });
  });

  it("échec puis succès sur le même SHA : la même clé, le succès est écrit", async () => {
    const p = faux();
    const env = { SEO_JOURNAL_DEPLOIEMENTS_ENABLED: "true" };
    const sansRun = { sha: "abc12345", success: false };
    await enregistrerDeploiement(p as never, sansRun, env);
    await enregistrerDeploiement(p as never, { ...sansRun, success: true }, env);
    const [a, b] = p.seoDeploiement.upsert.mock.calls.map((c) => c[0]);
    expect(a.where).toEqual(b.where);
    expect(a.update).toEqual({});
    expect(b.update).toEqual({ succes: true, creeLe: expect.any(Date) });
  });

  it("un échec après un succès sur le même SHA, run différent : deux lignes, l'échec reste visible", async () => {
    const p = faux();
    const env = { SEO_JOURNAL_DEPLOIEMENTS_ENABLED: "true" };
    const ok = { sha: "abc12345", success: true, runId: "100", cible: "site" };
    const ko = { sha: "abc12345", success: false, runId: "101", cible: "site" };
    await enregistrerDeploiement(p as never, ok, env);
    await enregistrerDeploiement(p as never, ko, env);
    const [a, b] = p.seoDeploiement.upsert.mock.calls.map((c) => c[0]);
    expect(a.where.cle).not.toBe(b.where.cle);
    expect(b.update).toEqual({});
    expect(b.create).toMatchObject({ succes: false, runId: "101" });
  });

  it("sur P2002 (course sur la clé unique), relance l'upsert une fois", async () => {
    const p = faux();
    p.seoDeploiement.upsert
      .mockRejectedValueOnce(Object.assign(new Error("unique"), { code: "P2002" }))
      .mockResolvedValueOnce({});
    const r = await enregistrerDeploiement(p as never, ENTREE, {
      SEO_JOURNAL_DEPLOIEMENTS_ENABLED: "true",
    });
    expect(r.issue).toBe("fait");
    expect(p.seoDeploiement.upsert).toHaveBeenCalledTimes(2);
  });

  it("ne relance qu'une fois : deux P2002 de suite rendent « erreur »", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const p = faux();
    p.seoDeploiement.upsert.mockRejectedValue(
      Object.assign(new Error("unique"), { code: "P2002" }),
    );
    const r = await enregistrerDeploiement(p as never, ENTREE, {
      SEO_JOURNAL_DEPLOIEMENTS_ENABLED: "true",
    });
    expect(r.issue).toBe("erreur");
    expect(p.seoDeploiement.upsert).toHaveBeenCalledTimes(2);
    warn.mockRestore();
  });

  it("ne relance pas pour une autre erreur", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const p = faux();
    p.seoDeploiement.upsert.mockRejectedValue(new Error("P2021"));
    await enregistrerDeploiement(p as never, ENTREE, { SEO_JOURNAL_DEPLOIEMENTS_ENABLED: "true" });
    expect(p.seoDeploiement.upsert).toHaveBeenCalledTimes(1);
    warn.mockRestore();
  });

  it("avale l'erreur de base en journalisant sans donnée", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const p = faux();
    p.seoDeploiement.upsert.mockRejectedValue(new Error("secret-sha-abc12345"));
    await enregistrerDeploiement(p as never, ENTREE, { SEO_JOURNAL_DEPLOIEMENTS_ENABLED: "true" });
    expect(warn).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(warn.mock.calls)).not.toContain("abc12345");
    warn.mockRestore();
  });

  it("rend « erreur » sans lever si la base échoue (table absente)", async () => {
    const p = faux();
    p.seoDeploiement.upsert.mockRejectedValue(new Error("P2021"));
    const r = await enregistrerDeploiement(p as never, ENTREE, {
      SEO_JOURNAL_DEPLOIEMENTS_ENABLED: "true",
    });
    expect(r.issue).toBe("erreur");
  });
});

describe("releverDeploiements", () => {
  it("rend null quand le relevé est éteint", async () => {
    const p = faux();
    expect(await releverDeploiements(p as never, 10, {})).toBeNull();
    expect(p.seoDeploiement.findMany).not.toHaveBeenCalled();
  });

  it("borne le nombre de lignes lues", async () => {
    const p = faux();
    await releverDeploiements(p as never, 100_000, { SEO_DEPLOIEMENTS_RELEVE_ENABLED: "true" });
    expect(p.seoDeploiement.findMany.mock.calls[0]![0].take).toBe(200);
  });
});
