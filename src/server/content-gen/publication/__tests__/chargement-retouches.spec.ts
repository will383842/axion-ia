import { describe, expect, it, vi } from "vitest";

vi.mock("@sentry/nextjs", () => ({ captureException: vi.fn() }));
vi.mock("@/lib/prisma", () => ({ prisma: {} }));
vi.mock("@/server/content-gen/shared/activity-log", () => ({ logActivity: vi.fn() }));
const requireAdmin = vi.fn();
vi.mock("@/server/actions/content-gen/_auth", () => ({ requireAdmin: () => requireAdmin() }));

import { ZodError } from "zod";
import { controlerSurfacePublication } from "../../quality/barrieres-publication";
import {
  fusionnerRetouche,
  messageErreurChargement,
  NOTE_ECARTEMENT,
  PLAFOND_ENTREES,
  appliquerRetouches,
  apercevoirRetouches,
  type PortChargement,
} from "../chargement-retouches";
import { CLE_RETOUCHE_CHARGEE_LE } from "../marqueur-retouche";

interface Fiche {
  id: string;
  jobId: string;
  status: string;
  promotedToTier1At: Date | null;
  reviewNotes: string | null;
  reviewedBy?: string | null;
  reviewedAt: Date;
  raw: Record<string, unknown>;
}

function monde(fiches: Fiche[], publies: string[] = []) {
  const ecritures = { jobs: 0, files: 0, verrous: [] as string[] };
  const lire = () => ({
    reviewQueue: {
      findMany: async ({ where }: { where: { id: { in: string[] } } }) =>
        fiches
          .filter((f) => where.id.in.includes(f.id))
          .map((f) => ({ ...f, job: { outputJsonRaw: f.raw } })),
      updateMany: async ({
        where,
        data,
      }: {
        where: { id: string };
        data: { status: string; reviewNotes: string; reviewedAt?: Date; reviewedBy?: string };
      }) => {
        const f = fiches.find((x) => x.id === where.id && x.status === "approved");
        if (!f) return { count: 0 };
        f.status = data.status;
        f.reviewNotes = data.reviewNotes;
        if (data.reviewedAt) f.reviewedAt = data.reviewedAt;
        if (data.reviewedBy) f.reviewedBy = data.reviewedBy;
        ecritures.files++;
        return { count: 1 };
      },
    },
    article: {
      findMany: async ({ where }: { where: { generatedByJobId: { in: string[] } } }) =>
        publies
          .filter((j) => where.generatedByJobId.in.includes(j))
          .map((j) => ({ generatedByJobId: j })),
    },
    contentGenJob: {
      update: async ({
        where,
        data,
      }: {
        where: { id: string };
        data: { outputJsonRaw: Record<string, unknown> };
      }) => {
        const f = fiches.find((x) => x.jobId === where.id)!;
        f.raw = data.outputJsonRaw;
        ecritures.jobs++;
      },
    },
  });
  const db = {
    ...lire(),
    $transaction: async (fn: (tx: unknown) => unknown) =>
      fn({
        ...lire(),
        verrouiller: async (id: string) => {
          ecritures.verrous.push(id);
        },
      }),
  };
  return { db: db as unknown as PortChargement, ecritures };
}

const fiche = (id: string, extra: Partial<Fiche> = {}): Fiche => ({
  id,
  jobId: `job-${id}`,
  status: "approved",
  promotedToTier1At: null,
  reviewNotes: null,
  reviewedAt: new Date("2026-12-01T10:00:00Z"),
  raw: {
    title: "Titre de test",
    bodyHtml: "<p>Ancien</p>",
    directAnswer: "Ancienne réponse",
    metaDescription: "Ancienne méta",
    metaTitle: "Ancien meta titre",
    keyTakeaway: "Ancien point clé",
    wordCount: 1,
    readingTimeMinutes: 1,
    faq: [{ question: "q", answer: "a" }],
    bodyText: "Ancien",
    heroImageAlt: "alt",
    primaryKeyword: "mot",
  },
  ...extra,
});

const retouche = (id: string, extra = {}) => ({
  id,
  verdict: "RETOUCHE",
  texte_corrige: "<p>Texte de test</p>",
  ...extra,
});

describe("chargement des retouches", () => {
  it("la fusion garde les autres clés, recalcule les dérivées, ne touche ni status ni reviewedAt", async () => {
    const f = fiche("a");
    const avant = { status: f.status, reviewedAt: f.reviewedAt };
    const { db } = monde([f]);
    await appliquerRetouches(db, [retouche("a", { titre: "Nouveau titre" })]);
    expect(f.raw["bodyHtml"]).toBe("<p>Texte de test</p>");
    expect(f.raw["title"]).toBe("Nouveau titre");
    expect(f.raw["heroImageAlt"]).toBe("alt");
    expect(f.raw["primaryKeyword"]).toBe("mot");
    expect(f.raw["bodyText"]).toBe("Texte de test");
    expect(f.raw["wordCount"]).toBe(3);
    expect(f.raw["readingTimeMinutes"]).toBe(1);
    expect({ status: f.status, reviewedAt: f.reviewedAt }).toEqual(avant);
  });

  it("metaDescription, directAnswer, faq, keyTakeaway conservés si absents, avec avertissements", async () => {
    const f = fiche("a");
    const { db } = monde([f]);
    const r = await appliquerRetouches(db, [retouche("a")]);
    expect(f.raw["metaDescription"]).toBe("Ancienne méta");
    expect(f.raw["directAnswer"]).toBe("Ancienne réponse");
    expect(f.raw["faq"]).toEqual([{ question: "q", answer: "a" }]);
    expect(f.raw["keyTakeaway"]).toBe("Ancien point clé");
    expect(r.lignes[0]!.avertissements).toHaveLength(4);
  });

  it("les champs facultatifs fournis remplacent l'existant, sans avertissement", async () => {
    const f = fiche("a");
    const { db } = monde([f]);
    const r = await appliquerRetouches(db, [
      retouche("a", {
        meta_description: "Nouvelle méta",
        reponse_directe: "Nouvelle réponse",
        faq: [{ question: "Q ?", answer: "R." }],
        point_cle: "Nouveau point",
      }),
    ]);
    expect(f.raw["metaDescription"]).toBe("Nouvelle méta");
    expect(f.raw["directAnswer"]).toBe("Nouvelle réponse");
    expect(f.raw["faq"]).toEqual([{ question: "Q ?", answer: "R." }]);
    expect(f.raw["faqJson"]).toBeUndefined();
    expect(f.raw["keyTakeaway"]).toBe("Nouveau point");
    expect(r.lignes[0]!.avertissements).toEqual([]);
  });

  it("une ancienne clé faqJson est supprimée quand une FAQ est fournie", async () => {
    const f = fiche("a", {
      raw: { ...fiche("a").raw, faqJson: [{ question: "vieux", answer: "vieux" }] },
    });
    const { db } = monde([f]);
    await appliquerRetouches(db, [retouche("a", { faq: [{ question: "Q ?", answer: "R." }] })]);
    expect(f.raw["faq"]).toEqual([{ question: "Q ?", answer: "R." }]);
    expect(f.raw["faqJson"]).toBeUndefined();
  });

  it("une FAQ fournie contenant une faute dure est refusée", async () => {
    const f = fiche("a");
    const { db, ecritures } = monde([f]);
    const r = await appliquerRetouches(db, [
      retouche("a", {
        faq: [{ question: "Pour qui ?", answer: "Pour les TPE/PME de la région." }],
      }),
    ]);
    expect(r.lignes[0]!.action).toBe("refusée");
    expect(r.lignes[0]!.probleme).toMatch(/doctrine/);
    expect(ecritures.jobs).toBe(0);
    expect(f.raw["faq"]).toEqual([{ question: "q", answer: "a" }]);
  });

  it("une chaîne vide pour un champ facultatif est refusée (n'efface pas l'existant)", async () => {
    const { db } = monde([fiche("a")]);
    for (const champ of ["meta_description", "reponse_directe", "point_cle"]) {
      await expect(apercevoirRetouches(db, [retouche("a", { [champ]: "  " })])).rejects.toThrow();
    }
  });

  it("zod rogne les espaces : une FAQ « blanche » est refusée, une FAQ avec espaces est rognée", async () => {
    const { db } = monde([fiche("a")]);
    await expect(
      apercevoirRetouches(db, [retouche("a", { faq: [{ question: "   ", answer: "R." }] })]),
    ).rejects.toThrow();
    await expect(
      apercevoirRetouches(db, [retouche("a", { faq: [{ question: "Q ?", answer: " \n " }] })]),
    ).rejects.toThrow();
    const f = fiche("b");
    const { db: db2 } = monde([f]);
    await appliquerRetouches(db2, [
      retouche("b", { faq: [{ question: "  Q ?  ", answer: "  R.  " }] }),
    ]);
    expect(f.raw["faq"]).toEqual([{ question: "Q ?", answer: "R." }]);
  });

  it("avertissement quand la fiche a un reviewedBy", async () => {
    const f = fiche("a", { reviewedBy: "admin" });
    const { db } = monde([f]);
    const r = await apercevoirRetouches(db, [retouche("a")]);
    expect(r.lignes[0]!.avertissements.some((a) => /relue par un humain/.test(a))).toBe(true);
  });

  it("metaTitle supprimé si le titre change, gardé sinon", async () => {
    const a = fiche("a");
    const b = fiche("b");
    const { db } = monde([a, b]);
    await appliquerRetouches(db, [
      retouche("a", { titre: "Autre titre" }),
      retouche("b", { titre: "Titre de test" }),
    ]);
    expect(a.raw["metaTitle"]).toBeUndefined();
    expect(b.raw["metaTitle"]).toBe("Ancien meta titre");
  });

  it("le texte collé passe la doctrine : une faute dure est refusée sans écriture", async () => {
    const f = fiche("a");
    const { db, ecritures } = monde([f]);
    const r = await appliquerRetouches(db, [
      retouche("a", { texte_corrige: "<p>Pour les TPE/PME de la région.</p>" }),
    ]);
    expect(r.lignes[0]!.action).toBe("refusée");
    expect(r.lignes[0]!.probleme).toMatch(/doctrine/);
    expect(r.ecrites).toBe(0);
    expect(ecritures.jobs).toBe(0);
    expect(f.raw["bodyHtml"]).toBe("<p>Ancien</p>");
  });

  it("la fiche est verrouillée avant l'écriture", async () => {
    const { db, ecritures } = monde([fiche("a")]);
    await appliquerRetouches(db, [retouche("a")]);
    expect(ecritures.verrous).toEqual(["a"]);
  });

  it("un journal qui échoue n'interrompt pas le chargement", async () => {
    const { db } = monde([fiche("a"), fiche("b")]);
    const journal = vi.fn(async () => {
      throw new Error("journal en panne");
    });
    const r = await appliquerRetouches(db, [retouche("a"), retouche("b")], { journal });
    expect(r.ecrites).toBe(2);
  });

  it("la note d'écartement est neutre", () => {
    expect(NOTE_ECARTEMENT).not.toMatch(/Will|décision/i);
  });

  it("écarter = rejected avec note, sans suppression ; doublon idem", async () => {
    const a = fiche("a");
    const b = fiche("b");
    const { db, ecritures } = monde([a, b]);
    const r = await appliquerRetouches(db, [
      { id: "a", verdict: "ECARTER" },
      { id: "b", verdict: "ECARTER_DOUBLON", raison: "doublon" },
    ]);
    expect(r.ecrites).toBe(2);
    expect(a.status).toBe("rejected");
    expect(a.reviewNotes).toBe(NOTE_ECARTEMENT);
    expect(b.reviewNotes).toContain(NOTE_ECARTEMENT);
    expect(a.raw["bodyHtml"]).toBe("<p>Ancien</p>");
    expect(ecritures.jobs).toBe(0);
  });

  it("écarter rend le sujet réservé par le job ; une panne ne défait pas l'écartement", async () => {
    const rendus: string[][] = [];
    const { db } = monde([fiche("a")]);
    await appliquerRetouches(db, [{ id: "a", verdict: "ECARTER" }], {
      libererSujets: async (ids) => void rendus.push([...ids]),
    });
    expect(rendus).toEqual([["job-a"]]);
    const b = fiche("b");
    const m = monde([b]);
    const r = await appliquerRetouches(m.db, [{ id: "b", verdict: "ECARTER" }], {
      libererSujets: async () => {
        throw new Error("base");
      },
    });
    expect(r.ecrites).toBe(1);
    expect(b.status).toBe("rejected");
  });

  it("GARDER n'écrit rien", async () => {
    const { db, ecritures } = monde([fiche("a")]);
    const r = await appliquerRetouches(db, [{ id: "a", verdict: "GARDER" }]);
    expect(r.ecrites).toBe(0);
    expect({ jobs: ecritures.jobs, files: ecritures.files }).toEqual({ jobs: 0, files: 0 });
  });

  it("refuse une fiche déjà publiée", async () => {
    const f = fiche("a");
    const { db, ecritures } = monde([f], ["job-a"]);
    const r = await appliquerRetouches(db, [retouche("a")]);
    expect(r.lignes[0]!.probleme).toMatch(/publiée/);
    expect(ecritures.jobs).toBe(0);
    expect(f.raw["bodyHtml"]).toBe("<p>Ancien</p>");
  });

  it("un article créé entre l'aperçu et l'écriture : l'aperçu passait, l'application refuse sans rien écrire", async () => {
    const f = fiche("a");
    const publies: string[] = [];
    const { db, ecritures } = monde([f], publies);
    const apercu = await apercevoirRetouches(db, [retouche("a")]);
    expect(apercu.sansProbleme).toBe(true);
    publies.push("job-a"); // la publication a lieu entre les deux
    const r = await appliquerRetouches(db, [retouche("a")]);
    expect(r.ecrites).toBe(0);
    expect(r.sansProbleme).toBe(false);
    expect(r.lignes[0]!.probleme).toMatch(/publiée/);
    expect(ecritures.jobs).toBe(0);
    expect(f.raw["bodyHtml"]).toBe("<p>Ancien</p>");
  });

  it("refuse une fiche non approuvée ou déjà promue", async () => {
    const { db, ecritures } = monde([
      fiche("a", { status: "pending" }),
      fiche("b", { promotedToTier1At: new Date() }),
    ]);
    const r = await appliquerRetouches(db, [retouche("a"), retouche("b")]);
    expect(r.lignes.every((l) => l.action === "refusée")).toBe(true);
    expect(r.sansProbleme).toBe(false);
    expect(ecritures.jobs).toBe(0);
  });

  it("idempotent : rejouer donne le même résultat", async () => {
    const a = fiche("a");
    const b = fiche("b");
    const { db } = monde([a, b]);
    const entrees = [retouche("a"), { id: "b", verdict: "ECARTER" }];
    await appliquerRetouches(db, entrees);
    const photo = JSON.stringify([a, b]);
    const r = await appliquerRetouches(db, entrees);
    expect(JSON.stringify([a, b])).toBe(photo);
    expect(r.lignes[1]!.action).toBe("déjà écarté");
    expect(r.sansProbleme).toBe(true);
  });

  it("plafond : plus de 60 entrées est refusé", async () => {
    const { db } = monde([]);
    const trop = Array.from({ length: PLAFOND_ENTREES + 1 }, (_, i) => ({
      id: `x${i}`,
      verdict: "GARDER",
    }));
    await expect(apercevoirRetouches(db, trop)).rejects.toThrow();
  });

  it("l'aperçu n'écrit rien", async () => {
    const a = fiche("a");
    const { db, ecritures } = monde([a, fiche("b")]);
    const r = await apercevoirRetouches(
      db,
      JSON.stringify([retouche("a"), { id: "b", verdict: "ECARTER" }]),
    );
    expect(r.ecrites).toBe(0);
    expect(r.lignes.map((l) => l.action)).toEqual(["remplacer le texte", "écarter"]);
    expect({ jobs: ecritures.jobs, files: ecritures.files }).toEqual({ jobs: 0, files: 0 });
    expect(a.raw["bodyHtml"]).toBe("<p>Ancien</p>");
  });

  it("le journal ne reçoit que l'identifiant et l'action", async () => {
    const { db } = monde([fiche("a")]);
    const journal = vi.fn(async () => {});
    await appliquerRetouches(db, [retouche("a")], { journal });
    expect(journal).toHaveBeenCalledWith("a", "remplacer le texte");
  });
});

describe("actions : garde de rôle", () => {
  it("refuse un rôle non admin", async () => {
    requireAdmin.mockResolvedValue({ role: "editor" });
    const m = await import("@/server/actions/content-gen/chargement-retouches");
    const a = await m.apercevoirRetouches("[]");
    const b = await m.appliquerRetouches("[]");
    for (const r of [a, b]) {
      expect(r).toEqual({ ok: false, erreur: "Action réservée aux administrateurs." });
    }
  });

  it("renvoie { ok:false, erreur } lisible au lieu de lancer (JSON invalide, format faux)", async () => {
    requireAdmin.mockResolvedValue({ role: "admin", userId: "u1", email: "a@b.invalid" });
    const m = await import("@/server/actions/content-gen/chargement-retouches");
    const r1 = await m.apercevoirRetouches("{pas du json");
    expect(r1.ok).toBe(false);
    if (!r1.ok) expect(r1.erreur).toMatch(/JSON valide/);
    const r2 = await m.appliquerRetouches('[{"id":"a","verdict":"NIMPORTE"}]');
    expect(r2.ok).toBe(false);
    if (!r2.ok) expect(r2.erreur).toMatch(/format attendu/);
  });
});

describe("écartement : relecteur et date", () => {
  it("renseigne reviewedAt et reviewedBy", async () => {
    const f = fiche("a");
    const { db } = monde([f]);
    const t = new Date("2026-12-18T08:00:00Z");
    await appliquerRetouches(db, [{ id: "a", verdict: "ECARTER" }], {
      acteur: "admin-fictif",
      maintenant: () => t,
    });
    expect(f).toMatchObject({ status: "rejected", reviewedAt: t, reviewedBy: "admin-fictif" });
  });
});

describe("retouche : marqueur et doublon de titre", () => {
  it("pose retoucheChargeeLe", async () => {
    const f = fiche("a");
    const { db } = monde([f]);
    const t = new Date("2026-12-18T08:00:00Z");
    await appliquerRetouches(db, [retouche("a")], { maintenant: () => t });
    expect(f.raw["retoucheChargeeLe"]).toBe(t.toISOString());
  });

  it("refuse un nouveau titre déjà pris, accepte un titre libre ou inchangé", async () => {
    const f = fiche("a");
    const { db } = monde([f]);
    (db as unknown as { corpusDoublons: unknown }).corpusDoublons = async () => [
      { titre: "Guide fictif des widgets", slug: "guide-widgets", source: "publie" as const },
    ];
    const pris = await apercevoirRetouches(db, [
      retouche("a", { titre: "Guide fictif des widgets" }),
    ]);
    expect(pris.lignes[0]!.action).toBe("refusée");
    expect(pris.lignes[0]!.probleme).toMatch(/^doublon : /);
    const libre = await apercevoirRetouches(db, [
      retouche("a", { titre: "Tout autre sujet inventé" }),
    ]);
    expect(libre.lignes[0]!.probleme).toBeNull();
    const inchange = await apercevoirRetouches(db, [retouche("a", { titre: "Titre de test" })]);
    expect(inchange.lignes[0]!.probleme).toBeNull();
  });

  it("compare aussi les titres d'un même lot entre eux", async () => {
    const { db } = monde([fiche("a"), fiche("b")]);
    const r = await apercevoirRetouches(db, [
      retouche("a", { titre: "Guide fictif des gadgets" }),
      retouche("b", { titre: "Guide fictif des gadgets" }),
    ]);
    expect(r.lignes[0]!.probleme).toBeNull();
    expect(r.lignes[1]!.action).toBe("refusée");
    expect(r.lignes[1]!.probleme).toMatch(/^doublon : .*ce chargement/);
  });

  it("base de comparaison en panne : l'entrée passe (échec ouvert) mais avec un avertissement", async () => {
    const { db } = monde([fiche("a")]);
    (db as unknown as { corpusDoublons: unknown }).corpusDoublons = async () => {
      throw new Error("panne");
    };
    const r = await apercevoirRetouches(db, [retouche("a", { titre: "Un titre neuf inventé" })]);
    expect(r.lignes[0]!.probleme).toBeNull();
    expect(r.lignes[0]!.avertissements.join(" ")).toMatch(/doublon de titre non effectué/);
  });

  it("lit le corpus AVANT la transaction (une seule fois) quand un titre change", async () => {
    const { db } = monde([fiche("a")]);
    const ordre: string[] = [];
    const brut = db as unknown as {
      prechargerCorpus: () => Promise<void>;
      $transaction: (fn: (tx: unknown) => unknown) => Promise<unknown>;
    };
    brut.prechargerCorpus = async () => {
      ordre.push("corpus");
    };
    const trans = brut.$transaction.bind(brut);
    brut.$transaction = (fn) => {
      ordre.push("transaction");
      return trans(fn);
    };
    await appliquerRetouches(db, [retouche("a", { titre: "Autre titre inventé" })]);
    expect(ordre).toEqual(["corpus", "transaction"]);
  });

  it("la clé retoucheChargeeLe est tolérée par la doctrine de surface et gardée au rejeu", () => {
    const raw = fiche("a").raw;
    const e = { id: "a", verdict: "RETOUCHE" as const, texte_corrige: "<p>Texte de test</p>" };
    const { fusion } = fusionnerRetouche(raw, e, new Date("2026-12-10T00:00:00Z"));
    expect(fusion[CLE_RETOUCHE_CHARGEE_LE]).toBe("2026-12-10T00:00:00.000Z");
    const avec = controlerSurfacePublication(fusion, {
      actualite: false,
      financementPublicAutorise: true,
    });
    const sans = controlerSurfacePublication(raw, {
      actualite: false,
      financementPublicAutorise: true,
    });
    expect(avec.map((v) => v.code)).toEqual(sans.map((v) => v.code));
    // Rejeu : la date du premier chargement est conservée.
    const rejeu = fusionnerRetouche(fusion, e, new Date("2026-12-20T00:00:00Z")).fusion;
    expect(rejeu[CLE_RETOUCHE_CHARGEE_LE]).toBe("2026-12-10T00:00:00.000Z");
  });

  it("messageErreurChargement reconnaît une ZodError par son nom", () => {
    const e = new Error("x");
    e.name = "ZodError";
    expect(messageErreurChargement(e)).toMatch(/format attendu/);
    expect(messageErreurChargement(new ZodError([]))).toMatch(/format attendu/);
  });
});

describe("retouche : mêmes refus sans forçage qu'à l'approbation", () => {
  it.each([
    ["prix de la maison", "<p>Notre audit IA coûte 3 500 € HT.</p>", "3 500"],
    ["texte caché", '<p style="display:none">Mots invisibles ici.</p><p>Vu.</p>', "invisibles"],
  ])("%s : ligne refusée, phrase citée, rien d'écrit", async (_n, html, extrait) => {
    const f = fiche("a");
    const { db, ecritures } = monde([f]);
    const r = await appliquerRetouches(db, [retouche("a", { texte_corrige: html })]);
    expect(r.lignes[0]!.action).toBe("refusée");
    expect(r.lignes[0]!.probleme).toContain(extrait);
    expect(ecritures.jobs).toBe(0);
  });
});
