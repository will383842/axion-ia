/**
 * Écrit le crédit et la licence (XMP) dans les fichiers WebP DÉJÀ existants de la banque d'images
 * (lot L7 du plan hub-2027). EN ESSAI PAR DÉFAUT : sans `--appliquer`, rien n'est écrit.
 *
 *   tsx scripts/image-bank/ecrire-xmp.mts --dir=public/images
 *   tsx scripts/image-bank/ecrire-xmp.mts --dir=public/images --appliquer --annee=2026
 *   tsx scripts/image-bank/ecrire-xmp.mts --dir=<volume> --manifeste=slugs.json --appliquer --annee=2026
 *
 * - `--dir` : dossier parcouru (récursif). Sans `--manifeste`, le slug est le nom du fichier sans
 *   extension ni suffixe `-thumb` (convention de `public/images/`).
 * - `--manifeste` : JSON `{ "<chemin relatif à --dir>": "<slug>" }`, pour un volume dont les
 *   fichiers se nomment `<uuid>/md.webp` (le slug vient alors d'une lecture en base faite à part).
 * - `--annee` : année du `copyrightNotice`. OBLIGATOIRE avec `--appliquer` : elle doit être celle de
 *   `publishedAt` côté JSON-LD, et ce script n'a aucun moyen de la lire.
 *
 * Ce que le script NE FAIT PAS : aucune écriture en base, aucun appel réseau, aucune copie. Seuls
 * les `.webp` sont traités : un `.avif` est compté « ignoré ». Écriture en place (fichier
 * temporaire voisin puis renommage), pour ne pas doubler l'espace disque (règles disque d'AGENTS.md).
 *
 * Un logo et une photo du fondateur sont « réservés » : jamais écrits ici, ce script pose CC BY.
 * Une image faite par IA (liste `images-ia`) n'annonce aucune licence : jamais de CC BY non plus.
 *
 * `--retouche` (essai à blanc par défaut aussi) ne crédite rien de neuf, il corrige l'existant :
 *   1. `photoshop:Credit` « Axion IA SAS » devient « Axion-IA.com » ; l'année, la phrase « © » et le
 *      reste du XMP ne changent pas. Un crédit au nom d'une personne ou d'un tiers est laissé.
 *   2. Image faite par IA : licence et « © » retirés (XMP remplacé par crédit et source ; bloc EXIF
 *      qui porte « © » retiré).
 * Chaque fichier est décodé avant et après : au moindre écart de pixels, il n'est pas remplacé.
 *
 * Le workflow `galerie-textes-images.yml` embarque ce script en UN fichier CommonJS, joué hors de
 * tout `node_modules`. Donc : aucun `await` au premier niveau, et `sharp` (module natif, impossible
 * à embarquer) n'est chargé que par `--retouche`, depuis le dossier courant ou `--app` (« /app »,
 * l'application dans le conteneur, par défaut). Garde : tests/unit/ci/ecrire-xmp-embarque.spec.ts.
 *
 * ⚠️ Réécrire un fichier change SON contenu donc, à terme, son `fileHash` et le `?v=` de toutes ses
 * URLs. Ce script ne touche pas la base : le recalcul des empreintes est une étape à part, à faire
 * UNE SEULE FOIS, en un seul lot, avec l'accord de Will.
 */
import { createHash } from "node:crypto";
import {
  chmodSync,
  closeSync,
  fsyncSync,
  openSync,
  readdirSync,
  readFileSync,
  renameSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { createRequire } from "node:module";
import { join, relative } from "node:path";
import type sharp from "sharp";
import { imageEstUnLogo } from "../../src/content/galerie/classement";
import { imageEstFaiteParIa } from "../../src/content/galerie/images-ia";
import { estPhotoDuFondateur } from "../../src/content/galerie/photos-fondateur";
import { cibleSlugGalerie } from "../../src/lib/galerie/redirections-g9-3";
import { PREFIXE_SLUG_PHOTO_FONDATEUR } from "../../src/server/image-bank/droits-reserves";
import {
  copyrightNoticeBanque,
  xmpBanque,
  xmpSansLicence,
} from "../../src/server/image-bank/xmp-banque";
import { ajouterXmpWebp, lireXmpWebp, retirerExifWebp } from "../../src/server/image-bank/xmp-webp";

const SITE = "https://axion-ia.com";
const LICENCE_URL = "https://creativecommons.org/licenses/by/4.0/";
const TITULAIRE = "Axion IA SAS";
const CREDIT = "Axion-IA.com";

const args = new Map(
  process.argv.slice(2).map((a) => {
    const [k, v] = a.replace(/^--/, "").split("=");
    return [k as string, v ?? "true"] as const;
  }),
);
const appliquer = args.get("appliquer") === "true";
const retouche = args.get("retouche") === "true";
const dir = args.get("dir");
const manifestePath = args.get("manifeste");
const annee = Number(args.get("annee"));

if (!dir) {
  console.error("Usage : --dir=<dossier> [--manifeste=<json>] [--appliquer --annee=<AAAA>]");
  process.exit(2);
}
// La retouche garde l'année écrite dans chaque fichier : elle n'en demande aucune.
if (appliquer && !retouche && !(Number.isInteger(annee) && annee >= 2024 && annee <= 2100)) {
  console.error("--appliquer exige --annee=<AAAA> (année de publication, voir l'en-tête).");
  process.exit(2);
}
const anneeAffichee = Number.isInteger(annee) && annee > 0 ? annee : new Date().getFullYear();

const manifeste: Record<string, string> | null = manifestePath
  ? (JSON.parse(readFileSync(manifestePath, "utf8")) as Record<string, string>)
  : null;

// Fiches Williams : le crédit porte le nom de la personne (docs/image-bank/williams/fiches.json).
const fiches = JSON.parse(
  readFileSync(join(process.cwd(), "docs/image-bank/williams/fiches.json"), "utf8"),
) as Array<{ slug: string; credit: string; copyright: string }>;
const ficheDe = new Map(fiches.map((f) => [f.slug, f]));

function* parcourir(d: string): Generator<string> {
  for (const nom of readdirSync(d)) {
    const chemin = join(d, nom);
    if (statSync(chemin).isDirectory()) yield* parcourir(chemin);
    else yield chemin;
  }
}

/** Écriture en place : fichier temporaire voisin, droits conservés, puis renommage. */
function remplacer(chemin: string, sortie: Buffer): void {
  const tmp = `${chemin}.xmp-tmp`;
  const modeOrigine = statSync(chemin).mode & 0o7777;
  writeFileSync(tmp, sortie);
  chmodSync(tmp, modeOrigine); // droits du fichier remplacé conservés explicitement
  const fd = openSync(tmp, "r+");
  try {
    fsyncSync(fd); // contenu sur disque avant que le renommage ne remplace l'original
  } finally {
    closeSync(fd);
  }
  renameSync(tmp, chemin);
}

/** `sharp` de l'application : jamais importé en tête, le crédit ordinaire doit marcher sans lui. */
function chargerSharp(): typeof sharp {
  const dossiers = [process.cwd(), args.get("app") ?? "/app"];
  for (const dossier of dossiers) {
    const requerir = createRequire(join(dossier, "package.json"));
    try {
      requerir.resolve("sharp");
    } catch {
      continue; // absent de ce dossier : on essaie le suivant
    }
    const charge = requerir("sharp") as typeof sharp & { default?: typeof sharp };
    return charge.default ?? charge;
  }
  throw new Error(`--retouche exige sharp, introuvable depuis ${dossiers.join(" et ")}.`);
}

async function pixels(lire: typeof sharp, fichier: Buffer): Promise<string> {
  const { data, info } = await lire(fichier)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  return `${info.width}x${info.height}:${createHash("sha256").update(data).digest("hex")}`;
}

/** Le fichier corrigé, ou `null` s'il n'y a rien à corriger. */
async function retoucher(
  lire: typeof sharp,
  fichier: Buffer,
  slug: string,
): Promise<Buffer | null> {
  const xmp = lireXmpWebp(fichier);
  if (imageEstFaiteParIa(slug)) {
    const { exif } = await lire(fichier).metadata();
    const exifAvecDroits = /©|\(C\)/.test(exif?.toString("utf8") ?? "");
    if (!exifAvecDroits && !/creativecommons|©|CopyrightOwner/.test(xmp ?? "")) return null;
    const lu = (motif: RegExp) => motif.exec(xmp ?? "")?.[1];
    const credit = lu(/<photoshop:Credit>([^<]*)</);
    return ajouterXmpWebp(
      retirerExifWebp(fichier),
      xmpSansLicence({
        creditText: !credit || credit === TITULAIRE ? CREDIT : credit,
        createur: lu(/<dc:creator><rdf:Seq><rdf:li>([^<]*)</) ?? TITULAIRE,
        ficheUrl:
          lu(/<plus:LicensorURL>([^<]*)</) ??
          `${SITE}/fr/galerie/${cibleSlugGalerie(slug) ?? slug}`,
      }),
    );
  }
  const avant = `<photoshop:Credit>${TITULAIRE}</photoshop:Credit>`;
  if (!xmp?.includes(avant)) return null;
  return ajouterXmpWebp(
    fichier,
    xmp.replace(avant, `<photoshop:Credit>${CREDIT}</photoshop:Credit>`),
  );
}

async function main(dossier: string): Promise<number> {
  const bilan = {
    sansLicence: 0,
    aEcrire: 0,
    ecrits: 0,
    avif: 0,
    sansSlug: 0,
    erreurs: 0,
    ignores: 0,
    reserves: 0,
  };
  const lire = retouche ? chargerSharp() : null;
  for (const chemin of parcourir(dossier)) {
    const rel = relative(dossier, chemin).split("\\").join("/");
    if (/\.avif$/i.test(rel)) {
      bilan.avif++;
      continue;
    }
    if (!/\.webp$/i.test(rel)) {
      bilan.ignores++;
      continue;
    }
    const slugBrut = manifeste
      ? manifeste[rel]
      : (rel.split("/").pop() ?? "").replace(/\.webp$/i, "").replace(/-thumb$/, "");
    if (!slugBrut) {
      bilan.sansSlug++;
      continue;
    }
    if (lire) {
      try {
        const source = readFileSync(chemin);
        const sortie = await retoucher(lire, source, slugBrut);
        if (!sortie) continue;
        bilan.aEcrire++;
        if (!appliquer) continue;
        if ((await pixels(lire, source)) !== (await pixels(lire, sortie))) {
          throw new Error("pixels ou dimensions différents : non remplacé");
        }
        remplacer(chemin, sortie);
        bilan.ecrits++;
      } catch (e) {
        bilan.erreurs++;
        console.error(`ÉCHEC ${rel} : ${e instanceof Error ? e.message : String(e)}`);
      }
      continue;
    }
    // Un ancien slug redirigé en 301 pointe vers la fiche juste : le lien du crédit suit la cible.
    const slug = cibleSlugGalerie(slugBrut) ?? slugBrut;
    if (
      imageEstUnLogo({ slug }) ||
      estPhotoDuFondateur({ slug, slugCanonique: slugBrut }) ||
      /(^|-)(logo|icone-app)(-|$)/.test(slug) ||
      slug.startsWith(PREFIXE_SLUG_PHOTO_FONDATEUR)
    ) {
      bilan.reserves++;
      continue;
    }
    if (imageEstFaiteParIa(slugBrut) || imageEstFaiteParIa(slug)) {
      bilan.sansLicence++;
      continue;
    }
    const fiche = ficheDe.get(slug);
    const xmp = xmpBanque({
      creditText: CREDIT,
      createur: fiche?.credit ?? TITULAIRE,
      titulaire: fiche?.copyright ?? TITULAIRE,
      copyrightNotice: copyrightNoticeBanque(fiche?.copyright ?? TITULAIRE, anneeAffichee),
      licenseUrl: LICENCE_URL,
      ficheUrl: `${SITE}/fr/galerie/${slug}`,
    });
    bilan.aEcrire++;
    if (!appliquer) continue;
    try {
      remplacer(chemin, ajouterXmpWebp(readFileSync(chemin), xmp));
      bilan.ecrits++;
    } catch (e) {
      bilan.erreurs++;
      console.error(`ÉCHEC ${rel} : ${e instanceof Error ? e.message : String(e)}`);
    }
  }

  console.log(
    `${appliquer ? "APPLIQUÉ" : "ESSAI (rien n'est écrit)"} : ${bilan.aEcrire} WebP à écrire` +
      `${appliquer ? `, ${bilan.ecrits} écrits` : ""}, ${bilan.avif} AVIF ignorés (non gérés),` +
      ` ${bilan.reserves} réservés non touchés, ${bilan.sansLicence} faites par IA non créditées en CC BY, ${bilan.sansSlug} sans slug, ${bilan.ignores} autres fichiers, ${bilan.erreurs} échecs.`,
  );
  if (!appliquer) {
    console.log(
      "Pour écrire : ajouter --appliquer --annee=<AAAA>. Lire l'en-tête du script d'abord.",
    );
  }
  return bilan.erreurs > 0 ? 1 : 0;
}

main(dir).then(
  (code) => process.exit(code),
  (e: unknown) => {
    console.error(`ÉCHEC : ${e instanceof Error ? e.message : String(e)}`);
    process.exit(1);
  },
);
