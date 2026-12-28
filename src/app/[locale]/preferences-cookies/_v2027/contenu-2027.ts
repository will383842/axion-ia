/**
 * Textes de `/fr/preferences-cookies` v2027 (maquette 47-legal-rgpd-complements). Les faits (cookies, durée, outils,
 * pages concernées) viennent de l'ancienne page, mot pour mot sur le fond ; seule la forme change. Le mécanisme de
 * consentement (`CookieConsentControl`) n'est pas touché. Marque : « Axion-IA.com », jamais « Axion-IA » seul.
 */
export const CHEMIN = "/preferences-cookies";
export const NOM_PAGE = "Préférences cookies";
export const TITRE_META = "Préférences cookies · Axion-IA.com";
export const DESCRIPTION_META =
  "Choisissez les cookies que vous acceptez sur Axion-IA.com : mesure d’audience, pixel publicitaire, calendrier. Modifiable à tout moment.";
export const DATE_MAJ_ISO = "2026-12-20";

export const PUCE = "RGPD";
export const TITRE_H1 = { avant: "Préférences ", accent: "cookies" } as const;
/** Réponse en tête (`data-en-bref`) : ce que fait la page, en une phrase qui nomme le site. */
export const EN_BREF =
  "Cette page d’Axion-IA.com vous laisse accepter ou refuser les cookies soumis à votre accord, et changer d’avis à tout moment.";

export const CHIFFRES: ReadonlyArray<{ valeur: string; libelle: string }> = [
  { valeur: "0", libelle: "cookie de suivi tiers par défaut" },
  { valeur: "3", libelle: "outils soumis à votre accord" },
  { valeur: "13 mois", libelle: "durée de votre choix" },
];

export const TITRE_SANS_ACCORD = {
  avant: "Ce qui fonctionne ",
  accent: "sans votre accord",
} as const;
export interface Tuile {
  readonly titre: string;
  readonly texte: string;
  readonly ton: "vert" | "peche" | "sable";
  readonly picto: "bouclier" | "courbe" | "drapeau";
}
export const TUILES: ReadonlyArray<Tuile> = [
  {
    titre: "Cookies nécessaires",
    texte:
      "Seuls des cookies fonctionnels strictement nécessaires (langue, session admin, appareil reconnu de la console admin pendant 180 jours) sont déposés.",
    ton: "vert",
    picto: "bouclier",
  },
  {
    titre: "Statistiques sans cookie",
    texte:
      "Plausible, auto-hébergé, toujours actif : aucune donnée personnelle collectée, aucun cookie, IP anonymisée côté serveur.",
    ton: "peche",
    picto: "courbe",
  },
  {
    titre: "Rien d’autre par défaut",
    texte: "Pas de publicitaire, pas de Google Analytics, pas de Facebook Pixel.",
    ton: "sable",
    picto: "drapeau",
  },
];

export const TITRE_OUTILS = {
  avant: "Trois outils ",
  accent: "soumis à votre consentement",
} as const;
export interface Outil {
  readonly etiquette: string;
  readonly nom: string;
  /** Segments de texte ; les éléments `{ code }` sont rendus en `<code>`. */
  readonly texte: ReadonlyArray<string | { code: string }>;
}
export const OUTILS: ReadonlyArray<Outil> = [
  {
    etiquette: "Avec votre accord",
    nom: "Microsoft Clarity",
    texte: [
      "Heatmaps et session replay anonymisé. Cookies ",
      { code: "_clck" },
      " et ",
      { code: "_clsk" },
      ", chargés seulement après votre accord explicite via le bandeau. Transfert UE → US encadré par des clauses contractuelles types.",
    ],
  },
  {
    etiquette: "Avec votre accord",
    nom: "Pixel Meta",
    texte: [
      "Facebook / Instagram, limité aux pages /apporteur-affaires, /apporteur-affaires/video et leurs pages de remerciement. Cookies ",
      { code: "_fbp" },
      " et ",
      { code: "_fbc" },
      ", après ce même accord, que le bandeau nomme sur ces pages.",
    ],
  },
  {
    etiquette: "À chaque visite",
    nom: "Calendly",
    texte: [
      "Calendrier de réservation, sur la page /appel : chargé seulement après un clic sur « Afficher le calendrier ». Ce choix n’est volontairement pas conservé : il vous est redemandé à chaque visite, et ne pas cliquer suffit à le retirer.",
    ],
  },
];

export const TITRE_CHOIX = { avant: "Votre ", accent: "choix" } as const;
export const TEXTE_CHOIX =
  "Votre choix pour Microsoft Clarity est conservé 13 mois et se change ici, à tout moment. Le retirer est aussi simple que le donner.";
export const TEXTE_DROITS_AVANT =
  "Pour exercer vos droits RGPD ou demander un journal complet des cookies déposés, écrivez à ";
export const COURRIEL = "contact@axion-ia.com";

export const TITRE_VOIR = "Voir aussi";
export const LIENS_VOIR: ReadonlyArray<{ href: string; libelle: string }> = [
  { href: "/cookies", libelle: "Politique de cookies complète" },
  { href: "/politique-confidentialite", libelle: "Politique de confidentialité" },
  { href: "/sous-processeurs", libelle: "Sous-traitants" },
  { href: "/mes-donnees", libelle: "Mes données" },
];
