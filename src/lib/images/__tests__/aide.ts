import type { ReactNode } from "react";

import { construireArbre } from "..";
import { TOUTES_LES_FIXTURES } from "../fixtures";
import type { NomFormat } from "../formats";
import type { Role } from "../regles";

export interface Rendu {
  role: Role;
  nom: string;
  donnees: Record<string, unknown>;
  arbre: ReactNode;
  alt: string;
}

/** Arbre de chaque fixture (sans rastérisation), pour un format. */
export async function arbresDeToutes(format: NomFormat = "partage"): Promise<Rendu[]> {
  return Promise.all(
    TOUTES_LES_FIXTURES.map(async (f) => {
      const r = await construireArbre(f.role, f.donnees, format);
      return { ...f, arbre: r.arbre as ReactNode, alt: r.alt };
    }),
  );
}

export const dimensionsPng = (octets: Buffer): { l: number; h: number } => ({
  l: octets.readUInt32BE(16),
  h: octets.readUInt32BE(20),
});
