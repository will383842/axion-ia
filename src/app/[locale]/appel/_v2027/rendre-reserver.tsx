/** Écran 2 et 3 v2027 : raccord depuis `reserver/page.tsx` et `confirme/page.tsx` (importé seulement par `await import()`). */
import type { ReactNode } from "react";

import { PORTES } from "@/server/calendly/formulaire-reservation";
import { configDuChoix, type ChoixRendezVous } from "@/server/calendly/types-reservables";
import type { PropsFormulaireRdv2027 } from "./FormulaireRdv2027";
import { CorpsReserver2027, CorpsReserverPrive2027 } from "./Ecrans";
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
  props: Omit<PropsFormulaireRdv2027, "debutIso" | "porte" | "prive"> & {
    debut: Date;
    porte: Porte;
  },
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

/** Les rendez-vous privés : même écran, libellés du type ; nos e-mails ne sont annoncés que s'ils partent (formateur). */
export async function rendreReserverPrive2027({
  choix,
  debut,
  ...reste
}: Omit<PropsFormulaireRdv2027, "debutIso" | "porte" | "prive"> & {
  choix: ChoixRendezVous;
  debut: Date;
  dureeMinutes?: number | undefined;
  replidUrl: string;
}): Promise<ReactNode> {
  const base = configDuChoix(choix);
  let config = base;
  if (choix === "formateur" && base.deuxiemeEtapeAvecNosEmails) {
    const { nosEmailsPourEchangeFormateur } =
      await import("@/server/calendly/annonces-echange-formateur");
    if (await nosEmailsPourEchangeFormateur())
      config = { ...base, deuxiemeEtape: base.deuxiemeEtapeAvecNosEmails };
  }
  return (
    <CorpsReserverPrive2027
      {...reste}
      config={config}
      debutIso={debut.toISOString()}
      creneau={creneauLisible2027(debut)}
    />
  );
}
