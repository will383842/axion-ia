/**
 * Interrupteur `espace_client.actif` (ADR 0086) : `eteint` | `essai` | `ouvert`, dans `settings` sous la
 * forme `{"etat": …}`. Lu À CHAQUE REQUÊTE, côté serveur. Clé absente ou valeur inconnue = éteint. Base
 * illisible = fermé aussi ; seul `lireInterrupteur` le distingue, pour dire l'échec au lieu d'un 404. `essai` ne vaut que pour les fiches de test interne.
 *
 * Lecture seule : ce module n'écrit rien. Le seul écrivain est `bascule.ts`, derrière la carte « Espace
 * client » de l'écran Interrupteurs de la console.
 */
import { prisma } from "@/lib/prisma";

export const CLE_ESPACE_CLIENT = "espace_client.actif";

export const ETATS_ESPACE_CLIENT = ["eteint", "essai", "ouvert"] as const;
export type EtatEspaceClient = (typeof ETATS_ESPACE_CLIENT)[number];

/** PURE. Tout ce qui n'est pas reconnu vaut `eteint`. */
export function etatDepuisReglage(valeur: unknown): EtatEspaceClient {
  if (valeur === null || typeof valeur !== "object" || Array.isArray(valeur)) return "eteint";
  const etat = (valeur as { etat?: unknown }).etat;
  return ETATS_ESPACE_CLIENT.find((e) => e === etat) ?? "eteint";
}

/** PURE. L'espace de cette fiche est-il ouvert ? */
export function ouvertPour(etat: EtatEspaceClient, ficheDeTest: boolean): boolean {
  return etat === "ouvert" || (etat === "essai" && ficheDeTest);
}

type Lecteur = { setting: Pick<typeof prisma.setting, "findUnique"> };

/**
 * L'état, ou `illisible`, qui n'ouvre JAMAIS rien. Ne lève pas. Dans une transaction, passer SON client :
 * une seconde connexion prise en route épuiserait la réserve.
 */
export async function lireInterrupteur(
  db: Lecteur = prisma,
): Promise<EtatEspaceClient | "illisible"> {
  try {
    const ligne = await db.setting.findUnique({
      where: { key: CLE_ESPACE_CLIENT },
      select: { value: true },
    });
    return etatDepuisReglage(ligne?.value);
  } catch {
    return "illisible";
  }
}

/** Pour qui n'a pas à distinguer la panne : illisible vaut éteint. */
export async function lireEtatEspaceClient(db: Lecteur = prisma): Promise<EtatEspaceClient> {
  const lu = await lireInterrupteur(db);
  return lu === "illisible" ? "eteint" : lu;
}
