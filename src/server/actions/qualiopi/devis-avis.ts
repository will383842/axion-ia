"use server";

/**
 * Bouton « Demander un avis » de la fiche devis (chantier « Avis », L10).
 * Crée l'invitation `motif = manuel` ; l'envoi est fait par le balayage du lot L8
 * (aucun e-mail n'est envoyé d'ici). Ignore l'interrupteur et sa date (c'est un geste
 * volontaire), PAS les autres gardes (adresse déjà sollicitée, « Ne pas solliciter »…).
 */

import { z } from "zod";
import { requireAdminWrite } from "@/server/actions/qualiopi/_guards";
import { demanderAvisPourDevis } from "@/server/reviews/invitations-clients";

type ActionResult<T> = { data: T } | { error: string };

const RAISONS: Record<string, string> = {
  aucune_adresse: "Le client n'a pas d'adresse e-mail exploitable.",
  adresse_deja_sollicitee: "Cette adresse a déjà reçu une demande d'avis il y a moins de 90 jours.",
  adresse_ne_pas_solliciter: "Cette adresse est marquée « Ne pas solliciter ».",
  devis_introuvable: "Devis introuvable.",
};

export async function demanderAvisDevisAction(id: string): Promise<ActionResult<{ id: string }>> {
  const session = await requireAdminWrite();
  const idParsed = z.string().uuid().safeParse(id);
  if (!idParsed.success) return { error: "Identifiant invalide" };
  const r = await demanderAvisPourDevis(idParsed.data, "manuel", session.userId);
  if (r.statut === "creee") return { data: { id: idParsed.data } };
  if (r.statut === "deja_demandee")
    return { error: "Une demande d'avis existe déjà pour ce devis." };
  return { error: RAISONS[r.raison] ?? "La demande n'a pas pu être créée." };
}
