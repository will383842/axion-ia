/**
 * [Partie B, PR 10 et 11] Affectation automatique d'une entreprise venue d'une page de collaborateur.
 *
 * Règles pures : `affectation-demande-regles.ts` (D11 à D19 ; textes validés le 16/12/2026 : la réservation est datée
 * de la RÉCEPTION si le SIRET est identifié en 5 jours ouvrés au plus, sinon de l'IDENTIFICATION). Ici : lecture, verrou par SIREN, écriture. Jamais bloquant pour l'appelant.
 *
 *  · AVEC SIRET : réservation (`PresentationEntreprise` `reservee`) à la date de réception, même verrou et même
 *    transaction Serializable que l'affectation forcée ; une réservation ANTÉRIEURE d'un autre l'emporte, une entreprise
 *    déjà cliente la fait tomber (la personne n'est jamais informée du nom de l'autre occupant) ;
 *  · SANS SIRET : l'affectation est posée sur la demande (`provisoire`), sans présentation ; le SIRET saisi par la
 *    personne ou complété en console relance l'évaluation, et la réservation naît alors datée de la réception (ou de
 *    l'identification au-delà de 5 jours ouvrés). Le
 *    contrôle « déjà cliente » se fait à ce moment : sans SIRET, aucun registre ne permet de le faire plus tôt ;
 *  · aucune colonne ajoutée : la présentation porte « origine » dans sa `note` (`NOTE_ORIGINE_DEMANDE_PAGE`).
 */
import "server-only";

import { decryptPii, encryptPii } from "@/lib/pii-crypto";
import { prisma } from "@/lib/prisma";
import { hashEmailForLookup } from "@/lib/security/email-hash";
import { entrepriseDejaClienteALaReception } from "@/server/equipe/demandes/entreprise-libre";
import { CLES_EQUIPE, interrupteurEquipeActif } from "@/server/equipe/interrupteurs";

import {
  NOTE_ORIGINE_DEMANDE_PAGE,
  evaluerAffectation,
  horodatageReservation,
  siretRetenu,
  type Affectation,
  type GesteDate,
  type MotifAffectation,
} from "./affectation-demande-regles";
import { avenantDe, collaborateurAffectable } from "./affectation-forcee";
import { lireEtablissementParSiret } from "./annuaire";
import { enregistrerEtablissement, type Etablissement } from "./etablissement-presentation";
import { validationParRendezVousActive } from "./interrupteur-rendez-vous";
import { lireAutresOccupants } from "./occupation";
import {
  finReservation,
  presentationOccupe,
  regleDe,
  versReservationProvisoire,
} from "./regle-attribution";
import { cloreReservationSansDroit, lireReservations } from "./reservation-presentation";
import {
  ConflitSerialisationError,
  OPTIONS_SERIALIZABLE,
  avecRelanceSerialisation,
} from "./serialisation";

export { NOTE_ORIGINE_DEMANDE_PAGE };
/** Version de l'avenant qui rend l'affectation possible (D12). */
export const VERSION_AVENANT_AFFECTATION = "demandes-page-v2";
/**
 * Ligne de suivi (jamais un geste : `gestesDe` l'ignore) qui DATE l'identification du SIRET en console. Sans elle, une
 * réévaluation après une identification tardive verrait le SIRET « présent à la réception » et antidaterait la
 * réservation. La plus ancienne fait foi. Aucune migration : `geste` est une chaîne de 12 caractères au plus.
 */
export const GESTE_SIRET_CONSOLE = "siret_admin";
/** Affectations qui justifient de garder l'empreinte de l'e-mail de l'entreprise (minimisation). */
const AFFECTATIONS_AVEC_EMPREINTE: ReadonlySet<Affectation> = new Set([
  "provisoire",
  "gardee",
  "a_trancher",
]);

export interface OptionsAffectationPage {
  maintenant?: Date;
  /** SIRET complété en console (identifiant d'administrateur dans `parId`, jamais un nom). */
  siretConsole?: string | null;
  parId?: string;
  /**
   * Console : « attribuer » tranche un cas `a_trancher` en faveur de la personne (égalité d'horodatage, ou contrôle
   * impossible). Il ne passe JAMAIS devant une réservation antérieure ni une entreprise avérée déjà cliente.
   */
  arbitrage?: "attribuer";
}

export type ResultatAffectationPage =
  | {
      ok: true;
      affectation: Affectation;
      motif: MotifAffectation | "sans_siret";
      presentationId: string | null;
    }
  | { ok: false; message: string };

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function tableAbsente(e: unknown): boolean {
  const code = (e as { code?: unknown } | null)?.code;
  return code === "P2021" || code === "P2022";
}

/** L'avenant `demandes-page-v2` est-il accepté À la date de réception de la demande ? Table absente : non. */
export async function avenantV2AccepteA(apporteurId: string, recueAt: Date): Promise<boolean> {
  try {
    const l = await prisma.teamPageAvenant.findFirst({
      where: {
        apporteurId,
        version: VERSION_AVENANT_AFFECTATION,
        statut: "accepte",
        accepteAt: { lte: recueAt },
      },
      select: { id: true },
    });
    return l !== null;
  } catch (e) {
    if (tableAbsente(e)) return false;
    throw e;
  }
}

const refus = (message: string): { ok: false; message: string } => ({ ok: false, message });

/**
 * Évalue (ou réévalue) l'affectation d'une demande et l'écrit. Rejouable : à la réception, à la saisie ou à la
 * complétion du SIRET, à chaque geste, à l'échéance de la priorité. `perdue` est terminale.
 */
export async function evaluerEtAppliquerAffectation(
  demandeId: string,
  options: OptionsAffectationPage = {},
): Promise<ResultatAffectationPage> {
  const maintenant = options.maintenant ?? new Date();
  let allume = false;
  try {
    allume = await interrupteurEquipeActif(CLES_EQUIPE.affectationAutoPage);
  } catch {
    allume = false;
  }
  if (!allume) return refus("Cette fonction n'est pas disponible.");

  const d = await prisma.teamMemberDemande.findUnique({
    where: { id: demandeId },
    select: {
      id: true,
      apporteurId: true,
      memberId: true,
      submissionId: true,
      siret: true,
      creeAt: true,
      affectation: true,
      presentationId: true,
    },
  });
  if (!d || !d.apporteurId) return refus("Demande introuvable.");
  const apporteurId = d.apporteurId;
  const recueAt = d.creeAt;
  if (d.affectation === "perdue") {
    return {
      ok: true,
      affectation: "perdue",
      motif: "deja_perdue",
      presentationId: d.presentationId,
    };
  }

  const [avenantV2Accepte, suivis] = await Promise.all([
    avenantV2AccepteA(apporteurId, recueAt),
    prisma.teamMemberSuivi.findMany({
      where: { demandeId },
      orderBy: { gesteAt: "asc" },
      select: { geste: true, gesteAt: true, siret: true },
      take: 200,
    }),
  ]);
  const gestes = gestesDe(suivis);
  // Un SIRET venu de la demande ou de la console est de confiance. Celui que la PERSONNE a saisi ne l'est pas : il
  // n'est confronté à rien, et il serait daté de la réception (D13). Il passe `a_trancher` jusqu'à confirmation en
  // console, jamais réservation directe.
  const siret = siretRetenu(d.siret, options.siretConsole)?.siret ?? null;
  const siretNonConfirme = siret
    ? null
    : (siretRetenu(
        [...suivis].reverse().find((x) => x.siret && x.geste !== GESTE_SIRET_CONSOLE)?.siret,
        null,
      )?.siret ?? null);
  // Date d'identification du SIRET en console, CONSERVÉE (la plus ancienne ; les suivis sont lus dans l'ordre).
  const identifieConsoleAt = suivis.find((x) => x.geste === GESTE_SIRET_CONSOLE)?.gesteAt ?? null;
  const actuelleLue = (d.affectation as Affectation | null) ?? null;
  const nouvelleAffectation = !actuelleLue;

  const s = await prisma.submission.findUnique({
    where: { id: d.submissionId },
    select: { companyName: true, contactName: true, contactEmail: true, contactPhone: true },
  });
  const emailInterlocuteur = s?.contactEmail ? decryptPii(s.contactEmail).trim() : "";
  // Empreinte de recherche seulement (jamais l'adresse) : permet d'effacer la ligne avec l'entreprise (RGPD art. 17).
  const empreinte = EMAIL.test(emailInterlocuteur)
    ? hashEmailForLookup(emailInterlocuteur) || null
    : null;

  // Sans SIRET (ou SIRET non confirmé) : l'affectation est posée sur la demande, sans présentation.
  if (!siret) {
    if (nouvelleAffectation && avenantV2Accepte) {
      const ok = await collaborateurAffectable(apporteurId, maintenant, {
        nouvelleAffectationAuto: true,
      });
      if (!ok) return refus("Collaborateur non affectable (contrat, préavis ou accord retiré).");
    }
    const r = evaluerAffectation({
      avenantV2Accepte,
      recueAt,
      maintenant,
      entrepriseDejaClienteALaReception: false,
      reservationAutreAt: null,
      gestes,
      actuelle: actuelleLue,
    });
    // Un SIRET saisi par la personne n'est jamais de confiance, que la demande soit provisoire OU gardée : une demande
    // gardée sans SIRET n'a passé aucun contrôle « déjà cliente ».
    const aConfirmer =
      siretNonConfirme !== null && (r.affectation === "provisoire" || r.affectation === "gardee");
    const affectation: Affectation = aConfirmer ? "a_trancher" : r.affectation;
    // Écriture CONDITIONNELLE à l'état lu (pas de verrou ici) : une évaluation concurrente (complétion en console,
    // libération) a pu écrire entre-temps, et `perdue` est terminale. Rien n'est réécrit par-dessus.
    const ecrit = await prisma.teamMemberDemande.updateMany({
      where: { id: d.id, affectation: actuelleLue, siret: null, presentationId: null },
      data: {
        affectation,
        affectationAt: maintenant,
        ...(empreinte && AFFECTATIONS_AVEC_EMPREINTE.has(affectation)
          ? { affectationEmpreinteEmail: empreinte }
          : {}),
      },
    });
    if (ecrit.count === 0) {
      const lu = await prisma.teamMemberDemande.findUnique({
        where: { id: d.id },
        select: { affectation: true, presentationId: true },
      });
      if (!lu?.affectation) return refus("Demande modifiée entre-temps : réessayez.");
      return {
        ok: true,
        affectation: lu.affectation as Affectation,
        motif: lu.affectation === "perdue" ? "deja_perdue" : "sans_siret",
        presentationId: lu.presentationId,
      };
    }
    return {
      ok: true,
      affectation,
      motif: aConfirmer ? "siret_a_confirmer" : "sans_siret",
      presentationId: null,
    };
  }

  // Une demande `gardee` le reste ; `perdue` est terminale : seule une affectation qui peut encore créer une
  // réservation exige un collaborateur affectable. Sans avenant, la règle pure répond `aucune` sans autre lecture.
  const besoinAvenant = avenantV2Accepte || actuelleLue === "gardee";
  let regle: ReturnType<typeof regleDe> = null;
  if (besoinAvenant && !d.presentationId) {
    const collaborateur = await collaborateurAffectable(apporteurId, maintenant, {
      nouvelleAffectationAuto: true,
    });
    if (!collaborateur)
      return refus("Collaborateur non affectable (contrat, préavis ou accord retiré).");
    regle = regleDe(
      collaborateur.signature,
      validationParRendezVousActive(),
      await avenantDe(apporteurId),
      maintenant,
    );
  }
  const siren = siret.slice(0, 9);
  // SIRET identifié APRÈS la réception (complété en console) : la date d'identification compte au-delà de 5 jours
  // ouvrés. Elle est relue à chaque réévaluation (ligne `GESTE_SIRET_CONSOLE`) : un SIRET écrit sur la demande par une
  // identification tardive n'est PAS « présent à la réception ». Seul un SIRET reçu avec la demande n'en a pas.
  const identifieAt: Date | null = d.siret
    ? identifieConsoleAt
    : options.siretConsole
      ? maintenant
      : null;
  const horodatage = horodatageReservation(recueAt, identifieAt);
  const moi: Etablissement = { siret, entreprise: false, exclus: [] };

  // Hors transaction (appels réseau, lectures longues) : le contrôle « déjà cliente » est daté de la RÉCEPTION et ne
  // regarde que les pièces commerciales. L'occupation par une autre personne se juge dans la transaction, par
  // l'horodatage seulement. Une présentation déjà liée a passé ce contrôle.
  let dejaCliente: boolean | null = false;
  if (besoinAvenant && !d.presentationId) {
    dejaCliente = await entrepriseDejaClienteALaReception(siret, recueAt);
  }
  let denomination = (s?.companyName ?? "").trim();
  if (besoinAvenant && !d.presentationId && !denomination) {
    const r = await lireEtablissementParSiret(siret);
    if (r.ok) denomination = r.entreprise.denomination ?? "";
  }

  const fait = await avecRelanceSerialisation(() =>
    prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`apporteurs-siren:${siren}`}))`;

      // La demande est relue APRÈS le verrou : une évaluation concurrente a pu poser la présentation ou clore la
      // demande (sinon deux réservations sur le même SIREN après une reprise en sérialisation).
      const frais = await tx.teamMemberDemande.findUnique({
        where: { id: d.id },
        select: { affectation: true, presentationId: true, siret: true },
      });
      if (!frais) return refus("Demande introuvable.");
      // Première identification du SIRET par la console : sa date est conservée AVANT d'écrire le SIRET sur la demande.
      const noterIdentification = async (): Promise<void> => {
        if (d.siret || frais.siret || !options.siretConsole) return;
        await tx.teamMemberSuivi.create({
          data: {
            demandeId: d.id,
            memberId: d.memberId,
            apporteurId,
            geste: GESTE_SIRET_CONSOLE,
            gesteAt: maintenant,
            siret,
          },
        });
      };
      if (frais.affectation === "perdue") {
        return {
          ok: true as const,
          affectation: "perdue" as Affectation,
          motif: "deja_perdue" as MotifAffectation,
          presentationId: frais.presentationId,
        };
      }
      const gestesFrais = gestesDe(
        await tx.teamMemberSuivi.findMany({
          where: { demandeId: d.id },
          orderBy: { gesteAt: "asc" },
          select: { geste: true, gesteAt: true, siret: true },
          take: 200,
        }),
      );
      const actuelle = (frais.affectation as Affectation | null) ?? null;
      const arbitre = options.arbitrage === "attribuer" && actuelle === "a_trancher";

      // Réévaluation d'une réservation déjà posée : sa date (réception ou identification) fait foi.
      const posee = frais.presentationId
        ? await tx.presentationEntreprise.findUnique({
            where: { id: frais.presentationId },
            select: { recueAt: true },
          })
        : null;
      const identifieEffectif =
        posee && posee.recueAt.getTime() > recueAt.getTime() ? posee.recueAt : identifieAt;
      const horodatageEffectif = horodatageReservation(recueAt, identifieEffectif);

      const { autres, reservations } = await lireAutresOccupants(tx, {
        siren,
        saufApporteurId: apporteurId,
        perimetre: moi,
      });
      const manquantes = autres.filter((a) => a.statut === "reservee" && !reservations.has(a.id));
      if (manquantes.length > 0)
        for (const [k, v] of await lireReservations(manquantes.map((a) => a.id)))
          reservations.set(k, v);
      const occupants = autres
        .filter((a) =>
          presentationOccupe(
            a,
            maintenant,
            versReservationProvisoire(a.recueAt, reservations.get(a.id)),
          ),
        )
        .sort((a, b) => a.recueAt.getTime() - b.recueAt.getTime());
      const reservationAutreAt = occupants[0]?.recueAt ?? null;
      // Arbitrage d'une ÉGALITÉ d'horodatage : l'autre réservation est vivante (sinon elle ne serait pas un occupant).
      // L'attribuer ici laisserait deux réservations sur le même SIREN : refus, l'affectation forcée tranche.
      if (
        arbitre &&
        reservationAutreAt &&
        reservationAutreAt.getTime() === horodatageEffectif.getTime()
      )
        return refus(
          "Une autre réservation vivante porte la même date : tranchez par l'affectation forcée.",
        );

      const r = evaluerAffectation({
        avenantV2Accepte,
        recueAt,
        identifieAt: identifieEffectif,
        maintenant,
        // Arbitrage : un humain a vérifié le contrôle impossible ; un « déjà cliente » avéré reste avéré.
        entrepriseDejaClienteALaReception: arbitre && dejaCliente === null ? false : dejaCliente,
        reservationAutreAt,
        gestes: gestesFrais,
        actuelle,
        // Une demande gardée SANS réservation (devenue gardée sans SIRET) n'a jamais passé le contrôle.
        controleDejaFait: frais.presentationId !== null,
      });

      let presentationId = frais.presentationId;
      const vivante = r.affectation === "provisoire" || r.affectation === "gardee";
      if (vivante && !presentationId) {
        const nom = s?.contactName ? decryptPii(s.contactName).trim() : "";
        if (!nom || !EMAIL.test(emailInterlocuteur) || !denomination) {
          // Coordonnées illisibles : rien n'est inventé, un humain tranche.
          await noterIdentification();
          await tx.teamMemberDemande.update({
            where: { id: d.id },
            data: { affectation: "a_trancher", affectationAt: maintenant, siret, siren },
          });
          return {
            ok: true as const,
            affectation: "a_trancher" as Affectation,
            motif: "controle_impossible" as MotifAffectation,
            presentationId: null,
          };
        }
        const tel = s?.contactPhone ? decryptPii(s.contactPhone).trim() || null : null;
        const c = await tx.presentationEntreprise.create({
          data: {
            apporteurId,
            siren,
            statut: "reservee",
            denomination: denomination.slice(0, 250),
            personneNom: encryptPii(nom),
            personneEmail: encryptPii(emailInterlocuteur),
            personneEmailHash: hashEmailForLookup(emailInterlocuteur) || null,
            personneTelephone: tel ? encryptPii(tel) : null,
            // La réception si le SIRET est identifié en 5 jours ouvrés au plus, sinon l'identification.
            recueAt: horodatage,
            // Axion-IA.com répond à l'entreprise : aucune prise de contact « à traiter » n'est ouverte pour elle.
            contactEnvoyeAt: maintenant,
            note: NOTE_ORIGINE_DEMANDE_PAGE,
          },
          select: { id: true },
        });
        await enregistrerEtablissement(c.id, siret, false, tx);
        if (regle !== null) {
          await tx.presentationReservation.create({
            data: { presentationId: c.id, regle, reserveeJusquAt: finReservation(horodatage) },
          });
        }
        presentationId = c.id;
      }
      if ((r.affectation === "perdue" || r.affectation === "aucune") && presentationId) {
        // « Elle cède » / « elle tombe » / plus de droit : la réservation est close, jamais supprimée.
        await tx.presentationEntreprise.updateMany({
          where: { id: presentationId, apporteurId, statut: "reservee" },
          data: { statut: r.motif === "deja_cliente" ? "deja_connue" : "terminee" },
        });
        // Argent : la ligne de réservation est close AUSSI, sinon le passage quotidien reprendrait cette présentation
        // `terminee` (ligne non validée) et créerait une commission pour une entreprise perdue.
        const p =
          posee ??
          (await tx.presentationEntreprise.findUnique({
            where: { id: presentationId },
            select: { recueAt: true },
          }));
        if (p) await cloreReservationSansDroit(presentationId, p.recueAt, tx);
      }
      await noterIdentification();
      await tx.teamMemberDemande.update({
        where: { id: d.id },
        data: {
          affectation: r.affectation,
          affectationAt: maintenant,
          siret,
          siren,
          ...(empreinte && AFFECTATIONS_AVEC_EMPREINTE.has(r.affectation)
            ? { affectationEmpreinteEmail: empreinte }
            : {}),
          ...(presentationId
            ? { presentationId, ...(frais.presentationId ? {} : { declareeAt: horodatage }) }
            : {}),
        },
      });
      return { ok: true as const, affectation: r.affectation, motif: r.motif, presentationId };
    }, OPTIONS_SERIALIZABLE),
  ).catch((err: unknown) => {
    if (err instanceof ConflitSerialisationError)
      return refus("Conflit de concurrence : réessayez dans un instant.");
    throw err;
  });
  if (!fait.ok) return fait;

  return {
    ok: true,
    affectation: fait.affectation,
    motif: fait.motif,
    presentationId: fait.presentationId,
  };
}

/** Sentinelle : la demande a changé entre la lecture et l'écriture, la libération s'annule entière. */
class LiberationPerdue extends Error {}

/**
 * Console : le cas `a_trancher` est LIBÉRÉ (la personne n'obtient pas l'entreprise). `perdue` est terminale : aucune
 * réévaluation ne la rend. La réservation éventuelle est close, jamais supprimée.
 */
export async function libererCasATrancher(
  demandeId: string,
  maintenant: Date = new Date(),
): Promise<{ ok: true } | { ok: false; message: string }> {
  const plusATrancher = "Ce cas n'est plus à trancher.";
  return prisma
    .$transaction(async (tx) => {
      const d = await tx.teamMemberDemande.findUnique({
        where: { id: demandeId },
        select: { affectation: true, presentationId: true, apporteurId: true },
      });
      if (!d || d.affectation !== "a_trancher") return refus(plusATrancher);
      // Argent : l'écriture est CONDITIONNELLE à l'état lu, et passe AVANT la clôture. Une réévaluation concurrente
      // (geste de la personne, attribution en console) a pu poser une réservation entre-temps : l'écraser par
      // « perdue » laisserait cette réservation ouverte, donc une commission possible pour une entreprise libérée.
      // Sur une ligne modifiée entre-temps, Postgres relit la condition après le verrou de ligne : 0 ligne, tout
      // s'annule.
      const ecrit = await tx.teamMemberDemande.updateMany({
        where: { id: demandeId, affectation: "a_trancher", presentationId: d.presentationId },
        data: { affectation: "perdue", affectationAt: maintenant },
      });
      if (ecrit.count !== 1) throw new LiberationPerdue();
      if (d.presentationId && d.apporteurId) {
        await tx.presentationEntreprise.updateMany({
          where: { id: d.presentationId, apporteurId: d.apporteurId, statut: "reservee" },
          data: { statut: "terminee" },
        });
        // Argent : sans clôture de la ligne, le passage quotidien reprendrait la présentation `terminee` (ligne non
        // validée) et créerait une commission pour une entreprise que la personne n'a pas obtenue.
        const p = await tx.presentationEntreprise.findUnique({
          where: { id: d.presentationId },
          select: { recueAt: true, apporteurId: true },
        });
        if (p && p.apporteurId === d.apporteurId)
          await cloreReservationSansDroit(d.presentationId, p.recueAt, tx);
      }
      return { ok: true as const };
    })
    .catch((err: unknown) => {
      if (err instanceof LiberationPerdue) return refus(plusATrancher);
      throw err;
    });
}

function gestesDe(suivis: ReadonlyArray<{ geste: string; gesteAt: Date }>): GesteDate[] {
  return suivis.flatMap((x) =>
    x.geste === "joint" || x.geste === "pas_joint" || x.geste === "prevu"
      ? [{ geste: x.geste, gesteAt: x.gesteAt }]
      : [],
  );
}

/** Appel depuis `enregistrerDemandePage` : jamais bloquant, jamais d'exception. */
export async function affecterApresDemande(demandeId: string, maintenant: Date): Promise<void> {
  try {
    const r = await evaluerEtAppliquerAffectation(demandeId, { maintenant });
    if (!r.ok) return;
  } catch (err) {
    console.error(
      "[affectation-page] non évaluée :",
      (err as { code?: unknown } | null)?.code ?? "erreur",
    );
  }
}
