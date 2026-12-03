// Le PILOTE Opus 5.5 : répartit angles et secteurs par groupe, puis relit toutes
// les fiches sensibles et un quart des autres (plan §4).

import { estImageDeMarque } from "../../../../src/server/image-bank/reecriture/controles-fiche.ts";
import { lienVille } from "../../../../src/server/image-bank/reecriture/faits-autorises.ts";
import { GRILLE } from "../../../../src/server/image-bank/reecriture/grille.ts";
import { MODELE_OPUS } from "../client-api.mjs";
import { TEXTE_IMAGE_NON_TRANSCRIT, texteImageDe } from "../commun.mjs";

import {
  EXEMPLE_ANNONCE,
  NIVEAUX,
  appelerJson,
  donnees,
  notesFiche,
  systemeCommun,
} from "./commun.mjs";

export const LOTS_RELUS_EN_ENTIER = ["L0", "L5", "LP"];
const PART_RELUE_AILLEURS = 4;

/** Tirage stable d'une fiche sur quatre : le même à chaque reprise. */
function tiree(slug) {
  let h = 0;
  for (const c of slug) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return h % PART_RELUE_AILLEURS === 0;
}

export function aRelire(page, fiche) {
  if (LOTS_RELUS_EN_ENTIER.includes(page.lot) || page.villeSlug) return true;
  const texte = JSON.stringify(fiche);
  return /journ[ée]e[\s-]ia|audit/i.test(texte) || tiree(page.slug);
}

export function validerPlan(brut) {
  if (!Array.isArray(brut?.fiches)) throw new Error("clé « fiches » absente");
  return Object.fromEntries(
    brut.fiches
      .filter((f) => typeof f?.slug === "string")
      .map((f) => [
        f.slug,
        {
          profil: String(f.profil ?? ""),
          secteur: String(f.secteur ?? ""),
          ouverture: String(f.ouverture ?? ""),
        },
      ]),
  );
}

const CRITERES_PILOTE = [2, 30, 31];

/** `images` : slug → vignette ; à défaut, le pilote s'appuie sur l'alt actuel. */
export async function planifier({ appel, groupe, images = {}, compter }) {
  const fiches = groupe.fiches.map((f) => ({
    slug: f.slug,
    module: f.module,
    titreActuel: f.actuel.title,
    altActuel: f.actuel.alt || "aucun",
    imageJointe: Boolean(images[f.slug]),
    // Sans vignette, « lisez-le sur l'image » n'aurait pas de sens.
    texteImage: images[f.slug]
      ? texteImageDe(f).slice(0, 300)
      : texteImageDe(f) === TEXTE_IMAGE_NON_TRANSCRIT
        ? "non transcrit"
        : texteImageDe(f).slice(0, 300),
    ...(estImageDeMarque(f) ? { angle: "marque" } : {}),
  }));
  const criteres = GRILLE.filter((c) => CRITERES_PILOTE.includes(c.numero))
    .map((c) => `${c.numero}. ${c.libelle}`)
    .join(" ; ");
  const consigne = [
    "Rôle : pilote. Pour ce groupe, répartissez les angles : deux fiches n'ont ni le même secteur d'exemple ni la même ouverture.",
    "Choisissez d'après ce que montre l'image (jointe, sinon l'alt actuel). Si elle ne se prête à aucun secteur, répondez « aucun » : ce secteur-là peut se répéter.",
    "Angle « marque » (logo, icône) : secteur « aucun », aucune question sur un problème de dirigeant ; l'ouverture présente la marque.",
    `Vos angles doivent permettre de tenir ces critères : ${criteres}`,
  ].join("\n");
  const contenu = [
    { type: "text", text: consigne },
    ...groupe.fiches.flatMap((f) =>
      images[f.slug]
        ? [{ type: "text", text: `Image de la fiche ${f.slug} :` }, images[f.slug]]
        : [],
    ),
    {
      type: "text",
      text: [
        donnees(fiches),
        'Format : {"fiches":[{"slug":"…","profil":"TPE|PME|ETI","secteur":"… ou aucun","ouverture":"situation d\'identification en quelques mots"}]}',
      ].join("\n\n"),
    },
  ];
  const plan = await appelerJson(
    appel,
    { modele: MODELE_OPUS, effort: "low", maxTokens: 8000, system: systemeCommun(), contenu },
    validerPlan,
    compter,
  );
  // L'angle des images de marque ne dépend pas de la réponse du modèle.
  for (const f of groupe.fiches.filter(estImageDeMarque)) {
    plan[f.slug] = {
      profil: plan[f.slug]?.profil ?? "",
      secteur: "aucun",
      ouverture: "présentation de la marque",
    };
  }
  return plan;
}

export function validerRelecture(brut) {
  if (typeof brut?.validee !== "boolean") throw new Error("clé « validee » absente");
  return {
    validee: brut.validee,
    raisons: Array.isArray(brut.raisons) ? brut.raisons.map(String) : [],
    champs: Array.isArray(brut.champs) ? brut.champs.map(String) : [],
    criteres: Array.isArray(brut.criteres)
      ? brut.criteres.map(Number).filter((n) => GRILLE.some((c) => c.numero === n))
      : [],
    // Non classé = bloquant.
    bloquant: brut.bloquant !== false,
  };
}

export function relire({ appel, fiche, page, image, compter }) {
  const ville = page.villeSlug ? lienVille(page.villeSlug) : null;
  const texte = [
    "Rôle : pilote, dernière relecture avant publication. Refusez au moindre fait inventé, promesse, jargon ou tournure qui sent le gabarit.",
    "Longueurs et chiffres vérifiés par script, ne les rejugez pas.",
    EXEMPLE_ANNONCE,
    NIVEAUX,
    ...notesFiche(page),
    `Lien de ville autorisé (page indexée) : ${ville ?? "aucun"}`,
    `Fiche proposée : ${donnees(fiche)}`,
    `Texte lu dans l'image : ${donnees(texteImageDe(page))}`,
    `Critères de la grille : ${GRILLE.filter(
      (c) => !c.controles.some((x) => x === "page" || x === "information"),
    )
      .map((c) => `${c.numero}. ${c.libelle}`)
      .join(" ; ")}`,
    'Format : {"validee":true,"raisons":[],"champs":[],"criteres":[n],"bloquant":true} (en cas de refus, "champs" nomme les champs fautifs, "criteres" le numéro du critère raté, et "bloquant" vaut true si un seul reproche est bloquant).',
  ].join("\n\n");
  return appelerJson(
    appel,
    {
      modele: MODELE_OPUS,
      effort: "low",
      maxTokens: 4000,
      system: systemeCommun(),
      contenu: [image, { type: "text", text: texte }],
    },
    validerRelecture,
    compter,
  );
}
