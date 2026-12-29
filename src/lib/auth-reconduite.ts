/**
 * Celui qui change son propre mot de passe ou sa double authentification garde
 * SA session : l'action demande la reconduite, pour la seule requête en cours
 * (clé = l'objet `headers()` de cette requête). Rien ne vient du client.
 *
 * N'appeler qu'APRÈS un changement réussi, avec l'identifiant de la session.
 */
import { headers } from "next/headers";

const globale = globalThis as { __reconduitesAdmin?: WeakMap<object, string> };
const demandes = (globale.__reconduitesAdmin ??= new WeakMap<object, string>());

export async function demanderReconduite(adminUserId: string): Promise<void> {
  demandes.set(await headers(), adminUserId);
}

export async function reconduiteDemandee(adminUserId: string): Promise<boolean> {
  try {
    return demandes.get(await headers()) === adminUserId;
  } catch {
    return false; // hors d'une requête
  }
}
