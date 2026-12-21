import { describe, expect, it } from "vitest";
import { mentionneJourneeIA } from "../../quality/relecture-journee-ia";
import { evaluerB07 } from "../criteres/apport";
import { compterMots } from "../html";
import {
  bornerMetaDescription,
  bornerReponseDirecte,
  completerSortiePourPorte,
  detecterApports,
  garantirLiensInternes,
  motClePourPorte,
} from "../preparer-sortie";
import { REGLAGES_PAR_DEFAUT } from "../reglages";
import { contenuValide as contenu, contexteValide as contexte } from "./fixtures";

const A = "<p>Exemple type : une entreprise de 45 salariés gagne 12 heures par mois.</p>";
const B =
  '<p>Selon <a href="https://www.insee.fr/etude">l’Insee</a>, 10 % des entreprises utilisaient l’IA en 2024.</p>';
const C = `<p>Le règlement européen impose une formation des équipes. ${"mot ".repeat(25)}</p>`;
const types = (html: string) => detecterApports(html).map((a) => a.type);

describe("detecterApports", () => {
  it("relève un apport par type et laisse la porte juger", () => {
    const corps = A + B + C + A;
    expect(types(corps).sort()).toEqual(["A", "B", "C"]);
    const c = contenu({ corpsHtml: corps, apportsConserves: detecterApports(corps) });
    expect(evaluerB07(c, contexte(), REGLAGES_PAR_DEFAUT).statut).toBe("ok");
  });

  it("n'invente rien : texte banal, chiffre sans source, point de droit seulement nommé", () => {
    expect(types("<p>L’IA aide les entreprises.</p>")).toEqual([]);
    expect(types("<p>En 2024, 10 % des entreprises utilisaient l’IA.</p>")).toEqual([]);
    expect(types("<p>Pensez à l’AI Act.</p>")).toEqual([]);
    expect(types("<p>Nous formons des groupes de 20 salariés en 2 jours.</p>")).toEqual([]);
  });

  it("refuse les tournures ordinaires et ne tire qu'un type d'un paragraphe", () => {
    const lien = '<a href="https://www.insee.fr/e">l’Insee</a>';
    expect(
      types(
        `<p>Selon ${lien}, dans 12 % des cas, les entreprises de 50 salariés ont testé en 2024.</p>`,
      ),
    ).toEqual(["B"]);
    expect(types("<p>En cas de panne, 50 salariés perdent 2 heures.</p>")).toEqual([]);
    expect(types("<p>Dans cette situation, 50 salariés perdent 2 heures.</p>")).toEqual([]);
    expect(
      types(
        `<p>Par exemple, 50 salariés gagnent 10 % en 2024 selon ${lien} et le CSE ${"mot ".repeat(25)}</p>`,
      ),
    ).toEqual(["A"]);
  });

  it("ignore la bibliographie et les liens vers notre site", () => {
    expect(types(`<h2>Sources</h2><ul><li>${B}</li></ul>`)).toEqual([]);
    expect(types(B.replace("www.insee.fr", "axion-ia.com"))).toEqual([]);
  });

  it("un seul type d'apport : B07 refuse toujours", () => {
    const c = contenu({ corpsHtml: B, apportsConserves: detecterApports(B) });
    expect(evaluerB07(c, contexte(), REGLAGES_PAR_DEFAUT).statut).toBe("echec");
  });
});

describe("completerSortiePourPorte", () => {
  it("complète l'absent, ne change ni le texte ni l'existant", () => {
    const s = { title: "Budget IA : le dossier", bodyHtml: A + B };
    const r = completerSortiePourPorte(s, null);
    expect(r).toMatchObject({ ...s, primaryKeyword: s.title });
    expect(r.apportsMarques).toHaveLength(2);
    expect(s).not.toHaveProperty("primaryKeyword");
    const marques = [{ type: "C", html: "x" }];
    expect(
      completerSortiePourPorte({ ...s, primaryKeyword: "k", apportsMarques: marques }, null),
    ).toEqual({ ...s, primaryKeyword: "k", apportsMarques: marques });
  });

  it("préfère le mot-clé du job au titre", () => {
    expect(motClePourPorte({ title: "Titre" }, { primaryKeyword: "charte IA" })).toBe("charte IA");
    expect(
      motClePourPorte({ title: "T", contexteGeneration: { resolvedKeyword: "devis" } }, {}),
    ).toBe("devis");
    expect(motClePourPorte({}, null)).toBeNull();
  });
});

describe("garantirLiensInternes", () => {
  const catalogue = [
    { url: "/audit", keywords: ["audit"] },
    { url: "/audit/par-ville/lyon", keywords: ["Lyon"], exact: true },
    { url: "/formations", keywords: ["formation"] },
  ];
  const nb = (h: string) => new Set([...h.matchAll(/href="(\/[^"]*)"/g)].map((m) => m[1])).size;

  it("lie les mots du texte, jamais un titre, puis complète avant les sources", () => {
    const r = garantirLiensInternes(
      "<h2>Un audit</h2><p>Un audit puis une formation à Lyon.</p><h2>Sources</h2><ul></ul>",
      catalogue,
    );
    expect(r).toContain("<h2>Un audit</h2>");
    expect(r).toContain('<a href="/audit"');
    expect(r).not.toContain("par-ville");
    expect(nb(r)).toBe(3);
    expect(r.indexOf("Pour aller plus loin")).toBeLessThan(r.indexOf("<h2>Sources"));
  });

  it("ne coupe pas un mot accentué, ne lie ni citation ni tableau", () => {
    const h =
      "<blockquote><p>Un audit.</p></blockquote><table><tr><td><p>Un audit.</p></td></tr></table><p>Déjà audité.</p>";
    const r = garantirLiensInternes(h, [{ url: "/audit", keywords: ["audit"] }]);
    expect(r.startsWith(h)).toBe(true);
    expect(r).not.toContain('href="/audit"');
  });

  it("n'ajoute jamais la Journée IA, qui imposerait une relecture humaine", () => {
    const r = garantirLiensInternes("<p>Une journée de formation IA pour vos équipes.</p>", [
      { url: "/journee-ia", keywords: ["journée de formation IA"] },
    ]);
    expect(nb(r)).toBe(3);
    expect(mentionneJourneeIA(r)).toBe(false);
  });

  it("ne change rien si trois pages sont déjà liées, préfixe /fr compris", () => {
    const h =
      '<p><a href="/fr/audit">a</a><a href="/blog">b</a><a href="https://axion-ia.com/fr/glossaire">c</a> formation</p>';
    expect(garantirLiensInternes(h, catalogue)).toBe(h);
    const doublon = '<p><a href="/fr/audit">a</a><a href="/audit">b</a></p>';
    expect(garantirLiensInternes(doublon, [])).toContain("Pour aller plus loin");
  });
});

describe("bornerReponseDirecte", () => {
  const phrase = (n: number) => `Mot ${"mot ".repeat(n - 2)}fin.`;
  it("retire la dernière phrase seulement si le reste garde 40 à 60 mots", () => {
    const ok = `${phrase(45)} ${phrase(20)}`;
    expect(compterMots(bornerReponseDirecte(ok))).toBe(45);
    const tropCourt = `${phrase(30)} ${phrase(40)}`;
    expect(bornerReponseDirecte(tropCourt)).toBe(tropCourt);
    expect(bornerReponseDirecte(phrase(50))).toBe(phrase(50));
    const abrege = `Mot ${"mot ".repeat(44)}M. Dupont ${"mot ".repeat(20)}fin.`;
    expect(bornerReponseDirecte(abrege)).toBe(abrege);
  });
});

describe("bornerMetaDescription", () => {
  const debut =
    "Vous tapez vos devis le soir après les visites ? Découvrez comment l'IA prépare un premier jet à partir de vos notes vocales";

  it("coupe à la virgule de liaison quand la suite dépasse 160 caractères", () => {
    const longue = `${debut}, et pourquoi l'usage passe avant l'outil.`;
    expect(longue.length).toBeGreaterThan(160);
    expect(bornerMetaDescription(longue)).toBe(`${debut}.`);
  });

  it("préfère la dernière fin de phrase qui tient", () => {
    expect(bornerMetaDescription(`${debut}. Un guide concret pour les artisans du bâtiment.`)).toBe(
      `${debut}.`,
    );
  });

  it("une méta de 170 caractères sort à 160 au plus et passe la porte (110 à 160)", () => {
    const m = `${"mot ".repeat(42)}fin`.slice(0, 170);
    expect(m.length).toBe(170);
    const r = bornerMetaDescription(m);
    expect(r.length).toBeLessThanOrEqual(160);
    expect(r.length).toBeGreaterThanOrEqual(110);
    expect(r.endsWith("…")).toBe(true);
    expect(r.slice(0, -1).endsWith("mot")).toBe(true);
  });

  it("une méta de 100 caractères reste inchangée (la porte la refuse)", () => {
    const m = `${"a".repeat(99)}.`;
    expect(bornerMetaDescription(m)).toBe(m);
  });

  it("laisse le texte conforme inchangé, et ramène à 160 le texte sans coupe propre", () => {
    expect(bornerMetaDescription(`${debut}.`)).toBe(`${debut}.`);
    const sansCoupe = "mot ".repeat(50).trim();
    const r = bornerMetaDescription(sansCoupe);
    expect(r.length).toBeLessThanOrEqual(160);
    expect(r.endsWith("mot…")).toBe(true);
  });
});
