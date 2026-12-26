// @vitest-environment node
/**
 * `ecrire-xmp.mts` EMBARQUÉ en un fichier, comme le fait `galerie-textes-images.yml`, puis exécuté
 * hors de tout `node_modules`. Sans Docker, donc joué partout : `galerie-archive-webp.spec.ts`, qui
 * embarque aussi ce script, saute son cycle complet quand Docker est absent. C'est ainsi que des
 * `await` au premier niveau, refusés par le format cjs, n'ont été vus qu'en CI (#4780).
 */
import { spawnSync } from "node:child_process";
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import sharp from "sharp";
import { afterAll, beforeAll, beforeEach, expect, it } from "vitest";
import { xmpBanque } from "@/server/image-bank/xmp-banque";
import { ajouterXmpWebp, lireXmpWebp } from "@/server/image-bank/xmp-webp";

const DEPOT = process.cwd();
const IA = "axion-ia-connexion-outils-crm-erp-ia-automatisation-donnees";
const SOURCE = "public/illustrations/interventions/un-a-un/dirigeant-vision-strategique/cas-1.webp";

function sharpVisibleDepuis(dossier: string): boolean {
  try {
    createRequire(join(dossier, "package.json")).resolve("sharp");
    return true;
  } catch {
    return false;
  }
}

let base: string;
let volume: string;
const fichier = (nom: string) => join(volume, `${nom}.webp`);
const lancer = (...args: string[]) => {
  const r = spawnSync("node", ["./ecrire-xmp.cjs", `--dir=${volume}`, ...args], {
    cwd: base,
    encoding: "utf8",
    env: { ...process.env, NODE_PATH: "" },
  });
  return { code: r.status, texte: `${r.stdout}${r.stderr}` };
};
/** Octet pour octet, par `equals` : `toEqual` sur des mégaoctets prend près d'une minute. */
const identiques = (a: Buffer, b: Buffer) => expect(a.equals(b)).toBe(true);
const pixels = (f: Buffer) => sharp(f).ensureAlpha().raw().toBuffer();

/** Ancien crédit, tel que posé avant la correction : « Axion IA SAS » et CC BY. */
const avecAncienCredit = (source: Buffer) =>
  ajouterXmpWebp(
    source,
    xmpBanque({
      creditText: "Axion IA SAS",
      createur: "Axion IA SAS",
      titulaire: "Axion IA SAS",
      copyrightNotice: "© 2025 Axion IA SAS",
      licenseUrl: "https://creativecommons.org/licenses/by/4.0/",
      ficheUrl: "https://axion-ia.com/fr/galerie/exemple",
    }),
  );

beforeAll(() => {
  base = mkdtempSync(join(tmpdir(), "xmp-embarque-"));
  volume = join(base, "volume");
  mkdirSync(join(base, "docs/image-bank/williams"), { recursive: true });
  copyFileSync(
    join(DEPOT, "docs/image-bank/williams/fiches.json"),
    join(base, "docs/image-bank/williams/fiches.json"),
  );
  // Mêmes options que l'étape « Embarquer ecrire-xmp.mts en un fichier » du workflow.
  const esbuild = createRequire(createRequire(import.meta.url).resolve("tsx/package.json"))(
    "esbuild",
  );
  esbuild.buildSync({
    entryPoints: [join(DEPOT, "scripts/image-bank/ecrire-xmp.mts")],
    bundle: true,
    platform: "node",
    format: "cjs",
    target: "node22",
    outfile: join(base, "ecrire-xmp.cjs"),
    logLevel: "error",
  });
}, 60_000);
beforeEach(() => {
  rmSync(volume, { recursive: true, force: true });
  mkdirSync(volume);
});
afterAll(() => rmSync(base, { recursive: true, force: true }));

it("le crédit ordinaire s'écrit sans sharp à portée", () => {
  copyFileSync(join(DEPOT, SOURCE), fichier("exemple"));
  const r = lancer("--appliquer", "--annee=2026", `--app=${base}`);
  expect(r.code, r.texte).toBe(0);
  expect(r.texte).toContain("1 écrits");
  expect(lireXmpWebp(readFileSync(fichier("exemple")))).toContain("creativecommons");
});

it("--retouche : essai sans écriture, puis crédit corrigé et droits retirés, mêmes pixels", async () => {
  const ordinaire = avecAncienCredit(readFileSync(join(DEPOT, SOURCE)));
  const ia = avecAncienCredit(readFileSync(join(DEPOT, "public/images", `${IA}.webp`)));
  writeFileSync(fichier("exemple"), ordinaire);
  writeFileSync(fichier(IA), ia);

  const essai = lancer("--retouche", `--app=${DEPOT}`);
  expect(essai.code, essai.texte).toBe(0);
  expect(essai.texte).toContain("2 WebP à écrire");
  identiques(readFileSync(fichier("exemple")), ordinaire);
  identiques(readFileSync(fichier(IA)), ia);

  const ecrit = lancer("--retouche", "--appliquer", `--app=${DEPOT}`);
  expect(ecrit.code, ecrit.texte).toBe(0);
  expect(ecrit.texte).toContain("2 écrits");
  const apres = readFileSync(fichier("exemple"));
  expect(lireXmpWebp(apres)).toContain("<photoshop:Credit>Axion-IA.com</photoshop:Credit>");
  expect(lireXmpWebp(apres)).toContain("© 2025 Axion IA SAS");
  const apresIa = readFileSync(fichier(IA));
  expect(lireXmpWebp(apresIa)).not.toMatch(/creativecommons|©/);
  identiques(await pixels(apres), await pixels(ordinaire));
  identiques(await pixels(apresIa), await pixels(ia));
}, 30_000);

it("--retouche sans sharp : échec clair, aucun fichier touché", (ctx) => {
  // Un poste peut avoir un sharp dans un dossier PARENT du dossier temporaire : cas impossible à jouer.
  if (sharpVisibleDepuis(base)) return ctx.skip();
  const ancien = avecAncienCredit(readFileSync(join(DEPOT, SOURCE)));
  writeFileSync(fichier("exemple"), ancien);
  const r = lancer("--retouche", "--appliquer", `--app=${base}`);
  expect(r.code).toBe(1);
  expect(r.texte).toContain("--retouche exige sharp");
  identiques(readFileSync(fichier("exemple")), ancien);
});
