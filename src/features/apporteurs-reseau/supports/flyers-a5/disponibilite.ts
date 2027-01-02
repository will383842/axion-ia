/**
 * Quels flyers ont leur fond déposé ? Une lecture d'en-tête par clé : aucun PDF n'est téléchargé. Réglage
 * éteint, stockage non configuré, en panne ou trop lent : le flyer n'est pas listé ; jamais d'exception.
 * Le contenu du fond (pages, format) n'est vérifié qu'à la fabrication du PDF.
 */
import { enteteObjetR2, isR2Configured, listerObjetsR2 } from "@/lib/r2-storage";

import {
  cleApercuFlyerA5,
  cleFondFlyerA5,
  FACES_APERCU_A5,
  PREFIXE_DOCUMENTS_APPORTEURS,
} from "../../documents-prives";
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

/** Les objets non vides déposés sous le préfixe des documents. */
async function objetsDeposes(): Promise<Set<string>> {
  const deposes = new Set<string>();
  let suite: string | undefined;
  do {
    const page = await listerObjetsR2(PREFIXE_DOCUMENTS_APPORTEURS, suite);
    for (const o of page.objets) if (o.taille > 0) deposes.add(o.cle);
    suite = page.suite ?? undefined;
  } while (suite);
  return deposes;
}

/**
 * Les flyers que l'écran peut montrer : fond ET les deux aperçus déposés. UNE liste du stockage pour toute la
 * page, avec délai. Éteint, non configuré, en panne ou trop lent : aucun (les anciens flyers restent).
 */
export async function flyersA5Affichables(): Promise<CleFlyerA5[]> {
  if (!flyersA5Actifs() || !isR2Configured()) return [];
  let minuteur: ReturnType<typeof setTimeout> | undefined;
  try {
    const deposes = await Promise.race([
      objetsDeposes(),
      new Promise<never>((_r, refuser) => {
        minuteur = setTimeout(() => refuser(new Error("délai")), DELAI_MS);
      }),
    ]);
    return FLYERS_A5.filter(
      (f) =>
        deposes.has(cleFondFlyerA5(f.cle)) &&
        FACES_APERCU_A5.every((face) => deposes.has(cleApercuFlyerA5(f.cle, face))),
    ).map((f) => f.cle);
  } catch {
    console.warn("[flyers-a5] stockage privé illisible : anciens flyers montrés");
    return [];
  } finally {
    clearTimeout(minuteur);
  }
}
