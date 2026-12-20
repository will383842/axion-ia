/** Écran 2 et 3 v2027 : raccord depuis `reserver/page.tsx` et `confirme/page.tsx` (importé seulement par `await import()`). */
import type { ReactNode } from "react";

import { PORTES } from "@/server/calendly/formulaire-reservation";
import type { PropsFormulaireRdv2027 } from "./FormulaireRdv2027";
import { CorpsReserver2027 } from "./Ecrans";
import type { Porte } from "./contenu-2027";
import { creneauLisible2027 } from "./composants";

export { adresseDeLaPorte } from "./rendre";

/** La porte vient d'une liste fermée : celle du lien du créneau, sinon celle de la saisie reprise ; jamais une valeur libre. */
export function porteDuFormulaire(
  deLUrl: string | undefined,
  deLaReprise: string | undefined,
): Porte {
  const brute = deLUrl ?? deLaReprise;
  return PORTES.find((p) => p === brute) === "demande-diagnostic"
    ? "demande-diagnostic"
    : "rendez-vous";
}

export function rendreReserver2027(
  props: Omit<PropsFormulaireRdv2027, "debutIso"> & { debut: Date },
): ReactNode {
  const { debut, ...reste } = props;
  return (
    <CorpsReserver2027
      {...reste}
      debutIso={debut.toISOString()}
      creneau={creneauLisible2027(debut)}
    />
  );
}
