/**
 * [Partie B, PR 12] Suivi d'une demande de page par la personne, et lectures de la console.
 *
 * Règles pures : `affectation-demande-regles.ts`. Ici : écriture du geste (une ligne `team_member_suivis`), relecture de
 * l'affectation, listes de la console. Aucune mesure de la personne : pas de durée de réaction, pas de comparaison.
 * La priorité de 4 heures ouvrées est une possibilité, jamais une obligation.
 *
 * Ne rien noter dans les 4 heures ouvrées ne fait JAMAIS perdre la réservation : aucune échéance à réévaluer. L'affectation
 * est réévaluée à chaque geste.
 */
import "server-only";

import { prisma } from "@/lib/prisma";
import { CLES_EQUIPE, interrupteurEquipeActif } from "@/server/equipe/interrupteurs";

import {
  alerteSuiviSansSuite,
  finPriorite,
  validerSuivi,
  type Affectation,
  type GesteSuivi,
  type MotifGesteRefuse,
} from "./affectation-demande-regles";
import { evaluerEtAppliquerAffectation } from "./affectation-demande-page";
import { checkSiretFormat } from "@/lib/siret";

/** Choix proposés à la personne (codes figés ; la liste est tenue ici, la colonne n'est pas une énumération). */
export const CHOIX_SUIVI: Readonly<Record<string, string>> = {
  rdv_pris: "Un rendez-vous est pris",
  devis_demande: "L'entreprise attend un devis",
  a_rappeler: "À recontacter plus tard",
  messagerie: "Message laissé sur la messagerie",
  pas_de_reponse: "Pas de réponse",
  pas_interesse: "L'entreprise n'est pas intéressée",
  autre: "Autre",
};

export const LIBELLE_GESTE: Readonly<Record<GesteSuivi, string>> = {
  joint: "J'ai joint l'entreprise",
  pas_joint: "Je n'ai pas pu joindre l'entreprise",
  prevu: "Je rappellerai l'entreprise",
};

export const LIBELLE_AFFECTATION: Readonly<Record<Affectation, string>> = {
  provisoire: "Cette entreprise vous est réservée.",
  gardee: "Cette entreprise vous reste réservée.",
  perdue: "Cette entreprise n'est plus réservée pour vous.",
  a_trancher: "Axion-IA.com vérifie encore si cette entreprise peut vous être réservée.",
  aucune: "",
};

export const LIBELLE_REFUS_SUIVI: Readonly<
  Record<
    MotifGesteRefuse | "siret_invalide" | "siret_manquant" | "interdit" | "indisponible",
    string
  >
> = {
  geste_inconnu: "Geste inconnu.",
  rappel_manquant: "Indiquez la date à laquelle vous rappellerez l'entreprise.",
  rappel_dans_le_passe: "La date de rappel doit être dans le futur.",
  choix_invalide: "Choix inconnu.",
  note_trop_longue: "La note fait 280 caractères au plus.",
  siret_invalide: "Numéro SIRET invalide : vérifiez les 14 chiffres, ou laissez le champ vide.",
  siret_manquant: "Indiquez le SIRET de l'entreprise : 14 chiffres.",
  interdit: "Cette demande n'est pas la vôtre.",
  // Refus neutre (limite de débit, lien expiré, fonction éteinte) : jamais un rechargement muet.
  indisponible: "Cette action n'est pas disponible. Réessayez plus tard.",
};

/**
 * Seules ces affectations acceptent un suivi : `aucune` (demande non affectée) et `perdue` n'en ont pas, l'écran ne
 * montre pas de formulaire et l'action, appelée directement, le refuse aussi.
 */
const AFFECTATIONS_SUIVIES = ["provisoire", "gardee", "a_trancher"];
/** Un envoi identique dans cette fenêtre est un double envoi (double appui, reprise réseau) : il n'est pas réécrit. */
export const FENETRE_DOUBLON_MS = 60_000;

export interface GesteLu {
  id: string;
  geste: GesteSuivi;
  gesteAt: Date;
  choix: string | null;
  note: string | null;
  rappelPrevuAt: Date | null;
}

export interface SuiviEspace {
  affectation: Affectation;
  siret: string | null;
  recueAt: Date;
  /** Fin de la priorité de 4 heures ouvrées : une possibilité, jamais une obligation. */
  finPriorite: Date;
  gestes: GesteLu[];
}

export async function suiviAllume(): Promise<boolean> {
  try {
    return await interrupteurEquipeActif(CLES_EQUIPE.suiviDemandePage);
  } catch {
    return false;
  }
}

function gesteDe(v: string): GesteSuivi | null {
  return v === "joint" || v === "pas_joint" || v === "prevu" ? v : null;
}

/** Lecture groupée pour l'espace de la personne. Jamais d'exception : en cas de doute, aucun suivi. */
export async function lireSuivis(
  apporteurId: string,
  demandeIds: readonly string[],
): Promise<Map<string, SuiviEspace>> {
  const sortie = new Map<string, SuiviEspace>();
  if (demandeIds.length === 0) return sortie;
  try {
    const [demandes, gestes] = await Promise.all([
      prisma.teamMemberDemande.findMany({
        where: { id: { in: [...demandeIds] }, apporteurId, affectation: { not: null } },
        select: { id: true, affectation: true, siret: true, creeAt: true },
      }),
      prisma.teamMemberSuivi.findMany({
        where: { demandeId: { in: [...demandeIds] }, apporteurId },
        orderBy: { gesteAt: "asc" },
        select: {
          id: true,
          demandeId: true,
          geste: true,
          gesteAt: true,
          choix: true,
          note: true,
          rappelPrevuAt: true,
          siret: true,
        },
        take: 500,
      }),
    ]);
    for (const d of demandes) {
      if (!d.affectation || d.affectation === "aucune") continue;
      const siens = gestes.filter((g) => g.demandeId === d.id);
      sortie.set(d.id, {
        affectation: d.affectation as Affectation,
        siret: d.siret ?? [...siens].reverse().find((g) => g.siret)?.siret ?? null,
        recueAt: d.creeAt,
        finPriorite: finPriorite(d.creeAt),
        gestes: siens.flatMap((g) => {
          const geste = gesteDe(g.geste);
          return geste
            ? [
                {
                  id: g.id,
                  geste,
                  gesteAt: g.gesteAt,
                  choix: g.choix,
                  note: g.note,
                  rappelPrevuAt: g.rappelPrevuAt,
                },
              ]
            : [];
        }),
      });
    }
  } catch {
    return new Map();
  }
  return sortie;
}

export interface SaisieGeste {
  demandeId: string;
  apporteurId: string;
  geste: string;
  choix?: string | null;
  note?: string | null;
  rappelPrevuAt?: Date | null;
  /** Facultatif ; seulement s'il est valable. */
  siret?: string | null;
  maintenant?: Date;
}

export type ResultatGeste =
  | { ok: true; affectation: Affectation | null }
  | { ok: false; motif: keyof typeof LIBELLE_REFUS_SUIVI };

/** Affectation actuelle, sans réévaluation (double envoi ignoré). Jamais d'exception. */
async function affectationDe(demandeId: string): Promise<Affectation | null> {
  try {
    const l = await prisma.teamMemberDemande.findUnique({
      where: { id: demandeId },
      select: { affectation: true },
    });
    return (l?.affectation as Affectation | null | undefined) ?? null;
  } catch {
    return null;
  }
}

/** Écrit UN geste, puis réévalue l'affectation. La demande doit être celle de la personne. */
export async function enregistrerGeste(s: SaisieGeste): Promise<ResultatGeste> {
  const maintenant = s.maintenant ?? new Date();
  const v = validerSuivi({
    geste: s.geste,
    gesteAt: maintenant,
    choix: s.choix || null,
    note: s.note ?? null,
    rappelPrevuAt: s.rappelPrevuAt ?? null,
  });
  if (!v.ok) return { ok: false, motif: v.motif };
  if (v.suivi.choix && !(v.suivi.choix in CHOIX_SUIVI))
    return { ok: false, motif: "choix_invalide" };
  let siret: string | null = null;
  if (s.siret && s.siret.trim()) {
    const c = checkSiretFormat(s.siret);
    if (!c.ok) return { ok: false, motif: "siret_invalide" };
    siret = c.value;
  }
  const d = await prisma.teamMemberDemande.findFirst({
    where: {
      id: s.demandeId,
      apporteurId: s.apporteurId,
      affectation: { in: AFFECTATIONS_SUIVIES },
    },
    select: { id: true, memberId: true },
  });
  if (!d) return { ok: false, motif: "interdit" };
  const doublon = await prisma.teamMemberSuivi.findFirst({
    where: {
      demandeId: d.id,
      apporteurId: s.apporteurId,
      geste: v.suivi.geste,
      choix: v.suivi.choix,
      note: v.suivi.note,
      rappelPrevuAt: v.suivi.rappelPrevuAt,
      siret,
      gesteAt: { gte: new Date(maintenant.getTime() - FENETRE_DOUBLON_MS) },
    },
    select: { id: true },
  });
  if (doublon) return { ok: true, affectation: await affectationDe(d.id) };
  await prisma.teamMemberSuivi.create({
    data: {
      demandeId: d.id,
      memberId: d.memberId,
      apporteurId: s.apporteurId,
      geste: v.suivi.geste,
      gesteAt: maintenant,
      choix: v.suivi.choix,
      note: v.suivi.note,
      rappelPrevuAt: v.suivi.rappelPrevuAt,
      siret,
    },
  });
  try {
    await prisma.teamMemberEvent.create({
      data: {
        memberId: d.memberId,
        action: "demande.suivi",
        actor: "collaborateur",
        // Jamais la note : seulement le fait.
        details: { demandeId: d.id, geste: v.suivi.geste },
      },
    });
  } catch {
    // La trace manque, le geste est écrit.
  }
  if (v.suivi.geste === "joint") {
    // La notice promet l'arrêt des relances J+2 et J+7 dès qu'une suite « joint » est notée.
    try {
      await prisma.teamMemberDemande.updateMany({
        where: { id: d.id, relancesArreteesAt: null },
        data: { relancesArreteesAt: maintenant, relancesMotif: "joint" },
      });
    } catch {
      // Les relances sont aussi arrêtées par `rappelAxionIssue` ; le geste est écrit.
    }
  }
  let affectation: Affectation | null = null;
  try {
    const r = await evaluerEtAppliquerAffectation(d.id, { maintenant });
    if (r.ok) affectation = r.affectation;
  } catch {
    affectation = null;
  }
  return { ok: true, affectation };
}

/**
 * Demande SANS SIRET affectée : la personne n'a pas les coordonnées de l'entreprise, donc aucun geste ; elle peut seulement
 * indiquer le SIRET. Une ligne de suivi au geste « siret » (jamais un geste : `gesteDe` l'ignore partout) le porte ; il
 * n'est pas de confiance, la console le confirme. Aucune migration : `geste` est une chaîne libre de 12 caractères.
 */
export const GESTE_SIRET_SEUL = "siret";

export async function enregistrerSiretSeul(s: {
  demandeId: string;
  apporteurId: string;
  siret: string | null;
  maintenant?: Date;
}): Promise<ResultatGeste> {
  const maintenant = s.maintenant ?? new Date();
  if (!s.siret || !s.siret.trim()) return { ok: false, motif: "siret_manquant" };
  const c = checkSiretFormat(s.siret);
  if (!c.ok) return { ok: false, motif: "siret_invalide" };
  const d = await prisma.teamMemberDemande.findFirst({
    where: {
      id: s.demandeId,
      apporteurId: s.apporteurId,
      affectation: { in: AFFECTATIONS_SUIVIES },
      siret: null,
    },
    select: { id: true, memberId: true },
  });
  if (!d) return { ok: false, motif: "interdit" };
  const doublon = await prisma.teamMemberSuivi.findFirst({
    where: {
      demandeId: d.id,
      apporteurId: s.apporteurId,
      geste: GESTE_SIRET_SEUL,
      siret: c.value,
      gesteAt: { gte: new Date(maintenant.getTime() - FENETRE_DOUBLON_MS) },
    },
    select: { id: true },
  });
  if (doublon) return { ok: true, affectation: await affectationDe(d.id) };
  await prisma.teamMemberSuivi.create({
    data: {
      demandeId: d.id,
      memberId: d.memberId,
      apporteurId: s.apporteurId,
      geste: GESTE_SIRET_SEUL,
      gesteAt: maintenant,
      siret: c.value,
    },
  });
  try {
    await prisma.teamMemberEvent.create({
      data: {
        memberId: d.memberId,
        action: "demande.siret_saisi",
        actor: "collaborateur",
        details: { demandeId: d.id },
      },
    });
  } catch {
    // La trace manque, le SIRET est écrit.
  }
  let affectation: Affectation | null = null;
  try {
    const r = await evaluerEtAppliquerAffectation(d.id, { maintenant });
    if (r.ok) affectation = r.affectation;
  } catch {
    affectation = null;
  }
  return { ok: true, affectation };
}

/* ───────────────────────── Console ───────────────────────── */

export interface LigneSuiviConsole {
  demandeId: string;
  prenom: string | null;
  recueAt: Date;
  affectation: Affectation;
  siret: string | null;
  /** Faux : le SIRET affiché est celui que la personne a saisi, à confirmer en console. */
  siretConfirme: boolean;
  presentationId: string | null;
  /** Date d'alerte : 5 jours ouvrés après le rappel annoncé, sans suite notée. */
  alerteDepuis: Date | null;
  note: string | null;
}

export interface VueSuiviConsole {
  alertes: LigneSuiviConsole[];
  siretACompleter: LigneSuiviConsole[];
  aTrancher: LigneSuiviConsole[];
}

/** Lecture seule de la console : alertes de suite, SIRET à compléter, cas à trancher. Aucun nom de personne présentée. */
export async function lireVueSuiviConsole(maintenant: Date): Promise<VueSuiviConsole> {
  const vide: VueSuiviConsole = { alertes: [], siretACompleter: [], aTrancher: [] };
  try {
    const demandes = await prisma.teamMemberDemande.findMany({
      where: { affectation: { in: ["provisoire", "gardee", "a_trancher"] } },
      orderBy: { creeAt: "desc" },
      take: 300,
      select: {
        id: true,
        apporteurId: true,
        siret: true,
        creeAt: true,
        affectation: true,
        presentationId: true,
      },
    });
    if (demandes.length === 0) return vide;
    const gestes = await prisma.teamMemberSuivi.findMany({
      where: { demandeId: { in: demandes.map((d) => d.id) } },
      orderBy: { gesteAt: "asc" },
      select: {
        demandeId: true,
        geste: true,
        gesteAt: true,
        rappelPrevuAt: true,
        note: true,
        siret: true,
      },
      take: 3000,
    });
    const apporteurs = await prisma.apporteurReseau.findMany({
      where: {
        id: { in: [...new Set(demandes.flatMap((d) => (d.apporteurId ? [d.apporteurId] : [])))] },
      },
      select: { id: true, prenom: true },
    });
    const { decryptPii } = await import("@/lib/pii-crypto");
    const prenoms = new Map(apporteurs.map((a) => [a.id, a.prenom ? decryptPii(a.prenom) : null]));
    for (const d of demandes) {
      // Seuls les gestes DE CETTE demande : jamais ceux d'une autre personne.
      const gestesDeLaDemande = gestes.filter((g) => g.demandeId === d.id);
      const siretSaisi = [...gestesDeLaDemande].reverse().find((g) => g.siret)?.siret ?? null;
      const siens = gestesDeLaDemande.flatMap((g) => {
        const geste = gesteDe(g.geste);
        return geste
          ? [{ geste, gesteAt: g.gesteAt, rappelPrevuAt: g.rappelPrevuAt, note: g.note }]
          : [];
      });
      const a = alerteSuiviSansSuite(siens, maintenant);
      const ligne: LigneSuiviConsole = {
        demandeId: d.id,
        prenom: d.apporteurId ? (prenoms.get(d.apporteurId) ?? null) : null,
        recueAt: d.creeAt,
        affectation: d.affectation as Affectation,
        // Le SIRET que la personne a saisi est montré pour être confirmé, jamais retenu seul.
        siret: d.siret ?? siretSaisi,
        siretConfirme: d.siret !== null,
        presentationId: d.presentationId,
        alerteDepuis: a.alerte ? a.echeance : null,
        note: [...siens].reverse().find((g) => g.note)?.note ?? null,
      };
      if (a.alerte) vide.alertes.push(ligne);
      if (!d.siret && d.affectation !== "a_trancher") vide.siretACompleter.push(ligne);
      if (d.affectation === "a_trancher") vide.aTrancher.push(ligne);
    }
    return vide;
  } catch {
    return { alertes: [], siretACompleter: [], aTrancher: [] };
  }
}

/** Console : complète le SIRET d'une demande ; la réservation naît datée de la RÉCEPTION (D13 révisée). */
export async function completerSiretConsole(
  demandeId: string,
  siretBrut: string,
  parId: string,
  maintenant: Date = new Date(),
): Promise<{ ok: true; affectation: Affectation } | { ok: false; message: string }> {
  const c = checkSiretFormat(siretBrut);
  if (!c.ok) return { ok: false, message: LIBELLE_REFUS_SUIVI.siret_invalide };
  const r = await evaluerEtAppliquerAffectation(demandeId, {
    maintenant,
    siretConsole: c.value,
    parId,
  });
  return r.ok ? { ok: true, affectation: r.affectation } : { ok: false, message: r.message };
}

/**
 * Console : tranche un cas `a_trancher` en faveur de la personne (égalité d'horodatage, contrôle impossible, SIRET
 * saisi par la personne). Le SIRET doit être connu : celui de la demande, ou celui que l'administrateur confirme ici.
 */
export async function attribuerCasATrancher(
  demandeId: string,
  parId: string,
  siretBrut: string | null,
  maintenant: Date = new Date(),
): Promise<{ ok: true; affectation: Affectation } | { ok: false; message: string }> {
  let siretConsole: string | null = null;
  if (siretBrut && siretBrut.trim()) {
    const c = checkSiretFormat(siretBrut);
    if (!c.ok) return { ok: false, message: LIBELLE_REFUS_SUIVI.siret_invalide };
    siretConsole = c.value;
  }
  const d = await prisma.teamMemberDemande.findUnique({
    where: { id: demandeId },
    select: { affectation: true, siret: true },
  });
  if (!d || d.affectation !== "a_trancher")
    return { ok: false, message: "Ce cas n'est plus à trancher." };
  if (!d.siret && !siretConsole) return { ok: false, message: "Indiquez le SIRET à confirmer." };
  const r = await evaluerEtAppliquerAffectation(demandeId, {
    maintenant,
    siretConsole,
    parId,
    arbitrage: "attribuer",
  });
  return r.ok ? { ok: true, affectation: r.affectation } : { ok: false, message: r.message };
}
