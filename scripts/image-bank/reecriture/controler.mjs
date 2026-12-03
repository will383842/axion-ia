// G9-11 : dernier contrôle, sur le runner, du fichier à appliquer (0 $, sans base).
// Les règles et l'unicité sont rejouées ; un seul manquement arrête tout.
//   tsx scripts/image-bank/reecriture/controler.mjs --fiches f.json --sortie a-appliquer.json
//     [--slugs a,b,c]

import { controlerFiche } from "../../../src/server/image-bank/reecriture/controles-fiche.ts";
import { controlerUnicite } from "../../../src/server/image-bank/reecriture/unicite.ts";

import { ecrireJson, estLance, lireArguments, lireJson, liste } from "./commun.mjs";

/** Aucun champ écrit ne porte de balise : `<` et `>` sont refusés partout. */
export const chevrons = (fiche) =>
  Object.entries(fiche)
    .filter(([, valeur]) => /[<>]/.test(JSON.stringify(valeur)))
    .map(([champ]) => ({ critere: 14, champ, message: "caractère < ou > interdit" }));

export function preparer(validees, slugs = []) {
  if (!Array.isArray(validees) || validees.length === 0) {
    throw new Error("Aucune fiche validée à appliquer");
  }
  const toutes = validees.map((v) => ({ ...v.fiche, slug: v.slug }));
  if (new Set(validees.map((v) => v.slug)).size !== validees.length) {
    throw new Error("Slug présent deux fois dans le fichier");
  }
  const refus = [];
  validees.forEach((v, i) => {
    const manquements = [
      ...chevrons(v.fiche),
      ...controlerFiche(v.fiche, {
        slug: v.slug,
        module: v.module,
        villeSlug: v.villeSlug,
        texteImage: v.texteImage,
      }),
      // Même ordre que la chaîne : chaque fiche contre celles qui la précèdent.
      ...controlerUnicite(toutes[i], toutes.slice(0, i)),
    ];
    if (manquements.length) {
      refus.push(`${v.slug} : ${manquements.map((m) => `${m.champ} ${m.message}`).join(" ; ")}`);
    }
  });
  if (refus.length) throw new Error(`Fiches refusées par le contrôle :\n${refus.join("\n")}`);

  const inconnus = slugs.filter((s) => !validees.some((v) => v.slug === s));
  if (inconnus.length)
    throw new Error(`Slugs absents des fiches validées : ${inconnus.join(", ")}`);
  return validees.filter((v) => slugs.length === 0 || slugs.includes(v.slug));
}

if (estLance(import.meta.url)) {
  const options = lireArguments();
  const retenues = preparer(lireJson(options.fiches), liste(options.slugs));
  ecrireJson(options.sortie, retenues);
  console.log(`${retenues.length} fiche(s) prête(s) à appliquer.`);
}
