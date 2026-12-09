import "server-only";

/**
 * Historique des connexions d'un apporteur : écriture (plan 2026-12-04, lot 7).
 *
 * ⛔ Garde-fous, chacun verrouillé par `journal-connexions.spec.ts` :
 *  · l'IP n'est JAMAIS stockée en clair (`hashIp`), ni la chaîne brute du navigateur ;
 *  · `noterConnexion` ne lève JAMAIS : une panne d'écriture, une table absente (P2021, fenêtre
 *    app/worker) ou un plafond atteint ne doivent jamais casser la page de l'apporteur ;
 *  · rien n'est écrit pour un identifiant d'apporteur inconnu ;
 *  · AUCUNE suppression de ligne ici : on ne purge pas les personnes.
 * Aucun appelant dans ce lot : le branchement est le lot 9.
 */

import { prisma } from "@/lib/prisma";
import { checkRateLimit } from "@/lib/rate-limit";
import { ipVisiteurOuNull, requeteViaCloudflare } from "@/lib/client-ip-core";
import { hashIp } from "@/lib/security/ip-hash";
import { estTableAbsente } from "@/lib/commercial-application/reponse-entrante";
import { jetonDossierValide } from "./jeton";
import { lienConcerne, lienExpire, origineEnBase } from "./expiration-lien";
import { retraitDe } from "./retrait";
import { signalerErreurReseau } from "./signaler";
import {
  PLAFOND_LIGNES_HEURE,
  VERSIONS_ANCIENNES_TESTEES,
  memeVisite,
  resumerNavigateur,
  type EvenementConnexion,
} from "./journal-connexions-regles";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const CONTEXTE = "apporteurs:journal-connexions";

export interface EntreeConnexion {
  readonly apporteurId: string;
  readonly evenement: EvenementConnexion;
  /** IP en clair, EN MÉMOIRE seulement : elle est hachée ici et n'est jamais écrite. */
  readonly ip: string | null;
  readonly ua: string | null;
  readonly pays: string | null;
  readonly ville: string | null;
  readonly versionLien: number | null;
}

function paysPropre(p: string | null): string | null {
  const v = (p ?? "").trim().toUpperCase();
  // « XX » (inconnu) et « T1 » (Tor) ne sont pas des pays.
  return /^[A-Z]{2}$/.test(v) && v !== "XX" && v !== "T1" ? v : null;
}

function villePropre(v: string | null): string | null {
  const t = (v ?? "").trim();
  return t === "" ? null : t.slice(0, 80);
}

/** Note une connexion. Ne lève jamais. */
export async function noterConnexion(entree: EntreeConnexion): Promise<void> {
  try {
    if (!UUID.test(entree.apporteurId.toLowerCase())) return;
    const apporteurId = entree.apporteurId.toLowerCase();
    const ipHash = hashIp(entree.ip);
    const resume = resumerNavigateur(entree.ua);
    const maintenant = new Date();

    const candidate = await prisma.apporteurConnexion.findFirst({
      where: {
        apporteurId,
        evenement: entree.evenement,
        ipHash,
        debutAt: { gte: new Date(maintenant.getTime() - 24 * 3600_000) },
      },
      orderBy: { debutAt: "desc" },
    });
    if (
      candidate &&
      memeVisite(
        candidate,
        {
          evenement: entree.evenement,
          ipHash,
          appareil: resume.appareil,
          systeme: resume.systeme,
          navigateur: resume.navigateur,
        },
        maintenant,
      )
    ) {
      await prisma.apporteurConnexion.update({
        where: { id: candidate.id },
        data: { finAt: maintenant, nombre: { increment: 1 } },
      });
      return;
    }

    // Le plafond ne vaut que pour la CRÉATION. Redis en panne : on autorise (pas un acte de sécurité).
    const limite = await checkRateLimit(`apporteur:journal:${apporteurId}`, {
      limit: PLAFOND_LIGNES_HEURE,
      windowSec: 3600,
      surPanne: "laisser-passer",
    });
    if (!limite.allowed) {
      signalerErreurReseau(CONTEXTE, new Error("plafond de lignes atteint"));
      return;
    }

    await prisma.apporteurConnexion.create({
      data: {
        apporteurId,
        evenement: entree.evenement,
        debutAt: maintenant,
        finAt: entree.evenement === "ouverture" ? maintenant : null,
        appareil: resume.appareil,
        systeme: resume.systeme,
        navigateur: resume.navigateur,
        automatique: resume.automatique,
        pays: paysPropre(entree.pays),
        ville: villePropre(entree.ville),
        ipHash,
        versionLien: entree.versionLien,
      },
    });
  } catch (err) {
    // Table pas encore migrée : silence. Toute autre panne : signalée, jamais propagée.
    if (!estTableAbsente(err)) signalerErreurReseau(CONTEXTE, err);
  }
}

/**
 * Pourquoi ce lien a-t-il échoué ? `null` (aucune ligne à écrire) si l'identifiant n'est pas un
 * UUID, si l'apporteur n'existe pas (une URL au hasard ne remplit pas la table), ou si le jeton
 * est en réalité celui de la version courante.
 */
export async function motifEchecLien(
  apporteurId: string,
  jeton: string,
): Promise<{ evenement: EvenementConnexion; versionLien: number | null } | null> {
  try {
    const id = apporteurId.toLowerCase();
    if (!UUID.test(id)) return null;
    const a = await prisma.apporteurReseau.findUnique({
      where: { id },
      select: {
        versionLien: true,
        statut: true,
        signeParApporteurAt: true,
        submissionId: true,
        creeAt: true,
      },
    });
    if (!a) return null;
    if (jetonDossierValide(id, a.versionLien, jeton)) {
      // Jeton valide mais aucun dossier lu : le lien a expiré (30 jours) — ou le dossier est fermé.
      if (lienConcerne(a)) {
        // Fiche retirée du réseau : le visiteur voit le 404 neutre, pas « lien expiré ».
        if (await retraitDe(id)) return null;
        const origine = await origineEnBase(id, a.submissionId);
        if (lienExpire(origine, a.creeAt, new Date())) {
          return { evenement: "echec_lien_expire", versionLien: a.versionLien };
        }
      }
      return null;
    }
    const plancher = Math.max(1, a.versionLien - VERSIONS_ANCIENNES_TESTEES);
    for (let v = a.versionLien - 1; v >= plancher; v--) {
      if (jetonDossierValide(id, v, jeton)) {
        return { evenement: "echec_ancien_lien", versionLien: v };
      }
    }
    return { evenement: "echec_lien_invalide", versionLien: null };
  } catch (err) {
    if (!estTableAbsente(err)) signalerErreurReseau(CONTEXTE, err);
    return null;
  }
}

/**
 * Lit IP, navigateur, pays et ville dans les en-têtes. Les en-têtes `cf-*` ne sont crus que si la
 * requête vient d'un relais Cloudflare : un accès direct au VPS ne peut pas inventer une ville.
 */
export function entreeDepuisEntetes(h: Pick<Headers, "get">): {
  ip: string | null;
  ua: string | null;
  pays: string | null;
  ville: string | null;
} {
  const relais = requeteViaCloudflare(h);
  let ville: string | null = null;
  if (relais) {
    const brute = h.get("cf-ipcity");
    if (brute) {
      try {
        ville = decodeURIComponent(brute);
      } catch {
        ville = brute;
      }
      ville = villePropre(ville);
    }
  }
  return {
    ip: ipVisiteurOuNull(h),
    ua: h.get("user-agent"),
    pays: relais ? paysPropre(h.get("cf-ipcountry")) : null,
    ville,
  };
}
