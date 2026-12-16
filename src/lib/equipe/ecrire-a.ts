/**
 * Textes de la page « Écrire à <Prénom> » (module PUR) : accords et trois étapes. Aucune coordonnée,
 * aucun nom de famille. Vocabulaire : « collaboratrice / collaborateur d'Axion-IA.com ».
 */
import { telephoneEstLisible } from "@/lib/telephone";
import type { AccordPersonne } from "./phrase-message-arrive";

export function motRappele(accord: AccordPersonne = "n"): string {
  return accord === "f" ? "rappelée" : accord === "m" ? "rappelé" : "rappelé(e)";
}

export function motInforme(accord: AccordPersonne = "n"): string {
  return accord === "f" ? "informée" : accord === "m" ? "informé" : "informé(e)";
}

export function sousTitreEcrireA(prenom: string, accord: AccordPersonne = "n"): string {
  return `Quelques lignes suffisent. Axion-IA.com vous répond, et ${prenom} est ${motInforme(accord)}.`;
}

/** « Ce qui se passe ensuite », en trois étapes. */
export function etapesApres(prenom: string, accord: AccordPersonne = "n"): ReadonlyArray<string> {
  return [
    "Votre message arrive chez Axion-IA.com.",
    `Axion-IA.com vous répond, et ${prenom} est ${motInforme(accord)}.`,
    "Si vous avez demandé un rappel, Axion-IA.com vous appelle.",
  ];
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
  const mots = v.nom.trim().split(/\s+/).filter(Boolean);
  if (mots.length < 2 || !/\p{L}/u.test(v.nom)) e.nom = "Indiquez votre prénom et votre nom.";
  else if (v.nom.trim().length > 120) e.nom = "Un peu trop long : abrégez.";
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
