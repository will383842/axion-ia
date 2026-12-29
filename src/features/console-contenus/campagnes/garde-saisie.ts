// Titres tapés puis refusés : gardés 10 minutes pour revenir dans la zone (ils ne tiennent pas dans
// l'adresse). Une entrée par personne et par formulaire.
// Redis en panne au lancement : la saisie passe par un témoin du navigateur, lui aussi de 10 minutes.
import { gunzipSync, gzipSync } from "node:zlib";
import { cookies } from "next/headers";
import { redis } from "@/lib/redis";

const DUREE_S = 600;
const LONGUEUR_MAX = 20000;

/** Un témoin de navigateur plafonne à 4 096 octets, nom et options compris. */
const TEMOIN_MAX = 3800;

/** Un seul témoin pour tout le site : un par campagne ferait dépasser la taille des en-têtes. */
const TEMOIN = "f156_saisie";

const cle = (auteur: string, cible: string): string => `f156:saisie:${auteur}:${cible}`;

/** `false` : saisie non gardée (Redis en panne), l'écran doit le dire. */
export async function garderSaisie(auteur: string, cible: string, texte: string): Promise<boolean> {
  try {
    await redis.set(cle(auteur, cible), texte.slice(0, LONGUEUR_MAX), "EX", DUREE_S);
    return true;
  } catch {
    return false;
  }
}

export async function lireSaisie(auteur: string, cible: string): Promise<string | undefined> {
  try {
    return (await redis.get(cle(auteur, cible))) ?? undefined;
  } catch {
    return undefined;
  }
}

/** Secours sans Redis. `false` : saisie trop longue ou témoin impossible à poser. */
export async function garderSaisieNavigateur(
  auteur: string,
  cible: string,
  texte: string,
): Promise<boolean> {
  try {
    const valeur = gzipSync(JSON.stringify([auteur, cible, texte.slice(0, LONGUEUR_MAX)])).toString(
      "base64url",
    );
    if (valeur.length > TEMOIN_MAX) return false;
    (await cookies()).set(TEMOIN, valeur, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: DUREE_S,
    });
    return true;
  } catch {
    return false;
  }
}

/** Rendue à la seule personne qui l'a tapée, pour le seul formulaire concerné. */
export async function lireSaisieNavigateur(
  auteur: string,
  cible: string,
): Promise<string | undefined> {
  try {
    const valeur = (await cookies()).get(TEMOIN)?.value;
    if (!valeur) return undefined;
    const lu: unknown = JSON.parse(
      gunzipSync(Buffer.from(valeur, "base64url"), {
        maxOutputLength: 8 * LONGUEUR_MAX,
      }).toString("utf8"),
    );
    if (!Array.isArray(lu) || lu[0] !== auteur || lu[1] !== cible) return undefined;
    return typeof lu[2] === "string" ? lu[2] : undefined;
  } catch {
    return undefined;
  }
}
