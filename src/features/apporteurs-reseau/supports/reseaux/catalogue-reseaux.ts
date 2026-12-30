/**
 * Registre des 5 réseaux, dans l'ordre du parcours voulu par Will : Facebook → Instagram → LinkedIn → TikTok →
 * Google Business. Chaque entrée vient du fichier de SON développeur (emplacement typé à remplir).
 */
import { FACEBOOK } from "./facebook";
import type { GoogleFiche } from "./google-fiche";
import { GOOGLE_BUSINESS } from "./google-business";
import { INSTAGRAM } from "./instagram";
import { LINKEDIN } from "./linkedin";
import { TIKTOK } from "./tiktok";
import { descriptifDe } from "./textes/descriptif";
import { parcoursPour, sansMaPage } from "./textes/commun";
import { visuelExigeVraiePhoto } from "../kit-reseaux-photo";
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

/** Kit « sans page » et sans photo acceptée : retire les visuels dont la photo réelle est tout le visuel (Google Business). */
function sansVraiePhoto(r: ReseauKit): ReseauKit {
  return { ...r, visuels: r.visuels.filter((v) => !visuelExigeVraiePhoto(v.gabarit)) };
}

/**
 * Le catalogue (pur), adapté à la personne : descriptif commun et parcours aux liens de SA page. La carte Google
 * (fiche d'Axion-IA.com) est MASQUÉE sauf si l'appelant passe `google` (résultat de `googleFiche()` : interrupteur
 * allumé ET lien rempli). Sans lien d'avis, l'étape « lien d'avis » est masquée : jamais une chaîne vide à copier.
 */
export function kitDe(
  p: PersonneKit,
  google: GoogleFiche | null = null,
  options: { titreDuGuide?: boolean } = {},
): KitPersonne {
  const descriptif = descriptifDe(p, options);
  const montrerGoogle = google !== null && google.fiche !== "";
  return {
    personne: p,
    descriptif,
    reseaux: RESEAUX.filter((r) => r.cle !== "google-business" || montrerGoogle)
      .map((r) => (p.sansPage && !p.jetonPhoto ? sansVraiePhoto(r) : r))
      .filter((r) => !p.sansPage || r.visuels.length > 0)
      .map((r) => {
        const etapes = parcoursPour(r, p);
        return {
          ...r,
          pourquoi: sansMaPage(r.pourquoi, p),
          etapesAdaptees:
            r.cle === "google-business" && google?.avis === ""
              ? etapes.filter(
                  (e) => !(e.action?.type === "copier" && e.action.longueur === "lien-avis-google"),
                )
              : etapes,
        };
      }),
  };
}
