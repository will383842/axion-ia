// Annoncer un challenge publié AVANT la fonction (fiche A6) — action de la console.
//
// Geste EXPLICITE du rôle le plus élevé (`decider_annonce`, super_admin seul) : jamais d'envoi
// automatique à la mise en ligne. Ce fichier ne fait QUE écrire la décision (`a_envoyer`) ; l'e-mail
// part du worker, une seule fois par apporteur. Aucun envoi d'ici : le site décide, le worker envoie.

"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import * as Sentry from "@sentry/nextjs";

import { auth } from "@/auth";
import { jourParis } from "./autofacture-donnees";
import { adminPath } from "@/lib/admin-path";
import { prisma } from "@/lib/prisma";
import { peutEngager } from "@/server/auth/habilitations";

import { deciderAnnonce } from "./challenge-donnees";
import { choisirAnnonceProgrammee } from "./challenge-publication-programmee";
import type { CodeErreur } from "./challenge-messages";
import { challengesAnnonceActifs } from "./interrupteur-challenges-annonce";
import { challengesConsoleActifs } from "./interrupteur-challenges-console";
import { challengesEspaceActifs } from "./interrupteur-challenges-espace";
import { erreurNeutre } from "./nom-erreur-neutre";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const liste = () => adminPath("fr", "apporteurs/challenges");

export async function deciderAnnonceAction(fd: FormData): Promise<void> {
  const brut = fd.get("id");
  const id = typeof brut === "string" ? brut : "";
  const vers = (cle: "erreur" | "retour", code: string): never =>
    redirect(`${liste()}${UUID.test(id) ? `/${id}` : ""}?${cle}=${code}`);
  if (!challengesConsoleActifs()) return vers("erreur", "eteint" satisfies CodeErreur);
  const session = await auth();
  if (!session?.user?.id) return vers("erreur", "session" satisfies CodeErreur);
  const role = (session.user as { role?: string }).role;
  if (!peutEngager(role, "decider_annonce"))
    return vers("erreur", "role_annonce" satisfies CodeErreur);
  if (!challengesAnnonceActifs() || !challengesEspaceActifs())
    return vers("erreur", "annonce_eteinte" satisfies CodeErreur);
  if (!UUID.test(id)) return redirect(`${liste()}?erreur=inconnu`);
  if (fd.get("confirmer") !== "oui") return vers("erreur", "cases" satisfies CodeErreur);
  // Le `redirect` lève une exception : il reste HORS du `try`, sinon le `catch` l'avalerait.
  let code: CodeErreur | null = null;
  try {
    const r = await deciderAnnonce(id, session.user.id, jourParis(new Date()));
    if (r.ok) {
      try {
        await prisma.activityLog.create({
          data: {
            adminUserId: session.user.id,
            action: "challenge_apporteur.annonce_decidee",
            targetType: "challenge_apporteur",
            targetId: id,
            changes: { origine: "geste_console" },
          },
        });
      } catch {
        // La trace ne doit jamais faire échouer le geste.
      }
    } else code = r.code;
  } catch (err) {
    Sentry.captureException(erreurNeutre(err, "apporteurs"), {
      tags: { action: "apporteurs-challenge-annonce-decider" },
    });
    code = "publication";
  }
  if (code) return vers("erreur", code);
  revalidatePath(liste());
  return vers("retour", "annonce_decidee");
}

/**
 * « et l'annoncer le 20 » d'une publication programmée (case décochée par défaut). Écrit le choix dans
 * l'accord enregistré ; n'envoie rien. Réservé à qui peut publier ET décider une annonce.
 */
export async function choisirAnnonceProgrammeeAction(fd: FormData): Promise<void> {
  const page = adminPath("fr", "apporteurs/challenges/calendrier");
  const vers = (cle: "erreur" | "retour", code: string): never =>
    redirect(`${page}?${cle}=${code}`);
  if (!challengesConsoleActifs()) return vers("erreur", "eteint");
  const session = await auth();
  if (!session?.user?.id) return vers("erreur", "refus");
  const role = (session.user as { role?: string }).role;
  if (!peutEngager(role, "publier_challenge") || !peutEngager(role, "decider_annonce"))
    return vers("erreur", "refus");
  if (!challengesAnnonceActifs() || !challengesEspaceActifs()) return vers("erreur", "eteint");
  const brut = fd.get("id");
  const id = typeof brut === "string" ? brut : "";
  if (!UUID.test(id)) return vers("erreur", "refus");
  let ok = false;
  try {
    ok = (await choisirAnnonceProgrammee(id, fd.get("annoncer") === "oui", session.user.id)).ok;
  } catch (err) {
    Sentry.captureException(erreurNeutre(err, "apporteurs"), {
      tags: { action: "apporteurs-challenge-annonce-programmee" },
    });
  }
  if (!ok) return vers("erreur", "annonce");
  revalidatePath(page);
  return vers("retour", "annonce_choisie");
}
