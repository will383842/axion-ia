/**
 * Les avantages permis (plan 12, B.2), un identifiant et un texte chacun. Une page en choisit quelques-uns.
 * `ecran` : l'avantage dépend d'un écran de l'espace apporteur. Écran non confirmé allumé = avantage ABSENT du HTML.
 */
import { APERCU_CARTE_AFFICHE } from "./apercus/mots";
import type { ChiffresPages } from "./chiffres";

export type Ecran = "espace" | "page-a-votre-nom" | "outils";

/**
 * État des écrans en production (plan 13, A.16). « page-a-votre-nom » et « outils » allumés sur le relevé du 28/12/2026
 * (plan envie-2027, `01-avantages-reels.md`).
 */
export const ECRANS_ALLUMES: Readonly<Record<Ecran, boolean>> = {
  espace: true,
  "page-a-votre-nom": true,
  outils: true,
};

/** Interrupteur de la ligne de parrainage des challenges (`formules.ligneParrainage`). */
export const PARRAINAGE_AFFICHE: boolean = true;

export interface Avantage {
  titre: string;
  texte: (c: ChiffresPages) => string;
  ecran?: Ecran;
  /** Vrai si le texte porte un montant : la section doit dire « à titre indicatif, selon le contrat ». */
  montant?: boolean;
}

const fixe = (t: string) => () => t;

export const AVANTAGES: Readonly<Record<string, Avantage>> = {
  "deux-commissions": {
    titre: "Deux commissions",
    texte: (c) =>
      c.affiches
        ? "Une sur les Journées IA payées, une sur les mises en service payées, à titre indicatif, selon le contrat."
        : "Deux commissions prévues au contrat, détaillées avant de signer.",
  },
  challenges: {
    titre: "Des challenges dans l'année",
    texte: fixe(
      "Chaque challenge a son règlement et porte sur des commandes payées en entier. Participer est libre : aucun objectif n'est imposé.",
    ),
  },
  "espace-personnel": {
    titre: "Un espace personnel",
    texte: fixe(
      "Un espace personnel pour gérer votre activité : vos entreprises déclarées, vos commissions, vos factures, vos documents.",
    ),
    ecran: "espace",
  },
  "page-a-votre-nom": {
    titre: "Une page à votre nom",
    texte: fixe("Une page web à votre nom, que vous pouvez corriger ou retirer."),
    ecran: "page-a-votre-nom",
  },
  "outils-prets": {
    titre: "Des supports prêts",
    texte: fixe(
      `Des supports à votre nom, à imprimer : fiches de présentation, ${
        APERCU_CARTE_AFFICHE ? "carte de visite, " : ""
      }images.`,
    ),
    ecran: "outils",
  },
  liberte: {
    titre: "Votre liberté",
    texte: fixe("Sans horaires, sans exclusivité, sans objectif, sans compte rendu."),
  },
  "pas-de-frais": {
    titre: "Aucun frais d'entrée",
    texte: fixe("Vous démarrez sans payer d'entrée et sans exclusivité, à votre rythme."),
  },
  "entreprise-reservee": {
    titre: "Une entreprise réservée",
    texte: fixe(
      "L'entreprise que vous déclarez vous est réservée 60 jours, puis 6 mois si elle prend rendez-vous dans ce délai.",
    ),
  },
  paiement: {
    titre: "Un paiement prévu au contrat",
    texte: fixe(
      "Le client a tout payé : votre commission vous est virée, dans le délai écrit dans votre contrat, si vos pièces sont à jour.",
    ),
  },
  "arret-libre": {
    titre: "Vous arrêtez quand vous voulez",
    texte: fixe("Par courriel, avec 30 jours de préavis."),
  },
  "pas-technicien": {
    titre: "Aucune technique à connaître",
    texte: fixe("Vous n'avez pas à connaître l'IA pour présenter une entreprise."),
  },
  "contrat-lisible": {
    titre: "Un contrat à lire avant de signer",
    texte: fixe("Les autres conditions de la commission y sont écrites."),
  },
};

/** Les avantages d'une page dont l'écran est allumé, dans l'ordre demandé. Identifiant inconnu : erreur. */
export function avantagesVisibles(ids: ReadonlyArray<string>, c: ChiffresPages) {
  return ids.flatMap((id) => {
    const a = AVANTAGES[id];
    if (!a) throw new Error(`Avantage inconnu : ${id}`);
    if (a.ecran && !ECRANS_ALLUMES[a.ecran]) return [];
    return [{ id, titre: a.titre, texte: a.texte(c) }];
  });
}
