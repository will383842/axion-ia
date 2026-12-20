/**
 * Configuration centrale du parrainage du blog 2027 : Finom, BoursoBank, Systeme.io.
 * Source unique des textes, des liens et des primes ; aucun secret (les liens de parrainage sont publics).
 * Pas de logo : le nom reste en texte (F160 § 7, pas d'accord écrit des marques).
 * Un lien vide = l'offre n'existe pas encore : BoursoBank l'est tant que Will n'a pas donné son lien (mode « solo »).
 */

export interface OffrePartenaire {
  /** Repère court, sert à Plausible (`^[a-z0-9-]{1,40}$`). */
  readonly id: string;
  readonly actif: boolean;
  /** Lien de parrainage ; vide = carte absente. */
  readonly lien: string;
  readonly nom: string;
  readonly cible: "pro" | "perso";
  readonly nature: string;
  /** Prime pour le filleul, en euros ; `null` = aucun montant cité. */
  readonly prime: number | null;
  /** AAAA-MM-JJ ; plus de 60 jours sans vérification = montant masqué. */
  readonly primeVerifieeLe: string | null;
  readonly points: readonly [string, string];
  readonly conditionsUrl: string;
  /** Capsule en tête de carte. */
  readonly etiquette: "Pro" | "Perso";
  /** Société qui émet l’offre, citée dans la ligne légale unique de l’encart. */
  readonly emetteur: string;
  readonly ordre: number;
}

export const OFFRES_PARRAINAGE = [
  {
    id: "finom",
    actif: true,
    lien: "https://app.finom.co/r/wQJwedmp",
    nom: "Finom",
    cible: "pro",
    nature: "Compte professionnel en ligne",
    prime: 250,
    primeVerifieeLe: "2026-12-20",
    points: ["0 €/mois pour les indépendants", "IBAN français"],
    conditionsUrl: "https://finom.co/fr-fr/promoactions/promo-referral-program-2024/",
    etiquette: "Pro",
    emetteur: "Finom Payments B.V.",
    ordre: 1,
  },
  {
    id: "boursobank",
    actif: true,
    // VIDE à dessein : tant que Will n'a pas donné le lien, l'offre est absente et le mode reste « solo ».
    lien: "",
    nom: "BoursoBank",
    cible: "perso",
    nature: "Banque en ligne, compte personnel",
    prime: 180,
    primeVerifieeLe: "2026-12-20",
    points: ["IBAN français", "Tout se gère dans l’application"],
    conditionsUrl: "https://www.boursobank.com/bon-plan/parrainage-boursobank",
    etiquette: "Perso",
    emetteur: "BoursoBank",
    ordre: 2,
  },
] as const satisfies readonly OffrePartenaire[];

export interface TuileSystemeIo {
  readonly id: "mail" | "vente" | "site" | "forma";
  readonly titre: string;
  readonly texte: string;
}

export interface OffreSystemeIo {
  readonly id: "systemeio";
  readonly actif: boolean;
  readonly lien: string;
  readonly nom: string;
  readonly dateOffre: string;
  readonly titre: string;
  readonly phrase: string;
  readonly tuiles: readonly [TuileSystemeIo, TuileSystemeIo, TuileSystemeIo, TuileSystemeIo];
  readonly gratuit: string;
  readonly gratuitSuite: string;
  readonly bouton: string;
  readonly etiquette: string;
}

export const OFFRE_SYSTEME_IO = {
  id: "systemeio",
  actif: true,
  lien: "https://systeme.io/fr?sa=sa021992340519483e664c4fb308e5167a2b0c236b",
  nom: "Systeme.io",
  dateOffre: "2026-12-20",
  titre: "Vos e-mails clients, tout simplement",
  phrase:
    "Systeme.io réunit dans un seul outil ce qu’il faut pour écrire à vos clients et vendre en ligne.",
  tuiles: [
    { id: "mail", titre: "Campagnes e-mail", texte: "Envoyées en quelques clics." },
    { id: "vente", titre: "Pages de vente", texte: "Pour présenter votre offre." },
    { id: "site", titre: "Site et blog", texte: "Vos pages, à votre nom." },
    { id: "forma", titre: "Formations en ligne", texte: "Vos cours, en ligne." },
  ],
  gratuit: "Formule gratuite pour commencer",
  gratuitSuite: ", sans carte bancaire.",
  bouton: "Essayer gratuitement",
  etiquette: "Publicité · lien d’affiliation",
} as const satisfies OffreSystemeIo;
