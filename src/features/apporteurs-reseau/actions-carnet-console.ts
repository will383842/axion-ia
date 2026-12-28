/**
 * Fiche d'un apporteur, bloc « Carnet » : remettre une copie ou effacer (contrat résilié), relancer un
 * envoi en échec. Administrateurs seulement, revérifié ICI. Règles dans `carnet/console`.
 *
 * ⚠️ Module `"use server"` : il n'exporte QUE des fonctions asynchrones.
 */

"use server";

import { revalidatePath } from "next/cache";

import { auth } from "@/auth";
import { adminPath } from "@/lib/admin-path";
import { peutEngager } from "@/server/auth/habilitations";

import { copieDuCarnet, effacerCarnetDeFinDeContrat, relancerEnvoiEnEchec } from "./carnet/console";
import { protegerAction } from "./proteger-action";

export type EtatCarnetAction =
  { ok: true; message: string; csv?: string } | { ok: false; message: string } | null;

const ECHEC = "Le geste a échoué. Réessayez dans un instant.";
const champ = (fd: FormData, nom: string) => String(fd.get(nom) ?? "").slice(0, 50);

async function administrateur(): Promise<string | null> {
  const session = await auth();
  const user = session?.user as { id?: string; role?: string } | undefined;
  return user?.id && peutEngager(user.role, "contresigner") ? user.id : null;
}

const REFUS = { ok: false as const, message: "Geste réservé aux administrateurs." };

export async function remettreCopieCarnetAction(
  _prev: EtatCarnetAction,
  fd: FormData,
): Promise<EtatCarnetAction> {
  const admin = await administrateur();
  if (!admin) return REFUS;
  return protegerAction(
    "carnet-copie",
    async () => {
      const csv = await copieDuCarnet(admin, champ(fd, "apporteurId"));
      return csv === null
        ? { ok: false as const, message: "Le contrat n'est pas résilié." }
        : { ok: true as const, message: "Copie prête : remettez-la à l'apporteur.", csv };
    },
    ECHEC,
  );
}

export async function effacerCarnetApporteurAction(
  _prev: EtatCarnetAction,
  fd: FormData,
): Promise<EtatCarnetAction> {
  const admin = await administrateur();
  if (!admin) return REFUS;
  if (fd.get("confirme") !== "oui") return { ok: false, message: "Cochez la confirmation." };
  return protegerAction(
    "carnet-effacement",
    async () => {
      const id = champ(fd, "apporteurId");
      if (!(await effacerCarnetDeFinDeContrat(admin, id)))
        return { ok: false as const, message: "Le contrat n'est pas résilié." };
      revalidatePath(adminPath("fr", `apporteurs/${id}`));
      return { ok: true as const, message: "Carnet effacé." };
    },
    ECHEC,
  );
}

export async function relancerEnvoiCarnetAction(
  _prev: EtatCarnetAction,
  fd: FormData,
): Promise<EtatCarnetAction> {
  const admin = await administrateur();
  if (!admin) return REFUS;
  return protegerAction(
    "carnet-relance",
    async () => {
      const id = champ(fd, "apporteurId");
      if (!(await relancerEnvoiEnEchec(admin, id, champ(fd, "transmissionId"))))
        return { ok: false as const, message: "Cet envoi n'est plus en échec." };
      revalidatePath(adminPath("fr", `apporteurs/${id}`));
      return { ok: true as const, message: "Envoi relancé : il repart au prochain passage." };
    },
    ECHEC,
  );
}
