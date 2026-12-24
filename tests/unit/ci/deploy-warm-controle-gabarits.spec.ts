/**
 * Job `warm` de `deploy-coolify.yml` : contrôle par gabarit après mise en ligne (P-obs-2).
 * Éteint sans la variable de dépôt CONTROLE_MISE_EN_LIGNE_ENABLED ; ne bloque ni n'annule jamais une
 * mise en ligne. Le script de l'étape est EXÉCUTÉ avec de faux `curl` et `node`.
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
import { afterEach, beforeEach, describe, expect, it } from "vitest";

const WF = readFileSync(
  path.join(process.cwd(), ".github", "workflows", "deploy-coolify.yml"),
  "utf8",
);
const WARM = WF.slice(WF.indexOf("\n  warm:"), WF.indexOf("\n  notify:"));
const ALLUME = "vars.CONTROLE_MISE_EN_LIGNE_ENABLED == 'true'";
const RELIRE = "Relevé par gabarit du déploiement précédent";
const CONTROLER = "Contrôle par gabarit après mise en ligne";
const GARDER = "Garder le relevé par gabarit";

function etape(nom: string): string {
  const debut = WARM.indexOf(`      - name: ${nom}\n`);
  expect(debut, `étape « ${nom} » absente du job warm`).toBeGreaterThan(-1);
  const reste = WARM.slice(debut + 8);
  const fin = reste.search(/\n {6}(- name:|#)/);
  return reste.slice(0, fin === -1 ? undefined : fin);
}

describe("deploy-coolify.yml, job warm : contrôle par gabarit", () => {
  it.each([RELIRE, CONTROLER, GARDER])("« %s » : éteinte par défaut, jamais bloquante", (nom) => {
    const e = etape(nom);
    expect(e).toMatch(/\n {8}if: /);
    expect(e).toContain(ALLUME);
    expect(e).toContain("!cancelled()");
    expect(e).toMatch(/\n {8}continue-on-error: true\n/);
    expect(e).toMatch(/\n {8}timeout-minutes: \d+\n/);
  });

  it("aucun job ne dépend de warm : son sort ne touche pas la mise en ligne", () => {
    const besoins = WF.match(/^ {4}needs:.*$/gm) ?? [];
    expect(besoins.length).toBeGreaterThan(5);
    for (const b of besoins) expect(b).not.toMatch(/\bwarm\b/);
  });

  it("passe après les étapes existantes, avant le verdict des listes", () => {
    const rang = (t: string) => WARM.indexOf(`      - name: ${t}\n`);
    expect(rang(RELIRE)).toBeGreaterThan(rang("Alerte du contrôle services × villes"));
    expect(rang(CONTROLER)).toBeGreaterThan(rang(RELIRE));
    expect(rang(GARDER)).toBeGreaterThan(rang(CONTROLER));
    expect(rang("Echec si listes vides")).toBeGreaterThan(rang(GARDER));
  });

  it("allumé, le job a le temps du contrôle ; éteint, son délai reste de 20 min", () => {
    expect(WARM).toContain(`timeout-minutes: \${{ ${ALLUME} && 34 || 20 }}`);
  });

  it("relit et garde le même fichier, sous une clé propre à chaque passage", () => {
    const [lire, garder] = [etape(RELIRE), etape(GARDER)];
    const chemin = (e: string) => /\n {10}path: (.+)/.exec(e)?.[1];
    expect(chemin(lire)).toBe("controle-gabarits.json");
    expect(chemin(garder)).toBe(chemin(lire));
    expect(lire).toContain("actions/cache/restore@");
    expect(garder).toContain("actions/cache/save@");
    expect(lire).toMatch(/restore-keys: controle-gabarits-\n/);
    const cle = "key: controle-gabarits-${{ github.run_id }}-${{ github.run_attempt }}";
    expect(lire).toContain(cle);
    expect(garder).toContain(cle);
    expect(garder).toContain("steps.controle-gabarits.outputs.releve == 'oui'");
  });
});

describe("le script de l'étape, exécuté", () => {
  let dossier: string;
  beforeEach(() => {
    dossier = mkdtempSync(path.join(tmpdir(), "warm-gabarits-"));
    mkdirSync(path.join(dossier, "bin"));
  });
  afterEach(() => rmSync(dossier, { recursive: true, force: true }));

  function jouer({ curl = "exit 0", node = "exit 0", pages = "https://axion-ia.com/fr\n" } = {}) {
    for (const [nom, corps] of Object.entries({ curl, node })) {
      const f = path.join(dossier, "bin", nom);
      writeFileSync(f, `#!/bin/bash\n${corps}\n`);
      chmodSync(f, 0o755);
    }
    if (pages) writeFileSync(path.join(dossier, "warm-pages.txt"), pages);
    const run = etape(CONTROLER)
      .split("        run: |\n")[1]!
      .replace(/^ {10}/gm, "");
    const sortie = path.join(dossier, "sortie-github");
    writeFileSync(sortie, "");
    const r = spawnSync("bash", ["-e", "-c", run], {
      cwd: dossier,
      encoding: "utf8",
      env: {
        NODE_ENV: "test",
        PATH: `${path.join(dossier, "bin")}:${process.env["PATH"]}`,
        RUNNER_TEMP: dossier,
        GITHUB_OUTPUT: sortie,
        GITHUB_SHA: "a".repeat(40),
        GITHUB_REPOSITORY: "org/depot",
        REVALIDATE_SECRET: "secret-factice",
      },
    });
    return { code: r.status, journal: r.stdout + r.stderr, sortie: readFileSync(sortie, "utf8") };
  }

  const ECRIRE = 'echo "$@" > args.txt; echo "{}" > controle-gabarits.json';

  it("compare au relevé précédent, écrit le nouveau, sans secret au journal", () => {
    writeFileSync(path.join(dossier, "controle-gabarits.json"), '{"sha":"avant"}');
    const r = jouer({ node: ECRIRE });
    expect(r.code).toBe(0);
    expect(r.sortie).toContain("releve=oui");
    expect(r.journal).not.toContain("secret-factice");
    const args = readFileSync(path.join(dossier, "args.txt"), "utf8");
    expect(args).toContain("--sortie controle-gabarits.json");
    expect(args).toContain(`--urls ${dossier}/warm-pages.txt`);
    const avant = /--precedent (\S+)/.exec(args)![1]!;
    expect(readFileSync(path.join(dossier, avant), "utf8")).toContain("avant");
  });

  it("script introuvable, contrôle en échec, liste absente : avertit, sort en 0, ne garde rien", () => {
    writeFileSync(path.join(dossier, "controle-gabarits.json"), '{"sha":"avant"}');
    for (const cas of [{ curl: "exit 22" }, { node: "exit 1" }]) {
      const r = jouer(cas);
      expect(r.code).toBe(0);
      expect(r.journal).toContain("::warning::");
      expect(r.sortie).not.toContain("releve=oui");
    }
    rmSync(path.join(dossier, "warm-pages.txt"));
    const r = jouer({ pages: "", node: ECRIRE });
    expect(r.code).toBe(0);
    expect(r.journal).toContain("indisponible");
    expect(r.sortie).not.toContain("releve=oui");
    expect(existsSync(path.join(dossier, "args.txt"))).toBe(false);
  });
});
