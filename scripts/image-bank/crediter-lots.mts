/**
 * Écrit le titulaire, le crédit et l'adresse de licence (champs IPTC en XMP) dans les fichiers des
 * lots de `docs/image-bank/<lot>/fiches.json`, puis tient les empreintes à jour.
 *
 *   npx tsx scripts/image-bank/crediter-lots.mts                          # essai : rien n'est écrit
 *   npx tsx scripts/image-bank/crediter-lots.mts --appliquer --annee=2026
 *
 * - Fichiers : `public/images/<slug>.webp`, `<slug>-thumb.webp` et `<slug>.avif`, plus les photos du
 *   fondateur hors lots (`src/content/galerie/fichiers-photos-fondateur.ts`, vignettes et presse).
 * - Rejouable : un fichier dont le XMP est déjà juste n'est pas réécrit. Un 2e passage n'écrit rien.
 * - Un ancien crédit est corrigé dans un WebP, en gardant son année. Dans un AVIF, il est signalé en
 *   échec : `xmp-avif.ts` ne sait qu'ajouter.
 * - Pixels : seul le conteneur change, rien n'est ré-encodé. Chaque fichier est décodé avant et
 *   après ; au moindre écart de pixels ou de dimensions, il n'est pas remplacé.
 * - Licence : celle de la fiche (`licenceDe` de `seed-images.cjs`, la même qu'en base).
 * - `--annee` : pour un fichier sans crédit, année de publication, celle du `copyrightNotice` du JSON-LD.
 * - Empreintes : `docs/image-bank/empreintes-fichiers-lots.json` (SHA-256, la valeur que le semis
 *   écrit dans `fileHash`). Aucune écriture en base : pour les images déjà semées, passer ensuite
 *   `corriger-dimensions.cjs`.
 *
 * Mode d'emploi : docs/image-bank/LICENCES.md. Garde : `tests/unit/seo/credit-fichiers-lots.spec.ts`.
 */
import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import { FICHIERS_PHOTOS_FONDATEUR } from "../../src/content/galerie/fichiers-photos-fondateur";
import { cibleSlugGalerie } from "../../src/lib/galerie/redirections-g9-3";
import {
  estSousDroitsReserves,
  LICENCE_NON_ANNONCEE,
  LICENCE_TOUS_DROITS_RESERVES,
  libelleDroitsReserves,
  mentionDroitsReserves,
} from "../../src/server/image-bank/droits-reserves";
import { ajouterXmpAvif, lireXmpAvif } from "../../src/server/image-bank/xmp-avif";
import {
  copyrightNoticeBanque,
  xmpBanque,
  xmpSansLicence,
} from "../../src/server/image-bank/xmp-banque";
import { ajouterXmpJpeg, lireXmpJpeg } from "../../src/server/image-bank/xmp-jpeg";
import { ajouterXmpWebp, lireXmpWebp } from "../../src/server/image-bank/xmp-webp";

const RACINE = join(fileURLToPath(import.meta.url), "..", "..", "..");
const LOTS = join(RACINE, "docs", "image-bank");
const PUBLIC = join(RACINE, "public");
const EMPREINTES = join(LOTS, "empreintes-fichiers-lots.json");
const CREDIT = "Axion-IA.com";
const SUFFIXES = [".webp", "-thumb.webp", ".avif"];
const CONTENEURS = {
  avif: { lire: lireXmpAvif, ajouter: ajouterXmpAvif },
  jpg: { lire: lireXmpJpeg, ajouter: ajouterXmpJpeg },
  webp: { lire: lireXmpWebp, ajouter: ajouterXmpWebp },
};

interface Fiche {
  slug: string;
  module: string;
  credit: string;
  copyright: string;
  licence?: string;
}
const { licenceDe } = createRequire(import.meta.url)("../seed-images.cjs") as {
  licenceDe: (f: Source) => { licenseType: string; licenseUrl: string | null };
};

const args = process.argv.slice(2);
const inconnus = args.filter((a) => a !== "--appliquer" && !/^--annee=20\d\d$/.test(a));
const appliquer = args.includes("--appliquer");
const annee = Number(args.find((a) => a.startsWith("--annee="))?.slice("--annee=".length));
if (inconnus.length > 0 || (appliquer && !annee)) {
  console.error("Usage : crediter-lots.mts [--appliquer --annee=<AAAA>]");
  process.exit(2);
}

type Source = Pick<Fiche, "slug" | "module" | "credit" | "copyright" | "licence">;

function xmpDe(fiche: Source, annee: number, page?: string): string {
  const { licenseType, licenseUrl } = licenceDe(fiche);
  const reservee = estSousDroitsReserves({ licenseType });
  const slug = cibleSlugGalerie(fiche.slug) ?? fiche.slug;
  const ficheUrl = `https://axion-ia.com/fr/${page ?? `galerie/${slug}`}`;
  // Aucune licence annoncée : crédit et source seulement.
  if (licenseType === LICENCE_NON_ANNONCEE) return xmpSansLicence({ creditText: CREDIT, ficheUrl });
  return xmpBanque({
    creditText: CREDIT,
    createur: fiche.credit,
    titulaire: fiche.copyright,
    copyrightNotice: reservee
      ? mentionDroitsReserves(fiche.copyright, annee, "fr", licenseType)
      : copyrightNoticeBanque(fiche.copyright, annee),
    ...(licenseUrl ? { licenseUrl } : {}),
    ...(reservee
      ? { droitsReserves: true, conditions: libelleDroitsReserves(licenseType, "fr") }
      : {}),
    ficheUrl,
  });
}

async function decoder(fichier: Buffer): Promise<string> {
  const { data, info } = await sharp(fichier)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  return `${info.width}x${info.height}:${createHash("sha256").update(data).digest("hex")}`;
}

const bilan = { aEcrire: 0, ecrits: 0, dejaCredites: 0, absents: 0, erreurs: 0 };
const empreintes: Record<string, string> = {};

async function traiter(fiche: Source, nom: string, page?: string): Promise<void> {
  const chemin = join(PUBLIC, nom);
  if (!existsSync(chemin)) {
    bilan.absents++;
    return;
  }
  let fichier: Buffer = readFileSync(chemin);
  try {
    const conteneur = CONTENEURS[nom.split(".").pop() as keyof typeof CONTENEURS];
    const present = conteneur.lire(fichier);
    const anneePresente = Number(/© (20\d\d) /.exec(present ?? "")?.[1]);
    const xmp = xmpDe(fiche, anneePresente || annee, page);
    if (present === xmp) {
      bilan.dejaCredites++;
    } else {
      bilan.aEcrire++;
      if (appliquer) {
        const sortie = conteneur.ajouter(fichier, xmp);
        const [avant, apres] = await Promise.all([decoder(fichier), decoder(sortie)]);
        if (avant !== apres) throw new Error("pixels ou dimensions différents : non remplacé");
        writeFileSync(`${chemin}.tmp`, sortie);
        renameSync(`${chemin}.tmp`, chemin);
        fichier = sortie;
        bilan.ecrits++;
      }
    }
  } catch (e) {
    bilan.erreurs++;
    console.error(`ÉCHEC ${nom} : ${e instanceof Error ? e.message : String(e)}`);
  }
  empreintes[`public/${nom}`] = createHash("sha256").update(fichier).digest("hex");
}

for (const lot of readdirSync(LOTS).sort()) {
  const source = join(LOTS, lot, "fiches.json");
  if (!existsSync(source)) continue;
  for (const fiche of JSON.parse(readFileSync(source, "utf8")) as Fiche[]) {
    await Promise.all(SUFFIXES.map((s) => traiter(fiche, `images/${fiche.slug}${s}`)));
  }
}

await Promise.all(
  Object.entries(FICHIERS_PHOTOS_FONDATEUR).map(([nom, page]) =>
    traiter(
      {
        slug: page,
        module: "presse",
        credit: "Williams Jullin / Axion IA SAS",
        copyright: "Axion IA SAS",
        licence: LICENCE_TOUS_DROITS_RESERVES,
      },
      nom,
      page,
    ),
  ),
);

if (appliquer) {
  const triees = Object.fromEntries(
    Object.entries(empreintes).sort(([a], [b]) => (a < b ? -1 : 1)),
  );
  writeFileSync(EMPREINTES, `${JSON.stringify(triees, null, 2)}\n`);
}
console.log(
  `${appliquer ? "APPLIQUÉ" : "ESSAI (rien n'est écrit)"} : ${bilan.aEcrire} à créditer, ` +
    `${bilan.ecrits} écrits, ${bilan.dejaCredites} déjà crédités, ${bilan.absents} absents, ` +
    `${bilan.erreurs} échecs.`,
);
process.exit(bilan.erreurs > 0 ? 1 : 0);
