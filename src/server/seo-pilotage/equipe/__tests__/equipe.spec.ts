import { describe, expect, it, vi } from "vitest";

import { jetonValide } from "../jeton";
import { poserVerrou } from "../verrou";
import { construireDossier, TAILLE_MAX_DOSSIER } from "../dossier";
import { enregistrerRapport } from "../rapport";
import { traiterDossier, traiterRapport, traiterVerrou } from "../routes";

/** Faux `contentGenConfig` en mémoire (clé unique, P2002 sur doublon). */
function fauxConfig() {
  const lignes = new Map<string, { key: string; value: unknown; updatedAt: Date }>();
  return {
    lignes,
    create: vi.fn(async ({ data }: { data: { key: string; value: unknown } }) => {
      if (lignes.has(data.key)) throw Object.assign(new Error("unique"), { code: "P2002" });
      const l = { key: data.key, value: data.value, updatedAt: new Date() };
      lignes.set(data.key, l);
      return l;
    }),
    findUnique: vi.fn(
      async ({ where }: { where: { key: string } }) => lignes.get(where.key) ?? null,
    ),
    updateMany: vi.fn(
      async ({
        where,
        data,
      }: {
        where: { key: string; updatedAt?: Date };
        data: { value: unknown };
      }) => {
        const l = lignes.get(where.key);
        if (!l || (where.updatedAt && l.updatedAt.getTime() !== where.updatedAt.getTime()))
          return { count: 0 };
        l.value = data.value;
        l.updatedAt = new Date(l.updatedAt.getTime() + 1);
        return { count: 1 };
      },
    ),
    upsert: vi.fn(
      async ({
        where,
        create,
      }: {
        where: { key: string };
        create: { key: string; value: unknown };
      }) => {
        lignes.set(where.key, { key: where.key, value: create.value, updatedAt: new Date() });
        return lignes.get(where.key);
      },
    ),
  };
}

function fauxPrisma(config = fauxConfig()) {
  const vide = {
    findMany: vi.fn().mockResolvedValue([]),
    groupBy: vi.fn().mockResolvedValue([]),
    count: vi.fn().mockResolvedValue(0),
  };
  return {
    contentGenConfig: config,
    gscImportRun: vide,
    gscPageJour: vide,
    gscRequete: vide,
    gscPageRequeteJour: vide,
    gscInspection: vide,
    seoOpportunite: vide,
    seoModification: vide,
    $queryRaw: vi.fn().mockResolvedValue([]),
  };
}

const req = (
  entete?: string,
  corps?: unknown,
  url = "https://x.test/api/admin/seo-equipe/dossier?semaine=2026-S50",
) =>
  new Request(url, {
    method: corps === undefined ? "GET" : "POST",
    headers: entete ? { authorization: entete } : {},
    body: corps === undefined ? null : JSON.stringify(corps),
  });

describe("jeton", () => {
  it("absent côté serveur ou faux = refus", () => {
    expect(jetonValide("Bearer abc", undefined)).toBe(false);
    expect(jetonValide("Bearer abc", "")).toBe(false);
    expect(jetonValide(null, "abc")).toBe(false);
    expect(jetonValide("Bearer abd", "abc")).toBe(false);
    expect(jetonValide("abc", "abc")).toBe(false);
    expect(jetonValide("Bearer abc", "abc")).toBe(true);
  });
});

describe("routes : sans jeton = 404 (pas 401)", () => {
  const p = fauxPrisma();
  it("variable absente", async () => {
    for (const r of [
      await traiterDossier(req("Bearer a"), { prisma: p as never, jeton: undefined }),
      await traiterVerrou(req("Bearer a", {}), { prisma: p as never, jeton: undefined }),
      await traiterRapport(req("Bearer a", {}), { prisma: p as never, jeton: undefined }),
    ])
      expect(r.status).toBe(404);
  });
  it("jeton faux ou absent de la requête", async () => {
    expect((await traiterDossier(req(), { prisma: p as never, jeton: "s" })).status).toBe(404);
    expect((await traiterDossier(req("Bearer x"), { prisma: p as never, jeton: "s" })).status).toBe(
      404,
    );
    expect(
      (await traiterVerrou(req("Bearer x", {}), { prisma: p as never, jeton: "s" })).status,
    ).toBe(404);
    expect(
      (await traiterRapport(req("Bearer x", {}), { prisma: p as never, jeton: "s" })).status,
    ).toBe(404);
  });
});

describe("verrou de semaine", () => {
  const maintenant = new Date("2026-12-07T10:47:00Z");
  it("le deuxième verrou de la même semaine est refusé, avec qui et quand", async () => {
    const c = fauxConfig();
    const a = await poserVerrou(
      c as never,
      { semaine: "2026-S50", mode: "routine", etat: "pris" },
      maintenant,
    );
    expect(a.ok).toBe(true);
    const b = await poserVerrou(
      c as never,
      { semaine: "2026-S50", mode: "secours", etat: "pris" },
      maintenant,
    );
    expect(b.ok).toBe(false);
    if (!b.ok) {
      expect(b.message).toContain("routine");
      expect(b.message).toContain("2026-12-07");
    }
  });
  it("une autre semaine reste libre", async () => {
    const c = fauxConfig();
    await poserVerrou(
      c as never,
      { semaine: "2026-S50", mode: "routine", etat: "pris" },
      maintenant,
    );
    expect(
      (
        await poserVerrou(
          c as never,
          { semaine: "2026-S51", mode: "secours", etat: "pris" },
          maintenant,
        )
      ).ok,
    ).toBe(true);
  });
  it("echoue libère la semaine pour le secours", async () => {
    const c = fauxConfig();
    await poserVerrou(
      c as never,
      { semaine: "2026-S50", mode: "routine", etat: "pris" },
      maintenant,
    );
    expect(
      (
        await poserVerrou(
          c as never,
          { semaine: "2026-S50", mode: "routine", etat: "echoue" },
          maintenant,
        )
      ).ok,
    ).toBe(true);
    const s = await poserVerrou(
      c as never,
      { semaine: "2026-S50", mode: "secours", etat: "pris" },
      maintenant,
    );
    expect(s.ok).toBe(true);
    expect((c.lignes.get("seo_equipe_passage:2026-S50")!.value as { mode: string }).mode).toBe(
      "secours",
    );
  });
  it("fini garde la semaine fermée ; fini/echoue sans verrou pris sont refusés", async () => {
    const c = fauxConfig();
    expect(
      (
        await poserVerrou(
          c as never,
          { semaine: "2026-S50", mode: "routine", etat: "fini" },
          maintenant,
        )
      ).ok,
    ).toBe(false);
    await poserVerrou(
      c as never,
      { semaine: "2026-S50", mode: "routine", etat: "pris" },
      maintenant,
    );
    await poserVerrou(
      c as never,
      { semaine: "2026-S50", mode: "routine", etat: "fini" },
      maintenant,
    );
    expect(
      (
        await poserVerrou(
          c as never,
          { semaine: "2026-S50", mode: "secours", etat: "pris" },
          maintenant,
        )
      ).ok,
    ).toBe(false);
    expect(
      (
        await poserVerrou(
          c as never,
          { semaine: "2026-S50", mode: "secours", etat: "echoue" },
          maintenant,
        )
      ).ok,
    ).toBe(false);
  });
  it("route : 409 au second, 400 si corps invalide, 200 au premier", async () => {
    const p = fauxPrisma();
    const d = { prisma: p as never, jeton: "s" };
    const url = "https://x.test/api/admin/seo-equipe/verrou";
    expect(
      (
        await traiterVerrou(
          req("Bearer s", { semaine: "2026-S50", mode: "routine", etat: "pris" }, url),
          d,
        )
      ).status,
    ).toBe(200);
    expect(
      (
        await traiterVerrou(
          req("Bearer s", { semaine: "2026-S50", mode: "secours", etat: "pris" }, url),
          d,
        )
      ).status,
    ).toBe(409);
    expect(
      (
        await traiterVerrou(
          req("Bearer s", { semaine: "n'importe", mode: "routine", etat: "pris" }, url),
          d,
        )
      ).status,
    ).toBe(400);
    expect(
      (
        await traiterVerrou(
          req("Bearer s", { semaine: "2026-S50", mode: "x", etat: "pris" }, url),
          d,
        )
      ).status,
    ).toBe(400);
  });
});

describe("dossier", () => {
  it("renvoie un JSON < 2 Mo même avec beaucoup de lignes, sans e-mail ni téléphone", async () => {
    const p = fauxPrisma();
    const gros = Array.from({ length: 50_000 }, (_, i) => ({
      requeteId: i,
      _sum: { impressions: 1000 - (i % 1000), clics: 1, positionSum: 3 },
    }));
    p.gscPageRequeteJour.groupBy = vi.fn().mockResolvedValue(gros);
    p.gscRequete.findMany = vi
      .fn()
      .mockImplementation(async ({ where }: { where: { id: { in: number[] } } }) =>
        where.id.in.map((id) => ({
          id,
          texte:
            id % 3 === 0
              ? `contact jean@exemple.fr ${id}`
              : id % 3 === 1
                ? `appeler 06 12 34 56 78 ${id}`
                : `formation ia ${id} ${"x".repeat(200)}`,
        })),
      );
    const d = await construireDossier(p as never, "2026-S50", new Date("2026-12-07T10:00:00Z"));
    const json = JSON.stringify(d);
    expect(Buffer.byteLength(json)).toBeLessThan(TAILLE_MAX_DOSSIER);
    expect(Buffer.byteLength(json)).toBeLessThan(2 * 1024 * 1024);
    expect(json).not.toMatch(/@/);
    expect(json).not.toMatch(/06 12 34 56 78/);
  });
  it("source en panne = « indisponible », jamais zéro", async () => {
    const p = fauxPrisma();
    p.seoOpportunite.groupBy = vi.fn().mockRejectedValue(new Error("boom"));
    const d = await construireDossier(p as never, "2026-S50", new Date("2026-12-07T10:00:00Z"));
    expect(d.sources.opportunites).toBe("indisponible");
  });
  it("route : semaine invalide = 400, jeton bon = 200", async () => {
    const p = fauxPrisma();
    const d = { prisma: p as never, jeton: "s" };
    expect(
      (await traiterDossier(req("Bearer s", undefined, "https://x.test/d?semaine=zzz"), d)).status,
    ).toBe(400);
    expect((await traiterDossier(req("Bearer s"), d)).status).toBe(200);
  });
});

describe("rapport privé", () => {
  it("stocké sous une clé de la semaine, refusé s'il contient e-mail ou téléphone", async () => {
    const c = fauxConfig();
    expect(
      (
        await enregistrerRapport(c as never, {
          semaine: "2026-S50",
          mode: "routine",
          rapport: { resume: "ok", chiffres: { clics: 12 } },
        })
      ).ok,
    ).toBe(true);
    expect(c.lignes.has("seo_equipe_rapport:2026-S50:routine")).toBe(true);
    expect(
      (
        await enregistrerRapport(c as never, {
          semaine: "2026-S50",
          mode: "routine",
          rapport: { resume: "écrire à a@b.fr" },
        })
      ).ok,
    ).toBe(false);
  });
  it("trop gros = refusé", async () => {
    const c = fauxConfig();
    expect(
      (
        await enregistrerRapport(c as never, {
          semaine: "2026-S50",
          mode: "routine",
          rapport: { t: "x".repeat(300_000) },
        })
      ).ok,
    ).toBe(false);
  });
});
