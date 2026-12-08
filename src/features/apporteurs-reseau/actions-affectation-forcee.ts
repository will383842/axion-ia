"use server";

// [E10b] Affectation forcée : l'écran de Will. Action de la console.
//
// Réservée au `super_admin` (acte `affecter_de_force`) : `admin` n'a ni le formulaire ni le geste.
// Tout le métier est dans `affecterDeForce` (E10a) : motif, interrupteur `equipe.affectation_forcee`,
// verrou par SIREN, refus d'une entreprise déjà suivie (« la commande lui revient »), journal.
// Ici : droit, lecture du formulaire, message. Pas de confirmation d'« autre occupant » : le refus
// s'affiche tel quel (décision n° 60), et le double clic est rattrapé par le cœur
// (« Ce collaborateur suit déjà cette entreprise. »).

import { revalidatePath } from "next/cache";
import * as Sentry from "@sentry/nextjs";

import { auth } from "@/auth";
import { adminPath } from "@/lib/admin-path";
import { peutEngager } from "@/server/auth/habilitations";

import { affecterDeForce } from "./affectation-forcee";
import type { EtatAction } from "./actions-presentations";
import { erreurNeutre } from "./nom-erreur-neutre";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function champ(fd: FormData, nom: string, max: number): string {
  const v = fd.get(nom);
  return typeof v === "string" ? v.trim().slice(0, max) : "";
}

export async function affecterDeForceAction(_prev: EtatAction, fd: FormData): Promise<EtatAction> {
  const session = await auth();
  if (!session?.user?.id) return { etat: "erreur", message: "Session expirée : reconnectez-vous." };
  const role = (session.user as { role?: string }).role;
  if (!peutEngager(role, "affecter_de_force"))
    return { etat: "erreur", message: "Réservé au super administrateur." };

  const apporteurId = champ(fd, "apporteurId", 40).toLowerCase();
  if (!UUID.test(apporteurId))
    return { etat: "erreur", message: "Choisissez un collaborateur dans la liste." };
  const demandeId = champ(fd, "demandeId", 40).toLowerCase();
  if (demandeId && !UUID.test(demandeId))
    return { etat: "erreur", message: "Demande introuvable : rechargez la page." };
  const evenementId = champ(fd, "evenementId", 100);
  const motif = champ(fd, "motif", 2000);
  if (!motif) return { etat: "erreur", message: "Le motif est obligatoire." };

  try {
    const r = await affecterDeForce({
      apporteurId,
      siret: champ(fd, "siret", 30),
      ...(demandeId ? { demandeId } : {}),
      ...(evenementId ? { evenementId } : {}),
      motif,
      parId: session.user.id,
      personneNom: champ(fd, "personneNom", 200),
      personneEmail: champ(fd, "personneEmail", 254),
      personneTelephone: champ(fd, "personneTelephone", 30),
    });
    if (!r.ok) return { etat: "erreur", message: r.message };
    revalidatePath(adminPath("fr", `apporteurs/${apporteurId}`));
    revalidatePath(adminPath("fr", "collaborateurs/demandes"));
    return {
      etat: "ok",
      message: "Entreprise attribuée à ce collaborateur. Il en est informé par e-mail.",
    };
  } catch (err) {
    Sentry.captureException(erreurNeutre(err, "apporteurs"), {
      tags: { action: "affectation-forcee" },
    });
    return { etat: "erreur", message: "L'attribution a échoué. Réessayez dans un instant." };
  }
}
