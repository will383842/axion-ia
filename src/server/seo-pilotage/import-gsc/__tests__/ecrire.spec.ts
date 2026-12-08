import { describe, expect, it, vi } from "vitest";
import { empreinteDepot, ecrireImport } from "../ecrire";
import { estRefus, lireExport } from "../lecture";
import { APERCU_FR, MOTIF_FR } from "./fixtures";

function faux(opts: { tableAbsente?: boolean } = {}) {
  const imports = new Map<string, Record<string, unknown>>();
  const motifs = new Map<string, number>();
  const urls = new Map<string, Record<string, unknown>>();
  const ecritures = { total: 0 };
  const tx = {
    seoImportGsc: {
      findUnique: vi.fn(async (a: { where: { empreinte: string } }) => {
        if (opts.tableAbsente) throw Object.assign(new Error("x"), { code: "P2021" });
        return imports.get(a.where.empreinte) ?? null;
      }),
      create: vi.fn(async (a: { data: { empreinte: string } }) => {
        ecritures.total += 1;
        imports.set(a.data.empreinte, a.data);
        return a.data;
      }),
    },
    seoMotifJour: {
      upsert: vi.fn(
        async (a: {
          where: {
            date_source_motif_famille: {
              date: Date;
              source: string;
              motif: string;
              famille: string;
            };
          };
          create: { nombre: number };
          update: { nombre: number };
        }) => {
          ecritures.total += 1;
          const k = a.where.date_source_motif_famille;
          const cle = `${k.date.toISOString().slice(0, 10)}|${k.source}|${k.motif}|${k.famille}`;
          motifs.set(cle, motifs.has(cle) ? a.update.nombre : a.create.nombre);
          return {};
        },
      ),
    },
    seoUrlConnue: {
      createMany: vi.fn(async (a: { data: Array<{ adresse: string; chemin: string }> }) => {
        ecritures.total += 1;
        for (const d of a.data) if (!urls.has(d.adresse)) urls.set(d.adresse, { ...d });
        return {};
      }),
      updateMany: vi.fn(
        async (a: { where: { adresse: { in: string[] } }; data: Record<string, unknown> }) => {
          ecritures.total += 1;
          for (const ad of a.where.adresse.in) Object.assign(urls.get(ad) ?? {}, a.data);
          return {};
        },
      ),
    },
  };
  const options: unknown[] = [];
  const prisma = {
    $transaction: async (f: (t: typeof tx) => unknown, o?: unknown) => {
      options.push(o);
      return f(tx);
    },
  } as never;
  return { prisma, imports, motifs, urls, ecritures, options };
}

const lire = (fichiers: Parameters<typeof lireExport>[0]) => {
  const l = lireExport(fichiers);
  if (estRefus(l)) throw new Error(l.refus);
  return l;
};

describe("ecrireImport", () => {
  it("la transaction porte un délai de 30 s (≈ 340 upserts : les 5 s par défaut de Prisma ne suffisent pas)", async () => {
    const { prisma, options } = faux();
    await ecrireImport(prisma, lire(MOTIF_FR), {
      empreinte: empreinteDepot(MOTIF_FR),
      jour: "2026-12-08",
    });
    expect((options[0] as { timeout: number }).timeout).toBeGreaterThanOrEqual(30_000);
  });
  it("motif : journal, série quotidienne, adresses de l'inventaire (hôtes étrangers comptés refusés)", async () => {
    const { prisma, imports, motifs, urls } = faux();
    const r = await ecrireImport(prisma, lire(MOTIF_FR), {
      empreinte: empreinteDepot(MOTIF_FR),
      jour: "2026-12-08",
    });
    expect(r).toMatchObject({ issue: "fait", statut: "partiel", refusees: 1 });
    expect([...imports.values()][0]).toMatchObject({
      type: "gsc_pages_motif",
      motif: "introuvable_404",
      nbRefusees: 1,
      statut: "partiel",
    });
    expect(motifs.get("2026-12-07|csv|introuvable_404|")).toBe(1670);
    expect([...urls.keys()].sort()).toEqual([
      "http://www.axion-ia.com/fr/a?a=1&b=2",
      "https://axion-ia.com/fr/blog/%E9t%E9",
    ]);
    expect([...urls.values()][0]).toMatchObject({ motifCsv: "introuvable_404" });
    // Le journal ne garde que des compteurs.
    expect(JSON.stringify([...imports.values()])).not.toContain("axion-ia.com");
  });

  it("aperçu : totaux indexés / non indexés + raisons au jour de l'export", async () => {
    const { prisma, motifs, urls } = faux();
    await ecrireImport(prisma, lire(APERCU_FR), {
      empreinte: empreinteDepot(APERCU_FR),
      jour: "2026-12-08",
    });
    expect(motifs.get("2026-12-07|csv|indexe|")).toBe(4522);
    expect(motifs.get("2026-12-07|csv|non_indexe|")).toBe(4012);
    expect(motifs.get("2026-12-08|csv|explore_non_indexe|")).toBe(2181);
    expect(urls.size).toBe(0);
  });

  it("même fichier deux fois : une seule ligne de journal, « déjà importé », aucune autre écriture", async () => {
    const { prisma, imports, ecritures } = faux();
    const o = { empreinte: empreinteDepot(MOTIF_FR), jour: "2026-12-08" };
    await ecrireImport(prisma, lire(MOTIF_FR), o);
    const apres1 = ecritures.total;
    expect(await ecrireImport(prisma, lire(MOTIF_FR), o)).toEqual({ issue: "deja_importe" });
    expect(imports.size).toBe(1);
    expect(ecritures.total).toBe(apres1);
  });

  it("l'empreinte ne dépend pas de l'ordre des fichiers", () => {
    expect(empreinteDepot(MOTIF_FR)).toBe(empreinteDepot([...MOTIF_FR].reverse()));
    expect(empreinteDepot(MOTIF_FR)).not.toBe(empreinteDepot(APERCU_FR));
  });

  it("table absente : « indisponible », jamais une erreur", async () => {
    const { prisma } = faux({ tableAbsente: true });
    expect(
      await ecrireImport(prisma, lire(MOTIF_FR), { empreinte: "e", jour: "2026-12-08" }),
    ).toEqual({
      issue: "indisponible",
    });
  });
});
