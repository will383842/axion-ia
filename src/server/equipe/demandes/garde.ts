/**
 * Moteur de l'OFFRE DE PRIORITÉ des demandes de clients (régime « garde_v3 », décision du 17/12/2026).
 *
 * Trois choses, derrière `equipe.garde_demandes` (ÉTEINT par défaut). Éteint (décision A) : AUCUNE nouvelle offre
 * n'est posée et aucun rappel ne part ; une offre DÉJÀ posée reste ouverte et prenable jusqu'à son heure limite
 * (`garde-clic.ts`), puis les passes d'échéance et d'orphelines tournent quand même : sans e-mail à l'apporteur, mais
 * avec l'alerte interne (Telegram) pour une demande qui revient à la Société :
 *  1. `poserGarde` : à la réception, l'heure limite de l'offre (SOURCE UNIQUE des heures :
 *     `src/lib/equipe/garde-demande.ts`) ;
 *  2. `passerGardes` : passage planifié (tâche existante `demandes-reprise`, toutes les 5 min) — rappel à l'apporteur
 *     une heure avant la fin de l'offre, SEULEMENT s'il l'a demandé (non coché par défaut), puis, à l'heure limite,
 *     l'offre non acceptée devient caduque : la demande est prise en charge par la Société selon la RÈGLE COMMUNE de
 *     l'article 3.5 (verdict final G2) : l'entreprise n'est pas déclarable pendant cette prise en charge, pour tous,
 *     datée de l'heure limite. Ce n'est pas une pénalité : aucune perte de commission ailleurs, aucun e-mail à
 *     l'apporteur ni au client ; une alerte interne prévient la Société ;
 *  3. `regimeDemande` : la demande suit-elle un régime ? « garde_v3 » : jamais rendu aujourd'hui (le régime ne vaut
 *     qu'après l'acceptation du nouvel avenant, lot L8). « appel_v4 » : seulement si l'interrupteur
 *     `equipe.appel_reception` est ALLUMÉ (éteint par défaut), l'apporteur est actif et son avenant de l'option d'appel
 *     est en vigueur à la réception (`avenantAppelEnVigueur`) ; en erreur, jamais « appel_v4 ».
 *
 * Aucun nouveau type de tâche ni nouvelle forme de charge de tâche (deux conteneurs, app et worker, ne servent pas la
 * même version pendant une heure). Idempotent : chaque écriture est conditionnée par l'état de la ligne ; une ligne est
 * RÉSERVÉE avant toute mise en file d'e-mail (`removeOnComplete` efface les anciens jobId : l'identifiant seul ne
 * protège pas des doublons). Colonne ou table absente (P2021/P2022) : sortie silencieuse.
 * Aucune coordonnée du client ni nom dans les journaux, les alertes ou les jobId.
 * Sans `server-only` : tourne dans le worker.
 */
import {
  alerterDemandeNonRappelee,
  alerterRegistreApporteurInconnu,
} from "@/features/apporteurs-reseau/alerte-telegram";
import {
  envoiReussiDansLeJournal,
  lireNotifieAt,
} from "@/features/apporteurs-reseau/avenant-page/notification-appel";
import { VERSION_AVENANT_APPEL } from "@/features/apporteurs-reseau/avenant-page/texte-option-appel";
import {
  APPEL_ETATS_OCCUPANT,
  memeEntrepriseQueLApporteur,
  offreOuOptionOuverte,
  REGIME_APPEL_V4,
  verrouillerDemande,
} from "@/features/apporteurs-reseau/option-appel";
import { perimetreOccupe } from "@/features/apporteurs-reseau/occupation";
import { prendreEnCharge } from "@/features/apporteurs-reseau/prise-en-charge-societe";
import {
  avecRelanceSerialisation,
  ConflitSerialisationError,
  OPTIONS_SERIALIZABLE,
} from "@/features/apporteurs-reseau/serialisation";
import { signalerErreurReseau } from "@/features/apporteurs-reseau/signaler";
import { adminPath } from "@/lib/admin-path";
import { heureLimiteGarde, heureRappelAvant, promesseClient } from "@/lib/equipe/garde-demande";
import { decryptPii } from "@/lib/pii-crypto";
import { prisma } from "@/lib/prisma";
import { SITE_URL } from "@/lib/site-url";
import { CLES_EQUIPE, interrupteurEquipeActif } from "@/server/equipe/interrupteurs";
import { receptionAppelEnService } from "./reception-en-service";

import { envoyerEmailApporteurGarde } from "./emails-garde";
import { occupeeParUnAutre } from "./garde-occupation";
import { libelleDate, libelleLimite } from "./garde-libelles";
import {
  MOTIF_DOUBLON_CLOS,
  MOTIF_OCCUPEE_A_LA_RECEPTION,
  MOTIF_OFFRE_CADUQUE,
  REGIME_GARDE,
} from "./garde-repository";
import { MOTIF_APPEL_SANS_OFFRE } from "./echeance-appel";
import { apporteursAvecRappel } from "./rappel-garde";

const LOT = 200;
/** Réglage `equipe.demandes.permanence` : `{ "demiJourneesFermees": ["2026-12-24", "2026-12-31"] }`. */
export const CLE_PERMANENCE = "equipe.demandes.permanence";

type Db = Pick<
  typeof prisma,
  | "teamMemberDemande"
  | "teamMemberEvent"
  | "presentationEntreprise"
  | "submission"
  | "teamMember"
  | "apporteurReseau"
  | "siteSetting"
> &
  // Optionnel : une copie réduite du client (tests) sans ce délégué lit « état inconnu ».
  Partial<Pick<typeof prisma, "apporteurControleRegistre">>;

export interface ResultatGardes {
  rappels: number;
  reprises: number;
}

function codeAbsent(e: unknown): boolean {
  const code = (e as { code?: unknown } | null)?.code;
  return code === "P2021" || code === "P2022";
}

/** Le régime garde est-il allumé ? Éteint par défaut, sur toute erreur (le passage planifié s'arrête alors). */
export async function gardeActive(db: Db = prisma): Promise<boolean> {
  return (await etatInterrupteurGarde(db)) === "allume";
}

/**
 * Verdict n° 3 (C3) : l'interrupteur, avec la panne distinguée de l'extinction. Pour une demande qui SUIT le régime,
 * « éteint » comme « illisible » échouent FERMÉS (aucune coordonnée, la Société reprend) : [X].15 ne permet le retour à
 * la version 1 qu'avec trente jours de préavis, et une lecture en échec ne prouve pas qu'on y est revenu.
 * Verdict n° 4 (point 4) : « éteint » et « illisible » sont ÉQUIVALENTS en production (`interrupteurs.ts` ne lève jamais :
 * son `catch` rend éteint) ; le `catch` ci-dessous ne s'exerce que par des doublures de test. Les deux échouent fermés.
 */
export async function etatInterrupteurGarde(
  db: Db = prisma,
): Promise<"allume" | "eteint" | "illisible"> {
  try {
    return (await interrupteurEquipeActif(CLES_EQUIPE.gardeDemandes, db as typeof prisma))
      ? "allume"
      : "eteint";
  } catch {
    return "illisible";
  }
}

/**
 * Cette demande suit-elle le régime garde ? Le régime est FIGÉ à la réception et ne vaut que si l'apporteur a accepté
 * le nouvel avenant avant la réception (lot L8, pas encore écrit) : tant que ce lot n'existe pas, la réponse est
 * toujours « non ». Fonction asynchrone pour que L8 y branche la lecture de l'avenant sans changer les appelants.
 */
export type RegimeDemande = "garde_v3" | "appel_v4" | null;

/** Réponse de `regimeDemande` : seul « garde_v3 » fait suivre le régime garde (l'ancienne forme booléenne reste lue par les doublures). */
function suitLaGarde(r: unknown): boolean {
  return r === "garde_v3" || r === true;
}

/**
 * Le client dont `regimeDemande` a besoin (global ou transaction). `teamPageAvenant` et `emailLog` servent à
 * `avenantAppelEnVigueur` : facultatifs pour les doublures, leur absence rend « pas en vigueur » (fermé).
 */
type DbRegime = Pick<typeof prisma, "apporteurReseau" | "apporteurAvenant" | "siteSetting"> &
  Partial<
    Pick<typeof prisma, "apporteurReseauRetrait" | "teamPageAvenant" | "emailLog" | "emailOutbox">
  >;

/** Lecture de l'avenant de l'option d'appel : injectable dans les tests pour éprouver la réception. */
export type AvenantAppelEnVigueur = (
  apporteurId: string,
  date: Date,
  db: DbRegime,
) => Promise<boolean>;

/**
 * L'avenant de l'option d'appel (`team_page_avenants`, version `option-appel-v1`) est-il en vigueur pour cet
 * apporteur à `date` ? Vrai SEULEMENT si une ligne de cette version :
 *  · a été acceptée (`accepte_at` posé) ;
 *  · a été NOTIFIÉE strictement avant `date` (article 15.1 : `preuve.notifieAt`, ou à défaut le premier envoi
 *    réussi du journal des e-mails, cf. `notification-appel.ts`) ;
 *  · n'est pas finie à `date` (statut `retire` avec `retire_at` <= `date`, article 15.4).
 * Le contrat terminé (`resilie_at` <= `date`) l'arrête aussi ; pendant le préavis, il reste en vigueur
 * (article 15.5). Toute erreur de lecture, tout délégué absent : faux. Lit UNIQUEMENT par `db` (transaction).
 * Ne JAMAIS lire `apporteur_avenants.version_cible` pour cela : cette colonne ne porte qu'un numéro de version
 * du contrat. Ne lit jamais `demandes-page-v1` : les deux avenants sont étanches.
 */
export async function avenantAppelEnVigueur(
  apporteurId: string,
  date: Date,
  db: DbRegime,
): Promise<boolean> {
  try {
    if (!(date instanceof Date) || !Number.isFinite(date.getTime())) return false;
    const avenants = db.teamPageAvenant;
    if (typeof avenants?.findMany !== "function") return false;
    const lignes = await avenants.findMany({
      where: {
        apporteurId,
        version: VERSION_AVENANT_APPEL,
        statut: { in: ["accepte", "retire"] },
        accepteAt: { not: null, lt: date },
      },
      select: { id: true, statut: true, preuve: true, retireAt: true },
      orderBy: { accepteAt: "asc" },
    });
    if (lignes.length === 0) return false;
    const a = await db.apporteurReseau.findUnique({
      where: { id: apporteurId },
      select: { resilieAt: true },
    });
    if (!a) return false;
    if (a.resilieAt && a.resilieAt.getTime() <= date.getTime()) return false;
    for (const l of lignes) {
      if (l.statut === "retire" && (!l.retireAt || l.retireAt.getTime() <= date.getTime()))
        continue;
      let notifieAt = lireNotifieAt(l.preuve);
      if (!notifieAt && db.emailLog && typeof db.emailLog.findFirst === "function") {
        notifieAt = await envoiReussiDansLeJournal(l.id, {
          emailLog: db.emailLog,
          ...(db.emailOutbox ? { emailOutbox: db.emailOutbox } : {}),
        });
      }
      if (notifieAt && notifieAt.getTime() < date.getTime()) return true;
    }
    return false;
  } catch {
    return false;
  }
}

/**
 * Le régime d'une demande reçue à `recueAt`. « appel_v4 » seulement si, ensemble :
 *  · la réception est en service : `equipe.appel_reception` ET `equipe.garde_demandes` allumés (clé absente, mal formée ou illisible = éteint = `null`) ;
 *  · l'apporteur est actif : contrat signé et pas retiré du réseau ;
 *  · son avenant de l'option d'appel est en vigueur à la réception (`avenantAppelEnVigueur`).
 * Toute erreur de lecture rend `null` : fermé, jamais « appel_v4 ».
 * « garde_v3 » n'est jamais rendu ici (aucun écrivain de ce régime n'existe encore).
 */
export async function regimeDemande(
  apporteurId: string | null | undefined,
  recueAt: Date,
  db: DbRegime = prisma,
  avenantEnVigueur: AvenantAppelEnVigueur = avenantAppelEnVigueur,
): Promise<RegimeDemande> {
  if (!apporteurId) return null;
  try {
    return await lireRegimeAppel(apporteurId, recueAt, db, avenantEnVigueur);
  } catch {
    // Fermé : une lecture en échec ne prouve ni l'interrupteur, ni l'avenant, ni l'apporteur actif.
    return null;
  }
}

async function lireRegimeAppel(
  apporteurId: string,
  recueAt: Date,
  db: DbRegime,
  avenantEnVigueur: AvenantAppelEnVigueur,
): Promise<RegimeDemande> {
  // Une seule règle « réception réellement en service » (les deux interrupteurs), la même que le contrôle au départ.
  if (
    !(await receptionAppelEnService(db as never, (cle) =>
      interrupteurEquipeActif(cle as never, db as typeof prisma),
    ))
  )
    return null;
  const a = await db.apporteurReseau.findUnique({
    where: { id: apporteurId },
    select: { statut: true },
  });
  if (a?.statut !== "signe") return null;
  // Délégué absent : on ne peut rien prouver, donc échec fermé (l'appelant retombe sur l'ancien régime).
  if (typeof db.apporteurReseauRetrait?.findFirst !== "function")
    throw new Error("delegue apporteurReseauRetrait absent");
  try {
    const retrait = await db.apporteurReseauRetrait.findFirst({
      where: { apporteurId, remisLe: null },
      select: { apporteurId: true },
    });
    if (retrait) return null;
  } catch (e) {
    // Table des retraits absente (worker en avance sur la migration) : on ne peut pas prouver que l'apporteur est actif.
    if (!codeAbsent(e)) throw e;
    return null;
  }
  return (await avenantEnVigueur(apporteurId, recueAt, db)) ? REGIME_APPEL_V4 : null;
}

/** Demi-journées fermées (24 et 31/12 si personne n'est là), lues dans le réglage de permanence. Vide sur toute erreur. */
export async function lireDemiJourneesFermees(
  db: Pick<Db, "siteSetting"> = prisma,
): Promise<string[]> {
  try {
    const l = await db.siteSetting.findUnique({
      where: { key: CLE_PERMANENCE },
      select: { value: true },
    });
    const v = l?.value as { demiJourneesFermees?: unknown } | null | undefined;
    const liste = v?.demiJourneesFermees;
    return Array.isArray(liste)
      ? liste.filter((x): x is string => typeof x === "string" && /^\d{4}-\d{2}-\d{2}$/.test(x))
      : [];
  } catch {
    return [];
  }
}

export interface LigneAGarder {
  id: string;
  memberId: string;
  apporteurId: string | null;
  siren: string | null;
  siret?: string | null;
  /**
   * Régime écrit sur la ligne à la création (`null` ou absent : aucun régime écrit). Pour « appel_v4 », il est lu
   * tel quel, jamais recalculé ; pour les autres, `poserGarde` le décide par `regimeDemande`, dont la lecture est
   * fermée : une lecture en échec rend « aucun régime », jamais « appel_v4 ».
   */
  regime?: string | null;
}

export type IssuePoseGarde =
  | { statut: "hors_regime" }
  | { statut: "garde"; gardeJusquAt: Date; promesseClientAt: Date }
  | { statut: "prise_en_charge" }
  | { statut: "doublon" }
  | { statut: "non_ecrit" };

/**
 * La ligne n'a pas de régime, OU l'application l'a déjà écrit à la création (verdict n° 3, C3 : une demande qui suit le
 * régime naît avec `regime`, pour que l'espace la masque même si cette pose échoue ensuite).
 */
const REGIME_LIBRE_OU_POSE = { OR: [{ regime: null }, { regime: REGIME_GARDE }] };

/** L'écriture de la reprise seule (sans trace) : réutilisée dans une transaction, où une trace ratée ne doit rien casser. */
async function ecrireReprise(
  db: Db,
  ligne: LigneAGarder,
  recueAt: Date,
  regime: string = REGIME_GARDE,
  motif: string = MOTIF_OFFRE_CADUQUE,
): Promise<boolean> {
  // L'heure annoncée au client est écrite aussi quand l'équipe reprend tout de suite : sans elle, la ligne reprise
  // n'a aucune heure à lire. Même calendrier que l'offre.
  const promesseClientAt = promesseClient(
    heureLimiteGarde(recueAt),
    await lireDemiJourneesFermees(db),
  );
  const n = await db.teamMemberDemande.updateMany({
    where: {
      id: ligne.id,
      ...(regime === REGIME_GARDE ? REGIME_LIBRE_OU_POSE : { regime }),
      repriseAt: null,
      rappelPersonneAt: null,
      rappelAxionAt: null,
    },
    data: {
      regime,
      repriseAt: recueAt,
      repriseMotif: motif,
      reprisePar: "systeme",
      promesseClientAt,
    },
  });
  return n.count === 1;
}

async function tracerReprise(
  db: Db,
  ligne: LigneAGarder,
  motif: string = MOTIF_OFFRE_CADUQUE,
): Promise<void> {
  await tracer(db, ligne.memberId, "demande.reprise", "systeme", {
    demandeId: ligne.id,
    motif,
  });
}

async function reprendreTout(
  db: Db,
  ligne: LigneAGarder,
  recueAt: Date,
  regime: string = REGIME_GARDE,
): Promise<boolean> {
  if (!(await ecrireReprise(db, ligne, recueAt, regime))) return false;
  await tracerReprise(db, ligne);
  return true;
}

async function tracer(
  db: Pick<Db, "teamMemberEvent">,
  memberId: string,
  action: string,
  actor: string,
  details: { [k: string]: string | number | boolean | null },
): Promise<void> {
  try {
    await db.teamMemberEvent.create({ data: { memberId, action, actor, details } });
  } catch {
    // La trace manque, l'écriture est faite : on ne défait rien.
  }
}

const JOUR_MS = 86_400_000;
/** Durée d'une réservation en cours (60 jours, cycle de la présentation). */
const RESERVATION_MS = 60 * JOUR_MS;

/**
 * Cet apporteur tient-il déjà, pour la MÊME entreprise, une garde en cours ou une réservation encore en cours ?
 * Entreprise = SIREN, sinon empreinte de l'e-mail du client. Un clic ancien (réservation échue) ne compte plus.
 */
export async function gardeOuReservationEnCours(
  db: Pick<Db, "teamMemberDemande" | "submission">,
  e: {
    apporteurId: string;
    siren: string | null;
    empreinteEmail: string | null;
    saufId: string;
    maintenant: Date;
  },
): Promise<boolean> {
  return (await offreOuReservationEnCours(db, e)) !== null;
}

/** La garde ou la réservation en cours (l'offre d'origine d'un doublon), avec son heure limite ; `null` si aucune. */
async function offreOuReservationEnCours(
  db: Pick<Db, "teamMemberDemande" | "submission">,
  e: {
    apporteurId: string;
    siren: string | null;
    empreinteEmail: string | null;
    saufId: string;
    maintenant: Date;
  },
): Promise<{ id: string; gardeJusquAt?: Date | null } | null> {
  let entreprise: Record<string, unknown>;
  if (e.siren) {
    entreprise = { siren: e.siren };
  } else if (e.empreinteEmail) {
    const subs = await db.submission.findMany({
      where: { contactEmailHash: e.empreinteEmail },
      select: { id: true },
      take: 50,
    });
    if (subs.length === 0) return null;
    entreprise = { submissionId: { in: subs.map((x) => x.id) } };
  } else {
    return null;
  }
  const deja = await db.teamMemberDemande.findFirst({
    where: {
      apporteurId: e.apporteurId,
      ...entreprise,
      id: { not: e.saufId },
      regime: { in: [REGIME_GARDE, REGIME_APPEL_V4] },
      repriseAt: null,
      // Une VRAIE offre (promesse client posée) : un autre doublon n'est jamais l'origine.
      promesseClientAt: { not: null },
      OR: [
        { gardeJusquAt: { gt: e.maintenant } },
        { rappelPersonneAt: { gt: new Date(e.maintenant.getTime() - RESERVATION_MS) } },
        // Une option d'appel, même échue, garde la place tant qu'elle n'est pas reprise.
        { regime: REGIME_APPEL_V4, appelEtat: { in: [...APPEL_ETATS_OCCUPANT] } },
      ],
    },
    // Déterministe : l'offre dont l'heure limite est la plus lointaine.
    orderBy: [{ gardeJusquAt: { sort: "desc", nulls: "last" } }, { id: "asc" }],
    select: { id: true, gardeJusquAt: true },
  });
  return deja;
}

/**
 * À la réception : pose le régime et l'heure limite de l'offre, ou donne tout de suite la main à Axion-IA.com.
 *  · régime éteint ou non applicable : `hors_regime`, RIEN n'est écrit ;
 *  · une autre personne occupe déjà l'entreprise : prise en charge par la Société tout de suite, sans offre (le conflit
 *    se tranche ICI, pas à l'acceptation) ;
 *  · offre ou réservation déjà en cours pour la même entreprise (SIREN, sinon empreinte d'e-mail) : la demande est
 *    rattachée avec sa propre échéance (sans elle, personne ne la traiterait jamais) ;
 *  · sinon : offre posée (heure limite et heure annoncée au client).
 * Jamais bloquant pour l'appelant : toute erreur rend `non_ecrit`.
 */
export async function poserGarde(
  ligne: LigneAGarder,
  recueAt: Date,
  empreinteEmail: string | null = null,
  db: Db = prisma,
  /** Injectable pour les tests : tant que L8 n'existe pas, `regimeDemande` rend toujours « non ». */
  suitLeRegime: (
    apporteurId: string | null | undefined,
    recueAt: Date,
  ) => Promise<RegimeDemande | boolean> = regimeDemande,
): Promise<IssuePoseGarde> {
  try {
    // Régime « appel_v4 » : celui de la LIGNE, écrit à la création sous interrupteur allumé ; jamais recalculé ici.
    if (ligne.regime === REGIME_APPEL_V4)
      return await poserAppel(db, ligne, recueAt, empreinteEmail);
    // Verdict n° 3 (C3) : le RÉGIME se décide d'abord, l'interrupteur ensuite. Hors régime, l'interrupteur ne compte pas.
    if (!ligne.apporteurId || !suitLaGarde(await suitLeRegime(ligne.apporteurId, recueAt))) {
      return { statut: "hors_regime" };
    }
    // Verdict n° 2 (B1) : AUCUNE offre sans SIREN. Une acceptation sans SIREN n'aurait aucune réservation à créer
    // (rien ne la créerait ensuite) : la promesse « la réservation compte depuis votre acceptation » serait sans
    // mécanisme. Sans SIREN, la demande suit donc le parcours habituel (« hors_regime », rien n'est écrit).
    if (!ligne.siren) return { statut: "hors_regime" };

    // Sous régime, interrupteur éteint ou illisible : échec FERMÉ. Aucune coordonnée ne sort, aucune fenêtre de 4 h : la
    // Société reprend la demande (écrit sur la ligne), et la lecture de l'espace la masque.
    if ((await etatInterrupteurGarde(db)) !== "allume") {
      return (await reprendreTout(db, ligne, recueAt))
        ? { statut: "prise_en_charge" }
        : { statut: "non_ecrit" };
    }

    if (
      await occupeeParUnAutre(db, {
        siren: ligne.siren,
        siret: ligne.siret ?? null,
        apporteurId: ligne.apporteurId,
        maintenant: recueAt,
      })
    ) {
      return (await reprendreTout(db, ligne, recueAt))
        ? { statut: "prise_en_charge" }
        : { statut: "non_ecrit" };
    }

    const origine = await offreOuReservationEnCours(db, {
      apporteurId: ligne.apporteurId,
      siren: ligne.siren,
      empreinteEmail,
      saufId: ligne.id,
      maintenant: recueAt,
    });
    if (origine) {
      // Rattachée, mais avec SA propre échéance (`passerEcheances` la voit) : celle de l'offre d'origine si elle court
      // encore. Sans promesse client : aucun bouton (« rien de plus à faire »), fermée sans prise en charge ni alerte.
      const limiteOrigine = origine.gardeJusquAt;
      const n = await db.teamMemberDemande.updateMany({
        where: { id: ligne.id, ...REGIME_LIBRE_OU_POSE, gardeJusquAt: null, repriseAt: null },
        data: {
          regime: REGIME_GARDE,
          gardeJusquAt:
            limiteOrigine instanceof Date && limiteOrigine.getTime() > recueAt.getTime()
              ? limiteOrigine
              : heureLimiteGarde(recueAt),
        },
      });
      return n.count === 1 ? { statut: "doublon" } : { statut: "non_ecrit" };
    }

    const gardeJusquAt = heureLimiteGarde(recueAt);
    const promesseClientAt = promesseClient(gardeJusquAt, await lireDemiJourneesFermees(db));
    const n = await db.teamMemberDemande.updateMany({
      where: { id: ligne.id, ...REGIME_LIBRE_OU_POSE, gardeJusquAt: null, repriseAt: null },
      data: { regime: REGIME_GARDE, gardeJusquAt, promesseClientAt },
    });
    return n.count === 1
      ? { statut: "garde", gardeJusquAt, promesseClientAt }
      : { statut: "non_ecrit" };
  } catch (e) {
    if (!codeAbsent(e)) console.error("[demandes-garde] garde non posée");
    return { statut: "non_ecrit" };
  }
}

/**
 * Réception sous le régime « appel_v4 », en UNE transaction Serializable relancée sur conflit :
 *  · verrou (SIREN puis demande) en toute première requête ; tout est lu avec `tx` ; l'heure est relue à chaque essai ;
 *  · interrupteur éteint ou illisible, entreprise occupée par une autre personne (présentation, option, offre ouverte,
 *    prise en charge vivante) ou entreprise de l'apporteur lui-même : la demande est rendue à l'équipe, SANS nouvelle prise
 *    en charge ni offre, et sans nommer personne ;
 *  · offre déjà ouverte chez le même apporteur : rattachée avec sa propre échéance (comme le régime garde) ;
 *  · sinon : heure limite (calendrier existant) et heure annoncée au client ; `fenetreRappelFinAt` reste VIDE.
 */
async function poserAppel(
  db: Db,
  ligne: LigneAGarder,
  recueAt: Date,
  empreinteEmail: string | null,
  horloge: () => Date = () => new Date(),
): Promise<IssuePoseGarde> {
  const racine = db as unknown as Pick<typeof prisma, "$transaction">;
  const r = await avecRelanceSerialisation(() =>
    racine.$transaction(async (tx) => {
      await verrouillerDemande(tx as never, {
        siren: ligne.siren,
        demandeId: ligne.id,
        avecDemande: true,
      });
      const t = tx as unknown as Db;
      const maintenant = horloge();
      const row = await t.teamMemberDemande.findUnique({
        where: { id: ligne.id },
        select: {
          regime: true,
          repriseAt: true,
          gardeJusquAt: true,
          apporteurId: true,
          siren: true,
          siret: true,
        },
      });
      if (!row || row.regime !== REGIME_APPEL_V4 || row.repriseAt || row.gardeJusquAt)
        return { issue: { statut: "non_ecrit" } as IssuePoseGarde, tracer: null };
      const apporteurId = row.apporteurId;
      if (!apporteurId) return { issue: { statut: "non_ecrit" } as IssuePoseGarde, tracer: null };
      const siren = row.siren;

      let aLEquipe = false;
      let motifReprise = MOTIF_OCCUPEE_A_LA_RECEPTION;
      try {
        // Relu SANS cache, dans la transaction : un interrupteur éteint est vu tout de suite (le cache dure 30 s).
        aLEquipe = !(await receptionAppelEnService(t as never));
      } catch {
        aLEquipe = true;
      }
      // Réception hors service (ou illisible) à la pose : aucune entreprise n'est suivie, donc « sans offre », jamais
      // « entreprise déjà suivie ».
      if (aLEquipe) motifReprise = MOTIF_APPEL_SANS_OFFRE;
      let sirenApporteur: string | null | undefined;
      let registreInconnu = false;
      if (!aLEquipe) {
        const a = await t.apporteurReseau.findUnique({
          where: { id: apporteurId },
          select: { siren: true },
        });
        sirenApporteur = a?.siren;
        // Sans SIREN : aucune offre, sans nommer personne.
        if (!/^\d{9}$/.test((sirenApporteur ?? "").trim())) {
          aLEquipe = true;
          motifReprise = MOTIF_APPEL_SANS_OFFRE;
        }
      }
      if (!aLEquipe) {
        // Activité de l'entreprise de l'apporteur : l'état DÉJÀ ENREGISTRÉ par le contrôle périodique du registre public
        // (`controle-registre.ts`), lu dans la transaction ; aucun appel réseau ici. Fermée : aucune offre, sans nommer
        // personne. Inconnu (aucun contrôle, ou « introuvable ») : l'offre est posée et l'équipe est alertée après.
        const etat = await etatRegistreApporteur(t, apporteurId);
        if (etat === "fermee") {
          aLEquipe = true;
          motifReprise = MOTIF_APPEL_SANS_OFFRE;
        } else if (etat === "inconnu") {
          registreInconnu = true;
        }
      }
      if (!aLEquipe && siren) {
        aLEquipe =
          (await perimetreOccupe(
            t as never,
            { siren, siret: row.siret, entreprise: row.siret === null },
            maintenant,
            { saufApporteurId: apporteurId, saufDemandeId: ligne.id },
          )) ||
          (await offreOuOptionOuverte(t as never, {
            siren,
            siret: row.siret,
            saufApporteurId: apporteurId,
            saufDemandeId: ligne.id,
            maintenant,
          })) ||
          memeEntrepriseQueLApporteur(sirenApporteur, siren);
      }
      if (aLEquipe) {
        return (await ecrireReprise(t, ligne, recueAt, REGIME_APPEL_V4, motifReprise))
          ? { issue: { statut: "prise_en_charge" } as IssuePoseGarde, tracer: motifReprise }
          : { issue: { statut: "non_ecrit" } as IssuePoseGarde, tracer: null };
      }

      const origine = await offreOuReservationEnCours(t, {
        apporteurId,
        siren,
        empreinteEmail,
        saufId: ligne.id,
        maintenant,
      });
      if (origine) {
        const limiteOrigine = origine.gardeJusquAt;
        const n = await t.teamMemberDemande.updateMany({
          where: { id: ligne.id, regime: REGIME_APPEL_V4, gardeJusquAt: null, repriseAt: null },
          data: {
            gardeJusquAt:
              limiteOrigine instanceof Date && limiteOrigine.getTime() > recueAt.getTime()
                ? limiteOrigine
                : heureLimiteGarde(recueAt),
          },
        });
        return {
          issue: (n.count === 1
            ? { statut: "doublon" }
            : { statut: "non_ecrit" }) as IssuePoseGarde,
          tracer: null,
          alerteRegistre: n.count === 1 && registreInconnu ? apporteurId : null,
        };
      }

      const gardeJusquAt = heureLimiteGarde(recueAt);
      const promesseClientAt = promesseClient(gardeJusquAt, await lireDemiJourneesFermees(t));
      const n = await t.teamMemberDemande.updateMany({
        where: { id: ligne.id, regime: REGIME_APPEL_V4, gardeJusquAt: null, repriseAt: null },
        data: { gardeJusquAt, promesseClientAt },
      });
      return {
        issue: (n.count === 1
          ? { statut: "garde", gardeJusquAt, promesseClientAt }
          : { statut: "non_ecrit" }) as IssuePoseGarde,
        tracer: null,
        alerteRegistre: n.count === 1 && registreInconnu ? apporteurId : null,
      };
    }, OPTIONS_SERIALIZABLE),
  ).catch((e: unknown) => {
    if (e instanceof ConflitSerialisationError) return null;
    throw e;
  });
  if (!r) return { statut: "non_ecrit" };
  if (r.tracer) await tracerReprise(db, ligne, r.tracer);
  // APRÈS la transaction : l'offre est posée, l'état au registre de l'apporteur n'est pas connu. Jamais bloquant.
  const aAlerter = "alerteRegistre" in r ? r.alerteRegistre : null;
  if (aAlerter) {
    try {
      await alerterRegistreApporteurInconnu({
        apporteurId: aAlerter,
        lienConsole: `${SITE_URL.replace(/\/+$/, "")}${adminPath("fr", `apporteurs/${aAlerter}`)}`,
      });
    } catch {
      // L'alerte se perd, l'offre reste : la console montre le registre en défaut.
    }
  }
  return r.issue;
}

/**
 * L'état de l'entreprise de l'apporteur au registre public, tel que le dernier contrôle périodique l'a ENREGISTRÉ
 * (`apporteur_controles_registre`). « fermee » : inactive connue. « active » : active connue. Tout le reste (aucune
 * ligne, « introuvable », valeur inattendue, délégué absent) : « inconnu ». Lu avec le client de la transaction.
 */
export async function etatRegistreApporteur(
  t: Pick<Db, "apporteurControleRegistre">,
  apporteurId: string,
): Promise<"active" | "fermee" | "inconnu"> {
  if (!t.apporteurControleRegistre) return "inconnu";
  const l = await t.apporteurControleRegistre.findUnique({
    where: { apporteurId },
    select: { etat: true },
  });
  if (l?.etat === "fermee") return "fermee";
  if (l?.etat === "active") return "active";
  return "inconnu";
}

// ── Passage planifié ────────────────────────────────────────────────────────────────────────────────────────────

/** E-mail de rappel à l'apporteur (une heure avant la fin de l'offre, s'il l'a demandé). Valeurs déjà mises en forme. */
export interface MailGarde {
  apporteurId: string;
  demandeId: string;
  etape: "rappel";
  destinataire: string;
  entreprise: string;
  limite: string;
}

/** Les textes et les envois sont ceux du lot L5 (`emails-garde.ts`) : un seul jeu de gabarits. */
const envoyerMailGarde = (m: MailGarde): Promise<string> =>
  envoyerEmailApporteurGarde({
    gabarit: "garde-collaborateur-rappel",
    apporteurId: m.apporteurId,
    destinataire: m.destinataire,
    demandeId: m.demandeId,
    donnees: {
      entreprise: m.entreprise,
      limite: m.limite,
    },
  });

/** Auteur et motif de la prise en charge créée par la caducité (art. 3.5, règle commune, ne vise personne). */
export const PRISE_EN_CHARGE_PAR = "systeme";
export const PRISE_EN_CHARGE_MOTIF = "offre caduque";

export interface DependancesGardes {
  envoyer: (m: MailGarde) => Promise<string>;
  alerter: typeof alerterDemandeNonRappelee;
  /** La prise en charge de l'article 3.5, datée de l'heure limite (même verrou par SIREN que les autres écrivains). */
  priseEnCharge: (
    siren: string,
    siret: string | null,
    limite: Date,
  ) => Promise<{ ok: true } | { ok: false; motif: string }>;
}

const DEPENDANCES: DependancesGardes = {
  envoyer: envoyerMailGarde,
  alerter: alerterDemandeNonRappelee,
  priseEnCharge: (siren, siret, limite) =>
    prendreEnCharge(siren, siret, PRISE_EN_CHARGE_PAR, PRISE_EN_CHARGE_MOTIF, limite),
};

interface Identite {
  prenom: string;
  email: string | null;
  entreprise: string;
  prenomPersonne: string;
}

async function lireIdentite(
  db: Db,
  l: { apporteurId: string | null; memberId: string; submissionId: string },
): Promise<Identite> {
  const [a, s, m] = await Promise.all([
    l.apporteurId
      ? db.apporteurReseau.findUnique({
          where: { id: l.apporteurId },
          select: { prenom: true, email: true },
        })
      : null,
    db.submission.findUnique({
      where: { id: l.submissionId },
      select: { companyName: true },
    }),
    db.teamMember.findUnique({ where: { id: l.memberId }, select: { firstName: true } }),
  ]);
  return {
    prenom: (a?.prenom ? decryptPii(a.prenom) : "").trim(),
    email: a?.email ? decryptPii(a.email) || null : null,
    entreprise: s?.companyName?.trim() || "l'entreprise",
    prenomPersonne: m?.firstName?.trim() || "la personne",
  };
}

/** Succès d'un envoi pour la réservation de ligne : l'e-mail est en file ou garé en validation. */
const envoiAccepte = (r: string) => r === "envoye" || r === "en-validation";

/** Note au journal d'équipe l'issue EXACTE du rappel (la console la lit). Jamais bloquant, aucune donnée personnelle. */
async function noterRappel(
  db: Db,
  l: { id: string; memberId: string },
  statut: "envoye" | "non_envoye_retenu" | "non_envoye_sans_adresse",
): Promise<void> {
  try {
    await db.teamMemberEvent.create({
      data: {
        memberId: l.memberId,
        action: "demande.rappel_offre",
        actor: "systeme",
        details: { demandeId: l.id, statut },
      },
    });
  } catch {
    console.error("[demandes-garde] issue du rappel non écrite");
  }
}

/**
 * (a) Rappel à l'apporteur, une heure avant la fin de l'offre, SEULEMENT s'il l'a demandé (case non cochée par défaut).
 * Ligne réservée AVANT la mise en file.
 */
async function passerRappels(maintenant: Date, db: Db, dep: DependancesGardes): Promise<number> {
  const abonnes = await apporteursAvecRappel(db);
  if (abonnes.length === 0) return 0;
  const lignes = await db.teamMemberDemande.findMany({
    where: {
      regime: REGIME_GARDE,
      apporteurId: { in: abonnes },
      rappelGardeEnvoyeAt: null,
      rappelPersonneAt: null,
      repriseAt: null,
      // Un doublon (sans promesse client) n'a pas d'offre à accepter : aucun rappel.
      promesseClientAt: { not: null },
      gardeJusquAt: { gt: maintenant, lte: new Date(maintenant.getTime() + 2 * 3_600_000) },
    },
    select: { id: true, memberId: true, apporteurId: true, submissionId: true, gardeJusquAt: true },
    orderBy: { gardeJusquAt: "asc" },
    take: LOT,
  });
  let rappels = 0;
  for (const l of lignes) {
    try {
      if (!l.gardeJusquAt || heureRappelAvant(l.gardeJusquAt).getTime() > maintenant.getTime())
        continue;
      const r = await db.teamMemberDemande.updateMany({
        where: {
          id: l.id,
          regime: REGIME_GARDE,
          rappelGardeEnvoyeAt: null,
          rappelPersonneAt: null,
          repriseAt: null,
          promesseClientAt: { not: null },
          gardeJusquAt: { gt: maintenant },
        },
        data: { rappelGardeEnvoyeAt: maintenant },
      });
      if (r.count !== 1) continue;
      let accepte = false;
      try {
        const id = await lireIdentite(db, l);
        if (l.apporteurId && id.email) {
          const envoi = await dep.envoyer({
            apporteurId: l.apporteurId,
            demandeId: l.id,
            etape: "rappel",
            destinataire: id.email,
            entreprise: id.entreprise,
            limite: libelleLimite(l.gardeJusquAt, maintenant),
          });
          // Statut EXACT : seule une mise en file (ou un garage en validation) vaut « envoyé ». « retenu » (opposition,
          // rebond) et « fiche retirée » sont définitifs (rien à renvoyer) mais jamais notés « envoyé ». Toute autre
          // réponse (« indisponible », « interrupteur éteint », « données manquantes », vide) libère la ligne.
          if (envoiAccepte(envoi)) {
            accepte = true;
            rappels += 1;
            await noterRappel(db, l, "envoye");
          } else if (envoi === "retenu" || envoi === "fiche-retiree") {
            accepte = true;
            await noterRappel(db, l, "non_envoye_retenu");
          }
        } else {
          accepte = true; // aucune adresse : rien à renvoyer, la ligne est réservée.
          await noterRappel(db, l, "non_envoye_sans_adresse");
        }
      } finally {
        if (!accepte) {
          // La mise en file a échoué : on libère la ligne, le passage suivant réessaie.
          await db.teamMemberDemande
            .updateMany({
              where: { id: l.id, rappelGardeEnvoyeAt: maintenant },
              data: { rappelGardeEnvoyeAt: null },
            })
            .catch(() => undefined);
        }
      }
    } catch (e) {
      if (codeAbsent(e)) throw e;
    }
  }
  return rappels;
}

/**
 * (b) Heure limite passée sans acceptation : l'offre devient caduque, la demande est prise en charge par la Société,
 * selon la règle commune de l'article 3.5 (verdict final G2) : l'entreprise n'est pas déclarable pendant cette prise en
 * charge, pour tous, et la prise en charge est DATÉE DE L'HEURE LIMITE (pas de l'heure du passage). Idempotente (même
 * verrou par SIREN ; une prise en charge déjà là rend « occupée », rien n'est doublé) et ne vise personne. Ce n'est pas
 * une pénalité : aucun e-mail, aucune perte de commission ailleurs. Une alerte interne prévient la Société (sans
 * identité). Sans SIREN connu, il n'y a rien à bloquer : la demande reste dans la liste « à traiter » de la console.
 */
/**
 * Échecs consécutifs de la prise en charge, par demande (mémoire du processus : un redémarrage repart de zéro, et le
 * passage suivant réessaie de toute façon). À partir du 2e échec, une alerte (nom de l'erreur seulement, aucune
 * identité) : une panne qui dure ne reste plus silencieuse.
 */
const echecsPriseEnCharge = new Map<string, number>();
export const SEUIL_ALERTE_PRISE_EN_CHARGE = 2;

async function passerEcheances(maintenant: Date, db: Db, dep: DependancesGardes): Promise<number> {
  const lignes = await db.teamMemberDemande.findMany({
    where: {
      regime: REGIME_GARDE,
      rappelPersonneAt: null,
      repriseAt: null,
      gardeJusquAt: { lte: maintenant },
    },
    select: {
      id: true,
      memberId: true,
      submissionId: true,
      gardeJusquAt: true,
      promesseClientAt: true,
      siren: true,
      siret: true,
    },
    orderBy: { gardeJusquAt: "asc" },
    take: LOT,
  });
  let reprises = 0;
  for (const l of lignes) {
    try {
      const limite = l.gardeJusquAt;
      if (!limite) continue;
      // Un DOUBLON (sans promesse client) se ferme avec l'offre d'origine : ni prise en charge, ni alerte.
      if (l.promesseClientAt === null) {
        const c = await db.teamMemberDemande.updateMany({
          where: {
            id: l.id,
            regime: REGIME_GARDE,
            rappelPersonneAt: null,
            repriseAt: null,
            promesseClientAt: null,
            gardeJusquAt: { lte: maintenant },
          },
          data: { repriseAt: limite, repriseMotif: MOTIF_DOUBLON_CLOS, reprisePar: "systeme" },
        });
        if (c.count === 1) {
          await tracer(db, l.memberId, "demande.doublon_clos", "systeme", { demandeId: l.id });
        }
        continue;
      }
      // `repriseAt` = l'heure limite, pas l'heure du passage. Écriture conditionnée : une acceptation simultanée
      // l'emporte (même condition côté acceptation : `gardeJusquAt > maintenant`), un seul des deux gagne.
      const n = await db.teamMemberDemande.updateMany({
        where: {
          id: l.id,
          regime: REGIME_GARDE,
          rappelPersonneAt: null,
          repriseAt: null,
          gardeJusquAt: { lte: maintenant },
        },
        data: { repriseAt: limite, repriseMotif: MOTIF_OFFRE_CADUQUE, reprisePar: "systeme" },
      });
      if (n.count !== 1) continue;
      // Règle commune 3.5 : l'entreprise devient « prise en charge par la Société », datée de l'heure limite.
      let sansPrise = false;
      if (l.siren) {
        try {
          const pec = await dep.priseEnCharge(l.siren, l.siret ?? null, limite);
          echecsPriseEnCharge.set(l.id, 0);
          // « occupée » (déjà prise en charge ou autre occupant) : rien à ajouter, la règle s'applique déjà.
          // Tout autre refus (ex. « fenetre_premier_rang ») ne crée AUCUNE prise en charge : on le laisse en trace pour
          // la console, à trancher avec L8 (jamais bloquant ici).
          if (!pec.ok && pec.motif !== "occupee") {
            await tracer(db, l.memberId, "demande.prise_en_charge_refusee", "systeme", {
              demandeId: l.id,
              motif: pec.motif,
            });
          }
        } catch (e) {
          const n = (echecsPriseEnCharge.get(l.id) ?? 0) + 1;
          echecsPriseEnCharge.set(l.id, n);
          if (n >= SEUIL_ALERTE_PRISE_EN_CHARGE && !codeAbsent(e)) {
            signalerErreurReseau("demandes-garde:prise-en-charge-en-echec", e);
          }
          // La prise en charge n'a pas pu s'écrire : on rend la ligne au passage suivant (aucune prise en charge n'existe,
          // aucune acceptation n'est plus possible puisque l'heure est passée).
          await db.teamMemberDemande
            .updateMany({
              where: { id: l.id, repriseAt: limite, repriseMotif: MOTIF_OFFRE_CADUQUE },
              data: { repriseAt: null, repriseMotif: null, reprisePar: null },
            })
            .catch(() => undefined);
          throw e;
        }
      } else {
        sansPrise = true;
      }
      reprises += 1;
      await tracer(db, l.memberId, "demande.reprise", "systeme", {
        demandeId: l.id,
        motif: MOTIF_OFFRE_CADUQUE,
      });
      if (sansPrise) {
        await tracer(db, l.memberId, "demande.prise_en_charge_sans_siren", "systeme", {
          demandeId: l.id,
        });
      }
      await dep
        .alerter({
          demandeId: l.id,
          etape: "reprise",
          motif: "garde_echue",
          // RGPD C7 : aucune identité dans l'alerte Telegram (le lien de la console suffit pour agir).
          lienConsole: `${SITE_URL.replace(/\/+$/, "")}${adminPath("fr", `collaborateurs/demandes/${l.id}`)}`,
        })
        .catch(() => undefined);
    } catch (e) {
      if (codeAbsent(e)) throw e;
      // Jamais bloquant : la ligne suivante est traitée, celle-ci est revue au passage suivant si rien n'a été écrit.
    }
  }
  return reprises;
}

/**
 * Filet : une demande dont le régime est INCONNU de cette version (ni vide, ni garde_v3, ni appel_v4) et dont l'heure limite
 * est passée n'aurait jamais de traitement (aucun passage ne sait la lire). L'équipe la reprend, datée de l'heure limite, et
 * une alerte interne prévient (lien de la console seulement : aucune donnée personnelle). Rien d'autre n'est écrit : ni prise
 * en charge de l'entreprise, ni e-mail. Idempotent. Un régime connu est ignoré, même si le filtre de la base le laissait passer.
 */
const REGIMES_CONNUS = [REGIME_GARDE, "appel_v4", ""] as const;

async function passerRegimesInconnus(
  maintenant: Date,
  db: Db,
  dep: DependancesGardes,
): Promise<number> {
  const lignes = await db.teamMemberDemande.findMany({
    where: {
      regime: { not: null, notIn: [...REGIMES_CONNUS] },
      repriseAt: null,
      gardeJusquAt: { lte: maintenant },
    },
    select: { id: true, memberId: true, gardeJusquAt: true, regime: true },
    orderBy: { gardeJusquAt: "asc" },
    take: LOT,
  });
  const inconnues = lignes.filter(
    (l) => l.regime && !(REGIMES_CONNUS as readonly string[]).includes(l.regime),
  );
  let n = 0;
  for (const l of inconnues) {
    try {
      const limite = l.gardeJusquAt;
      if (!limite || limite.getTime() > maintenant.getTime()) continue;
      const r = await db.teamMemberDemande.updateMany({
        where: {
          id: l.id,
          regime: l.regime as string,
          repriseAt: null,
          gardeJusquAt: { lte: maintenant },
        },
        data: { repriseAt: limite, repriseMotif: MOTIF_OFFRE_CADUQUE, reprisePar: "systeme" },
      });
      if (r.count !== 1) continue;
      n += 1;
      await tracer(db, l.memberId, "demande.reprise", "systeme", {
        demandeId: l.id,
        motif: MOTIF_OFFRE_CADUQUE,
      });
      await dep
        .alerter({
          demandeId: l.id,
          etape: "reprise",
          motif: "garde_echue",
          lienConsole: `${SITE_URL.replace(/\/+$/, "")}${adminPath("fr", `collaborateurs/demandes/${l.id}`)}`,
        })
        .catch(() => undefined);
    } catch (e) {
      if (codeAbsent(e)) throw e;
    }
  }
  return n;
}

/** Délai avant qu'une demande du régime sans heure limite soit reprise (la pose de l'offre suit la création de quelques ms). */
const DELAI_ORPHELINE_MS = 10 * 60_000;

/**
 * Verdict n° 3 (C3) : une demande née sous le régime garde dont la pose de l'offre a échoué (`non_ecrit`) n'a ni heure limite,
 * ni reprise : personne ne la traiterait. Au bout de 10 minutes, la Société la reprend (datée de la réception ; même
 * motif que l'offre caduque, la ligne n'ayant jamais eu d'offre : voir le runbook). Idempotent.
 * Le régime appel_v4 n'est PAS lu ici : sa ligne orpheline est reprise une seule fois, par `echeance-appel.ts`
 * (motif `appel_sans_offre`, sans prise en charge).
 */
async function passerOrphelines(maintenant: Date, db: Db, dep: DependancesGardes): Promise<number> {
  const lignes = await db.teamMemberDemande.findMany({
    where: {
      regime: REGIME_GARDE,
      appelEtat: null,
      gardeJusquAt: null,
      rappelPersonneAt: null,
      repriseAt: null,
      creeAt: { lte: new Date(maintenant.getTime() - DELAI_ORPHELINE_MS) },
    },
    select: { id: true, memberId: true, submissionId: true, creeAt: true },
    orderBy: { creeAt: "asc" },
    take: LOT,
  });
  let n = 0;
  for (const l of lignes) {
    try {
      const r = await db.teamMemberDemande.updateMany({
        where: {
          id: l.id,
          regime: REGIME_GARDE,
          appelEtat: null,
          gardeJusquAt: null,
          rappelPersonneAt: null,
          repriseAt: null,
        },
        data: { repriseAt: l.creeAt, repriseMotif: MOTIF_OFFRE_CADUQUE, reprisePar: "systeme" },
      });
      if (r.count !== 1) continue;
      n += 1;
      await tracer(db, l.memberId, "demande.reprise", "systeme", {
        demandeId: l.id,
        motif: MOTIF_OFFRE_CADUQUE,
      });
      await dep
        .alerter({
          demandeId: l.id,
          etape: "reprise",
          motif: "garde_echue",
          lienConsole: `${SITE_URL.replace(/\/+$/, "")}${adminPath("fr", `collaborateurs/demandes/${l.id}`)}`,
        })
        .catch(() => undefined);
    } catch (e) {
      if (codeAbsent(e)) throw e;
    }
  }
  return n;
}

export async function passerGardes(
  maintenant: Date,
  db: Db = prisma,
  dep: DependancesGardes = DEPENDANCES,
): Promise<ResultatGardes> {
  const resultat: ResultatGardes = { rappels: 0, reprises: 0 };
  try {
    if (!(await gardeActive(db))) {
      // Interrupteur ÉTEINT (décision A) : plus de rappel ni de nouvelle offre. Les offres déjà posées restent prenables
      // jusqu'à leur heure limite (le clic n'est jamais refusé pour cause d'interrupteur), puis se ferment ici. Aucun
      // e-mail à l'apporteur ; l'alerte INTERNE est gardée : c'est le seul signal qu'une demande revient à la Société.
      const muet: DependancesGardes = { ...dep, envoyer: async () => "" };
      resultat.reprises = await passerEcheances(maintenant, db, muet);
      resultat.reprises += await passerOrphelines(maintenant, db, muet);
      resultat.reprises += await passerRegimesInconnus(maintenant, db, muet);
      return resultat;
    }
    resultat.rappels = await passerRappels(maintenant, db, dep);
    resultat.reprises = await passerEcheances(maintenant, db, dep);
    resultat.reprises += await passerOrphelines(maintenant, db, dep);
    resultat.reprises += await passerRegimesInconnus(maintenant, db, dep);
  } catch (e) {
    // Worker en avance sur la migration : table ou colonne absente. Sortie sans bruit.
    if (!codeAbsent(e)) throw e;
  }
  return resultat;
}

export { libelleDate, libelleLimite };
