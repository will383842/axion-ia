"use server";

// « À appeler » : noter un appel. Droits vérifiés ICI, côté serveur (même règle que les gestes
// voisins du dossier apporteur : `peutEngager(role, "contresigner")`), jamais seulement à l'écran.

import { revalidatePath } from "next/cache";

import { auth } from "@/auth";
import { protegerAction } from "@/features/apporteurs-reseau/proteger-action";
import { peutEngager } from "@/server/auth/habilitations";
import { noterAppel, type EntreeAppel, type RetourAppel } from "./appels-relance";

export async function noterAppelAction(input: EntreeAppel): Promise<RetourAppel> {
  const session = await auth();
  if (!session?.user?.id) return { ok: false, message: "Session expirée : reconnectez-vous." };
  const role = (session.user as { role?: string }).role ?? "";
  if (!peutEngager(role, "contresigner"))
    return { ok: false, message: "Réservé aux administrateurs." };
  const adminId = session.user.id;
  const nom = typeof session.user.name === "string" ? session.user.name : null;
  const r = await protegerAction(
    "noter-appel",
    () => noterAppel(input, { adminId, nom }),
    "L'enregistrement a échoué. Réessayez dans un instant.",
  );
  if (r.ok) {
    revalidatePath("/[locale]/[adminPrefix]/contacts/commercial", "page");
    revalidatePath("/[locale]/[adminPrefix]/submissions", "layout");
  }
  return r;
}
