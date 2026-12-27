// Calendly admin Server Actions (Sprint Notif Infra 2026-05-26 / fix P1-6
// audit 2026-05-27).
//
// Permet à l'admin de :
//  - éditer manuellement un CalendlyEvent (inviteeName/Email/Phone/startTime/
//    status/notes) après capture Embed JS partielle (limitation Calendly Free)
//  - lier manuellement un CalendlyEvent à une Submission existante
//  - créer manuellement un CalendlyEvent (rattraper les events reçus uniquement
//    par mail Calendly natif sans passer par /appel)

"use server";

import { z } from "zod";
import { revalidatePath, updateTag } from "next/cache";
import * as Sentry from "@sentry/nextjs";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { syncCalendlyEventToCrm } from "@/server/crm-sync";
import { INBOX_COUNTS_TAG } from "@/features/admin-inbox/cache-tags";
import { adminPath } from "@/lib/admin-path";
import { enrichCalendlyEvent } from "@/server/calendly/enrich";
import { isCalendlyApiConfigured } from "@/server/calendly/api";
import { besoinDuBrut, classerParNom, reponsesDuBrut } from "@/server/calendly/type-rendez-vous";
import { masqueLesCandidats, peutVoirLesAppels } from "./acces";
import { estReservationDeCandidat } from "./candidats";
import { estApporteur } from "@/lib/commercial-application/est-apporteur";
import { rechercherFichesRattachables } from "./fiches-rattachables";
import { estRendezVousApporteur } from "@/server/calendly/appel-apporteur";
import { assurerFicheApporteur } from "@/server/calendly/assurer-fiche-apporteur";

// 🔴 LA LISTE DE RÔLES A DÉMÉNAGÉ DANS `./acces.ts` (2026-08-27) — elle était
// écrite ici, et la LECTURE des mêmes fiches n'était gardée par rien. Deux
// moitiés d'un même périmètre, dont une seule existait. On la CONSOMME
// désormais, on ne la recopie pas : c'est ce qui empêche lecture et écriture de
// diverger à nouveau.
async function requireAdminWriteSession() {
  const session = await auth();
  if (!session?.user?.id) throw new Error("unauthorized");
  const role = (session.user as { role?: string }).role;
  if (!peutVoirLesAppels(role)) {
    throw new Error("forbidden");
  }
  return { userId: session.user.id, role };
}

// ============================================================
// updateCalendlyEventAction — édition inline admin
// ============================================================

const updateCalendlyEventSchema = z.object({
  id: z.string().min(1).max(64),
  inviteeName: z.string().max(255).nullable().optional(),
  inviteeEmail: z.string().email().max(255).nullable().optional(),
  inviteePhone: z.string().max(40).nullable().optional(),
  startTime: z.string().datetime().nullable().optional(),
  endTime: z.string().datetime().nullable().optional(),
  location: z.string().max(500).nullable().optional(),
  status: z.enum(["scheduled", "canceled", "completed", "no_show"]).optional(),
  notes: z.string().max(5000).nullable().optional(),
  linkedSubmissionId: z.string().uuid().nullable().optional(),
});

export type UpdateCalendlyEventState = { ok: true } | { ok: false; error: string };

export async function updateCalendlyEventAction(
  input: z.input<typeof updateCalendlyEventSchema>,
): Promise<UpdateCalendlyEventState> {
  let auteurId: string;
  let role: string | undefined;
  try {
    ({ userId: auteurId, role } = await requireAdminWriteSession());
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "unauthorized" };
  }
  const parsed = updateCalendlyEventSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Champs invalides" };
  }
  const { id, startTime, endTime, ...rest } = parsed.data;
  // Sans la rubrique apporteurs : ni toucher au créneau d'un candidat, ni rattacher sa fiche.
  if (masqueLesCandidats(role)) {
    if (await estReservationDeCandidat(id)) return { ok: false, error: "forbidden" };
    if (rest.linkedSubmissionId) {
      const fiche = await prisma.submission.findUnique({
        where: { id: rest.linkedSubmissionId },
        select: { details: true },
      });
      if (estApporteur(fiche?.details)) return { ok: false, error: "forbidden" };
    }
  }

  const data: Record<string, unknown> = { ...rest };
  // Détacher à la main laisse une marque : aucun rattrapage automatique ne le re-rattache
  // (PLAN-FICHE-MANQUANTE, fait 5). Re-rattacher à la main la retire.
  if (rest.linkedSubmissionId !== undefined) {
    const avant = await prisma.calendlyEvent
      .findUnique({ where: { id }, select: { linkedSubmissionId: true, rawPayload: true } })
      .catch(() => null);
    if (avant) {
      const brut =
        avant.rawPayload && typeof avant.rawPayload === "object" && !Array.isArray(avant.rawPayload)
          ? { ...(avant.rawPayload as Record<string, unknown>) }
          : {};
      if (rest.linkedSubmissionId === null && avant.linkedSubmissionId) {
        brut["_detacheALaMain"] = { par: auteurId, le: new Date().toISOString() };
        data.rawPayload = brut;
      } else if (rest.linkedSubmissionId && "_detacheALaMain" in brut) {
        delete brut["_detacheALaMain"];
        data.rawPayload = brut;
      }
    }
  }
  if (startTime !== undefined) data.startTime = startTime ? new Date(startTime) : null;
  if (endTime !== undefined) data.endTime = endTime ? new Date(endTime) : null;

  try {
    // L'état AVANT sert de garde : la synchro CRM ne doit partir que sur un
    // VRAI changement de statut, pas à chaque édition d'un champ quelconque
    // (chaque émission porte un event_id neuf — sans cette garde, rééditer
    // les notes dupliquerait l'événement dans la timeline CRM).
    const before = parsed.data.status
      ? await prisma.calendlyEvent.findUnique({ where: { id }, select: { status: true } })
      : null;

    const updated = await prisma.calendlyEvent.update({ where: { id }, data });

    // Synchro CRM (lot L2) — l'issue d'un RDV est une interaction de la
    // timeline : honoré (completed), non honoré (no_show), annulé (canceled).
    // « scheduled » n'émet rien : la prise du RDV a déjà été émise à la
    // capture. Sans adresse d'invité, pas de clé de personne → rien.
    const kindByStatus = {
      completed: "completed",
      no_show: "no_show",
      canceled: "canceled",
    } as const;
    const newStatus = parsed.data.status;
    if (
      newStatus &&
      newStatus !== before?.status &&
      newStatus in kindByStatus &&
      updated.inviteeEmail
    ) {
      await syncCalendlyEventToCrm({
        kind: kindByStatus[newStatus as keyof typeof kindByStatus],
        subjectRef: `site:calendly_event:${id}`,
        sourceSlug: "calendly",
        ...(updated.startTime ? { occurredAt: updated.startTime } : {}),
        person: {
          email: updated.inviteeEmail,
          fullName: updated.inviteeName ?? null,
          phone: updated.inviteePhone ?? null,
        },
        payload: {
          eventTypeName: updated.eventTypeName,
          typeRendezVous: updated.typeRendezVous ?? classerParNom(updated.eventTypeName),
          besoin: besoinDuBrut(updated.rawPayload),
          reponses: reponsesDuBrut(updated.rawPayload),
          source: "admin_status_change",
        },
      });
    }

    revalidatePath(adminPath("fr", "contacts/appels"));
    revalidatePath(adminPath("fr", `contacts/appels/${id}`));
    // Le badge « à traiter » de la sidebar doit tomber tout de suite, pas
    // dans 30 s : sinon le chiffre paraît faux juste après l'action.
    updateTag(INBOX_COUNTS_TAG);
    return { ok: true };
  } catch (e) {
    Sentry.captureException(e);
    return { ok: false, error: "db_failed" };
  }
}

// ============================================================
// createManualCalendlyEventAction — rattrapage manuel d'un RDV
// ============================================================

const createManualSchema = z.object({
  eventTypeName: z.string().min(1).max(255),
  eventTypeSlug: z.string().min(1).max(100),
  inviteeName: z.string().max(255).optional(),
  inviteeEmail: z.string().email().max(255).optional(),
  inviteePhone: z.string().max(40).optional(),
  startTime: z.string().datetime().optional(),
  endTime: z.string().datetime().optional(),
  location: z.string().max(500).optional(),
  notes: z.string().max(5000).optional(),
});

export type CreateManualCalendlyEventState =
  { ok: true; eventId: string } | { ok: false; error: string };

export async function createManualCalendlyEventAction(
  input: z.input<typeof createManualSchema>,
): Promise<CreateManualCalendlyEventState> {
  let auteur: { userId: string; role: string | undefined };
  try {
    auteur = await requireAdminWriteSession();
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "unauthorized" };
  }
  const parsed = createManualSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Champs invalides" };
  }
  const data = parsed.data;
  // Une saisie manuelle ne porte pas d'URI de type : classement par le nom.
  const typeRendezVous = classerParNom(data.eventTypeName);
  // Sans la rubrique apporteurs : un échange apporteur saisi à la main créerait une fiche de
  // candidat, puis un créneau illisible pour son auteur. Refus avant toute écriture.
  if (
    masqueLesCandidats(auteur.role) &&
    estRendezVousApporteur({ eventTypeName: data.eventTypeName, typeRendezVous })
  ) {
    return { ok: false, error: "forbidden" };
  }

  try {
    const event = await prisma.calendlyEvent.create({
      data: {
        eventTypeName: data.eventTypeName,
        eventTypeSlug: data.eventTypeSlug,
        status: "scheduled",
        source: "manual_import",
        typeRendezVous,
        ...(data.inviteeName ? { inviteeName: data.inviteeName } : {}),
        ...(data.inviteeEmail ? { inviteeEmail: data.inviteeEmail } : {}),
        ...(data.inviteePhone ? { inviteePhone: data.inviteePhone } : {}),
        ...(data.startTime ? { startTime: new Date(data.startTime) } : {}),
        ...(data.endTime ? { endTime: new Date(data.endTime) } : {}),
        ...(data.location ? { location: data.location } : {}),
        ...(data.notes ? { notes: data.notes } : {}),
        rawPayload: { _manual: true, _source: "admin-ui" },
      },
      select: { id: true },
    });
    // Synchro CRM (lot L2) — une saisie manuelle est un rendez-vous comme un
    // autre : le CRM n'a pas à savoir par quelle porte il est entré.
    if (data.inviteeEmail) {
      await syncCalendlyEventToCrm({
        kind: "booked",
        subjectRef: `site:calendly_event:${event.id}`,
        sourceSlug: "calendly",
        ...(data.startTime ? { occurredAt: new Date(data.startTime) } : {}),
        person: {
          email: data.inviteeEmail,
          fullName: data.inviteeName ?? null,
          phone: data.inviteePhone ?? null,
        },
        payload: {
          eventTypeName: data.eventTypeName,
          typeRendezVous,
          besoin: null,
          source: "manual_import",
        },
      });
    }

    // Échange apporteur saisi à la main : la fiche candidat est rattachée ou créée (l'adresse saisie par
    // l'admin vaut confirmation). Best-effort : un échec ne fait jamais échouer la création du RDV.
    if (
      data.inviteeEmail &&
      estRendezVousApporteur({ eventTypeName: data.eventTypeName, typeRendezVous })
    ) {
      try {
        await assurerFicheApporteur(event.id, {
          source: "console",
          auteur: { adminUserId: auteur.userId, libelle: auteur.userId },
          adresseSaisieParAdmin: true,
        });
      } catch (e) {
        Sentry.captureException(e, {
          tags: { action: "createManualCalendlyEvent", step: "assurer-fiche" },
        });
      }
    }

    revalidatePath(adminPath("fr", "contacts/appels"));
    return { ok: true, eventId: event.id };
  } catch (e) {
    Sentry.captureException(e);
    return { ok: false, error: "db_failed" };
  }
}

// ============================================================
// enrichCalendlyEventAction — récupération des données côté Calendly
// ============================================================
//
// Rattrapage manuel pour les réservations captées AVANT la pose du token, ou
// re-synchro après une annulation faite côté Calendly. Le travail réel est
// dans `src/server/calendly/enrich.ts` ; ici on ne fait qu'authentifier,
// traduire les motifs d'échec en français et revalider les pages.

const enrichSchema = z.object({ id: z.string().min(1).max(64) });

export type EnrichCalendlyEventState = { ok: true; message: string } | { ok: false; error: string };

/** Motifs techniques → phrases actionnables (l'admin n'a pas à lire le code). */
const ENRICH_ERROR_LABELS: Record<string, string> = {
  not_configured:
    "Aucun jeton Calendly configuré. Ajoutez la variable CALENDLY_API_TOKEN pour activer la récupération automatique.",
  no_invitee_uri:
    "Cette réservation ne porte pas d'identifiant Calendly : elle a été saisie à la main, ou captée avant la mise en place du stockage des identifiants. Complétez-la manuellement.",
  bad_uri: "L'identifiant Calendly enregistré est inexploitable. Complétez la fiche manuellement.",
  forbidden:
    "Calendly a refusé le jeton (401/403) : jeton expiré, révoqué, ou plan Calendly sans accès à l'API.",
  not_found: "Calendly ne connaît plus cette réservation (supprimée de leur côté).",
  http_error: "Calendly a renvoyé une erreur. Réessayez dans quelques minutes.",
  network_error: "Calendly est injoignable (délai dépassé). Réessayez dans quelques minutes.",
  not_found_local: "Réservation introuvable.",
  db_read_failed: "Lecture en base impossible.",
  db_write_failed: "Écriture en base impossible.",
};

export async function enrichCalendlyEventAction(
  input: z.input<typeof enrichSchema>,
): Promise<EnrichCalendlyEventState> {
  let role: string | undefined;
  try {
    ({ role } = await requireAdminWriteSession());
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "unauthorized" };
  }
  const parsed = enrichSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Identifiant invalide" };
  if (masqueLesCandidats(role) && (await estReservationDeCandidat(parsed.data.id))) {
    return { ok: false, error: "forbidden" };
  }

  if (!isCalendlyApiConfigured()) {
    return { ok: false, error: ENRICH_ERROR_LABELS["not_configured"] as string };
  }

  const res = await enrichCalendlyEvent(parsed.data.id, { notifier: "apres-reponse" });
  if (!res.ok) {
    return { ok: false, error: ENRICH_ERROR_LABELS[res.reason] ?? `Échec (${res.reason})` };
  }

  revalidatePath(adminPath("fr", "contacts/appels"));
  revalidatePath(adminPath("fr", `contacts/appels/${parsed.data.id}`));
  // Le badge « à traiter » de la sidebar doit tomber tout de suite, pas
  // dans 30 s : sinon le chiffre paraît faux juste après l'action.
  updateTag(INBOX_COUNTS_TAG);

  // Zéro champ mis à jour n'est pas un échec : c'est le cas normal quand la
  // fiche est déjà complète. Le dire explicitement évite de relancer en boucle.
  return {
    ok: true,
    message:
      res.updatedFields.length === 0
        ? "Aucun champ à mettre à jour : la fiche est déjà à jour."
        : `${res.updatedFields.length} champ(s) mis à jour : ${res.updatedFields.join(", ")}.`,
  };
}

// ============================================================
// Rattacher un échange apporteur : recherche libre + création (2026-10-07)
// ============================================================
//
// Cas « Krafft » : un échange réservé sous un nom d'un seul mot, avec une autre
// adresse que la candidature. Le sélecteur ne retrouvait pas la fiche, et la
// création automatique (#1346) s'abstient sur un nom d'un seul mot : Will restait
// bloqué sur « Rattache-le d'abord ». Deux gestes, tous deux SANS e-mail.

const rechercheSchema = z.object({
  id: z.string().min(1).max(64),
  q: z.string().trim().min(2).max(120),
});

export type RechercheFichesState =
  | { ok: true; fiches: Array<{ id: string; libelle: string; intitule: string }> }
  | { ok: false; error: string };

export async function rechercherFichesRattachablesAction(
  input: z.input<typeof rechercheSchema>,
): Promise<RechercheFichesState> {
  let role: string | undefined;
  try {
    ({ role } = await requireAdminWriteSession());
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "unauthorized" };
  }
  const parsed = rechercheSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Tapez au moins deux lettres." };
  try {
    const rdv = await prisma.calendlyEvent.findUnique({
      where: { id: parsed.data.id },
      select: { eventTypeName: true, typeRendezVous: true },
    });
    if (!rdv) return { ok: false, error: "Rendez-vous introuvable." };
    const fiches = await rechercherFichesRattachables(
      parsed.data.q,
      estRendezVousApporteur({
        eventTypeName: rdv.eventTypeName,
        typeRendezVous: rdv.typeRendezVous,
      }),
      !masqueLesCandidats(role),
    );
    return {
      ok: true,
      fiches: fiches.map((f) => ({ id: f.id, libelle: f.libelle, intitule: f.intitule })),
    };
  } catch (err) {
    Sentry.captureException(err, { tags: { action: "rechercherFichesRattachables" } });
    return { ok: false, error: "La recherche a échoué. Réessayez dans un instant." };
  }
}

const creationSchema = z.object({ id: z.string().min(1).max(64) });

export type CreationFicheState =
  | { ok: true; message: string; submissionId: string }
  | { ok: false; error: string; submissionId?: string };

export async function creerFicheDepuisRendezVousAction(
  input: z.input<typeof creationSchema>,
): Promise<CreationFicheState> {
  let qui: { userId: string; role: string | undefined };
  try {
    qui = await requireAdminWriteSession();
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "unauthorized" };
  }
  // Ce geste ne crée que des fiches de candidats apporteurs.
  if (masqueLesCandidats(qui.role)) return { ok: false, error: "forbidden" };
  const parsed = creationSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Identifiant invalide" };
  try {
    const rdv = await prisma.calendlyEvent.findUnique({
      where: { id: parsed.data.id },
      select: {
        id: true,
        eventTypeName: true,
        typeRendezVous: true,
        linkedSubmissionId: true,
        linkedJobApplicationId: true,
        inviteeName: true,
        inviteePhone: true,
        rawPayload: true,
      },
    });
    if (!rdv) return { ok: false, error: "Rendez-vous introuvable." };
    if (
      !estRendezVousApporteur({
        eventTypeName: rdv.eventTypeName,
        typeRendezVous: rdv.typeRendezVous,
      })
    ) {
      return { ok: false, error: "Ce rendez-vous n'est pas un échange apporteur." };
    }
    if (rdv.linkedSubmissionId || rdv.linkedJobApplicationId) {
      return { ok: false, error: "Ce rendez-vous est déjà rattaché à une fiche." };
    }
    // 🔴 Seule l'adresse CONFIRMÉE par l'API Calendly crée une fiche : relue à l'API si la charge brute
    // ne la porte pas encore (`relireCalendly`).
    const issue = await assurerFicheApporteur(rdv.id, {
      source: "console",
      auteur: { adminUserId: qui.userId, libelle: qui.userId },
      relireCalendly: true,
      forcerSiHomonymes: true,
    });
    revalidatePath(adminPath("fr", `contacts/appels/${rdv.id}`));
    revalidatePath(adminPath("fr", "contacts/commercial"));
    updateTag(INBOX_COUNTS_TAG);
    if (issue.etat === "cree") {
      return {
        ok: true,
        submissionId: issue.submissionId,
        message: "Fiche apporteur créée et rattachée à ce rendez-vous. Aucun e-mail n'est parti.",
      };
    }
    if (issue.etat === "rattache") {
      return {
        ok: true,
        submissionId: issue.submissionId,
        message:
          "Une fiche apporteur existait déjà : le rendez-vous y est rattaché. Aucun e-mail n'est parti.",
      };
    }
    if (issue.etat === "deja_rattache") {
      return { ok: false, error: "Ce rendez-vous est déjà rattaché à une fiche." };
    }
    if (issue.etat === "ignore") {
      if (issue.motif === "annule")
        return { ok: false, error: "Ce rendez-vous est annulé : aucune fiche créée." };
      if (issue.motif === "rattache_entre_temps") {
        return {
          ok: false,
          error: "Le rendez-vous a été rattaché entre-temps : rechargez la page.",
        };
      }
      if (issue.motif === "adresse_non_confirmee") {
        return {
          ok: false,
          error:
            "L'adresse n'est pas encore confirmée par Calendly : cliquez « Enrichir depuis Calendly », puis réessayez.",
        };
      }
      if (issue.motif === "fiche_suspecte_a_verifier") {
        return {
          ok: false,
          error:
            "Une fiche suspecte (robot) existe à cette adresse : choisissez la bonne fiche dans la liste et enregistrez.",
        };
      }
    }
    return { ok: false, error: "Aucune fiche créée : adresse inutilisable." };
  } catch (err) {
    Sentry.captureException(err, { tags: { action: "creerFicheDepuisRendezVous" } });
    return { ok: false, error: "La création a échoué. Réessayez dans un instant." };
  }
}
