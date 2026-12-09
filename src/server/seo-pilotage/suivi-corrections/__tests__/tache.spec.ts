import { describe, expect, it, vi } from "vitest";
import { suiviCorrectionsActif, tacheSuiviCorrections } from "../tache";

const NOW = new Date("2026-12-29T10:00:00Z");

function prismaDe(opts: {
  opportunites?: unknown[];
  connues?: unknown[] | Error;
  inspections?: unknown[];
  rapports?: unknown[];
  stamp?: unknown;
  /** `details` tel que relu juste avant l'écriture (une autre tâche a pu écrire entre-temps). */
  detailsFrais?: Record<string, unknown>;
}) {
  const updateMany = vi.fn().mockResolvedValue({ count: 1 });
  const upsert = vi.fn().mockResolvedValue({});
  const seoOpportunite = {
    findMany: vi.fn().mockResolvedValue(opts.opportunites ?? []),
    findUnique: vi.fn().mockImplementation(async (a: { where: { id: string } }) => {
      const l = (opts.opportunites ?? []).find((x) => (x as { id: string }).id === a.where.id) as
        { details: Record<string, unknown> } | undefined;
      return l ? { etat: "traitee", details: opts.detailsFrais ?? l.details } : null;
    }),
    updateMany,
  };
  const seoUrlConnue = {
    findMany:
      opts.connues instanceof Error
        ? vi.fn().mockRejectedValue(opts.connues)
        : vi.fn().mockResolvedValue(opts.connues ?? []),
  };
  const gscInspection = { findMany: vi.fn().mockResolvedValue(opts.inspections ?? []) };
  const contentGenConfig = {
    findMany: vi.fn().mockResolvedValue(opts.rapports ?? []),
    findUnique: vi.fn().mockResolvedValue(opts.stamp ? { value: opts.stamp } : null),
    upsert,
  };
  return {
    prisma: { seoOpportunite, seoUrlConnue, gscInspection, contentGenConfig } as never,
    seoOpportunite,
    seoUrlConnue,
    gscInspection,
    contentGenConfig,
    updateMany,
    upsert,
  };
}

const ligne = (over: Record<string, unknown> = {}) => ({
  id: "o1",
  cible: "/fr/a",
  details: {
    action: "redirection_301",
    adresses: ["/fr/a", "/fr/b"],
    motif: "redirection",
    suivi: { depuis: "2026-12-01" },
  },
  misAJourLe: new Date("2026-12-01T08:00:00Z"),
  ...over,
});
const connue = (chemin: string, code: string) => ({
  chemin,
  dernierCode: code,
  inspecteLe: new Date("2026-12-27T00:00:00Z"),
});

describe("V4-2 tâche suivi-corrections", () => {
  it("interrupteur : seul « true » exact allume", () => {
    expect(suiviCorrectionsActif({ SEO_SUIVI_CORRECTIONS_ENABLED: "true" })).toBe(true);
    for (const v of ["1", "TRUE", " true", "", undefined])
      expect(suiviCorrectionsActif({ SEO_SUIVI_CORRECTIONS_ENABLED: v })).toBe(false);
  });

  it("éteint ⇒ aucun appel Prisma", async () => {
    const p = prismaDe({});
    const r = await tacheSuiviCorrections({ prisma: p.prisma, maintenant: NOW, env: {} });
    expect(r).toEqual({ issue: "saute", motif: "eteint" });
    expect(p.seoOpportunite.findMany).not.toHaveBeenCalled();
    expect(p.contentGenConfig.findMany).not.toHaveBeenCalled();
    expect(p.contentGenConfig.upsert).not.toHaveBeenCalled();
  });

  it("build stub ⇒ saute sans rien lire", async () => {
    const p = prismaDe({});
    const r = await tacheSuiviCorrections({
      prisma: p.prisma,
      maintenant: NOW,
      env: { SEO_SUIVI_CORRECTIONS_ENABLED: "true", DATABASE_URL: "postgresql://x@stub.invalid/x" },
    });
    expect(r.issue).toBe("saute");
    expect(p.seoOpportunite.findMany).not.toHaveBeenCalled();
  });

  const env = { SEO_SUIVI_CORRECTIONS_ENABLED: "true" };

  it("J+28 motif disparu partout ⇒ etat corrigee, écrit sans écraser une décision humaine", async () => {
    const p = prismaDe({
      opportunites: [ligne()],
      connues: [connue("/fr/a", "indexe"), connue("/fr/b", "indexe")],
    });
    const r = await tacheSuiviCorrections({ prisma: p.prisma, maintenant: NOW, env });
    expect(r.issue).toBe("fait");
    const a = p.updateMany.mock.calls[0]![0] as {
      where: { id: string; etat: string };
      data: { etat: string; details: { suivi: { verdict: string } } };
    };
    // garde de concurrence : on n'écrit que si la ligne est encore « traitee »
    expect(a.where).toEqual({ id: "o1", etat: "traitee" });
    expect(a.data.etat).toBe("corrigee");
    expect(a.data.details.suivi.verdict).toBe("corrigee");
  });

  it("n'interroge que les lignes « traitee » (validee_gsc / ecartee jamais relues)", async () => {
    const p = prismaDe({});
    await tacheSuiviCorrections({ prisma: p.prisma, maintenant: NOW, env });
    const arg = p.seoOpportunite.findMany.mock.calls[0]![0] as { where: { etat: string } };
    expect(arg.where.etat).toBe("traitee");
  });

  it("ignore les lignes dont l'action ne vise pas l'indexation", async () => {
    const p = prismaDe({
      opportunites: [ligne({ details: { action: "autre", suivi: { depuis: "2026-12-01" } } })],
    });
    await tacheSuiviCorrections({ prisma: p.prisma, maintenant: NOW, env });
    expect(p.updateMany).not.toHaveBeenCalled();
  });

  it("première vue : ancre `depuis` = passage à traitee + 1 jour, jamais creeLe", async () => {
    const p = prismaDe({
      opportunites: [
        ligne({
          details: { action: "redirection_301", adresses: ["/fr/a"] },
          misAJourLe: new Date("2026-12-28T08:00:00Z"),
          creeLe: new Date("2026-01-01T00:00:00Z"),
        }),
      ],
    });
    await tacheSuiviCorrections({ prisma: p.prisma, maintenant: NOW, env });
    const a = p.updateMany.mock.calls[0]![0] as {
      data: { details: { suivi: { depuis: string } } };
    };
    expect(a.data.details.suivi.depuis).toBe("2026-12-29");
  });

  it("table seo_urls_connues absente ⇒ repli sur la dernière GscInspection", async () => {
    const absente = Object.assign(new Error("absente"), { code: "P2021" });
    const p = prismaDe({
      opportunites: [ligne()],
      connues: absente,
      inspections: [
        { chemin: "/fr/a", couverture: "Indexée", inspecteLe: new Date("2026-12-27T00:00:00Z") },
        { chemin: "/fr/b", couverture: "Indexée", inspecteLe: new Date("2026-12-27T00:00:00Z") },
      ],
    });
    await tacheSuiviCorrections({ prisma: p.prisma, maintenant: NOW, env });
    expect(p.gscInspection.findMany).toHaveBeenCalled();
    const a = p.updateMany.mock.calls[0]![0] as { data: { etat: string } };
    expect(a.data.etat).toBe("corrigee");
  });

  it("adresses sans aucune inspection ⇒ inconnues, jamais corrigées (pas de verdict avant J+35)", async () => {
    const p = prismaDe({ opportunites: [ligne()] });
    await tacheSuiviCorrections({ prisma: p.prisma, maintenant: NOW, env });
    const a = p.updateMany.mock.calls[0]?.[0] as
      { data: { etat?: string; details: { suivi: { verdict?: string } } } } | undefined;
    expect(a?.data.etat ?? "traitee").toBe("traitee");
    expect(a?.data.details.suivi.verdict).toBeUndefined();
  });

  it("une panne de lecture ne fait rien écrire d'inventé", async () => {
    const p = prismaDe({ opportunites: [ligne()] });
    (p.seoOpportunite.findMany as ReturnType<typeof vi.fn>).mockRejectedValue(new Error("x"));
    await expect(
      tacheSuiviCorrections({ prisma: p.prisma, maintenant: NOW, env }),
    ).resolves.toMatchObject({
      issue: "saute",
      motif: "lecture_impossible",
    });
    expect(p.updateMany).not.toHaveBeenCalled();
  });

  it("écrit l'horodatage « mis à jour le » à la fin d'un passage réussi", async () => {
    const p = prismaDe({});
    await tacheSuiviCorrections({ prisma: p.prisma, maintenant: NOW, env });
    const a = p.upsert.mock.calls[0]![0] as {
      where: { key: string };
      update: { value: { majLe: string } };
    };
    expect(a.where.key).toBe("seo:suivi-corrections");
    expect(a.update.value.majLe).toBe(NOW.toISOString());
  });

  it("chantier d'un rapport d'équipe : suivi sans ligne SeoOpportunite", async () => {
    const p = prismaDe({
      rapports: [
        {
          key: "seo_equipe_rapport:2026-S49:routine",
          value: {
            rapport: {
              chantiers: [
                {
                  action: "redirection_301",
                  cibles: ["/fr/x"],
                  publie_le: "2026-12-01",
                  motif: "redirection",
                },
              ],
            },
          },
        },
      ],
      connues: [connue("/fr/x", "indexe")],
    });
    await tacheSuiviCorrections({ prisma: p.prisma, maintenant: NOW, env });
    const a = p.upsert.mock.calls[0]![0] as {
      update: { value: { chantiers: Record<string, { etat: string }> } };
    };
    expect(Object.values(a.update.value.chantiers)[0]?.etat).toBe("corrigee");
  });

  it("relit `details` juste avant d'écrire : une écriture intermédiaire d'une autre tâche n'est pas perdue", async () => {
    const l = ligne();
    const p = prismaDe({
      opportunites: [l],
      connues: [connue("/fr/a", "indexe"), connue("/fr/b", "indexe")],
      detailsFrais: { ...(l.details as object), ecritParK10: "garde" },
    });
    await tacheSuiviCorrections({ prisma: p.prisma, maintenant: NOW, env });
    const a = p.updateMany.mock.calls[0]![0] as {
      data: { details: { ecritParK10?: string; suivi: { verdict: string } } };
    };
    expect(a.data.details.ecritParK10).toBe("garde");
    expect(a.data.details.suivi.verdict).toBe("corrigee");
  });

  it("ligne devenue « validee_gsc » entre la lecture et l'écriture ⇒ rien n'est écrit", async () => {
    const p = prismaDe({
      opportunites: [ligne()],
      connues: [connue("/fr/a", "indexe"), connue("/fr/b", "indexe")],
    });
    (p.seoOpportunite.findUnique as ReturnType<typeof vi.fn>).mockResolvedValue({
      etat: "validee_gsc",
      details: {},
    });
    await tacheSuiviCorrections({ prisma: p.prisma, maintenant: NOW, env });
    expect(p.updateMany).not.toHaveBeenCalled();
  });

  it("chantier déjà « corrigee » ou « validee_gsc » dont le rapport sort des 8 derniers : conservé dans la clé", async () => {
    const suivi = { depuis: "2026-10-01", motif: "redirection" };
    const p = prismaDe({
      rapports: [],
      stamp: {
        majLe: "2026-12-22T00:00:00.000Z",
        chantiers: {
          "seo_equipe_rapport:2026-S40:routine#0": { etat: "corrigee", suivi, adresses: 2 },
          "seo_equipe_rapport:2026-S39:routine#1": { etat: "validee_gsc", suivi, adresses: 1 },
          "seo_equipe_rapport:2026-S38:routine#0": { etat: "traitee", suivi, adresses: 1 },
        },
      },
    });
    await tacheSuiviCorrections({ prisma: p.prisma, maintenant: NOW, env });
    const a = p.upsert.mock.calls[0]![0] as {
      update: { value: { chantiers: Record<string, { etat: string }> } };
    };
    const c = a.update.value.chantiers;
    expect(c["seo_equipe_rapport:2026-S40:routine#0"]?.etat).toBe("corrigee");
    expect(c["seo_equipe_rapport:2026-S39:routine#1"]?.etat).toBe("validee_gsc");
    // un chantier encore « traitee » dont le rapport n'est plus lu n'est plus suivi (rien à comparer)
    expect(c["seo_equipe_rapport:2026-S38:routine#0"]).toBeUndefined();
  });
});
