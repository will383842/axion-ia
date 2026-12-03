// G9-11 : dernier contrôle, sur le runner, du fichier à appliquer (0 $, sans base).
// Les règles et l'unicité sont rejouées ; une fiche fautive est écartée, seule.
//   tsx scripts/image-bank/reecriture/controler.mjs --fiches f.json --sortie a-appliquer.json
//     [--slugs a,b,c]

import {
  controlerFiche,
  estBloquant,
} from "../../../src/server/image-bank/reecriture/controles-fiche.ts";
import { controlerUnicite } from "../../../src/server/image-bank/reecriture/unicite.ts";

import { ecrireJson, estLance, lireArguments, lireJson, liste } from "./commun.mjs";

/** Aucun champ écrit ne porte de balise : `<` et `>` sont refusés partout. */
export const chevrons = (fiche) =>
  Object.entries(fiche)
    .filter(([, valeur]) => /[<>]/.test(JSON.stringify(valeur)))
    .map(([champ]) => ({ critere: 14, champ, message: "caractère < ou > interdit" }));

/**
 * Les seules fiches publiables. Une fiche écartée (défaut bloquant) n'en retient
 * aucune autre : elle est annoncée, les suivantes sont publiées sans elle.
 */
export function preparer(validees, slugs = [], avertir = console.warn) {
  if (!Array.isArray(validees) || validees.length === 0) {
    throw new Error("Aucune fiche validée à appliquer");
  }
  if (new Set(validees.map((v) => v.slug)).size !== validees.length) {
    throw new Error("Slug présent deux fois dans le fichier");
  }
  const retenues = [];
  const refus = [];
  for (const v of validees) {
    const manquements = [
      ...chevrons(v.fiche),
      ...controlerFiche(v.fiche, {
        slug: v.slug,
        module: v.module,
        villeSlug: v.villeSlug,
        texteImage: v.texteImage,
      }).filter(estBloquant),
      // Même ordre que la chaîne : chaque fiche contre les fiches RETENUES avant elle.
      ...controlerUnicite(
        { ...v.fiche, slug: v.slug },
        retenues.map((r) => ({ ...r.fiche, slug: r.slug })),
      ),
    ];
    if (manquements.length) {
      refus.push(`${v.slug} : ${manquements.map((m) => `${m.champ} ${m.message}`).join(" ; ")}`);
    } else retenues.push(v);
  }

  const choisies = retenues.filter((v) => slugs.length === 0 || slugs.includes(v.slug));
  const absents = slugs.filter((s) => !retenues.some((v) => v.slug === s));
  const annonces = [
    ...refus.map((r) => `Fiche refusée par le contrôle, écartée : ${r}`),
    ...(absents.length ? [`Slugs absents des fiches publiables : ${absents.join(", ")}`] : []),
  ];
  if (choisies.length === 0) {
    throw new Error(`Aucune fiche à appliquer :\n${annonces.join("\n")}`);
  }
  for (const annonce of annonces) avertir(`::warning::${annonce}`);
  return choisies;
}

if (estLance(import.meta.url)) {
  const options = lireArguments();
  const retenues = preparer(lireJson(options.fiches), liste(options.slugs));
  ecrireJson(options.sortie, retenues);
  console.log(`${retenues.length} fiche(s) prête(s) à appliquer.`);
}
