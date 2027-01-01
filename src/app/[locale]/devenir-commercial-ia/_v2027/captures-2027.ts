/**
 * Les vraies captures de la landing (liste : `refonte-2027/41-landing-apporteurs/CAPTURES-A-FAIRE.md`, dépôt des plans).
 * Règle : on n'affiche JAMAIS une image provisoire ni inventée. Tant qu'une capture n'est pas prise sur la page codée
 * (compte d'exemple, préproduction), son entrée reste `null` et la section s'affiche sans image.
 * Une capture posée : fichier WebP dans `public/refonte/pages/landing-apporteurs/`, dimensions réelles du fichier.
 */
export interface CaptureEcran {
  src: string;
  largeur: number;
  hauteur: number;
  alt: string;
  /** Légende visible propre à l'image ; sans elle, la légende de la section est reprise. */
  legende?: string;
}

/**
 * 24/12/2026 : les primes et les challenges changent chaque mois, la page ne montre donc plus aucun montant de prime.
 * Les captures des primes affichent toujours un montant : retirées (`null`). Celles de l’espace apporteur sont refaites
 * sans challenge.
 *
 * Espace apporteur : vrai rendu du nouvel espace (`_v10/`), données inventées, produit par
 * `scripts/apporteurs/captures-espace-v10.ts`.
 */
export const CAPTURES: {
  pageTel: CaptureEcran | null;
  pageBureau: CaptureEcran | null;
  primesTel: CaptureEcran | null;
  primesBureau: CaptureEcran | null;
  espaceTel: CaptureEcran | null;
  espaceBureau: CaptureEcran | null;
  suiviTel: CaptureEcran | null;
  suiviBureau: CaptureEcran | null;
  commissionsTel: CaptureEcran | null;
  commissionsBureau: CaptureEcran | null;
  supportsTel: CaptureEcran | null;
  supportsBureau: CaptureEcran | null;
} = {
  pageTel: {
    src: "/refonte/pages/landing-apporteurs/page-tel.webp",
    largeur: 780,
    hauteur: 1688,
    alt: "Exemple sur téléphone : la page web d’une apporteuse fictive, Julie, à Lyon, avec son initiale à la place d’une photo.",
  },
  pageBureau: {
    src: "/refonte/pages/landing-apporteurs/page-bureau.webp",
    largeur: 2880,
    hauteur: 1800,
    alt: "Exemple sur ordinateur : la page web d’une apporteuse fictive, Julie, à Lyon, avec sa présentation et la carte de son département.",
  },
  primesTel: null,
  primesBureau: null,
  espaceTel: {
    src: "/refonte/pages/landing-apporteurs/espace-apporteur-affaires-accueil-telephone.webp",
    largeur: 780,
    hauteur: 1688,
    alt: "Accueil de l’espace apporteur d’affaires Axion-IA.com sur téléphone : prochain versement et sa date limite, bouton « Déclarer une entreprise » et début de la liste des entreprises en cours.",
    legende: "Exemple avec des données fictives : l’accueil de l’espace apporteur.",
  },
  espaceBureau: {
    src: "/refonte/pages/landing-apporteurs/espace-apporteur-affaires-accueil-ordinateur.webp",
    largeur: 2880,
    hauteur: 1800,
    alt: "Accueil de l’espace apporteur d’affaires Axion-IA.com sur ordinateur : menu, prochain versement, bouton « Déclarer une entreprise » et trois entreprises fictives en cours.",
    legende: "Exemple avec des données fictives : l’accueil de l’espace apporteur.",
  },
  suiviTel: {
    src: "/refonte/pages/landing-apporteurs/espace-apporteur-affaires-suivi-entreprises-telephone.webp",
    largeur: 780,
    hauteur: 1688,
    alt: "Écran « Mes entreprises » de l’espace apporteur d’affaires Axion-IA.com sur téléphone : le chemin d’une vente, de la déclaration au versement, et le nombre d’entreprises à suivre et protégées.",
    legende: "Exemple avec des données fictives : le suivi des entreprises.",
  },
  suiviBureau: {
    src: "/refonte/pages/landing-apporteurs/espace-apporteur-affaires-suivi-entreprises-ordinateur.webp",
    largeur: 2880,
    hauteur: 1800,
    alt: "Écran « Mes entreprises » de l’espace apporteur d’affaires Axion-IA.com sur ordinateur : le chemin d’une vente, les entreprises à suivre, protégées et terminées, et une entreprise fictive en attente de réponse.",
    legende: "Exemple avec des données fictives : le suivi des entreprises.",
  },
  commissionsTel: {
    src: "/refonte/pages/landing-apporteurs/espace-apporteur-affaires-commissions-virements-telephone.webp",
    largeur: 780,
    hauteur: 1688,
    alt: "Écran « Mes commissions » de l’espace apporteur d’affaires Axion-IA.com sur téléphone : prochain versement, date limite et facture que ce versement contient.",
    legende: "Exemple avec des données fictives : les commissions et les virements.",
  },
  commissionsBureau: {
    src: "/refonte/pages/landing-apporteurs/espace-apporteur-affaires-commissions-virements-ordinateur.webp",
    largeur: 2880,
    hauteur: 1800,
    alt: "Écran « Mes commissions » de l’espace apporteur d’affaires Axion-IA.com sur ordinateur : prochain versement, date limite, facture à télécharger et commission à venir d’une entreprise fictive.",
    legende: "Exemple avec des données fictives : les commissions et les virements.",
  },
  supportsTel: {
    src: "/refonte/pages/landing-apporteurs/espace-apporteur-affaires-supports-telephone.webp",
    largeur: 780,
    hauteur: 1688,
    alt: "Écran « Mes supports » de l’espace apporteur d’affaires Axion-IA.com sur téléphone : onglets Fiches, Ma carte, Pour moi, Kit réseaux et Imprimer, puis les premiers supports à remettre aux clients.",
    legende: "Exemple avec des données fictives : les supports à remettre.",
  },
  supportsBureau: {
    src: "/refonte/pages/landing-apporteurs/espace-apporteur-affaires-supports-ordinateur.webp",
    largeur: 2880,
    hauteur: 1800,
    alt: "Écran « Mes supports » de l’espace apporteur d’affaires Axion-IA.com sur ordinateur : quatre flyers à remettre aux clients, sur les formations, les automatisations, les apports de l’IA et l’audit.",
    legende: "Exemple avec des données fictives : les supports à remettre.",
  },
};
