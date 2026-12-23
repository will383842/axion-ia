// @vitest-environment node
/**
 * Archive restaurable du crédit XMP (workflow galerie-textes-images.yml) : EXÉCUTÉE, pas lue.
 *
 * Le REFUS c341ebe1 (défaut n° 1) : la commande d'archive (`find -print0 | sort -z | tar --null
 * -T -`) ne pouvait pas tourner dans le conteneur de production, dont le `tar` est celui de
 * BusyBox (node:22-alpine, Dockerfile), et le test d'alors ne cherchait que des chaînes.
 *
 * Ici, sur un faux volume fait de vrais WebP du dépôt :
 *   1. `archive-webp.sh` (liste, taille, inventaire, archiver, verifier) tourne avec le sh et le
 *      tar de l'HÔTE (toujours) et avec ceux de BusyBox, dans node:22-alpine (si Docker répond ;
 *      OBLIGATOIRE sur GitHub Actions, où Docker est présent) ;
 *   2. le vrai `ecrire-xmp` (embarqué par esbuild comme dans le workflow) écrit le crédit XMP ;
 *   3. les lignes « serveur$ » de RETOUR de l'en-tête du workflow sont exécutées telles quelles
 *      (seul le préfixe /root/sauvegardes est redirigé vers un dossier temporaire), et
 *      `sha256sum -c` prouve que chaque fichier a retrouvé ses octets d'origine.
 */
import { execFileSync, spawnSync } from "node:child_process";
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const RACINE_DEPOT = process.cwd();
const SCRIPT = join(RACINE_DEPOT, "scripts/image-bank/archive-webp.sh");
const WF = readFileSync(join(RACINE_DEPOT, ".github/workflows/galerie-textes-images.yml"), "utf8");
const SUR_GITHUB = process.env.GITHUB_ACTIONS === "true";
const U1 = "0a1b2c3d-0000-4000-8000-000000000001";
const U2 = "0a1b2c3d-0000-4000-8000-000000000002";
const SOURCES = [
  "public/illustrations/interventions/un-a-un/dirigeant-vision-strategique/cas-1.webp",
  "public/illustrations/interventions/un-a-un/dirigeant-vision-strategique/cas-3.webp",
];

function sh(cmd: string, opts: { cwd?: string; env?: Record<string, string> } = {}) {
  const r = spawnSync("bash", ["-c", cmd], {
    cwd: opts.cwd,
    env: { ...process.env, ...opts.env },
    encoding: "buffer",
    maxBuffer: 64 * 1024 * 1024,
  });
  return { code: r.status, out: r.stdout, texte: r.stdout.toString(), err: r.stderr.toString() };
}

/** Lignes « serveur$ » de la section credit-xmp de l'en-tête du workflow. */
function lignesRetourXmp(): string[] {
  const entete = WF.split("\nname:")[0] ?? "";
  const section = entete.slice(entete.indexOf("#   credit-xmp :"));
  return [...section.matchAll(/^#\s+serveur\$ (.*)$/gm)].map((m) => m[1] as string);
}

/** Image Alpine (BusyBox) disponible, ou null. Sur GitHub Actions : obligatoire. */
function imageBusybox(): string | null {
  if (spawnSync("docker", ["info"], { stdio: "ignore" }).status !== 0) return null;
  for (const image of ["node:22-alpine", "mirror.gcr.io/library/node:22-alpine"]) {
    if (spawnSync("docker", ["image", "inspect", image], { stdio: "ignore" }).status === 0)
      return image;
  }
  for (const image of ["mirror.gcr.io/library/node:22-alpine", "node:22-alpine"]) {
    if (
      spawnSync("docker", ["pull", "-q", image], { stdio: "ignore", timeout: 240_000 }).status === 0
    )
      return image;
  }
  return null;
}

const IMAGE = imageBusybox();
const UID = `${process.getuid?.() ?? 1000}:${process.getgid?.() ?? 1000}`;

describe("archive-webp.sh : l'environnement d'exécution", () => {
  it("sur GitHub Actions, le tar BusyBox de node:22-alpine est réellement disponible", () => {
    if (SUR_GITHUB)
      expect(IMAGE, "Docker ou node:22-alpine indisponible sur le runner").not.toBeNull();
    else expect(true).toBe(true);
  });

  it.skipIf(!IMAGE)("le tar du conteneur est bien celui de BusyBox, sans --null", () => {
    const r = sh(
      `docker run --rm ${IMAGE} sh -c 'readlink -f "$(command -v tar)"; tar --null -cf - /etc/hostname >/dev/null'`,
    );
    expect(r.texte).toContain("/bin/busybox");
    expect(r.code).not.toBe(0); // l'ancienne commande échouait pour cette raison
  });
});

type Mode = { nom: string; prefixe: (racine: string) => string };

describe.each<Mode>([
  { nom: "hôte (sh, tar et coreutils GNU)", prefixe: () => "" },
  ...(IMAGE
    ? [
        {
          nom: "BusyBox (node:22-alpine, comme le conteneur de production)",
          prefixe: (racine: string) =>
            `docker run --rm -i -u ${UID} -v ${racine}:${racine} -v ${SCRIPT}:/s/archive-webp.sh:ro ${IMAGE} `,
        },
      ]
    : []),
])("archive-webp.sh sous $nom", ({ prefixe }) => {
  let base: string;
  let volume: string;
  let s: string;
  beforeAll(() => {
    base = mkdtempSync(join(tmpdir(), "archive-webp-"));
    volume = join(base, "volume");
    for (const d of [U1, U2, ".import-tmp"]) mkdirSync(join(volume, d), { recursive: true });
    copyFileSync(SOURCES[0]!, join(volume, U1, "image-lg.webp"));
    copyFileSync(SOURCES[1]!, join(volume, U1, "image-md.webp"));
    copyFileSync(SOURCES[0]!, join(volume, U2, "image-lg.webp"));
    writeFileSync(
      join(base, "manifeste.json"),
      JSON.stringify({ [`${U1}/image-md.webp`]: "s", [`${U1}/image-lg.webp`]: "s" }),
    );
    s = prefixe(base) ? "sh /s/archive-webp.sh" : `sh ${SCRIPT}`;
  });
  afterAll(() => rmSync(base, { recursive: true, force: true }));
  const run = (args: string) => sh(`${prefixe(base)}${s} ${args}`);

  it("liste = clés du manifeste, triées ; refuse un nom hors format", () => {
    const r = run(`liste ${base}/manifeste.json`);
    expect(r.code, r.err).toBe(0);
    expect(r.texte).toBe(`${U1}/image-lg.webp\n${U1}/image-md.webp\n`);
    writeFileSync(join(base, "liste.txt"), r.texte);
    writeFileSync(join(base, "mauvais.json"), JSON.stringify({ [`${U1}/a b.webp`]: "s" }));
    expect(run(`liste ${base}/mauvais.json`).code).not.toBe(0);
  });

  it("taille, inventaire et archive ; la vérification compare les noms à la liste", () => {
    const t = run(`taille-ko ${volume} ${base}/liste.txt`);
    expect(t.code, t.err).toBe(0);
    expect(Number(t.texte)).toBeGreaterThan(20);
    const inv = run(`inventaire ${volume} ${base}/liste.txt`);
    expect(inv.code, inv.err).toBe(0);
    expect(inv.texte.trim().split("\n")).toHaveLength(2);
    writeFileSync(join(base, "inventaire.sha256"), inv.texte);
    const a = run(`archiver ${volume} ${base}/liste.txt`);
    expect(a.code, a.err).toBe(0);
    writeFileSync(join(base, "webp-avant.tar"), a.out);
    const v = run(`verifier ${base}/webp-avant.tar ${base}/liste.txt`);
    expect(v.code, v.err).toBe(0);
    expect(v.texte).toContain("2 fichiers, noms identiques à la liste");
  });

  it("verifier refuse une archive tronquée et une archive à laquelle il manque un nom", () => {
    const tar = readFileSync(join(base, "webp-avant.tar"));
    writeFileSync(join(base, "tronquee.tar"), tar.subarray(0, 700));
    expect(run(`verifier ${base}/tronquee.tar ${base}/liste.txt`).code).not.toBe(0);
    writeFileSync(join(base, "un.txt"), `${U1}/image-lg.webp\n`);
    const r = run(`archiver ${volume} ${base}/un.txt`);
    writeFileSync(join(base, "partielle.tar"), r.out);
    expect(run(`verifier ${base}/partielle.tar ${base}/liste.txt`).code).not.toBe(0);
  });

  it("refuse un fichier listé absent, et une liste vide", () => {
    writeFileSync(join(base, "absent.txt"), `${U2}/image-md.webp\n`);
    expect(run(`archiver ${volume} ${base}/absent.txt`).code).not.toBe(0);
    writeFileSync(join(base, "vide.txt"), "");
    expect(run(`inventaire ${volume} ${base}/vide.txt`).code).not.toBe(0);
  });
});

describe.skipIf(!IMAGE)(
  "cycle complet sous BusyBox : archive, écriture XMP réelle, RETOUR de l'en-tête",
  () => {
    let base: string;
    let C: string;
    const R = "/var/data/image-bank";
    const H = "20261203T000000Z-1-1";
    let sauvegardes: string;
    let dest: string;
    const dx = (cmd: string) => sh(`docker exec ${C} sh -c '${cmd}'`);

    beforeAll(() => {
      base = mkdtempSync(join(tmpdir(), "cycle-xmp-"));
      sauvegardes = join(base, "sauvegardes");
      dest = join(sauvegardes, "galerie-textes-images", H);
      mkdirSync(dest, { recursive: true });
      mkdirSync(join(base, "gti/docs/image-bank/williams"), { recursive: true });
      // ecrire-xmp embarqué exactement comme l'étape « Embarquer ecrire-xmp.mts en un fichier ».
      const req = createRequire(import.meta.url);
      const esbuild = createRequire(req.resolve("tsx/package.json"))("esbuild");
      esbuild.buildSync({
        entryPoints: [join(RACINE_DEPOT, "scripts/image-bank/ecrire-xmp.mts")],
        bundle: true,
        platform: "node",
        format: "cjs",
        target: "node22",
        outfile: join(base, "gti/ecrire-xmp.cjs"),
        logLevel: "error",
      });
      copyFileSync(SCRIPT, join(base, "gti/archive-webp.sh"));
      copyFileSync(
        join(RACINE_DEPOT, "docs/image-bank/williams/fiches.json"),
        join(base, "gti/docs/image-bank/williams/fiches.json"),
      );
      C = `galerie-archive-${process.pid}`;
      spawnSync("docker", ["rm", "-f", "-v", C], { stdio: "ignore" });
      // Volume Docker nommé, utilisateur non root : la situation du conteneur de production.
      execFileSync("docker", [
        ...["run", "-d", "--name", C, "-u", "1001:1001", "--mount", `type=volume,dst=${R}`],
        ...[IMAGE as string, "sleep", "600"],
      ]);
      execFileSync("docker", ["cp", join(base, "gti"), `${C}:/tmp/gti-${H}`]);
      execFileSync("docker", ["cp", SOURCES[0]!, `${C}:/tmp/a.webp`]);
      execFileSync("docker", ["cp", SOURCES[1]!, `${C}:/tmp/b.webp`]);
      const prep = sh(
        `docker exec -u 0 ${C} sh -c 'mkdir -p ${R}/${U1} ${R}/${U2} && cp /tmp/a.webp ${R}/${U1}/image-lg.webp && cp /tmp/b.webp ${R}/${U1}/image-md.webp && cp /tmp/a.webp ${R}/${U2}/image-lg.webp && chown -R 1001:1001 ${R} /tmp/gti-${H} && chmod 644 ${R}/*/*.webp'`,
      );
      expect(prep.code, prep.err).toBe(0);
      const m = JSON.stringify({ [`${U1}/image-lg.webp`]: "s", [`${U1}/image-md.webp`]: "s" });
      execFileSync("docker", ["exec", "-i", C, "sh", "-c", `cat > /tmp/gti-${H}-manifeste.json`], {
        input: m,
      });
    }, 300_000);
    afterAll(() => {
      spawnSync("docker", ["rm", "-f", "-v", C], { stdio: "ignore" });
      rmSync(base, { recursive: true, force: true });
    });

    it("les commandes des étapes du workflow, puis l'écriture, puis le retour rendent les octets d'origine", () => {
      const G = `/tmp/gti-${H}`;
      // Étape « Liste, espace disque et preuve d'archive » : rien n'est écrit.
      expect(dx(`sh ${G}/archive-webp.sh liste ${G}-manifeste.json > ${G}-liste.txt`).code).toBe(0);
      const preuve = sh(
        `docker exec ${C} sh ${G}/archive-webp.sh archiver '${R}' ${G}-liste.txt | tar -tf - | sed 's#^\\./##' | sort`,
      );
      expect(preuve.texte).toBe(`${U1}/image-lg.webp\n${U1}/image-md.webp\n`);
      // Étapes « Inventaire avant écriture » et « Archive restaurable ».
      writeFileSync(join(dest, "liste.txt"), dx(`cat ${G}-liste.txt`).out);
      const inv = sh(`docker exec ${C} sh ${G}/archive-webp.sh inventaire '${R}' ${G}-liste.txt`);
      expect(inv.code, inv.err).toBe(0);
      writeFileSync(join(dest, "inventaire-avant.sha256"), inv.out);
      const tar = sh(`docker exec ${C} sh ${G}/archive-webp.sh archiver '${R}' ${G}-liste.txt`);
      expect(tar.code, tar.err).toBe(0);
      writeFileSync(join(dest, "webp-avant.tar"), tar.out);
      const v = sh(`sh ${SCRIPT} verifier '${dest}/webp-avant.tar' '${dest}/liste.txt'`);
      expect(v.code, v.err).toBe(0);
      writeFileSync(join(dest, "ARCHIVE-VERIFIEE"), "");
      const horsListe = dx(`sha256sum ${R}/${U2}/image-lg.webp`).texte;

      // Étape « Écrire le crédit XMP » : le vrai script, sous l'utilisateur du conteneur.
      const ecrit = sh(
        `docker exec -w ${G} ${C} node ./ecrire-xmp.cjs --dir='${R}' --manifeste=${G}-manifeste.json --appliquer --annee=2026`,
      );
      expect(ecrit.code, ecrit.err).toBe(0);
      expect(ecrit.texte).toContain("2 écrits");
      expect(dx(`grep -c creativecommons ${R}/${U1}/image-lg.webp`).texte.trim()).toBe("1");
      const apres = sh(
        `docker exec -i -w ${R} ${C} sha256sum -c -s - < '${dest}/inventaire-avant.sha256'`,
      );
      expect(apres.code, "l'écriture devait changer les octets").not.toBe(0);

      // RETOUR : les lignes « serveur$ » de l'en-tête, telles quelles.
      const lignes = lignesRetourXmp();
      expect(lignes.length).toBe(4);
      expect(lignes.join("\n")).not.toMatch(/-u 0/);
      const script = lignes.map((l) => l.replaceAll("/root/sauvegardes", sauvegardes)).join("\n");
      const retour = sh(`set -euo pipefail\n${script}`, { env: { C, H } });
      expect(retour.code, retour.err).toBe(0);
      expect(dx(`grep -c creativecommons ${R}/${U1}/image-lg.webp`).texte.trim()).toBe("0");
      expect(dx(`sha256sum ${R}/${U2}/image-lg.webp`).texte).toBe(horsListe);
      // Les fichiers rétablis restent à l'utilisateur du conteneur.
      expect(dx(`stat -c %u ${R}/${U1}/image-lg.webp ${R}/${U1}/image-md.webp`).texte).toBe(
        "1001\n1001\n",
      );
    }, 300_000);

    it("sans le témoin ARCHIVE-VERIFIEE, le retour s'arrête avant d'écrire", () => {
      rmSync(join(dest, "ARCHIVE-VERIFIEE"));
      const script = lignesRetourXmp()
        .map((l) => l.replaceAll("/root/sauvegardes", sauvegardes))
        .join("\n");
      const r = sh(`set -euo pipefail\n${script}`, { env: { C, H } });
      expect(r.code).not.toBe(0);
      expect(existsSync(join(dest, "webp-avant.tar"))).toBe(true);
    });
  },
);
