import { describe, expect, it, vi } from "vitest";

import {
  PLAFOND_PROPOSITIONS_OUVERTES,
  expirerPropositions,
  proposerModifications,
  traitementPourPage,
  verifierTexteMeta,
  type DependancesProposer,
  type OpportuniteEntree,
} from "../proposer";
import { appliquerProposition, refuserProposition, type TxApplication } from "../appliquer";
import { annulerModification, type TxAnnulation } from "../annuler";
import { hashTexte, MS_JOUR } from "../journal";

const ALLUME = { CONTENT_PILOTAGE_SEO: "true" };
const NOW = new Date("2026-12-01T10:00:00Z");
const opp = (id: string, over: Partial<OpportuniteEntree> = {}): OpportuniteEntree => ({
  id,
  cible: `/fr/blog/${id}`,
  typePage: "article",
  action: "titre_meta",
  articleId: `art-${id}`,
  champ: "metaDescription",
  raison: "CTR sous la courbe attendue (3 % contre 6 %).",
  ...over,
});

function deps(over: Partial<DependancesProposer> = {}, ouvertes = 0) {
  const create = vi.fn().mockResolvedValue({ id: "m" });
  const d: DependancesProposer = {
    prisma: {
      seoModification: {
        count: vi.fn().mockResolvedValue(ouvertes),
        create,
        updateMany: vi.fn().mockResolvedValue({ count: 0 }),
        findFirst: vi.fn().mockResolvedValue(null),
      },
    },
    lireTraduction: vi.fn().mockResolvedValue({
      metaTitle: "Titre actuel",
      metaDescription: "Description actuelle de 3 étapes.",
      slug: "mon-article",
    }),
    produireTexte: vi.fn().mockResolvedValue({
      texte: "Description plus claire en 3 étapes.",
      coutUsd: 0.01,
    }),
    conforme: vi.fn().mockResolvedValue(true),
    lireMode: vi.fn().mockResolvedValue({ mode: "proposition" }),
    env: ALLUME,
    ...over,
  };
  return { d, create };
}

describe("matrice PLAN § 5.1", () => {
  it("offre et légal : interdit", () => {
    expect(traitementPourPage("offre", "titre_meta")).toBe("interdit");
    expect(traitementPourPage("legal", "faq")).toBe("interdit");
    for (const t of ["accueil", "journee_ia", "outil"]) {
      expect(traitementPourPage(t, "titre_meta")).toBe("interdit");
    }
  });
  it("ville et institutionnelle : recommandation, jamais d'écriture", () => {
    expect(traitementPourPage("ville", "titre_meta")).toBe("recommandation");
    expect(traitementPourPage("institutionnel", "titre_meta")).toBe("recommandation");
  });
  it("article : proposition", () => {
    expect(traitementPourPage("article", "titre_meta")).toBe("proposition");
  });
});

describe("verifierTexteMeta", () => {
  it("refuse un chiffre nouveau", () => {
    expect(
      verifierTexteMeta("metaDescription", "Formation IA.", "Formation IA à 990 euros."),
    ).toEqual({
      ok: false,
      motif: "chiffre_nouveau",
    });
  });
  it("garde un chiffre déjà présent", () => {
    expect(
      verifierTexteMeta("metaDescription", "En 3 étapes.", "Guide en 3 étapes claires.").ok,
    ).toBe(true);
  });
  it("refuse un interdit (« Qualiopi »), plus « Grenoble » (siège, lot S4)", () => {
    expect(verifierTexteMeta("metaTitle", "Formation IA", "Formation IA Qualiopi")).toEqual({
      ok: false,
      motif: "interdit",
    });
    expect(verifierTexteMeta("metaTitle", "Formation IA", "Formation IA à Grenoble")).toEqual({
      ok: true,
    });
  });
  it("refuse un champ hors liste blanche, un texte vide, inchangé ou trop long", () => {
    expect(verifierTexteMeta("slug", "a", "b")).toEqual({ ok: false, motif: "champ_non_autorise" });
    expect(verifierTexteMeta("metaTitle", "a", "  ")).toEqual({ ok: false, motif: "vide" });
    expect(verifierTexteMeta("metaTitle", "a", "a")).toEqual({ ok: false, motif: "inchange" });
    expect(verifierTexteMeta("metaTitle", "a", "x".repeat(71))).toEqual({
      ok: false,
      motif: "trop_long",
    });
  });
});

describe("proposerModifications", () => {
  it("éteint par défaut : aucun appel, aucune écriture", async () => {
    const { d, create } = deps({ env: {} });
    const b = await proposerModifications(d, [opp("1")], NOW);
    expect(b).toMatchObject({ crees: 0, arret: "eteint" });
    expect(create).not.toHaveBeenCalled();
    expect(d.produireTexte).not.toHaveBeenCalled();
  });
  it("mode observation : aucune proposition", async () => {
    const { d, create } = deps({ lireMode: vi.fn().mockResolvedValue({ mode: "observation" }) });
    expect((await proposerModifications(d, [opp("1")], NOW)).arret).toBe("observation");
    expect(create).not.toHaveBeenCalled();
  });
  it("mode auto_borne : propose metaDescription (la file automatique doit se remplir)", async () => {
    const { d, create } = deps({
      lireMode: vi.fn().mockResolvedValue({ mode: "auto_borne", auto_champs: ["metaDescription"] }),
    });
    const b = await proposerModifications(d, [opp("1")], NOW);
    expect(b.crees).toBe(1);
    expect(create.mock.calls[0]![0].data).toMatchObject({ champ: "metaDescription" });
  });
  it("mode auto_borne : jamais de proposition de titre (reste une décision humaine)", async () => {
    const { d, create } = deps({
      lireMode: vi.fn().mockResolvedValue({ mode: "auto_borne", auto_champs: ["metaDescription"] }),
    });
    const b = await proposerModifications(d, [{ ...opp("1"), champ: "metaTitle" }], NOW);
    expect(b.crees).toBe(0);
    expect(b.refus).toEqual([{ id: "1", motif: "champ_non_autorise" }]);
    expect(create).not.toHaveBeenCalled();
  });
  it("mode absent : retombe sur observation", async () => {
    const { d, create } = deps({ lireMode: vi.fn().mockResolvedValue(null) });
    await proposerModifications(d, [opp("1")], NOW);
    expect(create).not.toHaveBeenCalled();
  });
  it("crée une proposition à l'état proposee, sans toucher au site", async () => {
    const { d, create } = deps();
    const b = await proposerModifications(d, [opp("1")], NOW);
    expect(b.crees).toBe(1);
    expect(create.mock.calls[0]![0].data).toMatchObject({
      etat: "proposee",
      cibleType: "article",
      champ: "metaDescription",
    });
  });
  it("plafond de 10 propositions ouvertes", async () => {
    const { d, create } = deps({}, PLAFOND_PROPOSITIONS_OUVERTES);
    const b = await proposerModifications(d, [opp("1")], NOW);
    expect(b).toMatchObject({ crees: 0, arret: "plafond" });
    expect(create).not.toHaveBeenCalled();
  });
  it("s'arrête au plafond en cours de route", async () => {
    const { d, create } = deps({}, 9);
    const b = await proposerModifications(d, [opp("1"), opp("2")], NOW);
    expect(b.crees).toBe(1);
    expect(b.arret).toBe("plafond");
    expect(create).toHaveBeenCalledTimes(1);
  });
  it("page offre : refus, aucun appel au modèle ; ville : recommandation", async () => {
    const { d } = deps();
    const b = await proposerModifications(
      d,
      [opp("1", { typePage: "offre" }), opp("2", { typePage: "ville" })],
      NOW,
    );
    expect(b.crees).toBe(0);
    expect(b.refus).toEqual([{ id: "1", motif: "page_interdite" }]);
    expect(b.recommandations).toEqual(["2"]);
    expect(d.produireTexte).not.toHaveBeenCalled();
  });
  it("cible verrouillée : aucune dépense", async () => {
    const { d } = deps();
    (d.prisma.seoModification.findFirst as ReturnType<typeof vi.fn>).mockResolvedValue({
      etat: "proposee",
      appliqueeLe: null,
    });
    const b = await proposerModifications(d, [opp("1")], NOW);
    expect(b.refus).toEqual([{ id: "1", motif: "verrou" }]);
    expect(d.produireTexte).not.toHaveBeenCalled();
  });
  it("texte avec chiffre nouveau ou refusé par la conformité : pas de proposition", async () => {
    const a = deps({
      produireTexte: vi.fn().mockResolvedValue({ texte: "Seulement 99 euros.", coutUsd: 0 }),
    });
    expect((await proposerModifications(a.d, [opp("1")], NOW)).refus[0]!.motif).toBe(
      "chiffre_nouveau",
    );
    const b = deps({ conforme: vi.fn().mockResolvedValue(false) });
    expect((await proposerModifications(b.d, [opp("1")], NOW)).refus[0]!.motif).toBe("conformite");
    expect(a.create).not.toHaveBeenCalled();
    expect(b.create).not.toHaveBeenCalled();
  });
});

describe("correctifs de relecture", () => {
  it("une application de plus de 28 jours sort de l'index avant tout appel au modèle", async () => {
    const { d } = deps();
    await proposerModifications(d, [opp("1")], NOW);
    const arg = (d.prisma.seoModification.updateMany as ReturnType<typeof vi.fn>).mock.calls.find(
      (c) => c[0].data.etat === "mesuree",
    )![0];
    expect(arg.where.etat).toBe("appliquee");
    expect(arg.where.appliqueeLe.lte).toEqual(new Date(NOW.getTime() - 28 * MS_JOUR));
  });
  it("une annulation de moins de 28 jours verrouille la cible, sans dépense", async () => {
    const { d } = deps();
    (d.prisma.seoModification.findFirst as ReturnType<typeof vi.fn>)
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ id: "x" });
    const b = await proposerModifications(d, [opp("1")], NOW);
    expect(b.refus).toEqual([{ id: "1", motif: "verrou" }]);
    expect(d.produireTexte).not.toHaveBeenCalled();
  });
  it("le plafond ne fait pas disparaître les recommandations suivantes", async () => {
    const { d } = deps({}, PLAFOND_PROPOSITIONS_OUVERTES);
    const b = await proposerModifications(d, [opp("1"), opp("2", { typePage: "ville" })], NOW);
    expect(b.recommandations).toEqual(["2"]);
    expect(b.arret).toBe("plafond");
  });
});

describe("expiration à 14 jours", () => {
  it("vise les propositions de plus de 14 jours", async () => {
    const { d } = deps();
    await expirerPropositions(d.prisma, NOW);
    const arg = (d.prisma.seoModification.updateMany as ReturnType<typeof vi.fn>).mock.calls[0]![0];
    expect(arg.data).toEqual({ etat: "expiree" });
    expect(arg.where.proposeeLe.lte).toEqual(new Date(NOW.getTime() - 14 * MS_JOUR));
  });
});

function txApp(
  over: {
    proposeeLe?: Date;
    metaDescription?: string | null;
    slug?: string;
    mode?: "observation" | "proposition" | "auto_borne";
  } = {},
) {
  const avantTexte = "Description actuelle de 3 étapes.";
  const ligne = {
    id: "m1",
    cibleType: "article",
    cibleId: "art-1",
    champ: "metaDescription",
    etat: "proposee",
    url: "/fr/blog/x",
    avant: { valeur: avantTexte, slug: "mon-article" },
    apres: { valeur: "Description plus claire en 3 étapes." },
    hashAvant: hashTexte(avantTexte),
    proposeeLe: over.proposeeLe ?? new Date(NOW.getTime() - MS_JOUR),
  };
  const dateAvant = new Date("2026-06-01T00:00:00Z");
  const traduction = {
    slug: over.slug ?? "mon-article",
    metaTitle: "T",
    metaDescription: over.metaDescription === undefined ? avantTexte : over.metaDescription,
    updatedAt: dateAvant,
  };
  const tx = {
    contentGenConfig: {
      findUnique: vi.fn().mockResolvedValue({ value: { mode: over.mode ?? "proposition" } }),
    },
    seoModification: {
      findUnique: vi.fn().mockResolvedValue(ligne),
      findFirst: vi.fn().mockResolvedValue(null),
      count: vi.fn().mockResolvedValue(0),
      updateMany: vi.fn().mockResolvedValue({ count: 1 }),
    },
    articleTranslation: {
      findFirst: vi.fn().mockResolvedValue(traduction),
      updateMany: vi.fn().mockResolvedValue({ count: 1 }),
    },
    $executeRaw: vi.fn().mockResolvedValue(0),
  } satisfies TxApplication;
  return { tx, dateAvant };
}
const entree = (over = {}) => ({
  modificationId: "m1",
  decidePar: "admin-1",
  maintenant: NOW,
  killSwitchActif: async () => false,
  conforme: async () => true,
  env: ALLUME,
  ...over,
});

describe("appliquerProposition", () => {
  it("éteint, hors mode proposition ou arrêt d'urgence : rien n'est écrit", async () => {
    {
      const { tx } = txApp();
      expect(await appliquerProposition(tx, entree({ env: {} }))).toEqual({
        ok: false,
        motif: "eteint",
      });
      expect(tx.articleTranslation.updateMany).not.toHaveBeenCalled();
    }
    {
      // Le mode est relu dans la transaction (et non reçu de l'appelant).
      const { tx } = txApp({ mode: "observation" });
      expect(await appliquerProposition(tx, entree())).toEqual({
        ok: false,
        motif: "mode_non_proposition",
      });
      expect(tx.articleTranslation.updateMany).not.toHaveBeenCalled();
    }
    {
      const { tx } = txApp();
      expect(await appliquerProposition(tx, entree({ killSwitchActif: async () => true }))).toEqual(
        { ok: false, motif: "arret_urgence" },
      );
      expect(tx.articleTranslation.updateMany).not.toHaveBeenCalled();
    }
  });
  it("applique : date publiée d'origine conservée, journal mis à jour, slug inchangé", async () => {
    const { tx, dateAvant } = txApp();
    const r = await appliquerProposition(tx, entree());
    expect(r).toEqual({ ok: true, cheminsARevalider: ["/fr/blog/x"] });
    const ecrit = tx.articleTranslation.updateMany.mock.calls[0]![0];
    expect(ecrit.data).toEqual({
      metaDescription: "Description plus claire en 3 étapes.",
      updatedAt: dateAvant,
    });
    expect(ecrit.where.slug).toBe("mon-article");
    const journal = tx.seoModification.updateMany.mock.calls[0]![0];
    expect(journal.data).toMatchObject({ etat: "appliquee", decidePar: "admin-1", dateAvant });
    expect(journal.data.hashApres).toBe(hashTexte("Description plus claire en 3 étapes."));
  });
  it("proposition expirée : refusée et marquée expiree", async () => {
    const { tx } = txApp({ proposeeLe: new Date(NOW.getTime() - 15 * MS_JOUR) });
    expect(await appliquerProposition(tx, entree())).toEqual({ ok: false, motif: "expiree" });
    expect(tx.articleTranslation.updateMany).not.toHaveBeenCalled();
  });
  it("champ retouché depuis la proposition : conflit", async () => {
    const { tx } = txApp({ metaDescription: "Retouchée à la main." });
    expect(await appliquerProposition(tx, entree())).toEqual({ ok: false, motif: "conflit" });
    expect(tx.articleTranslation.updateMany).not.toHaveBeenCalled();
  });
  it("slug modifié : refus ; slug qui change pendant l'écriture : la transaction échoue", async () => {
    const a = txApp({ slug: "autre" });
    expect(await appliquerProposition(a.tx, entree())).toEqual({
      ok: false,
      motif: "slug_modifie",
    });
    const b = txApp();
    b.tx.articleTranslation.findFirst
      .mockResolvedValueOnce({
        slug: "mon-article",
        metaTitle: "T",
        metaDescription: "Description actuelle de 3 étapes.",
        updatedAt: b.dateAvant,
      })
      .mockResolvedValueOnce({
        slug: "change",
        metaTitle: "T",
        metaDescription: "x",
        updatedAt: b.dateAvant,
      });
    await expect(appliquerProposition(b.tx, entree())).rejects.toThrow(/slug/);
  });
  it("« Modifier puis appliquer » : le texte corrigé est recontrôlé (chiffre nouveau refusé)", async () => {
    const { tx } = txApp();
    expect(
      await appliquerProposition(tx, entree({ texteModifie: "Maintenant 49 euros." })),
    ).toEqual({
      ok: false,
      motif: "texte_refuse",
    });
    expect(tx.articleTranslation.updateMany).not.toHaveBeenCalled();
  });
  it("conformité refusée : rien n'est écrit", async () => {
    const { tx } = txApp();
    expect(await appliquerProposition(tx, entree({ conforme: async () => false }))).toEqual({
      ok: false,
      motif: "texte_refuse",
    });
  });
  it("verrou des 28 jours", async () => {
    const { tx } = txApp();
    tx.seoModification.findFirst.mockResolvedValue({
      appliqueeLe: new Date(NOW.getTime() - 5 * MS_JOUR),
    });
    expect(await appliquerProposition(tx, entree())).toEqual({ ok: false, motif: "verrou" });
  });
  it("une annulation de moins de 28 jours verrouille aussi l'application", async () => {
    const { tx } = txApp();
    tx.seoModification.findFirst.mockResolvedValueOnce(null).mockResolvedValueOnce({ id: "x" });
    expect(await appliquerProposition(tx, entree())).toEqual({ ok: false, motif: "verrou" });
    expect(tx.articleTranslation.updateMany).not.toHaveBeenCalled();
  });
  it("refuser n'écrit rien sur le site", async () => {
    const { tx } = txApp();
    expect(await refuserProposition(tx, "m1", "admin-1")).toEqual({ ok: true });
    expect(tx.articleTranslation.updateMany).not.toHaveBeenCalled();
  });
});

describe("annulation d'une méta appliquée", () => {
  const base = {
    id: "m1",
    cibleType: "article",
    cibleId: "art-1",
    champ: "metaDescription",
    etat: "appliquee",
    avant: { valeur: "Ancienne." },
    hashApres: hashTexte("Nouvelle."),
    dateAvant: new Date("2026-06-01T00:00:00Z"),
  };
  const mk = (courant: string) =>
    ({
      seoModification: {
        findUnique: vi.fn().mockResolvedValue(base),
        updateMany: vi.fn().mockResolvedValue({ count: 1 }),
      },
      articleTranslation: {
        findFirst: vi.fn().mockResolvedValue({ body: "b", metaDescription: courant }),
        updateMany: vi.fn().mockResolvedValue({ count: 1 }),
      },
      article: { update: vi.fn() },
    }) satisfies TxAnnulation;
  it("restaure l'ancienne valeur sans toucher à la date publiée", async () => {
    const tx = mk("Nouvelle.");
    tx.articleTranslation.findFirst.mockResolvedValue({
      body: "b",
      metaDescription: "Nouvelle.",
      updatedAt: base.dateAvant,
    });
    expect(await annulerModification(tx, "m1", "admin-1")).toEqual({ ok: true });
    expect(tx.articleTranslation.updateMany.mock.calls[0]![0].data).toEqual({
      metaDescription: "Ancienne.",
      updatedAt: base.dateAvant,
    });
  });
  it("une valeur d'origine vide est restaurée à null (le titre retombe sur le titre de l'article)", async () => {
    const tx = mk("Nouvelle.");
    tx.seoModification.findUnique.mockResolvedValue({ ...base, avant: { valeur: "" } });
    await annulerModification(tx, "m1", "admin-1");
    expect(tx.articleTranslation.updateMany.mock.calls[0]![0].data.metaDescription).toBeNull();
  });
  it("conserve la date publiée ACTUELLE (retouche du corps entre-temps)", async () => {
    const tx = mk("Nouvelle.");
    const retouche = new Date("2026-09-01T00:00:00Z");
    tx.articleTranslation.findFirst.mockResolvedValue({
      body: "b",
      metaDescription: "Nouvelle.",
      updatedAt: retouche,
    });
    await annulerModification(tx, "m1", "admin-1");
    expect(tx.articleTranslation.updateMany.mock.calls[0]![0].data.updatedAt).toEqual(retouche);
  });
  it("refuse en cas de retouche entre-temps", async () => {
    const tx = mk("Retouchée.");
    expect(await annulerModification(tx, "m1", "admin-1")).toEqual({ ok: false, motif: "conflit" });
    expect(tx.articleTranslation.updateMany).not.toHaveBeenCalled();
  });
});
