/**
 * Envoi au CRM des INDICATEURS de chaque apporteur (département, cooptations, ventes par jour).
 * ÉTEINT par défaut.
 *
 * Contenu : `calculerVentesReseau` (`ventes-reseau.ts`), clés fermées, aucune donnée nominative,
 * bancaire ni de commission. Chaque message REMPLACE tout l'état précédent côté CRM : `ventes: []`
 * veut dire « aucune vente ». Une anomalie du calcul n'envoie RIEN, jamais un zéro.
 *
 * Suivi : la seule colonne `empreinteIndicateurs` de `crm_reseau_synchro`. Elle porte l'empreinte
 * du contenu et de la semaine ISO de Paris (donc un renvoi par semaine), ou `refus:<jour>:<début>`
 * après un 422 ou un 409 (pas de nouvel essai ce jour-là pour ce contenu). Aucune ligne n'est créée
 * ni supprimée ; les colonnes de la photo ne sont jamais écrites.
 *
 * Ne part que pour un apporteur contresigné, non écarté, dont la photo est acquittée par le CRM.
 * Passe APRÈS la photo et les déclarations. Ne lève JAMAIS. Journal et alertes : compteurs et
 * codes seulement, jamais une valeur, un identifiant ni le secret.
 *
 * ⚠️ Destiné au WORKER : aucun `server-only`, même indirect.
 */

import { createHash } from "node:crypto";

import { jourParisDe } from "@/features/apporteurs-reseau/challenge-regles";
import { prisma } from "@/lib/prisma";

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

const marqueDeRefus = (empreinte: string, maintenant: Date) =>
  `refus:${jourParisDe(maintenant)}:${empreinte.slice(0, 40)}`;

/**
 * Jamais envoyées, puis modifiées, puis refusées un autre jour. Dans chaque groupe, l'ordre
 * change à chaque passage : une ligne ignorée ou refusée ne garde pas toujours la même place.
 */
function ordre(maintenant: Date) {
  const rang = (p: Pret) => (p.ancienne === null ? 0 : p.ancienne.startsWith("refus:") ? 2 : 1);
  const tirage = (p: Pret) => sha256(`${p.id}:${maintenant.getTime()}`);
  return (a: Pret, b: Pret) => rang(a) - rang(b) || tirage(a).localeCompare(tirage(b));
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
      select: { apporteurId: true, empreinteIndicateurs: true },
    });
    const ecartes = await lireEcartes(ids);
    for (const p of photos)
      if (!ecartes.has(p.apporteurId)) notes.set(p.apporteurId, p.empreinteIndicateurs);
  }
  return { notes, suivant: lignes.length < PAGE ? null : ids[ids.length - 1]! };
}

async function preparer(maintenant: Date, bilan: BilanIndicateurs): Promise<Pret[]> {
  const semaine = semaineIsoParis(maintenant);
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
      const empreinte = sha256(JSON.stringify([contenu, semaine]));
      const ancienne = notes.get(id) ?? null;
      if (ancienne === empreinte || ancienne === marqueDeRefus(empreinte, maintenant)) continue;
      file.push({ id, contenu, empreinte, ancienne });
    }
  } while (apres !== null);
  return file.sort(ordre(maintenant));
}

/** `emis_le` et la clé sont neufs à chaque essai : la clé couvre le corps EXACT. */
async function envoyer(config: ConfigReseau, pret: Pret): Promise<Issue> {
  try {
    const emisLe = new Date();
    const corps = JSON.stringify({ ...pret.contenu, emis_le: emisLe.toISOString() });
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
          maintenant: emisLe,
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

/** La SEULE écriture : une colonne, et seulement si elle n'a pas changé depuis la lecture. */
async function noter(pret: Pret, valeur: string): Promise<void> {
  await prisma.crmReseauSynchro.updateMany({
    where: { apporteurId: pret.id, empreinteIndicateurs: pret.ancienne },
    data: { empreinteIndicateurs: valeur },
  });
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

    const debut = Date.now();
    for (const pret of await preparer(maintenant, bilan)) {
      if (bilan.envoyes >= PLAFOND_INDICATEURS) break;
      // Pas d'envoi qui pourrait dépasser le budget : le reste part au passage suivant.
      if (Date.now() - debut + DELAI_INDICATEURS_MS > BUDGET_INDICATEURS_MS) break;
      if (!(await eligibles(null, pret.id)).notes.has(pret.id)) continue;

      const issue = await envoyer(config, pret);
      bilan.envoyes += 1;

      if (issue.genre === "acquitte") {
        await noter(pret, pret.empreinte);
        bilan.acquittes += 1;
      } else if (issue.genre === "refus" || issue.genre === "conflit") {
        await noter(pret, marqueDeRefus(pret.empreinte, maintenant));
        if (issue.genre === "refus") bilan.refus += 1;
        else bilan.conflits += 1;
      } else if (issue.genre === "ignore") {
        // Le CRM garde un autre état : rien n'est noté.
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
