// Cartes de l'affiche d'un challenge DÉJÀ publié (fiche B6) — action de la console.
//
// Geste EXPLICITE du rôle le plus élevé (`ajouter_cartes_affiche`, super_admin seul), avec une case à
// cocher. N'écrit QUE la colonne `affiche` : le règlement et son empreinte SHA-256 ne bougent pas.
// Les cartes passent le même contrôle que le règlement à la publication. Tracé au journal d'audit.

"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import * as Sentry from "@sentry/nextjs";

import { auth } from "@/auth";
import { adminPath } from "@/lib/admin-path";
import { prisma } from "@/lib/prisma";
import { peutEngager } from "@/server/auth/habilitations";

import { CARTES_AJOUT_B6 } from "./challenge-affiche-ajout";
import { ajouterCartesAChallengePublie } from "./challenge-donnees";
import type { CodeErreur } from "./challenge-messages";
import { challengesConsoleActifs } from "./interrupteur-challenges-console";
import { erreurNeutre } from "./nom-erreur-neutre";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const liste = () => adminPath("fr", "apporteurs/challenges");

export async function ajouterCartesAfficheAction(fd: FormData): Promise<void> {
  const brut = fd.get("id");
  const id = typeof brut === "string" ? brut : "";
  const vers = (cle: "erreur" | "retour", code: string): never =>
    redirect(`${liste()}${UUID.test(id) ? `/${id}` : ""}?${cle}=${code}`);
  if (!challengesConsoleActifs()) return vers("erreur", "eteint" satisfies CodeErreur);
  const session = await auth();
  if (!session?.user?.id) return vers("erreur", "session" satisfies CodeErreur);
  const role = (session.user as { role?: string }).role;
  if (!peutEngager(role, "ajouter_cartes_affiche"))
    return vers("erreur", "role_cartes" satisfies CodeErreur);
  if (!UUID.test(id)) return redirect(`${liste()}?erreur=inconnu`);
  if (fd.get("confirmer") !== "oui") return vers("erreur", "cartes_confirmer" satisfies CodeErreur);
  // Le `redirect` lève une exception : il reste HORS du `try`, sinon le `catch` l'avalerait.
  let code: CodeErreur | null = null;
  try {
    const r = await ajouterCartesAChallengePublie(id, session.user.id);
    if (r.ok) {
      try {
        await prisma.activityLog.create({
          data: {
            adminUserId: session.user.id,
            action: "challenge_apporteur.cartes_ajoutees",
            targetType: "challenge_apporteur",
            targetId: id,
            changes: { cartes: CARTES_AJOUT_B6.cartes, reglement_modifie: false } as object,
          },
        });
      } catch {
        // La trace ne doit jamais faire échouer le geste.
      }
    } else code = r.code;
  } catch (err) {
    Sentry.captureException(erreurNeutre(err, "apporteurs"), {
      tags: { action: "apporteurs-challenge-cartes-ajouter" },
    });
    code = "publication";
  }
  if (code) return vers("erreur", code);
  revalidatePath(liste());
  return vers("retour", "cartes_ajoutees");
}
