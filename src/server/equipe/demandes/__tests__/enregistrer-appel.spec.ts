/**
 * @vitest-environment node
 *
 * Réception d'une demande sous le régime « appel_v4 » : ce que `enregistrerDemandePage` écrit, avec le VRAI
 * `regimeDemande` (seule la pose de l'offre est doublée ; son comportement est éprouvé sur Postgres réel dans
 * `tests/integration/apporteurs/appel-reception-postgres.spec.ts`).
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  create: vi.fn(),
  findUnique: vi.fn(),
  evenement: vi.fn(),
  avenantPage: vi.fn(),
  apporteur: vi.fn(),
  avenantAppel: vi.fn(),
  retrait: vi.fn(),
  interrupteur: vi.fn(),
  information: vi.fn(),
  opposee: vi.fn(),
  libre: vi.fn(),
  informer: vi.fn(),
  reprise: vi.fn(),
  poser: vi.fn(),
  efface: vi.fn(),
  appelAllume: { v: false },
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    teamMemberDemande: { create: h.create, findUnique: h.findUnique, updateMany: h.efface },
    teamMemberEvent: { create: h.evenement },
    teamPageAvenant: { findFirst: h.avenantPage },
    apporteurReseau: { findUnique: h.apporteur },
    apporteurReseauRetrait: { findFirst: h.retrait },
  },
}));
vi.mock("@/lib/pii-crypto", () => ({ decryptPii: (v: string) => v }));
vi.mock("@/server/equipe/interrupteurs", () => ({
  CLES_EQUIPE: {
    informerCollaborateur: "equipe.informer_collaborateur",
    gardeDemandes: "equipe.garde_demandes",
    appelReception: "equipe.appel_reception",
  },
  interrupteurEquipeActif: async (cle: string) =>
    cle === "equipe.appel_reception" ? h.appelAllume.v : h.interrupteur(cle),
}));
// Dossier actif par défaut : les contrôles de réception sont couverts par `reception-controles.spec.ts`.
vi.mock("@/server/reviews/collaborateur-actif", () => ({
  collaborateurSollicitable: async () => true,
}));
vi.mock("../reglages", () => ({ lireInformation: h.information }));
vi.mock("@/server/email/opposition", () => ({ estOpposee: h.opposee }));
vi.mock("../entreprise-libre", () => ({ entrepriseLibre: h.libre }));
vi.mock("../informer", () => ({ informerCollaborateur: h.informer }));
vi.mock("../fenetre", () => ({ reprendreSansFenetre: h.reprise }));
// `regimeDemande` reste le vrai, avec la lecture de l'avenant injectée (la vraie est fermée par défaut) ;
// seule la pose de l'offre est doublée.
vi.mock("../garde", async (orig) => {
  const vrai = await orig<typeof import("../garde")>();
  return {
    ...vrai,
    regimeDemande: (a: string | null | undefined, d: Date, db?: never) =>
      vrai.regimeDemande(a, d, db, async (...x) => Boolean(await h.avenantAppel(...x))),
    poserGarde: h.poser,
  };
});
vi.mock("../garde-occupation", () => ({ occupeeParUnAutre: async () => false }));
vi.mock("../rappel-garde", () => ({ apporteursAvecRappel: async () => [] }));
vi.mock("../emails-garde", () => ({ envoyerEmailApporteurGarde: vi.fn() }));
vi.mock("@/features/apporteurs-reseau/alerte-telegram", () => ({
  alerterDemandeNonRappelee: vi.fn(),
  alerterRegistreApporteurInconnu: vi.fn(async () => "envoye"),
}));
vi.mock("@/features/apporteurs-reseau/signaler", () => ({ signalerErreurReseau: vi.fn() }));

import { enregistrerDemandePage, type ArgsEnregistrerDemandePage } from "../enregistrer";

const SIRET = "73282932000074";
const args = (sur: Partial<ArgsEnregistrerDemandePage> = {}): ArgsEnregistrerDemandePage => ({
  submissionId: "11111111-1111-4111-8111-111111111111",
  membre: {
    id: "22222222-2222-4222-8222-222222222222",
    slug: "marie-lyon",
    prenom: "Marie",
    apporteurReseauId: "33333333-3333-4333-8333-333333333333",
    publicationConsentVersion: "team-publication-apporteur-v2",
  },
  siret: SIRET,
  rappelSouhaite: true,
  contact: { nom: "Paul Martin", email: "paul@example.invalid", telephone: "0600000000" },
  message: "Bonjour, une question confidentielle.",
  ville: "Lyon",
  entreprise: "Martin SARL",
  ...sur,
});
const MAINTENANT = new Date("2026-12-21T09:00:00.000Z");

beforeEach(() => {
  vi.clearAllMocks();
  h.appelAllume.v = true;
  h.interrupteur.mockResolvedValue(true);
  h.information.mockResolvedValue({ etat: "active", motif: null, depuisAt: null });
  h.apporteur.mockResolvedValue({ email: "marie@example.invalid", statut: "signe" });
  h.avenantAppel.mockResolvedValue({ id: "av-appel" });
  h.retrait.mockResolvedValue(null);
  h.opposee.mockResolvedValue(false);
  h.libre.mockResolvedValue(true);
  h.avenantPage.mockResolvedValue({ id: "avenant-1" });
  h.create.mockResolvedValue({ id: "demande-1", transmiseAt: null });
  h.evenement.mockResolvedValue({});
  h.informer.mockResolvedValue({ informe: true, motif: "avec_coordonnees" });
  h.poser.mockResolvedValue({ statut: "garde" });
  h.efface.mockResolvedValue({ count: 1 });
});

const donneesCreees = () => h.create.mock.calls[0]![0].data as Record<string, unknown>;

describe("réception sous régime appel_v4", () => {
  it("interrupteur ÉTEINT : aucune ligne appel_v4, quoi que disent l'avenant et l'apporteur", async () => {
    h.appelAllume.v = false;
    await enregistrerDemandePage(args(), MAINTENANT);
    await enregistrerDemandePage(args({ siret: null }), MAINTENANT);
    expect(h.create).toHaveBeenCalledTimes(2);
    for (const [a] of h.create.mock.calls) {
      expect((a as { data: Record<string, unknown> }).data["regime"]).toBeUndefined();
    }
    // Aucune lecture de l'apporteur ni de l'avenant « appel » : éteint, on ne regarde rien.
    expect(h.avenantAppel).not.toHaveBeenCalled();
  });

  it("allumé, avenant signé avant la réception : la ligne naît « appel_v4 » et la pose reçoit le régime de la ligne", async () => {
    await enregistrerDemandePage(args(), MAINTENANT);
    expect(donneesCreees()).toMatchObject({ regime: "appel_v4", informe: "avec_coordonnees" });
    expect(h.avenantAppel.mock.calls[0]!.slice(0, 2)).toEqual([expect.any(String), MAINTENANT]);
    expect(h.poser.mock.calls[0]![0]).toMatchObject({
      id: "demande-1",
      regime: "appel_v4",
      siret: SIRET,
      siren: "732829320",
    });
  });

  it("D10 : rend l'heure annoncée au client posée par la garde ; absente sous l'ancien régime", async () => {
    const promesse = new Date("2026-12-21T18:00:00Z");
    h.poser.mockResolvedValue({
      statut: "garde",
      gardeJusquAt: new Date("2026-12-21T17:00:00Z"),
      promesseClientAt: promesse,
    });
    const r = await enregistrerDemandePage(args(), MAINTENANT);
    expect(r.regimeAppel).toEqual({ promesseClientAt: promesse });
    h.appelAllume.v = false;
    const ancien = await enregistrerDemandePage(args(), MAINTENANT);
    expect(ancien).not.toHaveProperty("regimeAppel");
  });

  it("sans SIRET : levée de l'exclusion pour appel_v4 seulement, informe « avec_coordonnees », siret transmis (vide)", async () => {
    const r = await enregistrerDemandePage(args({ siret: null }), MAINTENANT);
    expect(r.avecCoordonnees).toBe(true);
    expect(donneesCreees()).toMatchObject({
      regime: "appel_v4",
      informe: "avec_coordonnees",
      siret: null,
      siren: null,
    });
    expect(h.poser.mock.calls[0]![0]).toMatchObject({ regime: "appel_v4", siret: null });
    expect(h.informer.mock.calls[0]![3]).toEqual({ statut: "garde" });
  });

  it("sans SIRET et SANS avenant : exclusion maintenue (sans_coordonnees_sans_siret, aucun régime)", async () => {
    h.avenantAppel.mockResolvedValue(null);
    await enregistrerDemandePage(args({ siret: null }), MAINTENANT);
    expect(donneesCreees()).toMatchObject({ informe: "sans_coordonnees_sans_siret" });
    expect(donneesCreees()["regime"]).toBeUndefined();
    expect(h.poser).not.toHaveBeenCalled();
  });

  it("avenant accepté APRÈS la réception, apporteur non signé ou retiré : pas de régime", async () => {
    h.avenantAppel.mockResolvedValue(null); // la requête exige accepteAt < réception
    await enregistrerDemandePage(args(), MAINTENANT);
    expect(donneesCreees()["regime"]).toBeUndefined();

    h.create.mockClear();
    h.avenantAppel.mockResolvedValue({ id: "x" });
    h.apporteur.mockResolvedValue({ email: "m@example.invalid", statut: "resilie" });
    await enregistrerDemandePage(args(), MAINTENANT);
    expect(donneesCreees()["regime"]).toBeUndefined();

    h.create.mockClear();
    h.apporteur.mockResolvedValue({ email: "m@example.invalid", statut: "signe" });
    h.retrait.mockResolvedValue({ apporteurId: "a" });
    await enregistrerDemandePage(args(), MAINTENANT);
    expect(donneesCreees()["regime"]).toBeUndefined();
  });

  it("lecture en erreur : fermé, jamais appel_v4 (avec ou sans SIRET)", async () => {
    h.avenantAppel.mockRejectedValue(new Error("base illisible"));
    await enregistrerDemandePage(args(), MAINTENANT);
    expect(donneesCreees()["regime"]).not.toBe("appel_v4");
    h.create.mockClear();
    await enregistrerDemandePage(args({ siret: null }), MAINTENANT);
    expect(donneesCreees()["regime"]).toBeUndefined();
    expect(donneesCreees()).toMatchObject({ informe: "sans_coordonnees_sans_siret" });
  });

  it("une autre cause d'exclusion (accord manquant) l'emporte : jamais de régime appel_v4", async () => {
    await enregistrerDemandePage(
      args({
        siret: null,
        membre: { ...args().membre, publicationConsentVersion: null },
      }),
      MAINTENANT,
    );
    expect(donneesCreees()["regime"]).toBeUndefined();
    expect(donneesCreees()["informe"]).not.toBe("avec_coordonnees");
  });

  describe("sans SIRET, les autres causes d'exclusion l'emportent (jamais appel_v4, aucune offre posée)", () => {
    const sansSiret = (sur: Partial<ArgsEnregistrerDemandePage> = {}) =>
      args({ siret: null, ...sur });
    const rienDePose = () => {
      expect(donneesCreees()["regime"]).toBeUndefined();
      expect(donneesCreees()["informe"]).not.toBe("avec_coordonnees");
      expect(h.poser).not.toHaveBeenCalled();
    };

    it("apporteur en pause", async () => {
      h.information.mockResolvedValue({ etat: "pause", motif: null, depuisAt: null });
      const r = await enregistrerDemandePage(sansSiret(), MAINTENANT);
      expect(r.avecCoordonnees).toBe(false);
      expect(donneesCreees()["informe"]).toBe("non_envoye_pause");
      rienDePose();
    });

    it("page provisoire", async () => {
      const base = args().membre;
      const r = await enregistrerDemandePage(
        sansSiret({ membre: { ...base, provisoire: true } }),
        MAINTENANT,
      );
      expect(r.avecCoordonnees).toBe(false);
      expect(donneesCreees()["informe"]).toBe("non_envoye_page_provisoire");
      rienDePose();
    });

    it("opposition du collaborateur", async () => {
      h.opposee.mockResolvedValue(true);
      const r = await enregistrerDemandePage(sansSiret(), MAINTENANT);
      expect(r.avecCoordonnees).toBe(false);
      expect(donneesCreees()["informe"]).toBe("non_envoye_opposition");
      rienDePose();
    });
  });

  it("double envoi du même formulaire : une seule ligne, aucune seconde offre", async () => {
    h.create.mockRejectedValue(Object.assign(new Error("unique"), { code: "P2002" }));
    h.findUnique.mockResolvedValue({ transmiseAt: MAINTENANT, informe: "avec_coordonnees" });
    const r = await enregistrerDemandePage(args(), MAINTENANT);
    expect(r).toEqual({ informe: true, avecCoordonnees: true });
    expect(h.create).toHaveBeenCalledTimes(1);
    expect(h.poser).not.toHaveBeenCalled();
    expect(h.informer).not.toHaveBeenCalled();
  });
});
