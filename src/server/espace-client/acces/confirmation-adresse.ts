/**
 * Espace client (ADR 0086, lot L5) : la confirmation d'une adresse saisie qui surprend. L'écran prévient,
 * puis l'on recommence en cochant une case. Le sceau prouve au serveur que l'avertissement a été rendu,
 * pour CETTE adresse, CETTE personne, CE geste, CES raisons et CET administrateur, il y a moins d'un quart d'heure.
 *
 * Il passe par une URL : il ne porte ni adresse, ni nom, ni la fiche où l'adresse a été trouvée. PUR.
 */
import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";

/** `autre_fiche` : déjà enregistrée ailleurs. `autre_domaine` : ne finit pas comme celles de la fiche. */
export type RaisonDeDoute = "autre_fiche" | "autre_domaine";

export interface AdresseDouteuse {
  readonly acteurId: string;
  readonly clientId: string;
  readonly membreId: string;
  readonly empreinte: string;
  readonly raisons: readonly RaisonDeDoute[];
  /** Rouvrir un accès fermé est un autre geste que changer une adresse : l'un ne confirme pas l'autre. */
  readonly rouvrir: boolean;
}

export const PARAMETRE_CONFIRMATION = "verifier";
const DUREE_MS = 15 * 60_000;
/** Sans `AUTH_SECRET` (poste de développement, tests) : le sceau ne survit pas à un redémarrage. */
const CLE_DU_PROCESSUS = randomBytes(32);

function signer(a: AdresseDouteuse, expire: number): string {
  const secret = process.env["AUTH_SECRET"];
  const cle = secret
    ? createHmac("sha256", secret).update("espace-client/adresse-a-confirmer").digest()
    : CLE_DU_PROCESSUS;
  const contenu = [
    a.acteurId,
    a.clientId,
    a.membreId,
    a.empreinte,
    [...a.raisons].sort().join("+"),
    a.rouvrir ? "rouvrir" : "changer",
    expire,
  ];
  return createHmac("sha256", cle).update(contenu.join("\n")).digest("base64url");
}

export function scellerConfirmation(a: AdresseDouteuse, maintenant = new Date()): string {
  const expire = maintenant.getTime() + DUREE_MS;
  return `${a.membreId}.${expire}.${signer(a, expire)}`;
}

export function confirmationValable(
  sceau: string | null,
  a: AdresseDouteuse,
  maintenant = new Date(),
): boolean {
  const expire = Number(sceau?.split(".")[1]);
  if (sceau === null || !Number.isSafeInteger(expire) || expire <= maintenant.getTime())
    return false;
  const attendu = Buffer.from(`${a.membreId}.${expire}.${signer(a, expire)}`);
  const recu = Buffer.from(sceau);
  return attendu.length === recu.length && timingSafeEqual(attendu, recu);
}

/** Pour l'ÉCRAN seulement : de quelle personne parle ce sceau ? Rien n'est vérifié ici. */
export function personneAConfirmer(sceau: unknown): string | null {
  if (typeof sceau !== "string") return null;
  return /^([0-9a-f-]{36})\.\d{13}\.[\w-]{43}$/.exec(sceau)?.[1] ?? null;
}
