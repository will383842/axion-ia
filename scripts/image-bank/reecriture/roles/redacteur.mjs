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
import { CHAMPS_TEXTE } from "./preuve.mjs";

export { CHAMPS_TEXTE };

const FORMAT_COMPLET = [
  "Format attendu (toutes les clés, aucune autre) :",
  `{${CHAMPS_TEXTE.map((c) => `"${c}":"…"`).join(",")},`,
  '"keywordsSecondary":["…"],"faq":[{"question":"… ?","reponse":"…"}],"liens":["/fr/…"],',
  '"angle":{"profil":"TPE|PME|ETI","situation":"…","secteur":"…","processus":["…"],"offre":"…"}}',
].join("\n");

const REGLES_DE_FORME = [
  "Longueurs : title 60 caractères au plus ; alt 30 à 125 ; metaDescription 140 à 160 ;",
  "aiSummary 2 phrases au plus ; 2 à 4 questions, réponses de 50 mots au plus ;",
  "caption, ogDescription et metaTitle courts (200 caractères au plus).",
  "caption : ce que l'image apporte au lecteur, jamais une redite de l'alt.",
  "metaDescription : citez au moins un élément visible de l'image.",
  "aiSummary : la réponse directe, affichée sous le titre de la page.",
  "Si un texte figure sur l'image, vous pouvez le citer s'il ne contient ni chiffre ni promesse ; sinon signalez-le sans le citer. Ne commentez pas ses slogans.",
  "Ne commentez ni la fiche ni ce que vous ne reprenez pas.",
  "Un symbole monétaire visible s'écrit « signe euro », jamais « € ».",
  "La licence des images, si vous la citez, s'écrit telle quelle : « CC BY 4.0 ».",
  "Dans la FAQ, pas de question de licence, la page l'affiche.",
  "Un exemple de secteur s'annonce comme tel (« Prenons l'exemple d'un… ») : ne le présentez jamais comme montré par l'image. Secteur « aucun » : aucun exemple de secteur, angle.secteur vaut « aucun ».",
  `angle.processus parmi : ${[...PROCESSUS_IDS].join(", ")}.`,
  `angle.offre parmi : ${Object.keys(OFFRES).join(", ")}.`,
  "Aucun chiffre dans les textes, hormis cette licence.",
].join("\n");

const estTexte = (v) => typeof v === "string" && v.trim().length > 0;
/** Colonnes en base de 255 caractères au plus (la légende en admet 500). */
const TEXTES_LIBRES = ["description", "aiSummary", "caption"];

/** Seuls les champs demandés sont repris ; tous les autres restent gelés. */
export function fusionnerFiche(brut, precedente, champs, exiger = true) {
  if (!brut || typeof brut !== "object") throw new Error("objet attendu");
  const recus = champs.filter((c) => brut[c] !== undefined);
  if (exiger && recus.length === 0) throw new Error("aucun des champs demandés");
  return validerFiche({ ...precedente, ...Object.fromEntries(recus.map((c) => [c, brut[c]])) });
}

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

/** `champs` : `null` = fiche entière ; sinon les seuls champs à renvoyer. */
export function demandeRedaction({
  page,
  consignePilote,
  anglesPris,
  retours,
  precedente,
  champs = null,
  historique = [],
  arbitre = false,
}) {
  const prouves = retours.filter((r) => !r.non_prouve);
  const incertains = arbitre ? retours.filter((r) => r.non_prouve) : [];
  const passes = historique.flatMap(({ tour, retours: anciens }) =>
    anciens
      .filter((r) => !r.non_prouve)
      .map(({ critere, champ, raison }) => ({ tour, critere, champ, raison })),
  );
  const service = LIENS_SERVICE_PAR_MODULE[page.module] ?? [];
  const ville = page.villeSlug ? lienVille(page.villeSlug) : null;
  return [
    champs
      ? "Rôle : rédacteur. Corrigez seulement les champs cités de la fiche de cette image : vrais, simples, uniques."
      : "Rôle : rédacteur. Réécrivez TOUS les textes de la fiche de cette image : vrais, simples, uniques.",
    arbitre
      ? "Vous êtes l'arbitre : réécrivez vous-même les seuls champs fautifs. Le résultat repassera TOUS les contrôles."
      : "",
    "Décrivez seulement ce qui est visible. Ne reprenez jamais un chiffre, même écrit en lettres, ni une promesse lus dans l'image.",
    "Ni adresse ni lien dans les textes : ils vont dans « liens ». L'attestation est liée à l'après-midi de la Journée IA seulement.",
    `Module : ${page.module}. Page service à mettre dans "liens" : ${service.join(" ou ") || "aucune imposée"}.`,
    ville
      ? `Lien de la ville à mettre dans "liens" : ${ville}.`
      : "Aucun lien de ville ; si vous écrivez « partout en France », mettez /fr/implantations dans « liens ».",
    `Prochaine étape obligatoire dans "liens" : ${LIENS.contact} ou ${LIENS.journeeIa} ; le lien de l'offre choisie y figure aussi.`,
    consignePilote ? `Angle fixé par le pilote : ${donnees(consignePilote)}` : "",
    consignePilote && !estImageDeMarque(page)
      ? "L'ouverture du pilote est une situation : écrivez votre propre question."
      : "",
    `Textes actuels (à NE PAS recopier, ils sont faux par endroits) et texte lu dans l'image : ${donnees(
      {
        actuels: page.actuel,
        texteImage: texteImageDe(page),
        lieu: page.lieu,
      },
    )}`,
    anglesPris.length ? `Angles déjà pris, à éviter : ${donnees(anglesPris)}` : "",
    precedente ? `Votre version précédente : ${donnees(precedente)}` : "",
    prouves.length ? `Critères ratés, à corriger exactement : ${donnees(prouves)}` : "",
    incertains.length
      ? `Points non conclusifs (sans preuve) : vérifiez-les vous-même sur l'image : ${donnees(incertains)}`
      : "",
    passes.length
      ? `Retours des tours précédents, défauts à ne pas réintroduire : ${donnees(passes)}`
      : "",
    champs
      ? `Format attendu : un objet JSON avec seulement ces clés, au même format que votre version précédente : ${champs.join(", ") || "aucune (répondez {})"}. Tous les autres champs sont gelés.`
      : FORMAT_COMPLET,
    REGLES_DE_FORME,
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
    contexte.champs
      ? (brut) =>
          fusionnerFiche(
            brut,
            contexte.precedente,
            contexte.champs,
            contexte.retours.some((r) => !r.non_prouve),
          )
      : validerFiche,
    compter,
  );
}
