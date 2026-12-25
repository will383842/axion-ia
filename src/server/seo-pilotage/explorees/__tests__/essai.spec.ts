// @vitest-environment node
import { describe, expect, it, vi } from "vitest";

import {
  arreterEssai,
  articleAReecrire,
  CLE_ESSAI,
  demarrerEssai,
  ecarterArticle,
  fusionnerDansEssai,
  marquerEnrichi,
} from "../essai";
import { hashTexte } from "../../actions/journal";
import { avecRedirections, calendrierEssai, lireEssais, tirerEssai, type EssaiO8 } from "../modele";
import type { ArticleExplore } from "../proposer";
import { article, DEPART, essai, explore, jours, liste } from "./essai-fabrique";

const ENV = { SEO_EXPLOREES_ENABLED: "true", SEO_REDIRECTIONS_ENABLED: "true" };
const META = {
  themeId: "t1",
  themeNom: "Thème",
  demarreLe: DEPART.toISOString(),
  demarrePar: "u1",
};
const DEMAIN = () => jours(1);

interface Redirection {
  source: string;
  cible: string;
  etat: string;
  creeLe: Date;
  auteur: string;
}
/** Base en mémoire ; les transactions s'exécutent l'une après l'autre, comme sous le verrou. */
function base(
  o: { valeur?: unknown; corps?: Record<string, string>; redirections?: Redirection[] } = {},
) {
  const etat = { valeur: o.valeur as unknown };
  const redirections = o.redirections ?? [];
  let file: Promise<unknown> = Promise.resolve();
  const lectures = vi.fn();
  const prisma = {
    contentGenConfig: {
      findUnique: async (a: { where: { key: string } }) => {
        lectures();
        expect(a.where.key).toBe(CLE_ESSAI);
        return etat.valeur === undefined ? null : { value: structuredClone(etat.valeur) };
      },
      upsert: async (a: { create: { value: unknown }; update: { value: unknown } }) => {
        etat.valeur = structuredClone(a.update.value);
      },
    },
    seoRedirection: {
      findMany: async (a: { where: { source: { in: string[] } } }) =>
        redirections.filter((r) => a.where.source.in.includes(r.source)),
    },
    articleTranslation: {
      findFirst: async (a: { where: { articleId: string } }) => {
        const body = o.corps?.[a.where.articleId];
        return body === undefined ? null : { body, slug: `slug-${a.where.articleId}` };
      },
    },
    $executeRaw: vi.fn(async () => 1),
    $transaction: (f: (tx: unknown) => Promise<unknown>) => {
      const suite = file.then(() => f(prisma));
      file = suite.catch(() => undefined);
      return suite;
    },
  };
  const essais = () => lireEssais(etat.valeur)!;
  return { prisma: prisma as never, etat, essais, redirections, lectures };
}
const avec = (e: EssaiO8, o: Parameters<typeof base>[0] = {}) =>
  base({ valeur: { essais: [e] }, ...o });
const demarrer = (
  b: ReturnType<typeof base>,
  articles: ArticleExplore[] | null,
  env: Record<string, string> = ENV,
  quand = DEPART,
) => {
  const charger = vi.fn(async () =>
    articles === null
      ? null
      : {
          themes: [{ id: "t1", nom: "Thème", concernes: 1, enrichir: 1, fusionner: 0, laisser: 0 }],
          articles,
          sansTheme: 0,
          inspectionsDepuis: null,
        },
  );
  return {
    charger,
    issue: demarrerEssai(
      { prisma: b.prisma, env, charger: charger as never, maintenant: () => quand },
      "t1",
      "u1",
    ),
  };
};

describe("tirage au sort", () => {
  it("reproductible, indépendant de l'ordre, moitié-moitié PAR proposition", () => {
    const l = [...liste(7), ...liste(4, "fusionner"), ...liste(3, "laisser")];
    const e = tirerEssai(l, META);
    expect(tirerEssai([...l].reverse(), META)).toEqual(e);
    const n = (action: string, groupe: string) =>
      e.articles.filter((a) => a.action === action && a.groupe === groupe).length;
    // Nombre impair : l'article de plus est traité.
    expect([n("enrichir", "traite"), n("enrichir", "temoin")]).toEqual([4, 3]);
    expect([n("fusionner", "traite"), n("fusionner", "temoin")]).toEqual([2, 2]);
    expect(n("laisser", "hors_essai")).toBe(3);
    expect(tirerEssai(l, { ...META, demarreLe: jours(3).toISOString() })).not.toEqual(e);
  });
  it("40 articles au plus, « laisser » seulement s'il reste de la place", () => {
    const e = tirerEssai([...liste(60), ...liste(20, "fusionner"), ...liste(9, "laisser")], META);
    expect(e.articles).toHaveLength(40);
    expect(e.articles.some((a) => a.groupe === "hors_essai")).toBe(false);
    expect(tirerEssai([...liste(38), ...liste(9, "laisser")], META).articles).toHaveLength(40);
  });
  it("un autre thème n'entre jamais", () => {
    expect(tirerEssai([explore(1), explore(2, "enrichir", "t2")], META).articles).toHaveLength(1);
  });
});

describe("lireEssais", () => {
  it("absent : liste vide ; incompris : null, jamais écrasé", async () => {
    expect(lireEssais(undefined)).toEqual([]);
    for (const v of [[], "x", { essais: {} }, { essais: [{ version: 2 }] }]) {
      expect(lireEssais(v)).toBeNull();
      const b = base({ valeur: v });
      expect(await demarrer(b, liste(4)).issue).toBe("illisible");
      expect(b.etat.valeur).toEqual(v);
    }
  });
});

describe("demarrerEssai", () => {
  it("fige la liste calculée côté serveur", async () => {
    const b = base();
    expect(await demarrer(b, liste(4)).issue).toBe("demarre");
    expect(b.essais()).toEqual([tirerEssai(liste(4), META)]);
  });
  it("éteint : refus sans aucune lecture", async () => {
    const b = base();
    const d = demarrer(b, liste(4), {});
    expect(await d.issue).toBe("eteint");
    expect(d.charger).not.toHaveBeenCalled();
    expect(b.lectures).not.toHaveBeenCalled();
  });
  it("relevé illisible, thème inconnu, moins de 2 articles à traiter : refus", async () => {
    expect(await demarrer(base(), null).issue).toBe("releve_indisponible");
    expect(await demarrer(base(), [explore(1), ...liste(5, "laisser")]).issue).toBe("trop_peu");
    expect(await demarrer(base(), [explore(1, "enrichir", "t2")]).issue).toBe("trop_peu");
  });
  it("double clic sur « Démarrer » : un seul essai, et les deux envois disent « démarré »", async () => {
    const b = base();
    const r = await Promise.all([demarrer(b, liste(4)).issue, demarrer(b, liste(4)).issue]);
    expect(r).toEqual(["demarre", "demarre"]);
    expect(b.essais()).toHaveLength(1);
  });
  it("refusé jusqu'à J+35 du dernier geste, permis après un arrêt ; 5 essais gardés", async () => {
    const e = essai([article("a", { fait: "enrichi" })]);
    expect(await demarrer(avec(e), liste(4), ENV, jours(34)).issue).toBe("deja_en_cours");
    expect(await demarrer(avec(e), liste(4), ENV, jours(36)).issue).toBe("demarre");
    const arrete = { ...e, arreteLe: jours(1).toISOString() };
    const b = base({ valeur: { essais: Array.from({ length: 5 }, () => arrete) } });
    expect(await demarrer(b, liste(4), ENV, jours(2)).issue).toBe("demarre");
    expect(b.essais()).toHaveLength(5);
    expect(b.essais().at(-1)!.demarreLe).toBe(jours(2).toISOString());
  });
  it("sans aucun geste, l'essai est fini après 14 jours", async () => {
    const e = essai([article("a")]);
    expect(await demarrer(avec(e), liste(4), ENV, jours(13)).issue).toBe("deja_en_cours");
    expect(await demarrer(avec(e), liste(4), ENV, jours(15)).issue).toBe("demarre");
  });
});

describe("gestes : qui, quand", () => {
  const corps = { a: "<p>neuf</p>" };
  const gestes = {
    enrichi: (b: ReturnType<typeof base>, id: string, m = DEMAIN, env: object = ENV) =>
      marquerEnrichi({ prisma: b.prisma, env: env as never, maintenant: m }, id, "u1"),
    ecarter: (b: ReturnType<typeof base>, id: string, m = DEMAIN, env: object = ENV) =>
      ecarterArticle({ prisma: b.prisma, env: env as never, maintenant: m }, id, "u1"),
    fusionner: async (b: ReturnType<typeof base>, id: string, m = DEMAIN, env: object = ENV) =>
      (
        await fusionnerDansEssai(
          { prisma: b.prisma, env: env as never, maintenant: m, fusionner: vi.fn() as never },
          id,
          "u1",
        )
      ).issue,
    reecrire: async (b: ReturnType<typeof base>, id: string, m = DEMAIN, env: object = ENV) =>
      (await articleAReecrire({ prisma: b.prisma, env: env as never, maintenant: m }, id)).issue,
  };
  const noms = Object.keys(gestes) as Array<keyof typeof gestes>;
  const cible = { articleId: "c", chemin: "/fr/blog/c", titre: "C" };

  it.each(noms)("%s : témoin, hors essai ou inconnu refusés", async (g) => {
    const e = essai([
      article("a", { groupe: "temoin" }),
      article("f", { groupe: "temoin", action: "fusionner", cible }),
      article("l", { groupe: "hors_essai", action: "laisser" }),
    ]);
    for (const id of ["a", "f", "l", "zzz"]) {
      const b = avec(e, { corps });
      expect(await gestes[g](b, id)).toBe("refuse");
      expect(b.essais()).toEqual([e]);
    }
  });
  it.each(noms)("%s : refusé après 14 jours, essai arrêté, ou éteint", async (g) => {
    const l = [article("a"), article("f", { action: "fusionner", cible })];
    const id = g === "fusionner" ? "f" : "a";
    expect(await gestes[g](avec(essai(l), { corps }), id, () => jours(14))).toBe("gestes_fermes");
    const arrete = essai(l, { arreteLe: jours(0.5).toISOString() });
    expect(await gestes[g](avec(arrete, { corps }), id)).toBe("gestes_fermes");
    const b = avec(essai(l), { corps });
    expect(await gestes[g](b, id, DEMAIN, {})).toBe("eteint");
    expect(b.lectures).not.toHaveBeenCalled();
  });
  it("double clic : le second envoi rend le résultat du premier, sans rien réécrire", async () => {
    const b = avec(essai([article("a")]), { corps });
    expect(await gestes.ecarter(b, "a")).toBe("ecarte");
    const ecrit = structuredClone(b.essais());
    expect(await gestes.ecarter(b, "a", () => new Date(jours(1).getTime() + 2_000))).toBe("ecarte");
    expect(b.essais()).toEqual(ecrit);
    // Un autre geste, ou le même bien plus tard, reste refusé.
    expect(await gestes.enrichi(b, "a")).toBe("deja_decide");
    expect(await gestes.ecarter(b, "a", () => jours(2))).toBe("deja_decide");
  });
  it("un article déjà décidé ne l'est pas deux fois", async () => {
    const e = essai([article("a", { fait: "ecarte" })]);
    expect(await gestes.enrichi(avec(e, { corps }), "a")).toBe("deja_decide");
    expect(await gestes.ecarter(avec(e, { corps }), "a")).toBe("deja_decide");
  });
  it("« Écarter » vaut pour les deux propositions", async () => {
    const b = avec(essai([article("f", { action: "fusionner", cible })]));
    expect(await gestes.ecarter(b, "f")).toBe("ecarte");
    expect(b.essais()[0]!.articles[0]!.geste).toEqual({
      etat: "ecarte",
      le: jours(1).toISOString(),
      par: "u1",
    });
  });

  it("« C'est enrichi » : refusé sans changement de texte, ou sur une fusion", async () => {
    const e = essai([
      article("a", { hashCorps: hashTexte("<p>vieux</p>") }),
      article("f", { action: "fusionner", cible }),
    ]);
    const b = avec(e, { corps: { a: "<p>vieux</p>", f: "x" } });
    expect(await gestes.enrichi(b, "a")).toBe("texte_inchange");
    expect(await gestes.enrichi(b, "f")).toBe("refuse");
    expect(b.essais()).toEqual([e]);
    const c = avec(e, { corps: { a: "<p>neuf</p>" } });
    expect(await gestes.enrichi(c, "a")).toBe("enrichi");
    expect(c.essais()[0]!.articles[0]!.geste?.etat).toBe("enrichi");
  });
  it("réécriture : seulement un article à enrichir, identifiant fixe par article et par essai", async () => {
    const b = avec(essai([article("a"), article("f", { action: "fusionner", cible })]), { corps });
    const lire = (id: string) =>
      articleAReecrire({ prisma: b.prisma, env: ENV, maintenant: DEMAIN }, id);
    const r = await lire("a");
    expect(r).toMatchObject({ issue: "ok", slug: "slug-a" });
    expect(await lire("a")).toEqual(r);
    // BullMQ refuse « : » dans un identifiant de tâche.
    expect((r as { jobId: string }).jobId).not.toContain(":");
    expect((await lire("f")).issue).toBe("refuse");
  });
});

describe("fusionnerDansEssai", () => {
  const cible = { articleId: "c", chemin: "/fr/blog/figee", titre: "C" };
  const e = essai([article("f", { action: "fusionner", cible }), article("a")]);
  const redirection = (o: Partial<Redirection> = {}): Redirection => ({
    source: "/fr/blog/f",
    cible: cible.chemin,
    etat: "active",
    creeLe: jours(1),
    auteur: "u9",
    ...o,
  });
  const lancer = (b: ReturnType<typeof base>, resultat: unknown, quand = DEMAIN) => {
    const fusionner = vi.fn(async (..._a: unknown[]) => resultat);
    const issue = fusionnerDansEssai(
      { prisma: b.prisma, env: ENV, maintenant: quand, fusionner: fusionner as never },
      "f",
      "u1",
    );
    return { fusionner, issue };
  };

  it("passe la cible FIGÉE, puis note le geste", async () => {
    const b = avec(e);
    const { fusionner, issue } = lancer(b, { ok: true, source: "/fr/blog/f", cible: cible.chemin });
    expect(await issue).toEqual({ issue: "fusionne", source: "/fr/blog/f", cible: cible.chemin });
    expect(fusionner.mock.calls[0]!.slice(1)).toEqual([
      { articleId: "f", cible: "/fr/blog/figee" },
      "u1",
    ]);
    expect(b.essais()[0]!.articles[0]!.geste).toMatchObject({ etat: "fusionne", par: "u1" });
  });
  it("redirections éteintes : aucune fusion", async () => {
    const fusionner = vi.fn();
    const b = avec(e);
    expect(
      await fusionnerDansEssai(
        {
          prisma: b.prisma,
          env: { SEO_EXPLOREES_ENABLED: "true" },
          maintenant: DEMAIN,
          fusionner: fusionner as never,
        },
        "f",
        "u1",
      ),
    ).toEqual({ issue: "redirections_eteintes" });
    expect(fusionner).not.toHaveBeenCalled();
  });
  it("refus de K10 : rien noté, motif rendu", async () => {
    const b = avec(e);
    expect(await lancer(b, { ok: false, motif: "cible_invalide" }).issue).toEqual({
      issue: "refus_fusion",
      motif: "cible_invalide",
    });
    expect(b.essais()).toEqual([e]);
  });
  it("fusion faite mais essai non écrit : l'écran la voit, un second clic répare sans rien refaire", async () => {
    const b = avec(e, { redirections: [redirection()] });
    expect(avecRedirections(e, b.redirections).articles[0]!.geste).toEqual({
      etat: "fusionne",
      le: jours(1).toISOString(),
      par: "u9",
    });
    const { fusionner, issue } = lancer(b, null);
    expect((await issue).issue).toBe("fusionne");
    expect(fusionner).not.toHaveBeenCalled();
    expect(b.essais()[0]!.articles[0]!.geste).toMatchObject({ etat: "fusionne", par: "u9" });
  });
  it("fusion annulée : redevient « non traitée »", () => {
    const f = essai([article("f", { action: "fusionner", cible, fait: "fusionne" })]);
    const vu = avecRedirections(f, [redirection({ etat: "annulee" })]);
    expect(vu.articles[0]!.geste).toBeUndefined();
    expect(vu.articles[0]!.fusionAnnulee).toBe(true);
    expect(calendrierEssai(vu, jours(15)).enCours).toBe(false);
  });
});

describe("arreterEssai", () => {
  const e = essai([article("a", { fait: "enrichi" }), article("b")]);
  const redis = () => {
    const cles = new Map<string, string>();
    return {
      cles,
      get: async (c: string) => cles.get(c) ?? null,
      set: async (c: string, v: string) => void cles.set(c, v),
    };
  };
  const arreter = (b: ReturnType<typeof base>, env: object = ENV, r = redis(), qui = "u1") =>
    arreterEssai({ prisma: b.prisma, redis: r, env: env as never, maintenant: DEMAIN }, qui);
  it("ferme les gestes et garde l'historique", async () => {
    const b = avec(e);
    const r = redis();
    expect(await arreter(b, ENV, r)).toBe("arrete");
    expect(b.essais()).toEqual([{ ...e, arreteLe: jours(1).toISOString() }]);
    // Double clic : même résultat, rien de réécrit. Clé absente (une minute après) : plus rien à arrêter.
    expect(await arreter(b, ENV, r)).toBe("arrete");
    expect(b.essais()).toEqual([{ ...e, arreteLe: jours(1).toISOString() }]);
    expect(await arreter(b)).toBe("aucun_essai");
  });
  it("l'arrêt de l'essai précédent n'est pas un premier envoi pour le suivant", async () => {
    const r = redis();
    expect(await arreter(avec(e), ENV, r)).toBe("arrete");
    const suivant = { ...e, demarreLe: jours(1).toISOString(), arreteLe: jours(1).toISOString() };
    expect(await arreter(avec(suivant), ENV, r)).toBe("aucun_essai");
  });
  it("éteint, ou aucun essai : refus", async () => {
    expect(await arreter(avec(e), {})).toBe("eteint");
    expect(await arreter(base())).toBe("aucun_essai");
  });
});
