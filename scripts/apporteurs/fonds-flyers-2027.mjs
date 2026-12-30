// Fabrique les fonds des flyers 2027 nominatifs, à partir de la livraison HTML (une face par fichier, autonome).
//   node scripts/apporteurs/fonds-flyers-2027.mjs <dossier de la livraison> [clé…]   (sans clé : tout)
// Sortie : `private/flyers-2027/<cle>-<face>.jpg` (216 × 303 mm à 300 points par pouce, fonds perdus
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
const prive = join(process.cwd(), "private", "flyers-2027");
const publics = join(process.cwd(), "public", "images", "apporteurs", "flyers-2027");
mkdirSync(prive, { recursive: true });
mkdirSync(publics, { recursive: true });

// Chaque document : ses deux faces (HTML de la livraison, sous ce nom en sortie), la face à champs, et les champs
// à cacher sur celle-ci. Le dépliant est une A4 pliée (303 × 216 avec fond perdu), les autres des A4 debout.
const flyer = (dossier, verso = dossier) => ({
  large: false,
  faces: [
    ["recto", `${dossier}/recto.html`],
    ["verso", `${verso}/verso.html`],
  ],
  champs: ["verso", ".who,.tel,.q img"],
});
const DOCUMENTS = {
  "journee-ia": flyer("journee-ia"),
  formations: flyer("formations", "a-valider/formations-toutes"),
  automatisations: flyer("automatisations"),
  global: flyer("global"),
  "ce-que-l-ia-apporte": flyer("a-valider/ce-que-l-ia-apporte"),
  audit: flyer("a-valider/audit"),
  dirigeants: flyer("a-valider/dirigeants"),
  "loi-ia": flyer("a-valider/loi-ia"),
  "prochaine-etape": flyer("a-valider/prochaine-etape"),
  depliant: {
    large: true,
    faces: [
      ["exterieur", "a-valider/depliant/exterieur.html"],
      ["interieur", "a-valider/depliant/interieur.html"],
    ],
    champs: ["exterieur", ".dos .n,.dos .t,.dos .c img"],
  },
};
const PRIVES = ["journee-ia", "global", "depliant"];
const demandes = process.argv.slice(3);
const cles = demandes.length ? demandes : Object.keys(DOCUMENTS);
// 216 mm à 96 points par pouce = 816 px ; × 3,125 = 300 points par pouce.
const navigateur = await chromium.launch(
  process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {},
);
const page = await navigateur.newPage({
  viewport: { width: 816, height: 1145 },
  deviceScaleFactor: 300 / 96,
});

for (const cle of cles) {
  const d = DOCUMENTS[cle];
  if (!d) throw new Error(`Document inconnu : ${cle}`);
  await page.setViewportSize(d.large ? { width: 1145, height: 816 } : { width: 816, height: 1145 });
  for (const [face, fichier] of d.faces) {
    await page.goto(pathToFileURL(resolve(source, fichier)).href);
    if (face === d.champs[0]) {
      await page.addStyleTag({ content: `${d.champs[1]}{visibility:hidden !important}` });
    }
    await page.evaluate(() => document.fonts.ready);
    const image = await page.screenshot({ type: "png" });
    const jpg = await sharp(image).jpeg({ quality: 86, chromaSubsampling: "4:4:4" }).toBuffer();
    const largeur = d.large ? 900 : 640;
    const apercu = await sharp(image).resize({ width: largeur }).webp({ quality: 82 }).toBuffer();
    writeFileSync(join(prive, `${cle}-${face}.jpg`), jpg);
    if (!d.large) {
      writeFileSync(join(PRIVES.includes(cle) ? prive : publics, `${cle}-${face}.webp`), apercu);
    }
    if (cle === "depliant" && face === "exterieur") {
      // La couverture (moitié droite), pour la vignette du kit.
      const { width, height } = await sharp(image).metadata();
      const couverture = await sharp(image)
        .extract({ left: Math.ceil(width / 2), top: 0, width: Math.floor(width / 2), height })
        .resize({ width: 320 })
        .webp({ quality: 82 })
        .toBuffer();
      writeFileSync(join(prive, "depliant-couverture.webp"), couverture);
    }
    console.log(cle, face, Math.round(jpg.length / 1024), "Ko");
  }
}

// La liste des formations TELLE QUE DESSINÉE (verso du flyer Formations, intérieur du dépliant) : un essai la
// compare au catalogue. Relue dans les HTML, jamais recopiée à la main.
const lire = async (fichier, extraire) => {
  await page.goto(pathToFileURL(resolve(source, fichier)).href);
  return page.evaluate(extraire);
};
const listes = {
  flyerFormations: await lire("a-valider/formations-toutes/verso.html", () => {
    const net = (n) =>
      n.textContent
        .replace(/-\s*\n\s*/g, "-")
        .replace(/\s+/g, " ")
        .trim();
    const lignes = [];
    let groupe = "";
    for (const e of document.querySelectorAll(".gt,.sv,.mi,.sm")) {
      if (e.classList.contains("gt")) {
        groupe = net(e);
        continue;
      }
      e.querySelectorAll("br").forEach((b) =>
        b.replaceWith(b.previousSibling?.textContent.endsWith("-") ? "" : " "),
      );
      const duree = net(e.querySelector(".du"));
      const titre = [...(e.querySelector("p") ?? e.querySelector("span")).childNodes]
        .map(net)
        .join(e.classList.contains("sm") ? " — " : " ");
      lignes.push({ groupe: e.classList.contains("sm") ? "Séminaire" : groupe, titre, duree });
    }
    return lignes;
  }),
  depliant: await lire("a-valider/depliant/interieur.html", () => {
    const lignes = [];
    for (const bloc of document.querySelectorAll(".li")) {
      const groupe = bloc.querySelector("b").textContent.trim();
      for (const p of bloc.querySelectorAll("p")) {
        lignes.push({
          groupe,
          titre: p.querySelector("span").textContent.replace(/\s+/g, " ").trim(),
          duree: p.querySelector("i").textContent.replace(/\s+/g, " ").trim(),
        });
      }
    }
    return lignes;
  }),
};
writeFileSync(
  join(
    process.cwd(),
    "src/features/apporteurs-reseau/supports/kit-imprimer/formations-dessinees.json",
  ),
  `${JSON.stringify(listes, null, 2)}\n`,
);
await navigateur.close();
