// Le PILOTE Opus 5.5 : répartit angles et secteurs par groupe, puis relit toutes
// les fiches sensibles et un quart des autres (plan §4).

import { MODELE_OPUS } from "../client-api.mjs";

import { appelerJson, donnees, systemeCommun } from "./commun.mjs";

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

export function planifier({ appel, groupe, compter }) {
  const fiches = groupe.fiches.map((f) => ({
    slug: f.slug,
    module: f.module,
    titreActuel: f.actuel.title,
    texteImage: String(f.texteImage ?? "").slice(0, 300),
  }));
  const texte = [
    "Rôle : pilote. Pour ce groupe, répartissez les angles : deux fiches n'ont ni le même secteur d'exemple ni la même ouverture.",
    donnees(fiches),
    'Format : {"fiches":[{"slug":"…","profil":"TPE|PME|ETI","secteur":"…","ouverture":"situation d\'identification en quelques mots"}]}',
  ].join("\n\n");
  return appelerJson(
    appel,
    {
      modele: MODELE_OPUS,
      effort: "low",
      maxTokens: 8000,
      system: systemeCommun(),
      contenu: [{ type: "text", text: texte }],
    },
    validerPlan,
    compter,
  );
}

export function validerRelecture(brut) {
  if (typeof brut?.validee !== "boolean") throw new Error("clé « validee » absente");
  return {
    validee: brut.validee,
    raisons: Array.isArray(brut.raisons) ? brut.raisons.map(String) : [],
  };
}

export function relire({ appel, fiche, page, image, compter }) {
  const texte = [
    "Rôle : pilote, dernière relecture avant publication. Refusez au moindre fait inventé, promesse, jargon ou tournure qui sent le gabarit.",
    `Fiche proposée : ${donnees(fiche)}`,
    `Texte lu dans l'image : ${donnees(page.texteImage)}`,
    'Format : {"validee":true,"raisons":[]}',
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
