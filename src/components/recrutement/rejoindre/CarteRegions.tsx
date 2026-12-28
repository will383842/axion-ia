// Carte « Qui est dans votre région ? » : LA carte de France de référence (même dessin, même zoom, mêmes gestes
// qu'à l'accueil), usage « presence ». Un point par région au chef-lieu : plein = déjà présent, anneau = place
// libre. Les comptes viennent des fiches réelles (voir `presence-par-region.ts`).
import { CarteFranceUnique } from "@/components/carte-france/CarteFranceUnique";
import type { PresenceRegion } from "@/lib/equipe/presence-par-region";

export function CarteRegions({
  presence,
  hrefFiche,
}: {
  presence: ReadonlyArray<PresenceRegion>;
  hrefFiche?: (slug: string) => string;
}) {
  return (
    <CarteFranceUnique usage="presence" presence={presence} {...(hrefFiche ? { hrefFiche } : {})} />
  );
}
