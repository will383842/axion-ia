// L'étape d'un candidat en UN MOT, pour le badge de la liste (maquette du
// 2026-12-07). Le détail (« Lien envoyé le 05/10 ») vit dans la date utile et
// dans la fiche : la colonne ne dit que OÙ en est la personne.
//
// Module PUR. L'icône est un nom : la liste (serveur) choisit le dessin, pour
// qu'une étape ne se lise jamais à la seule couleur.

import type { EtapeSuivi, TonEtape } from "./etape-suivi-apporteur";
import type { OngletEtape } from "./onglets-candidats-apporteurs";

export type IconeEtape =
  | "cercle"
  | "envoi"
  | "horloge"
  | "calendrier"
  | "crayon"
  | "contrat"
  | "plume"
  | "coche"
  | "barre";

export interface EtapeEnUnMot {
  readonly mot: string;
  readonly ton: TonEtape;
  readonly icone: IconeEtape;
}

export function etapeEnUnMot(etape: EtapeSuivi, onglet: OngletEtape): EtapeEnUnMot {
  switch (etape.type) {
    case "candidat":
      return { mot: "Nouveau", ton: "neutral", icone: "cercle" };
    case "lien-envoye":
      return onglet === "sans-nouvelles"
        ? { mot: "Sans nouvelles", ton: "warning", icone: "horloge" }
        : { mot: "Lien envoyé", ton: "info", icone: "envoi" };
    case "echange-reserve":
      return { mot: "Échange réservé", ton: "success", icone: "calendrier" };
    case "echange-fait":
      return { mot: "À noter", ton: "warning", icone: "crayon" };
    case "absent":
      return { mot: "Absent", ton: "warning", icone: "crayon" };
    case "echange-reporte":
      return { mot: "Reporté", ton: "warning", icone: "crayon" };
    case "retenu":
    case "retenu-sans-contrat":
      return { mot: "Retenu", ton: "warning", icone: "contrat" };
    case "contrat-demande":
      return { mot: "Contrat demandé", ton: "warning", icone: "contrat" };
    case "contrat-envoye":
      return { mot: "Contrat envoyé", ton: "success", icone: "contrat" };
    case "dossier-a-completer":
      return { mot: "Pièces à compléter", ton: "warning", icone: "contrat" };
    case "dossier-signe":
      return { mot: "À contresigner", ton: "warning", icone: "plume" };
    case "contrat-contresigne":
      return { mot: "Signé", ton: "success", icone: "coche" };
    case "non-retenu":
      return { mot: "Non retenu", ton: "neutral", icone: "barre" };
    case "dossier-refuse":
      return { mot: "Refusé", ton: "neutral", icone: "barre" };
    case "contrat-termine":
      return { mot: "Terminé", ton: "neutral", icone: "barre" };
    case "dossier-classe":
      return { mot: "Classé", ton: "neutral", icone: "barre" };
    case "sans-suite":
      return { mot: "Sans suite", ton: "neutral", icone: "barre" };
  }
}
