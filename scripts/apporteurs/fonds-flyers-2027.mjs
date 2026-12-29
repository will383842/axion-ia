// Fabrique les fonds des flyers 2027 nominatifs, à partir de la livraison HTML (une face par fichier, autonome).
//   node scripts/apporteurs/fonds-flyers-2027.mjs <dossier de la livraison>
// Sortie : `private/apporteurs/flyers-2027/<cle>-<face>.jpg` (216 × 303 mm à 300 points par pouce, fonds perdus
// compris) et `<cle>-<face>.webp` (aperçu), l'aperçu d'un flyer SANS PRIX allant dans
// `public/images/apporteurs/flyers-2027/`. Au verso, le nom, le téléphone et le QR sont RETIRÉS : le PDF et
// l'aperçu les redessinent (`features/apporteurs-reseau/supports/flyers-2027`). Chromium requis (CHROMIUM=/chemin).
import { mkdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { chromium } from "playwright";
import sharp from "sharp";

const source = process.argv[2];
if (!source) throw new Error("Indiquer le dossier de la livraison.");
const prive = join(process.cwd(), "private", "apporteurs", "flyers-2027");
const publics = join(process.cwd(), "public", "images", "apporteurs", "flyers-2027");
mkdirSync(prive, { recursive: true });
mkdirSync(publics, { recursive: true });

const FLYERS = ["automatisations", "formations", "ce-que-l-ia-apporte", "journee-ia", "global"];
const AVEC_PRIX = ["journee-ia", "global"];
// 216 mm à 96 points par pouce = 816 px ; × 3,125 = 300 points par pouce.
const navigateur = await chromium.launch(
  process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {},
);
const page = await navigateur.newPage({
  viewport: { width: 816, height: 1145 },
  deviceScaleFactor: 300 / 96,
});

for (const cle of FLYERS) {
  for (const face of ["recto", "verso"]) {
    await page.goto(pathToFileURL(resolve(source, cle, `${face}.html`)).href);
    if (face === "verso") {
      await page.addStyleTag({ content: ".who,.tel,.q img{visibility:hidden !important}" });
    }
    await page.evaluate(() => document.fonts.ready);
    const image = await page.screenshot({ type: "png" });
    const jpg = await sharp(image).jpeg({ quality: 86, chromaSubsampling: "4:4:4" }).toBuffer();
    const apercu = await sharp(image).resize({ width: 640 }).webp({ quality: 82 }).toBuffer();
    writeFileSync(join(prive, `${cle}-${face}.jpg`), jpg);
    writeFileSync(join(AVEC_PRIX.includes(cle) ? prive : publics, `${cle}-${face}.webp`), apercu);
    console.log(
      cle,
      face,
      Math.round(jpg.length / 1024),
      "Ko",
      Math.round(apercu.length / 1024),
      "Ko",
    );
  }
}
await navigateur.close();
