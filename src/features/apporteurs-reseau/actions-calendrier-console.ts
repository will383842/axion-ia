// Challenges d'apporteurs — le CALENDRIER en console (lot 5-D3) : importer, exporter, dupliquer,
// programmer. Écriture des brouillons : administrateurs (`facturer`). Programmer ou annuler une
// publication : super administrateur (`publier_challenge`). Éteint = refus.
// Aucun e-mail, aucune publication immédiate ne part d'ici.

"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import * as Sentry from "@sentry/nextjs";

import { auth } from "@/auth";
import { adminPath } from "@/lib/admin-path";
import { prisma } from "@/lib/prisma";
import { peutEngager } from "@/server/auth/habilitations";

import { jourParis } from "./autofacture-donnees";
import { dupliquerAnnee, dupliquerChallenge, exporterCalendrier } from "./challenge-duplication";
import {
  importerCalendrier,
  simulerImportCalendrier,
  TAILLE_MAX_CALENDRIER,
  type LigneImport,
} from "./challenge-import";
import { MESSAGES_ERREUR } from "./challenge-messages";
import { annulerProgrammation, programmerPublication } from "./challenge-publication-programmee";
import { challengesAnnonceActifs } from "./interrupteur-challenges-annonce";
import { challengesConsoleActifs } from "./interrupteur-challenges-console";
import { challengesEspaceActifs } from "./interrupteur-challenges-espace";
import { challengesPaliersActifs } from "./interrupteur-challenges-paliers";
import { publicationProgrammeeActive } from "./interrupteur-challenges-publication-programmee";
import { erreurNeutre } from "./nom-erreur-neutre";

/** Raison du refus de programmer ; `null` avant tout envoi. */
export type EtatProgrammation = { message: string | null };

export type EtatCalendrier =
  | { etat: "initial" }
  | { etat: "erreur"; message: string }
  | { etat: "rapport"; message: string; lignes: LigneImport[] }
  | { etat: "export"; json: string };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const chemin = () => adminPath("fr", "apporteurs/challenges/calendrier");
const texte = (fd: FormData, k: string): string => {
  const v = fd.get(k);
  return typeof v === "string" ? v : "";
};

// Le rôle est regardé AVANT le programme à niveaux : un rôle sans droit n'apprend rien de l'état.
async function session(
  acte: "facturer" | "publier_challenge",
): Promise<
  { ok: true; adminId: string; role: string | undefined } | { ok: false; message: string }
> {
  if (!challengesConsoleActifs()) return { ok: false, message: MESSAGES_ERREUR.eteint };
  const s = await auth();
  if (!s?.user?.id) return { ok: false, message: MESSAGES_ERREUR.session };
  const role = (s.user as { role?: string }).role;
  if (!peutEngager(role, acte)) return { ok: false, message: MESSAGES_ERREUR.role };
  if (!challengesPaliersActifs()) return { ok: false, message: MESSAGES_ERREUR.eteint };
  return { ok: true, adminId: s.user.id, role };
}

async function tracer(action: string, adminId: string, changes: object): Promise<void> {
  try {
    await prisma.activityLog.create({
      data: {
        adminUserId: adminId,
        action,
        targetType: "challenge_apporteur",
        // `target_id` est un UUID : le geste porte sur le calendrier entier, donc pas de cible.
        changes,
      },
    });
  } catch {
    // La trace ne doit jamais faire échouer le geste.
  }
}

function echec(err: unknown, action: string): EtatCalendrier {
  Sentry.captureException(erreurNeutre(err, "apporteurs"), { tags: { action } });
  return { etat: "erreur", message: "Opération impossible. Réessayez." };
}

const crees = (l: readonly LigneImport[]) => l.filter((x) => x.etat === "cree").length;

/** « simuler » n'écrit rien ; « importer » crée des brouillons. */
export async function importerCalendrierAction(
  _prev: EtatCalendrier,
  fd: FormData,
): Promise<EtatCalendrier> {
  const s = await session("facturer");
  if (!s.ok) return { etat: "erreur", message: s.message };
  const fichier = fd.get("fichier");
  if (!(fichier instanceof File) || fichier.size === 0)
    return { etat: "erreur", message: "Choisissez le fichier du calendrier." };
  if (fichier.size > TAILLE_MAX_CALENDRIER)
    return { etat: "erreur", message: "Fichier trop gros." };
  const pourDeBon = texte(fd, "geste") === "importer";
  try {
    const contenu = await fichier.text();
    const r = pourDeBon
      ? await importerCalendrier(contenu, s.adminId)
      : await simulerImportCalendrier(contenu);
    if (!r.ok) return { etat: "erreur", message: r.erreur };
    if (pourDeBon) {
      await tracer("challenge_apporteur.calendrier_importe", s.adminId, { crees: crees(r.lignes) });
      revalidatePath(chemin());
    }
    return {
      etat: "rapport",
      message: pourDeBon
        ? `${crees(r.lignes)} brouillon(s) créé(s). Rien n'est publié.`
        : "Essai à blanc : rien n'a été écrit.",
      lignes: r.lignes,
    };
  } catch (err) {
    return echec(err, "apporteurs-calendrier-importer");
  }
}

export async function exporterCalendrierAction(): Promise<EtatCalendrier> {
  const s = await session("facturer");
  if (!s.ok) return { etat: "erreur", message: s.message };
  try {
    return { etat: "export", json: await exporterCalendrier() };
  } catch (err) {
    return echec(err, "apporteurs-calendrier-exporter");
  }
}

export async function dupliquerCalendrierAction(
  _prev: EtatCalendrier,
  fd: FormData,
): Promise<EtatCalendrier> {
  const s = await session("facturer");
  if (!s.ok) return { etat: "erreur", message: s.message };
  const id = texte(fd, "id");
  try {
    let lignes: LigneImport[] | null;
    if (texte(fd, "geste") === "annee")
      lignes = await dupliquerAnnee(Number(texte(fd, "annee")), s.adminId);
    else
      lignes = UUID.test(id)
        ? await dupliquerChallenge(id, Number(texte(fd, "mois")), s.adminId)
        : null;
    if (lignes === null)
      return { etat: "erreur", message: "Choisissez un challenge et un décalage de 1 à 24 mois." };
    await tracer("challenge_apporteur.calendrier_duplique", s.adminId, { crees: crees(lignes) });
    revalidatePath(chemin());
    return {
      etat: "rapport",
      message: `${crees(lignes)} brouillon(s) créé(s). Relisez chaque règlement : il est regénéré.`,
      lignes,
    };
  } catch (err) {
    return echec(err, "apporteurs-calendrier-dupliquer");
  }
}

/** Un refus rend SA raison, sans quitter la page (la saisie reste) ; un succès redirige. */
export async function programmerPublicationAction(
  _prev: EtatProgrammation,
  fd: FormData,
): Promise<EtatProgrammation> {
  const s = await session("publier_challenge");
  if (!s.ok) return { message: s.message };
  if (!publicationProgrammeeActive()) return { message: MESSAGES_ERREUR.eteint };
  const id = texte(fd, "id");
  if (!UUID.test(id) || texte(fd, "oui") !== "oui")
    return { message: "Cochez la case de l'accord." };
  // « et l'annoncer le 20 » (case décochée par défaut) : mêmes droits que `choisirAnnonceProgrammeeAction`.
  const annoncer = texte(fd, "annoncer") === "oui";
  if (annoncer && !peutEngager(s.role, "decider_annonce"))
    return { message: MESSAGES_ERREUR.role_annonce };
  if (annoncer && !(challengesAnnonceActifs() && challengesEspaceActifs()))
    return { message: MESSAGES_ERREUR.annonce_eteinte };
  try {
    const r = await programmerPublication({
      id,
      jour: texte(fd, "jour"),
      version: texte(fd, "version"),
      empreinte: texte(fd, "empreinte"),
      accord: texte(fd, "accord"),
      auteur: s.adminId,
      aujourdhui: jourParis(new Date()),
      confirmeDejaCommence: texte(fd, "dejaCommence") === "oui",
      confirmeAffiche: texte(fd, "affiche") === "oui",
      annoncer,
    });
    if (!r.ok) return { message: r.message };
  } catch (err) {
    echec(err, "apporteurs-calendrier-programmer");
    return { message: "Opération impossible. Réessayez." };
  }
  revalidatePath(chemin());
  return redirect(`${chemin()}?retour=programme`);
}

export async function annulerProgrammationAction(fd: FormData): Promise<void> {
  const s = await session("publier_challenge");
  const retour = (cle: "erreur" | "retour", m: string): never =>
    redirect(`${chemin()}?${cle}=${m}`);
  const id = texte(fd, "id");
  if (!s.ok) return retour("erreur", s.message === MESSAGES_ERREUR.eteint ? "eteint" : "refus");
  if (!UUID.test(id)) return retour("erreur", "refus");
  let ok = false;
  try {
    ok = (await annulerProgrammation(id, s.adminId)).ok;
  } catch (err) {
    echec(err, "apporteurs-calendrier-annuler");
  }
  if (!ok) return retour("erreur", "programmation");
  revalidatePath(chemin());
  return retour("retour", "annule");
}
