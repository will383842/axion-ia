/**
 * Registre des 5 réseaux, dans l'ordre du parcours voulu par Will : Facebook → Instagram → LinkedIn → TikTok →
 * Google Business. Chaque entrée vient du fichier de SON développeur (emplacement typé à remplir).
 */
import { LIEN_FICHE_OFFICIELLE } from "@/content/marque/google";
import { FACEBOOK } from "./facebook";
import { GOOGLE_BUSINESS } from "./google-business";
import { INSTAGRAM } from "./instagram";
import { LINKEDIN } from "./linkedin";
import { TIKTOK } from "./tiktok";
import { descriptifDe } from "./textes/descriptif";
import { parcoursPour } from "./textes/commun";
import {
  CLES_RESEAUX,
  type CleReseau,
  type KitPersonne,
  type PersonneKit,
  type ReseauKit,
} from "./types";

const REGISTRE: Readonly<Record<CleReseau, ReseauKit>> = {
  facebook: FACEBOOK,
  instagram: INSTAGRAM,
  linkedin: LINKEDIN,
  tiktok: TIKTOK,
  "google-business": GOOGLE_BUSINESS,
};

/** Les 5 réseaux, dans l'ordre du parcours. */
export const RESEAUX: readonly ReseauKit[] = CLES_RESEAUX.map((c) => REGISTRE[c]);

export function reseauDe(cle: string): ReseauKit | null {
  return (CLES_RESEAUX as readonly string[]).includes(cle) ? REGISTRE[cle as CleReseau] : null;
}

/**
 * Le catalogue (pur), adapté à la personne : descriptif commun et parcours aux liens de SA page. La carte Google
 * (fiche d'Axion-IA.com) est MASQUÉE tant que le lien de la fiche officielle n'est pas renseigné : aucun lien inventé.
 */
export function kitDe(p: PersonneKit): KitPersonne {
  const descriptif = descriptifDe(p);
  return {
    personne: p,
    descriptif,
    reseaux: RESEAUX.filter((r) => r.cle !== "google-business" || LIEN_FICHE_OFFICIELLE !== "").map(
      (r) => ({ ...r, etapesAdaptees: parcoursPour(r, p) }),
    ),
  };
}
