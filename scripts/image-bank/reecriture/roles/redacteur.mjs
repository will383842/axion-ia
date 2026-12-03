// Rôle 1 : le RÉDACTEUR (Sonnet 5.5, vision). Le même rôle, confié à Opus 5.5,
// sert d'arbitre après trois tours ratés.

import { estImageDeMarque } from "../../../../src/server/image-bank/reecriture/controles-fiche.ts";
import {
  LIENS,
  LIENS_SERVICE_PAR_MODULE,
  OFFRES,
  lienVille,
} from "../../../../src/server/image-bank/reecriture/faits-autorises.ts";
import { PROCESSUS_IDS } from "../../../../src/server/image-bank/reecriture/processus.ts";

import { texteImageDe } from "../commun.mjs";

import { appelerJson, donnees, notesFiche, systemeCommun } from "./commun.mjs";

export const CHAMPS_TEXTE = [
  "title",
  "alt",
  "caption",
  "description",
  "aiSummary",
  "metaTitle",
  "metaDescription",
  "ogTitle",
  "ogDescription",
  "embedTitle",
  "keywordsPrimary",
];

const FORMAT = [
  "Format attendu (toutes les clés, aucune autre) :",
  `{${CHAMPS_TEXTE.map((c) => `"${c}":"…"`).join(",")},`,
  '"keywordsSecondary":["…"],"faq":[{"question":"… ?","reponse":"…"}],"liens":["/fr/…"],',
  '"angle":{"profil":"TPE|PME|ETI","situation":"…","secteur":"…","processus":["…"],"offre":"…"}}',
  "Longueurs : title 60 caractères au plus ; alt 30 à 125 ; metaDescription 140 à 160 ;",
  "aiSummary 2 phrases au plus ; 2 à 4 questions, réponses de 50 mots au plus ;",
  "caption, ogDescription et metaTitle courts (200 caractères au plus).",
  "caption : ce que l'image apporte au lecteur, jamais une redite de l'alt.",
  "metaDescription : citez au moins un élément visible de l'image.",
  "aiSummary : la réponse directe, affichée sous le titre de la page.",
  "Si un texte figure sur l'image, signalez-le sans le citer ni commenter ses slogans.",
  "Un exemple de secteur s'annonce comme tel (« Prenons l'exemple d'un… ») : ne le présentez jamais comme montré par l'image. Secteur « aucun » : aucun exemple de secteur, angle.secteur vaut « aucun ».",
  `angle.processus parmi : ${[...PROCESSUS_IDS].join(", ")}.`,
  `angle.offre parmi : ${Object.keys(OFFRES).join(", ")}.`,
  "Aucun chiffre dans les textes.",
].join("\n");

const estTexte = (v) => typeof v === "string" && v.trim().length > 0;
/** Colonnes en base de 255 caractères au plus (la légende en admet 500). */
const TEXTES_LIBRES = ["description", "aiSummary", "caption"];

/** Vérifie la forme et ne garde que les clés connues. */
export function validerFiche(brut) {
  const manque = (champ) => {
    throw new Error(`champ absent ou mal formé : ${champ}`);
  };
  const fiche = {};
  for (const champ of CHAMPS_TEXTE) {
    if (!estTexte(brut?.[champ])) manque(champ);
    fiche[champ] = brut[champ].trim();
    if (!TEXTES_LIBRES.includes(champ) && fiche[champ].length > 255) manque(champ);
  }
  if (fiche.caption.length > 500) manque("caption");
  for (const champ of ["keywordsSecondary", "liens"]) {
    if (!Array.isArray(brut[champ]) || brut[champ].length === 0 || !brut[champ].every(estTexte)) {
      manque(champ);
    }
    fiche[champ] = brut[champ].map((v) => v.trim());
  }
  if (
    !Array.isArray(brut.faq) ||
    !brut.faq.every((q) => estTexte(q?.question) && estTexte(q?.reponse))
  ) {
    manque("faq");
  }
  fiche.faq = brut.faq.map((q) => ({ question: q.question.trim(), reponse: q.reponse.trim() }));
  const angle = brut.angle ?? {};
  if (!["TPE", "PME", "ETI"].includes(angle.profil)) manque("angle.profil");
  if (!Array.isArray(angle.processus)) manque("angle.processus");
  fiche.angle = {
    profil: angle.profil,
    situation: String(angle.situation ?? ""),
    secteur: String(angle.secteur ?? ""),
    processus: angle.processus.map(String),
    offre: String(angle.offre ?? ""),
  };
  return fiche;
}

export function demandeRedaction({ page, consignePilote, anglesPris, retours, precedente }) {
  const service = LIENS_SERVICE_PAR_MODULE[page.module] ?? [];
  const ville = page.villeSlug ? lienVille(page.villeSlug) : null;
  return [
    "Rôle : rédacteur. Réécrivez TOUS les textes de la fiche de cette image : vrais, simples, uniques.",
    "Décrivez seulement ce qui est visible. Ne reprenez jamais un chiffre ni une promesse lus dans l'image.",
    `Module : ${page.module}. Page service à mettre dans "liens" : ${service.join(" ou ") || "aucune imposée"}.`,
    ville ? `Lien de la ville à mettre dans "liens" : ${ville}.` : "Aucun lien de ville.",
    `Prochaine étape obligatoire dans "liens" : ${LIENS.contact} ou ${LIENS.journeeIa} ; le lien de l'offre choisie y figure aussi.`,
    consignePilote ? `Angle fixé par le pilote : ${donnees(consignePilote)}` : "",
    `Textes actuels (à NE PAS recopier, ils sont faux par endroits) et texte lu dans l'image : ${donnees(
      {
        actuels: page.actuel,
        texteImage: texteImageDe(page),
        lieu: page.lieu,
      },
    )}`,
    anglesPris.length ? `Angles déjà pris, à éviter : ${donnees(anglesPris)}` : "",
    precedente ? `Votre version précédente : ${donnees(precedente)}` : "",
    retours.length ? `Critères ratés, à corriger exactement : ${donnees(retours)}` : "",
    FORMAT,
    ...(estImageDeMarque(page)
      ? [...notesFiche(page), 'angle.processus : ["communication"].']
      : ["La description s'ouvre par une question."]),
  ]
    .filter(Boolean)
    .join("\n\n");
}

export function rediger({ appel, modele, image, compter, ...contexte }) {
  return appelerJson(
    appel,
    {
      modele,
      effort: "medium",
      // La réflexion compte dedans : marge large, une réponse coupée est payée pour rien.
      maxTokens: 16000,
      system: systemeCommun(),
      contenu: [image, { type: "text", text: demandeRedaction(contexte) }],
    },
    validerFiche,
    compter,
  );
}
