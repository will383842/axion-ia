/**
 * HISTORIQUE d'attribution envoyé au CRM. ÉTEINT par défaut. Aucun effet sur la commission.
 *
 * Un événement par état atteint par une déclaration (`etatsDe`), déduit des dates des lignes. Il est
 * écrit dans la file d'envoi `crm_sync_outbox` sous un identifiant DÉTERMINISTE
 * (déclaration, étape) : une étape n'est mise en file qu'une fois et son contenu n'est plus jamais
 * réécrit, même si une date change ensuite sur la ligne. Le balayage de la file l'envoie ; le
 * drapeau et la mise à l'écart de l'apporteur sont relus juste avant (`emit.ts`).
 *
 * Aucun début tant que la réponse n'est pas acquise (contact, confirmation, validation ou
 * affectation forcée).
 *
 * Une période ouverte (début en file ou envoyé) sans fin est refermée : présentation démentie
 * (`echue-dementi`), ou terminée sans fin calculable (`echue-constat`). Une fin de réservation ne
 * ferme plus rien dès qu'une validation est en file ou envoyée.
 *
 * Un état abandonné après le nombre maximal d'essais (`gave_up`) n'est pas recréé : il se rejoue
 * depuis la console, et l'abandon est alerté.
 *
 * Contenu fermé : SIREN, SIRET éventuel, état, date avec heure, référence d'apporteur. Ni nom, ni
 * coordonnée, ni besoin, ni note, ni montant.
 *
 * Au plus `PLAFOND_HISTORIQUE` lignes par passage, et aucune quand la file attend déjà : les autres
 * événements ne sont pas retardés. Ne lève JAMAIS. Journal et alertes : compteurs et codes.
 *
 * ⚠️ Destiné au WORKER : aucun `server-only`, même indirect.
 */

import { idsApporteursHorsEssai } from "@/features/apporteurs-reseau/dossiers-essai-lecture";
import { prisma } from "@/lib/prisma";

import { apporteursConnusActifs } from "./apporteurs-actifs-connus";
import { alertCrmSync } from "./alerts";
import {
  EVENEMENT_HISTORIQUE,
  MOTIF_HISTORIQUE_DOSSIER_ILLISIBLE,
  dateHistoriqueDepuis,
  isCrmSyncReseauHistoriqueEnabled,
} from "./config";
import { balayerComplementsReseau } from "./reseau-complement";
import { eventIdDeterministe } from "./event-id";
import { lireRetenues, type Reservation } from "./reseau-abstention";
import { OppositionsIllisibles, lireEcartes } from "./reseau-apporteur";

export const PLAFOND_HISTORIQUE = 20;
/** Lignes en attente dans la file au-delà desquelles l'historique n'ajoute plus rien. */
export const FILE_MAX_HISTORIQUE = 40;
const PAGE = 500;
/** Le contact est posé avant l'envoi du message, puis retiré s'il échoue : trop récent, il ne prouve rien. */
export const DELAI_CONTACT_ACQUIS_MS = 60 * 60_000;

export type Etape =
  | "declaree"
  | "reservee"
  | "validee"
  | "etendue"
  | "forcee"
  | "echue-reservation"
  | "echue-protection"
  | "echue-dementi"
  | "echue-constat";

const FINS: readonly Etape[] = [
  "echue-reservation",
  "echue-protection",
  "echue-dementi",
  "echue-constat",
];

export interface EtatAtteint {
  /** Nom de l'étape : entre dans l'identifiant de l'événement. */
  etape: Etape;
  etat: "declaree" | "reservee" | "validee" | "etendue" | "forcee" | "echue";
  le: Date;
  siret?: string;
}

export interface PresentationHistorique {
  siren: string;
  statut: string;
  recueAt: Date;
  confirmeeAt: Date | null;
  contactEnvoyeAt: Date | null;
  protegeeJusquAt: Date | null;
  reservation: {
    reserveeJusquAt: Date;
    echueAt: Date | null;
    valideeAt: Date | null;
    retenue: boolean;
  } | null;
  etablissement: { siret: string; entreprise: boolean; etendueAt: Date | null } | null;
  /** Née d'une affectation forcée. */
  forcee: boolean;
  /** Date d'effet de la résiliation de l'apporteur. */
  resilieAt: Date | null;
}

/**
 * Le SIRET vaut pour ce qui est daté AVANT l'extension à toute l'entreprise : le contenu reste le
 * même que l'événement parte avant ou après elle. L'extension elle-même n'en porte pas.
 */
function etatDate(
  p: Pick<PresentationHistorique, "siren" | "etablissement">,
  etape: Etape,
  etat: EtatAtteint["etat"],
  le: Date,
): EtatAtteint {
  const e = p.etablissement;
  const vise =
    !!e &&
    etape !== "etendue" &&
    /^\d{14}$/.test(e.siret) &&
    e.siret.startsWith(p.siren) &&
    (e.etendueAt ? le < e.etendueAt : !e.entreprise);
  return { etape, etat, le, ...(vise ? { siret: e.siret } : {}) };
}

/**
 * Les états atteints, d'après la ligne. L'appelant écarte les dates à venir. Une présentation
 * démentie n'en a aucun : sa seule fin dépend de la file (`traiterPage`).
 */
export function etatsDe(p: PresentationHistorique): EtatAtteint[] {
  if (["deja_connue", "hors_champ", "dementie"].includes(p.statut)) return [];
  const e = p.etablissement;
  const r = p.reservation;
  // Tant que rien n'est parti, la ligne peut encore devenir « déjà connue » ou « hors champ ».
  if (!p.forcee && !p.contactEnvoyeAt && !p.confirmeeAt && !r?.valideeAt) return [];
  const etats: EtatAtteint[] = [];
  const ajouter = (etape: Etape, etat: EtatAtteint["etat"], le: Date | null) => {
    if (le) etats.push(etatDate(p, etape, etat, le));
  };

  if (p.forcee) ajouter("forcee", "forcee", p.recueAt);
  else {
    ajouter("declaree", "declaree", p.recueAt);
    ajouter("reservee", "reservee", p.recueAt);
  }
  if (!p.forcee && p.confirmeeAt) {
    // Rattrapage après échéance : la validation est datée du jour où elle est constatée.
    ajouter("validee", "validee", r?.echueAt && r.valideeAt ? r.valideeAt : p.confirmeeAt);
  }
  if (e?.etendueAt) ajouter("etendue", "etendue", e.etendueAt);
  if (p.statut !== "terminee") return etats;
  // Le CRM trie par date : une fin datée avant un état atteint laisserait la période ouverte.
  const finir = (etape: Etape, fin: Date | null) =>
    ajouter(etape, "echue", fin && etats.reduce((t, x) => (x.le > t ? x.le : t), fin));
  if (p.confirmeeAt) {
    const fin = p.protegeeJusquAt ?? r?.reserveeJusquAt ?? null;
    finir("echue-protection", fin);
  } else if (!p.forcee && r && !r.valideeAt && r.reserveeJusquAt >= p.recueAt) {
    let fin = r.reserveeJusquAt;
    // Retenue au-delà de son terme : elle finit à l'échéance constatée, sinon à la résiliation.
    if (r.retenue && r.echueAt) fin = r.echueAt;
    else if (r.retenue && p.resilieAt && p.resilieAt > fin) fin = p.resilieAt;
    finir("echue-reservation", fin);
  }
  return etats;
}

export const eventIdHistorique = (presentationId: string, etape: Etape) =>
  eventIdDeterministe(`reseau-historique:${presentationId}:${etape}`);

export interface BilanHistorique {
  /** Lignes mises en file. */
  ecrites: number;
  /** Code de l'arrêt du passage, ou `null`. */
  arret: string | null;
}

/** Une page de présentations : met en file au plus `places` événements. Rend le nombre écrit. */
async function traiterPage(lignes: Ligne[], maintenant: Date, places: number): Promise<number> {
  const ids = lignes.map((l) => l.id);
  const apporteurs = [...new Set(lignes.map((l) => l.apporteurId))];
  // La photo de l'apporteur doit être connue du CRM, et non refusée depuis (comme les déclarations).
  const photos = await prisma.crmReseauSynchro.findMany({
    where: {
      apporteurId: { in: apporteurs },
      acquitteLe: { not: null },
      OR: [{ refuseLe: null }, { dernierCode: "200_ignore" }],
    },
    select: { apporteurId: true, emisLe: true },
  });
  const connus = new Set((await apporteursConnusActifs(photos)).map((p) => p.apporteurId));
  const ecartes = await lireEcartes(apporteurs);
  const horsEssai = await idsApporteursHorsEssai(apporteurs);
  const etablissements = new Map(
    (
      await prisma.presentationEtablissement.findMany({
        where: { presentationId: { in: ids } },
        select: { presentationId: true, siret: true, entreprise: true, etendueAt: true },
      })
    ).map((e) => [e.presentationId, e]),
  );
  const reservations = new Map<string, Reservation>(
    (
      await prisma.presentationReservation.findMany({
        where: { presentationId: { in: ids } },
        select: {
          presentationId: true,
          reserveeJusquAt: true,
          echueAt: true,
          valideeAt: true,
          rendezVousPrisAt: true,
        },
      })
    ).map((r) => [r.presentationId, r]),
  );
  const retenues = await lireRetenues(lignes, reservations);
  const forcees = new Set(
    (
      await prisma.apporteurAffectationForcee.findMany({
        where: { presentationId: { in: ids } },
        select: { presentationId: true },
      })
    ).map((f) => f.presentationId),
  );
  const enAttente = new Set(
    (
      await prisma.declarationEnAttente.findMany({
        where: { presentationId: { in: ids }, statut: { in: ["en_attente", "informee"] } },
        select: { presentationId: true },
      })
    ).map((f) => f.presentationId),
  );
  // Démentis : l'instant confirmé date la fin.
  const dementies = lignes.filter((l) => l.statut === "dementie").map((l) => l.id);
  const confirmes = new Map(
    dementies.length === 0
      ? []
      : (
          await prisma.crmReseauDementi.findMany({
            where: { presentationId: { in: dementies } },
            select: { presentationId: true, confirmeLe: true },
          })
        ).map((d) => [d.presentationId, d.confirmeLe]),
  );
  // Fin sans date calculée : l'instant donné s'il est passé, sinon le passage ; jamais avant la
  // réception ni avant un état déjà atteint.
  const finSue = (
    l: Ligne,
    etape: Etape,
    instant: Date | null | undefined,
    atteints: EtatAtteint[] = [],
  ): EtatAtteint => {
    const su = instant && instant <= maintenant ? instant : maintenant;
    const plancher = atteints
      .filter((e) => e.le <= maintenant)
      .reduce((max, e) => (e.le > max ? e.le : max), l.recueAt);
    return etatDate(
      { siren: l.siren, etablissement: etablissements.get(l.id) ?? null },
      etape,
      "echue",
      su < plancher ? plancher : su,
    );
  };

  const prevus = lignes.flatMap((l) => {
    if (!connus.has(l.apporteurId) || ecartes.has(l.apporteurId)) return [];
    if (!horsEssai.has(l.apporteurId) || l.apporteur.siren === l.siren) return [];
    if (!/^\d{9}$/.test(l.siren)) return [];
    const r = reservations.get(l.id);
    let etats: EtatAtteint[];
    if (l.statut === "dementie") etats = [finSue(l, "echue-dementi", confirmes.get(l.id))];
    else {
      const contact = l.contactEnvoyeAt;
      const acquis =
        !!contact && maintenant.getTime() - contact.getTime() >= DELAI_CONTACT_ACQUIS_MS;
      etats = etatsDe({
        ...l,
        contactEnvoyeAt: acquis ? contact : null,
        resilieAt: l.apporteur.resilieAt,
        reservation: r ? { ...r, retenue: retenues.has(l.id) } : null,
        etablissement: etablissements.get(l.id) ?? null,
        forcee: forcees.has(l.id),
      });
      // Terminée sans fin calculable, même à venir : la fin est constatée.
      if (l.statut === "terminee" && !etats.some((e) => e.etat === "echue"))
        etats.push(finSue(l, "echue-constat", l.apporteur.resilieAt, etats));
      // En file d'attente : seules les fins d'une période déjà ouverte partent.
      if (enAttente.has(l.id)) etats = etats.filter((e) => e.etat === "echue");
    }
    return etats
      .filter((e) => e.le <= maintenant)
      .map((e) => ({ ligne: l, ...e, eventId: eventIdHistorique(l.id, e.etape) }));
  });
  if (prevus.length === 0) return 0;

  const bornes = lignes.flatMap((l) =>
    (["declaree", "forcee", "validee", ...FINS] as const).map((etape) =>
      eventIdHistorique(l.id, etape),
    ),
  );
  const enFile = new Map(
    (
      await prisma.crmSyncOutbox.findMany({
        where: { eventId: { in: [...bornes, ...prevus.map((p) => p.eventId)] } },
        select: { eventId: true, status: true },
      })
    ).map((o) => [o.eventId, o.status]),
  );

  let ecrites = 0;
  for (const p of prevus) {
    if (ecrites >= places) break;
    if (enFile.has(p.eventId)) continue;
    const statutDe = (etape: Etape) => enFile.get(eventIdHistorique(p.ligne.id, etape));
    // En file ou envoyé (pas abandonné).
    const vivant = (etape: Etape) => (statutDe(etape) ?? "gave_up") !== "gave_up";
    const ouvert = vivant("declaree") || vivant("forcee");
    if (p.etat === "echue" && enAttente.has(p.ligne.id) && !ouvert) continue;
    if (p.etape === "echue-dementi" || p.etape === "echue-constat") {
      // Un début, et aucune fin. Une validation partie après l'échéance a rouvert la période.
      const fermee = FINS.some(
        (e) => !!statutDe(e) && !(e === "echue-reservation" && vivant("validee")),
      );
      if (!ouvert || fermee) continue;
    }
    // Contrat résilié : seulement la fin d'une histoire dont le début est parti.
    if (p.ligne.apporteur.statut !== "signe") {
      const parti = (etape: Etape) => statutDe(etape) === "sent";
      if (p.etat !== "echue" || !(parti("declaree") || parti("forcee"))) continue;
    }
    const le = p.le.toISOString();
    const subjectRef = `site:presentation:${p.ligne.id}`;
    try {
      await prisma.crmSyncOutbox.create({
        data: {
          eventId: p.eventId,
          eventType: EVENEMENT_HISTORIQUE,
          subjectRef,
          universe: "business",
          payload: {
            schema_version: 4,
            event_id: p.eventId,
            event_type: EVENEMENT_HISTORIQUE,
            occurred_at: le,
            subject_ref: subjectRef,
            payload: {
              siren: p.ligne.siren,
              ...(p.siret ? { siret: p.siret } : {}),
              etat: p.etat,
              le,
              apporteur_ref: `site:apporteur:${p.ligne.apporteurId}`,
            },
          },
        },
      });
      ecrites += 1;
    } catch (e) {
      // Déjà en file.
      if ((e as { code?: unknown } | null)?.code !== "P2002") throw e;
    }
  }
  return ecrites;
}

interface Ligne {
  id: string;
  apporteurId: string;
  siren: string;
  statut: string;
  recueAt: Date;
  confirmeeAt: Date | null;
  protegeeJusquAt: Date | null;
  contactEnvoyeAt: Date | null;
  apporteur: { siren: string | null; statut: string; resilieAt: Date | null };
}

/**
 * Appelé en dernier par le worker. Passe ensuite la main à l'envoi des compléments
 * (`reseau-complement.ts`, éteint par défaut, ne lève jamais) : la file de tâches n'a rien à savoir.
 */
export async function balayerHistoriqueReseau(maintenant: Date): Promise<BilanHistorique> {
  const bilan = await balayerHistorique(maintenant);
  await balayerComplementsReseau(maintenant);
  return bilan;
}

async function balayerHistorique(maintenant: Date): Promise<BilanHistorique> {
  const bilan: BilanHistorique = { ecrites: 0, arret: null };
  // Drapeaux et date : AVANT toute lecture.
  if (!isCrmSyncReseauHistoriqueEnabled()) return bilan;

  try {
    const depuis = dateHistoriqueDepuis();
    if (!depuis) {
      bilan.arret = "date";
      await alertCrmSync({ kind: "reseau_canal", nature: "historique_date", detail: bilan.arret });
      return bilan;
    }
    // Un historique retenu pour dossier illisible n'arrête pas la mise en file des autres.
    // OR explicite : un NOT sur `lastError` nullable écarterait les lignes neuves.
    const attente = await prisma.crmSyncOutbox.count({
      where: {
        status: { in: ["pending", "failed"] },
        OR: [
          { eventType: { not: EVENEMENT_HISTORIQUE } },
          { lastError: null },
          { lastError: { not: MOTIF_HISTORIQUE_DOSSIER_ILLISIBLE } },
        ],
      },
    });
    const places = Math.min(PLAFOND_HISTORIQUE, FILE_MAX_HISTORIQUE - attente);

    for (let apres: string | null = null; bilan.ecrites < places;) {
      const lignes: Ligne[] = await prisma.presentationEntreprise.findMany({
        where: {
          recueAt: { gte: depuis },
          statut: { in: ["reservee", "confirmee", "terminee", "dementie"] },
          apporteur: {
            statut: { in: ["signe", "resilie"] },
            signeParApporteurAt: { not: null },
            signeParSocieteAt: { not: null },
            contratSigneCle: { not: null },
          },
          ...(apres ? { id: { gt: apres } } : {}),
        },
        select: {
          id: true,
          apporteurId: true,
          siren: true,
          statut: true,
          recueAt: true,
          confirmeeAt: true,
          protegeeJusquAt: true,
          contactEnvoyeAt: true,
          apporteur: { select: { siren: true, statut: true, resilieAt: true } },
        },
        orderBy: { id: "asc" },
        take: PAGE,
      });
      if (lignes.length === 0) break;
      bilan.ecrites += await traiterPage(lignes, maintenant, places - bilan.ecrites);
      if (lignes.length < PAGE) break;
      apres = lignes[lignes.length - 1]!.id;
    }
    return bilan;
  } catch (e) {
    const code = (e as { code?: unknown } | null)?.code;
    // Table ou colonne pas encore migrée (fenêtre app/worker) : sortie propre.
    if (code === "P2021" || code === "P2022") {
      bilan.arret = "table_absente";
      return bilan;
    }
    bilan.arret =
      e instanceof OppositionsIllisibles
        ? "oppositions_illisibles"
        : typeof code === "string"
          ? code.slice(0, 32)
          : "erreur_interne";
    console.error(`[crm-reseau] historique interrompu : ${bilan.arret}`);
    await alertCrmSync({ kind: "reseau_canal", nature: "historique_erreur", detail: bilan.arret });
    return bilan;
  }
}
