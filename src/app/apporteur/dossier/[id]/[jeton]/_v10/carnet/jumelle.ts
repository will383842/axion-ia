/**
 * L'entreprise saisie est-elle déjà dans le carnet de l'apporteur ? Sert seulement à PROPOSER d'y
 * ajouter la personne au lieu de créer un doublon : les règles du carnet ne changent pas.
 */

import type { EntrepriseCarnet, PersonneCarnet } from "@/features/apporteurs-reseau/carnet/service";
import { normalizeSiret } from "@/lib/siret";

const simple = (v: string) =>
  v
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();

/** Numéros des deux côtés : eux seuls décident. Sinon le nom, et la ville quand les deux en ont une. */
export function entrepriseDejaNotee(
  carnet: readonly EntrepriseCarnet[],
  saisie: { entreprise: string; ville: string; numero: string },
): EntrepriseCarnet | null {
  const numero = normalizeSiret(saisie.numero);
  const nom = simple(saisie.entreprise);
  const ville = simple(saisie.ville);
  return (
    carnet.find((e) => {
      const leSien = numero.length === 14 ? e.siret : e.siren;
      if (numero && (leSien || e.siren))
        return leSien ? numero === leSien : numero.slice(0, 9) === e.siren;
      const sienne = simple(e.ville ?? "");
      return nom !== "" && simple(e.entreprise) === nom && (!ville || !sienne || ville === sienne);
    }) ?? null
  );
}

/** La personne saisie est-elle déjà notée sur cette fiche (double envoi, par exemple) ? */
export function personneDejaNotee(
  e: EntrepriseCarnet,
  p: { prenom: string; nom: string; email: string },
): boolean {
  const cle = (x: Pick<PersonneCarnet, "prenom" | "nom" | "email">) =>
    [x.prenom ?? "", x.nom, x.email ?? ""].map(simple).join("|");
  return e.personnes.some((x) => cle(x) === cle(p));
}
