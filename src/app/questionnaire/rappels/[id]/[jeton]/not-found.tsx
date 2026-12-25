// La page NEUTRE (statut 404) : jeton d'arrêt faux, altéré, ou d'un autre domaine. Rien ne dit
// lequel.

import { pageNouvelle } from "@/lib/refonte/choix";

import { Coquille, EcranDeFin } from "../../../[id]/[jeton]/Coquille";

export default async function RappelsIntrouvables() {
  // Refonte 2027 : même page neutre, habillée (éteint = page actuelle).
  if (await pageNouvelle("questionnaire-client", "fr")) {
    const { Coquille2027, EcranDeFin2027 } =
      await import("../../../[id]/[jeton]/_v2027/Coquille2027");
    return (
      <Coquille2027>
        <EcranDeFin2027 variante="invalide" />
      </Coquille2027>
    );
  }
  return (
    <Coquille>
      <EcranDeFin variante="invalide" />
    </Coquille>
  );
}
