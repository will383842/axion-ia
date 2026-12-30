// @vitest-environment node
/**
 * La clé stable des Server Actions ne reste pas dans l'image publiée
 * (`scripts/ci/retirer-cle-actions.mjs`), et le conteneur refuse de démarrer si
 * ni l'image ni le serveur ne la fournissent bien formée (`scripts/docker-entrypoint.sh`).
 */
import { spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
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
import { dirname, join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

const VARIABLE = "NEXT_SERVER_ACTIONS_ENCRYPTION_KEY";
const SCRIPT = join(process.cwd(), "scripts/ci/retirer-cle-actions.mjs");
const ENTRYPOINT = join(process.cwd(), "scripts/docker-entrypoint.sh");
/** Valeur factice, propre à ce test. */
const FACTICE = Buffer.from("valeur-factice-pour-les-tests-00").toString("base64");

let racine: string;
beforeEach(() => {
  racine = mkdtempSync(join(tmpdir(), "cle-actions-"));
});
afterEach(() => {
  rmSync(racine, { recursive: true, force: true });
});

function ecrire(chemin: string, contenu: string) {
  mkdirSync(dirname(join(racine, chemin)), { recursive: true });
  writeFileSync(join(racine, chemin), contenu);
}
const lire = (chemin: string) => readFileSync(join(racine, chemin), "utf8");

/** Environnement sans la variable, sauf si le test la donne. */
function env(ajouts: Record<string, string> = {}): NodeJS.ProcessEnv {
  const base = { ...process.env };
  delete base[VARIABLE];
  return { ...base, ...ajouts };
}

describe("retirer-cle-actions.mjs", () => {
  const COPIES = [".next/server", ".next/standalone/.next/server"];

  function fauxBuild() {
    for (const copie of COPIES) {
      ecrire(
        `${copie}/server-reference-manifest.json`,
        JSON.stringify({ node: { a: {} }, edge: {}, encryptionKey: FACTICE }),
      );
      ecrire(
        `${copie}/server-reference-manifest.js`,
        `self.__RSC_SERVER_MANIFEST=${JSON.stringify(JSON.stringify({ encryptionKey: FACTICE }))}`,
      );
      const entree = { env: { [VARIABLE]: FACTICE, __NEXT_BUILD_ID: "b" } };
      ecrire(
        `${copie}/middleware-manifest.json`,
        JSON.stringify({ functions: { "/x": entree }, middleware: { "/": entree } }),
      );
    }
    ecrire(".next/cache/.rscinfo", JSON.stringify({ "encryption.key": FACTICE }));
    ecrire(".next/standalone/.next/cache/.rscinfo", JSON.stringify({ "encryption.key": FACTICE }));
    ecrire(".next/cache/webpack/server-production/index.pack", FACTICE);
  }

  const lancer = (ajouts?: Record<string, string>) =>
    spawnSync(process.execPath, [SCRIPT, join(racine, ".next")], {
      encoding: "utf8",
      env: env(ajouts),
    });

  it("clé fournie : retirée partout, copie standalone comprise", () => {
    fauxBuild();
    const r = lancer({ [VARIABLE]: FACTICE });
    expect(r.status, r.stderr).toBe(0);
    for (const copie of COPIES) {
      const manifeste = JSON.parse(lire(`${copie}/server-reference-manifest.json`));
      expect(manifeste).toEqual({ node: { a: {} }, edge: {}, encryptionKey: "" });
      expect(lire(`${copie}/server-reference-manifest.js`)).not.toContain(FACTICE);
      const middleware = JSON.parse(lire(`${copie}/middleware-manifest.json`));
      // Supprimée, pas vidée : une valeur vide passerait devant celle du serveur.
      expect(middleware.functions["/x"].env).toEqual({ __NEXT_BUILD_ID: "b" });
      expect(middleware.middleware["/"].env).toEqual({ __NEXT_BUILD_ID: "b" });
    }
    expect(existsSync(join(racine, ".next/cache"))).toBe(false);
    expect(existsSync(join(racine, ".next/standalone/.next/cache/.rscinfo"))).toBe(false);
    expect(r.stdout + r.stderr).not.toContain(FACTICE);
  });

  it("clé non fournie : rien ne change, et le script le dit", () => {
    fauxBuild();
    const avant = lire(".next/server/server-reference-manifest.json");
    const r = lancer();
    expect(r.status).toBe(0);
    expect(r.stdout).toContain("non fournie");
    expect(lire(".next/server/server-reference-manifest.json")).toBe(avant);
    expect(existsSync(join(racine, ".next/cache/.rscinfo"))).toBe(true);
  });

  it("clé restée dans un autre fichier : échec qui donne le chemin, jamais la valeur", () => {
    fauxBuild();
    ecrire(".next/standalone/.next/server/chunks/1.js", `const k="${FACTICE}";`);
    const r = lancer({ [VARIABLE]: FACTICE });
    expect(r.status).toBe(1);
    expect(r.stderr).toContain(join("chunks", "1.js"));
    expect(r.stdout + r.stderr).not.toContain(FACTICE);
  });

  it("aucun manifeste trouvé : échec", () => {
    ecrire(".next/BUILD_ID", "b");
    expect(lancer({ [VARIABLE]: FACTICE }).status).toBe(1);
  });
});

describe("docker-entrypoint.sh", () => {
  /**
   * Lance l'entrypoint avec de faux `node` et `npx` : le site n'est pas démarré.
   * Seul `node server.js` est faux ; le contrôle de la variable passe au vrai `node`.
   */
  function demarrer(champ: string, ajouts: Record<string, string> = {}) {
    ecrire(
      ".next/server/server-reference-manifest.json",
      JSON.stringify({ node: {}, edge: {}, encryptionKey: champ }),
    );
    const faux = (commande: string) => `echo "FAUX ${commande} $*"`;
    ecrire(
      "bin/node",
      `#!/bin/sh\nif [ "$1" = server.js ]; then ${faux("node")}; else exec "${process.execPath}" "$@"; fi\n`,
    );
    ecrire("bin/npx", `#!/bin/sh\n${faux("npx")}\n`);
    for (const commande of ["node", "npx"]) chmodSync(join(racine, "bin", commande), 0o755);
    return spawnSync("sh", [ENTRYPOINT], {
      cwd: racine,
      encoding: "utf8",
      env: env({
        PATH: `${join(racine, "bin")}:${process.env.PATH}`,
        SKIP_MIGRATE: "1",
        ...ajouts,
      }),
    });
  }

  it.each([
    ["absente", {}],
    ["vide", { [VARIABLE]: "" }],
  ])("champ vide et variable %s : refus de démarrer", (_cas, ajouts) => {
    const r = demarrer("", ajouts);
    expect(r.status).toBe(1);
    expect(r.stdout).toContain(`${VARIABLE} est absente ou vide`);
    expect(r.stdout).not.toContain("FAUX node server.js");
  });

  it("champ vide et variable présente : démarrage normal, sans afficher la valeur", () => {
    const r = demarrer("", { [VARIABLE]: FACTICE });
    expect(r.status).toBe(0);
    expect(r.stdout).toContain("FAUX node server.js");
    expect(r.stdout + r.stderr).not.toContain(FACTICE);
  });

  const hasard = (octets: number) => randomBytes(octets).toString("base64");

  it.each([
    ["trop courte", () => hasard(16)],
    ["trop longue", () => hasard(48)],
    ["31 octets", () => hasard(31)],
    ["33 octets", () => hasard(33)],
    ["en hexadécimal", () => randomBytes(32).toString("hex")],
    ["entre guillemets doubles", () => `"${hasard(32)}"`],
    ["entre guillemets simples", () => `'${hasard(32)}'`],
    ["précédée d'un espace", () => ` ${hasard(32)}`],
    ["suivie d'un espace", () => `${hasard(32)} `],
    ["suivie d'un retour à la ligne", () => `${hasard(32)}\n`],
  ])("champ vide et variable %s : refus, sans afficher la valeur", (_cas, fabriquer) => {
    const valeur = fabriquer();
    const r = demarrer("", { [VARIABLE]: valeur });
    expect(r.status).toBe(1);
    expect(r.stdout).toContain(`${VARIABLE} est mal formée`);
    expect(r.stdout).not.toContain("FAUX node server.js");
    expect(r.stdout + r.stderr).not.toContain(valeur.trim().replace(/^["']|["']$/g, ""));
  });

  it("champ vide et 32 octets au hasard : démarrage normal", () => {
    const r = demarrer("", { [VARIABLE]: hasard(32) });
    expect(r.status).toBe(0);
    expect(r.stdout).toContain("FAUX node server.js");
  });

  it("champ rempli dans l'image et variable mal formée : démarrage comme avant", () => {
    const r = demarrer(FACTICE, { [VARIABLE]: "mal-formee" });
    expect(r.status).toBe(0);
    expect(r.stdout).toContain("FAUX node server.js");
  });

  it("champ rempli dans l'image et variable absente : démarrage normal", () => {
    const r = demarrer(FACTICE);
    expect(r.status).toBe(0);
    expect(r.stdout).toContain("FAUX node server.js");
  });
});

describe("Dockerfile", () => {
  it("retire la clé dans le même RUN que la construction", () => {
    const instructions = readFileSync(join(process.cwd(), "Dockerfile"), "utf8")
      .split("\n")
      .filter((ligne) => !ligne.trim().startsWith("#"))
      .join("\n")
      .replace(/\\\n/g, " ")
      .split("\n");
    const construction = instructions.filter((l) => /^RUN\b.*\bpnpm build\b/.test(l));
    expect(construction).toHaveLength(1);
    expect(construction[0]).toMatch(
      /pnpm build\b.*&&\s+NEXT_SERVER_ACTIONS_ENCRYPTION_KEY="\$\(cat \/run\/secrets\/server_actions_key.*node scripts\/ci\/retirer-cle-actions\.mjs \.next/,
    );
  });
});
