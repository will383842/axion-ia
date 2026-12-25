/**
 * Textes de la page « Écrire à <Prénom> » (module PUR) : accords et trois étapes. Aucune coordonnée,
 * aucun nom de famille. Vocabulaire : « collaboratrice / collaborateur d'Axion-IA.com ».
 */
import { telephoneEstLisible } from "@/lib/telephone";
import { TEXTES_ECRIRE_A_PROVISOIRE } from "@/features/apporteurs-reseau/page-provisoire-textes";
import type { AccordPersonne } from "./phrase-message-arrive";
import { etapesMiseEnRelation, phraseAccroche } from "./promesse-reponse";

export function motRappele(accord: AccordPersonne = "n"): string {
  return accord === "f" ? "rappelée" : accord === "m" ? "rappelé" : "rappelé(e)";
}

export function motInforme(accord: AccordPersonne = "n"): string {
  return accord === "f" ? "informée" : accord === "m" ? "informé" : "informé(e)";
}

/**
 * 🔑 La promesse de recontact n'est faite que si `promesse` ( interrupteurs allumés,
 * personne non en pause, accord, pas d'opposition) et toujours avec la condition entière du SIRET : sans SIRET d'entreprise libre, la personne
 * est seulement prévenue (`decision.ts`) et Axion-IA.com répond. L'écran de réussite, lui, dit ce qui s'est
 * vraiment passé (`issue.informe`).
 */
export function sousTitreEcrireA(
  prenom: string,
  accord: AccordPersonne = "n",
  promesse = false,
  provisoire = false,
): string {
  // Page provisoire : Axion-IA.com seule reçoit et répond, aucune promesse au nom de la personne.
  if (provisoire) return TEXTES_ECRIRE_A_PROVISOIRE.sousTitre;
  return `Quelques lignes suffisent. ${phraseAccroche(prenom, accord, promesse)}`;
}

/** Mention de transparence (destinataires) : ce qui peut être transmis au collaborateur. */
export function mentionTransmission(prenom: string, provisoire = false): string {
  if (provisoire) return TEXTES_ECRIRE_A_PROVISOIRE.mention.replace("{prenom}", prenom);
  return `Axion-IA.com peut transmettre votre message et vos coordonnées à ${prenom} pour y donner suite. Aucune revente, aucun profilage.`;
}

/** « Camille Dupont » → prénom « Camille », nom « Dupont ». */
export function scinderNom(nom: string): { prenom: string; nomFamille: string } {
  const [prenom = "", ...reste] = nom.trim().split(/\s+/);
  return { prenom, nomFamille: reste.join(" ") };
}

/** « Ce qui se passe ensuite », en trois étapes (titre, puis précision). */
export function etapesApres(
  prenom: string,
  accord: AccordPersonne = "n",
  promesse = false,
  provisoire = false,
): ReadonlyArray<string> {
  if (provisoire) return TEXTES_ECRIRE_A_PROVISOIRE.etapes;
  return etapesMiseEnRelation(prenom, accord, promesse).map((e) => `${e.titre}. ${e.texte}`);
}

/** Un rappel n'est annoncé que si la case est cochée ET qu'un numéro a été saisi. */
export function rappelAnnonce(caseCochee: boolean, telephone: string): boolean {
  return caseCochee && telephone.trim() !== "";
}

export type Erreurs = Partial<
  Record<"nom" | "entreprise" | "siret" | "email" | "telephone" | "message" | "consent", string>
>;

const COURRIEL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Valide les champs ; rend les erreurs (vide = tout est bon). Pur, testé sans navigateur. */
export function validerEcrireA(v: {
  nom: string;
  entreprise: string;
  siret: string;
  email: string;
  telephone: string;
  message: string;
  consent: boolean;
}): Erreurs {
  const e: Erreurs = {};
  // Mêmes bornes que le serveur (`nomPropre` : prénom ≤ 50, nom ≤ 80, une lettre dans chacun) :
  // sinon le visiteur reçoit « Champs invalides. » sans savoir quoi corriger.
  const { prenom, nomFamille } = scinderNom(v.nom);
  if (!/\p{L}/u.test(prenom) || !/\p{L}/u.test(nomFamille))
    e.nom = "Indiquez votre prénom et votre nom.";
  else if (prenom.length > 50 || nomFamille.length > 80) e.nom = "Un peu trop long : abrégez.";
  if (v.entreprise.trim().length < 2) e.entreprise = "Indiquez le nom de votre entreprise.";
  const siret = v.siret.replace(/[\s.]/g, "");
  if (siret !== "" && !/^\d{14}$/.test(siret)) e.siret = "Le SIRET compte 14 chiffres.";
  if (!COURRIEL.test(v.email.trim())) e.email = "Indiquez une adresse e-mail valide.";
  if (v.telephone.trim() !== "" && !telephoneEstLisible(v.telephone))
    e.telephone = "Ce numéro n'est pas lisible : essayez 06 12 34 56 78.";
  if (v.message.trim().length < 20)
    e.message = "Quelques lignes suffisent : 20 caractères au moins.";
  else if (v.message.trim().length > 2000) e.message = "2 000 caractères au maximum.";
  if (!v.consent) e.consent = "Cochez la case pour envoyer votre message.";
  return e;
}
