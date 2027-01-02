/**
 * Garde du nouveau design V10 de l'espace apporteur et de la console des apporteurs
 * (EXEC-DESIGN § 0 bis). Elle lit les SOURCES : zéro JavaScript client, tailles de texte, jetons de la
 * charte, rayons, aucun montant en dur, textes passés aux listes d'interdits. Le rougissement est
 * prouvé sur des sources factices.
 */
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";

import { formulesInterdites } from "@/features/apporteurs-reseau/challenge-textes-interdits";

import { FICHIER_DE_TEXTES_SORTI, SORTIS_DE_V10 } from "../../helpers/sortis-de-v10";

const RACINE_ESPACE = "src/app/apporteur/dossier/[id]/[jeton]/_v10";
const RACINE_CONSOLE = "src/components/admin/apporteurs/v10";

/** Recopie en lecture de `INTERDITS_ESPACE` (l-espace-ne-compare-jamais.spec.ts). */
const INTERDITS_ESPACE =
  /classement|\brang\b|objectif|moyenne|record|bravo|félicitations|performance|progression|il vous reste|plus que|jours restants|dépêchez|quota|vs\b|▲|▼|compar(?:aison|er|ez|atif|é|ée)|meilleur|devance|palmar[èe]s|leader|\bscore\b|\b1er\b|\btop\b|Grenoble|Aucun gain garanti/i;

/** EXEC-DESIGN § 0 bis, point 7. */
const INTERDITS_V10: ReadonlyArray<[RegExp, string]> = [
  [/depuis 2023/i, "« depuis 2023 »"],
  [/Grenoble/i, "« Grenoble »"],
  [/Aucun gain garanti/i, "« Aucun gain garanti »"],
  [/[!！]/, "un point d'exclamation"],
  [/il vous reste/i, "« il vous reste »"],
  [/plus que|encore \d+|jours? restants?/i, "un décompte"],
  [/classement|palmar[èe]s|meilleur apporteur/i, "un classement"],
  [/Axion-IA(?!\.com)/, "« Axion-IA » sans « .com »"],
  [/Action IA/i, "« Action IA »"],
  [/palier débloqué/i, "« palier débloqué »"],
  [/bravo/i, "« bravo »"],
];

type Source = { chemin: string; texte: string };

function lister(dossier: string): string[] {
  if (!existsSync(dossier)) return [];
  const sortie: string[] = [];
  for (const nom of readdirSync(dossier)) {
    const p = join(dossier, nom);
    if (statSync(p).isDirectory()) sortie.push(...lister(p));
    else if (/\.(ts|tsx)$/.test(nom)) sortie.push(p);
  }
  return sortie;
}

const estTest = (c: string): boolean => /__tests__|\.spec\.tsx?$/.test(c);
const estDemo = (c: string): boolean => /demo/i.test(c);
const estGraphique = (c: string): boolean => c.includes("/graphiques/");

/** Les fautes de règle trouvées dans un ensemble de sources (liste vide : la garde passe). */
// « use client » : seuls fichiers autorisés, nommés un à un (pas de joker). ADR 0084 (PR #3870) borne le JavaScript client du
// cadre V10 : PlusFeuille.tsx ouvre et ferme la feuille « Plus » (dialog natif), sans donnée de personne.
const USE_CLIENT_AUTORISES = [
  "_v10/PlusFeuille.tsx",
  // BoutonEnvoyer : le partage d'un PDF par le téléphone (navigator.share) n'existe que dans le navigateur.
  "_v10/supports/BoutonEnvoyer.tsx",
];

export function fautes(sources: Source[]): string[] {
  const f: string[] = [];
  for (const { chemin, texte } of sources) {
    if (
      /^\s*["']use client["']/m.test(texte) &&
      !USE_CLIENT_AUTORISES.some((a) => chemin.endsWith(a))
    )
      f.push(`${chemin} : "use client"`);
    if (
      /var\(--color-primary\)|--color-primary\b|\b(?:bg|text|border|ring|from|to)-primary\b/.test(
        texte,
      )
    )
      f.push(`${chemin} : --color-primary`);
    if (
      /#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b(?![\w-])/.test(
        texte.replace(/&#\w+;|href="#[^"]*"/g, ""),
      )
    )
      f.push(`${chemin} : couleur hexadécimale`);
    if (!chemin.includes("admin/apporteurs/v10")) {
      if (/\btext-(xs|sm|base)\b/.test(texte)) f.push(`${chemin} : text-xs/sm/base`);
      for (const m of texte.matchAll(/text-\[(\d+(?:\.\d+)?)px\]/g)) {
        const n = Number(m[1]);
        // Menu de gauche d'ordinateur (remarque de Will, 30/12) : 14 et 15 px comme les autres menus.
        const menu = chemin.endsWith("_v10/CadreV10.tsx");
        if (n < 14 || (n < 16 && !estGraphique(chemin) && !menu))
          f.push(`${chemin} : text-[${n}px]`);
      }
    }
    if (/(?<![a-z])(?:rgba?|hsla?)\(/i.test(texte))
      f.push(`${chemin} : couleur rgb()/rgba()/hsl() en dur`);
    for (const m of texte.matchAll(/rounded-\[(\d+(?:\.\d+)?)px\]/g))
      if (Number(m[1]) > 8) f.push(`${chemin} : rounded-[${m[1]}px] > 8 px`);
    if (!estDemo(chemin) && /\d+ ?€/.test(texte)) f.push(`${chemin} : montant en dur`);
  }
  return f;
}

/** Les textes de `textes-v10/**` passés aux trois listes d'interdits. */
export function fautesTextes(sources: Source[]): string[] {
  const f: string[] = [];
  for (const { chemin, texte } of sources) {
    for (const m of texte.matchAll(/(["'`])((?:\\.|(?!\1)[^\\\n])*)\1/g)) {
      const t = m[2]!;
      if (INTERDITS_ESPACE.test(t)) f.push(`${chemin} : INTERDITS_ESPACE « ${t} »`);
      for (const x of formulesInterdites(t)) f.push(`${chemin} : formulesInterdites ${x}`);
      for (const [motif, lib] of INTERDITS_V10)
        if (motif.test(t)) f.push(`${chemin} : ${lib} « ${t} »`);
    }
  }
  return f;
}

const source = (c: string): Source => ({
  chemin: relative(".", c),
  texte: readFileSync(c, "utf8"),
});

const lire = (racine: string): Source[] =>
  lister(racine)
    .filter((c) => !estTest(c))
    .map(source);

describe("garde V10 : sources réelles", () => {
  const espace = [...lire(RACINE_ESPACE), ...SORTIS_DE_V10.map(source)];
  const console_ = lire(RACINE_CONSOLE);

  it("le dossier de l'espace existe et la garde ne tourne pas à vide", () => {
    expect(espace.length).toBeGreaterThan(10);
  });

  it("aucune faute de règle dans _v10 (espace) ni dans admin/apporteurs/v10 (console)", () => {
    expect(fautes([...espace, ...console_])).toEqual([]);
  });

  it("tous les textes de textes-v10/** passent les trois listes d'interdits", () => {
    const textes = espace.filter(
      (s) => s.chemin.includes("/textes-v10/") || FICHIER_DE_TEXTES_SORTI.test(s.chemin),
    );
    expect(textes.length).toBeGreaterThan(0);
    expect(fautesTextes(textes)).toEqual([]);
  });
});

describe("garde V10 : rougissement prouvé sur des sources factices", () => {
  const src = (chemin: string, texte: string): Source[] => [
    { chemin: `${RACINE_ESPACE}/${chemin}`, texte },
  ];

  it("rougit sur un « use client »", () => {
    expect(fautes(src("X.tsx", '"use client";\nexport const a = 1;'))).toHaveLength(1);
  });
  it("rougit sur text-xs, text-sm, text-base et text-[15px] mais pas text-[16px]", () => {
    expect(fautes(src("X.tsx", 'c="text-xs"'))).toHaveLength(1);
    expect(fautes(src("X.tsx", 'c="text-sm"'))).toHaveLength(1);
    expect(fautes(src("X.tsx", 'c="text-base"'))).toHaveLength(1);
    expect(fautes(src("X.tsx", 'c="text-[15px]"'))).toHaveLength(1);
    expect(fautes(src("X.tsx", 'c="text-[16px]"'))).toEqual([]);
  });
  it("tolère 14 px dans graphiques/ seulement, refuse 13 px partout", () => {
    expect(fautes(src("graphiques/A.tsx", 'c="text-[14px]"'))).toEqual([]);
    expect(fautes(src("X.tsx", 'c="text-[14px]"'))).toHaveLength(1);
    expect(fautes(src("graphiques/A.tsx", 'c="text-[13px]"'))).toHaveLength(1);
  });
  it("rougit sur --color-primary et sur une couleur hexadécimale", () => {
    expect(fautes(src("X.tsx", "c='bg-[var(--color-primary)]'"))).toHaveLength(1);
    expect(fautes(src("X.tsx", 'c="bg-[#b23f16]"'))).toHaveLength(1);
    expect(fautes(src("X.tsx", 'c="bg-terracotta"'))).toEqual([]);
  });
  it("rougit sur une couleur rgb(), rgba(), hsl() ou hsla() en dur, pas sur color-mix", () => {
    expect(fautes(src("X.tsx", 'c="shadow-[0_1px_2px_rgb(42_37_32/0.06)]"'))).toHaveLength(1);
    expect(fautes(src("X.tsx", 'c="shadow-[0_1px_2px_rgba(42,37,32,0.06)]"'))).toHaveLength(1);
    expect(fautes(src("X.tsx", 'c="bg-[hsl(20_10%_20%)]"'))).toHaveLength(1);
    expect(fautes(src("X.tsx", 'c="bg-[hsla(20,10%,20%,0.5)]"'))).toHaveLength(1);
    expect(
      fautes(
        src("X.tsx", 'c="shadow-[0_1px_2px_color-mix(in_srgb,var(--color-mocha)_6%,transparent)]"'),
      ),
    ).toEqual([]);
  });
  it("rougit sur un rayon arbitraire > 8 px", () => {
    expect(fautes(src("X.tsx", 'c="rounded-[12px]"'))).toHaveLength(1);
    expect(fautes(src("X.tsx", 'c="rounded-[8px]"'))).toEqual([]);
  });
  it("rougit sur un montant en dur, sauf fichier de démo", () => {
    expect(fautes(src("X.tsx", "const a = '120 €';"))).toHaveLength(1);
    expect(fautes(src("demo/Apercu.tsx", "const a = '120 €';"))).toEqual([]);
  });
  it("la console n'est pas soumise aux tailles de l'espace (15 px)", () => {
    expect(fautes([{ chemin: `${RACINE_CONSOLE}/X.tsx`, texte: 'c="text-[15px]"' }])).toEqual([]);
  });
  it("rougit sur les textes interdits", () => {
    const t = (s: string) =>
      fautesTextes([
        { chemin: `${RACINE_ESPACE}/textes-v10/x.ts`, texte: `export const T = "${s}";` },
      ]);
    for (const mauvais of [
      "Bienvenue !",
      "Il vous reste du temps",
      "Plus que 3 jours",
      "Axion-IA vous accompagne",
      "Depuis 2023 avec vous",
      "Grenoble",
      "Aucun gain garanti",
      "Bravo",
      "Palier débloqué",
      "Votre classement",
      "Action IA",
    ])
      expect(t(mauvais).length, mauvais).toBeGreaterThan(0);
    expect(t("Avec Axion-IA.com depuis mars 2026")).toEqual([]);
  });
});
