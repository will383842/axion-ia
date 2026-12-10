import { describe, expect, it, vi } from "vitest";
import { suiviCorrectionsActif, tacheSuiviCorrections } from "../tache";

const NOW = new Date("2026-12-29T10:00:00Z");

function prismaDe(opts: {
  opportunites?: unknown[];
  connues?: unknown[] | Error;
  inspections?: unknown[];
  rapports?: unknown[];
  stamp?: unknown;
}) {
  const updateMany = vi.fn().mockResolvedValue({ count: 1 });
  const upsert = vi.fn().mockResolvedValue({});
  const seoOpportunite = {
    findMany: vi.fn().mockResolvedValue(opts.opportunites ?? []),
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
  it("un chantier au verdict rendu dont le rapport sort des 8 derniers est conservé", async () => {
    const p = prismaDe({
      rapports: [],
      stamp: {
        chantiers: {
          "seo_equipe_rapport:2026-S40:routine#0": {
            etat: "corrigee",
            suivi: { depuis: "2026-10-01" },
            adresses: 3,
          },
        },
      },
    });
    await tacheSuiviCorrections({ prisma: p.prisma, maintenant: NOW, env });
    const a = p.upsert.mock.calls[0]![0] as {
      update: { value: { chantiers: Record<string, { etat: string }> } };
    };
    expect(a.update.value.chantiers["seo_equipe_rapport:2026-S40:routine#0"]?.etat).toBe(
      "corrigee",
    );
  });

  it("relit `details` avant d'écrire : une écriture concurrente n'est pas perdue", async () => {
    const p = prismaDe({
      opportunites: [ligne({ details: { action: "redirection_301", adresses: ["/fr/a"] } })],
      connues: [connue("/fr/a", "indexe")],
    });
    p.seoOpportunite.findMany
      .mockResolvedValueOnce([
        ligne({ details: { action: "redirection_301", adresses: ["/fr/a"] } }),
      ])
      .mockResolvedValue([
        {
          id: "o1",
          details: { action: "redirection_301", adresses: ["/fr/a"], ecritParK10: true },
        },
      ]);
    await tacheSuiviCorrections({ prisma: p.prisma, maintenant: NOW, env });
    const a = p.updateMany.mock.calls[0]![0] as { data: { details: Record<string, unknown> } };
    expect(a.data.details["ecritParK10"]).toBe(true);
  });
});
