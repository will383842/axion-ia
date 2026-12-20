/**
 * GARDE : la carte de France n'a qu'UN socle.
 *
 * Décision du dirigeant (refonte, 2026-12) : la carte de France est un socle unique, source de vérité pour tout
 * le site et la console. Ce test échoue si, hors du socle (`src/lib/carte-france/` et `src/components/carte-france/`) :
 *   1. un tracé de France (une chaîne SVG de plus de 500 caractères) apparaît ;
 *   2. une liste de départements (au moins 40 codes INSEE entre guillemets, avec 2A et 2B) apparaît ;
 *   3. un ancien module de tracé ou de liste (fond-france, contours-departements) revient.
 * Pour ajouter un usage : lire `src/components/carte-france/README.md`. NE PAS allonger les listes d'exceptions
 * ci-dessous : une exception se retire en migrant le fichier vers le socle, elle ne se crée pas.
 */
import { readdirSync, readFileSync, existsSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { describe, expect, it } from "vitest";

import {
  COLLECTIVITES_OUTRE_MER_REF,
  DEPARTEMENTS_REF,
  REGIONS_REF,
} from "@/lib/carte-france/referentiel";
import { TRACE_DEPARTEMENTS } from "@/lib/carte-france/trace-departements";
import { TRACE_OUTRE_MER } from "@/lib/carte-france/trace-outre-mer";
import { TRACE_REGIONS } from "@/lib/carte-france/trace-regions";

const RACINE = process.cwd();
const SOCLE = ["src/lib/carte-france/", "src/components/carte-france/"];

/** Tracés de France encore hors socle : à migrer, jamais à allonger. */
const TRACES_EN_ATTENTE: ReadonlyArray<string> = [
  // Accueil : la session « refonte/carte-accueil » branche la page sur le socle.
  "src/app/[locale]/_accueil/CarteFrance.tsx",
  // Illustration stylisée de la landing Tour de France IA (repère 430 × 410 et points posés à la main).
  "src/app/tour-france-ia/_composants/Visuels.tsx",
];
/** Listes de départements qui ne sont pas un référentiel. */
const LISTES_ADMISES: ReadonlyArray<string> = [
  // Graphe d'adjacence : la donnée est la frontière commune, pas la liste (les noms viennent du socle).
  "src/lib/equipe/departements-limitrophes.ts",
  // Scripts d'une seule passe de mai 2026 (étiquette de région d'un seoHook), hors application.
  "scripts/t4-seohook-fallback.ts",
  "scripts/t4-seohook-final.ts",
];

function fichiers(dossier: string): string[] {
  const dir = join(RACINE, dossier);
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    if (e.isDirectory())
      return ["node_modules", ".next", "__tests__", "generated"].includes(e.name)
        ? []
        : fichiers(join(dossier, e.name));
    return /\.(ts|tsx|mjs|js)$/.test(e.name) && !/\.(spec|test)\./.test(e.name)
      ? [join(dossier, e.name).split(sep).join("/")]
      : [];
  });
}

const CODE = /"(0[1-9]|[1-8]\d|9[0-5]|2A|2B|97[1-6])"/g;
const TRACE = /["'`]([MmLlHhVvCcZz0-9 .,-]{500,})["'`]/;
const HORS_SOCLE = ["src", "scripts", "tools", "prisma"]
  .flatMap(fichiers)
  .filter((f) => !SOCLE.some((s) => f.startsWith(s)));

describe("socle unique de la carte de France", () => {
  it("aucun nouveau tracé de France hors du socle", () => {
    const fautifs = HORS_SOCLE.filter((f) => TRACE.test(readFileSync(join(RACINE, f), "utf8")));
    const nouveaux = fautifs.filter((f) => !TRACES_EN_ATTENTE.includes(f));
    expect(nouveaux, `tracé hors socle : ${nouveaux.join(", ")}`).toEqual([]);
  });

  it("aucune nouvelle liste de départements hors du socle", () => {
    const fautifs = HORS_SOCLE.filter((f) => {
      const s = readFileSync(join(RACINE, f), "utf8");
      const codes = new Set([...s.matchAll(CODE)].map((m) => m[1]));
      return codes.size >= 40 && codes.has("2A") && codes.has("2B");
    });
    const nouveaux = fautifs.filter((f) => !LISTES_ADMISES.includes(f));
    expect(nouveaux, `liste de départements hors socle : ${nouveaux.join(", ")}`).toEqual([]);
  });

  it("les exceptions sont des fichiers qui existent encore (une exception périmée se retire)", () => {
    for (const f of [...TRACES_EN_ATTENTE, ...LISTES_ADMISES])
      expect(existsSync(join(RACINE, f)), f).toBe(true);
  });

  it("les anciens modules de tracé ne reviennent pas", () => {
    expect(existsSync(join(RACINE, "src/components/equipe/fond-france.ts"))).toBe(false);
    expect(existsSync(join(RACINE, "src/components/equipe/contours-departements.ts"))).toBe(false);
  });

  it("le tracé de ce garde reconnaît bien un tracé et une liste (la garde ne dort pas)", () => {
    expect(TRACE.test(`const d = "${"M10 10l5 5".repeat(80)}";`)).toBe(true);
    expect([...'"2A" "2B" "01"'.matchAll(CODE)]).toHaveLength(3);
  });
});

describe("référentiel et tracé du socle", () => {
  it("18 régions (13 métropolitaines + 5 d'outre-mer), 101 départements, 6 collectivités à part", () => {
    expect(REGIONS_REF).toHaveLength(18);
    expect(REGIONS_REF.filter((r) => r.type === "metropole")).toHaveLength(13);
    expect(DEPARTEMENTS_REF).toHaveLength(101);
    expect(DEPARTEMENTS_REF.filter((d) => d.type === "drom").map((d) => d.code)).toEqual([
      "971",
      "972",
      "973",
      "974",
      "976",
    ]);
    expect(COLLECTIVITES_OUTRE_MER_REF).toHaveLength(6);
  });

  it("codes, slugs uniques ; chaque département appartient à une seule région qui le liste", () => {
    expect(new Set(DEPARTEMENTS_REF.map((d) => d.code)).size).toBe(101);
    expect(new Set(DEPARTEMENTS_REF.map((d) => d.slug)).size).toBe(101);
    expect(new Set(REGIONS_REF.map((r) => r.slug)).size).toBe(18);
    expect(new Set(REGIONS_REF.map((r) => r.code)).size).toBe(18);
    for (const d of DEPARTEMENTS_REF) {
      const r = REGIONS_REF.find((x) => x.slug === d.region);
      expect(r?.departements, d.code).toContain(d.code);
      expect(r?.code, d.code).toBe(d.regionCode);
    }
    expect(REGIONS_REF.flatMap((r) => r.departements)).toHaveLength(101);
    // Aucune collectivité d'outre-mer n'est un département.
    for (const c of COLLECTIVITES_OUTRE_MER_REF)
      expect(DEPARTEMENTS_REF.some((d) => d.code === c.code)).toBe(false);
  });

  it("le tracé couvre exactement le référentiel métropolitain et les cinq encarts d'outre-mer", () => {
    const metro = DEPARTEMENTS_REF.filter((d) => d.type === "metropole").map((d) => d.code);
    expect(Object.keys(TRACE_DEPARTEMENTS).sort()).toEqual([...metro].sort());
    expect(Object.keys(TRACE_REGIONS).sort()).toEqual(
      REGIONS_REF.filter((r) => r.type === "metropole")
        .map((r) => r.code)
        .sort(),
    );
    expect(Object.keys(TRACE_OUTRE_MER).sort()).toEqual(["971", "972", "973", "974", "976"]);
  });

  it("le tracé reste léger : les pages « régions » ne paient pas le tracé des départements", () => {
    const poids = (o: Record<string, string>) => Buffer.byteLength(Object.values(o).join(""));
    expect(poids(TRACE_REGIONS)).toBeLessThanOrEqual(12 * 1024);
    expect(poids(TRACE_DEPARTEMENTS)).toBeLessThanOrEqual(36 * 1024);
    expect(poids(TRACE_OUTRE_MER)).toBeLessThanOrEqual(4 * 1024);
  });

  it("aucune mention de Grenoble dans le socle", () => {
    for (const f of [
      ...fichiers("src/lib/carte-france"),
      ...fichiers("src/components/carte-france"),
    ])
      expect(readFileSync(join(RACINE, f), "utf8").toLowerCase(), f).not.toContain("grenoble");
    expect(relative(RACINE, RACINE)).toBe("");
  });
});
