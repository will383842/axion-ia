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
import { envoyerDemandeGarde } from "@/features/apporteurs-reseau/envois";
import { alerterDemandeNonRappelee } from "@/features/apporteurs-reseau/alerte-telegram";
import { finReservation } from "@/features/apporteurs-reseau/regle-attribution";
import { adminPath } from "@/lib/admin-path";
import { heureLimiteGarde, heureRappelAvant, promesseClient } from "@/lib/equipe/garde-demande";
import { decryptPii } from "@/lib/pii-crypto";
import { prisma } from "@/lib/prisma";
import { SITE_URL } from "@/lib/site-url";
import { CLES_EQUIPE, interrupteurEquipeActif } from "@/server/equipe/interrupteurs";

import { jourParis, libelleDate, libelleLimite } from "./garde-libelles";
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

/**
 * À la réception : pose le régime et l'heure limite, ou donne tout de suite la main à Axion-IA.com.
 *  · régime éteint ou non applicable : `hors_regime`, RIEN n'est écrit ;
 *  · apporteur absent ce jour-là (interrupteur `equipe.indisponibilites` allumé) : reprise tout de suite, sans garde ;
 *  · blocage de déclaration en cours sur l'entreprise : reprise tout de suite (l'apporteur est informé sans boutons) ;
 *  · garde ou réservation déjà en cours pour la même entreprise : la demande est rattachée, aucune heure neuve ;
 *  · sinon : garde posée (heure limite et heure annoncée au client).
 * Jamais bloquant pour l'appelant : toute erreur rend `non_ecrit`.
 */
export async function poserGarde(
  ligne: LigneAGarder,
  recueAt: Date,
  empreinteEmail: string | null = null,
  db: Db = prisma,
): Promise<IssuePoseGarde> {
  try {
    if (!(await gardeActive(db))) return { statut: "hors_regime" };
    if (!ligne.apporteurId || !(await regimeDemande(ligne.apporteurId, recueAt))) {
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

    if (ligne.siren) {
      const deja = await db.teamMemberDemande.findFirst({
        where: {
          apporteurId: ligne.apporteurId,
          siren: ligne.siren,
          id: { not: ligne.id },
          regime: REGIME_GARDE,
          repriseAt: null,
          OR: [{ gardeJusquAt: { gt: recueAt } }, { rappelPersonneAt: { not: null } }],
        },
        select: { id: true },
      });
      if (deja) {
        await db.teamMemberDemande.updateMany({
          where: { id: ligne.id, regime: null },
          data: { regime: REGIME_GARDE },
        });
        return { statut: "doublon" };
      }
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

export interface DependancesGardes {
  envoyer: typeof envoyerDemandeGarde;
  alerter: typeof alerterDemandeNonRappelee;
}

const DEPENDANCES: DependancesGardes = {
  envoyer: envoyerDemandeGarde,
  alerter: alerterDemandeNonRappelee,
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
    db.submission.findUnique({ where: { id: l.submissionId }, select: { companyName: true } }),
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

/** (a) Rappel à l'apporteur, une heure avant l'heure limite. Ligne réservée AVANT la mise en file. */
async function passerRappels(maintenant: Date, db: Db, dep: DependancesGardes): Promise<number> {
  const lignes = await db.teamMemberDemande.findMany({
    where: {
      regime: REGIME_GARDE,
      rappelGardeEnvoyeAt: null,
      rappelPersonneAt: null,
      repriseAt: null,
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
            prenom: id.prenom,
            entreprise: id.entreprise,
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
        // Sans SIREN ni empreinte, aucun blocage n'est possible : la demande reste « à appeler par nous ».
        if (l.siren || empreinte) {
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

      const id = await lireIdentite(db, l);
      if (l.apporteurId && id.email) {
        await dep
          .envoyer({
            apporteurId: l.apporteurId,
            demandeId: l.id,
            etape: "reprise",
            destinataire: id.email,
            prenom: id.prenom,
            entreprise: id.entreprise,
            limite: libelleLimite(limite, limite),
            declarableDes: libelleDate(fin),
          })
          .catch(() => undefined);
      }
      await dep
        .alerter({
          demandeId: l.id,
          etape: "reprise",
          motif: "garde_echue",
          prenomPersonne: id.prenomPersonne,
          entreprise: id.entreprise,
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
