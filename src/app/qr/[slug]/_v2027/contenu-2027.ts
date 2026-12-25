/**
 * Page « QR code inactif » v2027 (maquette `39-isolees-erreurs-landings/maquette-qr.html`, 19/12/2026).
 * Remplace le texte brut « QR code introuvable ou désactivé. » (statut 404 conservé, `noindex, nofollow`).
 * Un QR actif n'a pas de page : il redirige (302), inchangé. « Axion-IA.com » jamais seul.
 */
import type { TexteAccent } from "@/components/pages-2027/socle/texte";

export const CLE_PAGE = "landing-qr" as const;
export const TITRE = "QR code inactif · Axion-IA.com";
/** Logo officiel : le fichier de l'en-tête v2027 (charte § 3 : 44 px de haut, version couleur sur ivoire). */
export const LOGO = {
  src: "/images/axion-ia-logo-vectoriel-couleur.svg",
  alt: "Axion-IA.com, accueil",
  href: "/fr",
  largeur: 104,
  hauteur: 44,
} as const;
export const KICK = "QR code";
export const H1: TexteAccent = { avant: "Ce QR code n’est ", accent: "plus actif" };
export const PHRASE = "Le lien a été désactivé ou n’existe pas.";
export const BOUTONS = {
  principal: { libelle: "Aller sur Axion-IA.com", href: "/fr" },
  secondaire: { libelle: "Nous écrire", href: "/fr/contact" },
} as const;
export const TITRE_AUTRES = "Vous cherchiez peut-être";
export const AUTRES = [
  { libelle: "La Journée IA", href: "/fr/journee-ia" },
  { libelle: "Formations IA", href: "/fr/formations" },
  { libelle: "Réserver un appel", href: "/fr/appel" },
  { libelle: "Nous écrire", href: "/fr/contact" },
] as const;
export const PIED = [
  { libelle: "Mentions légales", href: "/fr/mentions-legales" },
  { libelle: "Confidentialité", href: "/fr/politique-confidentialite" },
] as const;
export const EMAIL = "contact@axion-ia.com";
