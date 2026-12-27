/** Fiche, onglet Contrat : la preuve du contrat manque (lecture seule, aucun nom). */
import { estDossierEssaiPoseParLEquipe } from "@/features/apporteurs-reseau/dossier-essai";
import { preuveContrat, type PreuveContrat } from "@/features/apporteurs-reseau/preuve-contrat";

/** Ce qui attend vraiment dépend de ce qui manque : seule l'absence de signature arrête l'autofacture. */
const PHRASE: Readonly<Record<Exclude<PreuveContrat, "complete">, string>> = {
  signature_absente:
    "Aucune signature n'est enregistrée dans ce dossier. Aucune autofacture ne part : les commissions et les primes attendent, rien n'est perdu pour la personne. Retrouvez le contrat signé, puis prévenez l'équipe technique.",
  version_absente:
    "La version du contrat signé n'est pas enregistrée dans ce dossier. Les commissions déjà calculées sont facturées normalement. Les nouvelles commissions et les primes attendent : rien n'est perdu pour la personne. Retrouvez le contrat signé, puis prévenez l'équipe technique.",
  contrat_absent:
    "Le contrat signé par les deux parties n'est pas rangé dans ce dossier. Les commissions et les primes suivent leur cours. Retrouvez le contrat signé, puis prévenez l'équipe technique.",
};
const PHRASE_ESSAI: typeof PHRASE = {
  signature_absente:
    "Dossier d'essai : aucun contrat n'a été signé. Il ne peut pas servir à essayer un contrat, un avenant ou une prime.",
  version_absente:
    "Dossier d'essai : la version du contrat signé n'est pas enregistrée. Il ne peut pas servir à essayer un avenant ou une prime.",
  contrat_absent:
    "Dossier d'essai : le contrat signé par les deux parties n'est pas rangé dans ce dossier.",
};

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
      {(estDossierEssaiPoseParLEquipe({ noteInterne }) ? PHRASE_ESSAI : PHRASE)[preuve]}
    </p>
  );
}
