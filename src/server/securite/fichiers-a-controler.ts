/**
 * FICHIERS « À CONTRÔLER » : reçus d'une personne alors que l'antivirus n'a pas répondu.
 *
 * Le fichier est enregistré, mais il n'est ni ouvert, ni téléchargé, ni transmis, et il ne
 * sert à aucune décision d'argent, tant qu'un verdict « sain » n'est pas tombé.
 *
 * La marque vit dans le journal (`activity_logs`, jamais purgé), sans colonne nouvelle :
 *   - `securite.fichier.a_controler`, écrite DANS la transaction du dépôt ;
 *   - puis `securite.fichier.controle_sain` ou `…controle_infecte`. Un fichier ne change pas :
 *     « infecté » l'emporte toujours, « sain » retire la marque. Rien n'est effacé.
 *
 * Le journal illisible fait lever la lecture : l'appelant ne sert rien.
 *
 * Sans `server-only` : la reprise tourne dans le worker.
 */

import { prisma } from "@/lib/prisma";
import { analyserOctets, type VerdictAntivirus } from "@/server/careers/clamav";

import { actives, envoyer } from "./alertes";
import { poserUneFois, raccourcir } from "./compteurs";

export type CibleFichier =
  | "PieceApporteur"
  | "ApporteurChangementIbanRib"
  | "ApporteurFactureRecue"
  | "TrainerDocument"
  /** Accord de financement joint par l'entreprise ; l'identifiant est celui du message. */
  | "OpcoSuiviMessage";

/** « aucune » : jamais marqué, le fichier a été contrôlé à son arrivée. */
export type EtatControle = "aucune" | "a_controler" | "sain" | "infecte";

export const ACTION_A_CONTROLER = "securite.fichier.a_controler";
export const ACTION_CONTROLE_SAIN = "securite.fichier.controle_sain";
export const ACTION_CONTROLE_INFECTE = "securite.fichier.controle_infecte";
const ACTIONS = [ACTION_A_CONTROLER, ACTION_CONTROLE_SAIN, ACTION_CONTROLE_INFECTE];

export const MESSAGE_A_CONTROLER =
  "Ce fichier est « à contrôler » : l'antivirus n'a pas encore répondu. Réessayez dans quelques minutes.";
export const MESSAGE_INFECTE =
  "L'antivirus a trouvé un risque dans ce fichier : il est gardé, mais bloqué.";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DELAI_ANTIVIRUS_MS = 30_000;
const SILENCE_AVIS_S = 6 * 3600;
const CLE_AVIS = "securite:fichiers:a-controler";

type ClientJournal = Pick<typeof prisma, "activityLog">;

/** Pose la marque. À appeler DANS la transaction qui crée le fichier : une panne annule tout. */
export async function marquerAControler(
  tx: ClientJournal,
  cible: CibleFichier,
  id: string,
): Promise<void> {
  await tx.activityLog.create({
    data: { adminUserId: null, action: ACTION_A_CONTROLER, targetType: cible, targetId: id },
  });
}

function etatDe(actions: ReadonlySet<string>): EtatControle {
  if (actions.has(ACTION_CONTROLE_INFECTE)) return "infecte";
  if (actions.has(ACTION_CONTROLE_SAIN)) return "sain";
  return actions.has(ACTION_A_CONTROLER) ? "a_controler" : "aucune";
}

/** Les états des seuls fichiers marqués ; un identifiant absent vaut « aucune ». */
export async function etatsControle(
  cible: CibleFichier,
  ids: readonly string[],
): Promise<Map<string, EtatControle>> {
  const uuids = ids.filter((id) => UUID.test(id));
  if (uuids.length === 0) return new Map();
  const lignes = await prisma.activityLog.findMany({
    where: { targetType: cible, targetId: { in: uuids }, action: { in: ACTIONS } },
    select: { targetId: true, action: true },
  });
  const parId = new Map<string, Set<string>>();
  for (const l of lignes) {
    if (!l.targetId) continue;
    const s = parId.get(l.targetId) ?? new Set<string>();
    parId.set(l.targetId, s.add(l.action));
  }
  return new Map([...parId].map(([id, s]) => [id, etatDe(s)]));
}

export async function etatControle(cible: CibleFichier, id: string): Promise<EtatControle> {
  return (await etatsControle(cible, [id])).get(id) ?? "aucune";
}

async function ecrireVerdict(cible: CibleFichier, id: string, action: string): Promise<void> {
  await prisma.activityLog.create({
    data: { adminUserId: null, action, targetType: cible, targetId: id },
  });
}

/**
 * Note le verdict qu'un appelant vient d'obtenir, et rend ce qu'il doit faire : « infecte »
 * (jamais servi), « muet » (pas de verdict) ou « ok ». Un fichier jamais marqué suit le seul
 * verdict passé.
 */
export async function noterVerdict(
  cible: CibleFichier,
  id: string,
  verdict: VerdictAntivirus,
): Promise<"ok" | "infecte" | "muet"> {
  const etat = await etatControle(cible, id);
  if (etat === "infecte") return "infecte";
  if (verdict.issue === "indisponible") return "muet";
  if (etat === "a_controler") {
    await ecrireVerdict(
      cible,
      id,
      verdict.issue === "sain" ? ACTION_CONTROLE_SAIN : ACTION_CONTROLE_INFECTE,
    );
  } else if (etat === "sain" && verdict.issue === "infecte") {
    await ecrireVerdict(cible, id, ACTION_CONTROLE_INFECTE);
  }
  return verdict.issue === "sain" ? "ok" : "infecte";
}

/** Un fichier gardé et infecté prévient l'équipe (`alertes-fichiers.ts`, plafonné). */
async function analyser(octets: Uint8Array, cible: CibleFichier): Promise<VerdictAntivirus> {
  try {
    return await analyserOctets(octets, DELAI_ANTIVIRUS_MS, {
      circuit: `${LIBELLE_CIRCUIT[cible]}, à contrôler`,
      conserve: true,
    });
  } catch {
    return { issue: "indisponible", raison: "erreur" };
  }
}

const LIBELLE_CIRCUIT: Record<CibleFichier, string> = {
  PieceApporteur: "pièce d'apporteur",
  ApporteurChangementIbanRib: "RIB d'un changement de compte",
  ApporteurFactureRecue: "facture reçue",
  TrainerDocument: "pièce de formateur",
  OpcoSuiviMessage: "accord de financement",
};

/**
 * Avant d'ouvrir, de transmettre ou de décider sur un fichier : un fichier marqué est
 * réanalysé. Jamais marqué : « ok » sans analyse, rien ne change. `lire` n'est appelé que
 * s'il faut analyser ; un contenu absent vaut « muet ».
 */
export async function verifierAvantUsage(
  cible: CibleFichier,
  id: string,
  lire: () => Promise<Uint8Array | null>,
): Promise<"ok" | "infecte" | "muet"> {
  const etat = await etatControle(cible, id);
  if (etat === "aucune" || etat === "sain") return "ok";
  if (etat === "infecte") return "infecte";
  let octets: Uint8Array | null = null;
  try {
    octets = await lire();
  } catch {
    // Contenu illisible : pas de verdict.
  }
  if (!octets) return "muet";
  return noterVerdict(cible, id, await analyser(octets, cible));
}

let dernierAvisSansCompteur = 0;

/**
 * Prévient l'équipe qu'un fichier a été accepté sans contrôle : au plus un message par
 * 6 heures, tous circuits confondus. Ni nom de fichier ni personne. Ne lève jamais.
 */
export async function prevenirFichierAControler(cible: CibleFichier): Promise<void> {
  try {
    if (!actives()) return;
    let avecCompteur = true;
    try {
      if (!(await poserUneFois(CLE_AVIS, SILENCE_AVIS_S))) return;
    } catch {
      if (Date.now() - dernierAvisSansCompteur < SILENCE_AVIS_S * 1000) return;
      dernierAvisSansCompteur = Date.now();
      avecCompteur = false;
    }
    const parti = await envoyer(
      "Antivirus muet : fichier accepté, à contrôler avant ouverture",
      null,
      { origine: LIBELLE_CIRCUIT[cible] },
      "warn",
    );
    if (!parti && avecCompteur) raccourcir(CLE_AVIS, 300);
  } catch {
    // Le message n'empêche jamais un dépôt.
  }
}
