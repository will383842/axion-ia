// @vitest-environment node
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { beforeAll, describe, expect, it } from "vitest";

const lire = (p: string) => readFileSync(path.join(process.cwd(), p), "utf8");
const EXCLUSIONS = [
  "./*/(admin)/**",
  "./apporteur/**",
  "./formateur/**",
  "./questionnaire/**",
  "../features/admin-*/**",
  "../components/admin/**",
];
const EXCLU =
  /^src\/(app\/(\[locale\]\/\(admin\)|apporteur|formateur|questionnaire)\/|features\/admin-|components\/admin\/)/;
const exiger = createRequire(path.join(process.cwd(), "package.json"));
const ts = exiger("typescript") as typeof import("typescript");
const tailwind = exiger("@tailwindcss/postcss") as (o: unknown) => unknown;
// `postcss` n'est pas une dépendance directe : on prend celle de Tailwind et on type le peu qu'on lit.
type Arbre = {
  walkRules(f: (r: { selector: string }) => void): void;
  walkDecls(filtre: RegExp, f: (d: { prop: string }) => void): void;
};
const postcss = createRequire(exiger.resolve("@tailwindcss/postcss"))("postcss") as {
  (greffons: unknown[]): {
    process(css: string, o: { from: string }): PromiseLike<{ css: string }>;
  };
  parse(css: string): Arbre;
};

function resoudre(depuis: string, spec: string): string | null {
  const base = spec.startsWith("@/")
    ? `src/${spec.slice(2)}`
    : spec.startsWith(".")
      ? path.posix.join(path.posix.dirname(depuis), spec)
      : null;
  if (!base) return null;
  for (const c of [`${base}.ts`, `${base}.tsx`, `${base}/index.ts`, `${base}/index.tsx`, base]) {
    if (/\.tsx?$/.test(c) && existsSync(c) && statSync(c).isFile()) return c;
  }
  return null;
}

const fichiers = (dossier: string): string[] =>
  (readdirSync(dossier, { recursive: true }) as string[]).map(
    (f) => `${dossier}/${f.split(path.sep).join("/")}`,
  );

/** Fichiers atteints par les routes qui chargent `public.css` seule. */
function atteintsParLesPagesPubliques(): string[] {
  const pile = fichiers("src/app/[locale]")
    .filter((f) => /\/(page|layout|template|error|not-found|loading|default)\.tsx$/.test(f))
    .filter((f) => !/\/(\(admin\)|\(console-contenus\)|__tests__)\//.test(f));
  const vus = new Set(pile);
  while (pile.length > 0) {
    const f = pile.pop()!;
    // L'analyseur de TypeScript, pas une expression régulière : une apostrophe dans un commentaire
    // entre les accolades d'un import faisait perdre l'arête.
    for (const { fileName } of ts.preProcessFile(lire(f), true, true).importedFiles) {
      const cible = resoudre(f, fileName);
      if (cible && !vus.has(cible)) {
        vus.add(cible);
        pile.push(cible);
      }
    }
  }
  return [...vus];
}

async function compiler(feuille: string) {
  const from = path.resolve(`src/app/${feuille}`);
  const { css } = await postcss([tailwind({})]).process(readFileSync(from, "utf8"), { from });
  const classes = new Set<string>();
  const variables = new Set<string>();
  const arbre = postcss.parse(css);
  arbre.walkRules((r) => {
    for (const m of r.selector.matchAll(/\.((?:\\[0-9a-fA-F]{1,6}\s?|\\.|[A-Za-z0-9_-])+)/g)) {
      classes.add(
        m[1]!
          .replace(/\\([0-9a-fA-F]{1,6})\s?/g, (_, h: string) =>
            String.fromCodePoint(parseInt(h, 16)),
          )
          .replace(/\\(.)/g, "$1"),
      );
    }
  });
  arbre.walkDecls(/^--/, (d) => void variables.add(d.prop));
  return { classes, variables };
}

const retirees = <T>(de: Set<T>, dans: Set<T>): Set<T> =>
  new Set([...de].filter((x) => !dans.has(x)));

describe("feuille publique sans les écrans authentifiés (H7 L2)", () => {
  it("public.css reprend globals.css et exclut les dossiers authentifiés", () => {
    const css = lire("src/app/public.css");
    expect(css).toContain('@import "./globals.css";');
    for (const e of EXCLUSIONS) expect(css).toContain(`@source not "${e}";`);
    expect(css).not.toContain('@source not "../components/espace-formateur');
  });

  it("le layout public charge public.css, la console garde la feuille complète", () => {
    expect(lire("src/app/[locale]/layout.tsx")).toContain('import "../public.css";');
    for (const layout of [
      "src/app/[locale]/(admin)/[adminPrefix]/layout.tsx",
      "src/app/[locale]/(console-contenus)/[adminPrefix]/contenus/layout.tsx",
    ]) {
      const s = lire(layout);
      expect(s).toContain('import "@/app/globals.css";');
      expect(s.indexOf("@/app/globals.css")).toBeLessThan(s.indexOf('import "@/app/admin.css";'));
    }
    for (const espace of ["apporteur", "formateur", "questionnaire"]) {
      expect(lire(`src/app/${espace}/layout.tsx`)).toContain('import "../globals.css";');
    }
  });

  describe("feuilles compilées", () => {
    let complete: Awaited<ReturnType<typeof compiler>>;
    let publique: typeof complete;
    let classes: Set<string>;
    beforeAll(async () => {
      complete = await compiler("globals.css");
      publique = await compiler("public.css");
      classes = retirees(complete.classes, publique.classes);
    }, 180_000);

    it("la feuille publique retire bien des classes", () => {
      expect(classes.size).toBeGreaterThan(300);
    });

    it("aucune page publique n'atteint un fichier exclu qui écrit une classe retirée", () => {
      const atteints = atteintsParLesPagesPubliques();
      expect(atteints.length).toBeGreaterThan(1000);
      const fautifs = atteints
        .filter((f) => EXCLU.test(f))
        .flatMap((f) =>
          lire(f)
            .split(/[\s"'`]+/)
            .filter((mot) => classes.has(mot))
            .map((mot) => `${f} : ${mot}`),
        );
      expect(fautifs).toEqual([]);
    });

    it("les classes écrites par les générateurs de contenu restent dans la feuille publique", () => {
      const produites = new Set(
        fichiers("src/server/content-gen")
          .filter((f) => /\.ts$/.test(f) && !/__tests__|\.(spec|test)\./.test(f))
          .flatMap((f) => [...lire(f).matchAll(/class=\\?["']([^"'\\$<>[\]^]+)/g)])
          .flatMap((m) => m[1]!.split(/[\s|]+/))
          .filter(Boolean),
      );
      expect(produites).toContain("callout");
      expect(produites).toContain("ax-stat");
      expect([...produites].filter((c) => classes.has(c))).toEqual([]);
    });

    it("aucune variable de thème retirée n'est lue hors des écrans exclus", () => {
      const variables = retirees(complete.variables, publique.variables);
      const fautifs = fichiers("src")
        .filter((f) => /\.(tsx?|css)$/.test(f) && !EXCLU.test(f) && !/__tests__/.test(f))
        .flatMap((f) =>
          [...lire(f).matchAll(/var\(\s*(--[A-Za-z0-9-]+)/g)]
            .filter((m) => variables.has(m[1]!))
            .map((m) => `${f} : ${m[1]}`),
        );
      expect(fautifs).toEqual([]);
    });
  });
});
