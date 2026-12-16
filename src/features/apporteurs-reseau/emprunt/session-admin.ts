/**
 * « VOIR EN TANT QUE » — aides serveur des commandes : l'admin courant, la pose et l'effacement
 * du cookie. Module `server-only` (PAS « use server ») : rien ici n'est appelable du navigateur.
 */

import "server-only";

import { cookies } from "next/headers";

import { auth } from "@/auth";

import {
  cheminCookieEmprunt,
  COOKIE_EMPRUNT,
  DUREE_EMPRUNT_S,
  lireEmprunt,
  peutEmprunterEspace,
  signerEmprunt,
  type ModeEmprunt,
  type SessionEmprunt,
} from "./jeton-emprunt";
import { tracerEmprunt } from "./verification";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** L'admin connecté, s'il a un rôle qui peut emprunter un espace (`super_admin`, `admin`). */
export async function adminCourant(): Promise<{ id: string; role: string } | null> {
  const session = await auth();
  const user = session?.user as { id?: string | null; role?: string | null } | undefined;
  const id = user?.id?.toLowerCase() ?? "";
  if (!UUID.test(id) || !peutEmprunterEspace(user?.role ?? null)) return null;
  return { id, role: user?.role ?? "" };
}

const OPTIONS_COOKIE = (apporteurId: string, maxAge: number) => ({
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "strict" as const,
  path: cheminCookieEmprunt(apporteurId),
  maxAge,
});

/** Pose (ou renouvelle) le cookie : 30 minutes à partir de maintenant. Rend l'échéance. */
export async function poserCookieEmprunt(
  adminId: string,
  apporteurId: string,
  mode: ModeEmprunt,
): Promise<number> {
  const expireA = Math.floor(Date.now() / 1000) + DUREE_EMPRUNT_S;
  const valeur = signerEmprunt({ adminId, apporteurId, mode, expireA });
  if (valeur === null)
    throw new Error("Session d'emprunt impossible : secret de signature absent.");
  (await cookies()).set(COOKIE_EMPRUNT, valeur, OPTIONS_COOKIE(apporteurId, DUREE_EMPRUNT_S));
  return expireA;
}

/** La session d'emprunt en cours pour cet apporteur, ouverte par l'admin CONNECTÉ. */
export async function empruntEnCours(apporteurId: string): Promise<SessionEmprunt | null> {
  const admin = await adminCourant();
  if (!admin) return null;
  const s = lireEmprunt((await cookies()).get(COOKIE_EMPRUNT)?.value, apporteurId);
  return s && s.adminId === admin.id ? s : null;
}

/**
 * Efface le cookie d'emprunt de cet apporteur et trace la sortie. Partagée avec « Se déconnecter »
 * de l'espace : en emprunt, se déconnecter QUITTE l'emprunt et ne touche JAMAIS au lien personnel
 * de l'apporteur (`versionLien` inchangé). Rend vrai si une session admin concordait.
 */
export async function quitterEmprunt(apporteurId: string): Promise<boolean> {
  const id = apporteurId.toLowerCase();
  if (!UUID.test(id)) return false;
  const s = await empruntEnCours(id);
  (await cookies()).set(COOKIE_EMPRUNT, "", OPTIONS_COOKIE(id, 0));
  if (s) await tracerEmprunt(s.adminId, "apporteur_reseau.emprunt_quitte", id, { mode: s.mode });
  return s !== null;
}
