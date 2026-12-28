"use server";

/** Console : « Répondu » sur un message reçu d'un apporteur. Réservé à qui peut agir sur eux. */

import { revalidatePath } from "next/cache";

import { adminPath } from "@/lib/admin-path";
import { peutAgirSurLesApporteurs } from "@/server/auth/habilitations";

import { marquerMessageRepondu } from "./messages-recus";
import { signalerErreurReseau } from "./signaler";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function marquerMessageReponduAction(fd: FormData): Promise<void> {
  const { auth } = await import("@/auth");
  const session = await auth();
  const role = (session?.user as { role?: string } | undefined)?.role;
  if (!session?.user?.id || !peutAgirSurLesApporteurs(role ?? "")) return;
  const id = String(fd.get("id") ?? "");
  const apporteurId = String(fd.get("apporteurId") ?? "");
  if (!UUID.test(id) || !UUID.test(apporteurId)) return;
  try {
    await marquerMessageRepondu(id, UUID.test(session.user.id) ? session.user.id : null);
  } catch (err) {
    signalerErreurReseau("apporteurs-message:repondu", err);
  }
  revalidatePath(adminPath("fr", `apporteurs/${apporteurId}`));
}
