/**
 * P-autonomie-14 — un job par compte API : l'agent d'un compte ne peut pas lire la clé d'un autre,
 * parce qu'elle n'est pas sur sa machine. GitHub n'envoie à un job que les secrets que son texte cite ;
 * un index dynamique (`secrets[…]`) ou `toJSON(secrets)` les enverrait tous.
 *
 * Trois niveaux : texte de chaque job (renvois YAML dépliés), conditions `if:` évaluées sur toute la chaîne,
 * scripts d'étapes joués pour de vrai avec un faux curl.
 */
import { spawnSync } from "node:child_process";
import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { afterAll, describe, expect, it } from "vitest";

import { fonctionsDiagnostic, jobDeplie, lireBrut, scriptEtape, texteJob } from "./_lire-workflow";

const SEO = lireBrut("seo-equipe-api.yml");
const CREDIT = lireBrut("claude-credit-api.yml");
const COMPTES = ["A", "B", "C"] as const;
type Compte = (typeof COMPTES)[number];
const WORKFLOWS = [
  ["seo-equipe-api.yml", SEO, "SEO_EQUIPE_JOB_PAR_COMPTE", "secours"],
  ["claude-credit-api.yml", CREDIT, "CREDIT_API_JOB_PAR_COMPTE", "claude"],
] as const;

// GitHub ignore la casse des noms de contexte et de secret : tout est lu en majuscules.
const secretsDe = (t: string) => [
  ...new Set([...t.matchAll(/secrets\s*\.\s*([A-Za-z0-9_]+)/gi)].map((m) => m[1]!.toUpperCase())),
];
const TOUS_LES_SECRETS =
  /secrets\s*\[|toJSON\(\s*secrets|secrets\s*\}\}|secrets\s*\.\s*\*|secrets:\s*inherit/i;
const sansCommentaires = (t: string) =>
  t
    .split("\n")
    .filter((l) => !l.trim().startsWith("#"))
    .join("\n");

const dossiers: string[] = [];
const dossierNeuf = () => {
  const d = mkdtempSync(path.join(tmpdir(), "un-job-"));
  dossiers.push(d);
  return d;
};
afterAll(() => dossiers.forEach((d) => rmSync(d, { recursive: true, force: true })));

describe.each(WORKFLOWS)("%s : la clé d'un seul compte par job", (_f, yaml, drapeau, ancien) => {
  it.each(COMPTES)(
    "compte %s : aucune autre clé, ni par secret, ni par index, ni par toJSON",
    (X) => {
      const job = sansCommentaires(jobDeplie(yaml, `compte-${X.toLowerCase()}`));
      const cles = secretsDe(job).filter((s) => /ANTHROPIC/.test(s));
      expect(cles).toEqual([`ANTHROPIC_API_KEY_COMPTE_${X}`]);
      expect(job).not.toMatch(TOUS_LES_SECRETS);
      expect(job).not.toMatch(/\*\w+$/m); // tout renvoi est déplié : rien n'échappe à la lecture
    },
  );

  it("l'en-tête du workflow (env commun à tous les jobs) ne cite aucun secret, quelle que soit la casse", () => {
    const tete = sansCommentaires(yaml.slice(0, yaml.indexOf("\njobs:\n")));
    expect(tete).toMatch(/^env:/m);
    expect(secretsDe(tete)).toEqual([]);
    expect(tete).not.toMatch(TOUS_LES_SECRETS);
    // La lecture elle-même n'est pas aveugle à la casse.
    expect(secretsDe("${{ Secrets.anthropic_api_key_compte_b }}")).toEqual([
      "ANTHROPIC_API_KEY_COMPTE_B",
    ]);
  });

  it("les jobs sans agent ne citent aucune clé d'API", () => {
    const noms = yaml === SEO ? ["preparation", "bilan"] : ["verdict-comptes"];
    for (const n of noms) {
      const job = sansCommentaires(jobDeplie(yaml, n));
      expect(
        secretsDe(job).filter((s) => /ANTHROPIC/.test(s)),
        n,
      ).toEqual([]);
      expect(job).not.toMatch(/claude -p|"\$CLAUDE" -p/);
    }
  });

  it("éteint par défaut : l'ancien job garde la main, jamais les deux", () => {
    expect(texteJob(yaml, ancien)).toContain(`vars.${drapeau} != 'true'`);
    for (const X of COMPTES)
      expect(texteJob(yaml, `compte-${X.toLowerCase()}`)).toContain(`vars.${drapeau} == 'true'`);
  });

  it("rien ne passe d'une machine à l'autre : ni cache, ni artefact", () => {
    for (const X of COMPTES) {
      const job = sansCommentaires(jobDeplie(yaml, `compte-${X.toLowerCase()}`));
      expect(job).not.toMatch(/^\s+cache:|actions\/cache|upload-artifact|download-artifact/m);
      // setup-node peut activer un cache de lui-même : refusé en toutes lettres.
      expect(job).toContain("package-manager-cache: false");
    }
  });
});

describe("seo-equipe-api.yml : droits et sorties des jobs", () => {
  it("les comptes gardent `contents: read`, et l'agent ne reçoit aucun jeton", () => {
    for (const X of COMPTES) {
      const job = jobDeplie(SEO, `compte-${X.toLowerCase()}`);
      expect(job).toMatch(/permissions:\n +contents: read/);
      expect(job).not.toMatch(/: write/);
      const passage = job.slice(job.indexOf("id: passage\n"));
      expect(passage.slice(0, passage.indexOf("run: "))).not.toMatch(/JETON|TOKEN/);
    }
  });

  it("aucun montant en clair dans une sortie de job", () => {
    for (const j of ["preparation", "compte-a", "compte-b", "compte-c"]) {
      const t = texteJob(SEO, j);
      const sorties = t.slice(t.indexOf("outputs:"), t.indexOf("steps:"));
      expect(sorties).not.toMatch(/cout|depense|reste|plafond_(?!mois)|budget|semaine/i);
    }
  });

  it("réserver avant, solder après, dans le job du compte", () => {
    for (const X of COMPTES) {
      const job = jobDeplie(SEO, `compte-${X.toLowerCase()}`);
      const i = (s: string) => {
        const n = job.indexOf(`id: ${s}\n`);
        expect(n, s).toBeGreaterThan(-1);
        return n;
      };
      expect(i("cles")).toBeLessThan(i("reserver"));
      expect(i("reserver")).toBeLessThan(i("passage"));
      expect(i("passage")).toBeLessThan(i("solde_final"));
      expect(i("solde_final")).toBeLessThan(i("suite"));
    }
  });
});

// ─────────────────────────── Conditions `if:` évaluées sur la chaîne ───────────────────────────

type Issue = { result: string; outputs: Record<string, string> };
type Contexte = { vars: Record<string, string>; needs: Record<string, Issue>; annule?: boolean };

/** Évalue une condition GitHub : comparaisons sans casse, `contains`, `format`, `always`, `cancelled`. */
function evaluer(yaml: string, job: string, ctx: Contexte): boolean {
  const m = /\n {4}if: (?:>-\n((?: {6}.*\n)+)|(.*)\n)/.exec(texteJob(yaml, job));
  const expr = (m?.[1] ?? m?.[2] ?? "").replace(/\s+/g, " ").trim();
  expect(expr, job).not.toBe("");
  const js = expr
    .replace(/'([^']*)'/g, (_t, s: string) => JSON.stringify(s))
    .replace(
      /\b(vars|needs|github)((?:\.[A-Za-z0-9_-]+)+)/g,
      (_t, r: string, p: string) => `lire(${JSON.stringify(r + p)})`,
    )
    .replace(/(lire\("[^"]*"\)) == ("[^"]*"|lire\("[^"]*"\))/g, "egal($1, $2)")
    .replace(/(lire\("[^"]*"\)) != ("[^"]*")/g, "!egal($1, $2)");
  const racine: Record<string, unknown> = {
    vars: ctx.vars,
    needs: ctx.needs,
    github: {
      ref: "refs/heads/main",
      actor: "will",
      triggering_actor: "will",
      repository_owner: "will",
    },
  };
  const lire = (p: string) =>
    p
      .split(".")
      .reduce<unknown>((o, k) => (o as Record<string, unknown> | undefined)?.[k], racine) ?? "";
  const bas = (v: unknown) => String(v).toLowerCase();

  const f = new Function(
    "lire",
    "egal",
    "contains",
    "format",
    "always",
    "cancelled",
    `return ${js};`,
  );
  return Boolean(
    f(
      lire,
      (a: unknown, b: unknown) => bas(a) === bas(b),
      (a: unknown, b: unknown) => bas(a).includes(bas(b)),
      (g: string, ...v: unknown[]) =>
        g.replace(/\{(\d)\}/g, (_t, n: string) => String(v[Number(n)])),
      () => true,
      () => ctx.annule === true,
    ),
  );
}

/** Ce que rend chaque compte s'il est lancé : fini, épuisé en route, vide au test, en panne, annulé. */
type Sort = "fini" | "epuise" | "vide" | "plafond" | "panne" | "annule";
const issueDe = (s: Sort): Issue => {
  if (s === "panne") return { result: "failure", outputs: {} };
  if (s === "annule") return { result: "cancelled", outputs: {} };
  return {
    result: "success",
    outputs: {
      suite: String(s !== "fini" && s !== "plafond"),
      lance: String(s !== "vide" && s !== "plafond"),
      termine: String(s === "fini"),
    },
  };
};

function chaine(yaml: string, drapeau: string, autorises: string, sorts: Record<Compte, Sort>) {
  const vars = {
    SEO_EQUIPE_SECOURS: "true",
    [drapeau]: "true",
    COMPTES_ROBOT_AUTORISES: autorises,
  };
  const needs: Record<string, Issue> = {
    preparation: { result: "success", outputs: { pret: "true", pris: "true", comptes: autorises } },
  };
  const lances: Compte[] = [];
  let annule = false;
  for (const X of COMPTES) {
    const nom = `compte-${X.toLowerCase()}`;
    if (evaluer(yaml, nom, { vars, needs, annule })) {
      lances.push(X);
      needs[nom] = issueDe(sorts[X]);
      if (sorts[X] === "annule") annule = true;
    } else needs[nom] = { result: "skipped", outputs: {} };
  }
  return { lances: lances.join(""), needs, vars, annule };
}

describe.each(WORKFLOWS)("%s : bascule A → B → C entre jobs", (_f, yaml, drapeau, ancien) => {
  const cas: Array<[string, string, Record<Compte, Sort>, string]> = [
    ["A finit : ni B ni C", "A B C", { A: "fini", B: "fini", C: "fini" }, "A"],
    ["A épuisé : B prend la suite", "A B C", { A: "epuise", B: "fini", C: "fini" }, "AB"],
    ["A vide, B vide : C", "A B C", { A: "vide", B: "vide", C: "fini" }, "ABC"],
    ["A vide, B épuisé : C", "A B C", { A: "vide", B: "epuise", C: "fini" }, "ABC"],
    ["A en panne : personne d'autre", "A B C", { A: "panne", B: "fini", C: "fini" }, "A"],
    ["A épuisé, B en panne : pas C", "A B C", { A: "epuise", B: "panne", C: "fini" }, "AB"],
    ["annulé pendant A : arrêt net", "A B C", { A: "annule", B: "fini", C: "fini" }, "A"],
    ["B non autorisé : A puis C", "A C", { A: "epuise", B: "fini", C: "fini" }, "AC"],
    ["A non autorisé : B seul", "B", { A: "fini", B: "epuise", C: "fini" }, "B"],
    ["C seul autorisé", "C", { A: "fini", B: "fini", C: "fini" }, "C"],
  ];
  it.each(cas)("%s", (_n, autorises, sorts, attendu) => {
    expect(chaine(yaml, drapeau, autorises, sorts).lances).toBe(attendu);
  });

  it("drapeau éteint : aucun job « compte-x », l'ancien job part ; allumé (« TRUE » compris) : l'inverse", () => {
    const needs = {
      preparation: { result: "success", outputs: { pret: "true", comptes: "A" } },
    } as Record<string, Issue>;
    for (const [valeur, neuf] of [
      ["", false],
      ["false", false],
      ["true", true],
      ["TRUE", true],
    ] as const) {
      const vars = { SEO_EQUIPE_SECOURS: "true", [drapeau]: valeur, COMPTES_ROBOT_AUTORISES: "A" };
      expect(evaluer(yaml, "compte-a", { vars, needs }), valeur).toBe(neuf);
      expect(evaluer(yaml, ancien, { vars, needs }), valeur).toBe(!neuf);
    }
  });
});

describe("arrêts", () => {
  it("SEO : SEO_EQUIPE_SECOURS éteint n'ouvre aucun job, même drapeau neuf allumé", () => {
    const vars = { SEO_EQUIPE_JOB_PAR_COMPTE: "true" };
    const prete = {
      preparation: { result: "success", outputs: { pret: "true", pris: "true", comptes: "A" } },
    };
    for (const j of ["secours", "preparation", "compte-a"])
      expect(evaluer(SEO, j, { vars, needs: prete }), j).toBe(false);
    // Préparation sautée : aucun verrou pris, donc pas de bilan.
    const sautee = { preparation: { result: "skipped", outputs: {} } };
    expect(evaluer(SEO, "bilan", { vars, needs: sautee })).toBe(false);
  });

  it("SEO : un interrupteur éteint EN PLEIN passage n'empêche pas de rendre le verrou pris", () => {
    const needs = {
      preparation: { result: "success", outputs: { pret: "true", pris: "true", comptes: "A" } },
    };
    for (const vars of [
      {},
      { SEO_EQUIPE_JOB_PAR_COMPTE: "true" },
      { SEO_EQUIPE_SECOURS: "true" },
    ] as Record<string, string>[])
      expect(evaluer(SEO, "bilan", { vars, needs })).toBe(true);
    const pasPris = { preparation: { result: "success", outputs: {} } };
    expect(evaluer(SEO, "bilan", { vars: {}, needs: pasPris })).toBe(false);
  });

  it("SEO : préparation non aboutie (verrou, plafond du mois, dossier) : aucun compte", () => {
    const vars = { SEO_EQUIPE_SECOURS: "true", SEO_EQUIPE_JOB_PAR_COMPTE: "true" };
    for (const p of [
      { result: "failure", outputs: { pris: "true" } },
      { result: "success", outputs: { pris: "true", plafond_mois: "true" } },
      { result: "success", outputs: {} },
    ] as Issue[])
      expect(evaluer(SEO, "compte-a", { vars, needs: { preparation: p } })).toBe(false);
  });

  it("SEO : le bilan tourne même annulé, pour rendre le verrou", () => {
    const r = chaine(SEO, "SEO_EQUIPE_JOB_PAR_COMPTE", "A B C", {
      A: "annule",
      B: "fini",
      C: "fini",
    });
    expect(evaluer(SEO, "bilan", { vars: r.vars, needs: r.needs, annule: true })).toBe(true);
  });

  it("crédit API, D4 : A épuisé (suite=true) mais poussée refusée = job en échec : B ne part pas", () => {
    const vars = { CREDIT_API_JOB_PAR_COMPTE: "true", COMPTES_ROBOT_AUTORISES: "A B" };
    const outputs = { suite: "true", lance: "true" };
    const b = (result: string) =>
      evaluer(CREDIT, "compte-b", { vars, needs: { "compte-a": { result, outputs } } });
    expect(b("success")).toBe(true);
    expect(b("failure")).toBe(false);
  });

  it("SEO : plafond de dépense au test de la clé de A : ni B ni C", () => {
    const r = chaine(SEO, "SEO_EQUIPE_JOB_PAR_COMPTE", "A B C", {
      A: "plafond",
      B: "fini",
      C: "fini",
    });
    expect(r.lances).toBe("A");
  });

  it("crédit API : deux lancements au plus, comme avec un seul job", () => {
    const s = { A: "epuise", B: "epuise", C: "fini" } as const;
    expect(chaine(CREDIT, "CREDIT_API_JOB_PAR_COMPTE", "A B C", s).lances).toBe("AB");
  });
});

// ─────────────────────────── Scripts joués pour de vrai ───────────────────────────

const PLAFONDS = [
  "API Error: 400 You have reached your specified API usage limits. You will regain access on 2027-01-01.",
  "This organization has hit its monthly spend limit.",
  "Spending limit reached",
  "Credit balance is too low: usage limit reached",
];
const PANNES = [
  "API Error: 529 Overloaded",
  "API Error: 429 This request would exceed your organization's rate limit",
];

const JETON = "jeton-de-test-suffisamment-long";
const ETAT_SH = path.join(process.cwd(), "scripts/seo-equipe/etat-passage.sh");
const dansUneHeure = () => String(Math.floor(Date.now() / 1000) + 3600);

function jouer(args: string[], env: Record<string, string>, cwd = process.cwd()) {
  const r = spawnSync("bash", args, {
    cwd,
    encoding: "utf8",
    env: { PATH: process.env["PATH"] ?? "", HOME: tmpdir(), NODE_ENV: "test", ...env },
  });
  return { code: r.status, stdout: r.stdout, sortie: r.stdout + r.stderr };
}
const chiffrer = (e: Record<string, string> = {}) =>
  jouer([ETAT_SH, "chiffrer"], {
    SEO_EQUIPE_JETON: JETON,
    SEMAINE: "2026-S52",
    RESTE_MOIS: "91.2500",
    DEPENSE: "3.5000",
    FIN: dansUneHeure(),
    TENTATIVE: "1",
    GITHUB_RUN_ID: "7",
    ...e,
  });
function dechiffrer(etat: string, e: Record<string, string> = {}) {
  const temp = dossierNeuf();
  const r = jouer([ETAT_SH, "dechiffrer"], {
    SEO_EQUIPE_JETON: JETON,
    RUNNER_TEMP: temp,
    TENTATIVE: "1",
    GITHUB_RUN_ID: "7",
    PLAFOND_PASSAGE_USD: "40",
    ETAT: etat,
    ...e,
  });
  const lire = (f: string) =>
    existsSync(path.join(temp, f)) ? readFileSync(path.join(temp, f), "utf8") : null;
  return { ...r, lire, temp };
}

describe("etat-passage.sh : l'état passe d'un job à l'autre sans montant lisible", () => {
  it("aller-retour exact ; le reste du passage déduit ce qui est déjà dépensé", () => {
    const c = chiffrer();
    expect(c.code).toBe(0);
    const d = dechiffrer(c.stdout.trim());
    expect(d.code).toBe(0);
    expect(d.lire("semaine")).toBe("2026-S52");
    expect(d.lire("reste-mois-brut")).toBe("91.2500");
    expect(d.lire("depense-avant")).toBe("3.5000");
    expect(d.lire("reste-mois")).toBe("36.5000"); // min(91.25, 40 − 3.5)
    expect(d.sortie).not.toMatch(/91|36\.5|3\.5/);
  });

  it("le mois peut limiter plus que le passage", () => {
    expect(dechiffrer(chiffrer({ RESTE_MOIS: "8" }).stdout.trim()).lire("reste-mois")).toBe(
      "8.0000",
    );
  });

  it("lettres a-p seulement : aucun chiffre, donc jamais jeté par GitHub comme « contient un secret »", () => {
    for (let i = 0; i < 5; i++) expect(chiffrer().stdout).toMatch(/^[a-p]+\n$/);
  });

  it.each([
    ["absent", () => ({ etat: "" })],
    ["pas une suite de lettres a-p", () => ({ etat: "$(id)" })],
    ["altéré", () => ({ etat: "aa".repeat(40) })],
    [
      "chiffré avec un autre jeton",
      () => ({ etat: chiffrer({ SEO_EQUIPE_JETON: "autre" }).stdout.trim() }),
    ],
    [
      "autre tentative (re-run partiel)",
      () => ({ etat: chiffrer().stdout.trim(), env: { TENTATIVE: "2" } }),
    ],
    ["d'un autre run", () => ({ etat: chiffrer({ GITHUB_RUN_ID: "8" }).stdout.trim() })],
    ["sceau absent", () => ({ etat: chiffrer().stdout.trim().slice(0, -64) })],
    ["passage déjà au plafond", () => ({ etat: chiffrer({ DEPENSE: "40" }).stdout.trim() })],
    ["mois épuisé", () => ({ etat: chiffrer({ RESTE_MOIS: "0" }).stdout.trim() })],
    ["plafond vide", () => ({ etat: chiffrer().stdout.trim(), env: { PLAFOND_PASSAGE_USD: "" } })],
  ] as Array<[string, () => { etat: string; env?: Record<string, string> }]>)(
    "échec fermé : %s",
    (_n, f) => {
      const { etat, env } = f();
      const r = dechiffrer(etat, env);
      expect(r.code).toBe(1);
      expect(r.lire("reste-mois")).toBeNull();
    },
  );

  it("une seule lettre changée, où qu'elle soit : refus par le sceau, avant tout déchiffrement", () => {
    const etat = chiffrer().stdout.trim();
    for (const i of [0, 20, 40, etat.length - 65, etat.length - 64, etat.length - 1]) {
      const faux = etat.slice(0, i) + (etat[i] === "a" ? "b" : "a") + etat.slice(i + 1);
      const r = dechiffrer(faux);
      expect(r.code, String(i)).toBe(1);
      expect(r.sortie).toContain("altéré");
    }
  });

  it("le jeton n'est jamais un argument de commande", () => {
    expect(readFileSync(ETAT_SH, "utf8")).not.toMatch(/-hmac|-macopt|-k "?\$SEO|pass:/);
  });

  it("refuse d'écrire un état mal formé", () => {
    for (const e of [{ DEPENSE: "" }, { RESTE_MOIS: "-1" }, { FIN: "demain" }, { SEMAINE: "x y" }])
      expect(chiffrer(e).code).toBe(1);
  });
});

/** Joue une étape dans un dossier jetable, avec les scripts du dépôt et un faux curl qui note ses appels. */
function banc(fichiers: Record<string, string> = {}) {
  const temp = dossierNeuf();
  const bin = path.join(temp, "bin");
  mkdirSync(bin);
  const journal = path.join(temp, "curl.log");
  writeFileSync(
    path.join(bin, "curl"),
    `#!/usr/bin/env bash\ncat >/dev/null\nprintf '%s\\n' "$*" >> "${journal}"\n`,
  );
  chmodSync(path.join(bin, "curl"), 0o755);
  writeFileSync(path.join(temp, "diagnostic.sh"), `${fonctionsDiagnostic(CREDIT)}\n`);
  for (const [f, t] of Object.entries(fichiers)) writeFileSync(path.join(temp, f), t);
  return {
    temp,
    lancer(script: string, env: Record<string, string>) {
      const sortie = path.join(temp, "github-output");
      const resume = path.join(temp, "resume");
      writeFileSync(sortie, "");
      writeFileSync(resume, "");
      const r = jouer(["-e", "-c", script], {
        PATH: `${bin}:${process.env["PATH"] ?? ""}`,
        RUNNER_TEMP: temp,
        GITHUB_OUTPUT: sortie,
        GITHUB_STEP_SUMMARY: resume,
        GITHUB_RUN_ID: "7",
        SITE_URL: "https://exemple.invalid",
        SEO_EQUIPE_JETON: JETON,
        TENTATIVE: "1",
        ...env,
      });
      const outputs = Object.fromEntries(
        readFileSync(sortie, "utf8")
          .split("\n")
          .filter(Boolean)
          .map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1)]),
      ) as Record<string, string>;
      return {
        ...r,
        outputs,
        resume: readFileSync(resume, "utf8"),
        appels: existsSync(journal) ? readFileSync(journal, "utf8") : "",
      };
    },
  };
}

describe("compte-x : cumul du coût, puis fin ou suite", () => {
  const job = jobDeplie(SEO, "compte-b");
  const etat = () => ({
    "reste-mois-brut": "50.0000",
    "depense-avant": "3.0000",
    "fin-passage": dansUneHeure(),
  });
  const suite = (env: Record<string, string>, cout?: string) => {
    const b = banc({ ...etat(), ...(cout ? { "cout-passage": cout } : {}) });
    if (cout) {
      const i = job.indexOf("name: Coût cumulé");
      const cumul = scriptEtape(`id: cumul\n${job.slice(i)}`, "cumul");
      expect(b.lancer(cumul, {}).code).toBe(0);
    }
    return b.lancer(scriptEtape(job, "suite"), { SEMAINE: "2026-S52", ...env });
  };

  it("épuisé en route : suite, et l'état transmis compte la dépense des deux comptes", () => {
    const r = suite({ CLE: "ok", PASSAGE: "success", EPUISE: "true" }, "2.5");
    expect(r.outputs).toMatchObject({ suite: "true", lance: "true", termine: "false" });
    const d = dechiffrer(r.outputs["etat"]!);
    expect(d.lire("depense-avant")).toBe("5.5000");
    expect(d.lire("reste-mois-brut")).toBe("47.5000");
  });

  it("fini : pas de suite", () => {
    const r = suite({ CLE: "ok", PASSAGE: "success", EPUISE: "" }, "2.5");
    expect(r.outputs).toMatchObject({ suite: "false", lance: "true", termine: "true" });
  });

  it("clé vide : suite, rien de dépensé", () => {
    const r = suite({ CLE: "vide", PASSAGE: "skipped", EPUISE: "" });
    expect(r.outputs).toMatchObject({ suite: "true", lance: "false", termine: "false" });
    expect(dechiffrer(r.outputs["etat"]!).lire("depense-avant")).toBe("3.0000");
  });

  it("plafond de dépense au test de la clé : pas de suite, rien de dépensé, dit en clair", () => {
    const r = suite({ CLE: "plafond", PASSAGE: "skipped", EPUISE: "" });
    expect(r.code).toBe(0);
    expect(r.outputs).toMatchObject({ suite: "false", lance: "false", termine: "false" });
    expect(r.outputs["plafond"]).toBe("true");
    expect(r.sortie).toContain("Plafond de dépense atteint");
    expect(dechiffrer(r.outputs["etat"]!).lire("depense-avant")).toBe("3.0000");
  });

  it("issue inconnue : échec, aucune sortie, donc aucun autre compte", () => {
    const r = suite({ CLE: "ok", PASSAGE: "skipped", EPUISE: "" });
    expect(r.code).toBe(1);
    expect(r.outputs).toEqual({});
  });
});

describe("bilan : un seul état rendu au verrou", () => {
  const script = scriptEtape(jobDeplie(SEO, "bilan"), "bilan_comptes");
  const bilan = (env: Record<string, string>, avant = "") =>
    banc().lancer(avant + script, {
      PLAFOND_PASSAGE_USD: "40",
      TELEGRAM_BOT_TOKEN: "t",
      TELEGRAM_CHAT_ID: "c",
      PLAFOND_MOIS: "",
      ETAT_RECU: chiffrer({ DEPENSE: "5.5" }).stdout.trim(),
      VIDES: "A  ",
      ABSENTS: "  ",
      ...env,
    });
  const ALERTE = "toutes les clés API sont vides";

  it("bascule puis réussite : fini, coût des deux comptes", () => {
    const r = bilan({
      ISSUES: "success success skipped",
      TERMINES: "false true ",
      LANCES: "true true ",
    });
    expect(r.code).toBe(0);
    expect(r.appels).toContain('"etat":"fini","cout_usd":5.5');
    expect(r.resume).toContain("Comptes vides : A ; secrets absents : aucun");
    expect(r.sortie + r.resume).not.toMatch(/5\.5/);
    expect(r.appels).not.toContain(ALERTE);
  });

  it("un compte en échec ou annulé : echoue, plafond déclaré, run rouge", () => {
    for (const i of ["failure", "cancelled"]) {
      const r = bilan({ ISSUES: `success ${i} skipped`, TERMINES: "false  ", LANCES: "true  " });
      expect(r.code).toBe(1);
      expect(r.appels).toContain('"etat":"echoue","cout_usd":40');
    }
  });

  it("toutes les clés vides : une alerte, echoue, run rouge", () => {
    const r = bilan({
      ISSUES: "success success success",
      TERMINES: "false false false",
      LANCES: "false false false",
    });
    expect(r.code).toBe(1);
    expect(r.appels).toContain('"etat":"echoue"');
    expect(r.appels.split(ALERTE)).toHaveLength(2);
  });

  it("plafond de dépense au test d'une clé : echoue, coût exact, run rouge, sans dire les clés vides", () => {
    const r = bilan({
      ISSUES: "success skipped skipped",
      TERMINES: "false  ",
      LANCES: "false  ",
      PLAFONDS: "true  ",
    });
    expect(r.code).toBe(1);
    expect(r.appels).toContain('"etat":"echoue","cout_usd":5.5');
    expect(r.appels).not.toContain(ALERTE);
    expect(r.sortie).toContain("plafond de dépense");
    for (const X of COMPTES)
      expect(texteJob(SEO, `compte-${X.toLowerCase()}`)).toContain(
        "plafond: ${{ steps.suite.outputs.plafond }}",
      );
  });

  it("crédit épuisé partout : echoue, sans dire que les clés étaient vides", () => {
    const r = bilan({ ISSUES: "success skipped skipped", TERMINES: "false  ", LANCES: "true  " });
    expect(r.code).toBe(1);
    expect(r.appels).not.toContain(ALERTE);
  });

  it("plafond du mois atteint : fini et vert, comme le job unique", () => {
    const r = bilan({
      PLAFOND_MOIS: "true",
      ETAT_RECU: "",
      ISSUES: "skipped skipped skipped",
      TERMINES: "  ",
      LANCES: "  ",
    });
    expect(r.code).toBe(0);
    expect(r.appels).toContain('"etat":"fini","cout_usd":0');
  });

  it("copie du dépôt en échec (scripts absents) : l'étape tourne et rend le verrou quand même", () => {
    const job = jobDeplie(SEO, "bilan");
    const etape = job.slice(job.indexOf("id: bilan_comptes\n"));
    expect(etape.slice(0, etape.indexOf("run: "))).toMatch(/\n +if: always\(\)\n/);
    for (const e of [
      { ISSUES: "success skipped skipped", TERMINES: "true  ", LANCES: "true  " },
      { ISSUES: "success success success", TERMINES: "  ", LANCES: "false false false" },
    ]) {
      const vide = dossierNeuf();
      const r = bilan(e, `cd "${vide}"\n`);
      expect(r.code).toBe(1);
      expect(r.appels).toContain('"etat":"echoue","cout_usd":40');
    }
  });

  it("état illisible : jamais « fini », verrou rendu quand même", () => {
    const r = bilan({
      ETAT_RECU: "",
      ISSUES: "success skipped skipped",
      TERMINES: "true  ",
      LANCES: "true  ",
    });
    expect(r.code).toBe(1);
    expect(r.appels).toContain('"etat":"echoue","cout_usd":40');
  });
});

describe("verifier-cles.sh : un compte à la fois", () => {
  const SCRIPT = "scripts/seo-equipe/verifier-cles.sh";
  it("mode « comptes » : la liste retenue, sans aucun appel", () => {
    for (const [liste, attendu] of [
      ["A B", "A B"],
      ["C,A", "C A"],
      ["tous sauf B", "A"],
      ["", "A"],
    ] as const) {
      const r = banc().lancer(`bash ${SCRIPT} comptes`, { AUTORISES: liste });
      expect(r.outputs["comptes"], liste).toBe(attendu);
      expect(r.appels).toBe("");
    }
  });

  it("COMPTE_SEUL : clé absente = vide, sans annoncer que toutes le sont ni parler des autres comptes", () => {
    const r = banc().lancer(`bash ${SCRIPT}`, {
      AUTORISES: "B",
      COMPTE_SEUL: "oui",
      TELEGRAM_BOT_TOKEN: "t",
      TELEGRAM_CHAT_ID: "c",
    });
    expect(r.code).toBe(0);
    expect(r.outputs).toMatchObject({ etat: "vide", absents: "B" });
    expect(r.appels).toBe("");
    expect(r.sortie).not.toMatch(/Compte [AC]|[Tt]outes les clés/);
  });
});

describe("claude-credit-api.yml : suite et verdict", () => {
  const job = jobDeplie(CREDIT, "compte-b");
  const jouerSuite = (resultat: unknown, valides = "B", etat = valides ? "ok" : "vide") => {
    const b = banc({ "robot-debut.txt": "1760000000\n", "f.json": JSON.stringify(resultat) });
    return b.lancer(scriptEtape(job, "suite"), {
      COMPTE_JOB: "B",
      GITHUB_RUN_ATTEMPT: "1",
      VALIDES: valides,
      ETAT: etat,
      FICHIER: valides ? path.join(b.temp, "f.json") : "",
    });
  };
  const suite = (resultat: unknown, valides?: string) => jouerSuite(resultat, valides).outputs;

  it("crédit épuisé = suite ; toute autre issue = le compte garde la main", () => {
    const err = (t: string) => [{ type: "result", is_error: true, result: t }];
    expect(suite(err("Credit balance is too low"))).toEqual({
      suite: "true",
      lance: "true",
      debut: "1760000000",
      tentative: "1",
    });
    // Plafond de dépense, saturation ou panne en route : jamais un autre compte, il peut être payé.
    for (const t of [...PLAFONDS, ...PANNES])
      expect(suite(err(t)), t).toMatchObject({ suite: "false", lance: "true" });
    expect(suite(err("autre erreur"))).toMatchObject({ suite: "false", lance: "true" });
    expect(suite([{ type: "result", is_error: false }])).toMatchObject({ suite: "false" });
    expect(suite([], "")).toMatchObject({ suite: "true", lance: "false" });
  });

  it("plafond en route : message distinct ; le marqueur de suite ne sert que sur crédit épuisé", () => {
    const err = (t: string) => [{ type: "result", is_error: true, result: t }];
    expect(jouerSuite(err(PLAFONDS[0]!)).sortie).toContain("Plafond de dépense atteint");
    const marqueur = (t: string) => {
      const b = banc({ "robot-debut.txt": "1760000000\n", "f.json": JSON.stringify(err(t)) });
      b.lancer(scriptEtape(job, "suite"), {
        COMPTE_JOB: "B",
        GITHUB_RUN_ATTEMPT: "1",
        VALIDES: "B",
        ETAT: "ok",
        FICHIER: path.join(b.temp, "f.json"),
      });
      return existsSync(path.join(b.temp, "suite-compte.txt"));
    };
    expect(marqueur("Credit balance is too low")).toBe(true);
    expect(marqueur(PLAFONDS[0]!)).toBe(false);
    expect(marqueur("autre erreur")).toBe(false);
  });

  it("compte ni utilisable ni vide : échec sans sortie, donc aucun autre compte", () => {
    for (const etat of ["occupe", ""]) {
      const r = jouerSuite([], "", etat);
      expect(r.code).toBe(1);
      expect(r.outputs).toEqual({});
    }
  });

  it("sans CREDIT_API_AGENT_ISOLE : refus visible, première étape de chaque compte", () => {
    for (const X of COMPTES) {
      const j = jobDeplie(CREDIT, `compte-${X.toLowerCase()}`);
      const etapes = j
        .slice(j.indexOf("\n    steps:"))
        .split(/\n {6}- /)
        .slice(1);
      const premiere = etapes[0]!.startsWith("#") ? etapes[1]! : etapes[0]!;
      expect(premiere, X).toMatch(/^name: Refuser si l'agent n'est pas isolé/);
      const script = scriptEtape(`id: refus\n${premiere}`, "refus");
      expect(banc().lancer(script, { AGENT_ISOLE: "true" }).code).toBe(0);
      for (const v of ["false", ""]) {
        const r = banc().lancer(script, { AGENT_ISOLE: v });
        expect(r.code).toBe(1);
        expect(r.sortie).toContain("::error::");
      }
      expect(j).not.toMatch(/claude -p[\s\S]*secrets\.GITHUB_TOKEN[\s\S]*claude -p/);
    }
  });

  it("relance partielle : un compte précédent d'une autre tentative fait refuser", () => {
    for (const [X, cas] of [
      ["b", { ok: ["success:2", "skipped:"], non: ["success:1", "success:", "failure:"] }],
      [
        "c",
        {
          ok: ["success:2 success:2", "skipped: success:2", "skipped: skipped:"],
          non: ["success:2 success:1", "success:1 skipped:", "success:22 skipped:"],
        },
      ],
    ] as const) {
      const j = jobDeplie(CREDIT, `compte-${X}`);
      expect(j.indexOf("id: meme_tentative")).toBeLessThan(j.indexOf("actions/checkout"));
      const s = scriptEtape(j, "meme_tentative");
      const code = (PRECEDENTS: string) =>
        banc().lancer(s, { PRECEDENTS, GITHUB_RUN_ATTEMPT: "2" }).code;
      for (const p of cas.ok) expect(code(p), p).toBe(0);
      for (const p of cas.non) expect(code(p), p).toBe(1);
    }
    for (const X of COMPTES)
      expect(texteJob(CREDIT, `compte-${X.toLowerCase()}`)).toContain(
        "tentative: ${{ steps.suite.outputs.tentative }}",
      );
  });

  it("verdict final : vert seulement si un compte est allé au bout", () => {
    const v = scriptEtape(jobDeplie(CREDIT, "verdict-comptes"), "verdict_comptes");
    const code = (ISSUES: string) => banc().lancer(v, { ISSUES }).code;
    expect(code("success:true success:false skipped:")).toBe(0);
    expect(code("success:false skipped: skipped:")).toBe(0);
    expect(code("success:true success:true skipped:")).toBe(1);
    expect(code("success:true failure: skipped:")).toBe(1);
    expect(code("skipped: skipped: skipped:")).toBe(1);
  });

  it("reprise : les branches du robot de ce run sont rendues au Verdict et citées au compte suivant", () => {
    const b = banc({
      "robot-email.txt": "robot-7@exemple.invalid\n",
      "branches-avant.txt": "1\trefs/heads/main\n2\trefs/heads/seo/x\n3\trefs/heads/seo/x-2\n",
    });
    const depot = path.join(b.temp, "depot");
    mkdirSync(depot);
    const git = (email: string, ...a: string[]) => {
      const r = jouer(
        [
          "-c",
          'git "$@"',
          "_",
          "-C",
          depot,
          "-c",
          "user.name=r",
          "-c",
          `user.email=${email}`,
          ...a,
        ],
        { GIT_CONFIG_GLOBAL: "/dev/null" },
      );
      expect(r.code, r.sortie).toBe(0);
    };
    git("autre@exemple.invalid", "init", "-q");
    git("autre@exemple.invalid", "commit", "-q", "--allow-empty", "-m", "a");
    git("x", "update-ref", "refs/remotes/origin/seo/x-2", "HEAD");
    git("robot-7@exemple.invalid", "commit", "-q", "--allow-empty", "-m", "b");
    git("x", "update-ref", "refs/remotes/origin/seo/x", "HEAD");
    writeFileSync(path.join(depot, ".consigne-claude.md"), "Pousse seo/x.\n");
    const i = job.indexOf("name: Reprendre la suite");
    const script = scriptEtape(`id: reprise\n${job.slice(i)}`, "reprise");
    const r = b.lancer(`cd "${depot}"\n${script}`, { DEBUT: "1760000000" });
    expect(r.code, r.sortie).toBe(0);
    expect(readFileSync(path.join(b.temp, "robot-debut.txt"), "utf8")).toBe("1760000000\n");
    expect(readFileSync(path.join(b.temp, "branches-avant.txt"), "utf8")).toBe(
      "1\trefs/heads/main\n3\trefs/heads/seo/x-2\n",
    );
    const consigne = readFileSync(path.join(depot, ".consigne-claude.md"), "utf8");
    expect(consigne).toMatch(/^Pousse seo\/x\./);
    expect(consigne).toMatch(/\n- seo\/x\n$/);
  });

  it("chaque compte sauve son travail sur SA branche", () => {
    expect(CREDIT.match(/sauvetage\/run-[^"]*\$\{COMPTE_JOB:\+-\$COMPTE_JOB\}/g)).toHaveLength(3);
    for (const X of COMPTES)
      expect(texteJob(CREDIT, `compte-${X.toLowerCase()}`)).toContain(`COMPTE_JOB: ${X}\n`);
  });
});

// RELECTURE-406, point 1 : un compte occupé ou en panne a peut-être du crédit ; le suivant peut être payé.
describe("claude-credit-api.yml : choix du compte (ancien job et un job par compte)", () => {
  /** Faux curl : une réponse par appel et par compte (« 529 », « 200 », « 400:texte », « 000 » = délai dépassé). */
  function choisir(
    job: string,
    reponses: Partial<Record<Compte, string[]>>,
    autorises = "A B C",
    demande = "A",
  ) {
    const b = banc();
    writeFileSync(
      path.join(b.temp, "bin", "curl"),
      `#!/usr/bin/env bash
while [ $# -gt 0 ]; do case "$1" in
  -D) entetes="$2"; shift ;;
  -o) corps="$2"; shift ;;
  -H) case "$2" in "x-api-key: cle-"*) X="\${2#x-api-key: cle-}" ;; esac; shift ;;
esac; shift; done
echo "$X" >> "${b.temp}/appels"
n=$(grep -c "^$X$" "${b.temp}/appels")
r="$(sed -n "\${n}p" "${b.temp}/reponses-$X")"
[ -n "$r" ] || r="$(tail -n 1 "${b.temp}/reponses-$X")"
[ "\${r%%:*}" != "000" ] || exit 28
printf 'HTTP/2 %s \\r\\nanthropic-organization-id: org\\r\\n' "\${r%%:*}" > "$entetes"
printf '%s' "\${r#*:}" > "$corps"
`,
    );
    writeFileSync(
      path.join(b.temp, "bin", "sleep"),
      `#!/usr/bin/env bash\necho "$1" >> "${b.temp}/attentes"\n`,
    );
    chmodSync(path.join(b.temp, "bin", "sleep"), 0o755);
    const env: Record<string, string> = { AUTORISES: autorises, DEMANDE: demande };
    for (const X of COMPTES) {
      env[`CLE_${X}`] = reponses[X] ? `cle-${X}` : "";
      writeFileSync(path.join(b.temp, `reponses-${X}`), (reponses[X] ?? []).join("\n") + "\n");
    }
    const r = b.lancer(scriptEtape(job, "choix"), env);
    const lire = (f: string) =>
      existsSync(path.join(b.temp, f))
        ? readFileSync(path.join(b.temp, f), "utf8").trim().split("\n")
        : [];
    return { ...r, testes: lire("appels").join(""), attentes: lire("attentes") };
  }
  const ANCIEN = jobDeplie(CREDIT, "claude");
  const CREDIT_VIDE = "400:Your credit balance is too low to access the Anthropic API.";

  it.each(["529", "500", "429", "000", "403", "400:model: not found"])(
    "A répond %s : trois essais espacés, échec, B jamais testé ni retenu",
    (code) => {
      const r = choisir(ANCIEN, { A: [code], B: ["200"], C: ["200"] });
      expect(r.code).toBe(1);
      expect(r.testes).toBe("AAA");
      expect(r.attentes).toHaveLength(2);
      expect(r.outputs).toEqual({ etat: "occupe" });
      expect(r.sortie).toContain("::error::");
    },
  );

  it("A occupé puis disponible : A est retenu", () => {
    const r = choisir(ANCIEN, { A: ["529", "200"], B: ["200"] }, "A B");
    expect(r.code).toBe(0);
    expect(r.outputs).toMatchObject({ compte: "A", valides: "A B", etat: "ok" });
  });

  it.each([
    ["crédit épuisé (400 « credit balance »)", [CREDIT_VIDE]],
    ["clé absente", undefined],
  ])("A vide, %s : B est retenu, sans attendre", (_n, a) => {
    const r = choisir(ANCIEN, { ...(a ? { A: a } : {}), B: ["200"] }, "A B");
    expect(r.code).toBe(0);
    expect(r.outputs).toMatchObject({ compte: "B", valides: "B", etat: "ok" });
    expect(r.attentes).toEqual([]);
    expect(r.sortie).not.toContain("credit balance is too low");
  });

  it("401 : un second essai avant de dire la clé vide, le suivant peut être payé", () => {
    const passager = choisir(ANCIEN, { A: ["401", "200"], B: ["200"] }, "A B");
    expect(passager.outputs).toMatchObject({ compte: "A", valides: "A B" });
    const refusee = choisir(ANCIEN, { A: ["401"], B: ["200"] }, "A B");
    expect(refusee.testes).toBe("AAB");
    expect(refusee.outputs).toMatchObject({ compte: "B", valides: "B", etat: "ok" });
    const ensuite = choisir(ANCIEN, { A: ["200"], B: ["401", "200"], C: ["200"] });
    expect(ensuite.outputs).toMatchObject({ compte: "A", valides: "A B C" });
    const puisOccupe = choisir(ANCIEN, { A: ["401", "529"], B: ["200"] }, "A B");
    expect(puisOccupe.code).toBe(1);
    expect(puisOccupe.testes).toBe("AAA");
    // « De suite » : une panne entre deux 401 remet le compte à zéro.
    const entrecoupes = choisir(ANCIEN, { A: ["401", "529", "401", "200"], B: ["200"] }, "A B");
    expect(entrecoupes.outputs).toMatchObject({ compte: "A", valides: "A B" });
    const jamais = choisir(ANCIEN, { A: ["401", "529", "401", "529"], B: ["200"] }, "A B");
    expect(jamais.outputs).toEqual({ etat: "occupe" });
    expect(jamais.testes).toBe("AAAA");
  });

  it.each(["400", "403", "429"])(
    "plafond de dépense au départ (%s) : arrêt net, message distinct",
    (code) => {
      for (const texte of PLAFONDS) {
        const r = choisir(ANCIEN, { A: [`${code}:${texte}`], B: ["200"] }, "A B");
        expect(r.code).toBe(1);
        expect(r.testes).toBe("A");
        expect(r.outputs).toEqual({ etat: "plafond" });
        expect(r.sortie).toContain("lafond de dépense atteint");
        expect(r.sortie).not.toContain(texte);
      }
      const apres = choisir(ANCIEN, { A: ["200"], B: [`${code}:${PLAFONDS[0]}`], C: ["200"] });
      expect(apres.outputs).toMatchObject({ compte: "A", valides: "A", etat: "ok" });
    },
  );

  describe("bascule en cours de route (ancien job), jouée", () => {
    const basculer = (resultat: string | null, env: Record<string, string> = {}, erreur = true) => {
      const b = banc({
        "f.json": JSON.stringify([{ type: "result", is_error: erreur, result: resultat }]),
      });
      return b.lancer(scriptEtape(ANCIEN, "bascule"), {
        FICHIER: resultat === null ? "" : path.join(b.temp, "f.json"),
        COMPTE: "A",
        AUTORISES: "A B C",
        VALIDES: "A B C",
        CLE_A_PRESENTE: "true",
        CLE_B_PRESENTE: "true",
        CLE_C_PRESENTE: "true",
        ...env,
      });
    };
    const EPUISE = "Credit balance is too low";

    it("crédit épuisé : le compte suivant qui a répondu 200, et lui seul", () => {
      expect(basculer(EPUISE).outputs).toEqual({ suivant: "B" });
      expect(basculer(EPUISE, { VALIDES: "A C" }).outputs).toEqual({ suivant: "C" });
      expect(basculer(EPUISE, { VALIDES: "", CLE_B_PRESENTE: "false" }).outputs).toEqual({
        suivant: "C",
      });
    });

    it("aucun suivant utilisable : le message ne dit pas que les clés manquent", () => {
      const r = basculer(EPUISE, { VALIDES: "A" });
      expect(r.outputs).toEqual({ suivant: "" });
      expect(r.sortie).toContain("::error::");
      expect(r.sortie).not.toMatch(/aucune autre clé/);
    });

    it.each(PLAFONDS)("plafond (« %s ») : arrêt, message distinct", (t) => {
      const r = basculer(t);
      expect(r.outputs).toEqual({ suivant: "" });
      expect(r.sortie).toContain("Plafond de dépense atteint");
    });

    it.each(PANNES)("« %s » en cours de route : pas de bascule", (t) => {
      expect(basculer(t).outputs).toEqual({ suivant: "" });
    });

    it("travail réussi qui PARLE de crédit, ou aucun résultat : pas de bascule", () => {
      expect(basculer(EPUISE, {}, false).outputs).toEqual({ suivant: "" });
      expect(basculer(null).outputs).toEqual({ suivant: "" });
    });
  });

  it("A vide, B occupé : C n'est pas pris à la place de B", () => {
    const r = choisir(ANCIEN, { A: ["401"], B: ["529"], C: ["200"] });
    expect(r.code).toBe(1);
    expect(r.testes).toBe("AABBB");
  });

  it("A disponible, B occupé : la bascule en cours de route ne saute pas B pour C", () => {
    const r = choisir(ANCIEN, { A: ["200"], B: ["529"], C: ["200"] });
    expect(r.outputs).toMatchObject({ compte: "A", valides: "A", etat: "ok" });
    expect(r.testes).toBe("AB");
  });

  it("tous vides : le compte demandé reste le repli, comme avant", () => {
    const r = choisir(ANCIEN, { A: ["401"], B: [CREDIT_VIDE] }, "A B", "B");
    expect(r.code).toBe(0);
    expect(r.outputs).toMatchObject({ compte: "B", valides: "", etat: "vide" });
  });

  it("un job par compte : A en 529 échoue, et l'échec de A n'ouvre ni B ni C", () => {
    const r = choisir(jobDeplie(CREDIT, "compte-a"), { A: ["529"] }, "A");
    expect(r.code).toBe(1);
    const sorts = { A: "panne", B: "fini", C: "fini" } as const;
    expect(chaine(CREDIT, "CREDIT_API_JOB_PAR_COMPTE", "A B C", sorts).lances).toBe("A");
    expect(choisir(jobDeplie(CREDIT, "compte-a"), { A: ["401"] }, "A").outputs).toMatchObject({
      etat: "vide",
      valides: "",
    });
  });
});
