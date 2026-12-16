/**
 * Exemples de chaque rôle : tests (marque, mots interdits, contraste, rendu…) et planche de
 * contact. Aucune donnée réelle : les photos sont celles de la banque de la marque, les
 * personnes sont fictives et sans photo (silhouette).
 */
import type { Role } from "./regles";

export interface Fixture {
  nom: string;
  donnees: Record<string, unknown>;
}

const PHOTO = (src: string, alt: string) => ({ type: "photo", src, alt }) as const;

export const FIXTURES: Record<Role, Fixture[]> = {
  marque: [
    { nom: "defaut", donnees: {} },
    { nom: "soleil", donnees: { visuel: { type: "motif", motif: "soleil" } } },
  ],
  service: [
    {
      nom: "audit-photo",
      donnees: {
        titre: "Audit IA de votre entreprise",
        accent: "Audit",
        sousTitre: "Nous repérons où l'IA vous fait gagner du temps.",
        rubrique: "audit",
        visuel: PHOTO(
          "/images/axion-ia-williams-jullin-reunion-dirigeant.webp",
          "Williams Jullin échange avec un dirigeant lors d'un rendez-vous",
        ),
      },
    },
    {
      nom: "formation-motif",
      donnees: {
        titre: "Formations IA pour vos équipes",
        accent: "équipes",
        sousTitre: "Des ateliers concrets, pas de la théorie.",
        rubrique: "formation",
        ton: "safran",
      },
    },
    {
      nom: "automatisation-galets",
      donnees: {
        titre: "Automatisez les tâches qui vous freinent",
        accent: "Automatisez",
        rubrique: "automatisation",
        visuel: { type: "motif", motif: "galets" },
      },
    },
  ],
  article: [
    {
      nom: "photo",
      donnees: {
        titre: "Former ses équipes à l'IA, par où commencer",
        accent: "commencer",
        rubrique: "formation",
        categorie: "Guide",
        visuel: PHOTO(
          "/images/axion-ia-williams-jullin-visite-atelier-industriel-tablette.webp",
          "Williams Jullin en visite dans un atelier, tablette en main",
        ),
      },
    },
    {
      nom: "motif",
      donnees: {
        titre: "Comprendre l'IA sans jargon",
        accent: "sans",
        rubrique: "ressources",
        visuel: { type: "motif", motif: "vagues" },
      },
    },
  ],
  citation: [
    {
      nom: "defaut",
      donnees: {
        citation: "L'IA n'a de valeur que si vos équipes savent s'en servir",
        auteur: "Williams Jullin",
        fonction: "Fondateur",
        rubrique: "conseil",
      },
    },
    {
      nom: "formation",
      donnees: {
        citation: "Une formation courte, des gestes simples, des résultats visibles",
        auteur: "Camille",
        rubrique: "formation",
        visuel: { type: "motif", motif: "soleil" },
      },
    },
  ],
  donnees: [
    {
      nom: "pourcentage",
      donnees: {
        titre: "L'IA dans les entreprises françaises",
        accent: "entreprises",
        chiffre: "35 %",
        legende: "des entreprises utilisent déjà l'IA",
        source: "https://www.insee.fr/fr/statistiques",
        rubrique: "actualite",
      },
    },
  ],
  ville: [
    { nom: "lyon", donnees: { ville: "Lyon", departement: "Rhône" } },
    {
      nom: "composee",
      donnees: { ville: "Saint-Étienne", departement: "Loire", rubrique: "metiers" },
    },
  ],
  evenement: [
    {
      nom: "itinerant",
      donnees: {
        titre: "Le Tour France IA arrive dans votre ville",
        accent: "ville",
        lieu: "Partout en France",
        sousTitre: "Une journée offerte : audit et formation de votre équipe.",
      },
    },
    {
      nom: "atelier",
      donnees: {
        titre: "Atelier IA pour dirigeants",
        accent: "dirigeants",
        lieu: "Lyon",
        mois: "janvier",
        sousTitre: "Une demi-journée pour passer à l'action.",
      },
    },
    {
      nom: "conference",
      donnees: {
        titre: "Conférence IA et santé",
        accent: "santé",
        lieu: "Paris",
        mois: "mars",
        visuel: { type: "motif", motif: "galets" },
      },
    },
  ],
  offre: [
    {
      nom: "guide-pdf",
      donnees: {
        titre: "Le guide de l'IA pour dirigeants",
        accent: "guide",
        sousTitre: "Par où commencer, sans jargon.",
        rubrique: "ressources",
        objet: "Guide IA",
        cachet: "Guide PDF",
      },
    },
    {
      nom: "defaut",
      donnees: {
        titre: "Un accompagnement IA complet",
        accent: "complet",
        sousTitre: "Audit, formation et mise en place.",
        rubrique: "conseil",
      },
    },
  ],
  fondateur: [
    { nom: "defaut", donnees: {} },
    { nom: "par-cle", donnees: { cle: "implantations/lyon" } },
  ],
  collaborateur: [
    { nom: "elle", donnees: { prenom: "Camille", ville: "Lyon", accord: "f", famille: "elle" } },
    {
      nom: "lui",
      donnees: {
        prenom: "Jean-Baptiste",
        ville: "Saint-Germain-en-Laye",
        accord: "m",
        famille: "lui",
      },
    },
    {
      nom: "neutre",
      donnees: { prenom: "Li", departement: "le Finistère", accord: "n", famille: "neutre" },
    },
  ],
  "hub-equipe": [{ nom: "defaut", donnees: {} }],
  rejoindre: [{ nom: "defaut", donnees: {} }],
};

/** Toutes les fixtures à plat, avec leur rôle. */
export const TOUTES_LES_FIXTURES: Array<{
  role: Role;
  nom: string;
  donnees: Record<string, unknown>;
}> = (Object.entries(FIXTURES) as Array<[Role, Fixture[]]>).flatMap(([role, liste]) =>
  liste.map((f) => ({ role, ...f })),
);
