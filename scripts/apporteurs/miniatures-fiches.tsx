// MINIATURES des fiches de « Mes supports » : la première page de chaque fiche du catalogue, rendue avec une
// identité FICTIVE (« Camille Exemple », aucun vrai numéro), en WebP léger, dans
// `public/images/apporteurs/supports/miniatures/<cle>.webp`.
//
// Pourquoi des fichiers statiques : le serveur ne sait pas transformer un PDF en image (sharp sans PDF, pas de
// canvas). Une image fixe, servie par le CDN, est aussi ce qu'il y a de plus léger pour l'espace (LCP, CLS nul).
// Le nom, le téléphone et le QR de la personne sont dans le PDF qu'elle télécharge, pas dans l'aperçu.
//
// Usage : `NEXT_PUBLIC_SITE_URL=https://axion-ia.com SKIP_ENV_VALIDATION=true pnpm tsx
// scripts/apporteurs/miniatures-fiches.tsx` (Chromium requis : CHROMIUM=/chemin, défaut /usr/bin/chromium). À relancer quand une fiche change de maquette ; le test
// `tests/unit/apporteurs/miniatures-fiches.spec.ts` exige une miniature par fiche du catalogue.

import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import sharp from "sharp";
import { chromium } from "playwright";

import { urlCarte } from "@/features/apporteurs-reseau/carte-code";
import { rendreAfficheJourneeIaPdf } from "@/features/apporteurs-reseau/supports/affiche-journee-ia-pdf";
import { modeleAffiche } from "@/features/apporteurs-reseau/supports/affiche-journee-ia";
import { rendreFicheTransformerStructurePdf } from "@/features/apporteurs-reseau/supports/fiche-transformer-structure-pdf";
import { rendreAideMemoirePdf } from "@/features/apporteurs-reseau/supports/aide-memoire-pdf";
import {
  CATALOGUE_FICHES,
  CLE_AFFICHE_JOURNEE_IA,
  CLE_FICHE_TRANSFORMER_STRUCTURE,
} from "@/features/apporteurs-reseau/supports/catalogue";
import { rendreFichePdf } from "@/features/apporteurs-reseau/supports/fiche-prospect-pdf";
import { textesAideMemoire, textesDeLaFiche } from "@/features/apporteurs-reseau/supports/fiches";
import { modeleFiche } from "@/features/apporteurs-reseau/supports/modele-fiche";

import {
  LARGEUR_MINIATURE,
  cheminMiniature,
} from "@/features/apporteurs-reseau/supports/miniatures";

const RACINE = process.cwd();
const IDENTITE = {
  prenom: "Camille",
  nom: "Exemple",
  telephone: "0600000000",
  email: "camille@exemple.fr",
};
const URL_QR = urlCarte("exemple000");

async function pdfDe(cle: string): Promise<Buffer | null> {
  if (cle === "aide-memoire") return rendreAideMemoirePdf(textesAideMemoire());
  if (cle === CLE_AFFICHE_JOURNEE_IA)
    return rendreAfficheJourneeIaPdf(
      modeleAffiche({
        ...IDENTITE,
        photo: null,
        urlQr: URL_QR,
        pageEnLigne: false,
        palette: null,
      }),
    );
  if (cle === CLE_FICHE_TRANSFORMER_STRUCTURE)
    return rendreFicheTransformerStructurePdf(
      modeleAffiche({ ...IDENTITE, photo: null, urlQr: URL_QR, pageEnLigne: false, palette: null }),
    );
  const textes = textesDeLaFiche(cle);
  if (!textes) return null;
  return rendreFichePdf(
    modeleFiche(textes, IDENTITE, { palette: "neutre", accord: "f", urlQr: URL_QR }),
    "bureau",
  );
}

const PAGE = `<!doctype html><meta charset="utf-8"><body style="margin:0"><canvas id="c"></canvas>
<script type="module">
import * as pdfjs from "/pdfjs.mjs";
window.rendre = async (largeur) => {
  const donnees = new Uint8Array(await (await fetch("/fiche.pdf")).arrayBuffer());
  const doc = await pdfjs.getDocument({ data: donnees, isEvalSupported: false }).promise;
  const page = await doc.getPage(1);
  const v0 = page.getViewport({ scale: 1 });
  const vue = page.getViewport({ scale: largeur / v0.width });
  const c = document.getElementById("c");
  c.width = Math.round(vue.width); c.height = Math.round(vue.height);
  await page.render({ canvasContext: c.getContext("2d"), viewport: vue }).promise;
  return c.toDataURL("image/png");
};
window.pret = true;
</script>`;

async function main(): Promise<void> {
  const sortie = join(RACINE, "public", cheminMiniature("x").replace(/\/x\.webp$/, ""));
  mkdirSync(sortie, { recursive: true });
  const pdfjs = readFileSync(join(RACINE, "node_modules", "unpdf", "dist", "pdfjs.mjs"));
  const navigateur = await chromium.launch({
    executablePath: process.env.CHROMIUM ?? "/usr/bin/chromium",
  });
  try {
    const page = await navigateur.newPage();
    let pdfCourant: Buffer = Buffer.alloc(0);
    await page.route("http://miniatures.local/**", (route) => {
      const chemin = new URL(route.request().url()).pathname;
      if (chemin === "/pdfjs.mjs")
        return route.fulfill({ body: pdfjs, contentType: "text/javascript" });
      if (chemin === "/fiche.pdf")
        return route.fulfill({ body: pdfCourant, contentType: "application/pdf" });
      return route.fulfill({ body: PAGE, contentType: "text/html" });
    });
    await page.goto("http://miniatures.local/");
    await page.waitForFunction(() => (window as unknown as { pret?: boolean }).pret === true);
    for (const f of CATALOGUE_FICHES) {
      const pdf = await pdfDe(f.cle);
      if (!pdf) {
        console.warn(`[miniatures] ${f.cle} : pas de PDF, ignorée`);
        continue;
      }
      pdfCourant = pdf;
      // Rendu à 2× la largeur affichée, puis réduit : texte net sur écran dense.
      const png = await page.evaluate(
        (l) => (window as unknown as { rendre: (l: number) => Promise<string> }).rendre(l),
        LARGEUR_MINIATURE * 2,
      );
      const brut = Buffer.from(png.replace(/^data:image\/png;base64,/, ""), "base64");
      const webp = await sharp(brut)
        .resize({ width: LARGEUR_MINIATURE * 2 })
        .webp({ quality: 72 })
        .toBuffer();
      const fichier = join(RACINE, "public", cheminMiniature(f.cle));
      writeFileSync(fichier, webp);
      const m = await sharp(webp).metadata();
      process.stdout.write(
        `[miniatures] ${f.cle} : ${m.width} × ${m.height}, ${Math.round(webp.length / 1024)} Ko\n`,
      );
    }
  } finally {
    await navigateur.close();
  }
}

main().catch((err: unknown) => {
  console.error(err);
  process.exit(1);
});
