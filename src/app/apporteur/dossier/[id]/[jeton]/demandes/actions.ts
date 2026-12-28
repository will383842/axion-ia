/**
 * [DEM-1e] L'action « J'ai parlé au client ».
 *
 * Même garde que `actions-declaration.ts` : limite de débit par IP hachée, puis dossier relu PAR SON
 * LIEN (jeton HMAC) ET statut « signé ». Elle n'écrit QU'UNE colonne (`rappelPersonneAt`, un fait,
 * jamais une mesure) et un événement de journal : ni présentation, ni déclaration, ni e-mail, ni
 * Telegram. Le clic est définitif ; une erreur se corrige par Axion-IA.com, qui peut toujours rappeler.
 *
 * ⚠️ Module `"use server"` : il n'exporte QUE des fonctions asynchrones.
 */

"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { lireDossierParLien } from "@/features/apporteurs-reseau/donnees";
import { refusActeEnEmprunt } from "@/features/apporteurs-reseau/emprunt/garde-acte";
import { MESSAGE_ACTE_EMPRUNT } from "@/features/apporteurs-reseau/emprunt/message-signature";
import { etatDeLaPage } from "@/features/apporteurs-reseau/signature";
import { getClientIp } from "@/lib/client-ip";
import { prisma } from "@/lib/prisma";
import { checkRateLimit, type RateLimitConfig } from "@/lib/rate-limit";
import { hashIp } from "@/lib/security/ip-hash";
import { CLES_EQUIPE, interrupteurEquipeActif } from "@/server/equipe/interrupteurs";
import { ISSUE_ACCEPTEE, REGIME_GARDE } from "@/server/equipe/demandes/garde-repository";
import { enregistrerClicGarde } from "@/server/equipe/demandes/garde-clic";

import { adresseApresReussite, adresseRetourDemandes, type CodeGeste } from "./retour-geste";
import { TEXTES_DEMANDES as T } from "./textes-demandes";

export type ResultatRappelPersonne = { ok: true } | { ok: false; message: string };

const LIMITE = {
  limit: 30,
  windowSec: 900,
  surPanne: "laisser-passer",
} as const satisfies RateLimitConfig;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const refus = (message: string): ResultatRappelPersonne => ({ ok: false, message });

async function debitAutorise(famille: "rappel" | "essai" = "rappel"): Promise<boolean> {
  let ip: string | null = null;
  try {
    ip = hashIp(await getClientIp());
  } catch {
    ip = null; // sel absent : jamais d'IP en clair
  }
  return (await checkRateLimit(`apporteur-demandes:${famille}:${ip ?? "sans-ip"}`, LIMITE)).allowed;
}

const texte = (fd: FormData, nom: string, max: number): string => {
  const v = fd.get(nom);
  return typeof v === "string" ? v.trim().slice(0, max) : "";
};

export async function indiquerRappelPersonneAction(fd: FormData): Promise<ResultatRappelPersonne> {
  try {
    if (!(await debitAutorise())) return refus(T.refus);
    const dossier = await lireDossierParLien(texte(fd, "id", 100), texte(fd, "jeton", 100));
    if (!dossier || dossier.restreint || etatDeLaPage(dossier.statut) !== "signe") {
      return refus(T.refus);
    }
    const demandeId = texte(fd, "demandeId", 40);
    if (!UUID.test(demandeId)) return refus(T.refus);
    const interdit = await refusActeEnEmprunt(dossier.id, texte(fd, "jeton", 100), "geste_appel");
    if (interdit) return refus(interdit);

    const ligne = await prisma.teamMemberDemande.findFirst({
      where: { id: demandeId, apporteurId: dossier.id, informe: "avec_coordonnees" },
      select: { id: true, memberId: true, regime: true },
    });
    if (!ligne) return refus(T.refus);

    // Régime garde (lot L3) : le bouton historique vaut « Je prends cette demande », avec le refus après l'heure limite (audit,
    // constat 8). Le régime a ses propres interrupteurs, lus dans `enregistrerClicGarde`.
    // Tout régime autre que vide ou garde_v3 (appel_v4, ou inconnu de cette version) : ce bouton n'a pas de sens, refus propre.
    if (ligne.regime && ligne.regime !== REGIME_GARDE) return refus(T.refus);
    if (ligne.regime === REGIME_GARDE) {
      const r = await enregistrerClicGarde({
        demandeId,
        apporteurId: dossier.id,
        issue: ISSUE_ACCEPTEE,
      });
      revalidatePath("/apporteur/dossier/[id]/[jeton]/demandes", "page");
      return r.ok ? { ok: true } : refus(r.message);
    }
    if (!(await interrupteurEquipeActif(CLES_EQUIPE.fenetreRappel))) return refus(T.nonDisponible);

    const n = await prisma.teamMemberDemande.updateMany({
      where: {
        id: demandeId,
        apporteurId: dossier.id,
        informe: "avec_coordonnees",
        rappelPersonneAt: null,
        rappelAxionAt: null,
      },
      data: { rappelPersonneAt: new Date() },
    });
    if (n.count === 1) {
      try {
        await prisma.teamMemberEvent.create({
          data: {
            memberId: ligne.memberId,
            action: "demande.rappel_personne",
            actor: "collaborateur",
            details: { demandeId },
          },
        });
      } catch {
        // La trace manque, le fait est écrit : on ne défait rien.
      }
    }
    revalidatePath("/apporteur/dossier/[id]/[jeton]/demandes", "page");
    return { ok: true };
  } catch {
    return refus(T.refus);
  }
}

/** Un essai déjà noté depuis moins de 15 minutes pour la même demande : le double clic n'écrit rien de plus. */
const FENETRE_DOUBLON_ESSAI_MS = 15 * 60 * 1000;

/**
 * « J'ai essayé, pas de réponse » : n'écrit QUE l'événement `demande.essai_personne`. Jamais `rappelPersonneAt` : la reprise, les alertes
 * et les relances continuent. Mêmes garde-fous serveur que « J'ai parlé au client », hors régime garde.
 */
export async function indiquerEssaiPersonneAction(fd: FormData): Promise<ResultatRappelPersonne> {
  try {
    if (!(await debitAutorise("essai"))) return refus(T.refus);
    const dossier = await lireDossierParLien(texte(fd, "id", 100), texte(fd, "jeton", 100));
    if (!dossier || dossier.restreint || etatDeLaPage(dossier.statut) !== "signe") {
      return refus(T.refus);
    }
    const demandeId = texte(fd, "demandeId", 40);
    if (!UUID.test(demandeId)) return refus(T.refus);
    const interdit = await refusActeEnEmprunt(dossier.id, texte(fd, "jeton", 100), "geste_appel");
    if (interdit) return refus(interdit);

    const ligne = await prisma.teamMemberDemande.findFirst({
      where: {
        id: demandeId,
        apporteurId: dossier.id,
        informe: "avec_coordonnees",
        rappelPersonneAt: null,
        rappelAxionAt: null,
        repriseAt: null,
      },
      select: { id: true, memberId: true, regime: true },
    });
    // Tout régime non vide (garde_v3, appel_v4, inconnu) : refus, comme « J'ai parlé ».
    if (!ligne || ligne.regime) return refus(T.refus);
    if (!(await interrupteurEquipeActif(CLES_EQUIPE.fenetreRappel))) return refus(T.nonDisponible);

    const doublon = await prisma.teamMemberEvent.findFirst({
      where: {
        memberId: ligne.memberId,
        action: "demande.essai_personne",
        createdAt: { gte: new Date(Date.now() - FENETRE_DOUBLON_ESSAI_MS) },
        details: { path: ["demandeId"], equals: demandeId },
      },
      select: { id: true },
    });
    if (!doublon) {
      await prisma.teamMemberEvent.create({
        data: {
          memberId: ligne.memberId,
          action: "demande.essai_personne",
          actor: "collaborateur",
          details: { demandeId },
        },
      });
    }
    revalidatePath("/apporteur/dossier/[id]/[jeton]/demandes", "page");
    return { ok: true };
  } catch {
    return refus(T.refus);
  }
}

/**
 * Régime garde : le bouton « Je prends cette demande ». Même garde que l'action historique : limite de débit, dossier relu par son lien ET signé. Refusé après
 * l'heure limite, côté serveur. Derrière `equipe.garde_demandes`.
 */
export async function indiquerClicGardeAction(fd: FormData): Promise<ResultatRappelPersonne> {
  try {
    if (!(await debitAutorise())) return refus(T.refus);
    const dossier = await lireDossierParLien(texte(fd, "id", 100), texte(fd, "jeton", 100));
    if (!dossier || dossier.restreint || etatDeLaPage(dossier.statut) !== "signe") {
      return refus(T.refus);
    }
    const demandeId = texte(fd, "demandeId", 40);
    if (!UUID.test(demandeId)) return refus(T.refus);
    const interdit = await refusActeEnEmprunt(
      dossier.id,
      texte(fd, "jeton", 100),
      "acceptation_offre",
    );
    if (interdit) return refus(interdit);
    const r = await enregistrerClicGarde({
      demandeId,
      apporteurId: dossier.id,
      issue: ISSUE_ACCEPTEE,
    });
    revalidatePath("/apporteur/dossier/[id]/[jeton]/demandes", "page");
    return r.ok ? { ok: true } : refus(r.message);
  } catch {
    return refus(T.refus);
  }
}

/**
 * Un refus n'est jamais muet : retour à la page avec son code. Un succès se voit dans la carte : retour à la page
 * sans code, pour effacer le message d'un échec précédent.
 */
function direLeResultat(fd: FormData, r: ResultatRappelPersonne, defaut: CodeGeste): void {
  if (r.ok) {
    const propre = adresseApresReussite(
      texte(fd, "id", 100),
      texte(fd, "jeton", 100),
      texte(fd, "demandeId", 40),
    );
    if (propre) redirect(propre);
    return;
  }
  const code =
    r.message === T.nonDisponible
      ? "geste_indisponible"
      : r.message === MESSAGE_ACTE_EMPRUNT
        ? "geste_emprunt"
        : defaut;
  const adresse = adresseRetourDemandes(texte(fd, "id", 100), texte(fd, "jeton", 100), {
    code,
    demandeId: texte(fd, "demandeId", 40),
  });
  if (adresse) redirect(adresse);
}

/** Pour le formulaire de la page : même action, sans valeur rendue. */
export async function formulaireRappelPersonne(fd: FormData): Promise<void> {
  direLeResultat(fd, await indiquerRappelPersonneAction(fd), "geste_refuse");
}

export async function formulaireEssaiPersonne(fd: FormData): Promise<void> {
  direLeResultat(fd, await indiquerEssaiPersonneAction(fd), "essai_refuse");
}

export async function formulaireClicGarde(fd: FormData): Promise<void> {
  await indiquerClicGardeAction(fd);
}
