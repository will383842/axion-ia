// Verdict n° 2, B3 / avenant [X].18 (b) : le masque des coordonnées est posé à la LECTURE (lecture.ts), donc il tient
// sans l'interrupteur et sans `lireGarde`. Une demande du régime non acceptée ne porte jamais nom, e-mail, téléphone
// ni message ; une acceptée, ou une demande hors régime, les garde.
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  lignes: [] as Array<Record<string, unknown>>,
}));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/pii-crypto", () => ({ decryptPii: (v: string) => v, encryptPii: (v: string) => v }));
vi.mock("@/server/equipe/interrupteurs", () => ({
  CLES_EQUIPE: { gardeDemandes: "equipe.garde_demandes", fenetreRappel: "equipe.fenetre_rappel" },
  interrupteurEquipeActif: async () => false, // INTERRUPTEUR ÉTEINT
}));
vi.mock("@/server/equipe/demandes/reprise", () => ({
  JOB_ID_DEMANDE_VIA_PAGE: "demande-via-page:",
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    teamMemberDemande: { findMany: async () => h.lignes },
    submission: {
      findMany: async () => [
        {
          id: "s1",
          companyName: "Atelier Démo",
          siret: "12345678900012",
          contactName: "Camille Démo",
          contactPhone: "0600000000",
          contactEmail: "camille@exemple.invalid",
          details: { ville: "Villefictive", message: "Mon numéro : 0600000000" },
        },
      ],
    },
    emailLog: { findMany: async () => [] },
  },
}));

import { avecGardes } from "../garde-lecture";
import { coordonneesMasquees } from "@/lib/equipe/coordonnees-masquees";
import { lireDemandesPourEspace } from "../lecture";

const NOW = new Date("2026-12-16T12:00:00Z");
const ligne = (p: Record<string, unknown>) => ({
  id: "d1",
  submissionId: "s1",
  creeAt: new Date("2026-12-16T09:00:00Z"),
  informe: "avec_coordonnees",
  transmiseAt: new Date("2026-12-16T09:01:00Z"),
  fenetreRappelFinAt: null,
  rappelPersonneAt: null,
  repriseAt: null,
  repriseMotif: null,
  rappelAxionAt: null,
  rappelAxionIssue: null,
  relance1At: null,
  relance2At: null,
  relancesMotif: null,
  calendlyEventId: null,
  issue: "en_cours",
  rappelSouhaite: true,
  regime: "garde_v3",
  rappelPersonneIssue: null,
  ...p,
});

beforeEach(() => {
  h.lignes = [];
});

describe("lecture des demandes : masque des coordonnées du régime", () => {
  it("coordonneesMasquees : régime sans acceptation = masqué ; accepté ou hors régime = non", () => {
    expect(coordonneesMasquees("garde_v3", null, {}, NOW)).toBe(true);
    expect(coordonneesMasquees("garde_v3", "autre", {}, NOW)).toBe(true);
    expect(coordonneesMasquees("garde_v3", "acceptee", {}, NOW)).toBe(false);
    expect(coordonneesMasquees(null, null, {}, NOW)).toBe(false);
  });

  it("offre en cours, INTERRUPTEUR ÉTEINT : ni nom, ni téléphone, ni e-mail, ni message", async () => {
    h.lignes = [ligne({})];
    const [d] = await avecGardes(await lireDemandesPourEspace("a1", NOW));
    expect([d!.contactNom, d!.telephone, d!.email, d!.message]).toEqual([null, null, null, null]);
    expect(d!.entreprise).toBeNull();
    expect(JSON.stringify(d)).not.toMatch(/Atelier Démo|12345678900012|siret/i);
    expect(d!.ville).toBeNull();
  });

  it("offre caduque, interrupteur éteint : toujours aucune coordonnée", async () => {
    h.lignes = [
      ligne({ repriseAt: new Date("2026-12-16T17:00:00Z"), repriseMotif: "garde_echue" }),
    ];
    const [d] = await lireDemandesPourEspace("a1", NOW);
    expect([d!.contactNom, d!.telephone, d!.email, d!.message]).toEqual([null, null, null, null]);
  });

  it("acceptée : les coordonnées sortent", async () => {
    h.lignes = [
      ligne({
        rappelPersonneAt: new Date("2026-12-16T11:00:00Z"),
        rappelPersonneIssue: "acceptee",
      }),
    ];
    const [d] = await lireDemandesPourEspace("a1", NOW);
    expect(d!.entreprise).toBe("Atelier Démo");
    expect(d!.contactNom).toBe("Camille Démo");
    expect(d!.telephone).toBe("0600000000");
    expect(d!.email).toBe("camille@exemple.invalid");
    expect(d!.message).toBe("Mon numéro : 0600000000");
  });

  it("demande terminée, sans reprise : la page ne reçoit aucune coordonnée, le nom reste", async () => {
    for (const p of [{ issue: "gagnee" }, { calendlyEventId: "ev1" }, { relancesMotif: "visio" }]) {
      h.lignes = [ligne({ regime: null, ...p })];
      const [d] = await lireDemandesPourEspace("a1", NOW);
      expect([d!.contactNom, d!.telephone, d!.email, d!.message, d!.ville]).toEqual([
        null,
        null,
        null,
        null,
        null,
      ]);
      expect(d!.entreprise).toBe("Atelier Démo");
      expect(JSON.stringify(d)).not.toMatch(/Camille|0600000000|camille@/);
    }
  });

  it("demande reprise : aucune coordonnée, le nom de l'entreprise reste", async () => {
    h.lignes = [ligne({ regime: null, repriseAt: NOW, repriseMotif: "garde_echue" })];
    const [d] = await lireDemandesPourEspace("a1", NOW);
    expect([d!.contactNom, d!.telephone, d!.email, d!.message]).toEqual([null, null, null, null]);
    expect(d!.entreprise).toBe("Atelier Démo");
  });

  it("« Voir en tant que » : même lecture, donc même masque (demande terminée)", async () => {
    // La vue d'un collaborateur passe par `lireDemandesPourEspace` avec l'identifiant de l'apporteur observé.
    h.lignes = [ligne({ regime: null, issue: "gagnee" })];
    const [d] = await lireDemandesPourEspace("apporteur-observe", NOW);
    expect(d!.telephone).toBeNull();
    expect(d!.email).toBeNull();
  });

  it("hors régime : parcours habituel, coordonnées lues comme avant", async () => {
    h.lignes = [ligne({ regime: null })];
    const [d] = await lireDemandesPourEspace("a1", NOW);
    expect(d!.contactNom).toBe("Camille Démo");
    expect(d!.message).toBe("Mon numéro : 0600000000");
  });
});
