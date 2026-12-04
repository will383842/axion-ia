/**
 * Garde-fou du workflow `coolify-cles-anthropic.yml` : quand l'API Coolify masque les
 * valeurs (jeton sans read:sensitive), il lit les clés dans le conteneur worker par SSH.
 * Cette lecture doit rester en LECTURE SEULE et ne jamais exposer une valeur :
 *  - ::add-mask:: juste après chaque lecture SSH ;
 *  - pas de `set -x` ;
 *  - sur le VPS, seulement `docker ps` et `docker exec <c> printenv <NOM>` ;
 *  - jamais `printenv` sans argument ni `env` ;
 *  - aucune valeur (`$CLE`, `$v`, `$val`) dans une ligne `curl`.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const SRC = readFileSync(
  join(process.cwd(), ".github/workflows/coolify-cles-anthropic.yml"),
  "utf8",
);
const LIGNES = SRC.split("\n");
const CODE = LIGNES.filter((l) => !l.trim().startsWith("#"));

describe("coolify-cles-anthropic : lecture SSH du worker", () => {
  it("masque la valeur juste après chaque lecture SSH", () => {
    const idx = LIGNES.map((l, i) => (/\bv=\$\(ssh /.test(l) ? i : -1)).filter((i) => i >= 0);
    expect(idx.length).toBeGreaterThanOrEqual(3);
    // la ligne qui suit la fermeture du case est le masque
    const masques = LIGNES.filter((l) => /add-mask::\$v/.test(l));
    expect(masques.length).toBeGreaterThanOrEqual(1);
    const dernierSsh = Math.max(...idx);
    expect(LIGNES.slice(dernierSsh + 1, dernierSsh + 3).join("\n")).toMatch(
      /^\s*esac\s*\n.*add-mask::\$v/,
    );
  });

  it("n'active jamais set -x", () => {
    expect(CODE.join("\n")).not.toMatch(/set\s+-[a-z]*x/);
  });

  it("n'exécute sur le VPS que docker ps et docker exec … printenv <NOM>", () => {
    // Un appel ssh peut courir sur plusieurs lignes (continuation « \\ »).
    const ssh: string[] = [];
    for (let i = 0; i < CODE.length; i++) {
      if (!/\bssh\b[^#]*root@/.test(CODE[i] ?? "")) continue;
      let b = CODE[i] ?? "";
      while (b.trimEnd().endsWith("\\") && i + 1 < CODE.length) b += "\n" + (CODE[++i] ?? "");
      ssh.push(b);
    }
    expect(ssh.length).toBeGreaterThan(0);
    for (const l of ssh) {
      const cmd = l.match(/"(docker .*)"/s)?.[1] ?? "";
      expect(cmd, l).toMatch(
        /^docker (ps\b|exec '\$\{CONTENEUR\}' printenv ANTHROPIC_API_KEY(_[23])?")?/,
      );
      expect(cmd, l).not.toBe("");
    }
    const docker = CODE.join("\n").match(/docker\s+[a-z]+/g) ?? [];
    for (const d of docker) expect(["docker ps", "docker exec"]).toContain(d);
  });

  it("n'appelle jamais printenv sans argument ni env", () => {
    const txt = CODE.join("\n");
    expect(txt).not.toMatch(/printenv\s*(["'|;&)]|$)/m);
    expect(txt).not.toMatch(/(^|[\s"'|;(])env\s*(["'|;)]|$)/m);
    expect(txt).not.toMatch(/\bdocker (inspect|restart|stop|rm|rmi|run|cp|prune|system)\b/);
  });

  it("ne met aucune valeur de clé dans une ligne curl", () => {
    // Un appel curl peut courir sur plusieurs lignes (continuation « \ »).
    const blocs: string[] = [];
    for (let i = 0; i < CODE.length; i++) {
      if (!/\bcurl\b/.test(CODE[i] ?? "")) continue;
      let b = CODE[i] ?? "";
      while (b.trimEnd().endsWith("\\") && i + 1 < CODE.length) b += "\n" + (CODE[++i] ?? "");
      blocs.push(b);
    }
    expect(blocs.length).toBeGreaterThan(0);
    for (const b of blocs) {
      expect(b).not.toMatch(/\$\{?(CLE|v|val|VALEUR_A_POSER)\b/);
    }
  });

  it("refuse 0 ou plusieurs conteneurs worker, et ne relit pas la valeur écrite", () => {
    expect(SRC).toMatch(/-ne 1/);
    expect(SRC).toMatch(/exactement 1|EXACTEMENT UN/i);
    expect(SRC).not.toMatch(/\[ "\$\(valeur_de "\$envs" "\$nom"\)" = /);
  });

  it("repère le conteneur par l'étiquette ET le nom, filtrés par docker", () => {
    expect(CODE.join("\n")).toMatch(
      /docker ps [^\n]*--filter label=coolify\.managed=true[^\n]*--filter name=\^\$\{COOLIFY_WORKER_APP_UUID\}-/,
    );
    expect(CODE.join("\n")).toMatch(/index\(\$1, u "-"\) == 1/);
    expect(SRC).not.toMatch(/coolify\.applicationId/);
  });

  it("n'écrit que les clés OK : une clé indéterminée n'est jamais éligible", () => {
    const txt = CODE.join("\n");
    expect(txt).toMatch(/\n\s*OK\) eligibles\+=\("\$n"\) ;;/);
    expect(txt).not.toMatch(/OK \| indéterminé\*\) eligibles/);
    expect(txt).toMatch(/indéterminé\*\) indeterminees\+=\("\$n"\) ;;/);
    expect(txt).toMatch(/::warning::clé\(s\) \$\{indeterminees\[\*\]\} : test indéterminé, JAMAIS/);
  });

  it("garde la clé SSH dans $TMP (nettoyé par trap), jamais dans ~/.ssh", () => {
    const txt = CODE.join("\n");
    expect(txt).toMatch(/trap 'rm -rf "\$TMP"' EXIT/);
    expect(txt).toMatch(/> "\$TMP\/id_ssh"/);
    expect(txt).not.toMatch(/~\/\.ssh|id_rsa/);
    const ssh = CODE.filter((l) => /\bssh\b[^#]*root@/.test(l));
    expect(ssh.length).toBeGreaterThanOrEqual(4);
    for (const l of ssh) expect(l).toMatch(/ssh -i "\$TMP\/id_ssh"/);
  });
});
