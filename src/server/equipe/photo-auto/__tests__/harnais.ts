// Éléments communs aux tests du circuit. `vi.mock` ne se partage pas entre fichiers : chaque spec
// répète son bloc de mocks, mais les fabriques de données et les assertions d'invariant sont ici.
import { existsSync } from "node:fs";
import { join } from "node:path";
import { expect } from "vitest";

import { nomDisque, tousLesNomsDisque } from "../../photo-variantes";
import type { FauxEtat } from "./faux";

export function jetonCourant(etat: FauxEtat): string | null {
  const url = etat.members[0]?.["photoUrl256"] as string | null | undefined;
  return url ? (/\/photo\/([a-f0-9]{32})\//.exec(url)?.[1] ?? null) : null;
}

/** S-11 : au plus une ligne `publiee` par fiche, et son jeton est celui du pointeur. */
export function verifierInvariant(etat: FauxEtat): void {
  for (const m of etat.members) {
    const publiees = etat.photos.filter(
      (p) => p["memberId"] === m["id"] && p["etat"] === "publiee",
    );
    expect(publiees.length).toBeLessThanOrEqual(1);
    const url = m["photoUrl256"] as string | null;
    if (url) {
      expect(publiees).toHaveLength(1);
      expect(url).toBe(`/api/equipe/photo/${publiees[0]!["jeton"] as string}/256`);
    } else {
      expect(publiees).toHaveLength(0);
    }
  }
}

export function fichiersPublicsPresents(pub: string, jeton: string): string[] {
  return tousLesNomsDisque(jeton).filter((n) => existsSync(join(pub, n)));
}

export const nom640 = (jeton: string) => nomDisque(jeton, 640, "webp", false);
