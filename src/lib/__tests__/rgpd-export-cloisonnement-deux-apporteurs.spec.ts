// @vitest-environment node
// Export art. 15 avec DEUX apporteurs : la fausse base applique le `where` ; l'export de l'un ne contient
// aucune valeur de l'autre (avenants, avenants de page, accord de page provisoire).
import { describe, expect, it, vi } from "vitest";

import { fausseBase, type Ligne } from "../../../tests/helpers/fausse-base";

vi.mock("server-only", () => ({}));
const h = vi.hoisted(() => ({ tables: {} as Record<string, Record<string, unknown>[]> }));
vi.mock("@/lib/prisma", () => ({ prisma: fausseBase(() => h.tables) }));
vi.mock("@/lib/security/email-hash", () => ({ hashEmailForLookup: (e: string) => `h:${e}` }));

import { exporterReseauApporteurPour } from "../rgpd-reseau-apporteur";

const le = new Date("2026-12-20T10:00:00Z");

/** Tout ce qui est propre à une personne porte sa marque (`MARQUE-A` ou `MARQUE-B`). */
function lignesDe(lettre: "A" | "B"): Record<string, Ligne> {
  const marque = `MARQUE-${lettre}`;
  const apporteurId = `${lettre === "A" ? "1" : "2"}1111111-1111-4111-8111-111111111111`;
  const preuve = { cases: [`case-${marque}`], navigateur: `navigateur-${marque}` };
  return {
    apporteurReseau: {
      id: apporteurId,
      emailHash: `h:${lettre.toLowerCase()}@exemple.invalid`,
      prenom: `prenom-${marque}`,
      nom: `nom-${marque}`,
      email: `${lettre.toLowerCase()}@exemple.invalid`,
      statut: "actif",
    },
    apporteurAvenant: {
      apporteurId,
      numero: 1,
      versionDepart: `depart-${marque}`,
      versionCible: `cible-${marque}`,
      statut: "accepte",
      texteAvenantSha256: `avenant-${marque}`,
      proposeAt: le,
      preuve,
    },
    teamPageAvenant: {
      apporteurId,
      version: `page-${marque}`,
      statut: "accepte",
      texteSha256: `texte-page-${marque}`,
      proposeAt: le,
      preuve,
    },
    apporteurPageProvisoireAccord: {
      apporteurId,
      accordAt: le,
      version: `accord-${marque}`,
      departementCode: `dep-${marque}`,
      communeInsee: `commune-${marque}`,
      afficherVille: false,
      preuve: { case: true, navigateur: `navigateur-accord-${marque}` },
    },
  };
}

const A = lignesDe("A");
const B = lignesDe("B");
h.tables = Object.fromEntries(Object.keys(A).map((t) => [t, [A[t]!, B[t]!]]));

describe("export art. 15 : deux apporteurs, aucune valeur de l'autre", () => {
  it.each([
    ["a@exemple.invalid", "A", "B"],
    ["b@exemple.invalid", "B", "A"],
  ])("l'export de %s rend ses avenants et son accord, rien de l'autre", async (email, moi, lui) => {
    const r = await exporterReseauApporteurPour(email);
    expect(r.apporteur!.avenants!.map((v) => v.empreinteTexte)).toEqual([`avenant-MARQUE-${moi}`]);
    expect(r.apporteur!.avenantsPage!.map((v) => v.empreinteTexte)).toEqual([
      `texte-page-MARQUE-${moi}`,
    ]);
    expect(r.apporteur!.accordPageProvisoire!.version).toBe(`accord-MARQUE-${moi}`);
    expect(JSON.stringify(r)).not.toContain(`MARQUE-${lui}`);
  });
});
