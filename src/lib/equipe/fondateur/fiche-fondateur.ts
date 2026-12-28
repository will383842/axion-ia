// Page du fondateur (`/fr/equipe/williams`, interrupteur `equipe.page_fondateur_v2` allumé) :
// DONNÉES seulement. Le rendu est celui d'un collaborateur homme (`<ProfilCollaborateur>` sous
// `<FicheAvecPalette palette="collaborateur">`) : même héros, mêmes sections, mêmes pastilles.
// Décision de Will (08/12/2026, maquette `gabarit/v10b/maquette-williams.html`).
//
// Règle des contenus « à fournir par Williams » (parcours daté, déclic, citation) : fournis, ils
// remplissent la section du gabarit ; absents, la section n'existe pas (jamais un texte provisoire).
// Module PUR : aucun accès base ; la lecture des contenus fournis est faite par `page-v2.ts`.

import { FOUNDER } from "@/lib/brand";
import { FONDATEUR_V8, type QrFondateur } from "@/content/equipe/fondateur-v8";
import { ficheDepuisWilliams, type FicheComplete } from "@/lib/equipe/adaptateurs";
import type { ContenuFiche, ContenuV2 } from "@/lib/equipe/contenu";
import type { FicheCollaborateur } from "@/lib/equipe/types";
import type { ContenuFondateur } from "./contenu-provisoire";

/** Pastille au-dessus du H1, ligne « Rôle » de la carte « Qui est … ». */
const PASTILLE = "Fondateur · Axion-IA.com";
const ROLE = "Fondateur et CEO";
const ROLE_COMPLET = "Fondateur et CEO d’Axion-IA.com";
const PRESENTATION = [
  "Williams Jullin a fondé Axion-IA.com, une entreprise française.",
  "Fondateur et CEO, il dirige collaborateurs et spécialistes. Il fixe le cap.",
  "Nous transformons votre entreprise. L’IA est le moyen\u00a0: nous l’installons dans vos outils.",
].join("\n\n");
const REPONSE_COURTE =
  "Williams Jullin, fondateur et CEO, dirige l’équipe d’Axion-IA.com, une entreprise française. Nous prenons des tâches en charge et installons l’IA dans vos outils.";
const ZONE =
  "Nous intervenons partout en France. Les données sont hébergées dans l’Union européenne.";

/** Année (4 chiffres) lue dans une période fournie, pour le repère « Parcours depuis ». */
function anneeDe(periode: string): number | undefined {
  const a = /\d{4}/.exec(periode)?.[0];
  return a ? Number(a) : undefined;
}

export interface EntreeFicheFondateur {
  contenu: ContenuFondateur;
  faq: ReadonlyArray<QrFondateur>;
  /** ISO : date affichée « Mis à jour le » = `dateModified` du JSON-LD. */
  dateModified: string;
}

/** Fiche + contenu du fondateur, au format du gabarit collaborateur (réponses « v2 »). */
export function ficheFondateurPourGabarit({
  contenu: fourni,
  faq,
  dateModified,
}: EntreeFicheFondateur): FicheComplete {
  // Les métiers et citations de l'ancienne fiche n'entrent pas : le gabarit n'en lit aucun.
  const { metiers: _metiers, citations: _citations, ...socle } = ficheDepuisWilliams().fiche;
  const fiche: FicheCollaborateur = {
    ...socle,
    accord: "m",
    fonction: ROLE_COMPLET,
    reponseQui: REPONSE_COURTE,
    ...(socle.photo ? { photo: { ...socle.photo, alt: FONDATEUR_V8.altPortrait } } : {}),
  };

  const etapes: ContenuV2["etapes"] = (fourni.parcours ?? []).map((e) => {
    const annee = anneeDe(e.periode);
    return { periode: e.periode, texte: e.fonction, ...(annee !== undefined ? { annee } : {}) };
  });
  const v2: ContenuV2 = {
    presentation: fourni.declic ? `${PRESENTATION}\n\n${fourni.declic}` : PRESENTATION,
    langues: [],
    etapes,
    secteurs: [],
    // Citation fournie : carte « Pourquoi Axion-IA.com » du parcours (la page de Williams la lit ici).
    citations: fourni.citations?.[0] ? [fourni.citations[0].texte] : [],
    zone: ZONE,
    affichage: {
      titre: `${FOUNDER.fullName}, fondateur d’Axion-IA.com`,
      pastille: PASTILLE,
      role: ROLE,
    },
  };

  const b = FONDATEUR_V8;
  const casClients = (fourni.cas ?? []).map((c) => ({ avant: c.avant, apres: c.apres }));
  const exemples = casClients.length === 0;
  const lignesAvantApres = exemples
    ? b.ceQueNousFaisons.avantApres.map((l) => ({ avant: l.avant, apres: l.apres }))
    : casClients;

  const contenu: ContenuFiche = {
    v2,
    titreSeo: b.titreSeo,
    metaDescription: b.metaDescription,
    sousTitre: b.accroche,
    dateMiseAJour: dateModified,
    pastilles: [...b.bandeReperes],
    pastillesDetaillees: [
      { libelle: b.bandeReperes[0], icone: "zone" },
      { libelle: b.bandeReperes[1], icone: "donnees" },
      { libelle: b.bandeReperes[2], icone: "entreprise" },
    ],
    entetes: {
      "en-bref": { surTitre: "En bref", question: `${FOUNDER.fullName} en bref` },
      "avant-apres": { surTitre: "Avant, après", question: "Avant, après" },
      rassurance: { surTitre: "Ce que nous faisons", question: b.ceQueNousFaisons.titre },
      methode: { surTitre: "Méthode", question: b.methode.titre, reponse: b.methode.phrase },
      faq: { surTitre: "Questions", question: b.faqTitre },
    },
    identite: [
      { terme: "Rôle", valeur: ROLE, icone: "fonction" },
      { terme: "Mission", valeur: "Dirige l’équipe d’Axion-IA.com", icone: "entreprise" },
      { terme: "Siège", valeur: "Grenoble", icone: "lieu" },
      { terme: "Interventions", valeur: "Partout en France", icone: "zone" },
      { terme: "Pour qui", valeur: "TPE, PME, dirigeants de tous métiers", icone: "cible" },
    ],
    avantApres: {
      titre: "Avant, après",
      lignes: lignesAvantApres,
      phrase: exemples
        ? "Trois exemples de ce que nous changeons."
        : "Ce que nous avons changé, avec l’accord écrit de nos clients.",
    },
    rassurance: {
      titre: b.ceQueNousFaisons.titre,
      accroche: b.ceQueNousFaisons.reponse,
      points: [
        {
          titre: b.ceQueNousFaisons.cartes[0],
          texte: "Devis préparés, relances suivies\u00a0: nous les faisons.",
        },
        {
          titre: b.ceQueNousFaisons.cartes[1],
          texte: "Installée là où vous travaillez déjà, avec une saisie unique.",
        },
        {
          titre: b.ceQueNousFaisons.cartes[2],
          texte: "Moins d’administratif, plus de temps pour votre métier.",
        },
      ],
    },
    methode: {
      titre: b.methode.titre,
      etapes: [
        {
          numero: "01",
          moment: "Avec vous",
          titre: "Repérer",
          texte: "Nous repérons les tâches où l’IA est utile, et leur coût.",
        },
        {
          numero: "02",
          moment: "Avec Axion-IA.com",
          titre: "Mettre en place",
          texte: "Nous mettons l’IA en place dans vos outils.",
        },
        {
          numero: "03",
          moment: "Avec vous",
          titre: "Faire durer",
          texte: "Nous formons vos équipes pour que l’usage dure.",
        },
      ],
      conclusion: b.methode.phrase,
    },
    faq: faq.map((q) => ({
      id: q.id,
      question: q.question,
      answer: q.reponse,
      origine: "commun" as const,
    })),
    appelFinal: {
      titre: "Parler à l’équipe",
      texte: "Sans engagement. Axion-IA.com vous répond et organise la suite.",
      bouton: "Écrire à Axion-IA.com",
      boutonSecondaire: "Réserver une visio avec Axion-IA.com",
    },
    liens: { linkedin: FOUNDER.linkedin },
  };
  return { fiche, contenu };
}
