/**
 * « VOIR EN TANT QUE » — la vérification, côté serveur, d'une requête faite sur l'espace emprunté
 * (`/apporteur/dossier/<id>/voir-en-tant-que/…`). Appelée par `etatLienDossier` (donc par TOUTES
 * les pages, routes et actions de l'espace) quand le segment du jeton vaut `JETON_EMPRUNT`.
 *
 * Une requête n'est acceptée que si, à CHAQUE requête :
 *   1. le cookie d'emprunt est intact, non expiré, et fait pour CET apporteur ;
 *   2. la session admin courante (`auth()`) est celle du compte qui a ouvert l'emprunt ;
 *   3. ce compte a toujours un rôle administrateur (`super_admin` ou `admin`) ;
 *   4. pour une ÉCRITURE (Server Action) : le dossier est un dossier d'ESSAI (note interne posée par l'équipe), ou l'administrateur
 *      a confirmé « Agir comme lui » (mode `action`). Chaque écriture acceptée ou refusée est
 *      inscrite au journal d'audit.
 *
 * Rien n'est écrit dans l'historique de connexions de l'apporteur. Le contenu du cookie n'est
 * jamais journalisé.
 */

import "server-only";

import { cookies, headers } from "next/headers";
import { cache } from "react";

import { auth } from "@/auth";
import { decryptPii } from "@/lib/pii-crypto";
import { prisma } from "@/lib/prisma";

import { estDossierEssaiPoseParLEquipe } from "../dossier-essai";
import { signalerErreurReseau } from "../signaler";
import {
  cheminCookieEmprunt,
  COOKIE_EMPRUNT,
  estRequeteEcriture,
  lireEmprunt,
  peutEmprunterEspace,
  type ModeEmprunt,
} from "./jeton-emprunt";
import { ENTETE_METHODE_EMPRUNT, methodeAttestee } from "./methode-requete";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export interface EmpruntValide {
  adminId: string;
  apporteurId: string;
  mode: ModeEmprunt;
  expireA: number;
}

/** Le cookie ET la session admin concordent. Mémoïsée par requête. */
export const empruntDeLaRequete = cache(async function empruntDeLaRequete(
  apporteurId: string,
): Promise<EmpruntValide | null> {
  const id = apporteurId.toLowerCase();
  if (!UUID.test(id)) return null;
  const valeur = (await cookies()).get(COOKIE_EMPRUNT)?.value;
  const s = lireEmprunt(valeur, id);
  if (!s) return null;
  const session = await auth();
  const user = session?.user as { id?: string | null; role?: string | null } | undefined;
  if (!user?.id || user.id.toLowerCase() !== s.adminId) return null;
  if (!peutEmprunterEspace(user.role ?? null)) return null;
  return s;
});

/**
 * Prénom, nom (pour le bandeau) et dossier d'ESSAI ou non. Pour l'emprunt, seuls les critères POSÉS
 * PAR L'ÉQUIPE comptent : la note interne « ESSAI recette » SEULE (le SIREN de la Société, le nom « ESSAI »
 * et l'adresse `+essai@` sont saisissables par le candidat lui-même), un apporteur réel pourrait s'en servir
 * pour se faire classer « essai » et ouvrir toutes les écritures sans confirmation (N2 de l'audit du
 * 2026-12-11). Mémoïsée par requête.
 */
export const identiteEmprunt = cache(async function identiteEmprunt(
  id: string,
): Promise<{ prenom: string; nom: string; essai: boolean } | null> {
  const a = await prisma.apporteurReseau.findUnique({
    where: { id },
    select: { prenom: true, nom: true, noteInterne: true },
  });
  if (!a) return null;
  return {
    prenom: decryptPii(a.prenom) ?? "",
    nom: decryptPii(a.nom) ?? "",
    essai: estDossierEssaiPoseParLEquipe({ noteInterne: a.noteInterne }),
  };
});

/** Inscrit une trace d'audit. Ne lève jamais. */
export async function tracerEmprunt(
  adminId: string | null,
  action: string,
  apporteurId: string,
  details: Record<string, string | number | boolean | null>,
): Promise<void> {
  try {
    await prisma.activityLog.create({
      data: {
        adminUserId: adminId && UUID.test(adminId) ? adminId : null,
        action,
        targetType: "apporteur_reseau",
        targetId: apporteurId,
        changes: details,
      },
    });
  } catch (err) {
    signalerErreurReseau("apporteurs-emprunt:journal", err);
  }
}

/**
 * Le chemin de la page d'où part l'action (sans requête ni fragment), SEULEMENT s'il est dans
 * l'espace emprunté de CET apporteur : un `Referer` forgé ne peut pas inscrire au journal le lien
 * personnel (jeton) d'un apporteur (N4 de l'audit du 2026-12-11).
 */
export function cheminDepuisReferent(referent: string | null, apporteurId: string): string | null {
  if (!referent) return null;
  try {
    const p = new URL(referent).pathname;
    const base = cheminCookieEmprunt(apporteurId);
    return p === base || p.startsWith(`${base}/`) ? p.slice(0, 300) : null;
  } catch {
    return null;
  }
}

export type EtatEmprunt =
  "invalide" | { ok: true; statut: string; versionLien: number } | { refuse: "consultation" };

/**
 * L'état du lien emprunté pour la requête courante. `refuse: "consultation"` : écriture sur un
 * apporteur RÉEL sans « Agir comme lui » — l'appelant la traite comme un lien invalide.
 */
export async function etatEmpruntBrut(apporteurId: string): Promise<EtatEmprunt> {
  if (process.env.DATABASE_URL?.includes("stub.invalid")) return "invalide";
  const s = await empruntDeLaRequete(apporteurId);
  if (!s) return "invalide";
  const a = await prisma.apporteurReseau.findUnique({
    where: { id: s.apporteurId },
    select: { statut: true, versionLien: true },
  });
  if (!a) return "invalide";

  const entetes = await headers();
  const methode = await methodeAttestee(entetes.get(ENTETE_METHODE_EMPRUNT));
  if (estRequeteEcriture(entetes, methode)) {
    const essai = (await identiteEmprunt(s.apporteurId))?.essai === true;
    // Fiche RETIRÉE du réseau : sur un apporteur réel, « Agir comme lui » n'ouvre aucune écriture
    // (l'espace reste consultable). Lue seulement dans ce cas précis : pas de requête en plus sinon.
    let retiree = false;
    if (!essai && s.mode === "action") {
      const { retraitDe } = await import("../retrait");
      retiree = (await retraitDe(s.apporteurId)) !== null;
    }
    const details = {
      mode: s.mode,
      essai,
      // Méthode attestée par le proxy ; `null` = attestation absente ou invalide (classée écriture).
      methode,
      actionId: (entetes.get("next-action") ?? "").slice(0, 80) || null,
      chemin: cheminDepuisReferent(entetes.get("referer"), s.apporteurId),
      ...(retiree ? { retiree: true } : {}),
    };
    if (!essai && (s.mode !== "action" || retiree)) {
      await tracerEmprunt(
        s.adminId,
        "apporteur_reseau.emprunt_action_refusee",
        s.apporteurId,
        details,
      );
      return { refuse: "consultation" };
    }
    await tracerEmprunt(s.adminId, "apporteur_reseau.emprunt_action", s.apporteurId, details);
  }
  return { ok: true, statut: a.statut, versionLien: a.versionLien };
}

/** Mémoïsée par requête : layout, page et action partagent la même vérification (et la trace). */
export const etatEmprunt = cache(etatEmpruntBrut);

/** Les actes que l'administrateur ne fait JAMAIS à la place d'un apporteur RÉEL (même « Agir comme lui »). */
export type ActeInterditEnEmprunt =
  | "signature_contrat"
  | "avenant"
  | "avenant_page"
  | "avenant_appel"
  | "iban_saisie"
  | "siren_societe"
  | "changement_compte"
  | "annulation_changement_compte"
  | "changement_email"
  | "annulation_changement_email"
  | "consentement_publication"
  | "retrait_ma_page"
  | "validation_apercu"
  | "refus_ma_page"
  | "annulation_refus_ma_page"
  | "correction_ma_page"
  | "redemande_ma_page"
  | "effacement_demandes_contact"
  | "acceptation_offre"
  | "geste_appel"
  | "declaration_entreprise"
  | "complement_entreprise";

const ACTES_SIGNATURE: ReadonlySet<string> = new Set([
  "signature_contrat",
  "avenant",
  "avenant_page",
  "avenant_appel",
]);
/** Actes d'ARGENT : leur nom est inscrit au journal même quand ils sont permis (dossier d'essai). */
const ACTES_ARGENT: ReadonlySet<string> = new Set([
  "iban_saisie",
  "changement_compte",
  "annulation_changement_compte",
  "changement_email",
  "annulation_changement_email",
]);

/**
 * Décision de Will (N1, 2026-12-11, étendue le 2026-12-12) : en emprunt sur un apporteur RÉEL, même en
 * mode « Agir comme lui », l'administrateur ne signe pas, ne touche ni à l'IBAN ni au compte bancaire,
 * ne pose aucun consentement de publication et ne retire / valide / refuse pas la page web à sa place :
 * ces actes engagent l'apporteur (preuves, e-mails, consentement portant l'IP de l'admin). Vrai si la
 * requête est un emprunt valide d'un dossier réel : le refus est alors inscrit au journal d'audit et
 * l'appelant rend `MESSAGE_ACTE_EMPRUNT` (ou `MESSAGE_SIGNATURE_EMPRUNT`) SANS rien écrire ni envoyer.
 * Faux pour un dossier d'ESSAI (tout reste actif ; les actes d'argent sont alors nommés au journal),
 * et sans session d'emprunt valide (le lien est alors refusé plus loin, comme n'importe quel lien invalide).
 */
export async function acteInterditEnEmprunt(
  apporteurId: string,
  acte: ActeInterditEnEmprunt,
): Promise<boolean> {
  if (process.env.DATABASE_URL?.includes("stub.invalid")) return true;
  const s = await empruntDeLaRequete(apporteurId);
  if (!s) return false;
  if ((await identiteEmprunt(s.apporteurId))?.essai === true) {
    if (ACTES_ARGENT.has(acte)) {
      await tracerEmprunt(s.adminId, "apporteur_reseau.emprunt_acte_argent", s.apporteurId, {
        mode: s.mode,
        acte,
      });
    }
    return false;
  }
  await tracerEmprunt(
    s.adminId,
    ACTES_SIGNATURE.has(acte)
      ? "apporteur_reseau.emprunt_signature_refusee"
      : "apporteur_reseau.emprunt_acte_refuse",
    s.apporteurId,
    { mode: s.mode, acte },
  );
  return true;
}

/** Les actes de signature : cas particulier de `acteInterditEnEmprunt` (message propre). */
export async function signatureInterditeEnEmprunt(
  apporteurId: string,
  acte: "signature_contrat" | "avenant" | "avenant_page" | "avenant_appel",
): Promise<boolean> {
  return acteInterditEnEmprunt(apporteurId, acte);
}
