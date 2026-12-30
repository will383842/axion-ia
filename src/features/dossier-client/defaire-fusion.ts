/**
 * « Défaire la fusion » (chantier visio, PR 4 ; décision A3 de Will : la
 * fusion a été acceptée sur la promesse qu'elle est RÉVERSIBLE ; plan §3.17
 * point 6, [CF-01]).
 *
 * ## Ce qui revient, exactement
 *
 * Les éléments listés dans `ClientFusionElement` — personnes, projets,
 * rencontres —, avec les faits et les participants de ces rencontres et de
 * ces projets, et RIEN d'autre : une personne, un projet, un rendez-vous créés
 * sur la fiche qui est restée APRÈS la fusion y restent. Une transaction.
 *
 * ## Une chaîne de fusions (A dans B, puis B dans C)
 *
 * Le journal de la seconde fusion liste aussi ce qui venait de A. « Défaire » ne rend donc que ce que
 * cette fusion liste, qui n'en est pas SORTI depuis, et qui est encore sur la fiche restée ou sur une
 * fiche qui l'a absorbée. « Sorti » se lit dans le seul journal des fusions (`appartenance-fusion.ts`),
 * jamais dans la position actuelle des fiches. Un rendez-vous que quelqu'un a déplacé ou rangé à la
 * main après la fusion reste où cette personne l'a mis. Le reste n'est pas touché, et son nombre est
 * rendu (`nonRendus`) pour que l'écran le dise. Ignoré, et non refusé : rien ne pourrait lever ce
 * refus, et la fiche absorbée ne serait plus jamais rendue.
 *
 * ## Le refus motivé : rien n'est fait à moitié
 *
 * Si un élément déplacé a SERVI depuis sur l'autre fiche — la personne a
 * participé à un rendez-vous créé après la fusion, un fait d'un rendez-vous
 * rendu a été rangé dans un projet de l'autre fiche, un projet rendu a reçu un
 * rendez-vous créé après —, rendre l'élément casserait ces liens. On refuse,
 * et on liste les liens à défaire d'abord. Les contrôles couvrent aussi les
 * cinq liens que la base refuserait au COMMIT (vérification V1, V1-04) : un
 * rendez-vous rendu rangé dans un projet resté, une personne restée dans un
 * rendez-vous ou un projet rendu, un fait d'un rendez-vous resté rangé dans un
 * projet rendu, un fait rendu qui cite une personne restée. Dernier filet :
 * une violation de clé (23503) ou des triggers AXV03/AXV04 venue de la base
 * devient un refus motivé, jamais le message brut de Postgres.
 *
 * Refus aussi si la fusion a été écrite dans la file de sortie vers Axion
 * Partners (`emiseVersPartnersLe`, posé par `fusionnerFiches` ; jamais en
 * contrat v1) : le contrat n'a AUCUN événement « fusion défaite », et
 * « Défaire » n'en émet donc aucun (question ouverte pour Partners).
 *
 * ## L'espace client ne revient pas
 *
 * Les personnes rendues perdent tout accès à l'espace client et les sessions de la fiche restée, et de
 * celles qui l'ont absorbée depuis, se ferment (ADR 0086). « Défaire » ne rend JAMAIS un accès : on
 * invite de nouveau.
 *
 * ## Le journal ne s'efface pas
 *
 * La ligne `ClientFusion` reste : « Défaire » remplit `defaiteLe`, qui,
 * quand, pourquoi — et écrit `RencontreRattachementEvenement(annule)` pour
 * chaque rendez-vous rendu. Une proposition « à classer » que la fusion avait
 * redirigée vers la fiche restée est de nouveau proposée à la fiche absorbée
 * (V1-05). Si la fusion avait reporté un SIREN, l'ancien
 * (`sirenAbsorbeAvant`) est rétabli. Une fusion défaite n'émet rien vers
 * Partners : seule une fusion écrit dans la file, au moment où elle se fait.
 *
 * Deux fiches au même SIREN redeviennent vivantes : c'est un doublon choisi.
 * Il est permis, avec le motif, et laissé tracé comme un « créer quand même »
 * (`ActivityLog` `client.creation_forcee`) — la règle du verrou de la porte
 * n'est pas contournée en silence.
 */

import { reessayerSiInterblocage } from "@/features/questionnaire-preaudit/interblocage";
import { chargeClientAvant, emettreFaitClient } from "@/server/partners-sync/producteurs/client";

import { controlerAvantDeValider } from "@/lib/controles-differes";
import {
  elementsEncorePortes,
  type FusionDuJournal,
  placementsDesPropositions,
  placementsDesRendezVous,
} from "./appartenance-fusion";
import type { BaseTransactionnelle, Tx } from "./base";
import {
  couperAccesAvantDefusion,
  FichesDeplaceesPendantLeVerrou,
  verrouillerAvantDefusion,
} from "./couper-acces-espace-client";
import { LONGUEUR_MIN_MOTIF_FUSION } from "./fusionner";

export class ErreurDefaireFusion extends Error {
  constructor(
    message: string,
    readonly liens: readonly string[] = [],
  ) {
    super(message);
  }
}

/** L'action journalisée quand « Défaire » recrée deux fiches au même SIREN. */
export const ACTION_DOUBLON_PAR_DEFUSION = "client.creation_forcee";

export interface EntreeDefaireFusion {
  readonly fusionId: string;
  readonly motif: string;
  readonly parAdminId: string;
}

/**
 * Une violation de clé « même client » (23503) ou des triggers AXV03/AXV04,
 * levée par la base au COMMIT : un lien que les contrôles n'ont pas vu.
 */
function estRefusDeLaBase(e: unknown): boolean {
  if (typeof e !== "object" || e === null) return false;
  const x = e as { code?: unknown; meta?: { code?: unknown }; message?: unknown };
  if (x.code === "P2003" || x.code === "23503") return true;
  if (x.meta?.code === "23503" || x.meta?.code === "AXV03" || x.meta?.code === "AXV04") return true;
  return typeof x.message === "string" && /23503|AXV0[34]|foreign key/i.test(x.message);
}

export const MESSAGE_DEJA_DEFAITE = "Cette fusion est déjà défaite.";

export const MESSAGE_LIEN_REFUSE_PAR_LA_BASE =
  "Cette fusion ne peut pas être défaite : un élément à rendre a reçu depuis un lien vers la " +
  "fiche restée (prestation, personne ou fait). Retirez d'abord ce lien, puis réessayez.";

export const MESSAGE_FICHES_DEPLACEES =
  "Une autre fusion vient de changer ces fiches : rouvrez la fiche, puis réessayez.";

export interface BilanDefaireFusion {
  readonly contacts: number;
  readonly projets: number;
  readonly rencontres: number;
  /** Listés par la fusion, mais laissés où ils sont : déjà rendus, rangés ailleurs ou retirés. */
  readonly nonRendus: number;
}

export async function defaireFusion(
  db: BaseTransactionnelle,
  e: EntreeDefaireFusion,
): Promise<BilanDefaireFusion> {
  const motif = e.motif.trim();
  if (motif.length < LONGUEUR_MIN_MOTIF_FUSION) {
    throw new ErreurDefaireFusion(
      `Écrivez pourquoi vous défaites cette fusion (${LONGUEUR_MIN_MOTIF_FUSION} caractères au moins).`,
    );
  }
  try {
    // Rejouer est sûr : tout est dans la transaction, annulée en entier (file Partners comprise).
    return await reessayerSiInterblocage(() => defaireDansUneTransaction(db, e, motif));
  } catch (x) {
    if (x instanceof FichesDeplaceesPendantLeVerrou) {
      throw new ErreurDefaireFusion(MESSAGE_FICHES_DEPLACEES, ["une autre fusion est en cours"]);
    }
    if (x instanceof ErreurDefaireFusion || !estRefusDeLaBase(x)) throw x;
    throw new ErreurDefaireFusion(MESSAGE_LIEN_REFUSE_PAR_LA_BASE, ["lien refusé par la base"]);
  }
}

interface FusionLue {
  readonly id: string;
  readonly absorbeId: string;
  readonly absorbantId: string;
  readonly le: Date;
  readonly defaiteLe: Date | null;
}

interface ElementsARendre {
  readonly contacts: string[];
  readonly projets: string[];
  /** Chaque rendez-vous, avec la fiche où il est. */
  readonly rencontres: { readonly id: string; readonly clientId: string | null }[];
  readonly nonRendus: number;
}

/** « Déplacer » ou « Ranger » en cours sur l'un d'eux : on attend sa fin, puis on lit où il est. */
async function verrouillerRencontres(tx: Tx, ids: readonly string[]): Promise<void> {
  await tx.$queryRaw`SELECT id FROM rencontres WHERE id = ANY(${[...ids]}::uuid[]) ORDER BY id FOR UPDATE`;
}

/**
 * Les fusions d'avant `f` qui ont alimenté la fiche absorbée, défaites ou non, de proche en proche :
 * une requête par étage, sur l'index `absorbant_id`. Ce que `f` liste n'a pu venir que par elles.
 */
async function fusionsEnAmont(tx: Tx, f: FusionLue): Promise<FusionLue[]> {
  const vues = new Map<string, FusionLue>();
  const visitees = new Set<string>();
  let etage = [f.absorbeId];
  while (etage.length > 0) {
    for (const fiche of etage) visitees.add(fiche);
    const lues = await tx.clientFusion.findMany({
      where: { absorbantId: { in: etage }, le: { lt: f.le } },
      select: { id: true, absorbeId: true, absorbantId: true, le: true, defaiteLe: true },
    });
    for (const g of lues) vues.set(g.id, g);
    etage = [...new Set(lues.map((g) => g.absorbeId))].filter((x) => !visitees.has(x));
  }
  return [...vues.values()];
}

/**
 * Ce que cette fusion a déplacé ET qui est encore à rendre. À appeler sous le verrou des fiches
 * `restees` (la restée et celles qui l'ont absorbée depuis) : personnes et prestations ne changent de
 * fiche que par une fusion ou un « Défaire », qui prennent ce verrou. Un rendez-vous se déplace aussi à
 * la main, sans lui : sa ligne est donc verrouillée avant d'être lue.
 */
async function elementsARendre(
  tx: Tx,
  f: FusionLue,
  enAmont: readonly FusionLue[],
  restees: readonly string[],
): Promise<ElementsARendre> {
  const listes = await tx.clientFusionElement.findMany({
    where: { fusionId: f.id },
    select: { type: true, elementId: true },
  });
  const ids = (type: (typeof listes)[number]["type"]): string[] =>
    listes.filter((x) => x.type === type).map((x) => x.elementId);
  const rencontresListees = ids("rencontre");
  await verrouillerRencontres(tx, rencontresListees);

  const desAnciennes = await tx.clientFusionElement.findMany({
    where: {
      fusionId: { in: enAmont.map((g) => g.id) },
      elementId: { in: listes.map((x) => x.elementId) },
    },
    select: { fusionId: true, elementId: true },
  });
  const parFusion = new Map<string, Set<string>>();
  for (const x of desAnciennes) {
    const deja = parFusion.get(x.fusionId);
    if (deja) deja.add(x.elementId);
    else parFusion.set(x.fusionId, new Set([x.elementId]));
  }
  const places = placementsDesRendezVous(
    await tx.rencontreRattachementEvenement.findMany({
      where: { rencontreId: { in: rencontresListees }, action: "deplace" },
      select: SELECTION_EVENEMENT,
    }),
  );
  const portes = new Set(
    elementsEncorePortes(
      { ...f, elements: new Set(listes.map((x) => x.elementId)) },
      enAmont.map((g) => ({ ...g, elements: parFusion.get(g.id) ?? new Set<string>() })),
      places,
    ),
  );

  const encoreLa = (type: (typeof listes)[number]["type"]) => ({
    id: { in: ids(type).filter((x) => portes.has(x)) },
    clientId: { in: [...restees] },
  });
  const contacts = await tx.clientContact.findMany({
    where: encoreLa("contact"),
    select: { id: true },
  });
  const projets = await tx.projet.findMany({ where: encoreLa("projet"), select: { id: true } });
  const rencontres = await tx.rencontre.findMany({
    where: encoreLa("rencontre"),
    select: { id: true, clientId: true },
  });
  return {
    contacts: contacts.map((x) => x.id),
    projets: projets.map((x) => x.id),
    rencontres,
    nonRendus: listes.length - contacts.length - projets.length - rencontres.length,
  };
}

const SELECTION_EVENEMENT = {
  rencontreId: true,
  action: true,
  ancienClientId: true,
  nouveauClientId: true,
  survenuLe: true,
} as const;

/**
 * V1-05 : les propositions « à classer » que cette fusion a redirigées et qui attendent encore sur une
 * fiche `restees`. `ClientFusionElement` ne les liste pas : la fusion les a consignées au journal de
 * rattachement (`propose`, absorbée → restée, à la date EXACTE de la fusion). Même règle d'appartenance.
 */
async function propositionsARendre(
  tx: Tx,
  f: FusionLue,
  enAmont: readonly FusionLue[],
  restees: readonly string[],
) {
  const enAttente = { clientId: null, clientProposeId: { in: [...restees] } };
  const candidates = (await tx.rencontre.findMany({ where: enAttente, select: { id: true } })).map(
    (r) => r.id,
  );
  if (candidates.length === 0) return [];
  await verrouillerRencontres(tx, candidates);
  const evenements = await tx.rencontreRattachementEvenement.findMany({
    where: { rencontreId: { in: candidates }, action: "propose" },
    select: SELECTION_EVENEMENT,
  });
  const redirigeesPar = (g: FusionLue): FusionDuJournal => ({
    ...g,
    elements: new Set(
      evenements
        .filter(
          (x) =>
            x.ancienClientId === g.absorbeId &&
            x.nouveauClientId === g.absorbantId &&
            x.survenuLe.getTime() === g.le.getTime(),
        )
        .map((x) => x.rencontreId),
    ),
  });
  const portees = elementsEncorePortes(
    redirigeesPar(f),
    enAmont.map(redirigeesPar),
    placementsDesPropositions(evenements),
  );
  return tx.rencontre.findMany({
    where: { ...enAttente, id: { in: portees } },
    select: { id: true, motifProposition: true, clientProposeId: true },
  });
}

async function defaireDansUneTransaction(
  db: BaseTransactionnelle,
  e: EntreeDefaireFusion,
  motif: string,
): Promise<BilanDefaireFusion> {
  return db.$transaction(async (tx) => {
    const f = await tx.clientFusion.findUnique({
      where: { id: e.fusionId },
      select: {
        id: true,
        absorbeId: true,
        absorbantId: true,
        sirenReporte: true,
        sirenAbsorbeAvant: true,
        le: true,
        defaiteLe: true,
        emiseVersPartnersLe: true,
      },
    });
    if (f === null) throw new ErreurDefaireFusion("Fusion introuvable.");
    if (f.defaiteLe !== null) throw new ErreurDefaireFusion(MESSAGE_DEJA_DEFAITE);
    if (f.emiseVersPartnersLe !== null) {
      throw new ErreurDefaireFusion(
        "Cette fusion a été transmise à Axion Partners : elle ne se défait pas depuis la console.",
      );
    }

    // D'abord : verrouille les fiches. Un refus plus bas annule tout, et ce qui suit lit un état que
    // plus aucune fusion ne change.
    const fiches = { absorbeeId: f.absorbeId, absorbanteId: f.absorbantId };
    const restees = [...(await verrouillerAvantDefusion(tx, fiches))];
    // Relu APRÈS le verrou : au double clic, le second attendait le premier.
    const relue = await tx.clientFusion.findUnique({
      where: { id: f.id },
      select: { defaiteLe: true },
    });
    if (relue?.defaiteLe !== null) throw new ErreurDefaireFusion(MESSAGE_DEJA_DEFAITE);

    const enAmont = await fusionsEnAmont(tx, f);
    const aRendre = await elementsARendre(tx, f, enAmont, restees);
    const { contacts, projets } = aRendre;
    const rencontres = aRendre.rencontres.map((r) => r.id);
    await couperAccesAvantDefusion(tx, {
      ...fiches,
      contactsRendus: contacts,
      parAdminId: e.parAdminId,
    });

    const rendues = new Set(rencontres);
    const projetsRendus = new Set(projets);

    // ── Ce qui a servi depuis, sur la fiche restée ──
    const liens: string[] = [];
    const brouillonsADetacher: string[] = [];
    if (contacts.length > 0) {
      const participations = await tx.rencontreParticipant.findMany({
        where: { contactId: { in: contacts } },
        select: { rencontreId: true },
      });
      const ailleurs = [...new Set(participations.map((p) => p.rencontreId))].filter(
        (id) => !rendues.has(id),
      );
      if (ailleurs.length > 0) {
        liens.push(
          `${ailleurs.length} rendez-vous créé(s) après la fusion, ou rangé(s) à la main, avec une personne à rendre`,
        );
      }
      const roles = await tx.projetContact.findMany({
        where: { contactId: { in: contacts } },
        select: { projetId: true },
      });
      if (roles.some((r) => !projetsRendus.has(r.projetId))) {
        liens.push("une personne à rendre a un rôle dans une prestation de la fiche restée");
      }
    }
    const personnesRendues = new Set(contacts);
    const resteeSiPresente = (c: string | null): boolean =>
      typeof c === "string" && !personnesRendues.has(c);
    if (projets.length > 0) {
      const rdvDuProjet = await tx.rencontre.findMany({
        where: { projetId: { in: projets } },
        select: { id: true },
      });
      if (rdvDuProjet.some((r) => !rendues.has(r.id))) {
        liens.push(
          "une prestation à rendre a reçu un rendez-vous créé après la fusion, ou rangé à la main",
        );
      }
      // (c) une personne de la fiche restée a un rôle dans un projet rendu.
      const rolesDuProjet = await tx.projetContact.findMany({
        where: { projetId: { in: projets } },
        select: { contactId: true },
      });
      if (rolesDuProjet.some((r) => resteeSiPresente(r.contactId))) {
        liens.push("une personne de la fiche restée a un rôle dans une prestation à rendre");
      }
      // (g) un e-mail écrit à la main d'un projet rendu vise une personne de la fiche restée :
      // sinon la clé (projet, client) l'emmènerait dans l'autre fiche. Un brouillon jamais mis
      // en file est détaché de la prestation (plus bas) ; tout autre e-mail refuse.
      const emailsDuProjet = await tx.emailManuel.findMany({
        where: { projetId: { in: projets }, contactId: { not: null } },
        select: { id: true, contactId: true, statut: true, tentatives: true },
      });
      const viseUneRestee = emailsDuProjet.filter((m) => resteeSiPresente(m.contactId));
      const jamaisEnFile = (m: { statut: string; tentatives: number }): boolean =>
        m.statut === "brouillon" && m.tentatives === 0;
      brouillonsADetacher.push(...viseUneRestee.filter(jamaisEnFile).map((m) => m.id));
      if (!viseUneRestee.every(jamaisEnFile)) {
        liens.push(
          "un e-mail d'une prestation à rendre est adressé à une personne de la fiche restée",
        );
      }
      // (d) un fait d'un rendez-vous resté, rangé dans un projet rendu (AXV03).
      const faitsRanges = await tx.fait.findMany({
        where: { projetId: { in: projets }, rencontreId: { not: null } },
        select: { rencontreId: true },
      });
      if (faitsRanges.some((x) => x.rencontreId !== null && !rendues.has(x.rencontreId))) {
        liens.push(
          "un fait d'un rendez-vous de la fiche restée a été rangé dans une prestation à rendre",
        );
      }
    }
    if (rencontres.length > 0) {
      const faits = await tx.fait.findMany({
        where: { rencontreId: { in: rencontres }, projetId: { not: null } },
        select: { projetId: true },
      });
      if (faits.some((x) => x.projetId !== null && !projetsRendus.has(x.projetId))) {
        liens.push(
          "un fait d'un rendez-vous à rendre a été rangé dans une prestation de la fiche restée",
        );
      }
      // (a) un rendez-vous rendu, rangé depuis dans un projet resté.
      const rdvRendus = await tx.rencontre.findMany({
        where: { id: { in: rencontres }, projetId: { not: null } },
        select: { projetId: true },
      });
      if (rdvRendus.some((r) => r.projetId !== null && !projetsRendus.has(r.projetId))) {
        liens.push("un rendez-vous à rendre a été rangé dans une prestation de la fiche restée");
      }
      // (b) une personne de la fiche restée ajoutée à un rendez-vous rendu.
      const presents = await tx.rencontreParticipant.findMany({
        where: { rencontreId: { in: rencontres }, contactId: { not: null } },
        select: { contactId: true },
      });
      if (presents.some((p) => resteeSiPresente(p.contactId))) {
        liens.push("une personne de la fiche restée participe à un rendez-vous à rendre");
      }
    }
    // (e) un fait rendu qui cite (sujet, locuteur) une personne de la fiche restée.
    if (rencontres.length > 0 || projets.length > 0) {
      const faitsRendus = await tx.fait.findMany({
        where: {
          clientId: { in: restees },
          OR: [
            ...(rencontres.length > 0 ? [{ rencontreId: { in: rencontres } }] : []),
            ...(projets.length > 0 ? [{ projetId: { in: projets } }] : []),
          ],
        },
        select: { contactSujetId: true, contactLocuteurId: true },
      });
      if (
        faitsRendus.some(
          (x) => resteeSiPresente(x.contactSujetId) || resteeSiPresente(x.contactLocuteurId),
        )
      ) {
        liens.push("un fait à rendre cite une personne de la fiche restée");
      }
    }
    // (f) un questionnaire et la personne désignée pour son accusé doivent rester
    // ensemble : les deux à rendre, ou les deux restés.
    const designations = await tx.questionnaireCadrage.findMany({
      where: {
        contactDestinataireId: { not: null },
        OR: [{ projetId: { in: projets } }, { contactDestinataireId: { in: contacts } }],
      },
      select: { projetId: true, contactDestinataireId: true },
    });
    if (
      designations.some(
        (d) =>
          projetsRendus.has(d.projetId) !== personnesRendues.has(d.contactDestinataireId ?? ""),
      )
    ) {
      liens.push(
        "la personne qui reçoit l'accusé d'un questionnaire n'est pas sur la même fiche que lui " +
          "(tant que son lien est ouvert, choisissez sur ce questionnaire une personne qui " +
          "venait de la même fiche que lui avant la fusion ; une fois les réponses reçues ou " +
          "le questionnaire clos, la personne ne peut plus être changée depuis la console)",
      );
    }
    if (liens.length > 0) {
      throw new ErreurDefaireFusion(
        "Cette fusion ne peut pas être défaite tant que ces liens existent : " +
          liens.join(" ; ") +
          ".",
        liens,
      );
    }

    await tx.$executeRawUnsafe("SET CONSTRAINTS ALL DEFERRED");

    const vers = { clientId: f.absorbeId };
    // AVANT de déplacer les prestations : la clé (projet, client) emmènerait le brouillon.
    if (brouillonsADetacher.length > 0) {
      const detaches = await tx.emailManuel.updateMany({
        where: { id: { in: brouillonsADetacher }, statut: "brouillon", tentatives: 0 },
        data: { projetId: null },
      });
      // Mis en file entre la lecture et l'écriture : tout est annulé.
      if (detaches.count !== brouillonsADetacher.length) {
        throw new ErreurDefaireFusion(
          "Un e-mail d'une prestation à rendre vient de changer : réessayez.",
          ["un e-mail a changé pendant l'opération"],
        );
      }
    }
    if (contacts.length > 0) {
      await tx.clientContact.updateMany({ where: { id: { in: contacts } }, data: vers });
    }
    if (projets.length > 0) {
      await tx.projet.updateMany({ where: { id: { in: projets } }, data: vers });
      await tx.projetContact.updateMany({ where: { projetId: { in: projets } }, data: vers });
      await tx.questionnaireCadrage.updateMany({
        where: { projetId: { in: projets } },
        data: vers,
      });
    }
    if (rencontres.length > 0) {
      await tx.rencontre.updateMany({ where: { id: { in: rencontres } }, data: vers });
      await tx.rencontreParticipant.updateMany({
        where: { rencontreId: { in: rencontres }, clientId: { in: restees } },
        data: vers,
      });
      await tx.emailSuivi.updateMany({ where: { rencontreId: { in: rencontres } }, data: vers });
    }
    await tx.fait.updateMany({
      where: {
        clientId: { in: restees },
        OR: [
          ...(rencontres.length > 0 ? [{ rencontreId: { in: rencontres } }] : []),
          ...(projets.length > 0 ? [{ projetId: { in: projets } }] : []),
        ],
      },
      data: vers,
    });

    if (f.sirenReporte) {
      // Rendre son SIREN à l'absorbée change un champ TRANSMIS : `client.mis_a_jour` (INT-T03).
      const avant = await chargeClientAvant(tx, f.absorbeId);
      await tx.client.update({ where: { id: f.absorbeId }, data: { siren: f.sirenAbsorbeAvant } });
      await emettreFaitClient(tx, f.absorbeId, { avant });
    }

    const propositions = await propositionsARendre(tx, f, enAmont, restees);
    for (const r of propositions) {
      await tx.rencontre.update({ where: { id: r.id }, data: { clientProposeId: f.absorbeId } });
    }

    const le = new Date();
    await tx.clientFusion.update({
      where: { id: f.id },
      data: { defaiteLe: le, defaiteParAdminId: e.parAdminId, motifDefaite: motif.slice(0, 300) },
    });
    if (rencontres.length > 0) {
      await tx.rencontreRattachementEvenement.createMany({
        data: aRendre.rencontres.map((r) => ({
          rencontreId: r.id,
          action: "annule" as const,
          ancienClientId: r.clientId,
          nouveauClientId: f.absorbeId,
          parAdminId: e.parAdminId,
        })),
      });
    }
    if (propositions.length > 0) {
      await tx.rencontreRattachementEvenement.createMany({
        data: propositions.map((r) => ({
          rencontreId: r.id,
          action: "propose" as const,
          ancienClientId: r.clientProposeId,
          nouveauClientId: f.absorbeId,
          motif: r.motifProposition,
          parAdminId: e.parAdminId,
        })),
      });
    }

    // Deux fiches vivantes au même SIREN : un doublon CHOISI, tracé.
    const vivantes = await tx.client.findMany({
      where: { id: { in: [f.absorbeId, f.absorbantId] } },
      select: { id: true, siren: true },
    });
    const sirens = vivantes.map((x) => x.siren);
    if (sirens.length === 2 && sirens[0] !== null && sirens[0] === sirens[1]) {
      await tx.activityLog.create({
        data: {
          adminUserId: e.parAdminId,
          action: ACTION_DOUBLON_PAR_DEFUSION,
          targetType: "Client",
          targetId: f.absorbeId,
          changes: { motif, origine: "fusion_defaite", fusionId: f.id },
        },
      });
    }

    await controlerAvantDeValider(tx);
    return {
      contacts: contacts.length,
      projets: projets.length,
      rencontres: rencontres.length,
      nonRendus: aRendre.nonRendus,
    };
  });
}
