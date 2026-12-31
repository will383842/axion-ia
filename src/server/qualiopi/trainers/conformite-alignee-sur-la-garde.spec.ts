/**
 * REFONTE-502 (G3) — la fiche ne dit plus « bloquant » ce que la garde d'activation
 * (`formateurs-independants/gardes.ts`, étape 3 du C4) n'exige pas.
 */

import { describe, expect, it } from "vitest";

import { peutActiverFormateurIndependant } from "@/server/qualiopi/formateurs-independants/gardes";

import { evaluerConformiteFormateur, type DocumentConformite } from "./conformite";

const NOW = new Date("2026-12-31T12:00:00Z");
const contrat: DocumentConformite = {
  type: "contrat_sous_traitance",
  statutValidation: "valide",
  fichierUrl: "https://drive.example/c.pdf",
  dateEmission: new Date("2026-12-01T00:00:00Z"),
  dateExpiration: null,
};

function bloquants(fiche: {
  numeroDeclaration?: string | null;
  organismeSousTraitantId?: string | null;
}) {
  const r = evaluerConformiteFormateur(
    { statut: "sous_traitant", documents: [contrat], montantRetenuCents: 0, ...fiche },
    NOW,
  );
  return r.manquements.filter((m) => m.gravite === "bloquant").map((m) => m.type);
}

const garde = (organismeSousTraitantId: string | null) =>
  peutActiverFormateurIndependant(
    {
      statut: "sous_traitant",
      sousTraitantVerifieAt: new Date("2026-12-30T00:00:00Z"),
      sousTraitantNda: "84691234569",
      sousTraitantContratSigneAt: null,
      contratsSousTraitance: [{ statutSignature: "signee", annuleeAt: null }],
      finCollaborationAt: null,
      pieces: [],
      cumulHonorairesHtCents: 0,
      organismeSousTraitantId,
    },
    NOW,
  );

describe("conformité de la fiche alignée sur la garde d'activation", () => {
  it("indépendant au numéro renseigné : la garde passe, rien n'est bloquant", () => {
    expect(garde(null).activable).toBe(true);
    const fiche = { numeroDeclaration: "84691234569", organismeSousTraitantId: null };
    expect(bloquants(fiche)).toEqual([]);
  });

  it("les deux justificatifs restent signalés, en alerte", () => {
    const r = evaluerConformiteFormateur(
      {
        statut: "sous_traitant",
        documents: [contrat],
        montantRetenuCents: 0,
        numeroDeclaration: "84691234569",
        organismeSousTraitantId: null,
      },
      NOW,
    );
    expect(r.conforme).toBe(true);
    for (const type of ["nda_sous_traitant", "kbis_avis_sirene"]) {
      expect(r.manquements.find((m) => m.type === type)?.gravite).toBe("alerte");
    }
  });

  it.each([
    ["périmée", "valide", new Date("2026-12-01T00:00:00Z"), "est périmé ("],
    ["en attente", "en_attente", null, "est absent ou non validé ("],
    ["rejetée", "rejete", null, "est absent ou non validé ("],
  ] as const)("pièce non exigée %s : l'état réel est dit", (_cas, statut, fin, attendu) => {
    const r = evaluerConformiteFormateur(
      {
        statut: "sous_traitant",
        documents: [
          contrat,
          ...(["nda_sous_traitant", "kbis_avis_sirene"] as const).map((type) => ({
            ...contrat,
            type,
            statutValidation: statut,
            dateExpiration: fin,
          })),
        ],
        montantRetenuCents: 0,
        numeroDeclaration: "84691234569",
        organismeSousTraitantId: null,
      },
      NOW,
    );
    for (const type of ["nda_sous_traitant", "kbis_avis_sirene"]) {
      const m = r.manquements.find((x) => x.type === type);
      expect(m?.gravite).toBe("alerte");
      expect(m?.message).toContain(attendu);
    }
  });

  it("organisme sous-traitant : la garde exige le Kbis (art. 18.3), il reste bloquant", () => {
    expect(garde("org-1").activable).toBe(false);
    const fiche = { numeroDeclaration: "84691234569", organismeSousTraitantId: "org-1" };
    expect(bloquants(fiche)).toEqual(["kbis_avis_sirene"]);
  });

  it.each([null, "", "  "])("numéro de déclaration %j : toujours bloquant", (numero) => {
    const fiche = { numeroDeclaration: numero, organismeSousTraitantId: null };
    expect(bloquants(fiche)).toEqual(["nda_sous_traitant"]);
  });

  it("fiche non lue : fermé, les deux restent bloquants", () => {
    expect(bloquants({})).toEqual(["nda_sous_traitant", "kbis_avis_sirene"]);
  });
});
