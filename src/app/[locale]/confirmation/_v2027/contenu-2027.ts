/**
 * Contenu de « Confirmation » v2027 (FICHE-SEO § 3). Le type vient de `?type=` : liste fermée, jamais recopié tel quel
 * (aucune donnée personnelle n'entre ni ne sort de cette page : pas de nom, d'e-mail ni de texte saisi).
 */
export const CHEMIN = "/confirmation";
export const TYPES = ["contact", "audit", "implementation", "intervention", "newsletter"] as const;
export type TypeConfirmation = (typeof TYPES)[number];

export function typeSur(valeur: string | undefined): TypeConfirmation {
  return (TYPES as ReadonlyArray<string>).includes(valeur ?? "")
    ? (valeur as TypeConfirmation)
    : "contact";
}

export interface VarianteConfirmation {
  a: string;
  b: string;
  appui: string;
  /** Troisième étape de la frise ; absente = pas de frise (inscription à la lettre). */
  reponse?: string;
}

export const VARIANTES: Record<TypeConfirmation, VarianteConfirmation> = {
  contact: {
    a: "Message",
    b: "reçu",
    appui: "Une personne de l’équipe vous répond par e-mail.",
    reponse: "Réponse par e-mail",
  },
  audit: {
    a: "Demande",
    b: "reçue",
    appui: "Nous revenons vers vous avec une réponse personnalisée.",
    reponse: "Réponse personnalisée",
  },
  implementation: {
    a: "Demande",
    b: "reçue",
    appui: "Nous revenons vers vous avec une réponse personnalisée.",
    reponse: "Réponse personnalisée",
  },
  intervention: {
    a: "Réservation",
    b: "enregistrée",
    appui: "Nous revenons vers vous avec une réponse personnalisée.",
    reponse: "Réponse personnalisée",
  },
  newsletter: {
    a: "Inscription",
    b: "reçue",
    appui: "Votre inscription à la lettre est enregistrée.",
  },
};

export const TITRE_META = "Message reçu · Axion-IA.com";
export const DESCRIPTION_META = "Votre demande a bien été reçue par Axion-IA.com.";

export const ETAPES = ["Reçu", "Lu par l’équipe"] as const;
export const ICONES_ETAPES = ["etincelle", "personnes", "courrier"] as const;

export const PRESSE = { bouton: "Réserver un appel", href: "/fr/appel" } as const;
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
