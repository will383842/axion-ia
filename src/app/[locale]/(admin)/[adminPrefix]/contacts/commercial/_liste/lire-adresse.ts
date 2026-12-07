// Ce que l'adresse de la liste des candidats dit : l'onglet et la vue.
// Module PUR (testable sans rendre la liste).

import type { VueCandidats } from "@/features/commercial-application/liste-apporteurs-par-etape";
import {
  ONGLET_PAR_DEFAUT,
  ONGLETS_CANDIDATS,
  type OngletCandidat,
} from "@/lib/commercial-application/onglets-candidats-apporteurs";

/** `?onglet=` ; une valeur absente ou inconnue : « À faire ». */
export function lireOnglet(sp: Record<string, string | undefined>): OngletCandidat {
  return ONGLETS_CANDIDATS.find((o) => o.onglet === sp["onglet"])?.onglet ?? ONGLET_PAR_DEFAUT;
}

/** `?vue=archives|corbeille` ; les anciens liens (`deleted=true`, `includeArchived`+`status`) sont compris. */
export function lireVue(sp: Record<string, string | undefined>): VueCandidats {
  if (sp["vue"] === "corbeille" || sp["deleted"] === "true") return "corbeille";
  if (
    sp["vue"] === "archives" ||
    (sp["includeArchived"] === "true" && sp["status"] === "archived")
  ) {
    return "archives";
  }
  return "actifs";
}
