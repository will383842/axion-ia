// « Origine Cloudflare » : le fichier de règle versionné, le script du serveur (joué contre un faux docker et un
// dossier jetable) et le contrôle d'après pose (joué contre un faux curl).
import { spawnSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createHash } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { CLOUDFLARE_RANGES } from "@/lib/client-ip-core";

import { codeYaml } from "./lire-un-workflow";

const REGLE = "scripts/vps/origine-cloudflare.yaml";
const PRIVES = [
  "127.0.0.0/8",
  "10.0.0.0/8",
  "172.16.0.0/12",
  "192.168.0.0/16",
  "::1/128",
  "fc00::/7",
];
const regle = () => readFileSync(REGLE, "utf8");
const workflow = () => codeYaml(".github/workflows/origine-cloudflare.yml");

describe("fichier de règle", () => {
  it("🔴 mêmes plages Cloudflare que client-ip-core.ts, plus les réseaux privés, rien d'autre", () => {
    const plages = [...regle().matchAll(/ClientIP\(`([^`]+)`\)/g)].map((m) => m[1]!);
    expect(new Set(plages).size).toBe(plages.length);
    expect([...plages].sort()).toEqual([...CLOUDFLARE_RANGES, ...PRIVES].sort());
  });
  it("un seul domaine, HTTPS seulement, priorité 1000, refus par défaut", () => {
    const code = regle().replace(/^\s*#.*$/gm, "");
    expect([...code.matchAll(/Host\(`([^`]+)`\)/g)].map((m) => m[1])).toEqual([
      "coolify.axion-ia.com",
    ]);
    expect(code).toMatch(/entryPoints:\n\s+- https\n\s+priority: 1000\n/);
    expect(code.match(/entryPoints:/g)).toHaveLength(1);
    expect(code).not.toMatch(/- http\n|certResolver|certificates|tls:\n/);
    expect(code).toMatch(/&& !\(\n/);
    // Vu dans un vrai Traefik : un saut de ligne gardé par le YAML devant « ) » rend la règle invalide, donc inactive.
    const lignes = code
      .split("rule: >-\n")[1]!
      .split("      middlewares:")[0]!
      .trimEnd()
      .split("\n");
    expect(lignes.every((l) => /^ {8}\S/.test(l) && !/^\s*\)/.test(l))).toBe(true);
    expect(lignes.at(-1)).toMatch(/`\)\)$/);
  });
});

let bac = "";
const DOSSIER = "data/coolify/proxy/dynamic";
const cible = () => join(bac, DOSSIER, "origine-cloudflare.yaml");
beforeEach(() => {
  bac = mkdtempSync(join(tmpdir(), "origine-cf-"));
  mkdirSync(join(bac, "bin"));
  mkdirSync(join(bac, DOSSIER), { recursive: true });
  mkdirSync(join(bac, "run"));
  writeFileSync(join(bac, DOSSIER, "autre.yaml"), "http: {}\n");
  writeFileSync(
    join(bac, "bin/docker"),
    `#!/usr/bin/env bash
echo "$*" >> "$BAC/appels"
case "$1" in
  ps) echo un ;;
  exec) echo "Version: \${VERSION:-3.6.1}" ;;
  inspect) case "$*" in
    *Mounts*) echo "\${MONTAGE:-/data/coolify/proxy|/traefik}" ;;
    *Labels*) echo 'traefik.http.routers.a.rule=Host(\`axion-ia.com\`) || Host(\`www.axion-ia.com\`)'; echo 'x=Host(\`coolify.axion-ia.com\`)'; echo 'x=HostRegexp(\`.*\`)' ;;
    *) printf '%s\\n' --entrypoints.http.address=:80 --entrypoints.https.address=:443 --providers.file.directory=/traefik/dynamic "\${WATCH:---providers.file.watch=true}" ;;
  esac ;;
esac
`,
    { mode: 0o755 },
  );
});
afterEach(() => rmSync(bac, { recursive: true, force: true }));

function serveur(args: string[], env: Record<string, string> = {}) {
  const code = ["scripts/vps/traefik-lecture.sh", "scripts/vps/origine-cloudflare.sh"]
    .map((f) => readFileSync(f, "utf8"))
    .join("\n");
  const r = spawnSync("bash", ["-s", "--", ...args], {
    input: code,
    encoding: "utf8",
    env: {
      PATH: `${bac}/bin:${process.env["PATH"]}`,
      BAC: bac,
      RACINE_ESSAI: bac,
      DELAI_SECOURS: "60",
      ...env,
    } as never,
  });
  return { code: r.status, sortie: r.stdout + r.stderr };
}
const contenu = (t = regle()) => [
  createHash("sha256").update(t).digest("hex"),
  Buffer.from(t).toString("base64"),
];
const poser = (jeton = "1-1", env = {}) => serveur(["poser", jeton, ...contenu()], env);

describe("script du serveur", () => {
  it("pose un seul fichier, identique à celui du dépôt ; « confirmer » le garde", () => {
    expect(poser()).toMatchObject({ code: 0 });
    expect(readFileSync(cible(), "utf8")).toBe(regle());
    expect(readdirSync(join(bac, DOSSIER)).sort()).toEqual([
      "autre.yaml",
      "origine-cloudflare.yaml",
    ]);
    expect(readdirSync(join(bac, "data/coolify/proxy"))).toEqual(["dynamic"]);
    expect(serveur(["confirmer", "1-1"]).code).toBe(0);
    expect(serveur(["annuler", "1-1"]).code).toBe(0);
    expect(existsSync(cible())).toBe(true);
    expect(serveur(["etat", ...contenu()]).sortie).toContain("Fichier : présent, identique");
  });

  it("🔴 « annuler » retire le fichier de ce run, et lui seul", () => {
    poser();
    expect(serveur(["annuler", "2-1"]).code).toBe(0);
    expect(existsSync(cible())).toBe(true);
    expect(serveur(["annuler", "1-1"]).code).toBe(0);
    expect(readdirSync(join(bac, DOSSIER))).toEqual(["autre.yaml"]);
  });

  it("🔴 filet du serveur : sans confirmation, le fichier part tout seul", () => {
    poser("1-1", { DELAI_SECOURS: "1" });
    spawnSync("sleep", ["2.5"]);
    expect(readdirSync(join(bac, DOSSIER))).toEqual(["autre.yaml"]);
    expect(serveur(["confirmer", "1-1"]).code).not.toBe(0);
  });

  it("confirmé à temps : le filet ne retire rien", () => {
    poser("1-1", { DELAI_SECOURS: "2" });
    expect(serveur(["confirmer", "1-1"]).code).toBe(0);
    spawnSync("sleep", ["3"]);
    expect(existsSync(cible())).toBe(true);
  });

  it("« retirer » n'enlève que ce fichier, et se rejoue sans erreur", () => {
    poser();
    expect(serveur(["retirer"]).code).toBe(0);
    expect(readdirSync(join(bac, DOSSIER))).toEqual(["autre.yaml"]);
    expect(serveur(["retirer"])).toMatchObject({ code: 0 });
  });

  it("🔴 un fichier du même nom qui n'est pas le nôtre n'est ni écrasé ni retiré", () => {
    writeFileSync(cible(), "http: {}\n");
    expect(poser().code).not.toBe(0);
    expect(serveur(["retirer"]).code).not.toBe(0);
    expect(serveur(["annuler", "1-1"]).code).toBe(0);
    expect(readFileSync(cible(), "utf8")).toBe("http: {}\n");
  });

  it.each([
    ["Traefik 2", { VERSION: "2.11.0" }],
    ["dossier non surveillé", { WATCH: "--providers.file.watch=false" }],
    ["autre montage", { MONTAGE: "/ailleurs|/traefik" }],
  ])("🔴 %s : refus, rien n'est écrit", (_n, env) => {
    expect(poser("1-1", env).code).not.toBe(0);
    expect(readdirSync(join(bac, DOSSIER))).toEqual(["autre.yaml"]);
  });

  it("🔴 contenu abîmé en route : refus, rien n'est écrit", () => {
    const [, b64] = contenu();
    expect(serveur(["poser", "1-1", "0".repeat(64), b64!]).code).not.toBe(0);
    expect(existsSync(cible())).toBe(false);
  });

  it("« hotes » rend les domaines publiés, sans motif ni doublon", () => {
    const r = serveur(["hotes"]);
    expect(r.sortie.trim().split("\n")).toEqual([
      "axion-ia.com",
      "coolify.axion-ia.com",
      "www.axion-ia.com",
    ]);
  });

  it("aucun appel docker autre que ps, inspect et exec « traefik version »", () => {
    poser();
    serveur(["retirer"]);
    const appels = readFileSync(join(bac, "appels"), "utf8").trim().split("\n");
    expect(
      appels.filter((a) => !/^(ps|inspect) |^exec coolify-proxy traefik version$/.test(a)),
    ).toEqual([]);
  });
});

describe("contrôle après pose", () => {
  // Faux curl : le code rendu vient d'un fichier « clé code », la clé étant déduite de l'adresse et du mode.
  const monde = (nom: string, codes: Record<string, string>) =>
    writeFileSync(
      join(bac, nom),
      Object.entries(codes)
        .map(([k, v]) => `${k} ${v}`)
        .join("\n") + "\n",
    );
  const NORMAL = {
    "cf|https://coolify.axion-ia.com/api/v1/version": "200",
    "cf|https://coolify.axion-ia.com/login": "302",
    "direct|https://coolify.axion-ia.com/login": "200",
    "direct|http://coolify.axion-ia.com/": "302",
    "cf|https://axion-ia.com/": "308",
    "direct|https://axion-ia.com/": "308",
    "cf|https://www.axion-ia.com/": "301",
    "direct|https://www.axion-ia.com/": "301",
  };
  const POSE = { ...NORMAL, "direct|https://coolify.axion-ia.com/login": "403" };

  beforeEach(() => {
    writeFileSync(join(bac, "hotes"), "axion-ia.com\ncoolify.axion-ia.com\nwww.axion-ia.com\n");
    writeFileSync(
      join(bac, "bin/curl"),
      `#!/usr/bin/env bash
mode=cf
for a in "$@"; do case "$a" in *:SERVEUR:*) mode=direct ;; http*) url="$a" ;; esac; done
code=$(awk -v k="$mode|$url" '$1 == k {print $2}' "$BAC/monde")
[ "$mode" = cf ] && [ -z "$SANS_RELAIS" ] && relais=abc
printf '%s %s' "\${code:-000}" "$relais"
`,
      { mode: 0o755 },
    );
  });
  function controle(action: string, env: Record<string, string> = {}) {
    const r = spawnSync("bash", ["scripts/ops/origine-cloudflare-controle.sh", action, bac], {
      encoding: "utf8",
      env: {
        PATH: `${bac}/bin:${process.env["PATH"]}`,
        BAC: bac,
        HOTE: "SERVEUR",
        COOLIFY_URL: "https://coolify.axion-ia.com",
        COOLIFY_API_TOKEN: "SENTINELLE",
        PAUSE: "0",
        ...env,
      } as never,
    });
    return { code: r.status, sortie: r.stdout + r.stderr };
  }
  const avant = () => {
    monde("monde", NORMAL);
    expect(controle("avant")).toMatchObject({ code: 0 });
  };

  it("règle active et tout le reste inchangé : vert, sans nom de domaine ni code dans le journal", () => {
    avant();
    monde("monde", POSE);
    const r = controle("apres");
    expect(r.code).toBe(0);
    expect(r.sortie).not.toMatch(/axion-ia\.com|SENTINELLE|SERVEUR|\b[2345]\d\d\b/);
  });

  it.each([
    ["la règle n'agit pas", NORMAL],
    [
      "l'accès par Cloudflare tombe",
      { ...POSE, "cf|https://coolify.axion-ia.com/api/v1/version": "403" },
    ],
    ["la page par Cloudflare change", { ...POSE, "cf|https://coolify.axion-ia.com/login": "403" }],
    ["le port 80 change", { ...POSE, "direct|http://coolify.axion-ia.com/": "403" }],
    ["un autre domaine change", { ...POSE, "direct|https://www.axion-ia.com/": "404" }],
    ["un autre domaine tombe", { ...POSE, "cf|https://axion-ia.com/": "000" }],
  ])("🔴 %s : rouge", (_n, codes) => {
    avant();
    monde("monde", codes);
    const r = controle("apres");
    expect(r.code).not.toBe(0);
    expect(r.sortie).not.toMatch(/axion-ia\.com|SENTINELLE|SERVEUR/);
  });

  it("🔴 relevé d'avant aveugle : refus avant toute écriture", () => {
    monde("monde", { ...NORMAL, "cf|https://coolify.axion-ia.com/api/v1/version": "302" });
    expect(controle("avant").code).not.toBe(0);
    monde("monde", NORMAL);
    expect(controle("avant", { SANS_RELAIS: "1" }).code).not.toBe(0);
    expect(controle("avant", { COOLIFY_URL: "https://ailleurs.test" }).code).not.toBe(0);
    writeFileSync(join(bac, "hotes"), "coolify.axion-ia.com\n");
    expect(controle("avant").code).not.toBe(0);
  });

  it("« retour » compare sans exiger la règle", () => {
    avant();
    expect(controle("retour").code).toBe(0);
  });
});

describe("workflow", () => {
  it("manuel, réservé au propriétaire, listes fermées", () => {
    const y = workflow();
    expect(y).toMatch(/^on:\n {2}workflow_dispatch:\n {4}inputs:/m);
    expect(y).not.toMatch(/^ {2}(push|schedule|pull_request|workflow_call|workflow_run):/m);
    expect(y).toContain(
      "if: github.ref == 'refs/heads/main' && github.actor == github.repository_owner && github.triggering_actor == github.repository_owner",
    );
    expect(y).toMatch(/options:\n {10}- etat\n {10}- poser\n {10}- retirer\n/);
    expect(y).toMatch(/options:\n {10}- coolify\n {6}\w/);
  });
  it("🔴 un contrôle en échec ou un arrêt retire le fichier, sans condition humaine", () => {
    expect(workflow()).toMatch(
      /if: \(failure\(\) \|\| cancelled\(\)\) && steps\.poser\.outcome != '' && steps\.poser\.outcome != 'skipped'\n/,
    );
  });
  it("aucune adresse IP du serveur, aucun redémarrage", () => {
    const tout =
      workflow() +
      ["scripts/vps/origine-cloudflare.sh", "scripts/ops/origine-cloudflare-controle.sh"]
        .map((f) => readFileSync(f, "utf8"))
        .join("\n");
    expect(tout).not.toMatch(/\b\d{1,3}(\.\d{1,3}){3}\b/);
    expect(tout).not.toMatch(/\b(restart|systemctl|reload|compose)\b/);
  });
});
