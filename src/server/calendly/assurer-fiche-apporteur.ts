// `assurerFicheApporteur` : TOUT rendez-vous apporteur a sa fiche candidat (2026-12-07).
// Plan : `axion-plans-prive/contrat-apporteurs/PLAN-FICHE-MANQUANTE.md` § 2 et § 3.
//
// ── Le défaut que ce module ferme ─────────────────────────────────────────
// Des RDV apporteur « Retenu » (ANDELE, Emmanuel) n'apparaissaient pas dans « À envoyer » : leur
// RDV n'avait aucune fiche (nom en un mot ⇒ `nom_a_verifier`, RDV passé en `completed` ⇒ jamais
// rattrapé, adresse jamais confirmée ⇒ ligne ignorée pour toujours). Cinq voies décidaient chacune
// à sa façon de créer ou de rattacher. Il n'y en a plus qu'une.
//
// ── Les règles (la première qui tranche gagne) ────────────────────────────
// 1-3. Ligne lue ; déjà rattachée = jamais d'écrasement ; seuls les RDV apporteur non annulés,
//      non effacés (RGPD), non détachés à la main.
// 4.   🔴 SEULE L'ADRESSE CONFIRMÉE PAR L'API CALENDLY décide (charge brute, ou relecture de l'invité).
//      La colonne `invitee_email` n'est jamais une preuve (la route publique de capture l'écrit),
//      sauf saisie par un admin (`adresseSaisieParAdmin`).
// 5-9. Verrou par empreinte (même clé que l'ancien module), puis : fiche(s) à l'adresse → la plus
//      récente non supprimée ; sinon fiche au nom (adresse relais Indeed) ; sinon CRÉATION — même
//      pour un nom en un mot : la garde anti-doublon est l'adresse, sous verrou. Le lien est posé
//      DANS la même transaction : un lien pris entre-temps annule la création.
// 🔴 AUCUN E-MAIL : la fiche créée n'a ni `creationAutomatique`, ni bloc `vsl`, ni source « dossier
//    complet » ; aucun balayage d'invitation ou de rappel ne la reprend. Rien n'est supprimé ni fusionné.
//
// Aucune dépendance Next (`server-only`, `next/*`, `@sentry/nextjs`) : atteint par le worker.

import { prisma } from "@/lib/prisma";
import { hashEmailForLookup } from "@/lib/security/email-hash";
import { ERASED_PLACEHOLDER } from "@/lib/rgpd-erase";
import { capturerException } from "@/lib/observability/sentry-capture";
import { estApporteur, FILTRE_APPORTEUR_PRISMA } from "@/lib/commercial-application/est-apporteur";
import { motsDuNom } from "@/lib/calendly/nom-fiche";
import { SEULS_APPELS_APPORTEUR, estRendezVousApporteur } from "./appel-apporteur";
import { dateDeReservation, reservationBloquee } from "./emails-bloques";
import { fetchCalendlyInvitee } from "./api";
import {
  adresseConfirmee,
  champConfirme,
  creerFicheApporteurDansTx,
  nomConfirme,
} from "./fiche-rendez-vous-apporteur";
import {
  chargerFichesPourNomsAvecPlafond,
  fichesAuNomDans,
  type FichePourNom,
} from "./rattachement-apporteur";

export type SourceAssurer = "enrichissement" | "rattrapage" | "console" | "issue";

export interface OptionsAssurer {
  readonly source: SourceAssurer;
  /** Admin auteur (console) ; null = automatique. Va dans `activity_logs`. */
  readonly auteur?: { readonly adminUserId: string; readonly libelle: string } | null;
  /** Coordonnées que l'appelant vient de lire À L'API Calendly : prioritaires. */
  readonly confirme?: {
    readonly email: string;
    readonly nom: string | null;
    readonly telephone: string | null;
    readonly reponses: string | null;
  };
  /** Relire l'invité à l'API si `raw_payload.invitee.email` manque (borné par l'appelant). */
  readonly relireCalendly?: boolean;
  /** Admin qui a saisi la ligne : l'adresse de la COLONNE vaut confirmation humaine. */
  readonly adresseSaisieParAdmin?: boolean;
  /** Console : un humain a regardé ; homonymes au nom ⇒ créer quand même. */
  readonly forcerSiHomonymes?: boolean;
  /** false = rattacher seulement, jamais créer (aperçu). Défaut true. */
  readonly creer?: boolean;
  /** Décide sans rien écrire (aperçu, mode essai du rattrapage). */
  readonly essai?: boolean;
  /** Fiches apporteur déjà chargées (rattrapage par lot). */
  readonly fichesPourNoms?: readonly FichePourNom[];
  /**
   * La liste `fichesPourNoms` a touché son plafond de lecture (tronquée) : une fiche UNIQUE au nom n'y
   * prouve plus l'unicité (un homonyme peut être au-delà) ⇒ « à vérifier », sauf `forcerSiHomonymes`.
   * Garde reprise de l'ancien rattrapage (« plafond atteint : ambigu »), audit PR 3285.
   */
  readonly plafondNomsAtteint?: boolean;
  /** Date de la réservation (`invitee.created_at`) ; à défaut, la capture de la ligne. Filet « adresse interdite ». */
  readonly reserveLe?: Date | null;
}

export type MotifIgnore =
  | "introuvable"
  | "pas_apporteur"
  | "annule"
  | "efface_rgpd"
  | "lie_a_une_candidature"
  | "detache_a_la_main"
  | "adresse_non_confirmee"
  | "homonymes_a_verifier"
  | "fiche_suspecte_a_verifier"
  | "rattache_entre_temps";

export type IssueAssurer =
  | { etat: "deja_rattache"; submissionId: string }
  | { etat: "rattache"; submissionId: string; critere: "email" | "nom" }
  | { etat: "cree"; submissionId: string }
  | { etat: "sans_fiche" }
  | { etat: "ignore"; motif: MotifIgnore };

/** `submissionId` d'une création simulée (mode essai). */
export const A_CREER = "(a-creer)";

const SELECT_LIGNE = {
  id: true,
  status: true,
  eventTypeName: true,
  typeRendezVous: true,
  linkedSubmissionId: true,
  linkedJobApplicationId: true,
  inviteeName: true,
  inviteeEmail: true,
  inviteePhone: true,
  inviteeUri: true,
  eventUri: true,
  rawPayload: true,
  capturedAt: true,
} as const;

interface Preparation {
  readonly eventId: string;
  readonly email: string;
  readonly empreinte: string;
  readonly nom: string | null;
  readonly telephone: string | null;
  readonly reponses: string | null;
}

type Decision =
  | { genre: "rattache"; submissionId: string; critere: "email" | "nom" }
  | { genre: "cree" }
  | { genre: "sans_fiche" }
  | { genre: "ignore"; motif: MotifIgnore };

/** Lecteur commun à la base et à la transaction : seule la recherche de fiches y passe. */
interface LecteurFiches {
  submission: {
    findMany: (args: {
      where: Record<string, unknown>;
      orderBy: Record<string, string>;
      select: { id: true; details: true };
    }) => Promise<Array<{ id: string; details: unknown }>>;
  };
}

class RattacheEntreTemps extends Error {}

/**
 * Ce que la charge brute CONFIRME. 🔴 La route publique de capture écrit la charge fournie par
 * l'appelant (`invitee.email` compris) et y pose `_ipHash` ; seul l'enrichissement par l'API la remplace
 * et la date (`_refreshedAt`). Une charge capturée mais jamais rafraîchie ne prouve donc RIEN.
 */
export function chargeBruteVerifiee(rawPayload: unknown): boolean {
  if (!rawPayload || typeof rawPayload !== "object" || Array.isArray(rawPayload)) return false;
  const brut = rawPayload as Record<string, unknown>;
  return brut["_ipHash"] === undefined || brut["_refreshedAt"] !== undefined;
}

/** L'adresse que la charge brute confirme (voir `chargeBruteVerifiee`), ou `null`. */
export function adresseDeLaChargeBrute(rawPayload: unknown): string | null {
  return chargeBruteVerifiee(rawPayload) ? adresseConfirmee(rawPayload) : null;
}

const normaliser = (v: string): string => v.trim().toLowerCase();

const estSuspect = (details: unknown): boolean =>
  (details as { vsl?: { suspect?: unknown } } | null)?.vsl?.suspect === true;

/** Étapes 1 à 4 : la ligne, ses gardes, l'adresse. Aucune écriture. */
async function preparer(
  eventId: string,
  options: OptionsAssurer,
): Promise<{ ignore: IssueAssurer } | { prepare: Preparation }> {
  const ligne = await prisma.calendlyEvent.findUnique({
    where: { id: eventId },
    select: SELECT_LIGNE,
  });
  if (!ligne) return { ignore: { etat: "ignore", motif: "introuvable" } };
  if (ligne.linkedSubmissionId) {
    return { ignore: { etat: "deja_rattache", submissionId: ligne.linkedSubmissionId } };
  }
  if (ligne.linkedJobApplicationId) {
    return { ignore: { etat: "ignore", motif: "lie_a_une_candidature" } };
  }
  if (!estRendezVousApporteur(ligne)) return { ignore: { etat: "ignore", motif: "pas_apporteur" } };
  if (ligne.status === "canceled") return { ignore: { etat: "ignore", motif: "annule" } };
  if (ligne.inviteeName === ERASED_PLACEHOLDER) {
    return { ignore: { etat: "ignore", motif: "efface_rgpd" } };
  }
  const brut = ligne.rawPayload as Record<string, unknown> | null;
  if (brut && typeof brut === "object" && brut["_detacheALaMain"] && options.source !== "console") {
    return { ignore: { etat: "ignore", motif: "detache_a_la_main" } };
  }

  // 4. L'adresse : jamais la colonne, sauf saisie par un admin.
  const verifiee = chargeBruteVerifiee(ligne.rawPayload);
  let email = options.confirme?.email ?? adresseDeLaChargeBrute(ligne.rawPayload);
  // Prénom + nom séparés (types à deux champs), sinon `name` : `nomConfirme` (audit PR 3285).
  let nom = options.confirme?.nom ?? (verifiee ? nomConfirme(ligne.rawPayload) : null);
  let telephone =
    options.confirme?.telephone ??
    (verifiee ? champConfirme(ligne.rawPayload, "text_reminder_number") : null);
  if (!email && options.relireCalendly) {
    const lu = await fetchCalendlyInvitee(ligne.inviteeUri, ligne.eventUri);
    if (lu.ok) {
      if (lu.data.calendlyStatus === "canceled") {
        return { ignore: { etat: "ignore", motif: "annule" } };
      }
      email = lu.data.inviteeEmail ?? null;
      nom = nom ?? lu.data.inviteeName ?? null;
      telephone = telephone ?? lu.data.inviteePhone ?? null;
    }
  }
  if (!email && options.adresseSaisieParAdmin) {
    email = ligne.inviteeEmail ?? null;
    nom = nom ?? ligne.inviteeName ?? null;
    telephone = telephone ?? ligne.inviteePhone ?? null;
  }
  email = email ? normaliser(email) : null;
  const empreinte = email ? hashEmailForLookup(email) : null;
  if (!email || !empreinte) return { ignore: { etat: "ignore", motif: "adresse_non_confirmee" } };
  // Filet : jamais de fiche pour une réservation bloquée (adresse interdite, réservation postérieure
  // à l'interdiction). Erreur de lecture : on laisse passer.
  const creeLe = (brut?.["invitee"] as Record<string, unknown> | null | undefined)?.["created_at"];
  const reserveLe = options.reserveLe ?? dateDeReservation(creeLe, ligne.capturedAt);
  if (await reservationBloquee({ email, reserveLe })) {
    return { ignore: { etat: "ignore", motif: "annule" } };
  }
  return {
    prepare: {
      eventId,
      email,
      empreinte,
      nom,
      telephone,
      reponses: options.confirme?.reponses ?? null,
    },
  };
}

/** Étapes 6 à 8 : quelle fiche, ou création. Lecture seule. */
async function choisir(
  lecteur: LecteurFiches,
  p: Preparation,
  options: OptionsAssurer,
): Promise<Decision> {
  const lignes = await lecteur.submission.findMany({
    where: { contactEmailHash: p.empreinte, deletedAt: null, ...FILTRE_APPORTEUR_PRISMA },
    orderBy: { submittedAt: "desc" },
    select: { id: true, details: true },
  });
  const fiches = lignes.filter((l) => estApporteur(l.details));
  const saine = fiches.find((l) => !estSuspect(l.details));
  if (saine) return { genre: "rattache", submissionId: saine.id, critere: "email" };
  if (fiches.length > 0) return { genre: "ignore", motif: "fiche_suspecte_a_verifier" };

  // Aucune fiche à l'adresse : le nom (adresse relais Indeed). Nom en un mot : on saute.
  if (motsDuNom(p.nom).length > 0) {
    let liste = options.fichesPourNoms;
    let tronquee = options.plafondNomsAtteint === true;
    if (!liste) {
      const lu = await chargerFichesPourNomsAvecPlafond();
      liste = lu.fiches;
      tronquee = lu.plafondAtteint;
    }
    const auNom = fichesAuNomDans(liste, p.nom);
    // Liste tronquée : une fiche unique au nom ne prouve pas l'unicité (homonyme possible au-delà).
    const ambigu = auNom.length > 1 || (auNom.length === 1 && tronquee);
    if (ambigu && !options.forcerSiHomonymes) {
      return { genre: "ignore", motif: "homonymes_a_verifier" };
    }
    if (auNom.length === 1 && !tronquee) {
      return { genre: "rattache", submissionId: auNom[0]!, critere: "nom" };
    }
  }
  return options.creer === false ? { genre: "sans_fiche" } : { genre: "cree" };
}

/**
 * Garantit la fiche d'un RDV apporteur : la trouve, la crée, et y rattache le RDV.
 * Idempotent. Peut lever (base injoignable) : l'appelant l'enveloppe.
 */
export async function assurerFicheApporteur(
  eventId: string,
  options: OptionsAssurer,
): Promise<IssueAssurer> {
  const prep = await preparer(eventId, options);
  if ("ignore" in prep) return prep.ignore;
  const p = prep.prepare;

  if (options.essai) {
    const d = await choisir(prisma as unknown as LecteurFiches, p, options);
    if (d.genre === "ignore") return { etat: "ignore", motif: d.motif };
    if (d.genre === "sans_fiche") return { etat: "sans_fiche" };
    if (d.genre === "cree") return { etat: "cree", submissionId: A_CREER };
    return { etat: "rattache", submissionId: d.submissionId, critere: d.critere };
  }

  try {
    return await prisma.$transaction(
      async (tx): Promise<IssueAssurer> => {
        // Deux passes simultanées (webhook, sondage, console) pour la même personne : la seconde
        // attend la première, puis trouve sa fiche. `$executeRaw`, pas `$queryRaw` : la fonction
        // rend `void`, que Prisma 5.22 ne sait pas désérialiser.
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`fiche-rdv:${p.empreinte}`}))`;
        const d = await choisir(tx as unknown as LecteurFiches, p, options);
        if (d.genre === "ignore") return { etat: "ignore", motif: d.motif };
        if (d.genre === "sans_fiche") return { etat: "sans_fiche" };

        let cible: string;
        let critere: "email" | "nom" | "creation";
        if (d.genre === "cree") {
          const fiche = await creerFicheApporteurDansTx(tx, {
            eventId,
            email: p.email,
            empreinte: p.empreinte,
            nom: p.nom,
            telephone: p.telephone,
            reponses: p.reponses,
            nomAVerifier: motsDuNom(p.nom).length === 0,
            saisiPar: options.source === "console" ? "console" : "automatique",
          });
          cible = fiche.id;
          critere = "creation";
        } else {
          cible = d.submissionId;
          critere = d.critere;
        }

        // Le RDV n'est rattaché qu'à une ligne libre : un lien posé à la main gagne. Dans la même
        // transaction : si le lien est pris, la fiche juste créée n'existe pas.
        const { count } = await tx.calendlyEvent.updateMany({
          where: { id: eventId, linkedSubmissionId: null, linkedJobApplicationId: null },
          data: { linkedSubmissionId: cible },
        });
        if (count === 0) throw new RattacheEntreTemps();

        await tx.activityLog.create({
          data: {
            adminUserId: options.auteur?.adminUserId ?? null,
            action: "rendez_vous.fiche_assuree",
            targetType: "submission",
            targetId: cible,
            changes: {
              calendlyEventId: eventId,
              critere,
              source: options.source,
              auteur: options.auteur?.libelle ?? "automatique",
            },
          },
        });
        return critere === "creation"
          ? { etat: "cree", submissionId: cible }
          : { etat: "rattache", submissionId: cible, critere };
      },
      { timeout: 15_000 },
    );
  } catch (e) {
    if (e instanceof RattacheEntreTemps) return { etat: "ignore", motif: "rattache_entre_temps" };
    throw e;
  }
}

// ── Rattrapage ──────────────────────────────────────────────────────────────

/** Rendez-vous examinés par passage de la tâche `refresh` (toutes les 10 min). */
export const LOT_RATTRAPAGE_PAR_PASSAGE = 100;
/** Relectures de l'API Calendly par passage : le quota (60 req/min) est partagé avec `discover`. */
export const RELECTURES_API_MAX = 5;

export interface LigneRattrapage {
  eventId: string;
  decision: "cree" | "rattache" | "ignore";
  motif?: string;
  submissionId?: string;
  retenu: boolean;
}

export interface BilanRattraperFiches {
  examines: number;
  crees: number;
  rattaches: number;
  dejaRattaches: number;
  ignores: Partial<Record<MotifIgnore, number>>;
  erreurs: number;
  /** En essai seulement. Ni nom ni adresse. */
  lignes?: LigneRattrapage[];
}

/**
 * Rattrape les RDV apporteur sans fiche : tous les statuts sauf annulé (un retenu est
 * typiquement « honoré »), retenus d'abord, relectures API bornées. Ne lève jamais.
 * Écriture non destructive : `submissions.create` et `linked_submission_id` NULL → id.
 */
export async function rattraperFichesApporteur(
  options: { essai?: boolean; lot?: number; relecturesApiMax?: number } = {},
): Promise<BilanRattraperFiches> {
  const essai = options.essai === true;
  const bilan: BilanRattraperFiches = {
    examines: 0,
    crees: 0,
    rattaches: 0,
    dejaRattaches: 0,
    ignores: {},
    erreurs: 0,
    ...(essai ? { lignes: [] } : {}),
  };
  try {
    const candidats = await prisma.calendlyEvent.findMany({
      where: {
        status: { not: "canceled" },
        linkedSubmissionId: null,
        linkedJobApplicationId: null,
        // `OR [null, différent]` et non `NOT` : le `NOT` écarte aussi les noms NULL (cf. `refresh.ts`).
        AND: [
          { OR: [{ inviteeName: null }, { inviteeName: { not: ERASED_PLACEHOLDER } }] },
          SEULS_APPELS_APPORTEUR,
        ],
      },
      orderBy: [{ capturedAt: "desc" }],
      take: options.lot ?? LOT_RATTRAPAGE_PAR_PASSAGE,
      select: {
        id: true,
        eventTypeName: true,
        typeRendezVous: true,
        rawPayload: true,
        suivi: { select: { decision: true } },
      },
    });
    const lignes = candidats
      .filter((l) => estRendezVousApporteur(l))
      .map((l) => ({ ...l, retenu: l.suivi?.decision === "retenu" }))
      .sort((a, b) => Number(b.retenu) - Number(a.retenu));

    let fichesPourNoms: { fiches: FichePourNom[]; plafondAtteint: boolean } | null = null;
    let relectures = 0;
    const relecturesMax = options.relecturesApiMax ?? RELECTURES_API_MAX;
    for (const l of lignes) {
      bilan.examines += 1;
      try {
        // La relecture de l'API ne sert que sans adresse confirmée, et reste bornée.
        const relire = !adresseDeLaChargeBrute(l.rawPayload) && relectures < relecturesMax;
        if (relire) relectures += 1;
        fichesPourNoms ??= await chargerFichesPourNomsAvecPlafond();
        const r = await assurerFicheApporteur(l.id, {
          source: "rattrapage",
          essai,
          relireCalendly: relire,
          fichesPourNoms: fichesPourNoms.fiches,
          plafondNomsAtteint: fichesPourNoms.plafondAtteint,
        });
        const decision: LigneRattrapage["decision"] =
          r.etat === "cree" ? "cree" : r.etat === "rattache" ? "rattache" : "ignore";
        if (r.etat === "cree") bilan.crees += 1;
        else if (r.etat === "rattache") bilan.rattaches += 1;
        else if (r.etat === "deja_rattache") bilan.dejaRattaches += 1;
        else if (r.etat === "ignore") bilan.ignores[r.motif] = (bilan.ignores[r.motif] ?? 0) + 1;
        bilan.lignes?.push({
          eventId: l.id,
          decision,
          ...(r.etat === "ignore" ? { motif: r.motif } : {}),
          ...(r.etat === "cree" || r.etat === "rattache" ? { submissionId: r.submissionId } : {}),
          retenu: l.retenu,
        });
      } catch (e) {
        bilan.erreurs += 1;
        capturerException(e, { tags: { service: "calendly-rattrapage-fiche-apporteur" } });
      }
    }
  } catch (e) {
    bilan.erreurs += 1;
    capturerException(e, { tags: { service: "calendly-rattrapage-fiche-apporteur" } });
  }
  return bilan;
}
