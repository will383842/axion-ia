/**
 * Porte de l'espace formateur v2027 (`/fr/espace-formateur/connexion`), textes. Le fonctionnement ne change pas :
 * lien de connexion envoyé par e-mail, aucun mot de passe. « Axion-IA.com » jamais seul. `noindex`.
 */
import type { TexteAccent } from "@/components/pages-2027/socle/texte";

export const KICK = "Espace formateur";
export const H1: TexteAccent = { avant: "Connexion à votre ", accent: "espace" };
export const PHRASE =
  "Recevez un lien de connexion sécurisé par e-mail. Aucun mot de passe à retenir.";
export const ALERTES = {
  session: "Votre session a expiré. Reconnectez-vous ci-dessous.",
  lien_invalide:
    "Ce lien de connexion est invalide ou a expiré. Demandez-en un nouveau ci-dessous.",
} as const;
export const AIDE = "Un souci pour vous connecter ? Écrivez à";
export const COURRIEL = "contact@axion-ia.com";
export const TITRE_META = "Connexion à l’espace formateur · Axion-IA.com";
/** Le trajet du lien, en trois disques (panneau visuel de la porte). */
export const ETAPES = [
  { titre: "Vous donnez votre adresse", picto: "plume" },
  { titre: "Le lien arrive par e-mail", picto: "courrier" },
  { titre: "Votre espace s'ouvre", picto: "cle" },
] as const;
