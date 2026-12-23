import { describe, expect, it } from "vitest";
import { ecrireImport } from "../ecrire";
import { lireExport, estRefus, type LectureExport } from "../lecture";

const FICHIERS = [
  { nom: "G.csv", texte: "Date,Non valides,Valides\n2026-12-06,3,4100\n2026-12-07,2,4120\n" },
  { nom: "M.csv", texte: "Propriété,Valeur\nAmélioration,Offres d'emploi\n" },
];

function faux() {
  const motifs = new Map<string, number>();
  const empreintes = new Set<string>();
  const tx = {
    seoImportGsc: {
      findUnique: async ({ where }: { where: { empreinte: string } }) =>
        empreintes.has(where.empreinte) ? { id: "x" } : null,
      create: async ({ data }: { data: { empreinte: string } }) => {
        empreintes.add(data.empreinte);
        return {};
      },
    },
    seoMotifJour: {
      upsert: async ({
        where,
        create,
        update,
      }: {
        where: { date_source_motif_famille: unknown };
        create: { nombre: number };
        update: { nombre: number };
      }) => {
        const k = JSON.stringify(where.date_source_motif_famille);
        motifs.set(k, motifs.has(k) ? update.nombre : create.nombre);
        return {};
      },
    },
    seoUrlConnue: { createMany: async () => ({}), updateMany: async () => ({}) },
  };
  return {
    motifs,
    prisma: { $transaction: async (f: (t: typeof tx) => unknown) => f(tx) } as never,
  };
}

describe("écriture N12", () => {
  const l = lireExport(FICHIERS);
  it("écrit enrichi:<type>:<etat> en source csv, sans adresse ni table nouvelle", async () => {
    expect(estRefus(l)).toBe(false);
    const { motifs, prisma } = faux();
    const r = await ecrireImport(prisma, l as LectureExport, {
      empreinte: "a",
      jour: "2026-12-08",
    });
    expect(r.issue).toBe("fait");
    const cles = [...motifs.keys()].map((k) => JSON.parse(k));
    expect(cles.every((c) => c.source === "csv" && c.famille === "")).toBe(true);
    expect(new Set(cles.map((c) => c.motif))).toEqual(
      new Set(["enrichi:offre_emploi:valide", "enrichi:offre_emploi:invalide"]),
    );
    expect(motifs.size).toBe(4);
  });
  it("un libellé de problème très long tient dans la colonne (120 caractères)", async () => {
    const { motifs, prisma } = faux();
    const long = {
      ...(l as LectureExport),
      problemes: [{ probleme: "a".repeat(200), elements: 1 }],
    };
    await ecrireImport(prisma, long, { empreinte: "c", jour: "2026-12-08" });
    const longueurs = [...motifs.keys()].map((k) => (JSON.parse(k).motif as string).length);
    expect(Math.max(...longueurs)).toBe(120);
  });
  it("réimport du même fichier : rien n'est doublé", async () => {
    const { motifs, prisma } = faux();
    await ecrireImport(prisma, l as LectureExport, { empreinte: "a", jour: "2026-12-08" });
    const r = await ecrireImport(prisma, l as LectureExport, {
      empreinte: "a",
      jour: "2026-12-08",
    });
    expect(r.issue).toBe("deja_importe");
    expect(motifs.size).toBe(4);
  });
  it("même contenu, autre empreinte : mêmes clés (mise à jour, pas de doublon)", async () => {
    const { motifs, prisma } = faux();
    await ecrireImport(prisma, l as LectureExport, { empreinte: "a", jour: "2026-12-08" });
    await ecrireImport(prisma, l as LectureExport, { empreinte: "b", jour: "2026-12-09" });
    expect(motifs.size).toBe(4);
  });
});
