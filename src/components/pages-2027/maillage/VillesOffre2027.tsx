/** Bloc « par ville » d'un hub d'offre : toutes les villes indexables de l'offre, dans un `<details>`. SERVEUR. */
import { FAMILLES, type FamillePrestation } from "@/components/prestation-ville-2027/contenu";
import { aVille } from "@/content/villes/page-de-reference";
import { VILLE_DU_SIEGE } from "@/content/villes/villes-indexees";

import { Maillage2027 } from "./Maillage2027";
import { NOM_OFFRE, villesIndexables } from "./villes-par-ville";

export function VillesOffre2027({ famille }: { famille: FamillePrestation }) {
  // Seul le hub de l'audit peut nommer la ville du siège : les essais des autres hubs le refusent.
  const sansSiege = famille !== "audit";
  return (
    <Maillage2027
      id="t-par-ville"
      villes={villesIndexables()
        .filter((v) => !(sansSiege && v.slug === VILLE_DU_SIEGE))
        .map((v) => ({ slug: v.slug, nameFr: aVille(v.nameFr) }))}
      prefixeVille={NOM_OFFRE[famille]}
      resumeVilles={`${NOM_OFFRE[famille]} : votre ville`}
      cheminVilles={FAMILLES[famille].cheminVille}
    />
  );
}
