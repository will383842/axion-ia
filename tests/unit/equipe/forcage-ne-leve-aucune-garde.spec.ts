/**
 * @vitest-environment node
 */
// RED-4i : pour CHAQUE code de l'étage 0, une fiche qui le porte, un examen « à refaire », un administrateur
// autorisé et un motif valide : le forçage (`verifierForcage`) refuse. Un code ajouté demain est couvert par la liste
// parcourue ; le type `Record<CodeGarde, …>` oblige à lui donner un déclencheur.
import { describe, expect, it, vi } from "vitest";

import { TEAM_CONSENT_VERSIONS } from "@/lib/equipe/donnees";
import { CODES_GARDE, type CodeGarde, type EtatGardes } from "@/server/equipe/examen/gardes";

const m = vi.hoisted(() => ({ etat: {} as unknown }));

vi.mock("server-only", () => ({}));
vi.mock("@/server/equipe/interrupteurs", async (orig) => ({
  ...(await orig<typeof import("@/server/equipe/interrupteurs")>()),
  interrupteurEquipeActif: async () => true,
  lireAutorisesForcage: async () => ["admin-1"],
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    teamPageExamen: {
      findFirst: async () => ({
        id: "22222222-2222-4222-8222-222222222222",
        etat: "termine",
        verdict: "a_refaire",
        empreinteDossier: "E1",
      }),
    },
    teamMember: { findUnique: async () => ({ id: "x" }) },
  },
}));
vi.mock("@/server/equipe/examen/dossier", () => ({
  construireDossierPage: async () => ({ empreinte: "E1", etatGardes: m.etat }),
}));

import { verifierForcage } from "@/server/equipe/examen/refus";

const D = new Date("2026-12-01T10:00:00Z");
const propre: EtatGardes = {
  status: "a_valider",
  apporteurReseauId: "11111111-1111-4111-8111-111111111111",
  publicationConsentVersion: TEAM_CONSENT_VERSIONS.publication.apporteurV2.version,
  publicationConsentAt: D,
  withdrawnAt: null,
  erasureRequestedAt: null,
  photoKind: "reelle",
  photoConsentAt: D,
  photoValideeAt: D,
  refusActif: false,
  textesPersonne: ["J'accompagne les artisans du bâtiment à Lyon depuis deux ans."],
  textesPage: ["Camille, collaboratrice Axion-IA.com à Lyon"],
  villePropre: "Lyon",
};
const PORTEURS: Record<CodeGarde, Partial<EtatGardes>> = {
  accord_publication: { publicationConsentVersion: "team-publication-apporteur-v1" },
  apercu_en_cours: { status: "en_apercu" },
  consentement_image: { photoConsentAt: null },
  photo_a_valider: { photoValideeAt: null },
  refus_page: { refusActif: true },
  retrait_effacement: { erasureRequestedAt: D },
  siren: { textesPersonne: ["Mon entreprise : SIRET 123 456 789 00012."] },
  coordonnee: { textesPersonne: ["Écrivez-moi : camille@example.test"] },
  lien_reseau: { textesPersonne: ["Retrouvez-moi sur LinkedIn"] },
  mot_interdit: { textesPage: ["Camille travaille ici depuis 2023"] },
  mention_ia: { textesPage: ["Texte généré par IA"] },
  prix: { textesPersonne: ["Une journée à 1 490 € HT."] },
};

async function forcer(): Promise<string> {
  const r = await verifierForcage({
    memberId: "11111111-1111-4111-8111-111111111111",
    userId: "admin-1",
    examenId: "22222222-2222-4222-8222-222222222222",
    motif: "Relu à la main avec la personne, texte confirmé.",
  });
  return r.ok ? "forcable" : r.code;
}

describe("le forçage ne lève aucune garde", () => {
  it("la fiche propre est forçable (le test est sensible)", async () => {
    m.etat = propre;
    expect(await forcer()).toBe("forcable");
  });
  for (const code of CODES_GARDE) {
    it(`${code} ⇒ refus`, async () => {
      m.etat = { ...propre, ...PORTEURS[code] };
      expect(await forcer()).toMatch(/^garde-/);
    });
  }
});
