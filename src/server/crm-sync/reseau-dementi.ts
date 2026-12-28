/**
 * Envoi au CRM des DÉMENTIS de présentation. ÉTEINT par défaut. Aucun effet sur la commission.
 *
 * Contenu et classement des réponses : `corps-dementi.ts` (quatre clés fermées). Suivi :
 * `crm_reseau_dementi`, une ligne par présentation, saisie puis confirmée à la console. Sans ligne
 * (manquement, appel non retenu), rien ne part.
 *
 * Part seulement : ligne confirmée, ni acquittée ni refusée ; présentation encore `dementie` ;
 * déclaration de cette présentation déjà tentée et non refusée ; mêmes exclusions d'apporteur que
 * les déclarations. Une ligne saisie mais non confirmée sur une présentation `dementie` est une
 * anomalie : comptée, alertée, jamais envoyée.
 *
 * Une ligne confirmée qui ne partira pas, faute d'une déclaration acceptée (refusée) ou d'un
 * apporteur encore dans le réseau (déclaration déjà émise), est comptée `bloques` et alertée ; les
 * autres exclusions sont voulues et ne le sont pas. Rien n'est écrit sur ces lignes.
 *
 * `emis_le` est écrit AVANT le premier essai et réutilisé ensuite : même corps et même clé. Juste
 * avant chaque envoi, tout est relu puis la ligne est réservée : la réservation est
 * conditionnelle (la ligne ne doit pas avoir changé), et le worker passe un seul travail à la fois.
 * Les 422 de `MOTIFS_ATTENTE_DEMENTI` sont retentés après 24 h ; la ligne n'est figée que si l'un
 * d'eux est reçu plus de 14 jours après `emis_le`. `200_inattendu` est aussi retenté après 24 h,
 * sans limite de jours. Un arrêt du canal garde ces codes.
 * Un 429 arrête le passage ; `Retry-After` n'est pas mémorisé (aucune colonne prévue pour cela).
 *
 * Passe EN DERNIER. Ne lève JAMAIS. Journal et alertes : compteurs et codes seulement, jamais une
 * valeur, un identifiant ni le secret.
 *
 * ⚠️ Destiné au WORKER : aucun `server-only`, même indirect.
 */

import { idsApporteursHorsEssai } from "@/features/apporteurs-reseau/dossiers-essai-lecture";
import { prisma } from "@/lib/prisma";

import { apporteursConnusActifs } from "./apporteurs-actifs-connus";
import { alertCrmSync } from "./alerts";
import { configReseauDementi, isCrmSyncReseauDementisEnabled, type ConfigReseau } from "./config";
import {
  construireCorpsDementi,
  delaiDementiDepasse,
  lireReponseDementi,
  motifAttente,
  MOTIFS_ATTENTE_DEMENTI,
  type AuteurDementi,
  type ClasseReponseDementi,
  type MotifAttenteDementi,
} from "./corps-dementi";
import { OppositionsIllisibles, lireBorne, lireEcartes } from "./reseau-apporteur";
import { CHEMIN_RESEAU_DEMENTI, entetesReseau } from "./reseau-signature";

export const PLAFOND_DEMENTIS = 20;
/** Places du plafond gardées aux lignes déjà essayées, pour n'en oublier aucune. */
export const PART_RESERVEE_AUX_REPRISES = 5;
export const DELAI_ENVOI_DEMENTI_MS = 10_000;
export const BUDGET_DEMENTIS_MS = 60_000;
export const ATTENTE_DECLARATION_MS = 24 * 60 * 60 * 1000;
const PAGE = 500;
const INATTENDU = "200_inattendu";
/** Codes suivis d'une attente : un arrêt du canal ne les remplace pas. */
const CODES_EN_ATTENTE: readonly (string | null)[] = [...MOTIFS_ATTENTE_DEMENTI, INATTENDU];
const STATUTS_CONNUS = [400, 401, 403, 404, 413, 429, 500, 502, 503, 504];

export interface BilanDementis {
  envoyes: number;
  acquittes: number;
  /** Figés par la réponse du CRM (409, 422). */
  figes: number;
  /** Figés parce que le refus à retenter durait encore après 14 jours. */
  expires: number;
  /** 422 à retenter reçu : nouvel essai après 24 h. */
  enAttente: number;
  inattendus: number;
  anomalies: number;
  /** Confirmés non aboutis : déclaration refusée ou apporteur sorti du réseau. */
  bloques: number;
  /** Code de l'arrêt du passage, ou `null`. */
  arret: string | null;
}

interface Suivi {
  presentationId: string;
  dementiPar: string;
  confirmeLe: Date | null;
  emisLe: Date | null;
  dernierEssaiLe: Date | null;
  dernierCode: string | null;
  essais: number;
}

interface Pret {
  id: string;
  emisLe: Date;
  texte: string;
  cle: string;
  /** Suivi lu à la préparation : la réservation échoue s'il a changé depuis. */
  suivi: Suivi;
}

type Issue =
  | { genre: Exclude<ClasseReponseDementi, "attendre_24h">; code: string }
  | { genre: "attendre_24h"; code: MotifAttenteDementi };

interface Candidat {
  suivi: Suivi;
  apporteurId: string;
}

/**
 * Photo connue du CRM, sans demande d'effacement et hors dossiers d'essai. La photo doit être
 * acquittée, et non refusée depuis. « Ignorée » n'est pas un refus : le CRM garde la fiche qu'il a
 * déjà.
 */
async function apporteursAdmis(ids: string[]): Promise<Set<string>> {
  const photos = await prisma.crmReseauSynchro.findMany({
    where: {
      apporteurId: { in: ids },
      acquitteLe: { not: null },
      OR: [{ refuseLe: null }, { dernierCode: "200_ignore" }],
    },
    select: { apporteurId: true, emisLe: true },
  });
  const connus = new Set((await apporteursConnusActifs(photos)).map((p) => p.apporteurId));
  const ecartes = await lireEcartes(ids);
  const horsEssai = await idsApporteursHorsEssai(ids);
  return new Set(ids.filter((i) => connus.has(i) && !ecartes.has(i) && horsEssai.has(i)));
}

/**
 * Parmi des suivis confirmés, ceux qui ne partiront pas : déclaration refusée, ou émise alors que
 * la présentation n'est plus dans `eligibles`. Lecture seule.
 */
async function compterBloques(ids: string[], eligibles: ReadonlySet<string>): Promise<number> {
  const declarations = await prisma.crmReseauDeclarationSynchro.findMany({
    where: { presentationId: { in: ids } },
    select: { presentationId: true, emisLe: true, refuseLe: true },
  });
  const suspectes = declarations
    .filter((d) => d.refuseLe || (d.emisLe && !eligibles.has(d.presentationId)))
    .map((d) => d.presentationId);
  if (suspectes.length === 0) return 0;
  const lignes = await prisma.presentationEntreprise.findMany({
    where: { id: { in: suspectes }, statut: "dementie" },
    select: { id: true, apporteurId: true, siren: true, apporteur: { select: { siren: true } } },
  });
  const ouvertes = lignes.filter((l) => l.apporteur.siren !== l.siren);
  if (ouvertes.length === 0) return 0;
  const admis = await apporteursAdmis([...new Set(ouvertes.map((l) => l.apporteurId))]);
  return ouvertes.filter((l) => admis.has(l.apporteurId)).length;
}

/**
 * Avec `seule` : la même sélection et les mêmes filtres, pour cette présentation uniquement.
 * Avec `bilan` : les saisies non confirmées et les démentis bloqués sont comptés.
 */
async function candidats(seule?: string, bilan?: BilanDementis): Promise<Candidat[]> {
  const file: Candidat[] = [];
  for (let apres: string | null = null; ;) {
    const suivis: Suivi[] = await prisma.crmReseauDementi.findMany({
      where: {
        acquitteLe: null,
        refuseLe: null,
        ...(apres ? { presentationId: { gt: apres } } : seule ? { presentationId: seule } : {}),
      },
      select: {
        presentationId: true,
        dementiPar: true,
        confirmeLe: true,
        emisLe: true,
        dernierEssaiLe: true,
        dernierCode: true,
        essais: true,
      },
      orderBy: { presentationId: "asc" },
      take: PAGE,
    });
    if (suivis.length === 0) break;

    const nonConfirmees = suivis.filter((s) => !s.confirmeLe).map((s) => s.presentationId);
    if (bilan && nonConfirmees.length > 0) {
      const dementies = await prisma.presentationEntreprise.findMany({
        where: { id: { in: nonConfirmees }, statut: "dementie" },
        select: { id: true },
      });
      bilan.anomalies += dementies.length;
    }

    const confirmees = suivis.filter((s) => s.confirmeLe);
    if (confirmees.length > 0) {
      const lignes = await prisma.presentationEntreprise.findMany({
        where: {
          id: { in: confirmees.map((s) => s.presentationId) },
          statut: "dementie",
          apporteur: {
            statut: "signe",
            signeParApporteurAt: { not: null },
            signeParSocieteAt: { not: null },
            contratSigneCle: { not: null },
          },
        },
        select: {
          id: true,
          apporteurId: true,
          siren: true,
          apporteur: { select: { siren: true } },
        },
      });
      const ouvertes = lignes.filter((l) => l.apporteur.siren !== l.siren);
      if (ouvertes.length > 0) {
        const declarees = await prisma.crmReseauDeclarationSynchro.findMany({
          where: {
            presentationId: { in: ouvertes.map((l) => l.id) },
            emisLe: { not: null },
            refuseLe: null,
          },
          select: { presentationId: true },
        });
        const avecDeclaration = new Set(declarees.map((d) => d.presentationId));
        const admis = await apporteursAdmis([...new Set(ouvertes.map((l) => l.apporteurId))]);
        const parId = new Map(ouvertes.map((l) => [l.id, l.apporteurId]));
        for (const suivi of confirmees) {
          const apporteurId = parId.get(suivi.presentationId);
          if (!apporteurId || !avecDeclaration.has(suivi.presentationId)) continue;
          if (!admis.has(apporteurId)) continue;
          file.push({ suivi, apporteurId });
        }
      }
      if (bilan) {
        // Ce comptage ne sert qu'à l'alerte : son échec n'empêche aucun envoi.
        try {
          bilan.bloques += await compterBloques(
            confirmees.map((s) => s.presentationId),
            new Set(lignes.map((l) => l.id)),
          );
        } catch (e) {
          const code = (e as { code?: unknown } | null)?.code;
          const suite = typeof code === "string" ? ` (${code.slice(0, 32)})` : "";
          console.error(`[crm-reseau] démentis : comptage des non aboutis impossible${suite}`);
        }
      }
    }
    if (suivis.length < PAGE) break;
    apres = suivis[suivis.length - 1]!.presentationId;
  }
  return file;
}

function construire(c: Candidat, emisLe: Date) {
  return construireCorpsDementi({
    apporteurId: c.apporteurId,
    presentationId: c.suivi.presentationId,
    dementiPar: c.suivi.dementiPar as AuteurDementi,
    emisLe,
  });
}

/** La SEULE table écrite, et jamais une ligne acquittée ou refusée. */
async function noter(id: string, data: Record<string, unknown>): Promise<number> {
  const { count } = await prisma.crmReseauDementi.updateMany({
    where: { presentationId: id, acquitteLe: null, refuseLe: null },
    data,
  });
  return count;
}

/**
 * Les jamais essayées d'abord, puis le dernier essai le plus ancien ; les reprises gardent
 * `PART_RESERVEE_AUX_REPRISES` places du plafond.
 */
function ordonner(prets: Pret[]): Pret[] {
  const age = (p: Pret) => p.suivi.dernierEssaiLe?.getTime() ?? -1;
  const tries = [...prets].sort((a, b) => age(a) - age(b) || a.id.localeCompare(b.id));
  const neuves = tries.filter((p) => !p.suivi.dernierEssaiLe);
  const reprises = tries.filter((p) => p.suivi.dernierEssaiLe);
  const tete = PLAFOND_DEMENTIS - PART_RESERVEE_AUX_REPRISES;
  return [
    ...neuves.slice(0, tete),
    ...reprises.slice(0, PART_RESERVEE_AUX_REPRISES),
    ...neuves.slice(tete),
    ...reprises.slice(PART_RESERVEE_AUX_REPRISES),
  ];
}

async function preparer(maintenant: Date, bilan: BilanDementis): Promise<Pret[]> {
  const prets: Pret[] = [];
  for (const c of await candidats(undefined, bilan)) {
    const { suivi } = c;
    const emisLe = suivi.emisLe ?? maintenant;
    // Aucune expiration avant envoi : la déclaration a pu arriver depuis le dernier essai.
    if (CODES_EN_ATTENTE.includes(suivi.dernierCode)) {
      const dernier = suivi.dernierEssaiLe?.getTime() ?? 0;
      if (maintenant.getTime() - dernier < ATTENTE_DECLARATION_MS) continue;
    }
    const corps = construire(c, emisLe);
    if (!corps.ok) {
      bilan.anomalies += 1;
      continue;
    }
    prets.push({ id: suivi.presentationId, emisLe, texte: corps.texte, cle: corps.cle, suivi });
  }
  return ordonner(prets);
}

/** Juste avant l'envoi, sans rien écrire : toujours à envoyer, avec le même corps ? */
async function toujoursAEnvoyer(pret: Pret): Promise<boolean> {
  const [c] = await candidats(pret.id);
  if (!c) return false;
  const corps = construire(c, pret.emisLe);
  return corps.ok && corps.texte === pret.texte;
}

/**
 * Prend la ligne pour cet essai et fige `emis_le` au premier. `false` : un autre passage l'a
 * prise, on n'envoie pas.
 */
async function reserver(pret: Pret, maintenant: Date): Promise<boolean> {
  const lu = pret.suivi;
  const { count } = await prisma.crmReseauDementi.updateMany({
    where: {
      presentationId: pret.id,
      acquitteLe: null,
      refuseLe: null,
      emisLe: lu.emisLe,
      dernierEssaiLe: lu.dernierEssaiLe,
      essais: lu.essais,
    },
    data: {
      ...(lu.emisLe ? {} : { emisLe: pret.emisLe }),
      dernierEssaiLe: maintenant,
      essais: { increment: 1 },
    },
  });
  return count === 1;
}

async function envoyer(config: ConfigReseau, pret: Pret): Promise<Issue> {
  try {
    const reponse = await fetch(config.url, {
      method: "POST",
      redirect: "error",
      signal: AbortSignal.timeout(DELAI_ENVOI_DEMENTI_MS),
      headers: {
        "Content-Type": "application/json",
        ...entetesReseau({
          secret: config.secret,
          kid: config.kid,
          cle: pret.cle,
          corps: pret.texte,
          maintenant: new Date(),
          chemin: CHEMIN_RESEAU_DEMENTI,
        }),
      },
      body: pret.texte,
    });
    // Seuls le 200 et le 422 ont un corps à lire ; lecture bornée.
    let texte: string | null = null;
    if (reponse.status === 200 || reponse.status === 422) texte = await lireBorne(reponse);
    else await reponse.body?.cancel().catch(() => undefined);
    const genre = lireReponseDementi(reponse.status, texte);
    // Le motif vient de la liste fermée : le texte du CRM n'est jamais recopié.
    if (genre === "attendre_24h") return { genre, code: motifAttente(texte)! };
    if (genre !== "arret_du_passage") return { genre, code: String(reponse.status) };
    const code = STATUTS_CONNUS.includes(reponse.status) ? String(reponse.status) : "http_autre";
    return { genre, code };
  } catch (e) {
    const nom = (e as { name?: unknown } | null)?.name;
    return { genre: "arret_du_passage", code: nom === "TimeoutError" ? "delai" : "reseau" };
  }
}

async function alerterCanal(nature: string, detail: string): Promise<void> {
  await alertCrmSync({ kind: "reseau_canal", nature: `dementis_${nature}`, detail });
}

export async function balayerDementisReseau(maintenant: Date): Promise<BilanDementis> {
  const bilan: BilanDementis = {
    envoyes: 0,
    acquittes: 0,
    figes: 0,
    expires: 0,
    enAttente: 0,
    inattendus: 0,
    anomalies: 0,
    bloques: 0,
    arret: null,
  };
  // Drapeaux AVANT toute lecture.
  if (!isCrmSyncReseauDementisEnabled()) return bilan;

  try {
    const config = configReseauDementi();
    if (!config) {
      bilan.arret = "configuration";
      await alerterCanal(bilan.arret, bilan.arret);
      return bilan;
    }

    const prets = await preparer(maintenant, bilan);
    // Après la préparation : une préparation lente ne mange pas le budget des envois.
    const debut = Date.now();
    for (const pret of prets) {
      if (bilan.envoyes >= PLAFOND_DEMENTIS) break;
      // Pas d'envoi qui pourrait dépasser le budget : le reste part au passage suivant.
      if (Date.now() - debut + DELAI_ENVOI_DEMENTI_MS > BUDGET_DEMENTIS_MS) break;
      if (!(await toujoursAEnvoyer(pret))) continue;
      if (!(await reserver(pret, new Date()))) continue;

      const issue = await envoyer(config, pret);
      bilan.envoyes += 1;

      if (issue.genre === "acquitte") {
        await noter(pret.id, {
          acquitteLe: new Date(),
          resultat: "acquitte",
          dernierCode: issue.code,
        });
        bilan.acquittes += 1;
      } else if (issue.genre === "fige") {
        await noter(pret.id, { refuseLe: new Date(), dernierCode: issue.code });
        bilan.figes += 1;
      } else if (issue.genre === "attendre_24h") {
        const expire = delaiDementiDepasse(pret.emisLe, maintenant);
        await noter(pret.id, {
          dernierCode: issue.code,
          ...(expire ? { refuseLe: new Date(), resultat: "delai_depasse" } : {}),
        });
        if (expire) bilan.expires += 1;
        else bilan.enAttente += 1;
      } else if (issue.genre === "inattendu") {
        await noter(pret.id, { dernierCode: INATTENDU });
        bilan.inattendus += 1;
      } else {
        const { dernierCode } = pret.suivi;
        await noter(pret.id, {
          dernierCode: CODES_EN_ATTENTE.includes(dernierCode) ? dernierCode : issue.code,
        });
        bilan.arret = issue.code;
        await alerterCanal("canal", issue.code);
        break;
      }
    }
    return bilan;
  } catch (e) {
    if (e instanceof OppositionsIllisibles) {
      bilan.arret = "oppositions_illisibles";
      console.error(`[crm-reseau] démentis interrompus : ${bilan.arret}`);
      await alerterCanal("oppositions", bilan.arret);
      return bilan;
    }
    const code = (e as { code?: unknown } | null)?.code;
    // Table ou colonne pas encore migrée (fenêtre app/worker) : sortie propre.
    if (code === "P2021" || code === "P2022") {
      bilan.arret = "table_absente";
      return bilan;
    }
    bilan.arret = typeof code === "string" ? code.slice(0, 32) : "erreur_interne";
    console.error(`[crm-reseau] démentis interrompus : ${bilan.arret}`);
    await alerterCanal("erreur", bilan.arret);
    return bilan;
  } finally {
    for (const [nature, libelle, nombre] of [
      ["dementi_fige", "démentis figés (refus du CRM)", bilan.figes],
      [
        "dementi_delai",
        "démentis figés (refusés plus de 14 jours après le premier envoi)",
        bilan.expires,
      ],
      ["dementi_inattendu", "réponses inattendues sur les démentis", bilan.inattendus],
      ["dementi_anomalie", "démentis non envoyés (anomalie)", bilan.anomalies],
    ] as const) {
      if (nombre > 0)
        await alertCrmSync({
          kind: "reseau_refus",
          nature,
          count: nombre,
          detail: `${libelle} : ${nombre}`,
        });
    }
    // Ces lignes restent bloquées : alerte quand le nombre change, sinon un rappel par mois.
    if (bilan.bloques > 0)
      await alertCrmSync({
        kind: "reseau_refus",
        nature: `dementi_bloque_${bilan.bloques}`,
        count: bilan.bloques,
        detail: `démentis confirmés non aboutis (déclaration refusée ou apporteur sorti du réseau) : ${bilan.bloques}`,
        parMois: true,
      });
  }
}
