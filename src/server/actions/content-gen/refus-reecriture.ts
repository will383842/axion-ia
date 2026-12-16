/**
 * Console « Refusés à valider » : réécritures d'articles refusées par un contrôle.
 * Valider publie le nouveau texte ; Rejeter garde l'ancien et arrête les essais.
 * Administrateur obligatoire ; écritures limitées en débit.
 */

"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import {
  listerRefusAValider,
  rejeterRefus,
  validerRefus,
  type RefusALister,
} from "@/server/content-gen/quality/refus-reecriture-io";
import { requireAdmin, requireAdminWriteRateLimited } from "./_auth";

const IdSchema = z.string().uuid();

function pageEquipe(): string {
  return `/fr/${process.env.ADMIN_URL_PREFIX ?? "admin"}/content-gen/equipe-editoriale`;
}

export async function getRefusAValider(): Promise<RefusALister[]> {
  await requireAdmin();
  return listerRefusAValider();
}

export async function validerRefusReecriture(id: string): Promise<void> {
  const session = await requireAdminWriteRateLimited("refus-reecriture-valider");
  await validerRefus(IdSchema.parse(id), session.userId);
  revalidatePath(pageEquipe());
}

export async function rejeterRefusReecriture(id: string): Promise<void> {
  const session = await requireAdminWriteRateLimited("refus-reecriture-rejeter");
  await rejeterRefus(IdSchema.parse(id), session.userId);
  revalidatePath(pageEquipe());
}
