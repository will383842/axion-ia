// Contrôle quotidien du serveur : on joue le vrai script contre un faux serveur (arborescence temporaire, faux
// `ps`, `ss` et `docker`). Dépôt PUBLIC : la sortie ne doit porter qu'une ligne, sans aucun détail.
import { spawnSync } from "node:child_process";
import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { codeYaml } from "./lire-un-workflow";

const SCRIPT = "scripts/vps/controle-serveur-site.sh";
const WORKFLOW = ".github/workflows/controle-serveur-site.yml";
const ABSENTE = "référence absente, détail sur le serveur";

let racine = "";

const poser = (chemin: string, contenu: string, mode = 0o644) => {
  const p = join(racine, chemin);
  mkdirSync(join(p, ".."), { recursive: true });
  writeFileSync(p, contenu, { mode });
};

const processus = (pid: number, exe: string, args: string[] = [exe], cwd = "/") => {
  const p = `proc/${pid}`;
  poser(`${p}/comm`, `${exe.split("/").pop()}\n`);
  poser(`${p}/cmdline`, args.map((a) => `${a}\0`).join(""));
  symlinkSync(exe, join(racine, p, "exe"));
  symlinkSync(cwd, join(racine, p, "cwd"));
  writeFileSync(join(racine, "ps.txt"), `${pid} ${pid}\n`, { flag: "a" });
};

const jouer = (mode?: string) => {
  const r = spawnSync("bash", [join(process.cwd(), SCRIPT), ...(mode ? [mode] : [])], {
    encoding: "utf8",
    env: {
      NODE_ENV: "test",
      PATH: `${join(racine, "bin")}:${process.env.PATH}`,
      CTRL_RACINE: racine,
      CTRL_PAUSE: "0",
    },
  });
  return { sortie: r.stdout.trim(), erreur: r.stderr, code: r.status };
};

const dossier = () => join(racine, "root/controle-serveur-site");
const compteRendu = () =>
  readdirSync(dossier())
    .filter((f) => f.startsWith("compte-rendu-"))
    .map((f) => readFileSync(join(dossier(), f), "utf8"))
    .join("");

/** Ce qu'une personne fait à la main : proposer, relire, renommer. */
const adopter = () => {
  expect(jouer("proposer").code).toBe(0);
  poser(
    "root/controle-serveur-site/reference.txt",
    readFileSync(join(dossier(), "reference.proposee.txt"), "utf8"),
    0o600,
  );
};

beforeEach(() => {
  racine = mkdtempSync(join(tmpdir(), "controle-serveur-"));
  poser(
    "bin/ps",
    `#!/usr/bin/env bash
case "$*" in *-p*) echo 0 ;; *) cat "$CTRL_RACINE/ps.txt" ;; esac
`,
    0o755,
  );
  poser(
    "bin/ss",
    `#!/usr/bin/env bash
case "$1" in *t*) cat "$CTRL_RACINE/tcp.txt" ;; *) cat "$CTRL_RACINE/udp.txt" ;; esac
`,
    0o755,
  );
  poser(
    "bin/docker",
    `#!/usr/bin/env bash
echo "$1" >>"$CTRL_RACINE/verbes"
[ -e "$CTRL_RACINE/docker-muet" ] && exit 1
cat "$CTRL_RACINE/docker.txt"
`,
    0o755,
  );
  poser("ps.txt", "");
  poser("tcp.txt", "LISTEN 0 128 0.0.0.0:22 0.0.0.0:*\nLISTEN 0 128 127.0.0.1:6001 0.0.0.0:*\n");
  poser("udp.txt", "");
  poser("docker.txt", "appsite-093012931326;ghcr.io/exemple/site:sha-abc;0.0.0.0:443->443/tcp\n");
  poser("etc/passwd", "root:x:0:0:root:/root:/bin/bash\n");
  poser("etc/group", "docker:x:999:\n");
  poser("etc/ssh/sshd_config", "PasswordAuthentication no\n");
  poser("etc/crontab", "# commentaire\n0 3 * * * root /opt/sauvegarde.sh MOTDEPASSE=sentinelle\n");
  poser("root/.ssh/authorized_keys", "ssh-ed25519 AAAAEXEMPLE essai\n");
  processus(101, "/usr/sbin/sshd");
  processus(102, "/usr/local/bin/node");
});

afterEach(() => rmSync(racine, { recursive: true, force: true }));

describe("contrôle du serveur du site", () => {
  it("sans référence : alerte claire, et rien n'est créé à sa place", () => {
    const r = jouer();
    expect(r).toMatchObject({ sortie: ABSENTE, code: 1 });
    expect(existsSync(join(dossier(), "reference.txt"))).toBe(false);
    expect(existsSync(join(dossier(), "reference.proposee.txt"))).toBe(false);
  });

  it("une référence inscriptible par un autre compte ne vaut rien", () => {
    adopter();
    chmodSync(join(dossier(), "reference.txt"), 0o666);
    expect(jouer().sortie).toBe(ABSENTE);
  });

  it("serveur conforme : rien à signaler, et la mise en ligne suivante reste verte", () => {
    adopter();
    expect(jouer()).toMatchObject({ sortie: "rien à signaler", code: 0 });
    poser("docker.txt", "appsite-101010101010;ghcr.io/exemple/site:sha-def;0.0.0.0:443->443/tcp\n");
    expect(jouer()).toMatchObject({ sortie: "rien à signaler", code: 0 });
    // Second format de Coolify : date et heure séparées par un T.
    poser(
      "docker.txt",
      "appsite-20261230T213625;ghcr.io/exemple/site:sha-ghi;0.0.0.0:443->443/tcp\n",
    );
    expect(jouer()).toMatchObject({ sortie: "rien à signaler", code: 0 });
  });

  it("un programme témoin inconnu déclenche l'alerte, sans rien dire en public", () => {
    adopter();
    processus(200, "/opt/temoin/programme-temoin");
    const r = jouer();
    expect(r).toMatchObject({ sortie: "1 écart, détail sur le serveur", code: 1 });
    expect(r.erreur).toBe("");
    expect(compteRendu()).toContain("programme|/opt/temoin/programme-temoin");
  });

  it.each([
    ["depuis /tmp", "/tmp/temoin", []],
    ["depuis /dev/shm", "/dev/shm/temoin", []],
    ["d'un fichier effacé", "/usr/bin/temoin (deleted)", []],
    ["en mémoire", "/memfd:temoin (deleted)", []],
    ["script de /tmp", "/usr/bin/bash", ["bash", "-x", "/tmp/temoin.sh"]],
    ["minage", "/usr/sbin/sshd", ["xmrig", "--url", "stratum+tcp://exemple"]],
  ])("rougit toujours : %s, même inscrit à la référence", (_nom, exe, args) => {
    processus(300, exe, args.length ? args : [exe]);
    adopter();
    poser(
      "root/controle-serveur-site/reference.txt",
      `${readFileSync(join(dossier(), "reference.txt"), "utf8")}suspect|*\nsuspect|*temoin*\nsuspect|*minage*\n`,
      0o600,
    );
    const r = jouer();
    expect(r.code).toBe(1);
    expect(r.sortie).toMatch(/^\d+ écarts?, détail sur le serveur$/);
    expect(compteRendu()).toContain("suspect|");
  });

  it.each([
    ["port ouvert", "tcp.txt", "LISTEN 0 1 0.0.0.0:4444 0.0.0.0:*\n", "port|tcp|4444"],
    ["conteneur", "docker.txt", "intrus;exemple/inconnu:1;\n", "conteneur|intrus|exemple/inconnu"],
    [
      "tâche programmée",
      "etc/cron.d/intrus",
      "* * * * * root /opt/x\n",
      "tache|/etc/cron.d/intrus|",
    ],
    ["clé SSH", "root/.ssh/authorized_keys", "ssh-ed25519 AAAAINTRUS x\n", "cle|root|"],
    ["compte", "etc/passwd", "intrus:x:0:0::/root:/bin/sh\n", "compte|intrus|0|/bin/sh"],
  ])("signale : %s en trop", (_nom, fichier, ajout, attendu) => {
    adopter();
    mkdirSync(join(racine, fichier, ".."), { recursive: true });
    writeFileSync(join(racine, fichier), ajout, { flag: "a" });
    expect(jouer().code).toBe(1);
    expect(compteRendu()).toContain(attendu);
  });

  const ajouterReference = (ligne: string) =>
    writeFileSync(join(dossier(), "reference.txt"), `${ligne}\n`, { flag: "a" });
  const casser = (outil: string) => poser(`bin/${outil}`, "#!/bin/sh\nexit 1\n", 0o755);

  it.each([
    ["option à valeur", "/usr/bin/python3", ["python3", "-W", "ignore", "/tmp/t.py"], "/"],
    ["bash -e", "/usr/bin/bash", ["bash", "-e", "/tmp/t.sh"], "/"],
    ["bash +x", "/usr/bin/bash", ["bash", "+x", "/tmp/t.sh"], "/"],
    ["bash -eo", "/usr/bin/bash", ["bash", "-eo", "pipefail", "/tmp/t.sh"], "/"],
    ["module préchargé", "/usr/bin/node", ["node", "-r", "/tmp/t.js", "/app/s.js"], "/"],
    ["double barre", "/usr/bin/python3", ["python3", "//tmp/t.py"], "/"],
    ["détour", "/usr/bin/python3", ["python3", "/opt/../tmp/t.py"], "/"],
    ["relatif", "/usr/bin/python3", ["python3", "../tmp/t.py"], "/opt"],
    ["par /proc/self/cwd", "/usr/bin/python3", ["python3", "/proc/self/cwd/t.py"], "/tmp"],
    ["par /var/run", "/usr/bin/python3", ["python3", "/var/run/user/0/t.py"], "/"],
    ["par /var/lock", "/usr/bin/python3", ["python3", "/var/lock/t.py"], "/"],
  ])("un script temporaire ne se cache pas : %s", (_nom, exe, args, cwd) => {
    processus(300, exe, args, cwd);
    adopter();
    expect(jouer()).toMatchObject({ sortie: "1 écart, détail sur le serveur", code: 1 });
    expect(compteRendu()).toContain("suspect|script d'un dossier temporaire|");
  });

  it.each([
    ["commande en ligne", "/usr/bin/dash", ["sh", "-ec", "node /app/x.js"], "/tmp"],
    ["donnée passée au script", "/usr/bin/bash", ["bash", "-x", "/opt/a.sh", "/tmp/d"], "/"],
  ])("pas de fausse alerte : %s", (_nom, exe, args, cwd) => {
    processus(300, exe, args, cwd);
    adopter();
    expect(jouer().sortie).toBe("rien à signaler");
  });

  it("un programme dont le fil principal est terminé se lit par ses autres fils", () => {
    adopter();
    poser("proc/400/cmdline", "");
    poser("proc/400/status", "State:\tZ (zombie)\n");
    poser("proc/400/task/401/cmdline", "temoin\0");
    symlinkSync("/tmp/temoin", join(racine, "proc/400/task/401/exe"));
    writeFileSync(join(racine, "ps.txt"), "400 400\n", { flag: "a" });
    expect(jouer().code).toBe(1);
    expect(compteRendu()).toContain("suspect|lancé d'un dossier temporaire|/tmp/temoin");
  });

  it.each(["*", "programme|*", "programme|/*", "*programme*"])(
    "un motif trop large est ignoré, et dit : %s",
    (motif) => {
      adopter();
      ajouterReference(motif);
      processus(300, "/opt/temoin");
      expect(jouer().sortie).toBe("1 écart, détail sur le serveur");
      expect(compteRendu()).toContain(`motif trop large, ignoré : ${motif}`);
    },
  );

  it("un motif précis reste permis ; un nom relevé avec « * » n'en devient pas un", () => {
    processus(300, "/opt/exemple/*");
    adopter();
    expect(jouer().sortie).toBe("rien à signaler");
    processus(301, "/opt/exemple/temoin");
    expect(jouer().sortie).toBe("1 écart, détail sur le serveur");
    ajouterReference("programme|/opt/exemple/*");
    expect(jouer().sortie).toBe("rien à signaler");
  });

  it("la proposition montre les éléments suspects en commentaire, sans les admettre", () => {
    processus(300, "/tmp/temoin");
    adopter();
    expect(readFileSync(join(dossier(), "reference.txt"), "utf8")).toMatch(
      /^# À EXAMINER : suspect\|.*\/tmp\/temoin$/m,
    );
    expect(jouer().code).toBe(1);
  });

  it.each(["sort", "awk"])("un outil en échec n'est jamais « rien à signaler » : %s", (outil) => {
    adopter();
    casser(outil);
    const r = jouer();
    expect(r.code).not.toBe(0);
    expect(r.sortie).not.toBe("rien à signaler");
  });

  it("signale une clé posée pour un compte dont le foyer est la racine", () => {
    poser("etc/passwd", "root:x:0:0:root:/root:/bin/bash\nsvc:x:998:998::/:/usr/sbin/nologin\n");
    adopter();
    poser(".ssh/authorized_keys", "ssh-ed25519 AAAAINTRUS x\n");
    expect(jouer().code).toBe(1);
    expect(compteRendu()).toContain("cle|svc|");
  });

  it.each(["temoin.socket", "temoin.path"])(
    "signale une unité qui en réveille une autre : %s",
    (u) => {
      adopter();
      poser(`etc/systemd/system/${u}`, "[Unit]\n");
      expect(jouer().code).toBe(1);
      expect(compteRendu()).toContain(`unite|/etc/systemd/system/${u}|`);
    },
  );

  it("une commande qui échoue n'est jamais « rien à signaler »", () => {
    adopter();
    poser("docker-muet", "");
    expect(jouer()).toMatchObject({ sortie: "1 écart, détail sur le serveur", code: 1 });
    expect(compteRendu()).toContain("illisible|conteneurs");
  });

  it("ne recopie pas les lignes de tâches et n'appelle que `docker ps`", () => {
    adopter();
    jouer();
    expect(readFileSync(join(dossier(), "reference.txt"), "utf8")).not.toContain("sentinelle");
    expect(compteRendu()).not.toContain("sentinelle");
    expect(new Set(readFileSync(join(racine, "verbes"), "utf8").trim().split("\n"))).toEqual(
      new Set(["ps"]),
    );
  });
});

describe("contrôle du serveur du site : le script et son workflow", () => {
  const script = codeYaml(SCRIPT);
  const yaml = codeYaml(WORKFLOW);

  it("n'arrête, ne redémarre, n'efface et ne lit aucune variable de conteneur", () => {
    expect(script).not.toMatch(/(^|[;&|(]\s*)(kill|pkill|rm|reboot|shutdown|apt|apt-get)\s/m);
    expect(script).not.toMatch(/systemctl|Config\.Env|printenv|docker (?!ps )[a-z]+/);
  });

  it("le passage planifié reste éteint sans la variable, et le manuel part de main", () => {
    expect(yaml).toContain(
      "github.event_name == 'workflow_dispatch' || vars.CONTROLE_SERVEUR_ACTIF == 'true'",
    );
    expect(yaml).toContain("github.ref == 'refs/heads/main'");
  });

  it("un délai dépassé (job annulé) alerte aussi", () => {
    expect(yaml).toContain("if: failure() || cancelled()");
  });

  it("la liste blanche du journal ne laisse passer que les phrases prévues", () => {
    const motif = /grep -xE '([^']+)'/.exec(yaml)?.[1] ?? "(absent)";
    const filtre = (entree: string) =>
      spawnSync("grep", ["-xE", motif], { input: entree, encoding: "utf8" }).stdout.trim();
    expect(filtre("rien à signaler\n")).toBe("rien à signaler");
    expect(filtre("12 écarts, détail sur le serveur\n")).not.toBe("");
    expect(filtre(`${ABSENTE}\n`)).toBe(ABSENTE);
    expect(filtre("port|tcp|22\n/root/x\n1 écart, détail sur le serveur : 1.2.3.4\n")).toBe("");
  });
});
