/**
 * Contenu de « Demande de devis reçue » v2027 (maquette 39-isolees-erreurs-landings/maquette-confirmations.html, type
 * `devis`). Aucune donnée saisie n'est relue ni affichée ; aucune promesse de délai ; aucun JSON-LD (l'`Order` disparaît).
 */
import type { PageRefonte } from "@/lib/refonte/pages";

/**
 * Clé d'interrupteur, ABSENTE de `pages.ts` tant que la page est éteinte. À l'allumage (PR à part) : ajouter
 * `"demande-devis-confirmation": "ancienne"` dans `REFONTE.pages`, puis la passer à « nouvelle ».
 */
export const CLE = "demande-devis-confirmation" as unknown as PageRefonte;
export const CHEMIN = "/demande-devis/confirmation";
export const TITRE_META = "Demande reçue · Axion-IA.com";
export const DESCRIPTION_META = "Votre demande de devis a bien été reçue par Axion-IA.com.";

export const TITRE = { avant: "Demande ", accent: "reçue", apres: "." } as const;
export const APPUI = "Une personne de l’équipe vous répond par e-mail.";
export const ETAPES = ["Reçue", "Lue par l’équipe", "Réponse par e-mail"] as const;
export const ICONES_ETAPES = ["etincelle", "personnes", "courrier"] as const;
export const PRESSE = {
  bouton: "Réserver un appel",
  href: "/fr/appel",
  micro: "Envie d’en parler ? Un échange, en visio ou par téléphone, gratuit et sans engagement.",
} as const;
export const TITRE_ATTENDANT = { avant: "En attendant, ", accent: "parcourez" } as const;
export const ENTREES: ReadonlyArray<{
  href: string;
  titre: string;
  appui: string;
  icone: "etincelle" | "aide" | "stylo";
}> = [
  {
    href: "/fr/journee-ia",
    titre: "La Journée IA",
    appui: "Audit le matin, formation l’après-midi",
    icone: "etincelle",
  },
  { href: "/fr/faq", titre: "Questions fréquentes", appui: "Les réponses courtes", icone: "aide" },
  { href: "/fr/blog", titre: "Blog", appui: "Exemples et conseils", icone: "stylo" },
];
export const RETOUR = { href: "/fr", nom: "Retour à l’accueil" } as const;
export const FIL = [
  { nom: "Accueil", href: "/" },
  { nom: "Confirmation", href: CHEMIN },
] as const;
