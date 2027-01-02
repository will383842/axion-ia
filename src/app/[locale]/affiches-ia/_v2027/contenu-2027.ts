/** Textes de la page `/fr/affiches-ia` (ceux des affiches sont dans `src/content/affiches.ts`). Aucun nombre d'affiches écrit. */
import { JOURNEE_IA_TIER, formatTierPrice } from "@/content/pricing";
import { SLOGAN_AXION_COURT } from "@/lib/marque/slogan";

export const H1 = "Nos affiches et flyers sur l’IA en entreprise";
export const TITRE_META = "Affiches et flyers IA pour les entreprises | Axion-IA.com";
export const DESCRIPTION_META =
  "Les affiches et flyers d’Axion-IA.com expliqués : La Journée IA, audit, formations, automatisations, coaching du dirigeant. Partout en France.";
export const EN_BREF =
  "Axion-IA.com présente ici ses affiches et flyers, une image pour chaque offre et pour chaque situation de dirigeant : La Journée IA, l’audit, les formations, les automatisations, la trésorerie, les marges. Pour les entreprises, les associations et les collectivités, partout en France.";
export const TITRE_EN_BREF = "En bref";

/** La ligne de `/llms.txt`, fichier plafonné : une seule phrase. */
export const PHRASE_LLMS =
  "Une image pour chaque offre et chaque situation de dirigeant, sous licence CC BY 4.0.";

/** Dernier mot d'un titre en italique serif (charte D3, et D1 sur le H1). Le texte reste identique. */
export function motAccent(titre: string) {
  const i = titre.lastIndexOf(" ") + 1;
  return { avant: titre.slice(0, i), accent: titre.slice(i) };
}

export const FIL = [
  { nom: "Accueil", href: "/" },
  { nom: "Affiches et flyers", href: "/affiches-ia" },
] as const;

export const PARTIES = [
  { famille: "offre", id: "nos-offres", titre: "Nos offres" },
  { famille: "situation", id: "selon-votre-situation", titre: "Selon votre situation" },
] as const;

/** Phrase de prix de La Journée IA : montant lu dans `pricing.ts`, jamais retapé. */
export const PRIX_JOURNEE = `La Journée IA est à ${formatTierPrice(JOURNEE_IA_TIER, "fr")} la journée.`;

/** Retour vers le catalogue (posé seulement s'il est ouvert). */
export const LIEN_CATALOGUE = "Lire le catalogue 2027";

export const TITRE_FAQ = "Vos questions";
export const FAQ = [
  {
    q: "Puis-je réutiliser ces affiches ?",
    r: "Oui, en citant Axion-IA.com et en donnant le lien vers la licence CC BY 4.0. Le logo reste protégé.",
  },
  {
    q: "Puis-je imprimer ces affiches gratuitement ?",
    r: "Oui, vous pouvez les imprimer sans rien payer, y compris dans votre entreprise, avec le crédit « Axion-IA.com » et le lien vers la licence CC BY 4.0.",
  },
  {
    q: "Comment télécharger une affiche ?",
    r: "Cliquez sur l’affiche : l’image s’ouvre en grand, prête à enregistrer.",
  },
  {
    q: "Comment parler de mon projet ?",
    r: "Réservez un appel : un échange gratuit avec une personne de l’équipe, en visio ou au téléphone.",
  },
] as const;

export const FIN = {
  titre: "Parlons de votre entreprise",
  texte: SLOGAN_AXION_COURT,
} as const;
