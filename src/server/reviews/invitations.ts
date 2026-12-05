/**
 * Demande d'avis à un COLLABORATEUR (lot L9 du chantier « Avis »).
 *
 * `demanderAvisCollaborateur` est GÉNÉRIQUE : le rôle (apporteur aujourd'hui, formateur plus
 * tard) choisit le gabarit (`GABARIT_DEMANDE_PAR_ROLE`). L'accroche à la contresignature est
 * `demanderAvisApresContresignature` (fichier `a-la-contresignature.ts`).
 *
 * Garanties (testées) :
 *   - interrupteur `avis.demandes.collaborateurs` éteint → AUCUNE ligne, AUCUN e-mail ;
 *   - événement antérieur à la date d'allumage → rien (jamais rétroactif, même au rejeu) ;
 *   - une seule invitation par entité (clé unique `public, motif, entité`) : rejouer = rien ;
 *   - l'e-mail passe par l'interface `EnvoiAvisPort` (lot L8) ; non branchée = rien ne part ;
 *   - `envoyee_at` n'est posé que si l'envoi a été accepté en file.
 * Aucune adresse ni prénom dans un journal.
 */

import { randomUUID } from "node:crypto";
import { prisma } from "@/lib/prisma";
import { encryptPii } from "@/lib/pii-crypto";
import { hashEmailForLookup, normalizeEmail } from "@/lib/security/email-hash";
import { lienInvitation, signerInvitation } from "@/lib/reviews/jeton-invitation";
import {
  decisionDemande,
  expireAtInitial,
  gabaritDemandePourRole,
  jobIdInvitation,
  type RaisonRefusDemande,
} from "@/lib/reviews/demandes";
import { envoiAvis, type IssueEnvoiAvis } from "./envoi-avis";
import { lireReglageDemandes } from "./demandes-reglages";

export interface DemandeCollaborateur {
  /** `apporteur` | `formateur` (liste fermée `ROLES_COLLABORATEUR`). */
  readonly role: string;
  /** Ex. `ApporteurReseau`. */
  readonly entiteType: string;
  readonly entiteId: string;
  readonly email: string;
  readonly prenom: string | null;
  /** Date de l'événement déclencheur (contresignature par la société). */
  readonly dateEvenement: Date | null;
  readonly creePar?: string | null;
}

export type IssueDemande =
  | { statut: "creee"; invitationId: string; envoi: IssueEnvoiAvis }
  | { statut: "deja_demandee" }
  | { statut: "refusee"; raison: RaisonRefusDemande };

export async function demanderAvisCollaborateur(
  d: DemandeCollaborateur,
  maintenant: Date = new Date(),
): Promise<IssueDemande> {
  const gabarit = gabaritDemandePourRole(d.role);
  if (gabarit === null) return { statut: "refusee", raison: "role_non_branche" };

  const email = normalizeEmail(d.email ?? "");
  if (!email.includes("@")) return { statut: "refusee", raison: "adresse_absente" };

  const decision = decisionDemande(await lireReglageDemandes("collaborateurs"), d.dateEvenement);
  if (!decision.ok) return { statut: "refusee", raison: decision.raison };

  const emailHash = hashEmailForLookup(email);
  const emailEnc = encryptPii(email);
  if (!emailHash || !emailEnc) return { statut: "refusee", raison: "adresse_absente" };

  const id = randomUUID();
  const expireAt = expireAtInitial("collaborateur", maintenant);
  const cree = await prisma.reviewInvitation.createMany({
    data: [
      {
        id,
        publicCible: "collaborateur",
        role: d.role,
        motif: "contresignature",
        entiteType: d.entiteType,
        entiteId: d.entiteId,
        emailEnc,
        emailHash,
        prenomEnc: d.prenom ? encryptPii(d.prenom) : null,
        dateExperience: d.dateEvenement,
        creeAt: maintenant,
        expireAt,
        creePar: d.creePar ?? "automatique",
      },
    ],
    skipDuplicates: true,
  });
  if (cree.count === 0) return { statut: "deja_demandee" };

  const jeton = signerInvitation(id, Math.floor(expireAt.getTime() / 1000));
  // Sans secret de signature (production mal configurée) : la ligne existe, rien ne part ;
  // le balayage du lot L8 la reprend quand le secret est là.
  if (jeton === null) return { statut: "creee", invitationId: id, envoi: "non_branche" };

  const envoi = await envoiAvis().demanderAvis({
    invitationId: id,
    publicCible: "collaborateur",
    gabarit,
    etape: "demande",
    destinataire: email,
    prenom: d.prenom,
    lien: lienInvitation("collaborateur", id, jeton),
    offre: null,
    role: d.role,
    jobId: jobIdInvitation(id, "demande"),
  });
  if (envoi === "mis_en_file") {
    await prisma.reviewInvitation.update({ where: { id }, data: { envoyeeAt: maintenant } });
  }
  return { statut: "creee", invitationId: id, envoi };
}
