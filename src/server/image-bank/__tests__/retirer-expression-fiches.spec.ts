import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import {
  CHAMPS_REECRITS,
  EXPRESSION,
  LONGUEURS_MAX,
  SLUGS_CONCERNES,
  analyserArgumentsReecriture,
  indexerSources,
  planifierFiche,
  reecrireChamps,
  type DependancesReecriture,
  type FicheLueFr,
  type FicheSource,
  type TraductionFr,
} from "../../../../prisma/seeds/image-bank/retirer-mise-en-situation.logic";

const BRUT = JSON.parse(
  readFileSync(join(process.cwd(), "docs/image-bank/williams/fiches.json"), "utf8"),
) as unknown;
const SOURCES = indexerSources(BRUT);

/** Parcourt toute valeur texte d'une structure JSON (tous champs, imbriqués compris). */
function textes(v: unknown): string[] {
  if (typeof v === "string") return [v];
  if (Array.isArray(v)) return v.flatMap(textes);
  if (v && typeof v === "object") return Object.values(v).flatMap(textes);
  return [];
}

function traductionVide(): TraductionFr {
  return {
    slug: "s-fr",
    title: "Titre",
    alt: "Alt",
    caption: "Légende",
    description: "Description",
    aiSummary: "Résumé",
    metaTitle: "Méta",
    metaDescription: "Méta description",
    ogTitle: "Og",
    ogDescription: "Og description",
    embedTitle: "Embed",
    embeddedText: null,
    faq: null,
    liens: null,
  };
}

const NEUF: FicheSource = {
  slug: "a",
  fiche: {
    title: "T neuf",
    alt: "A neuf",
    caption: "C neuf",
    description: "D neuf",
    aiSummary: "R neuf",
    metaTitle: "M neuf",
    metaDescription: "MD neuf",
    ogTitle: "O neuf",
    ogDescription: "OD neuf",
    embedTitle: "E neuf",
  },
};

describe("fiches.json : l'expression a disparu", () => {
  it("les 7 slugs concernés sont présents", () => {
    for (const s of SLUGS_CONCERNES) expect(SOURCES.has(s), s).toBe(true);
  });

  it("aucun champ, imbriqué compris, ne contient /mise en situation/i", () => {
    for (const s of SLUGS_CONCERNES) {
      const src = SOURCES.get(s)!;
      const fautifs = textes(src).filter((t) => EXPRESSION.test(t));
      expect(fautifs.length, s).toBe(0);
    }
  });

  it("chaque description garde ≥ 100 caractères et tient dans sa colonne", () => {
    for (const s of SLUGS_CONCERNES) {
      const f = SOURCES.get(s)!.fiche;
      expect((f.description ?? "").length, s).toBeGreaterThanOrEqual(100);
      for (const c of CHAMPS_REECRITS) {
        const max = LONGUEURS_MAX[c];
        const v = f[c];
        if (max !== null && typeof v === "string")
          expect(v.length, `${s} ${c}`).toBeLessThanOrEqual(max);
      }
    }
  });

  it("description et metaDescription ne nomment pas « Axion-IA » seul", () => {
    for (const s of SLUGS_CONCERNES) {
      const f = SOURCES.get(s)!.fiche;
      for (const c of ["description", "metaDescription"] as const) {
        expect(/Axion-IA(?!\.com)/.test(f[c] ?? ""), `${s} ${c}`).toBe(false);
      }
    }
  });
});

describe("plan d'écriture", () => {
  it("couvre tous les champs réécrits qui contiennent l'expression", () => {
    const base = traductionVide();
    for (const c of CHAMPS_REECRITS) base[c] = `Avant, une Mise en Situation (${c}).`;
    const plan = planifierFiche(base, NEUF);
    expect(plan.refus).toEqual([]);
    expect(Object.keys(plan.modifs).sort()).toEqual([...CHAMPS_REECRITS].sort());
    for (const c of CHAMPS_REECRITS) expect(plan.modifs[c]).toBe(NEUF.fiche[c]);
  });

  it("n'écrit que les champs concernés", () => {
    const base = traductionVide();
    base.metaDescription = "Une mise en situation.";
    const plan = planifierFiche(base, NEUF);
    expect(Object.keys(plan.modifs)).toEqual(["metaDescription"]);
  });

  it("refuse un texte neuf qui contient encore l'expression", () => {
    const base = traductionVide();
    base.description = "Une mise en situation.";
    const plan = planifierFiche(base, {
      slug: "a",
      fiche: { ...NEUF.fiche, description: "Encore une MISE EN SITUATION." },
    });
    expect(plan.modifs).toEqual({});
    expect(plan.refus).toHaveLength(1);
  });

  it("refuse un texte neuf absent, vide ou trop long pour la colonne", () => {
    const base = traductionVide();
    base.metaDescription = "mise en situation";
    base.ogDescription = "mise en situation";
    base.alt = "mise en situation";
    const plan = planifierFiche(base, {
      slug: "a",
      fiche: { ...NEUF.fiche, metaDescription: "x".repeat(256), ogDescription: "  ", alt: null },
    });
    expect(plan.modifs).toEqual({});
    expect(plan.refus).toHaveLength(3);
  });

  it("signale l'expression dans un champ sans source (embeddedText, faq, liens)", () => {
    const base = traductionVide();
    base.embeddedText = "MISE EN SITUATION";
    base.faq = [{ question: "q", reponse: "une mise en situation" }];
    base.liens = ["x"];
    expect(planifierFiche(base, NEUF).signales).toEqual(["embeddedText", "faq"]);
  });
});

function ligne(sur: Partial<TraductionFr> = {}, f: Partial<FicheLueFr> = {}): FicheLueFr {
  return {
    id: "img1",
    deletedAt: null,
    isActive: true,
    fr: { ...traductionVide(), description: "Une mise en situation secrète.", ...sur },
    ...f,
  };
}

function deps(lire: DependancesReecriture["lire"]) {
  const sortie: string[] = [];
  const d = {
    lire: vi.fn(lire),
    ecrire: vi.fn(async () => undefined),
    relire: vi.fn(async (): Promise<TraductionFr | null> => ({
      ...traductionVide(),
      description: "D neuf",
    })),
    purger: vi.fn(async () => ({ ok: true })),
    afficher: vi.fn((l: string) => void sortie.push(l)),
  };
  return { d, sortie };
}

const SRC = new Map([["a", NEUF]]);

describe("reecrireChamps (sans base)", () => {
  it("essai à blanc : aucune écriture, relecture ni purge ; dit « contient » et les longueurs", async () => {
    const { d, sortie } = deps(async () => [ligne()]);
    const b = await reecrireChamps(["a"], SRC, false, d);
    expect(d.ecrire).not.toHaveBeenCalled();
    expect(d.relire).not.toHaveBeenCalled();
    expect(d.purger).not.toHaveBeenCalled();
    expect(b.echecs).toBe(0);
    const t = sortie.join("\n");
    expect(t).toContain("description : contient (");
    expect(t).toContain("title : ne contient plus (");
    expect(t).not.toContain("secrète");
    expect(t).not.toContain("D neuf");
  });

  it("--ecrire : une écriture, fr seulement, champs concernés seulement, purge, rien du texte affiché", async () => {
    const { d, sortie } = deps(async () => [ligne()]);
    const b = await reecrireChamps(["a"], SRC, true, d);
    expect(d.ecrire).toHaveBeenCalledTimes(1);
    expect(d.ecrire).toHaveBeenCalledWith("img1", { description: "D neuf" });
    const etiquettes = (d.purger.mock.calls[0] as unknown as [string[]] | undefined)?.[0] ?? [];
    expect(etiquettes).toEqual(
      expect.arrayContaining(["image:s-fr", "image-bank:fr", "image-bank-gallery:fr"]),
    );
    expect(etiquettes.join()).not.toContain(":en");
    expect(d.purger.mock.calls[0]).toEqual([etiquettes, ["/fr/galerie/s-fr", "/fr/galerie"]]);
    expect(b).toEqual({ echecs: 0, ecrites: 1 });
    expect(sortie.join("\n")).not.toContain("D neuf");
  });

  it("idempotent : rien à faire quand plus aucun champ ne contient l'expression", async () => {
    const { d } = deps(async () => [ligne({ description: "Propre." })]);
    const b = await reecrireChamps(["a"], SRC, true, d);
    expect(d.ecrire).not.toHaveBeenCalled();
    expect(d.purger).not.toHaveBeenCalled();
    expect(b.echecs).toBe(0);
  });

  it("refuse si le slug n'est pas trouvé exactement une fois", async () => {
    for (const lignes of [[], [ligne(), ligne({}, { id: "img2" })]]) {
      const { d } = deps(async () => lignes);
      const b = await reecrireChamps(["a"], SRC, true, d);
      expect(d.ecrire).not.toHaveBeenCalled();
      expect(b.echecs).toBe(1);
    }
  });

  it("refuse une image supprimée, inactive, sans traduction fr, ou sans source", async () => {
    const cas: FicheLueFr[] = [
      ligne({}, { deletedAt: new Date() }),
      ligne({}, { isActive: false }),
      ligne({}, { fr: null }),
    ];
    for (const c of cas) {
      const { d } = deps(async () => [c]);
      const b = await reecrireChamps(["a"], SRC, true, d);
      expect(d.ecrire).not.toHaveBeenCalled();
      expect(b.echecs).toBe(1);
    }
    const { d } = deps(async () => [ligne()]);
    const b = await reecrireChamps(["a"], new Map(), true, d);
    expect(d.ecrire).not.toHaveBeenCalled();
    expect(b.echecs).toBe(1);
  });

  it("un texte neuf refusé = rien écrit pour la fiche, mais les suivantes passent", async () => {
    const mauvaise = new Map<string, FicheSource>([
      ["a", { slug: "a", fiche: { ...NEUF.fiche, description: "mise en situation" } }],
      ["b", NEUF],
    ]);
    const { d } = deps(async () => [ligne()]);
    const b = await reecrireChamps(["a", "b"], mauvaise, true, d);
    expect(d.ecrire).toHaveBeenCalledTimes(1);
    expect(b.echecs).toBe(1);
  });

  it("écart à la relecture : compté en échec", async () => {
    const { d } = deps(async () => [ligne()]);
    d.relire.mockResolvedValue({ ...traductionVide(), description: "autre" });
    const b = await reecrireChamps(["a"], SRC, true, d);
    expect(b).toEqual({ echecs: 1, ecrites: 0 });
  });

  it("une purge en échec est dite en clair sans faire échouer l'écriture", async () => {
    const { d, sortie } = deps(async () => [ligne()]);
    d.purger.mockResolvedValue({ ok: false, raison: "http_500" } as { ok: boolean });
    const b = await reecrireChamps(["a"], SRC, true, d);
    expect(b.echecs).toBe(0);
    expect(sortie.join("\n")).toContain("cache à purger");
  });

  it("un champ contrôlé qui contient l'expression est signalé (échec), sans écriture", async () => {
    const { d } = deps(async () => [
      ligne({ description: "Propre.", embeddedText: "Mise en situation" }),
    ]);
    const b = await reecrireChamps(["a"], SRC, true, d);
    expect(d.ecrire).not.toHaveBeenCalled();
    expect(b.echecs).toBe(1);
  });
});

describe("arguments et source", () => {
  it("essai à blanc par défaut, --ecrire et --fiches=", () => {
    expect(analyserArgumentsReecriture([])).toEqual({ ecrire: false, fiches: null });
    expect(analyserArgumentsReecriture(["--ecrire", "--fiches=/tmp/f.json"])).toEqual({
      ecrire: true,
      fiches: "/tmp/f.json",
    });
    expect(() => analyserArgumentsReecriture(["--x"])).toThrow();
    expect(() => analyserArgumentsReecriture(["--fiches="])).toThrow();
  });

  it("le lanceur n'utilise ni imageBankService, ni revalidateTag, ni __dirname", () => {
    const run = readFileSync(
      join(process.cwd(), "prisma/seeds/image-bank/retirer-mise-en-situation.run.ts"),
      "utf8",
    );
    expect(run).toContain("import.meta.url");
    expect(run).toContain("revalidateContent");
    expect(run).not.toMatch(/imageBankService|revalidateTag|__dirname/);
  });
});
