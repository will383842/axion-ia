// @vitest-environment node
//
// Import automatique des nouvelles images : création seule, plafonnée, éteinte par défaut, et
// sans aucun effet sur la mise en ligne. Plan : docs/image-bank/PLAN-IMPORT-AUTOMATIQUE-2026-12-22.md.

import { execFileSync, spawnSync } from "node:child_process";
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

const RACINE = process.cwd();
const lire = (f: string) => readFileSync(join(RACINE, ".github/workflows", f), "utf8");
const IMPORT = lire("image-bank-import-auto.yml");
const SEED = lire("image-bank-seed.yml");
const DEPLOY = lire("deploy-coolify.yml");
const JOB = /\n {2}import_images:\n[\s\S]*?(?=\n {2}(?:#|[a-z_]+:))/.exec(DEPLOY)?.[0] ?? "";
/** Lignes exécutées seulement : un commentaire ne prouve rien et ne casse rien. */
const actif = (y: string) =>
  y
    .split("\n")
    .filter((l) => !/^\s*#/.test(l))
    .join("\n");
/** Corps `run: |` de l'étape dont le nom commence par `debut`, désindenté. */
function corps(y: string, debut: string): string {
  const etape = y.split(/\n {6}- name: /).find((e) => e.startsWith(debut));
  const run = /\n {8}run: \|\n((?: {10}.*\n|\n)+)/.exec(`${etape ?? ""}\n`)?.[1];
  expect(run, debut).toBeTruthy();
  return run!.replace(/^ {10}/gm, "");
}

/** `env:` de l'étape, expressions remplacées par `contexte`. Une expression inconnue fait échouer. */
function environnement(y: string, debut: string, contexte: Record<string, string>) {
  const etape = y.split(/\n {6}- name: /).find((e) => e.startsWith(debut)) ?? "";
  const bloc = /\n {8}env:\n((?: {10}.*\n)+)/.exec(etape)?.[1] ?? "";
  return Object.fromEntries(
    [...bloc.matchAll(/^ {10}(\w+): (.*)$/gm)].map((m) => [
      m[1]!,
      m[2]!.replace(/\$\{\{ (.+?) \}\}/g, (_t, expression: string) => {
        if (!(expression in contexte)) throw new Error(`expression inattendue : ${expression}`);
        return contexte[expression]!;
      }),
    ]),
  );
}

type Atelier = { d: string; git: (...a: string[]) => string };
/** Dossier jetable, dépôt git compris, avec de fausses commandes placées devant les vraies. */
function atelier<T>(faux: Record<string, string>, faire: (a: Atelier) => T): T {
  const d = mkdtempSync(join(tmpdir(), "import-etape-"));
  try {
    const git = (...a: string[]) =>
      execFileSync(
        "git",
        ["-c", "user.name=t", "-c", "user.email=t@t", "-c", "commit.gpgsign=false", ...a],
        { cwd: d, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] },
      ).trim();
    git("init", "-q");
    mkdirSync(join(d, "bin"));
    for (const [nom, script] of Object.entries(faux)) {
      writeFileSync(join(d, "bin", nom), `#!/bin/bash\n${script}\n`, { mode: 0o755 });
    }
    return faire({ d, git });
  } finally {
    rmSync(d, { recursive: true, force: true });
  }
}
const lireSiLa = (f: string) => (existsSync(f) ? readFileSync(f, "utf8") : "");
/** Joue la vraie étape comme GitHub (`bash -e`), avec son propre `env:`. */
function jouerEtape(
  d: string,
  y: string,
  debut: string,
  contexte: Record<string, string>,
  plus: Record<string, string> = {},
) {
  const r = spawnSync("bash", ["-e", "-c", corps(y, debut)], {
    cwd: d,
    encoding: "utf8",
    env: {
      ...process.env,
      PATH: `${join(d, "bin")}:${process.env.PATH}`,
      TRACE: join(d, "trace"),
      GITHUB_OUTPUT: join(d, "sorties"),
      GITHUB_STEP_SUMMARY: join(d, "resume"),
      ...environnement(y, debut, contexte),
      ...plus,
    },
  });
  return {
    code: r.status,
    dit: r.stdout,
    appels: lireSiLa(join(d, "trace")).trim(),
    sorties: lireSiLa(join(d, "sorties")),
  };
}

/** Faux `curl -I` : sert PROD à partir du PRET_AU-ième appel, sinon échoue comme un site muet. */
const FAUX_CURL = [
  'echo "$@" >> "$TRACE"',
  '[ "$(wc -l < "$TRACE")" -ge "${PRET_AU:-1}" ] || exit 22',
  'printf "HTTP/2 200\\r\\n"',
  '[ -z "$PROD" ] || printf "X-Axion-Build-Sha: %s\\r\\n" "$PROD"',
].join("\n");

type Plan = { aCreer: unknown[]; crees: number; attente: number; cachees: number };
type Fiche = { slug: string; fiche: Record<string, unknown> };
type Options = { aBlanc?: boolean; plafond?: number; masquees?: Set<string>; journal?: unknown };
const script = createRequire(import.meta.url)(join(RACINE, "scripts/seed-images.cjs")) as {
  lireToutesLesFiches: () => Fiche[];
  lirePlafond: (argv: string[]) => number | null;
  verifierArguments: (argv: string[]) => void;
  semerNouvellesControle: (db: unknown, f: unknown[], o: Options) => Promise<Plan>;
  seed: (db: unknown, portee: string, o: object) => Promise<unknown>;
};

/** Base en mémoire. Toute écriture autre qu'une création d'image est notée « INTERDIT ». */
function base(presents: string[], { lectureKo = "", creationKo = "" } = {}) {
  const ecritures: string[] = [];
  const connus = new Set(presents);
  const interdit = async () => void ecritures.push("INTERDIT");
  return {
    ecritures,
    imageAsset: {
      findUnique: async ({ where }: { where: { slug: string } }) => {
        if (where.slug === lectureKo) throw new Error("lecture impossible");
        return connus.has(where.slug) ? { id: where.slug } : null;
      },
      create: async ({ data }: { data: { slug: string } }) => {
        if (data.slug === creationKo) throw new Error("création impossible");
        ecritures.push(data.slug);
      },
      update: interdit,
      updateMany: interdit,
      upsert: interdit,
    },
    // Aucune traduction FR en base : le semis manuel en créerait une, l'import jamais.
    imageAssetTranslation: {
      findUnique: async () => null,
      create: interdit,
      update: interdit,
      updateMany: interdit,
      upsert: interdit,
    },
  };
}

describe("import automatique : workflow", () => {
  it("la portée est en dur, et l'essai à blanc plafonné précède l'écriture", () => {
    const portees = [...IMPORT.matchAll(/--portee=(\S+)/g)].map((m) => m[1]);
    expect(portees).toEqual(["nouvelles-seulement", "nouvelles-seulement"]);
    expect(IMPORT).toMatch(/^ {2}PLAFOND: "40"$/m);
    expect(corps(IMPORT, "Essai à blanc")).toContain("--a-blanc --plafond=$PLAFOND");
    expect(corps(IMPORT, "Import réel")).toContain("--plafond=$ATTENDU");
    expect(corps(IMPORT, "Import réel")).not.toContain("--a-blanc");
    expect(IMPORT.indexOf("- name: Essai à blanc")).toBeLessThan(
      IMPORT.indexOf("- name: Import réel"),
    );
  });

  it("n'écrit qu'en mode « reel » (défaut : essai) et s'il y a quelque chose à créer", () => {
    expect(IMPORT).toContain("if: inputs.mode == 'reel' && steps.essai.outputs.creations != '0'\n");
    expect(IMPORT).toMatch(/\n {6}mode:\n(?: {8}.*\n)*? {8}default: "essai"\n/);
  });

  it("ne part que sur demande, ne nettoie pas le disque, n'enrichit pas, ne supprime rien", () => {
    const declencheurs = /\non:\n([\s\S]*?)\npermissions:/.exec(IMPORT)![1]!;
    expect([...declencheurs.matchAll(/^ {2}(\w+):/gm)].map((m) => m[1])).toEqual([
      "workflow_dispatch",
    ]);
    expect(actif(IMPORT)).not.toMatch(/prune|enrich|deleteMany|DELETE|--portee=toutes/);
  });

  it("un seul semis à la fois, manuel compris, sans annulation", () => {
    for (const y of [IMPORT, SEED]) {
      expect(y).toMatch(
        /^concurrency:\n {2}group: image-bank-ecriture\n {2}cancel-in-progress: false\n {2}queue: max$/m,
      );
    }
  });

  it("l'ancien déclencheur muet n'existe plus", () => {
    expect(SEED).not.toMatch(/^ {2}workflow_run:/m);
  });

  it("un échec crée une issue et ne se tait pas si l'import est annulé", () => {
    expect(IMPORT).toContain("if: ${{ always() && needs.importer.result != 'success' }}");
    expect(corps(IMPORT, "Issue import-images-alerte")).toContain("gh issue create");
  });
});

describe("import automatique : la mise en ligne n'en dépend jamais", () => {
  it("job toléré en échec, borné, après le site, et dont personne ne dépend", () => {
    expect(JOB).toMatch(/^ {4}continue-on-error: true$/m);
    expect(JOB).toMatch(/^ {4}timeout-minutes: 5$/m);
    expect(JOB).toMatch(/^ {4}needs: deploy$/m);
    expect(JOB).toContain("needs.deploy.outputs.site_fini == 'true'");
    expect(actif(DEPLOY).match(/import_images/g)).toHaveLength(1);
  });

  it("éteint par défaut : seules les valeurs « essai » et « actif » le lancent", () => {
    const condition = /\n {4}if: >-\n((?: {6}.*\n)+)/.exec(JOB)![1]!.replace(/\s+/g, " ").trim();
    expect(condition).toBe(
      "${{ !cancelled() && needs.deploy.outputs.site_fini == 'true' " +
        "&& (vars.IMPORT_IMAGES_AUTO == 'essai' || vars.IMPORT_IMAGES_AUTO == 'actif') }}",
    );
    expect(JOB).toContain("MODE: ${{ vars.IMPORT_IMAGES_AUTO == 'actif' && 'reel' || 'essai' }}");
  });

  /** Joue la vraie étape dans un dépôt git jetable, avec un faux `gh` qui note ses appels. */
  function jouer(fichiers: string[], avant?: string) {
    return atelier({ gh: 'echo "$@" >> "$TRACE"' }, ({ d, git }) => {
      git("commit", "-q", "--allow-empty", "-m", "a");
      const a = git("rev-parse", "HEAD");
      for (const f of fichiers) {
        mkdirSync(join(d, f, ".."), { recursive: true });
        writeFileSync(join(d, f), "x");
      }
      git("add", "-A");
      git("commit", "-q", "--allow-empty", "-m", "b");
      const b = git("rev-parse", "HEAD");
      // Le `env:` de l'étape est joué tel quel : un AVANT branché ailleurs que sur le commit
      // servi avant la mise en ligne rendrait le lot vide, donc l'import muet.
      const contexte = {
        "github.token": "t",
        "github.repository": "o/r",
        "github.sha": b,
        "needs.deploy.outputs.prod_avant": avant ?? a,
        "vars.IMPORT_IMAGES_AUTO == 'actif' && 'reel' || 'essai'": "essai",
      };
      const { code, appels } = jouerEtape(d, JOB, "Le lot touche-t-il", contexte, {
        GITHUB_SHA: b,
      });
      return { code, appels: appels.replace(b, "SHA") };
    });
  }
  const LANCE = "workflow run image-bank-import-auto.yml --ref main -f sha=SHA -f mode=essai";

  it.each([
    ["une fiche", ["docs/image-bank/lot/fiches.json"]],
    ["une image", ["public/images/x.webp"]],
    ["un lot déclaré après coup", ["scripts/seed-images.cjs"]],
    [
      "un très gros lot",
      Array.from({ length: 900 }, (_, i) => `public/images/${"n".repeat(120)}-${i}.webp`),
    ],
  ])("lance l'import quand le lot porte %s", (_nom, fichiers) => {
    expect(jouer(fichiers)).toEqual({ code: 0, appels: LANCE });
  });

  it("ne lance rien sans image dans le lot, ni si le commit d'avant est illisible", () => {
    expect(jouer(["src/page.tsx"])).toEqual({ code: 0, appels: "" });
    expect(jouer(["public/images/x.webp"], "")).toEqual({ code: 1, appels: "" });
    expect(jouer(["public/images/x.webp"], "0".repeat(40))).toEqual({ code: 1, appels: "" });
  });
});

describe("import automatique : le commit d'avant vient de la prod, relevé avant la mise en ligne", () => {
  it("la sortie du job `deploy` est celle du relevé, placé avant le POST", () => {
    expect(DEPLOY).toMatch(/^ {6}prod_avant: \$\{\{ steps\.prod_avant\.outputs\.prod_avant \}\}$/m);
    const releve = DEPLOY.indexOf("\n        id: prod_avant\n");
    expect(releve).toBeGreaterThan(0);
    expect(releve).toBeLessThan(DEPLOY.indexOf("- name: POST /api/v1/deploy"));
  });

  it.each([
    ["en-tête servi", "a".repeat(40), "a".repeat(40)],
    ["en-tête absent", "", ""],
    ["en-tête illisible", "dev", ""],
  ])("relevé : %s", (_nom, prod, attendu) => {
    const r = atelier({ curl: FAUX_CURL }, ({ d }) =>
      jouerEtape(d, DEPLOY, "SHA de prod avant", {}, { PROD: prod }),
    );
    expect(r).toMatchObject({ code: 0, sorties: `prod_avant=${attendu}\n` });
  });
});

describe("import automatique : quel commit a le droit d'importer", () => {
  it("40 caractères hexadécimaux exigés, avant même de récupérer le code", () => {
    const controler = (sha: string) =>
      atelier(
        {},
        ({ d }) => jouerEtape(d, IMPORT, "Contrôler le commit", { "inputs.sha": sha }).code,
      );
    expect(controler("0123456789abcdef".repeat(3).slice(0, 40))).toBe(0);
    for (const sha of ["", "main", "a".repeat(39), "a".repeat(41), "A".repeat(40)]) {
      expect(controler(sha), sha).toBe(1);
    }
    expect(IMPORT.indexOf("- name: Contrôler le commit")).toBeLessThan(
      IMPORT.indexOf("actions/checkout@"),
    );
    expect(IMPORT).toMatch(/^ {10}ref: \$\{\{ inputs\.sha \}\}$/m);
  });

  type Commits = { ancien: string; demande: string; recent: string; branche: string };
  /** main = ancien, demande, recent ; `branche` part de `demande` sans être fusionnée. */
  function verifier(choisir: (c: Commits) => { sha: string; prod: string }, pretAu = 1) {
    return atelier({ curl: FAUX_CURL, sleep: ":" }, ({ d, git }) => {
      const commit = (m: string) => {
        git("commit", "-q", "--allow-empty", "-m", m);
        return git("rev-parse", "HEAD");
      };
      const ancien = commit("ancien");
      const demande = commit("demande");
      const recent = commit("recent");
      git("update-ref", "refs/remotes/origin/main", recent);
      git("checkout", "-q", "--detach", demande);
      const branche = commit("branche");
      const { sha, prod } = choisir({ ancien, demande, recent, branche });
      const r = jouerEtape(
        d,
        IMPORT,
        "Le commit est sur main",
        { "inputs.sha": sha },
        { PROD: prod, PRET_AU: String(pretAu) },
      );
      const lectures = r.appels ? r.appels.split("\n") : [];
      return { ...r, lectures: lectures.length, adresse: lectures[0] ?? "" };
    });
  }

  it("accepte le commit servi, ou un commit plus récent qui le contient", () => {
    const servi = verifier((c) => ({ sha: c.demande, prod: c.demande }));
    expect(servi).toMatchObject({ code: 0, lectures: 1 });
    expect(servi.adresse).toContain("https://axion-ia.com/fr");
    expect(verifier((c) => ({ sha: c.demande, prod: c.recent })).code).toBe(0);
  });

  it("attend la bascule, sans importer avant", () => {
    const r = verifier((c) => ({ sha: c.demande, prod: c.demande }), 3);
    expect(r).toMatchObject({ code: 0, lectures: 3 });
  });

  it.each([
    ["sert encore le commit d'avant", (c: Commits) => c.ancien],
    ["est illisible", () => ""],
    ["annonce autre chose qu'un commit", () => "dev"],
  ])("refuse quand la prod %s", (_nom, prod) => {
    const r = verifier((c) => ({ sha: c.demande, prod: prod(c) }));
    expect(r).toMatchObject({ code: 1, lectures: 10 });
    expect(r.dit).toContain("La prod ne sert pas ce commit");
  });

  it("refuse un commit absent de main, même si la prod le sert", () => {
    const r = verifier((c) => ({ sha: c.branche, prod: c.branche }));
    expect(r).toMatchObject({ code: 1, lectures: 0 });
    expect(r.dit).toContain("Commit absent de main");
  });
});

describe("import automatique : passages dans le conteneur, avec un faux ssh", () => {
  const contexte = {
    "steps.conteneur.outputs.nom": "app-1",
    "github.run_id": "7",
    "steps.essai.outputs.creations": "3",
    "steps.essai.outputs.attente": "2",
  };
  const FAUX_SSH = 'echo "$@" >> "$TRACE"; printf "%s\\n" "$REPONSE"; exit "${CODE_SSH:-0}"';
  const passer = (etape: string, reponse: string, code = 0) =>
    atelier({ ssh: FAUX_SSH }, ({ d }) =>
      jouerEtape(d, IMPORT, etape, contexte, {
        REPONSE: reponse,
        CODE_SSH: String(code),
        PLAFOND: "40",
      }),
    );

  it("import réel : vert seulement si le nombre créé est celui annoncé par l'essai", () => {
    const r = passer("Import réel", "  ✓ une ligne\nIMPORT creations=3");
    expect(r.code).toBe(0);
    expect(r.appels).toContain("--portee=nouvelles-seulement --plafond=3 ");
    for (const reponse of ["IMPORT creations=2", "IMPORT creations=30", "", "PLAN creations=3 "]) {
      const ecart = passer("Import réel", reponse);
      expect(ecart.code, reponse).toBe(1);
      expect(ecart.dit).toContain("Le nombre créé diffère de l'essai (3)");
    }
  });

  it("import réel : un script en échec reste un échec, même avec la bonne ligne", () => {
    expect(passer("Import réel", "IMPORT creations=3", 1).code).not.toBe(0);
  });

  it("essai : rend les deux nombres du plan, et s'arrête s'il est illisible ou en échec", () => {
    const plan = "PLAN creations=12 presentes=75 cachees=0 attente=2 erreurs=0";
    const r = passer("Essai à blanc", plan);
    expect(r).toMatchObject({ code: 0, sorties: "creations=12\nattente=2\n" });
    expect(r.appels).toContain("--a-blanc --plafond=40 ");
    expect(r.dit).toContain("::warning::Fiches sans fichier image servi");
    expect(passer("Essai à blanc", plan.replace("attente=2", "attente=0")).dit).not.toContain("::");
    expect(passer("Essai à blanc", "rien").code).toBe(1);
    expect(passer("Essai à blanc", plan, 1).code).not.toBe(0);
  });

  it("fiche en attente en mode réel : les autres sont créées, puis le passage rougit", () => {
    const debut = "Signaler les fiches en attente";
    expect(IMPORT).toContain(
      `- name: ${debut}\n        if: inputs.mode == 'reel' && steps.essai.outputs.attente != '0'\n`,
    );
    expect(IMPORT.indexOf("- name: Import réel")).toBeLessThan(IMPORT.indexOf(`- name: ${debut}`));
    const r = atelier({}, ({ d }) => {
      writeFileSync(join(d, "essai.txt"), "  … axion-ia-x (en attente : images/x.avif absent)\n");
      return jouerEtape(d, IMPORT, debut, contexte);
    });
    expect(r.code).toBe(1);
    expect(r.dit).toContain("axion-ia-x (en attente : images/x.avif absent)");
    expect(r.dit).toContain("::error::2 fiche(s) non créée(s)");
  });
});

describe("import automatique : rassemblement des lots", () => {
  /** Joue la vraie étape sur une copie du dépôt réduite aux lots, modifiée par `changer`. */
  function rassembler(changer: (lots: string) => void) {
    const d = mkdtempSync(join(tmpdir(), "import-lots-"));
    try {
      const lots = join(d, "docs/image-bank");
      const copier = (f: string) => cpSync(join(RACINE, f), join(d, f), { recursive: true });
      copier("scripts/seed-images.cjs");
      copier("src/content/galerie/images-masquees.ts");
      for (const l of readdirSync(join(RACINE, "docs/image-bank"))) {
        const f = `docs/image-bank/${l}/fiches.json`;
        if (existsSync(join(RACINE, f))) copier(f);
      }
      rmSync(join(lots, "banque-cas-logos-2026-12"), { recursive: true, force: true });
      changer(lots);
      try {
        execFileSync("bash", ["-c", corps(IMPORT, "Rassembler le script")], {
          cwd: d,
          stdio: "ignore",
        });
      } catch {
        return null;
      }
      return readdirSync(join(d, "import")).sort();
    } finally {
      rmSync(d, { recursive: true, force: true });
    }
  }
  const SANS = [
    "fiches-archi-2026-12.json",
    "fiches-banque-2026-12.json",
    "fiches-banque-2027-01.json",
    "fiches-services-2026-12.json",
    "fiches-transfo-2026-12.json",
    "fiches-williams-8.json",
    "images-masquees.ts",
    "seed-images.cjs",
  ];
  const poser = (lots: string, nom: string) => {
    mkdirSync(join(lots, nom));
    writeFileSync(join(lots, nom, "fiches.json"), "[]");
  };

  it("lot « cas et logos » : absence tolérée, copié dès qu'il est là", () => {
    expect(rassembler(() => undefined)).toEqual(SANS);
    expect(rassembler((l) => poser(l, "banque-cas-logos-2026-12"))).toEqual(
      [...SANS, "fiches-cas-logos-2026-12.json"].sort(),
    );
  });

  it("lot obligatoire absent ou lot non déclaré : arrêt", () => {
    expect(rassembler((l) => rmSync(join(l, "banque-2026-12"), { recursive: true }))).toBeNull();
    expect(rassembler((l) => poser(l, "lot-oublie"))).toBeNull();
  });
});

describe("import automatique : script", () => {
  const fiches = script.lireToutesLesFiches();
  const slugs = fiches.map((f) => f.slug);
  const muet = { log: () => undefined, error: () => undefined };
  const importer = (db: unknown, o: Options = {}, f: unknown[] = fiches) =>
    script.semerNouvellesControle(db, f, {
      plafond: 40,
      masquees: new Set(),
      journal: muet,
      ...o,
    });

  it("à blanc : compte, n'écrit rien", async () => {
    const db = base(slugs.slice(3));
    expect((await importer(db, { aBlanc: true })).aCreer).toHaveLength(3);
    expect(db.ecritures).toEqual([]);
  });

  it("réel : crée les seuls absents ; une image connue, même sans traduction, reste intacte", async () => {
    const db = base(slugs.slice(3));
    expect((await importer(db, { plafond: 3 })).crees).toBe(3);
    expect(db.ecritures).toEqual(slugs.slice(0, 3));
  });

  it("écrit les deux lignes lues par le workflow", async () => {
    const lignes: string[] = [];
    const journal = { ...muet, log: (l: string) => void lignes.push(l) };
    await importer(base(slugs.slice(1)), { journal });
    expect(lignes).toContain(
      `PLAN creations=1 presentes=${slugs.length - 1} cachees=0 attente=0 erreurs=0`,
    );
    expect(lignes).toContain("IMPORT creations=1");
  });

  it.each([
    ["au-delà du plafond", base(slugs.slice(41))],
    ["base vide", base([])],
    ["lecture en erreur", base(slugs.slice(2), { lectureKo: slugs[0]! })],
  ])("%s : refus, rien n'est écrit", async (nom, db) => {
    const plafond = nom === "base vide" ? 1000 : 40;
    await expect(importer(db, { plafond })).rejects.toThrow(/REFUS/);
    expect(db.ecritures).toEqual([]);
  });

  it("une nouvelle fiche mal formée refuse tout le passage", async () => {
    const db = base(slugs.slice(2));
    const mauvaise = { ...fiches[0]!, fiche: { ...fiches[0]!.fiche, alt: "" } };
    await expect(importer(db, {}, [mauvaise, ...fiches.slice(1)])).rejects.toThrow(/alt/);
    expect(db.ecritures).toEqual([]);
  });

  it.each([
    ["module", "m".repeat(21)],
    ["module", ""],
    ["copyright", null],
    ["copyright", "c".repeat(256)],
    ["subModule", "s".repeat(61)],
    ["subModule", { fr: "objet" }],
    ["villeSlug", "v".repeat(81)],
  ])("« %s » que la base refuserait : l'essai à blanc le dit déjà", async (champ, valeur) => {
    const db = base(slugs.slice(2));
    const mauvaise = { ...fiches[0]!, [champ]: valeur };
    await expect(importer(db, { aBlanc: true }, [mauvaise, ...fiches.slice(1)])).rejects.toThrow(
      new RegExp(`REFUS[^]*« ${champ} »`),
    );
    expect(db.ecritures).toEqual([]);
  });

  it("création en erreur : le passage échoue, il ne se dit pas réussi", async () => {
    const db = base(slugs.slice(2), { creationKo: slugs[0]! });
    await expect(importer(db)).rejects.toThrow(/import incomplet : 1 créée\(s\) sur 2/);
  });

  it("image cachée ou fichier absent : jamais créée", async () => {
    const db = base(slugs.slice(1));
    const sansFichier = { ...fiches[0]!, slug: "axion-ia-sans-fichier" };
    const plan = await importer(db, { masquees: new Set([slugs[0]!]) }, [...fiches, sansFichier]);
    expect(plan).toMatchObject({ crees: 0, cachees: 1, attente: 1 });
    expect(db.ecritures).toEqual([]);
  });

  it("--plafond : seulement avec « nouvelles-seulement », et lisible", async () => {
    const db = base(slugs);
    for (const portee of ["toutes", "maj-textes-lots"]) {
      await expect(script.seed(db, portee, { plafond: 40 })).rejects.toThrow(/--plafond ne vaut/);
    }
    expect(db.ecritures).toEqual([]);
    expect(script.lirePlafond([])).toBeNull();
    expect(script.lirePlafond(["--plafond=40"])).toBe(40);
    for (const v of ["", "0", "-1", "4x", "99999"]) {
      expect(() => script.lirePlafond([`--plafond=${v}`]), v).toThrow(/plafond illisible/);
    }
    expect(() => script.verifierArguments(["--plafond=40", "--a-blanc"])).not.toThrow();
  });
});
