/**
 * Carte « Partout en France » du hub Sites web IA : la carte de référence. Fichier À PART de `Corps.tsx`, que
 * partagent les pages filles : elles n'ont pas de carte, elles ne doivent pas embarquer le code client de son zoom.
 */
import { CarteFranceUnique } from "@/components/carte-france/CarteFranceUnique";
import { lireCarteCollaborateurs } from "@/lib/equipe/carte-source";
import { lireMiniFichesCarte } from "@/lib/equipe/mini-fiche-carte";

export async function carteHubSites() {
  const { fiches } = await lireCarteCollaborateurs();
  const miniFiches = await lireMiniFichesCarte();
  return fiches.length > 0 ? (
    <CarteFranceUnique usage="collaborateurs" fiches={fiches} miniFiches={miniFiches} />
  ) : (
    <CarteFranceUnique usage="reference" />
  );
}
