import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => {
  const entrees = new Map<string, Record<string, unknown>>();
  const traductions = new Map<string, Record<string, unknown>>();
  const verrous: string[] = [];
  const journal: string[] = [];
  return { entrees, traductions, verrous, journal };
});

vi.mock("@/lib/prisma", () => {
  const knowledgeEntry = {
    findUnique: vi.fn(async ({ where }: { where: { slug: string } }) => {
      h.journal.push("lecture");
      const e = h.entrees.get(where.slug);
      if (!e) return null;
      return {
        ...e,
        translations: h.traductions.has(where.slug) ? [h.traductions.get(where.slug)] : [],
      };
    }),
    findMany: vi.fn(async ({ where }: { where: { status: string } }) =>
      [...h.entrees.entries()]
        .filter(([, e]) => e.status === where.status)
        .map(([slug]) => ({ slug, translations: [h.traductions.get(slug)] })),
    ),
    upsert: vi.fn(
      async ({
        where,
        create,
        update,
      }: {
        where: { slug: string };
        create: Record<string, unknown>;
        update: Record<string, unknown>;
      }) => {
        const avant = h.entrees.get(where.slug);
        h.entrees.set(
          where.slug,
          avant ? { ...avant, ...update } : { ...create, id: `id-${where.slug}` },
        );
        return { id: `id-${where.slug}` };
      },
    ),
  };
  const knowledgeTranslation = {
    upsert: vi.fn(
      async ({
        create,
        update,
      }: {
        create: Record<string, unknown>;
        update: Record<string, unknown>;
      }) => {
        const slug = create.slug as string;
        h.traductions.set(slug, { ...(h.traductions.get(slug) ?? create), ...update });
        return {};
      },
    ),
  };
  const executeRaw = vi.fn(async (_s: TemplateStringsArray, ...v: unknown[]) => {
    h.verrous.push(String(v[0]));
    h.journal.push("verrou");
    return 0;
  });
  const tx = { knowledgeEntry, knowledgeTranslation, $executeRaw: executeRaw };
  return {
    prisma: {
      knowledgeEntry,
      knowledgeTranslation,
      $transaction: async (fn: (t: typeof tx) => unknown) => fn(tx),
    },
  };
});

import {
  departementsAvecFichePubliee,
  enregistrerFiche,
  lireEtatFiche,
  lireFichePubliee,
} from "../stockage";
import { CLES_SECTEURS, type FicheDepartement } from "../schema";

const preuve = {
  url: "https://www.insee.fr/fr/statistiques/1",
  organisme: "Insee",
  extrait: "Population de l'Ain en 2024 : 679 000 habitants",
  consulteLe: "2026-12-21",
};
function fiche(code = "01"): FicheDepartement {
  return {
    version: 1,
    code,
    secteurs: [{ cle: CLES_SECTEURS[0], preuve }],
    metiers: [],
    villes: [],
    chiffres: [],
    controle: { le: "2026-12-21T10:00:00.000Z", essais: 1, prochainEssaiLe: null, motifs: [] },
  };
}

beforeEach(() => {
  h.entrees.clear();
  h.traductions.clear();
  h.verrous.length = 0;
  h.journal.length = 0;
  delete process.env.DATABASE_URL;
});

describe("stockage de la fiche", () => {
  it("refuse une fiche que le schéma rejette (forme_invalide), sans rien écrire", async () => {
    const f = fiche();
    f.villes = Array.from({ length: 13 }, (_, i) => ({
      nom: `Ville ${i}`,
      slug: null,
      preuve: null,
    })) as FicheDepartement["villes"];
    const r = await enregistrerFiche(f, "published");
    expect(r).toEqual({ ecrit: false, raison: "forme_invalide" });
    expect(h.entrees.size).toBe(0);
  });
  it("crée l'entrée interne (dept_brief, team, internal), sans expiresAt, relecture à 12 mois", async () => {
    const r = await enregistrerFiche(fiche(), "published", new Date("2026-12-21T10:00:00Z"));
    expect(r).toEqual({ ecrit: true, statut: "published" });
    const e = h.entrees.get("fiche-departement-01")!;
    expect(e).toMatchObject({
      type: "dept_brief",
      domain: "commercial",
      audience: "team",
      confidentiality: "internal",
      status: "published",
    });
    expect("expiresAt" in e).toBe(false);
    expect((e.reviewDueAt as Date).toISOString()).toBe("2027-12-21T10:00:00.000Z");
    const t = h.traductions.get("fiche-departement-01")!;
    expect(t.bodyJson).toEqual(fiche());
    expect(typeof t.body).toBe("string");
    expect(String(t.body).length).toBeGreaterThan(0);
  });
  it("lit la fiche publiée, validée par Zod", async () => {
    await enregistrerFiche(fiche("2A"), "published");
    expect((await lireFichePubliee("2A"))?.code).toBe("2A");
    expect(await lireFichePubliee("01")).toBeNull();
    expect(await lireFichePubliee("99")).toBeNull();
    expect(await lireFichePubliee("../x")).toBeNull();
  });
  it("un brouillon n'est pas lu comme publié, mais son état est lisible", async () => {
    await enregistrerFiche(fiche(), "draft");
    expect(await lireFichePubliee("01")).toBeNull();
    expect(await lireEtatFiche("01")).toMatchObject({ statut: "draft" });
  });
  it("JSON invalide en base = null", async () => {
    await enregistrerFiche(fiche(), "published");
    h.traductions.get("fiche-departement-01")!.bodyJson = { n: "importe quoi" };
    expect(await lireFichePubliee("01")).toBeNull();
    expect(await lireEtatFiche("01")).toEqual({ statut: "published", fiche: null });
  });
  it("une fiche rangée sous un autre code que son slug est refusée", async () => {
    await enregistrerFiche(fiche(), "published");
    h.traductions.get("fiche-departement-01")!.bodyJson = fiche("69");
    expect(await lireFichePubliee("01")).toBeNull();
  });
  it("verrou consultatif par slug, posé AVANT la lecture de l'état (point 5)", async () => {
    await enregistrerFiche(fiche("69"), "draft");
    expect(h.verrous).toEqual(["fiche_departement_ecriture:fiche-departement-69"]);
    expect(h.journal.slice(0, 2)).toEqual(["verrou", "lecture"]);
  });
  it("entrée supprimée (deletedAt) = retirée à la main : écriture refusée, lue comme archivée (point 6)", async () => {
    await enregistrerFiche(fiche(), "draft");
    h.entrees.get("fiche-departement-01")!.deletedAt = new Date();
    const avant = JSON.stringify(h.traductions.get("fiche-departement-01"));
    expect(await enregistrerFiche(fiche(), "draft")).toEqual({ ecrit: false, raison: "archivee" });
    expect(await enregistrerFiche(fiche(), "published")).toEqual({
      ecrit: false,
      raison: "archivee",
    });
    expect(JSON.stringify(h.traductions.get("fiche-departement-01"))).toBe(avant);
    expect(await lireEtatFiche("01")).toMatchObject({ statut: "archived" });
    expect(await lireFichePubliee("01")).toBeNull();
  });
  it("une fiche publiée n'est jamais remplacée par une autre publiée (point 7)", async () => {
    await enregistrerFiche(fiche(), "published", new Date("2026-01-01T00:00:00Z"));
    const r = await enregistrerFiche({ ...fiche(), secteurs: [] }, "published");
    expect(r).toEqual({ ecrit: false, raison: "publiee_existante" });
    expect((await lireFichePubliee("01"))?.secteurs).toHaveLength(1);
    expect((h.entrees.get("fiche-departement-01")!.publishedAt as Date).toISOString()).toBe(
      "2026-01-01T00:00:00.000Z",
    );
  });
  it("une fiche publiée n'est jamais remplacée par un brouillon", async () => {
    await enregistrerFiche(fiche(), "published");
    const r = await enregistrerFiche({ ...fiche(), secteurs: [] }, "draft");
    expect(r).toEqual({ ecrit: false, raison: "publiee_existante" });
    expect((await lireFichePubliee("01"))?.secteurs).toHaveLength(1);
  });
  it("une fiche archivée n'est jamais réécrite, ni en brouillon ni en publié", async () => {
    await enregistrerFiche(fiche(), "published");
    h.entrees.get("fiche-departement-01")!.status = "archived";
    const avant = JSON.stringify(h.traductions.get("fiche-departement-01"));
    expect(await enregistrerFiche(fiche(), "draft")).toEqual({ ecrit: false, raison: "archivee" });
    expect(await enregistrerFiche(fiche(), "published")).toEqual({
      ecrit: false,
      raison: "archivee",
    });
    expect(JSON.stringify(h.traductions.get("fiche-departement-01"))).toBe(avant);
    expect(await lireFichePubliee("01")).toBeNull();
  });
  it("un brouillon peut être remplacé par un autre brouillon, puis par une fiche publiée", async () => {
    await enregistrerFiche(fiche(), "draft");
    expect((await enregistrerFiche(fiche(), "draft")).ecrit).toBe(true);
    expect((await enregistrerFiche(fiche(), "published")).ecrit).toBe(true);
    expect(await lireFichePubliee("01")).not.toBeNull();
  });
  it("code inconnu : refus sans écriture", async () => {
    expect(await enregistrerFiche(fiche("99"), "published")).toEqual({
      ecrit: false,
      raison: "code_invalide",
    });
    expect(h.entrees.size).toBe(0);
  });
  it("liste des départements publiés (triée, fiches valides seulement)", async () => {
    await enregistrerFiche(fiche("69"), "published");
    await enregistrerFiche(fiche("01"), "published");
    await enregistrerFiche(fiche("13"), "draft");
    expect(await departementsAvecFichePubliee()).toEqual(["01", "69"]);
  });
  it("build (stub.invalid) : lectures vides, aucune écriture", async () => {
    process.env.DATABASE_URL = "postgresql://stub:stub@stub.invalid:5432/stub";
    expect(await lireFichePubliee("01")).toBeNull();
    expect(await departementsAvecFichePubliee()).toEqual([]);
    expect(await enregistrerFiche(fiche(), "published")).toEqual({ ecrit: false, raison: "stub" });
    expect(h.entrees.size).toBe(0);
  });
});
