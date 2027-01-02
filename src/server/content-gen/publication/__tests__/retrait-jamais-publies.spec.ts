/* eslint-disable @typescript-eslint/no-explicit-any -- base en mémoire minimale */
import { describe, expect, it, vi } from "vitest";
import {
  listerCandidatsRetrait,
  retirerJamaisPublies,
  sortieReduite,
} from "../retrait-jamais-publies";
import { CLE_RETIRE, PREFIXE_NOTE_RETRAIT } from "../retrait-marque";

const MAINTENANT = new Date("2027-01-01T12:00:00Z");
const ilYA = (jours: number) => new Date(MAINTENANT.getTime() - jours * 86_400_000);

type Fiche = {
  id: string;
  status: string;
  promotedToTier1At: Date | null;
  reviewedAt: Date | null;
  reviewNotes: string | null;
  job: {
    id: string;
    status: string;
    contentType: string;
    createdAt: Date;
    updatedAt: Date;
    outputBlogPostId: string | null;
    inputPayload: Record<string, unknown>;
    outputJsonRaw: Record<string, unknown>;
  };
};

function fiche(n: number, p: Partial<Fiche> = {}, j: Partial<Fiche["job"]> = {}): Fiche {
  return {
    id: `r${n}`,
    status: "approved",
    promotedToTier1At: null,
    reviewedAt: ilYA(30),
    reviewNotes: null,
    ...p,
    job: {
      id: `j${n}`,
      status: "needs_review",
      contentType: "blog_article",
      createdAt: ilYA(40),
      updatedAt: ilYA(30),
      outputBlogPostId: null,
      inputPayload: { primaryKeyword: `mot clé numéro ${n}` },
      outputJsonRaw: {
        title: `Titre ${n}`,
        slug: `titre-${n}`,
        bodyHtml: `<p>Texte ${n}</p>`,
        excerpt: "extrait",
        faq: [{ q: "a", a: "b" }],
      },
      ...j,
    },
  };
}

/** Base en mémoire : applique les conditions que le code met dans `where`. */
function base(
  fiches: Fiche[],
  o: {
    articles?: string[];
    faqs?: string[];
    traductions?: string[];
    historique?: string[];
  } = {},
) {
  const convient = (f: Fiche, w: any): boolean => {
    if (w.id !== undefined && f.id !== w.id) return false;
    if (w.status !== undefined && f.status !== w.status) return false;
    if (w.promotedToTier1At === null && f.promotedToTier1At !== null) return false;
    if (w.reviewedAt?.lt && !(f.reviewedAt && f.reviewedAt < w.reviewedAt.lt)) return false;
    return !w.job || jobConvient(f, w.job.is ?? w.job);
  };
  const jobConvient = (f: Fiche, w: any): boolean => {
    if (w.id !== undefined && f.job.id !== w.id) return false;
    if (w.status?.in && !w.status.in.includes(f.job.status)) return false;
    if (w.outputBlogPostId === null && f.job.outputBlogPostId !== null) return false;
    if (w.createdAt?.lt && !(f.job.createdAt < w.createdAt.lt)) return false;
    return true;
  };
  const ecritures = { fiches: 0, jobs: 0 };
  const db: any = {
    reviewQueue: {
      findMany: async ({ where }: any) => structuredClone(fiches.filter((f) => convient(f, where))),
      updateMany: async ({ where, data }: any) => {
        const l = fiches.filter((f) => convient(f, where));
        for (const f of l) Object.assign(f, data);
        ecritures.fiches += l.length;
        return { count: l.length };
      },
    },
    contentGenJob: {
      updateMany: async ({ where, data }: any) => {
        const l = fiches.filter((f) => jobConvient(f, where));
        for (const f of l) Object.assign(f.job, data);
        ecritures.jobs += l.length;
        return { count: l.length };
      },
    },
    article: {
      findMany: async ({ where }: any) =>
        (o.articles ?? [])
          .filter((id) => where.generatedByJobId.in.includes(id))
          .map((id) => ({ generatedByJobId: id })),
    },
    fAQ: {
      findMany: async ({ where }: any) =>
        (o.faqs ?? [])
          .filter((id) => where.generatedByJobId.in.includes(id))
          .map((id) => ({ generatedByJobId: id })),
    },
    articleTranslation: {
      findMany: async ({ where }: any) =>
        (o.traductions ?? []).filter((s) => where.slug.in.includes(s)).map((slug) => ({ slug })),
    },
    articleSlugHistory: {
      findMany: async ({ where }: any) =>
        (o.historique ?? [])
          .filter((s) => where.oldSlug.in.includes(s))
          .map((oldSlug) => ({ oldSlug })),
    },
    /** Transaction : tout ou rien. */
    $transaction: async (fn: any) => {
      const avant = structuredClone(fiches);
      try {
        return await fn(db);
      } catch (e) {
        fiches.splice(0, fiches.length, ...avant);
        throw e;
      }
    },
  };
  return { db, fiches, ecritures };
}

const libre: (reviewId: string) => Promise<boolean> = async () => false;
const deps = { enVol: libre, maintenant: MAINTENANT };
const ids = async (db: any, d = deps) =>
  (await listerCandidatsRetrait(db, d)).lignes.map((l) => l.jobId);

describe("sélection des anciens articles jamais publiés", () => {
  it("prend une fiche approuvée ancienne, sans article", async () => {
    const b = base([
      fiche(1),
      fiche(2, {}, { status: "approved" }),
      fiche(3, {}, { status: "publishing" }),
    ]);
    expect(await ids(b.db)).toEqual(["j1", "j2", "j3"]);
  });

  const exclusions: Array<[string, Fiche]> = [
    ["fiche non approuvée", fiche(9, { status: "pending" })],
    ["fiche promue", fiche(9, { promotedToTier1At: ilYA(20) })],
    ["approbation de 14 jours ou moins", fiche(9, { reviewedAt: ilYA(13) })],
    ["approbation sans date", fiche(9, { reviewedAt: null })],
    ["tâche de 14 jours ou moins", fiche(9, {}, { createdAt: ilYA(13) })],
    ["tâche publiée", fiche(9, {}, { status: "published" })],
    ["tâche en échec", fiche(9, {}, { status: "failed" })],
    ["tâche en quarantaine", fiche(9, {}, { status: "quarantined_critical" })],
    ["tâche avec article de sortie", fiche(9, {}, { outputBlogPostId: "a" })],
    [
      "mise à jour d'un article en ligne",
      fiche(9, {}, { inputPayload: { refreshArticleId: "a" } }),
    ],
  ];
  it.each(exclusions)("exclut : %s", async (_, f) => {
    expect(await ids(base([fiche(1), f]).db)).toEqual(["j1"]);
  });

  it("exclut la tâche d'où vient un article", async () => {
    expect(await ids(base([fiche(1), fiche(2)], { articles: ["j2"] }).db)).toEqual(["j1"]);
  });
  it("exclut la tâche d'où vient une FAQ", async () => {
    expect(await ids(base([fiche(1), fiche(2)], { faqs: ["j2"] }).db)).toEqual(["j1"]);
  });
  it("exclut l'adresse déjà prise par un article ou une traduction", async () => {
    const b = base([fiche(1), fiche(2)], { traductions: ["mot-cle-numero-2"] });
    expect(await ids(b.db)).toEqual(["j1"]);
  });
  it("exclut l'adresse gardée dans l'historique", async () => {
    const b = base([fiche(1), fiche(2)], { historique: ["mot-cle-numero-2"] });
    expect(await ids(b.db)).toEqual(["j1"]);
  });
  it("exclut la fiche en cours de publication ou en file", async () => {
    const b = base([fiche(1), fiche(2)]);
    expect(await ids(b.db, { ...deps, enVol: async (id: string) => id === "r2" })).toEqual(["j1"]);
  });
  it("Redis muet : rien n'est rendu", async () => {
    const enVol = vi.fn().mockRejectedValue(new Error("redis_delai : getJob"));
    await expect(listerCandidatsRetrait(base([fiche(1)]).db, { ...deps, enVol })).rejects.toThrow(
      "redis_delai",
    );
  });
  it("200 au plus, le total reste dit", async () => {
    const l = await listerCandidatsRetrait(
      base(Array.from({ length: 205 }, (_, i) => fiche(i))).db,
      deps,
    );
    expect([l.lignes.length, l.total]).toEqual([200, 205]);
  });
});

describe("retrait", () => {
  async function demande(b: ReturnType<typeof base>) {
    const l = await listerCandidatsRetrait(b.db, deps);
    return { nombre: l.lignes.length, empreinte: l.empreinte };
  }

  it("neutralise : fiche refusée, tâche annulée, texte effacé, le reste intact", async () => {
    const b = base([fiche(1, { reviewNotes: "note d'avant" })]);
    const avant = structuredClone(b.fiches[0]!);
    const r = await retirerJamaisPublies(b.db, await demande(b), deps);
    expect(r).toEqual({ ok: true, nombre: 1, jobIds: ["j1"] });
    const f = b.fiches[0]!;
    expect(f.status).toBe("rejected");
    expect(f.reviewNotes).toBe(`${PREFIXE_NOTE_RETRAIT}01/01/2027.\nnote d'avant`);
    expect(f.reviewedAt).toEqual(avant.reviewedAt);
    expect(f.job.status).toBe("cancelled");
    expect(f.job.updatedAt).toEqual(avant.job.updatedAt);
    expect(f.job.inputPayload).toEqual(avant.job.inputPayload);
    expect(f.job.outputJsonRaw).toEqual({
      title: "Titre 1",
      contentType: "blog_article",
      primaryKeyword: "mot clé numéro 1",
      [CLE_RETIRE]: true,
    });
  });

  it("double clic : le second ne fait rien", async () => {
    const b = base([fiche(1)]);
    const d = await demande(b);
    await retirerJamaisPublies(b.db, d, deps);
    expect(await retirerJamaisPublies(b.db, d, deps)).toMatchObject({ ok: false });
    expect(b.ecritures).toEqual({ fiches: 1, jobs: 1 });
  });

  it("mauvais nombre : rien", async () => {
    const b = base([fiche(1), fiche(2)]);
    const d = await demande(b);
    expect(await retirerJamaisPublies(b.db, { ...d, nombre: 1 }, deps)).toMatchObject({
      ok: false,
      raison: "nombre",
    });
    expect(b.ecritures).toEqual({ fiches: 0, jobs: 0 });
  });

  it("liste changée depuis l'affichage : rien", async () => {
    const b = base([fiche(1), fiche(2)]);
    const d = await demande(b);
    b.fiches[1]!.id = "r3";
    expect(await retirerJamaisPublies(b.db, d, deps)).toMatchObject({
      ok: false,
      raison: "liste",
    });
    expect(b.ecritures).toEqual({ fiches: 0, jobs: 0 });
  });

  it("un compte qui diffère annule tout", async () => {
    const b = base([fiche(1), fiche(2)]);
    const d = await demande(b);
    const vrai = b.db.contentGenJob.updateMany;
    b.db.contentGenJob.updateMany = async (a: any) =>
      a.where.id === "j2" ? { count: 0 } : vrai(a);
    expect(await retirerJamaisPublies(b.db, d, deps)).toMatchObject({ ok: false, raison: "liste" });
    expect(b.fiches.map((f) => [f.status, f.job.status])).toEqual([
      ["approved", "needs_review"],
      ["approved", "needs_review"],
    ]);
  });

  it("un article publié entre la liste et la transaction annule tout", async () => {
    const articles: string[] = [];
    const b = base([fiche(1)], { articles });
    const d = await demande(b);
    const tx = b.db.$transaction;
    b.db.$transaction = async (fn: any) => {
      articles.push("j1");
      return tx(fn);
    };
    expect(await retirerJamaisPublies(b.db, d, deps)).toMatchObject({ ok: false });
    expect(b.fiches[0]!.status).toBe("approved");
  });

  it("Redis muet : rien", async () => {
    const b = base([fiche(1)]);
    const d = await demande(b);
    const enVol = async () => {
      throw new Error("redis_absent : file");
    };
    await expect(retirerJamaisPublies(b.db, d, { ...deps, enVol })).rejects.toThrow("redis_absent");
    expect(b.ecritures).toEqual({ fiches: 0, jobs: 0 });
  });

  it("le mot-clé résolu pendant la génération est gardé", () => {
    expect(
      sortieReduite({
        contentType: "qa_derived",
        inputPayload: {},
        outputJsonRaw: {
          title: "T",
          contexteGeneration: { resolvedKeyword: "k" },
          primaryKeyword: "q ?",
        },
      }),
    ).toEqual({ title: "T", contentType: "qa_derived", primaryKeyword: "k", [CLE_RETIRE]: true });
  });
});

describe("retouche entre l'affichage et le clic", () => {
  const retoucher = (b: ReturnType<typeof base>) => {
    const job = b.fiches[0]!.job;
    job.outputJsonRaw.excerpt = "extrait retouché";
    job.updatedAt = MAINTENANT;
  };
  const demander = async (b: ReturnType<typeof base>) => {
    const l = await listerCandidatsRetrait(b.db, deps);
    return { nombre: l.lignes.length, empreinte: l.empreinte };
  };

  it("après l'affichage : refusé, le texte reste", async () => {
    const b = base([fiche(1)]);
    const d = await demander(b);
    retoucher(b);
    expect(await retirerJamaisPublies(b.db, d, deps)).toMatchObject({ ok: false, raison: "liste" });
    expect(b.ecritures).toEqual({ fiches: 0, jobs: 0 });
  });

  it("entre la liste et la transaction : refusé, le texte reste", async () => {
    const b = base([fiche(1)]);
    const d = await demander(b);
    const tx = b.db.$transaction;
    b.db.$transaction = async (fn: any) => {
      retoucher(b);
      return tx(fn);
    };
    expect(await retirerJamaisPublies(b.db, d, deps)).toMatchObject({ ok: false, raison: "liste" });
    expect(b.fiches[0]!.job.outputJsonRaw.excerpt).toBe("extrait retouché");
    expect(b.fiches[0]!.status).toBe("approved");
  });
});
