"use client";
// use-client: passe au sélecteur commun une fonction, qui ne traverse pas la frontière serveur.

import type { RetourBasculeEspaceClient } from "@/server/actions/qualiopi/interrupteur-espace-client";
import type { EtatEspaceClient } from "@/server/espace-client/interrupteur";

import { SelecteurInterrupteur } from "./SelecteurInterrupteur";

const LIBELLES: Readonly<Record<EtatEspaceClient, string>> = {
  eteint: "Éteint",
  essai: "Essai",
  ouvert: "Ouvert",
};

interface Props {
  etat: EtatEspaceClient;
  action: (input: {
    etat: string;
    confirmerOuverture?: boolean;
  }) => Promise<RetourBasculeEspaceClient>;
  desactive: boolean;
}

export function EspaceClientSelecteur({ etat, action, desactive }: Props) {
  return (
    <SelecteurInterrupteur<EtatEspaceClient>
      libelle="Espace client"
      etat={etat}
      libelles={LIBELLES}
      confirmation={{
        etat: "ouvert",
        titre: "Confirmer l'ouverture de l'espace client",
        question:
          "Les personnes invitées chez de vrais clients pourront entrer tout de suite et voir les documents de leur entreprise. Relecture juridique faite, stagiaires informés, stockage privé vérifié : ouvrir l'espace client ?",
        oui: "Oui, ouvrir l'espace client",
      }}
      envoyer={(cible, confirmerOuverture) => action({ etat: cible, confirmerOuverture })}
      desactive={desactive}
    />
  );
}
