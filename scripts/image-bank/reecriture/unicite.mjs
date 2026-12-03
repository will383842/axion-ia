// G9-11, plan §6 : mesure d'unicité AVANT (pages en ligne) et APRÈS (fiches validées).
//   tsx scripts/image-bank/reecriture/unicite.mjs --source prod --sortie travail/unicite-avant.json
//   tsx scripts/image-bank/reecriture/unicite.mjs --source dossier --dossier travail --sortie …
// Les seuils et le calcul viennent de `reecriture/unicite.ts` : rien n'est redéfini ici.

import { join } from "node:path";

import { controlerUnicite } from "../../../src/server/image-bank/reecriture/unicite.ts";

import { ecrireJson, estLance, lireArguments, lireJson } from "./commun.mjs";
import { inventorier } from "./pages-publiques.mjs";

export function mesurer(fiches) {
  const parChamp = {};
  const enEchec = [];
  for (const fiche of fiches) {
    const manquements = controlerUnicite(fiche, fiches);
    if (manquements.length === 0) continue;
    for (const champ of new Set(manquements.map((m) => m.champ))) {
      parChamp[champ] = (parChamp[champ] ?? 0) + 1;
    }
    enEchec.push({
      slug: fiche.slug,
      manquements: manquements.map(({ champ, message, proche, score }) => ({
        champ,
        message,
        proche,
        score: Number(score.toFixed(3)),
      })),
    });
  }
  return { total: fiches.length, en_echec: enEchec.length, par_champ: parChamp, fiches: enEchec };
}

/** Une page en ligne vue comme une fiche à comparer. */
export const depuisPage = (page) => ({
  slug: page.slug,
  title: page.actuel.title,
  alt: page.actuel.alt,
  caption: page.actuel.caption,
  description: page.actuel.description,
  aiSummary: page.actuel.aiSummary,
  metaDescription: page.actuel.metaDescription,
  faq: page.actuel.faq,
});

if (estLance(import.meta.url)) {
  const options = lireArguments();
  let fiches;
  if (options.source === "prod") {
    fiches = (await inventorier()).fiches.map(depuisPage);
  } else {
    const validees = lireJson(join(options.dossier ?? "travail", "fiches-validees.json"), []);
    fiches = validees.map((v) => ({ ...v.fiche, slug: v.slug }));
  }
  const mesure = mesurer(fiches);
  if (options.sortie) ecrireJson(options.sortie, mesure);
  console.log(`Unicité : ${mesure.en_echec} fiche(s) sur ${mesure.total} au-dessus des seuils.`);
}
