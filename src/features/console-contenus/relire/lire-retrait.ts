// « Anciens articles jamais publiés » : LECTURE seule. La sélection est celle du retrait lui-même.
// Base ou file de publication illisible : « indisponible », et rien ne peut être supprimé.

import "server-only";
import { prisma } from "@/lib/prisma";
import {
  listerCandidatsRetrait,
  type ListeRetrait,
} from "@/server/content-gen/publication/retrait-jamais-publies";

export type Anciens =
  { readonly indisponible: true } | ({ readonly indisponible: false } & ListeRetrait);

export async function lireAnciensJamaisPublies(): Promise<Anciens> {
  try {
    return { indisponible: false, ...(await listerCandidatsRetrait(prisma)) };
  } catch (erreur) {
    console.error("[relire] anciens articles indisponibles", erreur);
    return { indisponible: true };
  }
}
