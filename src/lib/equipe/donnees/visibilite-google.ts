// « Cette page sera visible par Google : oui / non, et pourquoi » (PUB-2). Fonction pure, aucun accès base.
//
// Ce que le public verra vraiment : la photo d'une fiche liée à un apporteur n'est montrée qu'une fois validée
// (sinon avatar : même règle que `sansChampsDeValidation`, `photoEnAttenteDeValidation`) ; une adresse qui n'est pas
// celle que la page publique accepte répond 404. Le « non » n'empêche pas la mise en ligne : il se lit, il ne bloque pas.

import { photoEnAttenteDeValidation } from "../photo-publique";
import { evaluerIndexabilite, type MembreIndexable } from "./indexabilite";

export interface VisibiliteGoogle {
  readonly visible: boolean;
  readonly raisons: string[];
}

const RAISON_PHOTO = "la photo n'est pas encore validée : la page sortirait sans photo";
const RAISON_ADRESSE = "l'adresse de la page n'est pas valide : la page serait en erreur";
/** Phrase de `evaluerIndexabilite` que la raison de la photo remplace quand la photo est en attente. */
const MANQUE_PHOTO = "une vraie photo avec l'accord de la personne";

export function visibiliteGoogle(
  m: MembreIndexable & { apporteurReseauId: string | null; photoValideeAt: Date | null },
  // `scoreDoublon` : la fiche anti-doublon y branchera sa raison (« le texte ressemble trop à une autre page »).
  options: { adresseValide: boolean; scoreDoublon?: number | null },
): VisibiliteGoogle {
  const raisons: string[] = [];
  const enAttente = photoEnAttenteDeValidation({
    apporteurReseauId: m.apporteurReseauId,
    photoValideeAt: m.photoValideeAt,
  });
  // Photo non validée : le public voit un avatar.
  const vu: MembreIndexable = enAttente
    ? { ...m, photoKind: "avatar", photoUrl256: null, photoConsentAt: null }
    : m;
  if (enAttente) raisons.push(RAISON_PHOTO);
  if (!options.adresseValide) raisons.push(RAISON_ADRESSE);
  for (const manque of evaluerIndexabilite(vu).manque) {
    if (enAttente && manque === MANQUE_PHOTO) continue;
    raisons.push(`il manque ${manque}`);
  }
  return { visible: raisons.length === 0, raisons };
}
