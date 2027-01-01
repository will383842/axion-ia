/**
 * Range l'édition web des affiches sous `public/images/affiches/` : copie les quatre formats, écrit le crédit et la
 * licence DANS chaque fichier (XMP), fabrique la vue d'ensemble, contrôle les dimensions.
 *
 *   pnpm exec tsx scripts/affiches/preparer.mts <dossier 67-edition-web/images>
 *   pnpm exec tsx scripts/affiches/preparer.mts --verifier
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import sharp from "sharp";

import { AFFICHES, DOSSIER_AFFICHES, VUE_ENSEMBLE } from "../../src/content/affiches";
import { CREDIT_AFFICHES } from "../../src/content/affiches-credit";
import { xmpBanque } from "../../src/server/image-bank/xmp-banque";
import { ajouterXmpJpeg } from "../../src/server/image-bank/xmp-jpeg";
import { ajouterXmpWebp } from "../../src/server/image-bank/xmp-webp";

const SORTIE = join(process.cwd(), "public", DOSSIER_AFFICHES);
const arg = process.argv[2];

const paquet = (cle: string) =>
  xmpBanque({
    creditText: CREDIT_AFFICHES.credit,
    copyrightNotice: CREDIT_AFFICHES.droits,
    licenseUrl: CREDIT_AFFICHES.licence,
    ficheUrl: `https://axion-ia.com/fr/affiches-ia#${cle}`,
  });

function ecrire(nom: string, octets: Buffer, cle: string): void {
  const avec = nom.endsWith(".jpg") ? ajouterXmpJpeg : ajouterXmpWebp;
  writeFileSync(join(SORTIE, nom), avec(octets, paquet(cle)));
}

async function vueEnsemble(source: string): Promise<void> {
  const l = 220;
  const h = Math.round((l * 2270) / 1600);
  const pas = l + 16;
  const marge = Math.round((VUE_ENSEMBLE.largeur - (pas * VUE_ENSEMBLE.cles.length - 16)) / 2);
  const calques = await Promise.all(
    VUE_ENSEMBLE.cles.map(async (cle, i) => {
      const a = AFFICHES.find((x) => x.cle === cle)!;
      return {
        input: await sharp(join(source, `${a.fichier}.jpg`))
          .resize(l, h)
          .toBuffer(),
        left: marge + i * pas,
        top: Math.round((VUE_ENSEMBLE.hauteur - h) / 2),
      };
    }),
  );
  const fond = await sharp({
    create: {
      width: VUE_ENSEMBLE.largeur,
      height: VUE_ENSEMBLE.hauteur,
      channels: 3,
      // Sable de la charte.
      background: "#e6dcc4",
    },
  })
    .composite(calques)
    .png()
    .toBuffer();
  const jpg = await sharp(fond).jpeg({ quality: 84, mozjpeg: true }).toBuffer();
  const webp = await sharp(fond).webp({ quality: 84, effort: 6 }).toBuffer();
  ecrire(`${VUE_ENSEMBLE.fichier}.jpg`, jpg, "vue-ensemble");
  ecrire(`${VUE_ENSEMBLE.fichier}.webp`, webp, "vue-ensemble");
}

async function verifier(): Promise<void> {
  const fautes: string[] = [];
  for (const a of AFFICHES) {
    for (const [suffixe, largeur] of [
      ["", a.largeur],
      ["-800", 800],
    ] as const) {
      for (const ext of ["jpg", "webp"]) {
        const f = join(SORTIE, `${a.fichier}${suffixe}.${ext}`);
        if (!existsSync(f)) fautes.push(`absent ${f}`);
        else if ((await sharp(readFileSync(f)).metadata()).width !== largeur)
          fautes.push(`taille ${f}`);
      }
    }
  }
  if (fautes.length) throw new Error(fautes.join("\n"));
  console.log(`ok : ${AFFICHES.length} affiches`);
}

if (!arg) throw new Error("Passer le dossier des images, ou --verifier.");
if (arg !== "--verifier") {
  mkdirSync(SORTIE, { recursive: true });
  for (const a of AFFICHES) {
    for (const suffixe of ["", "-800"]) {
      for (const ext of ["jpg", "webp"]) {
        const nom = `${a.fichier}${suffixe}.${ext}`;
        ecrire(nom, readFileSync(join(arg, nom)), a.cle);
      }
    }
  }
  await vueEnsemble(arg);
}
await verifier();
