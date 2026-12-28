"use client";
// use-client: passe au sélecteur commun une fonction, qui ne traverse pas la frontière serveur.

import { CONFIRMATION_ACTIF_PAR_DEFAUT } from "@/server/qualiopi/socle/lots-interrupteurs";
import type { EtatBasculeQualiopi } from "@/server/actions/qualiopi/interrupteurs-qualiopi";

import { SelecteurInterrupteur } from "./SelecteurInterrupteur";

type Etat = "eteint" | "essai" | "actif";

const LIBELLES: Readonly<Record<Etat, string>> = {
  eteint: "Éteint",
  essai: "Essai",
  actif: "Actif",
};

interface Props {
  lot: string;
  libelle: string;
  etat: Etat;
  action: (input: {
    lot: string;
    etat: string;
    confirmerActif?: boolean;
  }) => Promise<EtatBasculeQualiopi>;
  desactive: boolean;
  /** Phrase propre au lot ; à défaut, le texte « vrais clients ». */
  confirmationActif?: string | undefined;
}

export function InterrupteurQualiopiSelecteur({
  lot,
  libelle,
  etat,
  action,
  desactive,
  confirmationActif = CONFIRMATION_ACTIF_PAR_DEFAUT,
}: Props) {
  return (
    <SelecteurInterrupteur<Etat>
      libelle={libelle}
      etat={etat}
      libelles={LIBELLES}
      confirmation={{
        etat: "actif",
        titre: "Confirmer le passage à actif",
        question: `« ${libelle} » ${confirmationActif} Confirmer le passage à « actif » ?`,
        oui: "Oui, passer à actif",
      }}
      envoyer={(cible, confirmerActif) => action({ lot, etat: cible, confirmerActif })}
      desactive={desactive}
    />
  );
}
