// « Origine Cloudflare » : le fichier de règle versionné, le script du serveur (joué contre un faux docker et un
// dossier jetable) et le contrôle d'après pose (joué contre un faux curl).
import { spawn, spawnSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  utimesSync,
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
  mkdirSync(join(bac, "var/lib"), { recursive: true });
  writeFileSync(join(bac, DOSSIER, "autre.yaml"), "http: {}\n");
  writeFileSync(
    join(bac, "bin/docker"),
    `#!/usr/bin/env bash
echo "$*" >> "$BAC/appels"
[ -z "$ARRETE" ] || exit 1
case "$1" in
  ps) echo un ;;
  exec) echo "Version: \${VERSION:-3.6.1}" ;;
  inspect) case "$*" in
    *RepoDigests*) echo "$EMPREINTES" ;;
    *.Image*) echo sha256:image ;;
    *Mounts*) echo "\${MONTAGE:-/data/coolify/proxy|/traefik}" ;;
    *Labels*) echo 'traefik.http.routers.a.rule=Host(\`axion-ia.com\`) || Host(\`www.axion-ia.com\`)'; echo 'x=Host(\`coolify.axion-ia.com\`)'; echo 'x=HostRegexp(\`.*\`)' ;;
    *) printf '%s\\n' --entrypoints.http.address=:80 --entrypoints.https.address=:443 --providers.file.directory=/traefik/dynamic "\${WATCH:---providers.file.watch=true}" ;;
  esac ;;
esac
`,
    { mode: 0o755 },
  );
  writeFileSync(
    join(bac, "bin/ip"),
    `#!/usr/bin/env bash
[ "$IP6" = panne ] && exit 1
[ -z "$IP6" ] || echo "2: eth0    inet6 $IP6/64 scope global"
`,
    { mode: 0o755 },
  );
  writeFileSync(
    join(bac, "bin/curl"),
    `#!/usr/bin/env bash
printf '%s' "\${CODE6:-403}"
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
      DELAI_ANNULATION: "1",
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

const annulerPendant = (jeton: string, delai: string) =>
  new Promise<number | null>((fin) => {
    const p = spawn("bash", ["-s", "--", "annuler", jeton], {
      env: {
        PATH: `${bac}/bin:${process.env["PATH"]}`,
        BAC: bac,
        RACINE_ESSAI: bac,
        DELAI_ANNULATION: delai,
      } as never,
    });
    p.on("close", fin);
    p.stdin.end(
      ["scripts/vps/traefik-lecture.sh", "scripts/vps/origine-cloudflare.sh"]
        .map((f) => readFileSync(f, "utf8"))
        .join("\n"),
    );
  });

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
    // Plus de pose en attente, mais un fichier en place : « annuler » le dit au lieu de répondre « rien à retirer ».
    expect(serveur(["annuler", "1-1"]).code).not.toBe(0);
    expect(existsSync(cible())).toBe(true);
    expect(serveur(["etat", ...contenu()]).sortie).toContain("Fichier : présent, identique");
  });

  it("🔴 « annuler » retire le fichier de ce run, et lui seul", () => {
    poser();
    expect(serveur(["annuler", "2-1"]).code).not.toBe(0);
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
    expect(serveur(["annuler", "1-1"]).code).not.toBe(0);
    expect(readFileSync(cible(), "utf8")).toBe("http: {}\n");
  });

  it("aucune pose : « annuler » attend, constate l'absence et sort en vert", () => {
    expect(serveur(["annuler", "1-1"])).toMatchObject({ code: 0 });
  });

  it("🔴 « annuler » arrivé avant la pose : il la voit et la retire", async () => {
    const annulation = annulerPendant("1-1", "8");
    await new Promise((f) => setTimeout(f, 700));
    expect(poser().code).toBe(0);
    expect(await annulation).toBe(0);
    expect(readdirSync(join(bac, DOSSIER))).toEqual(["autre.yaml"]);
    expect(readdirSync(join(bac, "var/lib"))).toEqual([]);
  });

  it.each([
    ["Traefik 4", { VERSION: "4.0.0" }],
    ["proxy arrêté", { ARRETE: "1" }],
    ["dossier non surveillé", { WATCH: "--providers.file.watch=false" }],
  ])("🔴 retour arrière malgré un proxy non conforme (%s)", (_n, env) => {
    poser();
    const etat = serveur(["etat", ...contenu()], env);
    expect(etat.code).not.toBe(0);
    expect(etat.sortie).toContain("Fichier : présent, identique");
    expect(serveur(["retirer"], env).code).toBe(0);
    expect(readdirSync(join(bac, DOSSIER))).toEqual(["autre.yaml"]);
  });

  it("🔴 le témoin survit à un redémarrage, et « etat » le signale", () => {
    poser();
    const temoin = join(bac, "var/lib/axion-origine-cloudflare");
    expect(readFileSync(temoin, "utf8")).toBe("1-1\n");
    expect(serveur(["etat", ...contenu()]).sortie).toContain("Pose en cours, non confirmée.");
    utimesSync(temoin, 1, 1);
    expect(serveur(["etat", ...contenu()]).sortie).toContain("::warning::pose jamais confirmée");
    serveur(["retirer"]);
    expect(serveur(["etat", ...contenu()]).sortie).not.toMatch(/confirmée/);
  });

  it.each([
    ["une adresse", { IP6: "2a01:db8::1" }, "2a01:db8::1 403"],
    ["adresses privées seulement", { IP6: "fd00::1" }, "aucune"],
    ["aucune adresse", {}, "aucune"],
    ["lecture impossible", { IP6: "panne" }, "illisible"],
    ["pas de réponse", { IP6: "2a01:db8::1", CODE6: "000" }, "2a01:db8::1 000"],
  ])("« ipv6 », %s", (_n, env, attendu) => {
    expect(serveur(["ipv6"], env)).toMatchObject({ code: 0, sortie: `${attendu}\n` });
    expect(readdirSync(join(bac, DOSSIER))).toEqual(["autre.yaml"]);
  });

  it.each([
    [`traefik@sha256:${"a".repeat(64)}`, `sha256:${"a".repeat(64)}\n`],
    [`docker.io/library/traefik@sha256:${"b".repeat(64)}`, `sha256:${"b".repeat(64)}\n`],
    [`ailleurs/traefik@sha256:${"c".repeat(64)}`, ""],
    ["", ""],
  ])("empreinte de l'image du proxy : « %s »", (EMPREINTES, attendu) => {
    const r = spawnSync("bash", ["-s"], {
      input: readFileSync("scripts/vps/traefik-lecture.sh", "utf8") + "\ntraefik_empreinte\n",
      encoding: "utf8",
      env: { PATH: `${bac}/bin:${process.env["PATH"]}`, BAC: bac, EMPREINTES } as never,
    });
    expect(r.stdout + r.stderr).toBe(attendu);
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
    "direct|http://coolify.axion-ia.com/": "302 https://coolify.axion-ia.com/",
    "direct|http://coolify.axion-ia.com/app": "302 https://coolify.axion-ia.com/app",
    "direct|http://coolify.axion-ia.com/terminal/ws":
      "307 https://coolify.axion-ia.com/terminal/ws",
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
renvoi=""
for a in "$@"; do case "$a" in *:SERVEUR:*) mode=direct ;; *:\\[*) mode=v6 ;; http*) url="$a" ;; *redirect_url*) renvoi=oui ;; esac; done
case "$url" in */api/v1/deployments) cat "$BAC/deploiements"; exit ;; esac
code=$(awk -v k="$mode|$url" '$1 == k {print $2}' "$BAC/monde")
[ -n "$renvoi" ] && { printf '%s %s' "\${code:-000}" "$(awk -v k="$mode|$url" '$1 == k {print $3}' "$BAC/monde")"; exit; }
[ "$mode" = cf ] && [ -z "$SANS_RELAIS" ] && relais=abc
printf '%s %s' "\${code:-000}" "$relais"
`,
      { mode: 0o755 },
    );
  });
  // Réponse du serveur à « ipv6 » : `$D/serveur` est le même lanceur que dans le workflow.
  const ipv6 = (lignes: string) =>
    writeFileSync(join(bac, "serveur"), `#!/usr/bin/env bash\n${lignes}\n`, { mode: 0o755 });
  beforeEach(() => {
    ipv6("echo aucune");
    writeFileSync(join(bac, "deploiements"), "[]");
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
    ["le port 80 ne répond plus", { ...POSE, "direct|http://coolify.axion-ia.com/app": "000" }],
    ["la page ne répond plus", { ...POSE, "cf|https://coolify.axion-ia.com/login": "000" }],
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

  it.each([
    ["la page", "cf|https://coolify.axion-ia.com/login"],
    ["le port 80", "direct|http://coolify.axion-ia.com/"],
    ["un autre domaine", "direct|https://www.axion-ia.com/"],
  ])("🔴 %s sans réponse avant la pose : refus, jamais « inchangé »", (_n, cle) => {
    monde("monde", { ...NORMAL, [cle]: "000" });
    const r = controle("avant");
    expect(r.code).not.toBe(0);
    expect(r.sortie).toContain("sans réponse");
    expect(r.sortie).not.toMatch(/axion-ia\.com/);
  });

  it("🔴 même réponse vide avant et après : échec", () => {
    avant();
    const muet = { ...POSE, "cf|https://www.axion-ia.com/": "000" };
    writeFileSync(
      join(bac, "avant"),
      readFileSync(join(bac, "avant"), "utf8").replace(/^(www\S+) \d+/m, "$1 000"),
    );
    monde("monde", muet);
    expect(controle("apres").code).not.toBe(0);
    expect(controle("retour").code).not.toBe(0);
  });

  it.each([
    ["/", "200"],
    ["/app", "200"],
    ["/terminal/ws", "404"],
    ["/app", "302 http://coolify.axion-ia.com/login"],
  ])("🔴 port 80, %s répond « %s » avant la pose : refus", (chemin, reponse) => {
    monde("monde", { ...NORMAL, [`direct|http://coolify.axion-ia.com${chemin}`]: reponse });
    const r = controle("avant");
    expect(r.code).not.toBe(0);
    expect(r.sortie).toContain("port 80");
  });

  it.each([
    ["un déploiement en cours", '[{"status":"in_progress"}]'],
    ["réponse vide", ""],
    ["réponse d'une autre forme", '{"message":"SENTINELLE"}'],
    ["réponse illisible", "<html>"],
  ])("🔴 %s : refus, avant le relevé et juste avant la pose", (_n, corps) => {
    monde("monde", NORMAL);
    expect(controle("repos").code).toBe(0);
    writeFileSync(join(bac, "deploiements"), corps);
    for (const action of ["avant", "repos"]) {
      const r = controle(action);
      expect(r.code).not.toBe(0);
      expect(r.sortie).not.toContain("SENTINELLE");
    }
  });

  // Adresse que Coolify crée seul pour un conteneur : identifiant, adresse du serveur, sslip.io.
  describe("adresses automatiques muettes", () => {
    const AUTO = "abcdefgh1234567890ijklmn.203.0.113.7.sslip.io";
    const publier = (...noms: string[]) =>
      writeFileSync(
        join(bac, "hotes"),
        ["axion-ia.com", "coolify.axion-ia.com", "www.axion-ia.com", ...noms, ""].join("\n"),
      );

    it.each<[string, Record<string, string>]>([
      ["aucune réponse", {}],
      ["réponse en direct seulement", { [`direct|https://${AUTO}/`]: "503" }],
    ])("🔴 écartée (%s) : la pose n'est pas bloquée, seul son nombre est dit", (_n, codes) => {
      publier(AUTO);
      monde("monde", { ...NORMAL, ...codes });
      const r = controle("avant");
      expect(r.code).toBe(0);
      expect(r.sortie).toContain("1 adresse(s) automatique(s) sans réponse, écartée(s).");
      expect(r.sortie).toContain("2 autre(s) domaine(s)");
      expect(r.sortie).not.toMatch(/sslip|abcdefgh|203\.0/);
      monde("monde", { ...POSE, ...codes });
      expect(controle("apres")).toMatchObject({ code: 0 });
      monde("monde", { ...NORMAL, ...codes });
      expect(controle("retour")).toMatchObject({ code: 0 });
    });

    it.each([
      "muet.example.test",
      "monsite.203.0.113.7.sslip.io",
      "abcdefgh1234567890ijklmn.sslip.io",
      "abcdefgh1234567890ijklmn.203.0.113.7.sslip.io.example.test",
    ])("🔴 « %s » muet bloque toujours, même à côté d'une adresse écartée", (nom) => {
      publier(AUTO, nom);
      monde("monde", NORMAL);
      const r = controle("avant");
      expect(r.code).not.toBe(0);
      expect(r.sortie).toContain("1 contrôle(s) sans réponse");
      expect(r.sortie).not.toContain(nom);
    });

    it("🔴 une adresse automatique qui répond reste comparée", () => {
      publier(AUTO);
      const repond = { [`cf|https://${AUTO}/`]: "200", [`direct|https://${AUTO}/`]: "200" };
      monde("monde", { ...NORMAL, ...repond });
      const r = controle("avant");
      expect(r.code).toBe(0);
      expect(r.sortie).toContain("3 autre(s) domaine(s)");
      expect(r.sortie).not.toContain("écartée");
      monde("monde", { ...POSE, ...repond, [`direct|https://${AUTO}/`]: "404" });
      expect(controle("apres").code).not.toBe(0);
    });
  });

  describe("IPv6", () => {
    const V6 = "v6|https://coolify.axion-ia.com/login";
    const bilan = (sortie: string) => sortie.split("\n").filter((l) => l.startsWith("IPv6"));

    it("runner sans IPv6 : « non vérifié », et le serveur répond pour lui-même", () => {
      ipv6('echo "2a01:db8::1 200"');
      avant();
      ipv6('echo "2a01:db8::1 403"');
      monde("monde", POSE);
      const r = controle("apres");
      expect(r.code).toBe(0);
      expect(bilan(r.sortie)).toEqual([
        "IPv6, depuis le runner : non vérifié.",
        "IPv6, depuis le serveur lui-même : refusé, comme attendu.",
      ]);
      expect(r.sortie).not.toContain("2a01");
    });

    it.each(["echo aucune", "echo illisible", "exit 1", 'echo "2a01:db8::1 000"'])(
      "« %s » : deux fois « non vérifié »",
      (lignes) => {
        ipv6(lignes);
        avant();
        monde("monde", POSE);
        const r = controle("apres");
        expect(r.code).toBe(0);
        expect(bilan(r.sortie)).toEqual([
          "IPv6, depuis le runner : non vérifié.",
          "IPv6, depuis le serveur lui-même : non vérifié.",
        ]);
      },
    );

    it("🔴 la règle n'agit pas en IPv6, vu du serveur ou du runner : rouge", () => {
      ipv6('echo "2a01:db8::1 200"');
      avant();
      monde("monde", POSE);
      expect(controle("apres").code).not.toBe(0);
      ipv6('echo "2a01:db8::1 403"');
      monde("monde", { ...POSE, [V6]: "200" });
      expect(controle("apres").code).not.toBe(0);
      monde("monde", { ...POSE, [V6]: "403" });
      const r = controle("apres");
      expect(r.code).toBe(0);
      expect(bilan(r.sortie)[0]).toBe("IPv6, depuis le runner : refusé, comme attendu.");
    });

    it.each(['echo "2a01:db8::1 000"', "exit 1"])(
      "🔴 répondait avant, plus après (« %s ») : rouge",
      (lignes) => {
        ipv6('echo "2a01:db8::1 200"');
        avant();
        ipv6(lignes);
        monde("monde", POSE);
        expect(controle("apres").code).not.toBe(0);
        monde("monde", NORMAL);
        expect(controle("retour").code).not.toBe(0);
      },
    );
  });

  it("« retour » compare sans exiger la règle", () => {
    avant();
    expect(controle("retour").code).toBe(0);
  });
});

describe("plages publiées par Cloudflare", () => {
  const V4 = CLOUDFLARE_RANGES.filter((p) => !p.includes(":"));
  const V6 = CLOUDFLARE_RANGES.filter((p) => p.includes(":"));
  function comparer(v4: string | null, v6: string | null) {
    writeFileSync(
      join(bac, "bin/curl"),
      `#!/usr/bin/env bash
for a in "$@"; do case "$a" in https://www.cloudflare.com/ips-v[46]) f="$BAC/\${a##*/}" ;; esac; done
[ -f "$f" ] || exit 22
cat "$f"
`,
      { mode: 0o755 },
    );
    for (const [nom, t] of [
      ["ips-v4", v4],
      ["ips-v6", v6],
    ] as const) {
      rmSync(join(bac, nom), { force: true });
      if (t !== null) writeFileSync(join(bac, nom), t);
    }
    return spawnSync("bash", ["scripts/ops/origine-cloudflare-plages.sh", REGLE], {
      encoding: "utf8",
      env: { PATH: `${bac}/bin:${process.env["PATH"]}`, BAC: bac } as never,
    }).status;
  }
  it("identiques, dans un autre ordre et sans retour final : accepté", () => {
    expect(comparer([...V4].reverse().join("\n"), V6.join("\n"))).toBe(0);
  });
  it.each<[string, string | null, string | null]>([
    ["plage nouvelle", [...V4, "198.51.100.0/24"].join("\n"), V6.join("\n")],
    ["plage IPv4 retirée", V4.slice(1).join("\n"), V6.join("\n")],
    ["plage IPv6 retirée", V4.join("\n"), V6.slice(1).join("\n")],
    ["liste IPv4 vide", "", V6.join("\n")],
    ["liste IPv6 vide", V4.join("\n"), "\n"],
    ["téléchargement impossible", V4.join("\n"), null],
    ["autre chose qu'une liste", "<html>", V6.join("\n")],
  ])("🔴 %s : refus", (_n, v4, v6) => {
    expect(comparer(v4, v6)).not.toBe(0);
  });
});

describe("accès SSH", () => {
  const CLE = "SENTINELLE";
  function preparer(env: Record<string, string> = {}) {
    const outil = (nom: string, corps: string) =>
      writeFileSync(join(bac, "bin", nom), `#!/usr/bin/env bash\n${corps}\n`, { mode: 0o755 });
    outil("ssh", "exit 0");
    outil("ssh-keyscan", 'echo "|1|x ssh-rsa AAAA"; echo "|1|x ssh-ed25519 BBBB"');
    outil(
      "ssh-keygen",
      'read -r _ t c; echo "256 SHA256:$(printf %043d 0 | tr 0 "${c:0:1}") h ($t)"',
    );
    const r = spawnSync("bash", ["scripts/ci/preparer-ssh-serveur.sh"], {
      encoding: "utf8",
      env: {
        PATH: `${bac}/bin:${process.env["PATH"]}`,
        HOME: bac,
        HETZNER_SSH_KEY: CLE,
        HOTE: "serveur.test",
        ...env,
      } as never,
    });
    const connus = join(bac, ".ssh/known_hosts");
    return {
      code: r.status,
      sortie: r.stdout + r.stderr,
      connus: existsSync(connus) ? readFileSync(connus, "utf8") : "",
    };
  }
  const EMPREINTE = `SHA256:${"B".repeat(43)}`;

  it.each<[string, Record<string, string>]>([
    ["non posée", {}],
    ["vide", { EMPREINTE_HOTE: "" }],
  ])("🔴 empreinte attendue %s : refus", (_n, env) => {
    const r = preparer(env);
    expect(r.code).not.toBe(0);
    expect(r.sortie).toContain("variable EMPREINTE_HOTE_SSH absente");
    expect(r.connus).toBe("");
  });
  it("empreinte attendue : seule la clé qui correspond est retenue", () => {
    const r = preparer({ EMPREINTE_HOTE: EMPREINTE });
    expect([r.code, r.connus]).toEqual([0, "|1|x ssh-ed25519 BBBB\n"]);
    expect(r.sortie).not.toContain(CLE);
  });
  it.each([`SHA256:${"C".repeat(43)}`, "BBBB"])("🔴 empreinte « %s » : refus", (EMPREINTE_HOTE) => {
    const r = preparer({ EMPREINTE_HOTE });
    expect(r.code).not.toBe(0);
    expect(r.connus).toBe("");
  });
  it("adresse prise dans un secret seulement, empreinte fournie, dans les deux workflows", () => {
    for (const f of ["origine-cloudflare", "controle-production-lecture"]) {
      const y = codeYaml(`.github/workflows/${f}.yml`);
      expect(y).toContain("HOTE: ${{ secrets.HETZNER_HOST }}");
      expect(y).not.toContain("VPS_HOST");
      expect(y).toContain("EMPREINTE_HOTE: ${{ vars.EMPREINTE_HOTE_SSH }}");
    }
  });
});

describe("workflow", () => {
  const etape = (nom: string) =>
    workflow()
      .split(/\n(?= {6}- )/)
      .find((e) => e.includes(`- name: ${nom}\n`))!;
  it("🔴 « etat » n'empêche jamais « retirer »", () => {
    expect(etape("État")).toContain("continue-on-error: ${{ inputs.action == 'retirer' }}");
    expect(etape("Retirer")).not.toMatch(/controle|plages|repos/);
  });
  it("🔴 plages comparées et Coolify au repos avant d'écrire", () => {
    const y = workflow();
    const rang = (nom: string) => y.indexOf(`- name: ${nom}\n`);
    expect(etape("Plages Cloudflare")).toMatch(/if: inputs\.action == 'poser'\n/);
    expect(etape("Coolify au repos")).toContain("origine-cloudflare-controle.sh repos");
    expect(rang("Plages Cloudflare")).toBeGreaterThan(0);
    expect(rang("Plages Cloudflare")).toBeLessThan(rang("Coolify au repos"));
    expect(rang("Coolify au repos")).toBeLessThan(rang("Poser"));
  });
  it("🔴 Traefik d'essai pris par empreinte, sans l'afficher", () => {
    expect(workflow()).toContain('image="traefik@$empreinte"');
    expect(workflow()).not.toMatch(/traefik:v/);
  });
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
      /if: \(failure\(\) \|\| cancelled\(\)\) && steps\.poser\.outcome != '' && steps\.poser\.outcome != 'skipped' && steps\.confirmer\.outcome != 'success'\n/,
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
