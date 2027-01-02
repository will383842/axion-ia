/**
 * Quels flyers ont leur fond déposé ? Une lecture d'en-tête par clé : aucun PDF n'est téléchargé. Réglage
 * éteint, stockage non configuré, en panne ou trop lent : le flyer n'est pas listé ; jamais d'exception.
 * Le contenu du fond (pages, format) n'est vérifié qu'à la fabrication du PDF.
 */
import { enteteObjetR2, isR2Configured } from "@/lib/r2-storage";

import { cleFondFlyerA5 } from "../../documents-prives";
import { flyersA5Actifs } from "./interrupteur";
import { FLYERS_A5, type CleFlyerA5 } from "./modele";

/** Le client de stockage n'a pas de délai à lui : la page ne l'attend pas plus longtemps. */
const DELAI_MS = 3_000;

/** `true` : déposé ; `false` : absent ou vide ; `null` : stockage illisible. */
async function depose(cle: CleFlyerA5): Promise<boolean | null> {
  let minuteur: ReturnType<typeof setTimeout> | undefined;
  try {
    const entete = await Promise.race([
      enteteObjetR2(cleFondFlyerA5(cle)),
      new Promise<never>((_r, refuser) => {
        minuteur = setTimeout(() => refuser(new Error("délai")), DELAI_MS);
      }),
    ]);
    return !!entete && entete.taille > 0;
  } catch {
    return null;
  } finally {
    clearTimeout(minuteur);
  }
}

/** Les clés disponibles, dans l'ordre de la liste. */
export async function flyersA5Disponibles(): Promise<CleFlyerA5[]> {
  if (!flyersA5Actifs() || !isR2Configured()) return [];
  const etats = await Promise.all(FLYERS_A5.map((f) => depose(f.cle)));
  if (etats.includes(null)) console.warn("[flyers-a5] stockage privé illisible en partie");
  return FLYERS_A5.filter((_f, i) => etats[i] === true).map((f) => f.cle);
}
