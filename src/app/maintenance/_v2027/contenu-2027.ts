/**
 * Textes des pages d'erreur v2027 (404 et maintenance), tirés de `39-isolees-erreurs-landings/maquette-404.html` et
 * `maquette-maintenance.html`. Aucun prix, aucune durée, aucune promesse de délai (la maintenance ne dit pas « quelques minutes »).
 * Le statut HTTP n'est PAS décidé ici : il reste celui de l'ancienne page (404 diffusé en flux ; maintenance servie en page
 * statique, donc 200 : le 503 avec `Retry-After` est à poser à la bascule, cf. FICHE-SEO § 6).
 * Apostrophe typographique ’ dans tout texte visible (LEXIQUE-HARMONIE).
 */
import { RDV } from "@/components/nav/v2027/nav-registre";

export const CLE_ERREUR = "erreur" as const;

/** Titre de l'onglet : chaîne simple, la marque « · Axion-IA.com » est ajoutée UNE fois par le gabarit du layout. */
export const TITRE_404 = "Page introuvable";
export const DESCRIPTION_404 =
  "Cette page n’existe plus ou a été déplacée. Cherchez sur Axion-IA.com ou reprenez l’un des chemins ci-dessous.";

export const PUCE_404 = "Erreur 404";
export const H1_404 = { avant: "Cette page est ", accent: "introuvable" } as const;
export const APPUI_404 = "Le lien a changé, ou contient une faute de frappe.";
export const RECHERCHE_404 = {
  action: "/fr/recherche",
  libelle: "Rechercher sur Axion-IA.com",
  indice: "Rechercher sur le site",
  bouton: "Rechercher",
} as const;
export const ACCUEIL_404 = { libelle: "Retour à l’accueil", href: "/fr" } as const;
export const ECRIRE_404 = { libelle: "Nous écrire", href: "/fr/contact" } as const;
export const TITRE_CHEMINS = { avant: "Vous cherchiez ", accent: "peut-être" } as const;

/** Pictogramme d'un chemin (tracés dans `Corps404.tsx`). */
export type Picto404 = "journee" | "formations" | "appel" | "ecrire";

/**
 * Les quatre chemins : liens du site sans préfixe de locale ajouté ici (les `href` portent déjà `/fr`).
 * `depuis` : emplacement du clic vers l'appel (événement Plausible « Appel clic », H10). Constante de build : la 404 est
 * rendue dans des routes statiques, rien n'y est lu de la requête.
 */
export const CHEMINS_404: ReadonlyArray<{
  libelle: string;
  href: string;
  picto: Picto404;
  depuis?: string;
}> = [
  { libelle: "La Journée IA", href: "/fr/journee-ia", picto: "journee" },
  { libelle: "Formations IA", href: "/fr/formations", picto: "formations" },
  { libelle: RDV.fr, href: `/fr${RDV.href}`, picto: "appel", depuis: "erreur-404" },
  { libelle: "Nous écrire", href: "/fr/contact", picto: "ecrire" },
];

export const TITRE_MAINTENANCE = "Maintenance en cours";
export const PUCE_MAINTENANCE = "Maintenance · 503";
export const H1_MAINTENANCE = { avant: "Maintenance ", accent: "en cours" } as const;
export const APPUI_MAINTENANCE = "Le site revient dès la fin de l’intervention.";
export const REESSAYER = "Réessayer";
export const URGENCE = { texte: "Une urgence ?", mail: "contact@axion-ia.com" } as const;
