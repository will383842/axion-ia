"use server";

/**
 * « VOIR EN TANT QUE » — les commandes de la session d'emprunt (Server Actions).
 *
 *   · `ouvrirEmpruntAction` : depuis la console (bouton « Voir son espace ») ; pose le cookie et
 *     inscrit l'ouverture au journal d'audit ;
 *   · `prolongerEmpruntAction` : 30 minutes de plus, même mode ;
 *   · `agirCommeLuiAction` : passe en mode `action` APRÈS une case de confirmation explicite ;
 *   · `revenirConsultationAction` : repasse en mode consultation ;
 *   · `quitterEmpruntAction` : efface le cookie et revient à la fiche de la console.
 *
 * Chaque commande refait les contrôles : session admin, rôle `super_admin` / `admin`, apporteur
 * existant, emprunt ouvert par CE compte. Aucune ne fabrique, ne lit ni ne révoque le jeton
 * personnel de l'apporteur, aucune n'envoie d'e-mail. Le contenu du cookie n'est jamais journalisé.
 *
 * ⚠️ Le préfixe de la console est secret : on ne redirige vers lui QU'APRÈS avoir vérifié un admin.
 * Toute autre issue mène à la page neutre `/apporteur/dossier/retrouver`.
 */

import { redirect } from "next/navigation";

import { peutVoirLesEchanges } from "@/features/dossier-client/roles-echanges";
import { adminPath } from "@/lib/admin-path";
import { prisma } from "@/lib/prisma";

import { adresseEspaceEmprunte, cheminCookieEmprunt } from "./jeton-emprunt";
import { MOTIFS_EMPRUNT } from "./motifs-emprunt";
import { adminCourant, empruntEnCours, poserCookieEmprunt, quitterEmprunt } from "./session-admin";
import { tracerEmprunt } from "./verification";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
/** Sous-chemins de l'espace acceptés en entrée (jamais une adresse libre : pas de redirection ouverte). */
const SOUS_CHEMIN = /^[a-z0-9-]{1,40}(\/[a-z0-9-]{1,40}){0,2}$/;
const NEUTRE = "/apporteur/dossier/retrouver";

function texte(fd: FormData, nom: string, max = 120): string {
  const v = fd.get(nom);
  return typeof v === "string" ? v.trim().slice(0, max) : "";
}

/** Revient à la page d'où part la commande, si elle est dans l'espace emprunté ; sinon l'accueil. */
function retour(apporteurId: string, fd: FormData): string {
  const chemin = texte(fd, "retour", 300);
  const base = cheminCookieEmprunt(apporteurId);
  return chemin === base || chemin.startsWith(`${base}/`) ? chemin : base;
}

/** « Voir son espace » : ouvre la session d'emprunt (mode consultation) et mène à l'espace. */
export async function ouvrirEmpruntAction(fd: FormData): Promise<void> {
  const apporteurId = texte(fd, "apporteurId").toLowerCase();
  const sousChemin = texte(fd, "sousChemin", 130);
  const admin = await adminCourant();
  // Même droit que la page de la console qui porte le bouton : le contrôle est refait ICI, une action
  // serveur s'appelle sans passer par cette page.
  if (!admin || !peutVoirLesEchanges(admin.role)) redirect(NEUTRE);
  if (!UUID.test(apporteurId)) redirect(adminPath("fr", "apporteurs"));
  const a = await prisma.apporteurReseau.findUnique({
    where: { id: apporteurId },
    select: { id: true },
  });
  if (!a) redirect(adminPath("fr", "apporteurs"));
  const expireA = await poserCookieEmprunt(admin.id, apporteurId, "consultation");
  await tracerEmprunt(admin.id, "apporteur_reseau.emprunt_ouvert", apporteurId, {
    role: admin.role,
    mode: "consultation",
    expireA,
  });
  redirect(adresseEspaceEmprunte(apporteurId, SOUS_CHEMIN.test(sousChemin) ? sousChemin : ""));
}

/**
 * « Agir comme lui… » depuis la fiche (IMP-25) : ouvre l'emprunt DIRECTEMENT en mode `action`, avec
 * un motif de la liste et la case « J'ai compris » cochées (sinon rien n'est posé : retour à la fiche).
 * Mêmes gardes que « Voir son espace » : rôle `peutVoirLesEchanges`, apporteur existant ; le contrôle
 * est refait ICI. La signature du contrat et des avenants reste interdite (`garde-acte`).
 */
export async function ouvrirEmpruntEnActionAction(fd: FormData): Promise<void> {
  const apporteurId = texte(fd, "apporteurId").toLowerCase();
  const admin = await adminCourant();
  if (!admin || !peutVoirLesEchanges(admin.role)) redirect(NEUTRE);
  if (!UUID.test(apporteurId)) redirect(adminPath("fr", "apporteurs"));
  const fiche = adminPath("fr", `apporteurs/${apporteurId}`);
  const motif = texte(fd, "motif", 80);
  if (!(MOTIFS_EMPRUNT as readonly string[]).includes(motif) || fd.get("confirmation") !== "oui")
    redirect(fiche);
  const a = await prisma.apporteurReseau.findUnique({
    where: { id: apporteurId },
    select: { id: true },
  });
  if (!a) redirect(adminPath("fr", "apporteurs"));
  const expireA = await poserCookieEmprunt(admin.id, apporteurId, "action");
  await tracerEmprunt(admin.id, "apporteur_reseau.emprunt_ouvert", apporteurId, {
    role: admin.role,
    mode: "action",
    motif,
    expireA,
  });
  redirect(adresseEspaceEmprunte(apporteurId, ""));
}

/** Commande du bandeau : vérifie l'emprunt de l'admin connecté, sinon page neutre. */
async function emprunt(fd: FormData) {
  const apporteurId = texte(fd, "apporteurId").toLowerCase();
  const s = UUID.test(apporteurId) ? await empruntEnCours(apporteurId) : null;
  if (!s) redirect(NEUTRE);
  return s;
}

/** 30 minutes de plus, même mode. */
export async function prolongerEmpruntAction(fd: FormData): Promise<void> {
  const s = await emprunt(fd);
  const expireA = await poserCookieEmprunt(s.adminId, s.apporteurId, s.mode);
  await tracerEmprunt(s.adminId, "apporteur_reseau.emprunt_prolonge", s.apporteurId, {
    mode: s.mode,
    expireA,
  });
  // IMP-25 : « Prolonger 30 min » depuis la fiche revient à la fiche (l'admin est déjà vérifié).
  if (fd.get("versFiche") === "oui") redirect(adminPath("fr", `apporteurs/${s.apporteurId}`));
  redirect(retour(s.apporteurId, fd));
}

/** « Agir comme lui » : seulement avec la case de confirmation cochée. */
export async function agirCommeLuiAction(fd: FormData): Promise<void> {
  const s = await emprunt(fd);
  if (fd.get("confirmation") !== "oui") redirect(retour(s.apporteurId, fd));
  const expireA = await poserCookieEmprunt(s.adminId, s.apporteurId, "action");
  await tracerEmprunt(s.adminId, "apporteur_reseau.emprunt_agir_active", s.apporteurId, {
    mode: "action",
    expireA,
  });
  redirect(retour(s.apporteurId, fd));
}

/** Repasse en mode consultation. */
export async function revenirConsultationAction(fd: FormData): Promise<void> {
  const s = await emprunt(fd);
  const expireA = await poserCookieEmprunt(s.adminId, s.apporteurId, "consultation");
  await tracerEmprunt(s.adminId, "apporteur_reseau.emprunt_consultation", s.apporteurId, {
    mode: "consultation",
    expireA,
  });
  redirect(retour(s.apporteurId, fd));
}

/** Efface la session d'emprunt de cet apporteur et revient à sa fiche dans la console. */
export async function quitterEmpruntAction(fd: FormData): Promise<void> {
  const apporteurId = texte(fd, "apporteurId").toLowerCase();
  if (UUID.test(apporteurId)) await quitterEmprunt(apporteurId);
  const admin = await adminCourant();
  redirect(admin && UUID.test(apporteurId) ? adminPath("fr", `apporteurs/${apporteurId}`) : NEUTRE);
}
