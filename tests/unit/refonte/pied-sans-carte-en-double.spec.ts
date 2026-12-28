import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * Pied de page public : la carte « Réserver un appel » (`.pd-appel`) s'efface quand la page finit déjà par un encadré
 * qui porte ce bouton. CSS seul (`:has()`), aucun JavaScript. Lecture de fichiers : aucune page n'est importée.
 */
const lire = (chemin: string) => readFileSync(resolve(process.cwd(), chemin), "utf8");
const PAGES = "src/app/[locale]";

const css = lire("public/refonte/nav-2027.css").replace(/\/\*[\s\S]*?\*\//g, "");
const regles = [...css.matchAll(/([^{}]*data-appel-final[^{}]*)\{([^{}]*)\}/g)].map((m) => ({
  selecteur: m[1]!.replace(/\s+/g, " ").trim(),
  corps: m[2]!.replace(/\s+/g, " ").trim(),
}));

/** Balises JSX ouvrantes `<nom …>` d'un fichier, sur une ligne ou plusieurs. */
const balises = (source: string, nom: string) =>
  source.match(new RegExp(`<${nom}\\b[^>]*>`, "g")) ?? [];

describe("règle CSS de la carte d'appel du pied", () => {
  it("une seule règle, qui masque la carte et rien d'autre", () => {
    expect(regles).toHaveLength(1);
    expect(regles[0]!.corps).toBe("display: none;");
    // Un seul sélecteur (les virgules de `:is()` sont internes), qui vise exactement la carte.
    expect(regles[0]!.selecteur).toMatch(/^body:has\(main [^{}]*\) \.pd-pied \.pd-appel$/);
    expect(regles[0]!.selecteur.replace(/:is\([^)]*\)/g, "")).not.toContain(",");
  });

  it("les neuf marqueurs, et seulement s'ils contiennent un lien vers /appel", () => {
    const marqueurs = /:is\(([^)]*)\) a\[href\$="\/appel"\]\)/.exec(regles[0]!.selecteur)?.[1];
    expect(marqueurs?.split(",").map((m) => m.trim())).toEqual([
      ".nuit",
      ".p27-nuit",
      ".sc-nuit",
      ".gr-nuit",
      ".pv-appel",
      ".fq-fin",
      ".cc-appel",
      ".cs-appel",
      "[data-appel-final]",
    ]);
  });
});

describe("encadré de fin marqué sur les pages 2027", () => {
  it.each([["gr-nuit", `${PAGES}/glossaire/_v2027/commun.tsx`]])(
    "le marqueur `.%s` désigne un encadré final existant",
    (classe, fichier) => {
      expect(lire(fichier)).toContain(`className="${classe}"`);
    },
  );

  // Le bandeau de nuit commun porte le marqueur `.p27-nuit` (liste ci-dessus) : il doit contenir le bouton d'appel.
  it.each([
    ["public", `${PAGES}/pour/[public]/_v2027/CorpsPour.tsx`],
    ["prestation par ville", "src/components/prestation-ville-2027/CorpsPrestationVille.tsx"],
  ])("%s : le bandeau de nuit commun ferme la page, avec le bouton d'appel", (_page, fichier) => {
    const source = lire(fichier);
    const bandeaux = [...source.matchAll(/<BandeauNuit\b[\s\S]*?<\/BandeauNuit>/g)];
    expect(bandeaux).toHaveLength(1);
    expect(bandeaux[0]![0]).toContain("<BoutonAppel");
  });

  it("les composants communs posent l'attribut sur demande seulement", () => {
    const section = lire("src/components/pages-2027/socle/Section.tsx");
    expect(section).toContain("appelFinal = false");
    expect(section).toContain('data-appel-final={appelFinal ? "" : undefined}');
    const commun = lire(`${PAGES}/actualites/_v2027/commun.tsx`);
    expect(commun).toContain("sansCartePied = false");
    expect(commun).toContain("appelFinal={sansCartePied}");
  });

  it.each([
    ["méthode", "methodologie/_v2027/Corps.tsx", "t-final"],
    ["transparence", "transparence/_v2027/Corps.tsx", "t-final"],
  ])("%s : la dernière section, et elle seule", (_page, fichier, etiquette) => {
    const sections = balises(lire(`${PAGES}/${fichier}`), "Section");
    expect(sections.filter((s) => /\sappelFinal\b/.test(s))).toEqual([sections.at(-1)]);
    expect(sections.at(-1)).toContain(`etiquette="${etiquette}"`);
  });

  it.each([
    ["actualités", "actualites/_v2027/Corps.tsx"],
    ["connaissances", "connaissances/_v2027/CorpsListe.tsx"],
  ])("%s (liste) : l'appel final commun", (_page, fichier) => {
    const appels = balises(lire(`${PAGES}/${fichier}`), "AppelFinal2027");
    expect(appels).toHaveLength(1);
    expect(appels[0]).toMatch(/\ssansCartePied\b/);
  });

  it("sites web : le bandeau de fin, jamais le héros", () => {
    // Le bandeau de nuit commun (`.p27-nuit`, dans la liste ci-dessus) porte le bouton d'appel : pas d'attribut.
    const source = lire(`${PAGES}/sites-web-augmentes/_v2027/Corps.tsx`);
    const bandeaux = [...source.matchAll(/<BandeauNuit\b[\s\S]*?<\/BandeauNuit>/g)];
    expect(bandeaux).toHaveLength(1);
    expect(bandeaux[0]![0]).toContain("<BoutonAppel");
    expect(source).not.toContain("data-appel-final");
  });

  it("automatisations (/implementation) : l'appel final porte déjà la classe `nuit`", () => {
    expect(lire(`${PAGES}/implementation/_v2027/CorpsHub.tsx`)).toContain("<AppelFinal ");
    const finales = balises(lire(`${PAGES}/implementation/_v2027/ui-2027.tsx`), "section").filter(
      (s) => s.includes('id="appel-final"'),
    );
    expect(finales).toHaveLength(1);
    expect(finales[0]).toContain('className="nuit"');
  });

  it("contact : pas d'encadré d'appel en fin de page, la carte du pied reste", () => {
    expect(lire(`${PAGES}/contact/_v2027/Corps.tsx`)).not.toMatch(/appelFinal|data-appel-final/);
  });
});
