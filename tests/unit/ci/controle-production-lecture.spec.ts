// Contrôle en lecture : on joue le vrai script du serveur, contre un faux `docker` qui exécute pour de vrai les
// commandes « dans le conteneur » et contre un faux antivirus. Dépôt PUBLIC : rien d'autre que les réponses prévues.
import { execFile } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, utimesSync, writeFileSync } from "node:fs";
import { createServer, type Server } from "node:net";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { codeYaml } from "./lire-un-workflow";

const SCRIPTS = ["scripts/vps/traefik-lecture.sh", "scripts/vps/controle-production-lecture.sh"];
const WORKFLOW = ".github/workflows/controle-production-lecture.yml";
const INTERRUPTEUR = "CANDIDATS_REPONSES_RECUES_ENABLED";

let racine = "";
let antivirus: Server;
let recu = "";
let reponse = "PONG\0";

const ARGS = [
  "--ping=true",
  "--entrypoints.http.address=:80",
  "--entrypoints.https.address=:443",
  "--entrypoints.https.http3",
  "--providers.file.directory=/traefik/dynamic/",
  "--providers.file.watch=true",
];

beforeAll(async () => {
  racine = mkdtempSync(join(tmpdir(), "controle-prod-"));
  mkdirSync(join(racine, "bin"));
  mkdirSync(join(racine, "var/log"), { recursive: true });
  writeFileSync(
    join(racine, "bin/docker"),
    `#!/usr/bin/env bash
echo "$1" >> "$BAC/verbes"
case "$1" in
  ps) for a in "$@"; do case "$a" in name=^*) n="\${a#name=^}"; [ "$n" = "$ABSENT-" ] || echo "\${n}SENTINELLE" ;; esac; done ;;
  inspect) case "$*" in *Mounts*) echo "/data/coolify/proxy|/traefik" ;; *) cat "$BAC/args" ;; esac ;;
  exec) shift; c="$1"; shift
    if [ "$c" = coolify-proxy ]; then printf 'Version:      %s\\nGo version:   go1\\n' "$VERSION"; exit 0; fi
    [ "$c" = "$MUET-SENTINELLE" ] && { echo "SENTINELLE erreur" >&2; exit 1; }
    exec env -i PATH="$PATH" CLAMAV_HOST=127.0.0.1 CLAMAV_PORT="$PORT" \${VALEUR+${INTERRUPTEUR}="$VALEUR"} "$@" ;;
esac
`,
    { mode: 0o755 },
  );
  antivirus = createServer((s) => {
    s.on("error", () => {});
    s.on("data", (d) => {
      recu += d.toString("utf8");
      s.end(reponse);
    });
  });
  await new Promise<void>((r) => antivirus.listen(0, "127.0.0.1", r));
});
afterAll(() => {
  antivirus.close();
  rmSync(racine, { recursive: true, force: true });
});
beforeEach(() => {
  recu = "";
  reponse = "PONG\0";
  writeFileSync(join(racine, "args"), ARGS.join("\n"));
  writeFileSync(join(racine, "verbes"), "");
  const journal = join(racine, "var/log/documents-mirror.log");
  writeFileSync(journal, "SENTINELLE piece.pdf\n");
  const quand = new Date("2026-12-27T05:17:03Z");
  utimesSync(journal, quand, quand);
});

function jouer(env: Record<string, string> = {}): Promise<{ code: number; sortie: string }> {
  const code = SCRIPTS.map((f) => readFileSync(f, "utf8")).join("\n");
  return new Promise((resolve) => {
    const p = execFile(
      "bash",
      ["-s", "--", "site", "worker"],
      {
        env: {
          PATH: `${racine}/bin:${process.env["PATH"]}`,
          BAC: racine,
          RACINE_ESSAI: racine,
          PORT: String((antivirus.address() as AddressInfo).port),
          VERSION: "3.6.1",
          ...env,
        } as never,
      },
      (err, stdout, stderr) =>
        resolve({ code: err ? Number(err.code ?? 1) : 0, sortie: stdout + stderr }),
    );
    p.stdin!.end(code);
  });
}

describe("ce que le contrôle affiche", () => {
  it("tout répond : sept lignes, rien d'autre", async () => {
    const r = await jouer({ VALEUR: "true" });
    expect(r.sortie.trim().split("\n")).toEqual([
      "Antivirus, depuis le site : oui",
      "Antivirus, depuis le worker : oui",
      `${INTERRUPTEUR} (worker) : allumé`,
      "Traefik, version : 3.6.1",
      "Traefik, dossier dynamique surveillé : oui",
      "Traefik, points d'entrée : http https",
      "Miroir des documents, dernier passage : 2026-12-27T05:17Z",
    ]);
    expect(r.code).toBe(0);
    expect(recu).toBe("zPING\0zPING\0");
  });

  it.each(["false", "True", "true ", "SENTINELLE", ""])(
    "🔴 interrupteur à « %s » : éteint (règle du code), et la valeur n'est jamais montrée",
    async (VALEUR) => {
      const r = await jouer({ VALEUR });
      expect(r.sortie).toContain(`${INTERRUPTEUR} (worker) : éteint`);
      expect(r.sortie).not.toContain("SENTINELLE");
    },
  );
  it("interrupteur absent : éteint", async () => {
    expect((await jouer()).sortie).toContain("(worker) : éteint");
  });

  it.each([
    ["conteneur introuvable", { ABSENT: "worker" }],
    ["conteneur qui ne répond pas", { MUET: "worker" }],
  ])("🔴 %s : « illisible », jamais « éteint » ni « non », et le run rougit", async (_n, env) => {
    const r = await jouer(env);
    expect(r.code).not.toBe(0);
    expect(r.sortie).toContain("Antivirus, depuis le site : oui");
    expect(r.sortie).toContain("Antivirus, depuis le worker : illisible");
    expect(r.sortie).toContain("(worker) : illisible");
    expect(r.sortie).not.toContain("SENTINELLE");
  });

  it("antivirus muet, ou qui répond autre chose : « non », sans rougir", async () => {
    expect((await jouer({ PORT: "1" })).sortie).toContain("depuis le site : non");
    reponse = "SENTINELLE\0";
    const r = await jouer();
    expect([r.code, r.sortie.includes("depuis le worker : non")]).toEqual([0, true]);
    expect(r.sortie).not.toContain("SENTINELLE");
  });

  it("dossier non surveillé : « non » ; aucun dossier déclaré : « illisible »", async () => {
    writeFileSync(join(racine, "args"), ARGS.join("\n").replace("watch=true", "watch=false"));
    expect((await jouer()).sortie).toContain("surveillé : non");
    writeFileSync(join(racine, "args"), "--ping=true");
    const r = await jouer();
    expect(r.sortie).toContain("surveillé : illisible");
    expect(r.sortie).toContain("points d'entrée : illisible");
    expect(r.code).not.toBe(0);
  });

  it("version inattendue ou journal vide : « illisible », contenu non montré", async () => {
    writeFileSync(join(racine, "var/log/documents-mirror.log"), "");
    const r = await jouer({ VERSION: "SENTINELLE" });
    expect(r.sortie).toContain("version : illisible");
    expect(r.sortie).toContain("dernier passage : illisible");
    expect(r.sortie).not.toContain("SENTINELLE");
  });

  it("🔴 docker n'est appelé qu'en lecture", async () => {
    await jouer();
    const verbes = new Set(readFileSync(join(racine, "verbes"), "utf8").trim().split("\n"));
    expect([...verbes].sort()).toEqual(["exec", "inspect", "ps"]);
  });
});

describe("workflow", () => {
  const yaml = codeYaml(WORKFLOW);
  it("manuel, réservé au propriétaire, sur main", () => {
    expect(yaml).toMatch(/^on:\n {2}workflow_dispatch:\n\n?[a-z]/m);
    expect(yaml).toContain(
      "if: github.ref == 'refs/heads/main' && github.actor == github.repository_owner && github.triggering_actor == github.repository_owner",
    );
  });
  it("aucune adresse IP en clair, clé retirée à la fin", () => {
    expect(yaml).not.toMatch(/\b\d{1,3}(\.\d{1,3}){3}\b/);
    expect(yaml).toMatch(/if: always\(\)\n\s+run: rm -f ~\/\.ssh\/id_rsa/);
  });
  it("les deux scripts n'écrivent rien", () => {
    const code = SCRIPTS.map((f) => readFileSync(f, "utf8"))
      .join("\n")
      .replace(/^\s*#.*$/gm, "")
      .replace(/^PING='[^']*'$/m, "")
      .replace(/ # <.*$/gm, "");
    expect(code).not.toMatch(/\b(rm|mv|cp|tee|touch|install|mkdir|restart|stop|kill|run)\b/);
    expect(code.replace(/2?>\/dev\/null/g, "")).not.toMatch(/>\s*["$/\w]/);
  });
});
