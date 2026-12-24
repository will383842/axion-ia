/**
 * Champ REPORTÉ (`origine` + `reporte: true`) : rien n'est écrit, ses ambigus ne bloquent plus l'apply,
 * et il reste listé comme à traiter.
 */
import { describe, expect, it } from "vitest";
import {
  type Champs,
  type Overrides,
  ambigusNonCouverts,
  empreinte,
  empreintePlan,
  integrerOverrides,
  refuserSiAmbigus,
  resume,
  sectionReportes,
} from "./plan";
import { construireRapport } from "./rapport";

const CLE = "article_translation:x";
const BODY = "<p>Ancien corps.</p>";
const originaux: Champs = { body: BODY, bodyText: "Ancien corps.", metaTitle: "Titre" };

const proposition = () => ({
  cle: CLE,
  table: "article_translation" as const,
  id: "x",
  avant: { ...originaux },
  apres: { metaTitle: "Titre neuf" } as Champs,
  ambigus: [`${CLE}.body : phrase mixte : « Un. »`, `${CLE}.body : autre cas : « Deux. »`],
  conserves: [],
});

const entree = { origine: empreinte(BODY), reporte: true };
const jouer = (body: object, autres: Overrides[string] = {}, p = proposition()) =>
  integrerOverrides(p, CLE, originaux, { [CLE]: { body, ...autres } } as Overrides);

describe("champ reporté", () => {
  it("n'écrit rien pour le champ, et ses ambigus ne bloquent plus l'apply", () => {
    const r = jouer(entree);
    const p = r.proposition!;
    expect(r.ignores).toEqual([]);
    expect(p.apres).toEqual({ metaTitle: "Titre neuf" });
    expect(p.surcharges).toEqual([]);
    expect(ambigusNonCouverts([p])).toEqual([]);
    expect(() => refuserSiAmbigus([p], null)).not.toThrow();
  });

  it("retire la réécriture automatique du champ reporté", () => {
    const depart = proposition();
    depart.apres = { body: "<p>Réécrit.</p>", bodyText: "Réécrit." };
    expect(jouer(entree, {}, depart).proposition!.apres).toEqual({});
  });

  it("compte les reportés à part, sans les compter dans les ambigus", () => {
    const p = jouer(entree).proposition!;
    expect(resume([p])).toEqual({
      a_reecrire: 1,
      ambigus: 0,
      partiels: 0,
      total: 1,
      reportes: 1,
    });
    expect(resume([proposition()])).not.toHaveProperty("reportes");
  });

  it("liste le champ et ses ambigus dans le rapport", () => {
    const p = jouer(entree).proposition!;
    const section = sectionReportes([p]).join("\n");
    expect(section).toContain("## Champs reportés (hors lot, encore à traiter)");
    expect(section).toContain(`- \`${CLE}\` · body`);
    expect(section).toContain("  - phrase mixte : « Un. »");
    expect(section).toContain("  - autre cas : « Deux. »");
    expect(construireRapport("dry-run", [p], [], "sha")).toContain("ambigus : 0 · reportés : 1");
    expect(sectionReportes([proposition()])).toEqual([]);
  });

  it("entre dans l'empreinte du plan", () => {
    const p = jouer(entree).proposition!;
    const sans = { ...p, reportes: {} };
    expect(empreintePlan([p])).not.toBe(empreintePlan([sans]));
    expect(empreintePlan([sans])).toBe(empreinte([[CLE, sans.apres]]));
  });

  it("est ignoré si l'empreinte ne correspond pas : l'ambigu bloque de nouveau", () => {
    const r = jouer({ origine: empreinte("autre valeur"), reporte: true });
    expect(r.ignores).toEqual([expect.stringContaining("l'empreinte de l'original")]);
    expect(r.proposition!.reportes).toBeUndefined();
    expect(ambigusNonCouverts([r.proposition!])).toHaveLength(2);
    expect(() => refuserSiAmbigus([r.proposition!], null)).toThrow(/REFUSÉ/);
  });

  it.each([{ valeur: "<p>x</p>" }, { valeur: "" }, { admis: ["a"] }, { termesGardes: ["a"] }])(
    "ne se combine pas avec %o",
    (extra) => {
      const r = jouer({ ...entree, ...extra });
      expect(r.ignores).toEqual([expect.stringContaining("report refusé")]);
      expect(r.proposition!.reportes).toBeUndefined();
      expect(r.proposition!.surcharges).toEqual([]);
      expect(ambigusNonCouverts([r.proposition!])).toHaveLength(2);
    },
  );

  it("le texte brut dérivé suit le sort du corps reporté", () => {
    const depart = proposition();
    depart.ambigus.push(`${CLE}.bodyText : bodyText à resynchroniser`);
    const r = jouer(
      entree,
      { bodyText: { origine: empreinte("Ancien corps."), valeur: "Nouveau." } },
      depart,
    );
    expect(r.ignores).toEqual([expect.stringContaining(`${CLE}.bodyText : le corps`)]);
    expect(r.proposition!.apres).not.toHaveProperty("bodyText");
    expect(r.proposition!.reportes!["bodyText"]).toHaveLength(1);
    expect(ambigusNonCouverts([r.proposition!])).toEqual([]);
  });
});
