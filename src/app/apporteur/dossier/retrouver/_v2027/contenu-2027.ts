/**
 * Porte de l'espace apporteur v2027 (`/apporteur/dossier/retrouver`), textes. Le fonctionnement ne change pas : on
 * indique son adresse e-mail, le lien personnel est renvoyé (réponse identique que l'adresse existe ou non).
 * « Axion-IA.com » jamais seul. `noindex, nofollow` conservés.
 */
import type { TexteAccent } from "@/components/pages-2027/socle/texte";

export const KICK = "Espace apporteur";
export const H1: TexteAccent = { avant: "Retrouver mon ", accent: "espace" };
export const H1_DECONNECTE: TexteAccent = { avant: "Recevoir mon ", accent: "lien de connexion" };
export const PHRASE =
  "Indiquez l’adresse e-mail que vous nous avez donnée : nous vous renvoyons votre lien personnel.";
export const DECONNECTE =
  "Vous êtes déconnecté. Le lien que vous utilisiez ne fonctionne plus. Recevez un nouveau lien par e-mail ci-dessous.";
export const AIDE = "Un souci pour retrouver votre espace ? Écrivez à contact@axion-ia.com.";
export const TITRE_META = "Retrouver mon espace d’apporteur · Axion-IA.com";
