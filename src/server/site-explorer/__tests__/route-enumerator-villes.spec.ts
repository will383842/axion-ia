// Les routes de villes obtenues par la table générée (sans charger les textes) doivent
// être EXACTEMENT celles qu'on obtient avec les vrais contenus, ordre compris.
// Charge volontairement le barrel complet (lent) : c'est le rôle de cette garde.

import { describe, expect, it, vi } from "vitest";

import { VILLES, getIndexableVilles } from "@/content/villes";
import { enumVilles } from "../route-enumerator";

vi.mock("@/lib/prisma", () => ({ prisma: {} }));

const SERVICES = [
  { segment: "audit", cle: "audit" },
  { segment: "interventions", cle: "interventions" },
  { segment: "implementation", cle: "implementation" },
  { segment: "un-a-un", cle: "unAUn" },
  { segment: "sites-web-augmentes", cle: "sitesWeb" },
] as const;

/** Référence : l'ancienne logique, lue directement dans les vrais textes. */
function villesRoutesReelles(): string[] {
  const out: string[] = [];
  for (const v of getIndexableVilles()) {
    out.push(`/fr/implantations/${v.region}/${v.slug}`);
    for (const s of SERVICES) {
      if (!v.copy?.services?.[s.cle]) continue;
      out.push(`/fr/${s.segment}/par-ville/${v.slug}`);
    }
  }
  return out;
}

describe("route-enumerator : routes de villes via la table générée", () => {
  it("rend les mêmes routes que les vrais contenus, dans le même ordre", () => {
    const viaTable = enumVilles()
      .filter((r) => r.source === "content:villes")
      .map((r) => r.pathRendered);
    const reelles = villesRoutesReelles();
    expect(reelles.length).toBeGreaterThan(VILLES.length / 2);
    expect(viaTable).toEqual(reelles);
  });
});
