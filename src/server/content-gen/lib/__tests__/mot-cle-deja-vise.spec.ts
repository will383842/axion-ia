import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ findMany: vi.fn(), queryRaw: vi.fn() }));
vi.mock("@/lib/prisma", () => ({
  prisma: { contentIntention: { findMany: mocks.findMany }, $queryRaw: mocks.queryRaw },
}));

import {
  chargerMotsClesDejaVises,
  motCleDejaVise,
  noterMotCleAttribue,
  __reinitialiserCacheMotsClesVises,
} from "../mot-cle-deja-vise";

type Ligne = {
  id: string;
  mot: string | null;
  titre: string | null;
  status?: string;
  createdAt?: Date;
};

function jobs(...lignes: Ligne[]): void {
  mocks.queryRaw.mockResolvedValue(lignes);
}

beforeEach(() => {
  mocks.findMany.mockReset();
  mocks.queryRaw.mockReset();
  mocks.findMany.mockResolvedValue([]);
  mocks.queryRaw.mockResolvedValue([]);
  __reinitialiserCacheMotsClesVises();
  vi.spyOn(console, "warn").mockImplementation(() => undefined);
});

describe("voie titre", () => {
  it("un titre court ne bloque pas un mot-clé de 2 mots (« audit IA »)", async () => {
    jobs({ id: "j1", mot: null, titre: "Audit IA pour les cabinets comptables" });
    const v = await chargerMotsClesDejaVises();
    expect(motCleDejaVise("audit IA", v)).toBe(false);
  });

  it("un titre qui contient les 3 mots significatifs bloque", async () => {
    jobs({ id: "j1", mot: null, titre: "Audit IA cabinet comptable : mode d'emploi" });
    const v = await chargerMotsClesDejaVises();
    expect(motCleDejaVise("audit IA comptable", v)).toBe(true);
  });

  it("titre et mot-clé identiques après normalisation bloquent, même à 2 mots", async () => {
    jobs({ id: "j1", mot: null, titre: "Audit IA" });
    const v = await chargerMotsClesDejaVises();
    expect(motCleDejaVise("IA audit", v)).toBe(true);
  });
});

describe("job courant", () => {
  it("exclut le job courant (après cache) : une relance retrouve son mot-clé", async () => {
    jobs(
      { id: "moi", mot: "audit IA rgpd", titre: null },
      { id: "autre", mot: "formation IA", titre: null },
    );
    const sans = await chargerMotsClesDejaVises();
    expect(motCleDejaVise("audit IA rgpd", sans)).toBe(true);
    const avec = await chargerMotsClesDejaVises("moi");
    expect(motCleDejaVise("audit IA rgpd", avec)).toBe(false);
    expect(motCleDejaVise("formation IA", avec)).toBe(true);
    // une seule lecture : l'exclusion s'applique après le cache
    expect(mocks.queryRaw).toHaveBeenCalledTimes(1);
  });

  it("le mot-clé attribué par ce processus au job courant ne le bloque pas lui-même", async () => {
    await chargerMotsClesDejaVises();
    noterMotCleAttribue("audit IA rgpd", "moi");
    expect(motCleDejaVise("audit IA rgpd", await chargerMotsClesDejaVises("moi"))).toBe(false);
    expect(motCleDejaVise("audit IA rgpd", await chargerMotsClesDejaVises("autre"))).toBe(true);
  });
});

describe("requête SQL", () => {
  it("campagne terminée : lit le mot-clé de la sortie, seulement pour les types où c'en est un", async () => {
    await chargerMotsClesDejaVises();
    const { sql } = mocks.queryRaw.mock.calls[0]![0] as { sql: string };
    expect(sql).toContain(`"outputJsonRaw"->>'primaryKeyword'`);
    expect(sql).toContain("IN ('blog_article', 'blog_from_keywords', 'guide_pilier')");
    expect(sql).not.toContain("'blog_from_title'");
  });

  it("compare status à un tableau typé de l'énumération, sans cast de la colonne", async () => {
    await chargerMotsClesDejaVises();
    const sql = mocks.queryRaw.mock.calls[0]![0] as { sql: string };
    expect(sql.sql).toContain('::"ContentGenJobStatus"[]');
    expect(sql.sql).not.toContain("status::text");
  });

  it("prend en compte les statuts en cours, relecture et publié, pas les échecs", async () => {
    await chargerMotsClesDejaVises();
    const sql = mocks.queryRaw.mock.calls[0]![0] as { values: unknown[] };
    const statuts = sql.values.find(Array.isArray) as string[];
    for (const s of ["queued", "running", "needs_review", "approved", "publishing", "published"]) {
      expect(statuts).toContain(s);
    }
    for (const s of ["failed", "cancelled", "quarantined_critical"]) {
      expect(statuts).not.toContain(s);
    }
  });

  it("lit les intentions dans un ordre déterministe", async () => {
    await chargerMotsClesDejaVises();
    const arg = mocks.findMany.mock.calls[0]![0] as { orderBy?: unknown };
    expect(arg.orderBy).toBeDefined();
  });
});

describe("cache 60 s", () => {
  it("deuxième appel : pas de nouvelle lecture ; après 60 s : nouvelle lecture", async () => {
    vi.useFakeTimers();
    try {
      await chargerMotsClesDejaVises();
      await chargerMotsClesDejaVises();
      expect(mocks.queryRaw).toHaveBeenCalledTimes(1);
      vi.advanceTimersByTime(61_000);
      await chargerMotsClesDejaVises();
      expect(mocks.queryRaw).toHaveBeenCalledTimes(2);
    } finally {
      vi.useRealTimers();
    }
  });

  it("un échec de lecture n'est pas mis en cache et journalise un avertissement", async () => {
    mocks.queryRaw.mockRejectedValueOnce(new Error("boom"));
    const v1 = await chargerMotsClesDejaVises();
    expect(v1.complet).toBe(false);
    expect(console.warn).toHaveBeenCalledWith(
      expect.stringContaining("mot_cle_deja_vise_lecture_echec"),
    );
    mocks.queryRaw.mockResolvedValue([{ id: "j", mot: "audit IA rgpd", titre: null }]);
    const v2 = await chargerMotsClesDejaVises();
    expect(v2.complet).toBe(true);
    expect(motCleDejaVise("audit IA rgpd", v2)).toBe(true);
  });

  it("le mot-clé attribué est ajouté au cache et ne sera pas redonné dans la minute", async () => {
    await chargerMotsClesDejaVises();
    noterMotCleAttribue("formation IA comptable", "j1");
    const v = await chargerMotsClesDejaVises("j2");
    expect(motCleDejaVise("formation IA comptable", v)).toBe(true);
    expect(mocks.queryRaw).toHaveBeenCalledTimes(1);
  });
});

import { motCleSaisiDejaVise } from "../mot-cle-deja-vise";

describe("motCleSaisiDejaVise (arrêt avant génération)", () => {
  const vises = (...requetes: string[]) => ({
    requetes: new Set(requetes),
    titres: [],
    complet: true,
  });
  const base = {
    contentType: "blog_article",
    inputPayload: { primaryKeyword: "Audit IA RGPD" } as Record<string, unknown>,
    reprise: false,
  };

  it("arrête un mot-clé saisi identique après normalisation", () => {
    expect(motCleSaisiDejaVise({ ...base, vises: vises("audit ia rgpd") })).toBe("Audit IA RGPD");
  });

  it("ne bloque pas un mot-clé différent, ni sur un simple titre", () => {
    expect(motCleSaisiDejaVise({ ...base, vises: vises("formation ia") })).toBeNull();
    const titres = [{ normalise: "audit ia rgpd cabinet", mots: new Set(["audit", "ia", "rgpd"]) }];
    expect(
      motCleSaisiDejaVise({
        ...base,
        vises: { requetes: new Set<string>(), titres, complet: true },
      }),
    ).toBeNull();
  });

  it.each([
    ["régénération", { ...base, inputPayload: { ...base.inputPayload, refreshArticleId: "a1" } }],
    ["plan éditorial", { ...base, inputPayload: { ...base.inputPayload, plan365: { jour: 1 } } }],
    ["reprise du même job", { ...base, reprise: true }],
    ["type hors périmètre", { ...base, contentType: "blog_from_rss" }],
    ["mot-clé de la rotation (absent du payload)", { ...base, inputPayload: {} }],
  ])("n'applique pas l'arrêt : %s", (_nom, entree) => {
    expect(motCleSaisiDejaVise({ ...entree, vises: vises("audit ia rgpd") })).toBeNull();
  });

  it("lecture partielle : laisse passer", () => {
    expect(
      motCleSaisiDejaVise({
        ...base,
        vises: { requetes: new Set(["audit ia rgpd"]), titres: [], complet: false },
      }),
    ).toBeNull();
  });

  it("le job ne se bloque pas lui-même (job, intention réservée, relance)", async () => {
    mocks.findMany.mockResolvedValue([{ requeteNormalisee: "audit ia rgpd", source: "porte:moi" }]);
    jobs({ id: "moi", mot: "audit IA rgpd", titre: null });
    const v = await chargerMotsClesDejaVises("moi");
    expect(motCleSaisiDejaVise({ ...base, vises: v })).toBeNull();
    const autre = await chargerMotsClesDejaVises("quelquun-d-autre");
    expect(motCleSaisiDejaVise({ ...base, vises: autre })).toBe("Audit IA RGPD");
  });
});

describe("jobs au même mot-clé, tous deux en file", () => {
  const ancien = new Date("2026-12-19T10:00:00Z");
  const recent = new Date("2026-12-19T10:05:00Z");

  it("seul le plus récent s'arrête : le plus ancien ne voit pas le plus récent", async () => {
    jobs(
      { id: "A", mot: "audit IA rgpd", titre: null, status: "queued", createdAt: ancien },
      { id: "B", mot: "audit IA rgpd", titre: null, status: "queued", createdAt: recent },
    );
    const vuParA = await chargerMotsClesDejaVises("A", ancien);
    const vuParB = await chargerMotsClesDejaVises("B", recent);
    expect(motCleDejaVise("audit IA rgpd", vuParA)).toBe(false);
    expect(motCleDejaVise("audit IA rgpd", vuParB)).toBe(true);
  });

  it("à égalité de date, l'id plus grand cède la place", async () => {
    jobs(
      { id: "A", mot: "audit IA rgpd", titre: null, status: "running", createdAt: ancien },
      { id: "B", mot: "audit IA rgpd", titre: null, status: "running", createdAt: ancien },
    );
    expect(motCleDejaVise("audit IA rgpd", await chargerMotsClesDejaVises("A", ancien))).toBe(
      false,
    );
    expect(motCleDejaVise("audit IA rgpd", await chargerMotsClesDejaVises("B", ancien))).toBe(true);
  });

  it("un job publié, même plus récent, compte toujours", async () => {
    for (const status of ["needs_review", "approved", "publishing", "published"]) {
      __reinitialiserCacheMotsClesVises();
      jobs({ id: "P", mot: "audit IA rgpd", titre: null, status, createdAt: recent });
      const v = await chargerMotsClesDejaVises("A", ancien);
      expect(motCleDejaVise("audit IA rgpd", v)).toBe(true);
    }
  });

  it("sans date de création : comportement inchangé (le plus récent en file compte)", async () => {
    jobs({ id: "B", mot: "audit IA rgpd", titre: null, status: "queued", createdAt: recent });
    expect(motCleDejaVise("audit IA rgpd", await chargerMotsClesDejaVises("A"))).toBe(true);
  });

  it("accents et casse : « Réglementation IA » et « reglementation ia » sont le même mot-clé", async () => {
    jobs(
      { id: "A", mot: "Réglementation IA", titre: null, status: "queued", createdAt: ancien },
      { id: "B", mot: "reglementation ia", titre: null, status: "queued", createdAt: recent },
    );
    const vuParA = await chargerMotsClesDejaVises("A", ancien);
    const vuParB = await chargerMotsClesDejaVises("B", recent);
    expect(motCleDejaVise("reglementation ia", vuParA)).toBe(false);
    expect(motCleDejaVise("Réglementation IA", vuParB)).toBe(true);
  });
});
