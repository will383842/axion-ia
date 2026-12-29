/**
 * Envoi au CRM des INDICATEURS de chaque apporteur (département, cooptations, ventes par jour).
 * ÉTEINT par défaut.
 *
 * Contenu : `calculerVentesReseau` (`ventes-reseau.ts`), clés fermées, aucune donnée nominative,
 * bancaire ni de commission. Chaque message REMPLACE tout l'état précédent côté CRM : `ventes: []`
 * veut dire « aucune vente ». Une anomalie du calcul n'envoie RIEN, jamais un zéro.
 *
 * Suivi : la seule colonne `empreinteIndicateurs` de `crm_reseau_synchro`, qui porte une marque :
 *  · `essai:<contenu>` posée JUSTE AVANT l'envoi (réservation) ; elle reste si la réponse est
 *    `ignore`, inconnue, ou si le canal échoue : le CRM a peut-être reçu ce contenu, la ligne repart ;
 *  · `<semaine ISO de Paris>:<contenu>` après un acquittement (donc un renvoi par semaine) ;
 *  · `refus:<jour>:<contenu>` après un 422 ou un 409 (pas de nouvel essai ce jour-là pour ce contenu).
 * Aucune ligne n'est créée ni supprimée ; les colonnes de la photo ne sont jamais écrites.
 *
 * Ne part que pour un apporteur contresigné, non écarté, hors dossiers d'essai, dont la photo est acquittée par le CRM.
 * Passe APRÈS la photo et les déclarations. Ne lève JAMAIS. Journal et alertes : compteurs et
 * codes seulement, jamais une valeur, un identifiant ni le secret.
 *
 * ⚠️ Destiné au WORKER : aucun `server-only`, même indirect.
 */

import { createHash } from "node:crypto";

import { jourParisDe } from "@/features/apporteurs-reseau/challenge-regles";
import { idsApporteursHorsEssai } from "@/features/apporteurs-reseau/dossiers-essai-lecture";
import { prisma } from "@/lib/prisma";

import { apporteursConnusActifs } from "./apporteurs-actifs-connus";
import { alertCrmSync } from "./alerts";
import {
  configReseauIndicateurs,
  isCrmSyncReseauIndicateursEnabled,
  type ConfigReseau,
} from "./config";
import { OppositionsIllisibles, lireBorne, lireEcartes } from "./reseau-apporteur";
import { CHEMIN_RESEAU_INDICATEURS, entetesReseau } from "./reseau-signature";
import { calculerVentesReseau, type VentesApporteur } from "./ventes-reseau";

export const PLAFOND_INDICATEURS = 20;
/** Places du plafond gardées aux lignes en échec (essai ou refus), pour n'en oublier aucune. */
export const PART_RESERVEE_AUX_ECHECS = 5;
export const DELAI_INDICATEURS_MS = 10_000;
export const BUDGET_INDICATEURS_MS = 60_000;
const PAGE = 500;

/** Liste fermée des départements acceptés par le CRM. */
const DEPARTEMENT = /^(0[1-9]|1[0-9]|2[1-9]|[3-8][0-9]|9[0-5]|2A|2B|97[1-6])$/;
const STATUTS_CONNUS = [401, 403, 404, 413, 429, 500, 502, 503, 504];

export interface BilanIndicateurs {
  envoyes: number;
  acquittes: number;
  ignores: number;
  inconnus: number;
  refus: number;
  conflits: number;
  anomalies: number;
  /** Code de l'arrêt du passage, ou `null`. */
  arret: string | null;
}

type Contenu = VentesApporteur & { reference_externe: string };

interface Pret {
  id: string;
  contenu: Contenu;
  /** Empreinte du contenu seul, sans la semaine : 40 caractères. */
  empreinte: string;
  /** Valeur lue à la préparation : l'écriture échoue si elle a changé depuis. */
  ancienne: string | null;
}

type Issue =
  | { genre: "acquitte" }
  | { genre: "ignore" }
  | { genre: "inconnu" }
  | { genre: "refus" }
  | { genre: "conflit" }
  | { genre: "canal"; code: string };

const sha256 = (texte: string) => createHash("sha256").update(texte, "utf8").digest("hex");

/** Semaine ISO (année ISO comprise) du jour de Paris : `2026-W53`. */
export function semaineIsoParis(instant: Date): string {
  const d = new Date(`${jourParisDe(instant)}T00:00:00Z`);
  // Le jeudi de la semaine donne l'année ISO.
  d.setUTCDate(d.getUTCDate() + 4 - (d.getUTCDay() || 7));
  const annee = d.getUTCFullYear();
  const semaine = Math.floor((d.getTime() - Date.UTC(annee, 0, 1)) / (7 * 86_400_000)) + 1;
  return `${annee}-W${String(semaine).padStart(2, "0")}`;
}

/** Clés fermées, recopiées une à une ; ventes triées par jour. */
function contenuDe(id: string, v: VentesApporteur): Contenu {
  return {
    reference_externe: `site:apporteur:${id}`,
    departement: v.departement && DEPARTEMENT.test(v.departement) ? v.departement : null,
    cooptations: v.cooptations,
    ventes: v.ventes
      .map(({ jour, nombre, ca_centimes }) => ({ jour, nombre, ca_centimes }))
      .sort((a, b) => a.jour.localeCompare(b.jour)),
  };
}

const marqueDEssai = (empreinte: string) => `essai:${empreinte}`;
const marqueAcquittee = (empreinte: string, maintenant: Date) =>
  `${semaineIsoParis(maintenant)}:${empreinte}`;
const marqueDeRefus = (empreinte: string, maintenant: Date) =>
  `refus:${jourParisDe(maintenant)}:${empreinte}`;

/**
 * Groupe A : jamais envoyées, ou contenu différent du dernier acquitté. Groupe B : même contenu,
 * seule la semaine change. Groupe C : dernier envoi non acquitté (essai ou refus). Dans chaque
 * groupe, le tirage change à chaque passage. A puis B passent devant, mais C garde
 * `PART_RESERVEE_AUX_ECHECS` places du plafond : une ligne qui échoue toujours ne bloque pas les
 * autres et n'est pas oubliée.
 */
function ordonner(prets: Pret[], maintenant: Date): Pret[] {
  const rang = ({ ancienne, empreinte }: Pret) => {
    if (ancienne?.startsWith("essai:") || ancienne?.startsWith("refus:")) return 2;
    return ancienne?.endsWith(`:${empreinte}`) ? 1 : 0;
  };
  const tirage = (p: Pret) => sha256(`${p.id}:${maintenant.getTime()}`);
  const tries = [...prets].sort((a, b) => rang(a) - rang(b) || tirage(a).localeCompare(tirage(b)));
  const devant = tries.filter((p) => rang(p) < 2);
  const echecs = tries.filter((p) => rang(p) === 2);
  const tete = PLAFOND_INDICATEURS - PART_RESERVEE_AUX_ECHECS;
  return [
    ...devant.slice(0, tete),
    ...echecs.slice(0, PART_RESERVEE_AUX_ECHECS),
    ...devant.slice(tete),
    ...echecs.slice(PART_RESERVEE_AUX_ECHECS),
  ];
}

/**
 * Parmi les contresignés (ou `seul`), ceux à qui un envoi est permis : non écartés et photo
 * acquittée. Rend l'empreinte des indicateurs déjà notée.
 */
async function eligibles(apres: string | null, seul?: string) {
  const lignes: { id: string }[] = await prisma.apporteurReseau.findMany({
    where: {
      signeParSocieteAt: { not: null },
      contratSigneCle: { not: null },
      statut: { in: ["signe", "resilie"] },
      ...(seul ? { id: seul } : apres ? { id: { gt: apres } } : {}),
    },
    select: { id: true },
    orderBy: { id: "asc" },
    take: PAGE,
  });
  const ids = lignes.map((l) => l.id);
  const notes = new Map<string, string | null>();
  if (ids.length > 0) {
    const photos = await prisma.crmReseauSynchro.findMany({
      where: { apporteurId: { in: ids }, acquitteLe: { not: null } },
      select: { apporteurId: true, empreinteIndicateurs: true, emisLe: true },
    });
    const ecartes = await lireEcartes(ids);
    // Lu aussi juste avant chaque envoi (`seul`). Une lecture en échec lève : rien ne part.
    const actifs = await apporteursConnusActifs(photos);
    const horsEssai = await idsApporteursHorsEssai(actifs.map((p) => p.apporteurId));
    for (const p of actifs)
      if (!ecartes.has(p.apporteurId) && horsEssai.has(p.apporteurId))
        notes.set(p.apporteurId, p.empreinteIndicateurs);
  }
  return { notes, suivant: lignes.length < PAGE ? null : ids[ids.length - 1]! };
}

async function preparer(maintenant: Date, bilan: BilanIndicateurs): Promise<Pret[]> {
  const file: Pret[] = [];
  let apres: string | null = null;
  do {
    const { notes, suivant }: Awaited<ReturnType<typeof eligibles>> = await eligibles(apres);
    apres = suivant;
    if (notes.size === 0) continue;
    for (const [id, resultat] of await calculerVentesReseau([...notes.keys()])) {
      if ("anomalie" in resultat) {
        bilan.anomalies += 1;
        continue;
      }
      const contenu = contenuDe(id, resultat);
      const empreinte = sha256(JSON.stringify(contenu)).slice(0, 40);
      const ancienne = notes.get(id) ?? null;
      if (
        ancienne === marqueAcquittee(empreinte, maintenant) ||
        ancienne === marqueDeRefus(empreinte, maintenant)
      )
        continue;
      file.push({ id, contenu, empreinte, ancienne });
    }
  } while (apres !== null);
  return ordonner(file, maintenant);
}

/**
 * `emis_le` date l'état LU (le `maintenant` du passage, pris avant la lecture), comme la photo ;
 * l'horodatage de la signature est l'heure réelle d'envoi. La clé couvre le corps EXACT.
 */
async function envoyer(config: ConfigReseau, pret: Pret, maintenant: Date): Promise<Issue> {
  try {
    const corps = JSON.stringify({ ...pret.contenu, emis_le: maintenant.toISOString() });
    const reponse = await fetch(config.url, {
      method: "POST",
      redirect: "error",
      signal: AbortSignal.timeout(DELAI_INDICATEURS_MS),
      headers: {
        "Content-Type": "application/json",
        ...entetesReseau({
          secret: config.secret,
          kid: config.kid,
          cle: `site-ri:${pret.id}:${sha256(corps).slice(0, 32)}`,
          corps,
          maintenant: new Date(),
          chemin: CHEMIN_RESEAU_INDICATEURS,
        }),
      },
      body: corps,
    });
    if (reponse.status !== 200) {
      await reponse.body?.cancel().catch(() => undefined);
      if (reponse.status === 422) return { genre: "refus" };
      if (reponse.status === 409) return { genre: "conflit" };
      const code = STATUTS_CONNUS.includes(reponse.status) ? String(reponse.status) : "http_autre";
      return { genre: "canal", code };
    }
    const lu = JSON.parse((await lireBorne(reponse)) ?? "") as {
      ok?: unknown;
      resultat?: unknown;
    } | null;
    if (lu?.ok !== true) return { genre: "canal", code: "200_non_conforme" };
    if (lu.resultat === "cree" || lu.resultat === "mis_a_jour") return { genre: "acquitte" };
    return { genre: lu.resultat === "ignore" ? "ignore" : "inconnu" };
  } catch (e) {
    if (e instanceof SyntaxError) return { genre: "canal", code: "200_non_conforme" };
    const nom = (e as { name?: unknown } | null)?.name;
    return { genre: "canal", code: nom === "TimeoutError" ? "delai" : "reseau" };
  }
}

/** La SEULE écriture : une colonne, et seulement si elle vaut encore `attendue`. */
async function ecrireMarque(id: string, attendue: string | null, valeur: string): Promise<number> {
  const { count } = await prisma.crmReseauSynchro.updateMany({
    where: { apporteurId: id, empreinteIndicateurs: attendue },
    data: { empreinteIndicateurs: valeur },
  });
  return count;
}

async function alerterCanal(nature: string, detail: string): Promise<void> {
  await alertCrmSync({ kind: "reseau_canal", nature: `indicateurs_${nature}`, detail });
}

export async function balayerIndicateursReseau(maintenant: Date): Promise<BilanIndicateurs> {
  const bilan: BilanIndicateurs = {
    envoyes: 0,
    acquittes: 0,
    ignores: 0,
    inconnus: 0,
    refus: 0,
    conflits: 0,
    anomalies: 0,
    arret: null,
  };
  // Drapeaux AVANT toute lecture.
  if (!isCrmSyncReseauIndicateursEnabled()) return bilan;

  try {
    const config = configReseauIndicateurs();
    if (!config) {
      bilan.arret = "configuration";
      await alerterCanal(bilan.arret, bilan.arret);
      return bilan;
    }

    const prets = await preparer(maintenant, bilan);
    // Après la préparation : une préparation lente ne mange pas le budget des envois.
    const debut = Date.now();
    for (const pret of prets) {
      if (bilan.envoyes >= PLAFOND_INDICATEURS) break;
      // Pas d'envoi qui pourrait dépasser le budget : le reste part au passage suivant.
      if (Date.now() - debut + DELAI_INDICATEURS_MS > BUDGET_INDICATEURS_MS) break;
      if (!(await eligibles(null, pret.id)).notes.has(pret.id)) continue;

      // Réservation : une valeur changée depuis la lecture, on n'envoie pas.
      const essai = marqueDEssai(pret.empreinte);
      if ((await ecrireMarque(pret.id, pret.ancienne, essai)) === 0) continue;

      const issue = await envoyer(config, pret, maintenant);
      bilan.envoyes += 1;

      if (issue.genre === "acquitte") {
        await ecrireMarque(pret.id, essai, marqueAcquittee(pret.empreinte, maintenant));
        bilan.acquittes += 1;
      } else if (issue.genre === "refus" || issue.genre === "conflit") {
        await ecrireMarque(pret.id, essai, marqueDeRefus(pret.empreinte, maintenant));
        if (issue.genre === "refus") bilan.refus += 1;
        else bilan.conflits += 1;
      } else if (issue.genre === "ignore") {
        // Le CRM garde un autre état : la marque d'essai reste.
        bilan.ignores += 1;
      } else if (issue.genre === "inconnu") {
        bilan.inconnus += 1;
      } else {
        bilan.arret = issue.code;
        await alerterCanal("canal", issue.code);
        break;
      }
    }
    return bilan;
  } catch (e) {
    if (e instanceof OppositionsIllisibles) {
      bilan.arret = "oppositions_illisibles";
      console.error(`[crm-reseau] indicateurs interrompus : ${bilan.arret}`);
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
    console.error(`[crm-reseau] indicateurs interrompus : ${bilan.arret}`);
    await alerterCanal("erreur", bilan.arret);
    return bilan;
  } finally {
    for (const [nature, libelle, nombre] of [
      ["indicateurs_refus", "indicateurs refusés (422)", bilan.refus],
      ["indicateurs_conflit", "indicateurs en conflit (409)", bilan.conflits],
      ["indicateurs_ignore", "indicateurs ignorés par le CRM", bilan.ignores],
      ["indicateurs_inconnu", "réponses inconnues sur les indicateurs", bilan.inconnus],
      ["indicateurs_anomalie", "indicateurs non calculés (anomalie)", bilan.anomalies],
    ] as const) {
      if (nombre > 0)
        await alertCrmSync({
          kind: "reseau_refus",
          nature,
          count: nombre,
          detail: `${libelle} : ${nombre}`,
        });
    }
  }
}
