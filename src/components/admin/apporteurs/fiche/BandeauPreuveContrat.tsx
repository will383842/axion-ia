/** Fiche, onglet Contrat : la preuve du contrat manque (lecture seule, aucun nom). */
import { estDossierEssaiPoseParLEquipe } from "@/features/apporteurs-reseau/dossier-essai";
import { preuveContrat } from "@/features/apporteurs-reseau/preuve-contrat";

export function BandeauPreuveContrat({
  statut,
  signature,
  aContratSigne,
  noteInterne,
  peutLire,
}: {
  statut: string;
  signature: unknown;
  aContratSigne: boolean;
  noteInterne: string | null;
  peutLire: boolean;
}) {
  if (!peutLire || (statut !== "signe" && statut !== "resilie")) return null;
  const preuve = preuveContrat({
    signatureApporteur: signature,
    contratSigneCle: aContratSigne ? "present" : null,
  });
  if (preuve === "complete") return null;
  return (
    <p role="status" data-preuve-contrat className="admin-alert admin-alert-warning">
      {estDossierEssaiPoseParLEquipe({ noteInterne })
        ? "Dossier d'essai : aucun contrat n'a été signé. Il ne peut pas servir à essayer un contrat, un avenant ou une prime."
        : "La preuve du contrat manque dans ce dossier. Rien n'est perdu pour la personne : commissions et primes attendent. Retrouvez le contrat signé, puis prévenez l'équipe technique."}
    </p>
  );
}
