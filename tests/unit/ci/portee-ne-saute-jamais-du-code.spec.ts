/**
 * Audit débit C2 (2026-12-10) — « UNE PR DE CODE NE DOIT JAMAIS POUVOIR SAUTER UNE GATE ».
 *
 * Le job `portee` de `ci.yml` calcule ce que la PR touche : `lourd` (couverture) et `e2e`
 * (Gate B). EN CAS DE DOUTE, les deux valent `true`. Cette garde EXÉCUTE le script réel
 * du job (extrait du YAML, pas recopié) sur de vrais dépôts git jetables, avec un vrai
 * commit de fusion, et vérifie :
 *
 *   1. qu'un fichier de code (`src/**`, `prisma/**`, `package.json`, `pnpm-lock.yaml`,
 *      `next.config*`, `Dockerfile*`, `.github/**`, `scripts/**`, `tests/e2e/**`, un `*.md`
 *      sous `src/`, `docs/`, `_AUDIT/`…) rend toujours `lourd=true` ET `e2e=true` ;
 *   2. qu'un mélange « documents + un seul fichier de code » rend tout ;
 *   3. que tout événement autre que `pull_request`, un HEAD qui n'est pas la fusion de la
 *      tête de la PR, ou un `git diff` qui échoue rendent TOUT ;
 *   4. que les quatre contextes exigés par la protection de `main` restent rendus : les
 *      verdicts ne portent pas la condition de portée au niveau du JOB (un contexte exigé
 *      `skipped` compte comme réussi pour GitHub) et chaque étape lourde d'un verdict
 *      porte la condition de portée.
 */

import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { afterAll, describe, expect, it } from "vitest";

const CI = path.join(process.cwd(), ".github", "workflows", "ci.yml");
const yaml = readFileSync(CI, "utf8");

function job(id: string): string {
  const debut = yaml.search(new RegExp(`^ {2}${id}:\\s*$`, "m"));
  expect(debut, `job « ${id} » introuvable dans ci.yml`).toBeGreaterThanOrEqual(0);
  const reste = yaml.slice(debut + 1);
  const fin = reste.search(/^ {2}[a-z0-9-]+:\s*$/m);
  return fin === -1 ? reste : reste.slice(0, fin);
}

/** Le script `run: |` de l'étape `id: calc` du job `portee`, dédenté de 10 espaces. */
function scriptPortee(): string {
  const corps = job("portee");
  const i = corps.indexOf("      - id: calc");
  expect(i, "étape `id: calc` introuvable dans le job portee").toBeGreaterThan(-1);
  const lignes = corps.slice(i).split("\n");
  const r = lignes.findIndex((l) => /^ {8}run: \|\s*$/.test(l));
  expect(r, "`run: |` introuvable dans l'étape calc").toBeGreaterThan(-1);
  const script: string[] = [];
  for (const l of lignes.slice(r + 1)) {
    if (l.trim() !== "" && !l.startsWith("          ")) break;
    script.push(l.startsWith("          ") ? l.slice(10) : "");
  }
  return script.join("\n");
}

const racines: string[] = [];
afterAll(() => {
  for (const r of racines) rmSync(r, { recursive: true, force: true });
});

function git(cwd: string, ...args: string[]): string {
  return execFileSync(
    "git",
    [
      "-c",
      "user.email=t@t.invalid",
      "-c",
      "user.name=t",
      "-c",
      "commit.gpgsign=false",
      "-c",
      "init.defaultBranch=main",
      ...args,
    ],
    { cwd, encoding: "utf8" },
  ).trim();
}

function ecrire(cwd: string, fichier: string, contenu: string): void {
  const cible = path.join(cwd, fichier);
  mkdirSync(path.dirname(cible), { recursive: true });
  writeFileSync(cible, contenu);
}

type Resultat = { lourd: string; e2e: string };
const MATRICE_REELLE = readFileSync(
  path.join(process.cwd(), "scripts/ci/gate-b-matrice.json"),
  "utf8",
);

/**
 * Bâtit une base, une branche qui ajoute/modifie `fichiers`, un commit de FUSION (comme le
 * `refs/pull/N/merge` de GitHub), puis exécute le script du job.
 */
function portee(
  fichiers: string[],
  opts: {
    event?: string;
    supprimer?: string[];
    fusion?: boolean;
    headSha?: (reel: string) => string;
    /** Contenu des fichiers modifiés, avant (base) et après (PR). */
    avant?: string;
    apres?: string;
    /** Fichiers présents sur la base et non touchés par la PR. */
    autour?: Record<string, string>;
  } = {},
): Resultat {
  const dir = mkdtempSync(path.join(tmpdir(), "portee-"));
  racines.push(dir);
  git(dir, "init", "-q");
  for (const f of [...fichiers, ...(opts.supprimer ?? [])]) ecrire(dir, f, opts.avant ?? "base\n");
  for (const [f, c] of Object.entries(opts.autour ?? {})) ecrire(dir, f, c);
  ecrire(dir, "README-base.txt", "base\n");
  // Le job lit la matrice de Gate B dans le dépôt extrait.
  ecrire(dir, "scripts/ci/gate-b-matrice.json", MATRICE_REELLE);
  git(dir, "add", "-A");
  git(dir, "commit", "-q", "-m", "base");
  git(dir, "checkout", "-q", "-b", "pr");
  for (const f of fichiers) ecrire(dir, f, opts.apres ?? "modifie\n");
  for (const f of opts.supprimer ?? []) rmSync(path.join(dir, f));
  git(dir, "add", "-A");
  git(dir, "commit", "-q", "-m", "pr");
  const tete = git(dir, "rev-parse", "HEAD");
  git(dir, "checkout", "-q", "main");
  // La base avance pendant la vie de la PR : la fusion n'est pas triviale.
  ecrire(dir, "autre-chose-sur-main.txt", "x\n");
  git(dir, "add", "-A");
  git(dir, "commit", "-q", "-m", "main avance");
  if (opts.fusion !== false) {
    git(dir, "merge", "--no-ff", "-q", "-m", "fusion", "pr");
  } else {
    git(dir, "checkout", "-q", tete);
  }
  const sortie = path.join(dir, "..", `sortie-${path.basename(dir)}.txt`);
  writeFileSync(sortie, "");
  racines.push(sortie);
  const headSha = opts.headSha ? opts.headSha(tete) : tete;
  try {
    execFileSync("bash", ["-c", scriptPortee()], {
      cwd: dir,
      encoding: "utf8",
      env: {
        ...process.env,
        HOME: dir,
        EVENT: opts.event ?? "pull_request",
        HEAD_SHA: headSha,
        GITHUB_OUTPUT: sortie,
      },
    });
  } catch (e) {
    throw new Error(`le script portee a échoué : ${String(e)}`);
  }
  const lu = Object.fromEntries(
    readFileSync(sortie, "utf8")
      .trim()
      .split("\n")
      .map((l) => l.split("=") as [string, string]),
  );
  dernierContenu = lu.contenu_seulement ?? "";
  dernier = { pages: lu.pages_seulement as string, tranches: lu.tranches as string };
  return { lourd: lu.lourd as string, e2e: lu.e2e as string };
}

let dernierContenu = "";
let dernier = { pages: "", tranches: "" };

/** Même exécution, mais renvoie `pages_seulement` / `tranches` (contrôle allégé, 2026-12-17). */
function pagesSeulement(fichiers: string[], opts: Parameters<typeof portee>[1] = {}) {
  portee(fichiers, opts);
  return { ...dernier };
}

const TOUT: Resultat = { lourd: "true", e2e: "true" };

describe("portee — contrôle allégé « pages seulement » : LISTE BLANCHE, fail-closed", () => {
  const PAGES = { pages: "true", tranches: "2 7 8" };
  const COMPLET = { pages: "false", tranches: "1 2 3 4 5" };

  it.each([
    "src/app/[locale]/a-propos/page.tsx",
    "src/components/refonte/hero.tsx",
    "src/content/refonte/textes.ts",
    "src/lib/refonte/choix.ts",
    "messages/fr.json",
    "tests/e2e/refonte/socle.spec.ts",
    "public/images/hero.webp",
    "public/refonte/pages/accueil.css",
    "public/refonte/images/hero.webp",
    "public/refonte/fonts/x.woff2",
  ])("%s seul → mode pages", (f) => {
    expect(pagesSeulement([f])).toEqual(PAGES);
  });

  it("plusieurs fichiers de pages → mode pages", () => {
    expect(
      pagesSeulement(["src/app/[locale]/a-propos/page.tsx", "src/components/refonte/a.tsx"]),
    ).toEqual(PAGES);
  });

  it.each([
    "prisma/schema.prisma",
    "src/server/queue/worker.ts",
    "src/app/api/x/route.ts",
    "src/app/[locale]/(admin)/x/page.tsx",
    "src/app/[locale]/layout.tsx",
    "src/app/apporteur/page.tsx",
    "src/content/pricing.ts",
    "src/components/paiement/form.tsx",
    "src/components/auth/login.tsx",
    "src/lib/prisma.ts",
    "src/proxy.ts",
    "src/content/cgv-version.ts",
    "src/app/[locale]/contact/page.tsx",
    "src/components/chatbot/x.tsx",
    "package.json",
    "pnpm-lock.yaml",
    "next.config.ts",
    ".github/workflows/ci.yml",
    "scripts/ci/gate-b-matrice.json",
    "tests/e2e/flows/x.spec.ts",
    "docs/x.md",
    "src/app/[locale]/../../server/x/page.tsx",
    "public/refonte/x.js",
    "public/refonte/x.mjs",
    "public/refonte/x.json",
    "public/refonte/x.html",
    "public/refonte/../x.css",
  ])("%s → CI complète", (f) => {
    expect(pagesSeulement([f]).pages).toBe("false");
    if (f !== "scripts/ci/gate-b-matrice.json") expect(pagesSeulement([f])).toEqual(COMPLET);
  });

  it("UN seul fichier hors liste dans un lot de pages → CI complète", () => {
    expect(pagesSeulement(["src/app/[locale]/a-propos/page.tsx", "src/server/x.ts"])).toEqual(
      COMPLET,
    );
  });

  it("une feuille de style public/refonte + un fichier serveur → CI complète", () => {
    expect(pagesSeulement(["public/refonte/pages/a.css", "src/server/x.ts"])).toEqual(COMPLET);
  });

  it("un fichier de page supprimé hors liste blanche (ancien chemin) → CI complète", () => {
    expect(
      pagesSeulement(["src/app/[locale]/a-propos/page.tsx"], { supprimer: ["src/lib/ancien.ts"] }),
    ).toEqual(COMPLET);
  });

  it("autre événement que pull_request → CI complète", () => {
    for (const event of ["push", "schedule", "merge_group", "workflow_dispatch"]) {
      expect(pagesSeulement(["src/components/refonte/a.tsx"], { event })).toEqual(COMPLET);
    }
  });

  it("HEAD qui n'est pas une fusion → CI complète", () => {
    expect(pagesSeulement(["src/components/refonte/a.tsx"], { fusion: false })).toEqual(COMPLET);
  });

  it("un composant qui contient du code serveur → CI complète", () => {
    for (const contenu of [
      '"use server"',
      'import "server-only"',
      "process.env.X",
      "@/server/db",
      "'use server'",
      'from "../../server/x"',
      'from "next/headers"',
      'from "@/lib/email"',
      'from "./actions"',
    ]) {
      const dir = mkdtempSync(path.join(tmpdir(), "portee-srv-"));
      racines.push(dir);
      git(dir, "init", "-q");
      ecrire(dir, "README.txt", "base\n");
      git(dir, "add", "-A");
      git(dir, "commit", "-q", "-m", "base");
      git(dir, "checkout", "-q", "-b", "pr");
      ecrire(dir, "src/components/refonte/a.tsx", `${contenu}\n`);
      git(dir, "add", "-A");
      git(dir, "commit", "-q", "-m", "pr");
      const tete = git(dir, "rev-parse", "HEAD");
      git(dir, "checkout", "-q", "main");
      ecrire(dir, "autre.txt", "x\n");
      git(dir, "add", "-A");
      git(dir, "commit", "-q", "-m", "main avance");
      git(dir, "merge", "--no-ff", "-q", "-m", "fusion", "pr");
      const sortie = path.join(dir, "..", `sortie-${path.basename(dir)}.txt`);
      writeFileSync(sortie, "");
      racines.push(sortie);
      execFileSync("bash", ["-c", scriptPortee()], {
        cwd: dir,
        encoding: "utf8",
        env: {
          ...process.env,
          HOME: dir,
          EVENT: "pull_request",
          HEAD_SHA: tete,
          GITHUB_OUTPUT: sortie,
        },
      });
      expect(readFileSync(sortie, "utf8")).toContain("pages_seulement=false");
    }
  });
});

/** Même exécution, mais renvoie `contenu_seulement` (tranches Playwright sautées, build gardé). */
function contenuSeulement(fichiers: string[], opts: Parameters<typeof portee>[1] = {}): string {
  portee(fichiers, opts);
  return dernierContenu;
}

describe("portee — « contenu seulement » : tranches Playwright sautées, build et poids gardés", () => {
  const AVANT = 'export const X = { titre: "Avant" };\n';
  const DONNEES = [
    'import type { Ville } from "./types";',
    "// un commentaire (avec parenthèses) et l'apostrophe",
    "export const X: Ville = {",
    '  titre: "Le dirigeant(e) => gagne du temps, voir https://axion-ia.com/fr",',
    "  liste: ['a', 'l\\'été'],",
    "} as const satisfies Ville;",
    "",
  ].join("\n");
  const donnees = { avant: AVANT, apres: DONNEES };
  const VILLE = "src/content/villes/lyon.ts";

  it.each([
    "docs/seo/note.md",
    "docs/images/inventaire.csv",
    "README.md",
    "_AUDIT/rapport.md",
    "public/images/hero.webp",
    "public/images/galerie/x.avif",
    VILLE,
  ])("%s seul → true, et `lourd`/`e2e` restent true (couverture et build tournent)", (f) => {
    expect(portee([f], donnees)).toEqual(TOUT);
    expect(dernierContenu).toBe("true");
  });

  it("documents + images + données + tests unitaires → true", () => {
    expect(
      contenuSeulement(
        ["docs/a.md", "public/images/a.png", VILLE, "tests/unit/x.spec.ts"],
        donnees,
      ),
    ).toBe("true");
  });

  it.each([
    "src/app/[locale]/a-propos/page.tsx",
    "src/components/refonte/a.tsx",
    "src/lib/foo.ts",
    "src/server/visio/consignes/commun.md",
    "src/content/pricing.ts",
    "src/content/legal.ts",
    "src/content/cgv-archives/v1.json",
    "src/content/refonte/textes.ts",
    "src/content/barometre-questionnaire/q.ts",
    "src/content/x.tsx",
    "src/content/notice.md",
    "public/images/x.svg",
    "public/refonte/a.css",
    "public/robots.txt",
    "messages/fr.json",
    "docs/outil.ts",
    "tests/e2e/flows/x.spec.ts",
    "prisma/schema.prisma",
    "package.json",
    "next.config.ts",
    "scripts/ci/x.mjs",
    ".github/workflows/ci.yml",
  ])("%s → jamais « contenu », même noyé dans un lot de contenus", (f) => {
    expect(contenuSeulement([f, "docs/a.md", VILLE], donnees)).toBe("false");
  });

  it.each([
    ["une fonction", "export function f() { return 1; }\n"],
    ["une fonction fléchée", "export const f = (a: string) => a;\n"],
    ["un appel sans flèche", "export const X = LISTE.map(String);\n"],
    ["un gabarit", "export const X = `a${B}`;\n"],
    ["une regex", 'export const X = /"/;\n'],
    ["un import de valeur", 'import { a } from "./a";\nexport const X = a;\n'],
    ["un réexport", 'export * from "./a";\n'],
    ["un import d'effet", 'import "./a";\n'],
    ["process.env", "export const X = process.env.X;\n"],
  ])("un `.ts` de contenu qui porte %s → code, avant OU après la PR", (_nom, logique) => {
    expect(contenuSeulement([VILLE], { avant: AVANT, apres: logique })).toBe("false");
    expect(contenuSeulement([VILLE], { avant: logique, apres: DONNEES })).toBe("false");
  });

  it("une image ou une donnée SUPPRIMÉE → code", () => {
    expect(contenuSeulement(["docs/a.md"], { supprimer: ["public/images/a.webp"] })).toBe("false");
    expect(contenuSeulement(["docs/a.md"], { supprimer: [VILLE] })).toBe("false");
  });

  it("une image nommée par une spec E2E, une donnée lue par le serveur → code", () => {
    expect(
      contenuSeulement(["public/images/a.webp"], {
        autour: { "tests/e2e/x.spec.ts": 'const P = "public/images/a.webp";\n' },
      }),
    ).toBe("false");
    expect(
      contenuSeulement([VILLE], {
        ...donnees,
        autour: { "src/server/x.ts": 'import { X } from "@/content/villes/lyon";\n' },
      }),
    ).toBe("false");
  });

  it("push, schedule, merge_group, dispatch, ou HEAD hors fusion → jamais « contenu »", () => {
    for (const event of ["push", "schedule", "merge_group", "workflow_dispatch"]) {
      expect(contenuSeulement(["docs/a.md"], { event })).toBe("false");
    }
    expect(contenuSeulement(["docs/a.md"], { fusion: false })).toBe("false");
  });
});

describe("portee — un fichier de code rend TOUJOURS tout (exécution du vrai script)", () => {
  const code = [
    "src/app/page.tsx",
    "src/lib/foo.ts",
    "src/content/notice.md", // un `.md` sous src/ est LU par le code : du code
    "prisma/schema.prisma",
    "prisma/migrations/20261210000000_x/migration.sql",
    "package.json",
    "pnpm-lock.yaml",
    "next.config.ts",
    "Dockerfile",
    "Dockerfile.worker",
    "Dockerfile.coolify-pull",
    ".github/workflows/ci.yml",
    ".github/workflows/deploy-coolify.yml",
    "scripts/ci/bundle-check.mjs",
    "tests/e2e/flows/x.spec.ts",
    "tests/e2e/flows/__tests__/x.spec.ts", // Playwright le joue : jamais « test unitaire seulement »
    "tests/e2e/fixtures/aide.ts",
    "tests/unit/ci/aide-de-test.ts", // pas un `*.spec.ts` : un support, donc pas « test seul »
    "tests/integration/x.spec.ts",
    "playwright.config.ts",
    "vitest.config.ts",
    "tsconfig.json",
    "public/robots.txt",
    "messages/fr.json",
    "docs/charte/CHARTE-AXION-IA-COM.md", // lu par des tests : pas « suivi seulement »
    "_AUDIT/rapport.md",
    "AGENTS.md",
    "README.md",
    "Design.md",
    "src/lib/__tests__/aide.ts", // support sous __tests__ sans `.spec`
  ];
  for (const f of code) {
    it(`${f} → lourd=true, e2e=true`, () => {
      // `tests/unit/**/*.spec.ts` seul est la SEULE exception d'e2e ; ici aucun cas n'en est un.
      expect(portee([f])).toEqual(TOUT);
    });
  }

  it("documents de suivi + UN fichier de code → tout", () => {
    expect(portee([".pr/ma-pr.md", "_SUIVI/x.md", "src/lib/foo.ts"])).toEqual(TOUT);
  });

  it("un fichier de code SUPPRIMÉ compte (la suppression est un changement)", () => {
    expect(portee([".pr/ma-pr.md"], { supprimer: ["src/lib/ancien.ts"] })).toEqual(TOUT);
  });

  it("un renommage de `src/` vers un dossier de suivi compte (l'ancien chemin est du code)", () => {
    const dir = mkdtempSync(path.join(tmpdir(), "portee-ren-"));
    racines.push(dir);
    git(dir, "init", "-q");
    ecrire(
      dir,
      "src/lib/note.md",
      "contenu assez long pour que git détecte un renommage\n".repeat(8),
    );
    git(dir, "add", "-A");
    git(dir, "commit", "-q", "-m", "base");
    git(dir, "checkout", "-q", "-b", "pr");
    mkdirSync(path.join(dir, "_SUIVI"), { recursive: true });
    git(dir, "mv", "src/lib/note.md", "_SUIVI/note.md");
    git(dir, "commit", "-q", "-m", "pr");
    const tete = git(dir, "rev-parse", "HEAD");
    git(dir, "checkout", "-q", "main");
    ecrire(dir, "x.txt", "x\n");
    git(dir, "add", "-A");
    git(dir, "commit", "-q", "-m", "main avance");
    git(dir, "merge", "--no-ff", "-q", "-m", "fusion", "pr");
    const sortie = path.join(dir, "sortie.txt");
    writeFileSync(sortie, "");
    execFileSync("bash", ["-c", scriptPortee()], {
      cwd: dir,
      env: {
        ...process.env,
        HOME: dir,
        EVENT: "pull_request",
        HEAD_SHA: tete,
        GITHUB_OUTPUT: sortie,
      },
    });
    expect(readFileSync(sortie, "utf8")).toContain("lourd=true");
  });
});

describe("portee — ce qui est réellement allégé", () => {
  it("documents de suivi seulement → rien de lourd", () => {
    expect(
      portee([".pr/ma-pr.md", "_SESSIONS/x.md", "_SUIVI/y/z.md", "_PLANS/p.md", "CHANGELOG.md"]),
    ).toEqual({ lourd: "false", e2e: "false" });
  });

  it("tests unitaires seulement → couverture oui, E2E non", () => {
    expect(
      portee(["tests/unit/ci/x.spec.ts", "src/lib/__tests__/y.spec.ts", "tests/unit/z.test.tsx"]),
    ).toEqual({ lourd: "true", e2e: "false" });
  });

  it("documents de suivi + tests unitaires → couverture oui, E2E non", () => {
    expect(portee([".pr/a.md", "tests/unit/x.spec.ts"])).toEqual({ lourd: "true", e2e: "false" });
  });
});

describe("portee — au moindre doute, tout", () => {
  for (const event of ["push", "schedule", "merge_group", "workflow_dispatch"]) {
    it(`événement ${event} → tout, même pour un fichier de suivi`, () => {
      expect(portee([".pr/a.md"], { event })).toEqual(TOUT);
    });
  }

  it("HEAD n'est pas un commit de fusion → tout", () => {
    expect(portee([".pr/a.md"], { fusion: false })).toEqual(TOUT);
  });

  it("la fusion extraite n'est pas celle de la tête de la PR → tout", () => {
    expect(portee([".pr/a.md"], { headSha: () => "0".repeat(40) })).toEqual(TOUT);
  });

  it("un `git diff` qui échoue → tout (jamais « rien »)", () => {
    const script = scriptPortee();
    const dir = mkdtempSync(path.join(tmpdir(), "portee-vide-"));
    racines.push(dir);
    git(dir, "init", "-q");
    const sortie = path.join(dir, "sortie.txt");
    writeFileSync(sortie, "");
    // Pas de commit du tout : `git rev-list` / `git diff` échouent.
    execFileSync("bash", ["-c", script], {
      cwd: dir,
      env: {
        ...process.env,
        HOME: dir,
        EVENT: "pull_request",
        HEAD_SHA: "x",
        GITHUB_OUTPUT: sortie,
      },
      stdio: "pipe",
    });
    const lu = readFileSync(sortie, "utf8");
    expect(lu).toContain("lourd=true");
    expect(lu).toContain("e2e=true");
  });
});

describe("ci.yml — les quatre contextes exigés restent rendus sur toute PR", () => {
  const BROUILLON = "github.event.pull_request.draft == false";

  /** Condition `if:` de niveau JOB, dépliée sur une ligne. */
  function conditionDuJob(corps: string): string {
    const lignes = corps.split(/\r?\n/);
    const i = lignes.findIndex((l) => /^ {4}if:/.test(l));
    expect(i, "condition de job introuvable").toBeGreaterThan(-1);
    const tete = lignes[i]!.replace(/^ {4}if:\s*/, "");
    if (tete !== ">-") return tete.trim();
    const suite: string[] = [];
    for (const l of lignes.slice(i + 1)) {
      if (!/^ {6}/.test(l)) break;
      suite.push(l.trim());
    }
    return suite.join(" ");
  }

  it("le job `portee` existe et ne dépend de rien (il ne peut pas être sauté)", () => {
    const corps = job("portee");
    expect(corps).not.toMatch(/^ {4}needs:/m);
    expect(corps).not.toMatch(/^ {4}if:/m);
  });

  it("aucun `paths` / `paths-ignore` sur un déclencheur", () => {
    const declencheurs = yaml
      .split("\n")
      .filter((l) => !l.trimStart().startsWith("#"))
      .join("\n")
      .split(/^concurrency:/m)[0]!;
    expect(declencheurs).not.toMatch(/paths(-ignore)?:/);
  });

  it("les deux verdicts exigés dépendent de `portee` et ne portent NI la condition de portée NI celle du brouillon au niveau du job", () => {
    for (const id of ["gate-a-couverture", "gate-b-verdict"]) {
      const corps = job(id);
      expect(corps, `« ${id} » doit dépendre de portee`).toMatch(/^ {4}needs: \[portee,/m);
      const cond = conditionDuJob(corps);
      expect(cond, `« ${id} » ne doit pas sauter sur la portée (skipped = réussi)`).not.toContain(
        "needs.portee",
      );
      expect(cond).not.toContain(BROUILLON);
      expect(cond).toMatch(/^\$\{\{ !cancelled\(\) && /);
    }
  });

  it("couverture : chaque étape lourde du verdict porte la condition `lourd != 'false'`", () => {
    const etapes = job("gate-a-couverture")
      .split(/^ {6}- /m)
      .slice(1);
    const sansCondition = etapes.filter(
      (e) =>
        !/^name: Refus en brouillon/.test(e) &&
        !/^name: Documents de suivi seulement/.test(e) &&
        !/^name: Pages seulement/.test(e) &&
        !e.includes("needs.portee.outputs.lourd != 'false'"),
    );
    expect(sansCondition.map((e) => e.split("\n")[0])).toEqual([]);
  });

  it("Gate B : build et tranches portent la condition `e2e != 'false'` ET le garde-fou « brouillon »", () => {
    for (const id of ["gate-b-build", "gate-b"]) {
      const cond = conditionDuJob(job(id));
      expect(cond, `« ${id} » doit sauter en brouillon`).toContain(BROUILLON);
      expect(cond, `« ${id} » doit lire la portée`).toContain(
        "needs.portee.outputs.e2e != 'false'",
      );
    }
    expect(job("gate-b")).toMatch(/^ {4}needs: \[portee, gate-b-build\]/m);
  });

  it("Gate B · per-PR n'est vert sans E2E que pour une PR, et exige build ET tranches sinon", () => {
    const corps = job("gate-b-verdict");
    expect(corps).toContain("needs.gate-b-build.result");
    expect(corps).toContain("needs.gate-b.result");
    expect(corps).toMatch(
      /if: github\.event_name == 'pull_request' && needs\.portee\.outputs\.e2e == 'false'/,
    );
    expect(corps).toMatch(
      /if: github\.event_name != 'pull_request' \|\| needs\.portee\.outputs\.e2e != 'false'/,
    );
  });

  it("contenu seulement : SEULES les tranches sautent ; le build (et ses gates de poids) jamais", () => {
    for (const id of [
      "gate-0",
      "gate-a",
      "gate-a-couverture-morceau",
      "gate-a-couverture",
      "gate-b-build",
      "gate-d-migration",
    ]) {
      expect(job(id), `« ${id} » ne doit pas lire contenu_seulement`).not.toContain(
        "outputs.contenu_seulement",
      );
    }
    expect(conditionDuJob(job("gate-b"))).toContain(
      "needs.portee.outputs.contenu_seulement != 'true'",
    );
    expect(conditionDuJob(job("gate-b-verdict"))).not.toContain("contenu_seulement");
  });

  it("contenu seulement : le verdict réel exige le build, et n'accepte des tranches que `skipped`", () => {
    const corps = job("gate-b-verdict");
    const bloc = corps.slice(corps.indexOf("- name: Le build et les cinq tranches ont réussi"));
    const lignes = bloc.slice(bloc.indexOf("run: |") + "run: |\n".length).split("\n");
    const fin = lignes.findIndex((l) => l.trim() !== "" && !l.startsWith("          "));
    const script = lignes
      .slice(0, fin)
      .map((l) => l.slice(10))
      .join("\n");
    const vert = (RESULTAT_BUILD: string, RESULTAT: string, CONTENU: string): boolean => {
      try {
        execFileSync("bash", ["-e", "-c", script], {
          env: { ...process.env, RESULTAT_BUILD, RESULTAT, CONTENU },
          stdio: "pipe",
        });
        return true;
      } catch {
        return false;
      }
    };
    expect(vert("success", "skipped", "true")).toBe(true);
    expect(vert("success", "success", "false")).toBe(true);
    for (const build of ["failure", "cancelled", "skipped", ""]) {
      expect(vert(build, "skipped", "true")).toBe(false);
    }
    for (const tranches of ["failure", "cancelled", ""]) {
      expect(vert("success", tranches, "true")).toBe(false);
    }
    expect(vert("success", "skipped", "false")).toBe(false);
    expect(vert("success", "skipped", "")).toBe(false);
  });

  it("les quatre contextes exigés gardent leur nom exact (protection de `main`, relevée le 2026-12-10)", () => {
    const attendus: Array<[string, string]> = [
      ["gate-a", "Gate A · per-commit"],
      ["gate-a-couverture", "Gate A · couverture"],
      ["gate-b-verdict", "Gate B · per-PR"],
      ["gate-d-migration", "Gate D · Prisma migrate deploy (DB fresh)"],
    ];
    for (const [id, nom] of attendus) {
      expect(job(id)).toMatch(new RegExp(`^ {4}name: ${nom.replace(/[()]/g, "\\$&")}\\s*$`, "m"));
    }
  });
});
