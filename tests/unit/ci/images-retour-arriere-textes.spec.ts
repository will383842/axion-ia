// @vitest-environment node
//
// Retour arrière des textes d'images depuis GitHub Actions (IMAGES-65, défauts 1 et 3).
// Les blocs `run:` du workflow sont joués pour de vrai, avec de faux `gh`, `ssh` et `scp`.

import { execFileSync, spawnSync } from "node:child_process";
import {
  chmodSync,
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, join } from "node:path";

import { afterEach, describe, expect, it } from "vitest";

const RACINE = process.cwd();
const y = readFileSync(join(RACINE, ".github/workflows/image-bank-seed.yml"), "utf8");
// Pas de lecteur YAML dans le dépôt : les étapes sont découpées sur leur « - name: ».
const etapes = y.split(/\n {6}- name: /).slice(1);
const etape = (debut: string) => {
  const trouvees = etapes.filter((e) => e.startsWith(debut));
  expect(trouvees, debut).toHaveLength(1);
  return trouvees[0]!;
};
const condition = (e: string) => /^ {8}if: (.+)$/m.exec(e)?.[1] ?? "";
/** Le script d'une étape, sans son retrait. */
function script(e: string) {
  const [, bloc] = /\n {8}run: \|\n((?: {10}.*(?:\n|$)|\n)+)/.exec(e)!;
  return bloc!.replace(/^ {10}/gm, "");
}

const CONTROLE = etape("Retour arrière · contrôler");
const RETABLIR = etape("Retour arrière · rétablir");
const SAUVEGARDE = etape("Sauvegarde des valeurs");
const RESUME = etape("Fiches sautées");

const dossiers: string[] = [];
afterEach(() => {
  for (const d of dossiers.splice(0)) rmSync(d, { recursive: true, force: true });
});

const RUN_VALIDE = {
  path: ".github/workflows/image-bank-seed.yml",
  event: "workflow_dispatch",
  head_branch: "main",
  actor: { login: "moi" },
  triggering_actor: { login: "moi" },
  head_repository: { full_name: "moi/depot" },
};

/** Joue une étape dans un dossier neuf ; `appels` : chaque commande gh, ssh ou scp lancée. */
function jouer(
  e: string,
  env: Record<string, string>,
  { run = RUN_VALIDE as object, contenu = '{"fiches":[{}]}', sortieSsh = 0 } = {},
) {
  const d = mkdtempSync(join(tmpdir(), "retour-arriere-"));
  dossiers.push(d);
  cpSync(join(RACINE, "scripts/image-bank"), join(d, "scripts/image-bank"), { recursive: true });
  mkdirSync(join(d, "bin"));
  writeFileSync(join(d, "run.json"), JSON.stringify(run));
  writeFileSync(join(d, "contenu.json"), contenu);
  const commandes = {
    gh: `if [ "$1" = api ]; then cat "$FAUX/run.json"; else
      mkdir -p retour-arriere && cp "$FAUX/contenu.json" retour-arriere/sauvegarde-maj-textes-lots.json; fi`,
    ssh: `echo "  ✋ une-fiche (retouchée à la main depuis, sautée)"; exit ${sortieSsh}`,
    // Du serveur vers le runner : dépose la sauvegarde ; dans l'autre sens, rien.
    scp: `for DEST; do :; done
      case "$DEST" in root@*) ;; *) cp "$FAUX/contenu.json" "$DEST" ;; esac`,
  };
  for (const [nom, corps] of Object.entries(commandes)) {
    const f = join(d, "bin", nom);
    writeFileSync(f, `#!/bin/bash\necho "${nom} $*" >> "$FAUX/appels.txt"\n${corps}\n`);
    chmodSync(f, 0o755);
  }
  const r = spawnSync("bash", ["-c", script(e)], {
    cwd: d,
    encoding: "utf8",
    env: {
      ...process.env,
      PATH: `${join(d, "bin")}${delimiter}${process.env.PATH}`,
      FAUX: d,
      RUNNER_TEMP: d,
      GITHUB_OUTPUT: join(d, "sorties.txt"),
      GITHUB_REPOSITORY: "moi/depot",
      GITHUB_REPOSITORY_OWNER: "moi",
      ...env,
    },
  });
  const lire = (f: string) => (existsSync(join(d, f)) ? readFileSync(join(d, f), "utf8") : "");
  return {
    code: r.status,
    sortie: r.stdout + r.stderr,
    appels: lire("appels.txt"),
    journal: lire("journal-semis.txt"),
    sorties: lire("sorties.txt"),
    intrus: existsSync(join(d, "INTRUS")),
  };
}

describe("retour arrière : la demande est contrôlée avant de toucher au serveur", () => {
  const PORTEE = "maj-textes-lots";

  it("un run valide : sa sauvegarde est téléchargée", () => {
    const r = jouer(CONTROLE, { RUN: "51092193562", PORTEE });
    expect(r.sortie).toBe("");
    expect(r.code).toBe(0);
    expect(r.appels).toContain(
      "gh run download 51092193562 -R moi/depot -n sauvegarde-maj-textes-lots",
    );
  });

  it.each([
    "abc",
    "12a",
    "0",
    "-1",
    " ",
    "1 2",
    "12\n34",
    "$(touch INTRUS)",
    '1"; touch INTRUS; "',
  ])("numéro « %s » : refusé, rien n'est appelé", (RUN) => {
    const r = jouer(CONTROLE, { RUN, PORTEE });
    expect(r.code).toBe(1);
    expect(r.sortie).toContain("::error::retablir_run");
    expect(r.appels).toBe("");
    expect(r.intrus).toBe(false);
  });

  it.each(["nouvelles-seulement", "toutes", "corriger-dimensions"])(
    "portée « %s » : refusée, rien n'est appelé",
    (portee) => {
      const r = jouer(CONTROLE, { RUN: "12", PORTEE: portee });
      expect(r.code).toBe(1);
      expect(r.appels).toBe("");
    },
  );

  it.each([
    ["un autre workflow", { path: ".github/workflows/galerie-reecriture.yml" }],
    ["une autre branche", { head_branch: "essai" }],
    ["un autre dépôt", { head_repository: { full_name: "tiers/depot" } }],
  ])("run source venu d'%s : refusé avant tout téléchargement", (_nom, faux) => {
    const r = jouer(CONTROLE, { RUN: "12", PORTEE }, { run: { ...RUN_VALIDE, ...faux } });
    expect(r.code).not.toBe(0);
    expect(r.appels).not.toContain("download");
  });

  it.each(["", "{}", '{"fiches":[]}'])("sauvegarde « %s », sans fiche : refusée", (contenu) => {
    const r = jouer(CONTROLE, { RUN: "12", PORTEE }, { contenu });
    expect(r.code).toBe(1);
    expect(r.sortie).toContain("::error::Sauvegarde vide ou illisible");
  });

  it("le contrôle passe avant la connexion au serveur", () => {
    expect(etapes.indexOf(CONTROLE)).toBeLessThan(etapes.indexOf(etape("Setup SSH")));
  });
});

describe("run relancé après une coupure : la bonne sauvegarde n'est pas masquée", () => {
  it.each([
    ['{"fiches":[]}', "0"],
    ['{"fiches":[{},{}]}', "2"],
  ])("sauvegarde %s : %s fiche(s) annoncée(s)", (contenu, fiches) => {
    const r = jouer(SAUVEGARDE, { CONTAINER: "site" }, { contenu });
    expect(r.code).toBe(0);
    expect(r.sorties).toBe(`fiches=${fiches}\n`);
  });

  it("sauvegarde illisible : l'étape échoue, donc rien n'est écrit en base", () => {
    expect(jouer(SAUVEGARDE, { CONTAINER: "site" }, { contenu: "" }).code).not.toBe(0);
  });

  it("une sauvegarde vide n'est jamais publiée", () => {
    expect(SAUVEGARDE).toMatch(/^ {8}id: sauvegarde_textes$/m);
    expect(condition(etape("Publier la sauvegarde"))).toBe(
      `${condition(SAUVEGARDE)} && steps.sauvegarde_textes.outputs.fiches != '0'`,
    );
  });
});

describe("retour arrière : l'étape qui rétablit", () => {
  const env = { CONTAINER: "site", FICHIER: "retablir-textes-1-1.json" };

  it("à blanc par défaut : seul dry_run=false retire --a-blanc", () => {
    expect(RETABLIR).toContain("A_BLANC: ${{ inputs.dry_run != 'false' && '--a-blanc' || '' }}");
    expect(y).toMatch(/\n {6}dry_run:\n(?: {8}.*\n)*? {8}default: "true"\n/);
    expect(y).toMatch(/\n {6}retablir_run:\n(?: {8}.*\n)*? {8}default: ""\n/);
  });

  it("copie la sauvegarde puis lance --retablir, avec ou sans --a-blanc", () => {
    const essai = jouer(RETABLIR, { ...env, A_BLANC: "--a-blanc" });
    expect(essai.code).toBe(0);
    const commande = "--portee=maj-textes-lots --retablir=/tmp/retablir-textes-1-1.json";
    expect(essai.appels).toContain(`${commande} --a-blanc`);
    expect(essai.appels.indexOf("docker cp")).toBeLessThan(essai.appels.indexOf(commande));
    expect(essai.journal).toContain("✋ une-fiche");
    const vrai = jouer(RETABLIR, { ...env, A_BLANC: "" });
    expect(vrai.appels).toContain(commande);
    expect(vrai.appels).not.toContain("--a-blanc");
  });

  it("un échec du script fait échouer l'étape, malgré le journal recopié", () => {
    expect(jouer(RETABLIR, { ...env, A_BLANC: "" }, { sortieSsh: 1 }).code).not.toBe(0);
  });

  it("un retour arrière ne lance ni la mise à jour ni sa sauvegarde", () => {
    for (const nom of ["Sauvegarde des valeurs", "Publier la sauvegarde", "Exécuter le semis"]) {
      expect(condition(etape(nom)), nom).toContain("&& inputs.retablir_run == ''");
    }
    for (const e of [CONTROLE, RETABLIR]) expect(condition(e)).toBe("inputs.retablir_run != ''");
  });

  it("aucune saisie n'est écrite dans un script : elles passent toutes par env", () => {
    const scripts = etapes.filter((e) => /\n {8}run: \|/.test(e)).map(script);
    expect(scripts.length).toBeGreaterThan(10);
    expect(scripts.filter((s) => s.includes("${{"))).toEqual([]);
  });
});

describe("fiches sautées : visibles sans faire échouer le run", () => {
  /** Lance le vrai script sur un journal. */
  function resumer(journal: string | null) {
    const d = mkdtempSync(join(tmpdir(), "resume-"));
    dossiers.push(d);
    if (journal !== null) writeFileSync(join(d, "j.txt"), journal);
    const sortie = execFileSync(
      process.execPath,
      [join(RACINE, "scripts/image-bank/resumer-sautees.mjs"), join(d, "j.txt")],
      { encoding: "utf8", env: { ...process.env, GITHUB_STEP_SUMMARY: join(d, "resume.md") } },
    );
    const f = join(d, "resume.md");
    return { sortie, resume: existsSync(f) ? readFileSync(f, "utf8") : "" };
  }
  const BILAN = "── Avant : 1 fiche(s) à mettre à jour sur 5 ──";

  it("un avertissement par motif, et chaque fiche dans le résumé", () => {
    const { sortie, resume } = resumer(
      [
        "  ✋ [formation] fiche-a (retouchée à la main, sautée : faq)",
        "  ✋ [formation] fiche-b (retouchée à la main, sautée : alt)",
        "  ∅ [formation] fiche-c (cachée : ignorée)",
        "  … [formation] fiche-d (absente en base : rien créé)",
        "  ~ [formation] fiche-e",
        '      alt : "✋ avant" → "après"',
        BILAN,
      ].join("\n"),
    );
    expect(sortie.match(/^::warning title=Fiches sautées::/gm)).toHaveLength(3);
    expect(sortie).toContain("2 fiche(s) retouchée(s) à la main");
    for (const f of ["fiche-a", "fiche-b", "fiche-c", "fiche-d"]) expect(resume).toContain(f);
    expect(resume).not.toContain("fiche-e");
    expect(resume).toContain("1 fiche(s) à mettre à jour sur 5");
  });

  it("aucune fiche sautée : aucun avertissement, et le résumé le dit", () => {
    const { sortie, resume } = resumer(BILAN);
    expect(sortie).toBe("");
    expect(resume).toContain("Aucune fiche sautée.");
  });

  it("semis arrêté avant son bilan, ou sans journal : sortie 0, rien d'affirmé", () => {
    expect(resumer("REFUS").resume).toBe("");
    expect(resumer(null).resume).toBe("");
  });

  it("l'étape suit le semis et le retour arrière, même en échec, sans changer le verdict", () => {
    expect(etapes.indexOf(RESUME)).toBeGreaterThan(etapes.indexOf(RETABLIR));
    expect(condition(RESUME)).toBe("always() && inputs.portee == 'maj-textes-lots'");
    expect(RESUME).toContain("continue-on-error: true");
    for (const e of [etape("Exécuter le semis"), RETABLIR]) {
      expect(e).toContain('| tee "$RUNNER_TEMP/journal-semis.txt"');
      expect(script(e)).toMatch(/^set -euo pipefail$/m);
    }
    expect(RESUME).toContain('resumer-sautees.mjs "$RUNNER_TEMP/journal-semis.txt"');
  });
});
