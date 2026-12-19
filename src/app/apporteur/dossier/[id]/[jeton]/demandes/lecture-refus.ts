// Lecture du refus porté par l'adresse de retour (?refus=…&demande=…). Seul un CODE connu et un identifiant de forme
// UUID sont repris : jamais un texte libre.
import { TEXTES_GARDE } from "./textes-garde";

export type RefusDemande = { demandeId: string; code: string };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function lireRefusDemande(sp: {
  refus?: string | string[];
  demande?: string | string[];
}): RefusDemande | null {
  const un = (v: string | string[] | undefined) => (typeof v === "string" ? v : "");
  const code = un(sp.refus);
  const demandeId = un(sp.demande);
  return Object.hasOwn(TEXTES_GARDE.refusParCode, code) && UUID.test(demandeId)
    ? { demandeId, code }
    : null;
}
