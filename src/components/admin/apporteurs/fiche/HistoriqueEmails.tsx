// Fiche apporteur : historique des e-mails envoyés à cet apporteur (lecture seule).
//
// Enveloppe : le tableau lui-même est partagé par toutes les fiches d'une personne
// (`EmailsEnvoyesDeLaFiche`). Ici, seule la façon de nommer un gabarit est propre
// au réseau d'apporteurs — et encore : elle vient de la console.

import { EmailsEnvoyesDeLaFiche } from "@/components/admin/emails/EmailsEnvoyesDeLaFiche";
import {
  estEnvoiAutomatique,
  libelleGabaritApporteur,
} from "@/features/apporteurs-reseau/libelle-gabarit";
import { lienPieceJointe } from "@/features/apporteurs-reseau/lien-piece-jointe";
import type { EmailDeLApporteur } from "@/features/apporteurs-reseau/requetes-console";

export function HistoriqueEmails({
  emails,
  tronque = false,
  adresses,
  panne = false,
  base,
  apporteurId,
  peutOuvrirContrat = false,
  peutOuvrirDocuments = false,
}: {
  emails: readonly EmailDeLApporteur[];
  tronque?: boolean;
  adresses?: readonly string[];
  panne?: boolean;
  /** `/fr/<adminPrefix>` */
  base: string;
  /** Sans lui, les pièces jointes restent une liste de noms. */
  apporteurId?: string;
  /** Mêmes droits que les routes visées : sans eux, « (accès réservé) », jamais un lien refusé. */
  peutOuvrirContrat?: boolean;
  peutOuvrirDocuments?: boolean;
}) {
  return (
    <EmailsEnvoyesDeLaFiche
      titre="Historique des e-mails"
      emails={emails}
      tronque={tronque}
      {...(adresses ? { adresses } : {})}
      panne={panne}
      base={base}
      libelleGabarit={libelleGabaritApporteur}
      estAutomatique={estEnvoiAutomatique}
      {...(apporteurId
        ? {
            pieceJointe: (nom: string) =>
              lienPieceJointe(nom, { base, apporteurId, peutOuvrirContrat, peutOuvrirDocuments }),
          }
        : {})}
    />
  );
}
