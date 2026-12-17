/**
 * Moteur du régime « garde » des demandes de clients (lot L3, règle du 16/12/2026).
 *
 * Trois choses, toutes derrière `equipe.garde_demandes` (ÉTEINT par défaut : aucune écriture, aucun e-mail, aucune
 * alerte) :
 *  1. `poserGarde` : à la réception, l'heure limite et l'heure annoncée au client (SOURCE UNIQUE des heures :
 *     `src/lib/equipe/garde-demande.ts`) ;
 *  2. `passerGardes` : passage planifié (tâche existante `demandes-reprise`, toutes les 5 min) — rappel à l'apporteur
 *     une heure avant, puis bascule « à appeler par nous » à l'heure limite, avec blocage de déclaration (donc sans
 *     commission), alerte et e-mail à l'apporteur ;
 *  3. `regimeDemande` : la demande suit-elle ce régime ? Aujourd'hui TOUJOURS non : le régime ne vaut qu'après
 *     l'acceptation du nouvel avenant (lot L8, proposé par le propriétaire seul). Tant que L8 n'existe pas, rien ne
 *     peut entrer dans le régime, même interrupteur allumé.
 *
 * Aucun nouveau type de tâche ni nouvelle forme de charge de tâche (deux conteneurs, app et worker, ne servent pas la
 * même version pendant une heure). Idempotent : chaque écriture est conditionnée par l'état de la ligne ; une ligne est
 * RÉSERVÉE avant toute mise en file d'e-mail (`removeOnComplete` efface les anciens jobId : l'identifiant seul ne
 * protège pas des doublons). Colonne ou table absente (P2021/P2022, migration pas encore passée) : sortie silencieuse.
 * Aucune coordonnée du client ni nom dans les journaux, les alertes ou les jobId.
 *
 * Hors de ce lot : blocage porté à 6 mois (rendez-vous ou commande), garde dans le calcul des commissions (L4), e-mails
 * et pages du client (L5), écrans (L6, L7).
 * Sans `server-only` : tourne dans le worker.
 */
import { alerterDemandeNonRappelee } from "@/features/apporteurs-reseau/alerte-telegram";
import { finReservation } from "@/features/apporteurs-reseau/regle-attribution";
import { adminPath } from "@/lib/admin-path";
import { heureLimiteGarde, heureRappelAvant, promesseClient } from "@/lib/equipe/garde-demande";
import { decryptPii } from "@/lib/pii-crypto";
import { prisma } from "@/lib/prisma";
import { SITE_URL } from "@/lib/site-url";
import { CLES_EQUIPE, interrupteurEquipeActif } from "@/server/equipe/interrupteurs";

import { envoyerEmailApporteurGarde } from "./emails-garde";
import { occupeeParLuiMeme, occupeeParUnAutre } from "./garde-occupation";
import { jourParis, libelleDate, libelleLimite, premierJourDeclarable } from "./garde-libelles";
import {
  REGIME_GARDE,
  apporteurIndisponibleLe,
  creerBlocage,
  lireBlocagesActifs,
} from "./garde-repository";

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
  | "apporteurBlocageDeclaration"
  | "apporteurIndisponibilite"
  | "siteSetting"
>;

export interface ResultatGardes {
  rappels: number;
  reprises: number;
}

function codeAbsent(e: unknown): boolean {
  const code = (e as { code?: unknown } | null)?.code;
  return code === "P2021" || code === "P2022";
}

/** Le régime garde est-il allumé ? Éteint par défaut, sur toute erreur. */
export async function gardeActive(db: Db = prisma): Promise<boolean> {
  try {
    return await interrupteurEquipeActif(CLES_EQUIPE.gardeDemandes, db as typeof prisma);
  } catch {
    return false;
  }
}

/**
 * Cette demande suit-elle le régime garde ? Le régime est FIGÉ à la réception et ne vaut que si l'apporteur a accepté
 * le nouvel avenant avant la réception (lot L8, pas encore écrit) : tant que ce lot n'existe pas, la réponse est
 * toujours « non ». Fonction asynchrone pour que L8 y branche la lecture de l'avenant sans changer les appelants.
 */
export async function regimeDemande(
  _apporteurId: string | null | undefined,
  _recueAt: Date,
): Promise<boolean> {
  return false;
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
}

export type IssuePoseGarde =
  | { statut: "hors_regime" }
  | { statut: "garde"; gardeJusquAt: Date; promesseClientAt: Date }
  | { statut: "indisponible" }
  | { statut: "bloque" }
  | { statut: "doublon" }
  | { statut: "non_ecrit" };

async function reprendreTout(
  db: Db,
  ligne: LigneAGarder,
  recueAt: Date,
  motif: "garde_echue" | "indisponible",
): Promise<boolean> {
  const n = await db.teamMemberDemande.updateMany({
    where: { id: ligne.id, repriseAt: null, rappelPersonneAt: null, rappelAxionAt: null },
    data: { regime: REGIME_GARDE, repriseAt: recueAt, repriseMotif: motif, reprisePar: "systeme" },
  });
  if (n.count !== 1) return false;
  await tracer(db, ligne.memberId, "demande.reprise", "systeme", { demandeId: ligne.id, motif });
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
  let entreprise: Record<string, unknown>;
  if (e.siren) {
    entreprise = { siren: e.siren };
  } else if (e.empreinteEmail) {
    const subs = await db.submission.findMany({
      where: { contactEmailHash: e.empreinteEmail },
      select: { id: true },
      take: 50,
    });
    if (subs.length === 0) return false;
    entreprise = { submissionId: { in: subs.map((x) => x.id) } };
  } else {
    return false;
  }
  const deja = await db.teamMemberDemande.findFirst({
    where: {
      apporteurId: e.apporteurId,
      ...entreprise,
      id: { not: e.saufId },
      regime: REGIME_GARDE,
      repriseAt: null,
      OR: [
        { gardeJusquAt: { gt: e.maintenant } },
        { rappelPersonneAt: { gt: new Date(e.maintenant.getTime() - RESERVATION_MS) } },
      ],
    },
    select: { id: true },
  });
  return deja !== null;
}

/**
 * À la réception : pose le régime et l'heure limite, ou donne tout de suite la main à Axion-IA.com.
 *  · régime éteint ou non applicable : `hors_regime`, RIEN n'est écrit ;
 *  · apporteur absent ce jour-là (interrupteur `equipe.indisponibilites` allumé) : reprise tout de suite, sans garde ;
 *  · blocage de déclaration en cours sur l'entreprise : reprise tout de suite (l'apporteur est informé sans boutons) ;
 *  · une autre personne occupe déjà l'entreprise : reprise tout de suite (le conflit se tranche ICI, pas au clic) ;
 *  · garde ou réservation déjà en cours pour la même entreprise (SIREN, sinon empreinte d'e-mail) : la demande est
 *    rattachée avec sa propre échéance (sans elle, personne ne la reprendrait jamais) ;
 *  · sinon : garde posée (heure limite et heure annoncée au client).
 * Jamais bloquant pour l'appelant : toute erreur rend `non_ecrit`.
 */
export async function poserGarde(
  ligne: LigneAGarder,
  recueAt: Date,
  empreinteEmail: string | null = null,
  db: Db = prisma,
  /** Injectable pour les tests : tant que L8 n'existe pas, `regimeDemande` rend toujours « non ». */
  suitLeRegime: typeof regimeDemande = regimeDemande,
): Promise<IssuePoseGarde> {
  try {
    if (!(await gardeActive(db))) return { statut: "hors_regime" };
    if (!ligne.apporteurId || !(await suitLeRegime(ligne.apporteurId, recueAt))) {
      return { statut: "hors_regime" };
    }

    if (
      (await interrupteurEquipeActif(CLES_EQUIPE.indisponibilites, db as typeof prisma)) &&
      (await apporteurIndisponibleLe(ligne.apporteurId, jourParis(recueAt), db))
    ) {
      return (await reprendreTout(db, ligne, recueAt, "indisponible"))
        ? { statut: "indisponible" }
        : { statut: "non_ecrit" };
    }

    const entreprise = { siren: ligne.siren, empreinteEmail };
    if ((await lireBlocagesActifs(ligne.apporteurId, entreprise, recueAt, db)).length > 0) {
      return (await reprendreTout(db, ligne, recueAt, "garde_echue"))
        ? { statut: "bloque" }
        : { statut: "non_ecrit" };
    }

    if (
      ligne.siren &&
      (await occupeeParUnAutre(db, {
        siren: ligne.siren,
        siret: ligne.siret ?? null,
        apporteurId: ligne.apporteurId,
        maintenant: recueAt,
      }))
    ) {
      return (await reprendreTout(db, ligne, recueAt, "garde_echue"))
        ? { statut: "bloque" }
        : { statut: "non_ecrit" };
    }

    if (
      await gardeOuReservationEnCours(db, {
        apporteurId: ligne.apporteurId,
        siren: ligne.siren,
        empreinteEmail,
        saufId: ligne.id,
        maintenant: recueAt,
      })
    ) {
      // Rattachée, mais avec SA propre échéance : `passerEcheances` la voit, le clic l'accepte.
      const n = await db.teamMemberDemande.updateMany({
        where: { id: ligne.id, regime: null, gardeJusquAt: null, repriseAt: null },
        data: { regime: REGIME_GARDE, gardeJusquAt: heureLimiteGarde(recueAt) },
      });
      return n.count === 1 ? { statut: "doublon" } : { statut: "non_ecrit" };
    }

    const gardeJusquAt = heureLimiteGarde(recueAt);
    const promesseClientAt = promesseClient(gardeJusquAt, await lireDemiJourneesFermees(db));
    const n = await db.teamMemberDemande.updateMany({
      where: { id: ligne.id, regime: null, gardeJusquAt: null, repriseAt: null },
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

// ── Passage planifié ────────────────────────────────────────────────────────────────────────────────────────────

/** E-mail à l'apporteur : « rappel » (une heure avant) ou « reprise » (heure passée). Valeurs déjà mises en forme. */
export interface MailGarde {
  apporteurId: string;
  demandeId: string;
  etape: "rappel" | "reprise";
  destinataire: string;
  entreprise: string;
  /** Nom du contact de l'entreprise (rappel seulement : le gabarit du lot L5 le demande). */
  contact?: string;
  limite: string;
  declarableDes?: string;
}

/** Les textes et les envois sont ceux du lot L5 (`emails-garde.ts`) : un seul jeu de gabarits. */
const envoyerMailGarde = (m: MailGarde): Promise<string> =>
  envoyerEmailApporteurGarde({
    gabarit: m.etape === "rappel" ? "garde-collaborateur-rappel" : "garde-collaborateur-reprise",
    apporteurId: m.apporteurId,
    destinataire: m.destinataire,
    demandeId: m.demandeId,
    donnees: {
      entreprise: m.entreprise,
      limite: m.limite,
      ...(m.contact ? { contact: m.contact } : {}),
      ...(m.declarableDes ? { dateFin: m.declarableDes } : {}),
    },
  });

export interface DependancesGardes {
  envoyer: (m: MailGarde) => Promise<string>;
  alerter: typeof alerterDemandeNonRappelee;
}

const DEPENDANCES: DependancesGardes = {
  envoyer: envoyerMailGarde,
  alerter: alerterDemandeNonRappelee,
};

interface Identite {
  prenom: string;
  email: string | null;
  entreprise: string;
  /** Nom du contact de l'entreprise (gabarit de rappel). */
  contact: string;
  prenomPersonne: string;
}

const IDENTITE_PAR_DEFAUT: Identite = {
  prenom: "",
  email: null,
  entreprise: "l'entreprise",
  contact: "",
  prenomPersonne: "la personne",
};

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
      select: { companyName: true, contactName: true },
    }),
    db.teamMember.findUnique({ where: { id: l.memberId }, select: { firstName: true } }),
  ]);
  return {
    prenom: (a?.prenom ? decryptPii(a.prenom) : "").trim(),
    email: a?.email ? decryptPii(a.email) || null : null,
    entreprise: s?.companyName?.trim() || "l'entreprise",
    contact: s?.contactName ? decryptPii(s.contactName).trim() : "",
    prenomPersonne: m?.firstName?.trim() || "la personne",
  };
}

/** Succès d'un envoi pour la réservation de ligne : l'e-mail est en file ou garé en validation. */
const envoiAccepte = (r: string) => r === "envoye" || r === "en-validation";

/** (a) Rappel à l'apporteur, une heure avant l'heure limite. Ligne réservée AVANT la mise en file. */
async function passerRappels(maintenant: Date, db: Db, dep: DependancesGardes): Promise<number> {
  const lignes = await db.teamMemberDemande.findMany({
    where: {
      regime: REGIME_GARDE,
      rappelGardeEnvoyeAt: null,
      rappelPersonneAt: null,
      repriseAt: null,
      // Un doublon (sans promesse client) est « informé sans boutons » : aucun rappel.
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
            contact: id.contact,
            limite: libelleLimite(l.gardeJusquAt, maintenant),
          });
          // « retenu » (opposition, fiche retirée) : rien à renvoyer au passage suivant ; seul « indisponible » se retente.
          accepte = envoi !== "indisponible";
          if (envoiAccepte(envoi)) rappels += 1;
        } else {
          accepte = true; // aucune adresse : rien à renvoyer, la ligne est réservée.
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

/** (b) Heure limite passée sans clic : « à appeler par nous », blocage, e-mail à l'apporteur, alerte. */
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
      apporteurId: true,
      submissionId: true,
      siren: true,
      gardeJusquAt: true,
      promesseClientAt: true,
      creeAt: true,
    },
    orderBy: { gardeJusquAt: "asc" },
    take: LOT,
  });
  let reprises = 0;
  for (const l of lignes) {
    try {
      const limite = l.gardeJusquAt;
      if (!limite) continue;
      // `repriseAt` = l'heure limite, pas l'heure du passage. Écriture conditionnée : un clic simultané l'emporte
      // (même condition côté clic : `gardeJusquAt > maintenant`), un seul des deux gagne.
      const n = await db.teamMemberDemande.updateMany({
        where: {
          id: l.id,
          regime: REGIME_GARDE,
          rappelPersonneAt: null,
          repriseAt: null,
          gardeJusquAt: { lte: maintenant },
        },
        data: { repriseAt: limite, repriseMotif: "garde_echue", reprisePar: "systeme" },
      });
      if (n.count !== 1) continue;
      reprises += 1;
      await tracer(db, l.memberId, "demande.reprise", "systeme", {
        demandeId: l.id,
        motif: "garde_echue",
      });

      const fin = finReservation(limite);
      if (l.apporteurId) {
        let empreinte: string | null = null;
        if (!l.siren) {
          const s = await db.submission.findUnique({
            where: { id: l.submissionId },
            select: { contactEmailHash: true },
          });
          empreinte = s?.contactEmailHash ?? null;
        }
        // Doublon : l'apporteur tient déjà cette entreprise par une autre demande. Pas de blocage contre lui.
        // Ou par une PRÉSENTATION qu'il a déclarée lui-même (réservée ou protégée à la réception) : il tenait l'entreprise.
        const tientDeja =
          (await gardeOuReservationEnCours(db, {
            apporteurId: l.apporteurId,
            siren: l.siren,
            empreinteEmail: empreinte,
            saufId: l.id,
            maintenant: limite,
          })) ||
          (await occupeeParLuiMeme(db, {
            apporteurId: l.apporteurId,
            siren: l.siren,
            empreinteEmail: empreinte,
            recuAt: l.creeAt,
            maintenant: limite,
          }));
        // Sans SIREN ni empreinte, aucun blocage n'est possible : la demande reste « à appeler par nous ».
        if (!tientDeja && (l.siren || empreinte)) {
          await creerBlocage(
            {
              apporteurId: l.apporteurId,
              siren: l.siren,
              empreinteEmail: empreinte,
              demandeId: l.id,
              motif: "sans_clic",
              debutAt: limite,
              finAt: fin,
            },
            db,
          );
        }
      }

      // La reprise est écrite : l'alerte part MÊME si l'identité ne se lit pas (valeurs par défaut).
      let id: Identite = IDENTITE_PAR_DEFAUT;
      try {
        id = await lireIdentite(db, l);
      } catch (e) {
        if (codeAbsent(e)) throw e;
        console.error("[demandes-garde] identité illisible, alerte sans nom");
      }
      // Doublon (pas de promesse client) : remis à « à appeler par nous » sans e-mail à l'apporteur.
      const doublon = l.promesseClientAt === null;
      if (!doublon && l.apporteurId && id.email) {
        const mail = {
          apporteurId: l.apporteurId,
          demandeId: l.id,
          etape: "reprise" as const,
          destinataire: id.email,
          entreprise: id.entreprise,
          limite: libelleLimite(limite, limite),
          declarableDes: libelleDate(premierJourDeclarable(fin)),
        };
        // Aucune colonne pour réserver cet e-mail (pas de migration) : on réessaie ici, 3 fois, tant que la mise en
        // file est « indisponible ». Un job déjà en file garde son jobId fixe.
        for (let essai = 0; essai < 3; essai += 1) {
          const envoi = await dep.envoyer(mail).catch(() => "indisponible");
          if (envoi !== "indisponible") break;
        }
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

export async function passerGardes(
  maintenant: Date,
  db: Db = prisma,
  dep: DependancesGardes = DEPENDANCES,
): Promise<ResultatGardes> {
  const resultat: ResultatGardes = { rappels: 0, reprises: 0 };
  try {
    if (!(await gardeActive(db))) return resultat;
    resultat.rappels = await passerRappels(maintenant, db, dep);
    resultat.reprises = await passerEcheances(maintenant, db, dep);
  } catch (e) {
    // Worker en avance sur la migration : table ou colonne absente. Sortie sans bruit.
    if (!codeAbsent(e)) throw e;
  }
  return resultat;
}

export { libelleDate, libelleLimite };
