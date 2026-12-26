// Réseau d'apporteurs — lot 5 de la « validation par rendez-vous » : le RAPPROCHEMENT.
//
// Quand un rendez-vous apparaît (réservation Calendly enrichie, ou rencontre créée dans la
// console), l'outil cherche les présentations « réservées » auxquelles il pourrait se rattacher et
// PROPOSE le rapprochement dans `propositions_rendez_vous_presentation`. Le dirigeant (Williams)
// retient ou écarte. Ce module N'ÉCRIT JAMAIS une validation ni une commission et n'écrit à
// personne d'autre que l'équipe (`signalerArriveeTardive`).
//
// Ne propose que si : interrupteur allumé (`APPORTEURS_VALIDATION_RDV`), présentation « réservée »
// avec une ligne de réservation ouverte, rendez-vous PRIS pendant la réservation (règle du lot 2 ;
// « pas encore tenu » n'est PAS un refus : on propose, le dirigeant attendra), et, côté Calendly,
// événement enrichi avec une adresse CONFIRMÉE par l'API (jamais la colonne, que la route publique
// peut avoir remplie).
//
// Clés : empreinte de l'e-mail (`email_exact`) ; même domaine non générique ou même fiche client
// (`meme_entreprise`) ; fiche client du même SIREN et même périmètre d'établissement
// (`meme_siren`). La réponse « Un apporteur d'affaires » à la question d'origine ne pose que
// `apporteurCite` : elle ne rapproche rien à elle seule, et son absence n'empêche rien.
//
// DATE DE PRISE (`prisAt`) : côté Calendly, `invitee.created_at` de la charge CONFIRMÉE par l'API —
// jamais `capturedAt` (création de NOTRE ligne, parfois jours après la réservation). Absente ou
// illisible : rien n'est proposé. Côté rencontre saisie à la main (clé « rencontre:… »), la seule
// date connue est celle de la SAISIE dans la console : le préfixe de la clé le dit au dirigeant.
//
// Rendez-vous ANNULÉ : proposé quand même. Le dépôt ne sait pas QUI a annulé (Calendly rend `host`
// même quand le visiteur annule depuis nos pages) et la règle veut qu'une annulation par Axion IA
// soit réputée tenue : le dirigeant tranche, le lot de validation relit statut et issue au moment de
// retenir. Exclus : absent (`no_show`), reporté (`reporte`, ou ancienne réservation d'un report).
//
// Écriture : `createMany({ skipDuplicates })` sur (presentationId, rendezVousCle) — un rejeu ne
// double rien, et une proposition écartée n'est jamais recréée (sa ligne reste). AUCUN ordre n'est
// garanti entre les lignes : l'affichage doit trier sur `presentation.recueAt` (plus ancienne
// saisie d'abord, puis départage).
//
// Candidates : on part des réservations OUVERTES (pas échues, pas validées, terme non dépassé à la
// date de prise), par pages à curseur : aucune présentation n'est écartée en silence.
//
// S'y ajoutent les présentations SANS ligne dont le contrat en vigueur à la date de prise vaut attribution par la
// réservation (`termeSansLigne`). Aucune ligne n'est créée ici : elle arrêterait la confirmation par le silence.
//
// ⚠️ L'INTERRUPTEUR EST PAR CONTENEUR : l'enrichissement tourne côté site ET côté worker/cron
// (`refresh`, `discover`). `APPORTEURS_VALIDATION_RDV=true` doit être posée sur LES DEUX.
//
// ⚠️ RGPD : aucune adresse, aucun téléphone, aucun nom dans quoi que ce soit d'écrit ou de
// journalisé ici. Seules les empreintes servent à comparer ; ce module ne journalise rien.
// ⚠️ Atteint par le WORKER : aucun `server-only`.

import { natureDuDomaine, domaineDe } from "@/lib/email/nature-adresse";
import { decryptPii } from "@/lib/pii-crypto";
import { prisma } from "@/lib/prisma";
import { hashEmailForLookup } from "@/lib/security/email-hash";

import { alerteInterne } from "./alerte-interne";
import {
  type Etablissement,
  lireEtablissements,
  memePerimetre,
  siretNet,
} from "./etablissement-presentation";
import { codeDepuisEmplacement } from "./code-reservation";
import { lireCodesReservation } from "./code-reservation-base";
import { lienReservationActif } from "./interrupteur-lien-reservation";
import { estDossierEssai } from "./dossier-essai";
import { validationParRendezVousActive } from "./interrupteur-rendez-vous";
import { reservationSuffitActive } from "./interrupteur-reservation-suffit";
import { lireReceptionsAppel } from "./reception-appel";
import {
  dateEffetAvenant,
  finDeProtectionRendezVous,
  modeDeValidation,
  rendezVousRecevable,
  RESERVATION_PROVISOIRE_JOURS,
  VERSION_REGLE_RESERVATION,
  versionAuMoins,
} from "./regle-attribution";
import { ajouterJours } from "./regles";
import { lireAvenantsEnregistres } from "./avenant/depot";
import { decisionValidationAuto } from "./validation-auto-reservation";
import { prisAuPlusTard, termeSansLigne, validerParRendezVous } from "./validation-rendez-vous";
import { lireFenetresDesVisios } from "./fenetre-page";
import {
  cleRendezVous,
  lireReservations,
  regleAvecRendezVous,
  REGLES_AVEC_RENDEZ_VOUS,
  tableAbsente,
} from "./reservation-presentation";

type Motif = "lien_declaration" | "email_exact" | "meme_entreprise" | "meme_siren";

interface FicheClient {
  siren: string | null;
  siret: string | null;
}

interface RendezVous {
  cle: string;
  prisAt: Date;
  rendezVousAt: Date | null;
  /** Empreintes des adresses du rendez-vous (jamais l'adresse elle-même hors de ce module). */
  empreintes: string[];
  /** Domaines PROFESSIONNELS (non génériques) des adresses du rendez-vous. */
  domaines: string[];
  client: FicheClient | null;
  apporteurCite: boolean;
  /** Code du lien personnel `/rdv/<code>` (`utm_term` = `decl-<code>`) par lequel le rendez-vous a été pris. */
  codeDeclaration: string | null;
  /**
   * Lot 5b : le rendez-vous n'a PAS eu lieu (absent, reporté, ancienne réservation d'un report). Écarté
   * pour la règle « tenu » ; gardé pour la règle « reservation » (la réservation suffit).
   */
  caduc: boolean;
  /** Adresse confirmée par l'API, EN MÉMOIRE seulement (validation automatique AA1) : jamais écrite ni journalisée. */
  adresse: string | null;
}

interface Rapprochement {
  presentationId: string;
  rendezVousCle: string;
  motif: Motif;
  apporteurCite: boolean;
  prisAt: Date;
  rendezVousAt: Date | null;
  recueAt: Date;
  /** Lot 5b (AA1) : la réservation valide sans clic. Jamais écrit en base (retiré avant `createMany`). */
  autoValidable: boolean;
}

/** Erreur sans cause ni arguments Prisma (qui recopient les empreintes) : pour Sentry. */
export function erreurRapprochement(err: unknown): Error {
  const code = err && typeof err === "object" ? (err as { code?: unknown }).code : undefined;
  return new Error(`rapprochement : ${typeof code === "string" ? code : "erreur"}`);
}

const TAILLE_PAGE = 500;
const REPONSE_APPORTEUR = /apporteurs?\s+d['’]affaires/i;

function objet(v: unknown): Record<string, unknown> | null {
  return v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : null;
}

/**
 * L'invité tel que l'API Calendly l'a confirmé : celui que l'enrichissement vient de lire, sinon
 * celui de la charge stockée SI elle porte `_refreshedAt` (posé seulement par l'enrichissement,
 * jamais par la route publique).
 */
function inviteeConfirme(
  fourni: Record<string, unknown> | undefined,
  rawPayload: unknown,
): Record<string, unknown> | null {
  if (fourni && Object.keys(fourni).length > 0) return fourni;
  const raw = objet(rawPayload);
  if (!raw || typeof raw["_refreshedAt"] !== "string") return null;
  return objet(raw["invitee"]);
}

function adresseConfirmee(invitee: Record<string, unknown>): string | null {
  const email = invitee["email"];
  return typeof email === "string" && email.includes("@") ? email.trim() : null;
}

/** `invitee.created_at` : la date de PRISE du rendez-vous. Absente ou illisible : `null`. */
function datePrise(invitee: Record<string, unknown>): Date | null {
  const v = invitee["created_at"];
  if (typeof v !== "string") return null;
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? null : d;
}

function reponseApporteur(invitee: Record<string, unknown>): boolean {
  const qr = invitee["questions_and_answers"];
  if (!Array.isArray(qr)) return false;
  return qr.some((q) => {
    const reponse = objet(q)?.["answer"];
    return typeof reponse === "string" && REPONSE_APPORTEUR.test(reponse);
  });
}

/** `invitee.tracking.utm_term` = `decl-<code>` : le code du lien personnel, ou `null`. */
function codeDeclarationDe(invitee: Record<string, unknown>): string | null {
  return codeDepuisEmplacement(objet(invitee["tracking"])?.["utm_term"]);
}

function domainesPro(emails: readonly string[]): string[] {
  const d = new Set<string>();
  for (const e of emails) {
    const dom = domaineDe(e);
    if (dom && natureDuDomaine(dom) === "pro") d.add(dom);
  }
  return [...d];
}

const SELECT_EVENEMENT = {
  id: true,
  enrichedAt: true,
  status: true,
  startTime: true,
  rawPayload: true,
  rencontre: {
    select: { statut: true, client: { select: { siren: true, siret: true } } },
  },
  eventUri: true,
} as const;

/** Une rencontre absente ou reportée n'a pas eu lieu : rien à proposer (annulée : voir en-tête). */
function rencontreCaduque(statut: string | null | undefined): boolean {
  return statut === "absent" || statut === "reporte";
}

const PROFONDEUR_REPORTS = 10;

/**
 * Date de la PREMIÈRE réservation : un report crée un nouvel invité (`old_invitee`) dont
 * `created_at` est la date du report, pas celle de la prise. On remonte la chaîne ; une
 * ancienne réservation introuvable, non confirmée par l'API ou sans date → `null` (rien).
 */
async function datePriseOrigine(
  invitee: Record<string, unknown>,
  eventUri: string | null,
): Promise<Date | null> {
  let courant = invitee;
  let uriCourante = eventUri;
  const vus = new Set<string>();
  for (let i = 0; i < PROFONDEUR_REPORTS; i++) {
    const ancien = courant["old_invitee"];
    let ev: { rawPayload: unknown; eventUri?: string | null } | null;
    if (typeof ancien === "string" && ancien !== "") {
      // Report fait depuis le lien Calendly : le nouvel invité porte l'ancien.
      if (vus.has(ancien)) return null;
      vus.add(ancien);
      ev = await prisma.calendlyEvent.findUnique({
        where: { inviteeUri: ancien },
        select: { rawPayload: true, eventUri: true },
      });
    } else if (ancien === undefined || ancien === null || ancien === "") {
      // Report fait depuis NOTRE site : nouvelle réservation sans `old_invitee`, le lien ancien →
      // nouveau n'est écrit que dans `calendly_reports`.
      const rapport = uriCourante
        ? await prisma.calendlyReport.findUnique({
            where: { nouvelEventUri: uriCourante },
            select: { ancienEventUri: true },
          })
        : null;
      if (!rapport) return datePrise(courant);
      if (vus.has(rapport.ancienEventUri)) return null;
      vus.add(rapport.ancienEventUri);
      ev = await prisma.calendlyEvent.findFirst({
        where: { eventUri: rapport.ancienEventUri },
        select: { rawPayload: true, eventUri: true },
      });
    } else {
      return null;
    }
    if (!ev) return null;
    uriCourante = ev.eventUri ?? null;
    const precedent = inviteeConfirme(undefined, ev.rawPayload);
    if (!precedent) return null;
    courant = precedent;
  }
  return null; // chaîne trop longue : on ne devine pas
}

/** Le rendez-vous, ou `null` s'il ne peut rien proposer (non enrichi, adresse non confirmée…). */
async function lireRendezVous(e: {
  calendlyEventId?: string;
  rencontreId?: string;
  invitee?: Record<string, unknown>;
}): Promise<RendezVous | null> {
  let calendlyEventId = e.calendlyEventId;
  let caduc = false;
  let rencontre: {
    statut: string | null;
    createdAt: Date;
    debutPrevu: Date | null;
    client: FicheClient | null;
    participants: Array<{ emailHash: string | null }>;
  } | null = null;
  if (e.rencontreId) {
    const r = await prisma.rencontre.findUnique({
      where: { id: e.rencontreId },
      select: {
        statut: true,
        createdAt: true,
        debutPrevu: true,
        calendlyEventId: true,
        client: { select: { siren: true, siret: true } },
        participants: { where: { role: "client" }, select: { emailHash: true } },
      },
    });
    if (!r) return null;
    caduc = caduc || rencontreCaduque(r.statut);
    calendlyEventId ??= r.calendlyEventId ?? undefined;
    rencontre = r;
  }
  const cle = cleRendezVous({
    calendlyEventId: calendlyEventId ?? null,
    rencontreId: e.rencontreId ?? null,
  });
  if (!cle) return null;

  if (calendlyEventId) {
    const ev = await prisma.calendlyEvent.findUnique({
      where: { id: calendlyEventId },
      select: SELECT_EVENEMENT,
    });
    if (!ev || !ev.enrichedAt) return null;
    // Absent : n'a pas eu lieu. Annulé : proposé (en-tête). « completed » : marqué tenu, recevable.
    if (ev.status === "no_show") caduc = true;
    // Ancienne réservation d'un report : le rendez-vous vit dans la nouvelle réservation.
    if (ev.eventUri) {
      const reporte = await prisma.calendlyReport.findUnique({
        where: { ancienEventUri: ev.eventUri },
        select: { nouvelEventUri: true },
      });
      if (reporte) caduc = true;
    }
    const invitee = inviteeConfirme(e.invitee, ev.rawPayload);
    if (!invitee) return null; // charge non confirmée par l'API : AUCUN rapprochement
    // Ancien invité d'un report fait par le lien Calendly (`rescheduled`) : le rendez-vous vit dans
    // la nouvelle réservation (même règle que le bilan des rendez-vous).
    if (invitee["rescheduled"] === true) caduc = true;
    if (rencontreCaduque(ev.rencontre?.statut)) caduc = true;
    const adresse = adresseConfirmee(invitee);
    if (!adresse) return null; // adresse non confirmée : AUCUN rapprochement
    const prisAt = await datePriseOrigine(invitee, ev.eventUri ?? null);
    if (!prisAt) return null; // pas de date de prise fiable : rien (jamais `capturedAt`)
    const empreinte = hashEmailForLookup(adresse);
    return {
      cle,
      prisAt,
      rendezVousAt: ev.startTime ?? null,
      empreintes: empreinte ? [empreinte] : [],
      domaines: domainesPro([adresse]),
      client: rencontre?.client ?? ev.rencontre?.client ?? null,
      apporteurCite: reponseApporteur(invitee),
      codeDeclaration: lienReservationActif() ? codeDeclarationDe(invitee) : null,
      caduc,
      adresse,
    };
  }
  if (!rencontre) return null;
  return {
    cle,
    prisAt: rencontre.createdAt,
    rendezVousAt: rencontre.debutPrevu,
    empreintes: rencontre.participants.flatMap((p) => (p.emailHash ? [p.emailHash] : [])),
    domaines: [],
    client: rencontre.client,
    apporteurCite: false,
    codeDeclaration: null,
    caduc,
    adresse: null,
  };
}

/**
 * Présentations en attente SANS ligne de réservation, d'apporteurs signés avant la 2.8 dont un avenant porte la 2.11
 * ou plus. Filtre large : `examinerPage` juge chacune à la date de prise (`termeSansLigne`). Interrupteur « la
 * réservation suffit » éteint, ou aucun avenant de ce genre : aucune lecture de plus sur les présentations.
 */
export async function idsSansLigne(
  prisAt: Date,
  statut: "reservee" | "confirmee" = "reservee",
): Promise<string[]> {
  if (!reservationSuffitActive()) return [];
  let apporteurs: string[];
  try {
    const avenants = await prisma.apporteurAvenant.findMany({
      where: { statut: "enregistre", enregistreAt: { not: null } },
      select: { apporteurId: true, statut: true, enregistreAt: true, versionCible: true },
    });
    apporteurs = [
      ...new Set(
        avenants
          .filter((a) => versionAuMoins(null, VERSION_REGLE_RESERVATION, a))
          .map((a) => a.apporteurId),
      ),
    ];
  } catch (err) {
    if (tableAbsente(err)) return [];
    throw err;
  }
  if (apporteurs.length === 0) return [];
  const presentations = await prisma.presentationEntreprise.findMany({
    where: {
      apporteurId: { in: apporteurs },
      statut,
      // Le 60e jour se compte en jours de Paris : un jour de marge, jugé exactement ensuite.
      recueAt: { gte: ajouterJours(prisAt, -(RESERVATION_PROVISOIRE_JOURS + 1)) },
    },
    select: { id: true, apporteur: { select: { signatureApporteur: true } } },
  });
  // Simple économie de lectures : `termeSansLigne` refait ce contrôle de version pour chaque présentation.
  const ids = presentations
    .filter((p) => !versionAuMoins(p.apporteur.signatureApporteur, "2.8"))
    .map((p) => p.id);
  const lignes = await lireReservations(ids);
  return ids.filter((id) => !lignes.has(id));
}

/** Les empreintes → ensembles de fiches client qui les portent (fiche personne, pas la société). */
async function fichesDesEmpreintes(
  empreintes: readonly string[],
): Promise<Map<string, Set<string>>> {
  const m = new Map<string, Set<string>>();
  if (empreintes.length === 0) return m;
  try {
    const ls = await prisma.clientContactAdresse.findMany({
      where: { emailHash: { in: [...empreintes] }, effaceLe: null },
      select: { emailHash: true, contact: { select: { clientId: true } } },
    });
    for (const l of ls) {
      const s = m.get(l.emailHash) ?? new Set<string>();
      s.add(l.contact.clientId);
      m.set(l.emailHash, s);
    }
  } catch (err) {
    if (!tableAbsente(err)) throw err;
  }
  return m;
}

/**
 * Propose les rapprochements d'un rendez-vous. Rend le nombre de propositions CRÉÉES (0 si rien,
 * si l'interrupteur est éteint, ou si tout existait déjà). Ne rattrape pas ses erreurs : les
 * appelants l'entourent d'un try/catch (un échec du rapprochement ne casse jamais leur travail).
 */
export async function proposerPourRendezVous(e: {
  calendlyEventId?: string;
  rencontreId?: string;
  /** L'invité que l'API vient de confirmer (enrichissement) ; sinon la charge stockée confirmée. */
  invitee?: Record<string, unknown>;
}): Promise<number> {
  if (!validationParRendezVousActive()) return 0;
  const rdv = await lireRendezVous(e);
  if (!rdv) return 0;

  const aEcrire: Rapprochement[] = [];

  // Réservations OUVERTES à la date de prise, par pages à curseur (aucune perte silencieuse).
  let curseur: string | null = null;
  for (;;) {
    let page: Array<{ presentationId: string }>;
    try {
      page = await prisma.presentationReservation.findMany({
        where: {
          regle: { in: [...REGLES_AVEC_RENDEZ_VOUS] },
          echueAt: null,
          valideeAt: null,
          reserveeJusquAt: { gte: rdv.prisAt },
          ...(curseur ? { presentationId: { gt: curseur } } : {}),
        },
        select: { presentationId: true },
        orderBy: { presentationId: "asc" },
        take: TAILLE_PAGE,
      });
    } catch (err) {
      if (tableAbsente(err)) return 0; // migration pas encore passée (fenêtre app/worker)
      throw err;
    }
    if (page.length === 0) break;
    curseur = page[page.length - 1]!.presentationId;
    await examinerPage(
      page.map((p) => p.presentationId),
      rdv,
      aEcrire,
    );
    if (page.length < TAILLE_PAGE) break;
  }
  await examinerPage(await idsSansLigne(rdv.prisAt), rdv, aEcrire);
  if (aEcrire.length === 0) {
    await signalerArriveeTardive(rdv);
    return 0;
  }

  try {
    // Lot 5b : seules les propositions CRÉÉES ICI sont candidates à la validation automatique (un rejeu
    // ne revalide pas).
    // Plusieurs déclarations candidates à la validation automatique pour la MÊME réservation (deux
    // établissements de la même entreprise, deux adresses du même domaine…) : l'outil ne choisit pas,
    // tout reste proposé au dirigeant (jamais deux attributions automatiques sur un seul rendez-vous).
    const candidatesAuto = aEcrire.filter((a) => a.autoValidable);
    const auto = candidatesAuto.length === 1 ? candidatesAuto : [];
    const dejaLa =
      auto.length > 0
        ? new Set(
            (
              await prisma.propositionRendezVousPresentation.findMany({
                where: {
                  presentationId: { in: auto.map((a) => a.presentationId) },
                  rendezVousCle: rdv.cle,
                },
                select: { id: true, presentationId: true },
              })
            ).map((x) => x.presentationId),
          )
        : new Set<string>();
    const r = await prisma.propositionRendezVousPresentation.createMany({
      data: aEcrire.map(({ recueAt: _recueAt, autoValidable: _auto, ...d }) => d),
      skipDuplicates: true,
    });
    // APRÈS l'écriture : une confirmation passée pendant l'examen est vue ici, ou par le passage qui relit.
    await signalerArriveeTardive(rdv);
    const aValider = auto.filter((a) => !dejaLa.has(a.presentationId));
    if (aValider.length > 0) await validerAutomatiquement(aValider, rdv);
    return r.count;
  } catch (err) {
    if (tableAbsente(err)) return 0;
    throw err;
  }
}

/**
 * Rendez-vous transmis à l'outil APRÈS la confirmation d'une présentation sans ligne, mais réservé AVANT elle :
 * l'attribution qui en naît dure plus longtemps que celle déjà écrite. Rien n'est proposé ni modifié (la présentation
 * n'est plus en attente) : l'équipe est prévenue, une fois par présentation et par rendez-vous.
 */
async function signalerArriveeTardive(rdv: RendezVous): Promise<void> {
  const prisAt = prisAuPlusTard({
    rendezVousCle: rdv.cle,
    prisAt: rdv.prisAt,
    rendezVousAt: rdv.rendezVousAt,
  });
  const trouvees: Rapprochement[] = [];
  await examinerPage(
    await idsSansLigne(prisAt, "confirmee"),
    { ...rdv, prisAt },
    trouvees,
    "confirmee",
  );
  if (trouvees.length === 0) return;
  const confirmees = await prisma.presentationEntreprise.findMany({
    where: { id: { in: trouvees.map((t) => t.presentationId) }, statut: "confirmee" },
    select: { id: true, confirmeeAt: true, protegeeJusquAt: true },
  });
  const fin = finDeProtectionRendezVous(prisAt).getTime();
  for (const p of confirmees) {
    if (!p.confirmeeAt || p.confirmeeAt.getTime() <= prisAt.getTime()) continue;
    if (!p.protegeeJusquAt || p.protegeeJusquAt.getTime() >= fin) continue;
    await alerteInterne({
      jobId: `apporteur-rdv-tardif-${p.id}-${rdv.cle.replace(":", "-")}`,
      code: "apporteur_rdv_tardif",
      titre: "Rendez-vous réservé avant la confirmation, reçu après",
      message:
        "Un rendez-vous réservé pendant l'attente est arrivé dans l'outil après la confirmation de l'entreprise. La protection doit durer six mois à compter de cette réservation : la date affichée est trop courte. Signalez-le à l'équipe technique pour la faire corriger.",
      cibleType: "PresentationEntreprise",
      cibleId: p.id,
      maintenant: new Date(),
    });
  }
}

/**
 * Un avenant prend effet à 00:00 le jour de sa notification : un rendez-vous réservé ce jour-là AVANT la notification
 * est couvert, mais l'outil l'a examiné sans connaître l'avenant. Le passage quotidien le réexamine, avant la
 * confirmation par le silence. Rejouable : rien n'est proposé deux fois. Rend le nombre de propositions créées.
 */
export async function reprendreRendezVousDuJourDEffet(maintenant: Date): Promise<number> {
  if (!validationParRendezVousActive() || !reservationSuffitActive()) return 0;
  let avenants;
  try {
    avenants = await prisma.apporteurAvenant.findMany({
      where: {
        statut: "enregistre",
        // Au-delà, plus aucune présentation d'avant l'avenant n'est encore dans ses 60 jours.
        enregistreAt: { gte: ajouterJours(maintenant, -(RESERVATION_PROVISOIRE_JOURS + 1)) },
      },
      select: { statut: true, enregistreAt: true, versionCible: true },
    });
  } catch (err) {
    if (tableAbsente(err)) return 0;
    throw err;
  }
  // Une seule plage par jour d'effet : plusieurs avenants notifiés le même jour ne relisent rien deux fois.
  const plages = new Map<number, Date>();
  for (const a of avenants) {
    const effet = dateEffetAvenant(a);
    if (!effet || !a.enregistreAt || !versionAuMoins(null, VERSION_REGLE_RESERVATION, a)) continue;
    const fin = plages.get(effet.getTime());
    if (!fin || fin.getTime() < a.enregistreAt.getTime())
      plages.set(effet.getTime(), a.enregistreAt);
  }
  let creees = 0;
  let echec: unknown = null;
  for (const [debut, fin] of plages) {
    const plage = { gte: new Date(debut), lte: fin };
    const [evenements, rencontres] = await Promise.all([
      prisma.calendlyEvent.findMany({
        where: { capturedAt: plage, enrichedAt: { not: null } },
        select: { id: true },
      }),
      prisma.rencontre.findMany({
        where: { createdAt: plage, calendlyEventId: null },
        select: { id: true },
      }),
    ]);
    for (const e of [
      ...evenements.map((x) => ({ calendlyEventId: x.id })),
      ...rencontres.map((x) => ({ rencontreId: x.id })),
    ]) {
      try {
        creees += await proposerPourRendezVous(e);
      } catch (err) {
        echec = err; // un rendez-vous illisible n'empêche pas d'examiner les autres
      }
    }
  }
  if (echec) throw erreurRapprochement(echec);
  return creees;
}

/**
 * Lot 5b, AA1 : valide sans clic, par l'acteur système, les réservations dont l'adresse est
 * professionnelle ET déclarée (ou du même domaine). `validerParRendezVous` refait TOUTES les gardes
 * dans sa transaction (interrupteurs, fenêtre de 60 jours, jamais deux apporteurs, première réservation) :
 * un refus laisse la proposition au dirigeant. Un échec isolé ne bloque jamais les autres, et rien
 * n'est journalisé ici (RGPD) : la trace est celle de la validation (`activityLog`).
 */
async function validerAutomatiquement(
  items: ReadonlyArray<{ presentationId: string; rendezVousAt: Date | null; prisAt: Date }>,
  rdv: RendezVous,
): Promise<void> {
  const propositions = await prisma.propositionRendezVousPresentation.findMany({
    where: {
      presentationId: { in: items.map((i) => i.presentationId) },
      rendezVousCle: rdv.cle,
    },
    select: { id: true, presentationId: true },
  });
  const idDe = new Map(propositions.map((p) => [p.presentationId, p.id]));
  for (const i of items) {
    const propositionId = idDe.get(i.presentationId);
    if (!propositionId) continue;
    try {
      await validerParRendezVous({
        presentationId: i.presentationId,
        rendezVousCle: rdv.cle,
        propositionId,
        tenuAt: i.rendezVousAt ?? i.prisAt,
        source: "calendly",
        acteurId: ACTEUR_VALIDATION_RESERVATION,
      });
    } catch {
      // Laissée au dirigeant : la proposition existe.
    }
  }
}

/** Acteur système de la validation automatique par la réservation (valideeParId, journal). */
export const ACTEUR_VALIDATION_RESERVATION = "systeme:reservation";

async function examinerPage(
  ids: string[],
  rdv: RendezVous,
  aEcrire: Rapprochement[],
  statut: "reservee" | "confirmee" = "reservee",
): Promise<void> {
  if (ids.length === 0) return;
  // E9b : une présentation saisie APRÈS la prise du rendez-vous n'est candidate que si une fenêtre de
  // page, ouverte avant cette prise, couvre la visio rattachée à sa demande.
  const fenetres = await lireFenetresDesVisios(ids, rdv.cle);
  // Présentation née d'un contact `appel_v4` déclaré à temps : un rendez-vous pris à partir de la RÉCEPTION de la
  // demande compte (`rendezVousRecevable` le rejuge ci-dessous). Toute autre présentation : filtre inchangé.
  const receptions = await lireReceptionsAppel(ids);
  const neesDUnAppel = [...receptions]
    .filter(([, recue]) => recue.getTime() <= rdv.prisAt.getTime())
    .map(([id]) => id);
  const levees = [...new Set([...fenetres.keys(), ...neesDUnAppel])];
  const candidates = await prisma.presentationEntreprise.findMany({
    where:
      levees.length === 0
        ? { id: { in: ids }, statut, recueAt: { lte: rdv.prisAt } }
        : {
            id: { in: ids },
            statut,
            OR: [{ recueAt: { lte: rdv.prisAt } }, { id: { in: levees } }],
          },
    select: {
      id: true,
      apporteurId: true,
      siren: true,
      personneEmail: true,
      personneEmailHash: true,
      recueAt: true,
      // Lot 5b (AA1) : l'empreinte de l'e-mail de l'apporteur (jamais l'adresse) pour ne jamais le valider lui-même.
      // Le SIREN de l'apporteur : un dossier d'essai (SIREN de la Société) n'est jamais validé sans clic.
      apporteur: { select: { emailHash: true, siren: true, signatureApporteur: true } },
    },
  });
  if (candidates.length === 0) return;
  const cids = candidates.map((c) => c.id);
  const [reservations, etabs] = await Promise.all([
    lireReservations(cids),
    lireEtablissements(cids),
  ]);
  const maintenant = new Date();
  // Contrat 2.11 : la règle se juge sur le CONTRAT (signature, avenant), pas sur la ligne écrite à la
  // saisie (comme `validation-rendez-vous.ts`). Interrupteur éteint : jamais lu, comportement inchangé.
  const reservationSuffitCle = reservationSuffitActive();
  const avenants = reservationSuffitCle
    ? await lireAvenantsEnregistres([...new Set(candidates.map((c) => c.apporteurId))])
    : new Map<string, unknown[]>();

  // Les fiches client portant l'adresse du rendez-vous / celle de la personne présentée.
  const empreintesPresentees = candidates.flatMap((c) =>
    c.personneEmailHash ? [c.personneEmailHash] : [],
  );
  const fiches = await fichesDesEmpreintes([...rdv.empreintes, ...empreintesPresentees]);
  const fichesDuRdv = new Set(rdv.empreintes.flatMap((h) => [...(fiches.get(h) ?? [])]));
  // Codes de réservation, lus À PART (jamais dans le `select` ci-dessus : colonne absente avant la migration).
  const codes = rdv.codeDeclaration ? await lireCodesReservation(cids) : new Map<string, string>();

  for (const c of candidates) {
    const ligne = reservations.get(c.id);
    if (ligne && (!regleAvecRendezVous(ligne.regle) || ligne.echueAt || ligne.valideeAt)) continue;
    // Sans ligne de réservation, la présentation est d'avant la règle, sauf exception du contrat en vigueur.
    const terme = ligne
      ? ligne.reserveeJusquAt
      : termeSansLigne({
          signature: c.apporteur?.signatureApporteur,
          avenant: avenants.get(c.apporteurId) ?? null,
          recueAt: c.recueAt,
          prisAt: rdv.prisAt,
          reservationSuffit: reservationSuffitCle,
        });
    if (!terme) continue;
    // Lot 5b : contrat 2.11 (`modeDeValidation` : contrat signé, avenant, date de prise) ET interrupteur
    // allumé : la réservation suffit (annulée, reportée, absente : proposée quand même), même si la ligne
    // écrite à la saisie dit « rendez_vous ». Sinon, règle actuelle : un rendez-vous caduc n'est pas proposé.
    const reservationSuffit =
      modeDeValidation({
        regleLigne: ligne?.regle ?? "",
        signature: c.apporteur?.signatureApporteur,
        avenant: avenants.get(c.apporteurId) ?? null,
        prisAt: rdv.prisAt,
        reservationSuffit: reservationSuffitCle,
      }) === "reservation";
    if (rdv.caduc && !reservationSuffit) continue;
    // Règle du lot 2 : pris pendant la réservation, et pas tenu avant sa prise. SEUL « pas encore
    // tenu » n'est pas un refus ici (le dirigeant attendra) ; tout autre motif refuse.
    const recevable = rendezVousRecevable({
      recueAt: c.recueAt,
      reserveeJusquAt: terme,
      prisAt: rdv.prisAt,
      tenuAt: rdv.rendezVousAt,
      fenetrePage: fenetres.get(c.id) ?? null,
      receptionDemandeAppel: receptions.get(c.id) ?? null,
      modeReservation: reservationSuffit,
      maintenant,
    });
    if (!recevable.ok && recevable.motif !== "pas_encore_tenu") continue;

    // Une fiche client du MÊME SIREN d'un AUTRE établissement est un veto ferme.
    const etab: Etablissement = etabs.get(c.id) ?? { siret: null, entreprise: false, exclus: [] };
    const memeSiren = !!rdv.client?.siren && rdv.client.siren === c.siren;
    if (
      memeSiren &&
      !memePerimetre({ siret: siretNet(rdv.client?.siret), entreprise: false, exclus: [] }, etab)
    )
      continue;
    // Une fiche client d'un AUTRE SIREN : jamais de rapprochement par domaine (groupe, cabinet…).
    const autreSiren = !!rdv.client?.siren && rdv.client.siren !== c.siren;

    let motif: Motif | null = null;
    let adresseDeclaree: string | null = null;
    // Le lien RATTACHE le rendez-vous à la déclaration : il crée une proposition, comme les autres motifs, que la
    // console retient ou écarte. Il ne valide RIEN seul. Les veto et la règle de recevabilité ci-dessus restent
    // en force : un lien venu trop tard ou d'un autre établissement ne rattache rien ; un lien venu d'une autre
    // entreprise (fiche client d'un AUTRE SIREN) ne rattache rien non plus.
    if (rdv.codeDeclaration && codes.get(c.id) === rdv.codeDeclaration && !autreSiren) {
      motif = "lien_declaration";
    } else if (c.personneEmailHash && rdv.empreintes.includes(c.personneEmailHash)) {
      motif = "email_exact";
    } else {
      const sesFiches = c.personneEmailHash
        ? (fiches.get(c.personneEmailHash) ?? new Set())
        : new Set<string>();
      let domaine = false;
      if (rdv.domaines.length > 0 && !autreSiren) {
        try {
          const clair = decryptPii(c.personneEmail);
          adresseDeclaree = clair ?? null;
          domaine = !!clair && domainesPro([clair]).some((d) => rdv.domaines.includes(d));
        } catch {
          domaine = false; // illisible : pas de rapprochement par domaine, jamais d'échec
        }
      }
      if (domaine || [...sesFiches].some((id) => fichesDuRdv.has(id))) motif = "meme_entreprise";
      else if (memeSiren) motif = "meme_siren";
    }
    if (!motif) continue;
    // Lot 5b, AA1 : validation sans clic SEULEMENT pour l'adresse déclarée ou son domaine professionnel
    // (jamais une rencontre à la main, jamais une fiche client seule, jamais l'apporteur, jamais gmail).
    let autoValidable = false;
    if (
      reservationSuffit &&
      rdv.adresse &&
      (motif === "email_exact" || motif === "meme_entreprise")
    ) {
      if (adresseDeclaree === null) {
        try {
          adresseDeclaree = decryptPii(c.personneEmail) ?? null;
        } catch {
          adresseDeclaree = null;
        }
      }
      const empreinteApporteur = c.apporteur?.emailHash ?? null;
      // Apporteur inconnu (empreinte absente) : on ne peut pas exclure que ce soit lui, donc pas d'automatique.
      autoValidable =
        !!empreinteApporteur &&
        !estDossierEssai(c.apporteur?.siren ?? null) &&
        !rdv.empreintes.includes(empreinteApporteur) &&
        decisionValidationAuto({
          adresseReservation: rdv.adresse,
          adresseDeclaree,
          adresseApporteur: null,
        }).auto;
    }
    aEcrire.push({
      presentationId: c.id,
      rendezVousCle: rdv.cle,
      motif,
      apporteurCite: rdv.apporteurCite,
      prisAt: rdv.prisAt,
      rendezVousAt: rdv.rendezVousAt,
      recueAt: c.recueAt,
      autoValidable,
    });
  }
}
