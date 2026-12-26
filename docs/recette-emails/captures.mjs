// Débordement horizontal à 375 et 600 px pour TOUS les e-mails rendus, et captures de trois e-mails par
// famille (le plus léger, le médian et le plus lourd). À lancer après `rendre.spec.tsx` :
//   RECETTE_SORTIE=<dossier> node docs/recette-emails/captures.mjs
// `CHROMIUM=<binaire>` si le navigateur attendu par Playwright n'est pas installé.
import fs from "node:fs";
import path from "node:path";
import { chromium } from "playwright";

const ICI = import.meta.dirname;

const SORTIE = process.env.RECETTE_SORTIE;
if (!SORTIE) throw new Error("RECETTE_SORTIE manquant (le dossier donné à rendre.spec.tsx)");
const FICHIER = path.join(ICI, "mesures.json");
const CAPTURES = path.join(ICI, "captures");
const LOGO = path.join(ICI, "../../public/email/axion-ia-logo-pill.png");
const LARGEURS = [375, 600];

const mesures = JSON.parse(fs.readFileSync(FICHIER, "utf8"));
const rendus = mesures.filter((m) => m.rendu);

const choisis = new Set();
for (const famille of new Set(rendus.map((m) => m.famille))) {
  const l = rendus
    .filter((m) => m.famille === famille)
    .sort((a, b) => a.poidsKo - b.poidsKo || a.nom.localeCompare(b.nom));
  for (const i of [0, Math.floor(l.length / 2), l.length - 1]) choisis.add(l[i].nom);
}

(async () => {
  fs.mkdirSync(CAPTURES, { recursive: true });
  const navigateur = await chromium.launch(
    process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {},
  );
  const erreurs = [];
  const file = rendus.flatMap((m) => LARGEURS.map((largeur) => ({ m, largeur })));
  for (const m of rendus) m.debordement = {};

  const ouvrier = async () => {
    const contexte = await navigateur.newContext({ deviceScaleFactor: 2 });
    // Aucun appel réseau : le logo vient du dépôt, tout le reste est refusé.
    await contexte.route(/^https?:/, (r) =>
      r.request().url().endsWith("/email/axion-ia-logo-pill.png")
        ? r.fulfill({ path: LOGO })
        : r.abort(),
    );
    const page = await contexte.newPage();
    for (let t = file.shift(); t; t = file.shift()) {
      const { m, largeur } = t;
      try {
        await page.setViewportSize({ width: largeur, height: 800 });
        await page.setContent(fs.readFileSync(path.join(SORTIE, `${m.nom}.html`), "utf8"), {
          waitUntil: "load",
        });
        m.debordement[largeur] = await page.evaluate(() => {
          const d = document.documentElement;
          const fautifs = [...document.body.querySelectorAll("*")]
            .filter((e) => e.getBoundingClientRect().right > d.clientWidth + 0.5)
            .map(
              (e) => `${e.tagName.toLowerCase()} « ${(e.textContent || "").trim().slice(0, 60)} »`,
            );
          return {
            scrollWidth: d.scrollWidth,
            clientWidth: d.clientWidth,
            deborde: d.scrollWidth > d.clientWidth,
            fautif: fautifs.at(-1) ?? null,
          };
        });
        if (choisis.has(m.nom)) {
          // Au-delà de 4 000 px (copie d'un contrat entier), l'image serait illisible et pèserait 5 Mo.
          const hauteur = await page.evaluate(() => document.documentElement.scrollHeight);
          await page.screenshot({
            clip: { x: 0, y: 0, width: largeur, height: Math.min(hauteur, 4000) },
            path: path.join(CAPTURES, `${m.famille}--${m.nom}--${largeur}.jpg`),
            type: "jpeg",
            quality: 75,
            fullPage: true,
          });
        }
      } catch (e) {
        erreurs.push(`${m.nom} ${largeur} : ${e.message}`);
      }
    }
    await contexte.close();
  };
  await Promise.all([ouvrier(), ouvrier(), ouvrier()]);
  await navigateur.close();
  for (const m of rendus) m.capture = choisis.has(m.nom);
  fs.writeFileSync(FICHIER, `${JSON.stringify(mesures, null, 2)}\n`);
  const debordent = rendus.filter((m) => LARGEURS.some((l) => m.debordement[l]?.deborde));
  console.warn(`${rendus.length} e-mails x ${LARGEURS.length} largeurs, ${choisis.size} captures`);
  console.warn(`débordent : ${debordent.map((m) => m.nom).join(", ") || "aucun"}`);
  console.warn(`échecs : ${erreurs.join("\n") || "aucun"}`);
})();
