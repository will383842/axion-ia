// @vitest-environment node
import { describe, expect, it } from "vitest";

import type { MiseAJourGoogle } from "../../donnees/mises-a-jour-google";
import { mesurerEssai, type EtatLu } from "../mesure";
import type { ArticleEssai, EssaiO8 } from "../modele";
import { article, DEPART, essai, jours } from "./essai-fabrique";

const INDEXEE = { verdict: "PASS", couverture: "Submitted and indexed" };
const EXPLOREE = { verdict: "NEUTRAL", couverture: "Crawled - currently not indexed" };

const etat = (id: string, indexee: boolean, o: Partial<EtatLu> = {}): EtatLu => ({
  chemin: `/fr/blog/${id}`,
  inspecteLe: jours(20),
  dernierPassageRobot: jours(19),
  ...(indexee ? INDEXEE : EXPLOREE),
  ...o,
});
/** `n` enrichis et `n` témoins, dont `ie` et `it` indexés. Dernier geste : le jour du départ. */
function cas(n: number, ie: number, it: number, m = n) {
  const e: ArticleEssai[] = Array.from({ length: n }, (_, i) =>
    article(`e${i}`, { fait: "enrichi" }),
  );
  const t = Array.from({ length: m }, (_, i) => article(`t${i}`, { groupe: "temoin" }));
  const etats = [
    ...e.map((_, i) => etat(`e${i}`, i < ie)),
    ...t.map((_, i) => etat(`t${i}`, i < it)),
  ];
  const hash = new Map<string, string>([
    ...e.map((a): [string, string] => [a.articleId, "nouveau"]),
    ...t.map((a): [string, string] => [a.articleId, a.hashCorps]),
  ]);
  return { e: essai([...e, ...t]), etats, hash };
}
const mesurer = (
  c: { e: EssaiO8; etats: EtatLu[]; hash: Map<string, string> },
  quand = jours(29),
  o: { derniere?: Date | null; maj?: MiseAJourGoogle[] } = {},
) =>
  mesurerEssai(
    c.e,
    { lignes: c.etats, derniere: o.derniere === undefined ? quand : o.derniere },
    c.hash,
    o.maj ?? [],
    quand,
  );
const maj = (debut: string, fin: string): MiseAJourGoogle => ({
  id: "x",
  nature: "fond",
  libelle: "x",
  debut,
  fin,
});

describe("mesurerEssai : un test par verdict", () => {
  it("gestes en cours : pas de date, pas de verdict", () => {
    const c = cas(10, 8, 1);
    const e = essai([...c.e.articles, article("reste")]);
    expect(mesurer({ ...c, e }, jours(10))).toMatchObject({ verdict: "gestes_en_cours" });
    expect(mesurer({ ...c, e }, jours(29)).verdict).toBe("mieux");
  });
  it("aucun geste : pas de mesure, « écarté » n'en est pas un", () => {
    const c = cas(10, 8, 1);
    const e = essai(
      c.e.articles.map((a) => (a.geste ? article(a.articleId, { fait: "ecarte" }) : a)),
    );
    expect(mesurer({ ...c, e }).verdict).toBe("sans_geste");
  });
  it("avant J+28 du DERNIER geste : en attente", () => {
    const c = cas(10, 8, 1);
    expect(mesurer(c, jours(27)).verdict).toBe("en_attente");
    const e = essai([...c.e.articles, article("tard", { fait: "enrichi", le: jours(5) })]);
    expect(mesurer({ ...c, e }, jours(32)).verdict).toBe("en_attente");
  });
  it("perturbé : une mise à jour de Google chevauche la période", () => {
    const c = cas(10, 8, 1);
    expect(mesurer(c, jours(29), { maj: [maj("2027-01-20", "2027-01-22")] }).verdict).toBe(
      "perturbe",
    );
    expect(mesurer(c, jours(29), { maj: [maj("2026-11-10", "2026-11-24")] }).verdict).toBe("mieux");
  });
  it("trop peu d'articles : moins de 10 d'un côté ou de l'autre", () => {
    expect(mesurer(cas(9, 9, 0, 10)).verdict).toBe("trop_peu");
    expect(mesurer(cas(10, 10, 0, 9)).verdict).toBe("trop_peu");
  });
  it("trop tôt : moins de la moitié des enrichis revus par Google", () => {
    const c = cas(10, 0, 0);
    const vieux = (n: number) =>
      c.etats.map((x, i) => (i < n ? { ...x, dernierPassageRobot: jours(-3) } : x));
    expect(mesurer({ ...c, etats: vieux(6) }).verdict).toBe("trop_tot");
    expect(mesurer({ ...c, etats: vieux(5) }).verdict).toBe("pas_de_difference");
  });
  it("mesure impossible : aucune inspection depuis 7 jours", () => {
    const c = cas(10, 8, 1);
    expect(mesurer(c, jours(29), { derniere: jours(21) }).verdict).toBe("mesure_impossible");
    expect(mesurer(c, jours(29), { derniere: null }).verdict).toBe("mesure_impossible");
    expect(mesurer(c, jours(29), { derniere: jours(23) }).verdict).toBe("mieux");
  });
  it("mieux, moins bien, pas de différence : seulement si les intervalles ne se touchent pas", () => {
    // Chiffres annoncés à l'écran : 10 contre 10 avec 1 témoin indexé, il en faut 8 ; 20 contre 20, 9.
    expect(mesurer(cas(10, 8, 1)).verdict).toBe("mieux");
    expect(mesurer(cas(10, 7, 1)).verdict).toBe("pas_de_difference");
    expect(mesurer(cas(20, 9, 1)).verdict).toBe("mieux");
    expect(mesurer(cas(20, 8, 1)).verdict).toBe("pas_de_difference");
    expect(mesurer(cas(10, 1, 8)).verdict).toBe("moins_bien");
  });
});

describe("mesurerEssai : ce qui est compté", () => {
  it("page non revue : « pas indexée » dans les DEUX groupes, et comptée à part", () => {
    const c = cas(10, 10, 10);
    const etats = c.etats.map((x) =>
      ["e0", "t0", "t1"].some((id) => x.chemin.endsWith(`/${id}`))
        ? { ...x, dernierPassageRobot: jours(-1) }
        : x,
    );
    const r = mesurer({ ...c, etats: etats.filter((x) => !x.chemin.endsWith("/t2")) });
    expect(r.enrichis).toMatchObject({ n: 10, indexes: 9, nonRevues: 1 });
    expect(r.temoins).toMatchObject({ n: 10, indexes: 7, nonRevues: 3 });
  });
  it("enrichi : revu APRÈS son propre geste, pas seulement après le départ", () => {
    const c = cas(10, 10, 0);
    const e = essai([...c.e.articles.slice(1), article("e0", { fait: "enrichi", le: jours(6) })]);
    const etats = c.etats.map((x) =>
      x.chemin.endsWith("/e0") ? { ...x, dernierPassageRobot: jours(3) } : x,
    );
    expect(mesurer({ ...c, e, etats }, jours(35)).enrichis).toMatchObject({
      indexes: 9,
      nonRevues: 1,
    });
  });
  it("témoin modifié ou plus en ligne : sorti du compte, et c'est dit", () => {
    const c = cas(12, 12, 0);
    c.hash.set("t0", "autre");
    c.hash.delete("t1");
    expect(mesurer(c).temoins).toMatchObject({ n: 10, sortis: 2 });
  });
  it("enrichi dont l'ancien texte est revenu : sorti du compte", () => {
    const c = cas(12, 12, 0);
    c.hash.set("e0", "h-e0");
    expect(mesurer(c).enrichis).toMatchObject({ n: 11, sortis: 1 });
  });
  it("état lu à la date de mesure, pas après", () => {
    const c = cas(10, 0, 0);
    const apres = c.etats
      .filter((x) => x.chemin.includes("/e"))
      .map((x) => ({ ...x, ...INDEXEE, inspecteLe: jours(36), dernierPassageRobot: jours(36) }));
    const r = mesurer({ ...c, etats: [...apres, ...c.etats] }, jours(60), { derniere: jours(35) });
    expect(r).toMatchObject({ verdict: "pas_de_difference", definitif: true });
    expect(r.enrichis.indexes).toBe(0);
  });
  it("provisoire à J+28, définitif à J+35", () => {
    expect(mesurer(cas(10, 8, 1), jours(28)).definitif).toBe(false);
    expect(mesurer(cas(10, 8, 1), jours(35)).definitif).toBe(true);
  });
  it("écartés et non faits : affichés à part, jamais comptés comme traités", () => {
    const c = cas(10, 8, 1);
    const e = essai([...c.e.articles, article("x", { fait: "ecarte" }), article("y")]);
    expect(mesurer({ ...c, e })).toMatchObject({
      verdict: "mieux",
      enrichis: { n: 10 },
      ecartes: 1,
      nonFaits: 1,
    });
  });
  it("fusions : hors comparaison ; redirection vue et arrivée toujours indexée", () => {
    const c = cas(10, 8, 1);
    const f = (id: string, chemin: string) =>
      article(id, {
        action: "fusionner",
        fait: "fusionne",
        cible: { articleId: "c", chemin, titre: "c" },
      });
    const e = essai([...c.e.articles, f("f1", "/fr/blog/c1"), f("f2", "/fr/blog/c2")]);
    const r = mesurer({
      ...c,
      e,
      etats: [
        ...c.etats,
        etat("f1", false, { verdict: "NEUTRAL", couverture: "Page with redirect" }),
        etat("c1", true),
        etat("c2", false),
      ],
    });
    expect(r).toMatchObject({
      verdict: "mieux",
      enrichis: { n: 10 },
      fusions: { faites: 2, vues: 1, arriveesIndexees: 1 },
    });
  });
  it("arrêté : les gestes faits se mesurent quand même", () => {
    const c = cas(10, 8, 1);
    const e = essai([...c.e.articles, article("reste")], { arreteLe: jours(2).toISOString() });
    expect(mesurer({ ...c, e }, jours(5)).verdict).toBe("en_attente");
    expect(mesurer({ ...c, e }, jours(29)).verdict).toBe("mieux");
    expect(DEPART < jours(1)).toBe(true);
  });
});
