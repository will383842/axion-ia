// Réseau d'apporteurs — gestes de la console sur les factures REÇUES (lot 4-F1).
//
// Chaque action vérifie l'interrupteur, le rôle « facturer » et `confirmer=oui`, et écrit au journal sans
// nom, sans numéro de facture ni compte bancaire.

"use server";

import { revalidatePath } from "next/cache";
import * as Sentry from "@sentry/nextjs";

import { auth } from "@/auth";
import { adminPath } from "@/lib/admin-path";
import { prisma } from "@/lib/prisma";
import { peutEngager } from "@/server/auth/habilitations";

import { alerterAntivirusIndisponible } from "./donnees";
import { versementMensuelActif } from "./interrupteur-versement-mensuel";
import {
  declarerConforme,
  enregistrerFacture,
  lirePrimesAttendues,
  refuserFacture,
  TAILLE_MAX_FACTURE,
} from "./facture-recue";
import { primesSurFactureActives } from "./interrupteur-primes-sur-facture";
import { parseMontantCents } from "./montant-vire";
import { erreurNeutre } from "./nom-erreur-neutre";

export type EtatActionFacture =
  { etat: "initial" } | { etat: "ok"; message: string } | { etat: "erreur"; message: string };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const erreur = (message: string): EtatActionFacture => ({ etat: "erreur", message });

function texte(fd: FormData, cle: string): string {
  const v = fd.get(cle);
  return typeof v === "string" ? v.trim() : "";
}

async function sessionFacture(fd: FormData): Promise<{ adminId: string } | { refus: string }> {
  const session = await auth();
  if (!session?.user?.id) return { refus: "Session expirée : reconnectez-vous." };
  if (!peutEngager((session.user as { role?: string }).role, "facturer"))
    return { refus: "Seul un administrateur peut toucher aux factures." };
  // Le réglage se lit APRÈS le rôle : éteint, la garde de rôle reste prouvable.
  if (!primesSurFactureActives()) return { refus: "Ce geste n'est pas encore ouvert." };
  if (texte(fd, "confirmer") !== "oui") return { refus: "Confirmez d'abord." };
  return { adminId: session.user.id };
}

async function tracer(
  action: string,
  targetType: string,
  targetId: string,
  adminId: string,
  changes: Record<string, unknown> = {},
): Promise<void> {
  try {
    await prisma.activityLog.create({
      data: { adminUserId: adminId, action, targetType, targetId, changes: changes as object },
    });
  } catch (err) {
    Sentry.captureException(erreurNeutre(err, "apporteurs"), {
      tags: { action: "apporteurs-facture-recue-audit" },
    });
  }
}

const rafraichir = () => revalidatePath(adminPath("fr", "apporteurs/commissions"));

function technique(err: unknown, action: string): EtatActionFacture {
  Sentry.captureException(erreurNeutre(err, "apporteurs"), { tags: { action } });
  return erreur("Impossible pour le moment. Rien n'a été modifié : rechargez la page.");
}

export async function enregistrerFactureAction(
  _prev: EtatActionFacture,
  fd: FormData,
): Promise<EtatActionFacture> {
  const s = await sessionFacture(fd);
  if ("refus" in s) return erreur(s.refus);
  const apporteurId = texte(fd, "apporteurId");
  if (!UUID.test(apporteurId)) return erreur("Apporteur inconnu.");
  const commissionIds = fd.getAll("commissionId").filter((v): v is string => typeof v === "string");
  if (commissionIds.some((id) => !UUID.test(id))) return erreur("Prime inconnue.");
  const fichier = fd.get("fichier");
  if (!fichier || typeof fichier === "string" || fichier.size === 0)
    return erreur("Joignez la facture en PDF.");
  if (fichier.size > TAILLE_MAX_FACTURE) return erreur("Fichier trop lourd : 10 Mo au plus.");
  const montants = ["ht", "tva", "ttc"].map((c) => parseMontantCents(texte(fd, c)));
  if (montants.some((m) => m === null))
    return erreur("Saisissez les trois montants (hors taxes, TVA, total).");
  try {
    const r = await enregistrerFacture({
      apporteurId,
      commissionIds,
      saisie: {
        numero: texte(fd, "numero"),
        dateFacture: texte(fd, "dateFacture"),
        recueLe: texte(fd, "recueLe"),
        totalHtCents: montants[0]!,
        totalTvaCents: montants[1]!,
        totalTtcCents: montants[2]!,
      },
      numeroTva: texte(fd, "numeroTva") || null,
      fichier: { nom: fichier.name, octets: new Uint8Array(await fichier.arrayBuffer()) },
      adminId: s.adminId,
      alerterAntivirusIndisponible,
    });
    if (!r.ok) return erreur(r.message);
    await tracer("prime.facture_saisie", "apporteur_facture_recue", r.id, s.adminId, {
      apporteurId,
      commissionIds,
    });
    rafraichir();
    return { etat: "ok", message: "Facture enregistrée. Reste à la contrôler." };
  } catch (err) {
    return technique(err, "apporteurs-facture-recue-saisie");
  }
}

export async function declarerConformeAction(
  _prev: EtatActionFacture,
  fd: FormData,
): Promise<EtatActionFacture> {
  const s = await sessionFacture(fd);
  if ("refus" in s) return erreur(s.refus);
  const id = texte(fd, "id");
  if (!UUID.test(id)) return erreur("Facture inconnue.");
  try {
    const r = await declarerConforme({
      id,
      cases: fd.getAll("controle").filter((v): v is string => typeof v === "string"),
      adminId: s.adminId,
    });
    if (!r.ok) return erreur(r.message);
    await tracer("prime.facture_conforme", "apporteur_facture_recue", id, s.adminId, {
      saisieEtControleParLaMemePersonne: r.memePersonne === true,
    });
    rafraichir();
    const liste = versementMensuelActif() ? "le versement du mois" : "« Virements à faire »";
    return { etat: "ok", message: `Facture conforme : elle est dans ${liste}.` };
  } catch (err) {
    return technique(err, "apporteurs-facture-recue-conforme");
  }
}

export async function refuserFactureAction(
  _prev: EtatActionFacture,
  fd: FormData,
): Promise<EtatActionFacture> {
  const s = await sessionFacture(fd);
  if ("refus" in s) return erreur(s.refus);
  const id = texte(fd, "id");
  if (!UUID.test(id)) return erreur("Facture inconnue.");
  const motifCode = texte(fd, "motifCode");
  try {
    const r = await refuserFacture({
      id,
      motifCode,
      motif: texte(fd, "motif"),
      adminId: s.adminId,
    });
    if (!r.ok) return erreur(r.message);
    await tracer("prime.facture_refusee", "apporteur_facture_recue", id, s.adminId, { motifCode });
    rafraichir();
    return { etat: "ok", message: "Facture à refaire. Prévenez la personne : la prime reste due." };
  } catch (err) {
    return technique(err, "apporteurs-facture-recue-refus");
  }
}

/** « J'ai envoyé le détail » : noté au journal, aucun e-mail n'est envoyé par ce geste. */
export async function detailEnvoyeAction(
  _prev: EtatActionFacture,
  fd: FormData,
): Promise<EtatActionFacture> {
  const s = await sessionFacture(fd);
  if ("refus" in s) return erreur(s.refus);
  const id = texte(fd, "commissionId");
  if (!UUID.test(id)) return erreur("Prime inconnue.");
  try {
    const [prime] = await lirePrimesAttendues({ ids: [id] });
    if (!prime) return erreur("Cette prime n'attend pas de facture. Rechargez la page.");
    await prisma.activityLog.create({
      data: {
        adminUserId: s.adminId,
        action: "prime.detail_envoye",
        targetType: "commission_apporteur",
        targetId: id,
        changes: {},
      },
    });
    rafraichir();
    return { etat: "ok", message: "Envoi du détail noté." };
  } catch (err) {
    return technique(err, "apporteurs-facture-recue-detail");
  }
}
