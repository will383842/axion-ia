// La page NEUTRE du questionnaire en ligne (statut 404) : jeton invalide ou
// altéré, questionnaire inconnu, clos, ou pas encore ouvert en ligne. La même
// page pour tous les cas — rien ne dit lequel (UX §1.8).

import { pageNouvelle } from "@/lib/refonte/choix";

import { Coquille, EcranDeFin } from "./Coquille";

export default async function QuestionnaireIntrouvable() {
  // Refonte 2027 : même page neutre, habillée (éteint = page actuelle).
  if (await pageNouvelle("questionnaire-client", "fr")) {
    const { Coquille2027, EcranDeFin2027 } = await import("./_v2027/Coquille2027");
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
