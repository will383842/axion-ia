/**
 * Les étapes d'un apporteur telles que la console et le CRM les disent (ADR 0051 § m).
 * Module PUR : la seule règle reste `etapeDuSuivi` ; ici on la traduit, avec les codes,
 * les mots et l'ordre d'affichage.
 */

import type { EtapeSuivi } from "./etape-suivi-apporteur";

export const ETAPES_CRM = [
  "prospect",
  "rendez_vous",
  "contrat_envoye",
  "contrat_signe",
  "actif",
  "suspendu",
  "termine",
  "sans_suite",
] as const;

export type EtapeCrm = (typeof ETAPES_CRM)[number];

export const LIBELLE_ETAPE_CRM: Readonly<Record<EtapeCrm, string>> = {
  prospect: "Prospect",
  rendez_vous: "Rendez-vous pris",
  contrat_envoye: "Contrat envoyé",
  contrat_signe: "Contrat signé, à contresigner",
  actif: "Actif",
  suspendu: "Suspendu (effacement demandé)",
  termine: "Terminé",
  sans_suite: "Sans suite",
};

/**
 * `suspendu` n'est pas rendu par `etapeDuSuivi` : l'envoi le pose par-dessus.
 * `switch` sans `default` : une étape ajoutée au site sans traduction fait échouer les types.
 */
export function etapePourCrm(e: EtapeSuivi, aEuUnEchange: boolean): Exclude<EtapeCrm, "suspendu"> {
  switch (e.type) {
    case "candidat":
    case "lien-envoye":
      return "prospect";
    case "retenu":
      return aEuUnEchange ? "rendez_vous" : "prospect";
    case "echange-reserve":
    case "echange-reporte":
    case "absent":
    case "echange-fait":
    case "retenu-sans-contrat":
    case "contrat-demande":
      return "rendez_vous";
    case "contrat-envoye":
    case "dossier-a-completer":
      return "contrat_envoye";
    case "dossier-signe":
      return "contrat_signe";
    case "contrat-contresigne":
      return "actif";
    case "contrat-termine":
      return "termine";
    case "non-retenu":
    case "dossier-refuse":
    case "dossier-classe":
    case "sans-suite":
      return "sans_suite";
  }
}

export function statutPourCrm(e: EtapeCrm): "en_attente" | "actif" | "suspendu" | "termine" {
  switch (e) {
    case "prospect":
    case "rendez_vous":
    case "contrat_envoye":
    case "contrat_signe":
      return "en_attente";
    case "actif":
      return "actif";
    case "suspendu":
      return "suspendu";
    case "termine":
    case "sans_suite":
      return "termine";
  }
}
