/**
 * @vitest-environment node
 */
// Lecteurs du régime appel : file de la console, libellé de la console, compteurs du menu, relances, filet des régimes inconnus.
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  lignes: [] as Array<Record<string, unknown>>,
  enqueue: vi.fn(),
  maj: vi.fn(),
  garde: false,
}));

vi.mock("@/server/equipe/interrupteurs", () => ({
  CLES_EQUIPE: {
    relancesEntreprise: "equipe.relances_entreprise",
    fenetreRappel: "equipe.fenetre_rappel",
    gardeDemandes: "equipe.garde_demandes",
  },
  lireInterrupteursEquipe: async () => ({
    "equipe.relances_entreprise": { actif: true, depuis: new Date("2026-12-01T00:00:00Z") },
  }),
  interrupteurEquipeActif: async (cle: string) =>
    cle === "equipe.fenetre_rappel" || (cle === "equipe.garde_demandes" && h.garde),
}));
vi.mock("@/server/email/opposition", () => ({ estOpposee: async () => false }));
vi.mock("@/lib/pii-crypto", () => ({ decryptPii: (v: string) => v }));
vi.mock("@/server/queue/queues", () => ({ enqueueEmail: (...a: unknown[]) => h.enqueue(...a) }));
vi.mock("@/lib/prisma", () => ({ prisma: {} }));
vi.mock("../rappel-garde", () => ({ apporteursAvecRappel: async () => [] }));
vi.mock("../fenetre-page", () => ({ ouvrirFenetresPages: async () => undefined }));
vi.mock("../suivi-garde", () => ({ compterGardesAFaire: async () => ({ aAppeler: 0 }) }));
vi.mock("@/features/apporteurs-reseau/signaler", () => ({ signalerErreurReseau: vi.fn() }));
vi.mock("@/features/apporteurs-reseau/alerte-telegram", () => ({
  alerterDemandeNonRappelee: vi.fn(),
  alerterRegistreApporteurInconnu: vi.fn(async () => "envoye"),
}));
vi.mock("../emails-garde", () => ({ envoyerEmailApporteurGarde: vi.fn() }));

import { compterDemandesARappeler } from "@/server/admin/demandes-nav-counts";
import { libelleRappel } from "../console";
import { construireCarte, lireFileRappel } from "../file-rappel";
import { passerGardes, regimeDemande, type DependancesGardes } from "../garde";
import { passerRelancesDemandesPages } from "../relances";

const paris = (l: string) => new Date(`${l}:00+01:00`);
const NOW = paris("2026-12-16T15:00");

function demande(over: Record<string, unknown> = {}) {
  return {
    id: "d1",
    submissionId: "s1",
    memberId: "m1",
    apporteurId: "a1",
    rappelSouhaite: true,
    informe: "avec_coordonnees",
    creeAt: paris("2026-12-04T10:00"),
    transmiseAt: paris("2026-12-04T10:01"),
    fenetreRappelFinAt: null,
    rappelPersonneAt: null,
    repriseAt: null,
    repriseMotif: null,
    rappelAxionAt: null,
    rappelAxionIssue: null,
    relance1At: null,
    relance2At: null,
    relancesMotif: null,
    relancesArreteesAt: null,
    calendlyEventId: null,
    issue: "en_cours",
    regime: null,
    appelEtat: null,
    appelPrisAt: null,
    appelJusquAt: null,
    gardeJusquAt: null,
    ...over,
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  h.lignes = [];
  h.garde = false;
  h.enqueue.mockResolvedValue({ enqueued: true });
  h.maj.mockImplementation(async () => ({ count: 1 }));
});

describe("regimeDemande (7)", () => {
  it("ne rend jamais appel_v4 : null, quel que soit l'apporteur", async () => {
    expect(await regimeDemande("a1", new Date())).toBeNull();
    expect(await regimeDemande(null, new Date())).toBeNull();
  });
});

describe("file de la console et carte (5)", () => {
  it("lit une ligne appel_v4 sans erreur, avec un texte simple", async () => {
    h.lignes = [
      demande({
        regime: "appel_v4",
        appelPrisAt: paris("2026-12-16T11:00"),
        rappelPersonneAt: paris("2026-12-16T12:00"),
      }),
    ];
    const db = {
      teamMemberDemande: { findMany: async () => h.lignes },
      submission: {
        findMany: async () => [
          {
            id: "s1",
            companyName: "Atelier Démo",
            submittedAt: paris("2026-12-04T10:00"),
            contactPhone: null,
          },
        ],
      },
      teamMember: {
        findMany: async () => [{ id: "m1", firstName: "Camille", locationLabel: "Lyon" }],
      },
      emailLog: { findMany: async () => [] },
      apporteurAffectationForcee: { findMany: async () => [] },
    } as never;
    const f = await lireFileRappel(NOW, db);
    expect(f.cartes[0]).toMatchObject({ phase: "rappele", etiquette: "Appel fait par Camille" });
  });
  it("« Je prends » sans contact : à l'équipe, pas de « Reprendre la main » même en fenêtre", () => {
    const e = {
      id: "d1",
      entreprise: "X",
      prenom: "Camille",
      lieu: null,
      recueAt: paris("2026-12-16T09:00"),
      rappelSouhaite: true,
      telephone: null,
      emailNonRemis: false,
    };
    const pris = construireCarte(
      {
        ...e,
        ligne: demande({ regime: "appel_v4", appelPrisAt: paris("2026-12-16T11:00") }) as never,
      },
      NOW,
    );
    expect(pris.phase === "axion_maintenant" || pris.phase === "alerte").toBe(true);
    const fen = construireCarte(
      {
        ...e,
        ligne: demande({
          regime: "appel_v4",
          appelEtat: "option",
          appelJusquAt: paris("2026-12-17T10:00"),
        }) as never,
      },
      NOW,
    );
    expect(fen.phase).toBe("fenetre");
    expect(fen.gestes.reprendre).toBe(false);
    const garde = construireCarte(
      {
        ...e,
        ligne: demande({
          regime: "garde_v3",
          fenetreRappelFinAt: paris("2026-12-17T10:00"),
        }) as never,
      },
      NOW,
    );
    expect(garde.gestes.reprendre).toBe(true);
  });
  it("option échue : « Appel non pris », jamais d'exception", () => {
    const c = construireCarte(
      {
        id: "d1",
        entreprise: "X",
        prenom: "Camille",
        lieu: null,
        recueAt: paris("2026-12-16T09:00"),
        rappelSouhaite: true,
        telephone: null,
        emailNonRemis: false,
        ligne: demande({
          regime: "appel_v4",
          appelJusquAt: paris("2026-12-16T10:00"),
        }) as never,
      },
      NOW,
    );
    expect(c.phase === "axion_maintenant" || c.phase === "alerte").toBe(true);
    expect(c.motif).toBe("Appel non pris");
  });
  it("option échue, appel non pris, e-mail non remis : le motif le dit d'abord", () => {
    const c = construireCarte(
      {
        id: "d1b",
        entreprise: "X",
        prenom: "Camille",
        lieu: null,
        recueAt: paris("2026-12-16T09:00"),
        rappelSouhaite: true,
        telephone: null,
        emailNonRemis: true,
        ligne: demande({
          regime: "appel_v4",
          appelJusquAt: paris("2026-12-16T10:00"),
        }) as never,
      },
      NOW,
    );
    expect(c.motif).toBe("E-mail à Camille non remis");
  });
  it("option échue mais appel pris : « Appel pas fait »", () => {
    const c = construireCarte(
      {
        id: "d2",
        entreprise: "X",
        prenom: "Camille",
        lieu: null,
        recueAt: paris("2026-12-16T09:00"),
        rappelSouhaite: true,
        telephone: null,
        emailNonRemis: false,
        ligne: demande({
          regime: "appel_v4",
          appelJusquAt: paris("2026-12-16T10:00"),
          appelPrisAt: paris("2026-12-16T09:30"),
        }) as never,
      },
      NOW,
    );
    expect(c.motif).toBe("Appel pas fait");
  });
  it("régime inconnu : « Demande à traiter » ; garde_v3 inchangé", () => {
    const base = {
      id: "d3",
      entreprise: "X",
      prenom: "Camille",
      lieu: null,
      recueAt: paris("2026-12-10T09:00"),
      rappelSouhaite: true,
      telephone: null,
      emailNonRemis: false,
    };
    const inconnu = construireCarte(
      {
        ...base,
        ligne: demande({
          regime: "regime_futur",
          appelJusquAt: paris("2026-12-10T10:00"),
        }) as never,
      },
      NOW,
    );
    expect(inconnu.motif).toBe("Demande à traiter");
    const garde = construireCarte(
      { ...base, ligne: demande({ regime: "garde_v3", repriseMotif: "will" }) as never },
      NOW,
    );
    expect(garde.motif).toBe("Repris en main par vous");
  });
  it("libellé de la console : pris sans contact, appel fait, sinon « à faire »", () => {
    const base = { rappelAxionAt: null, rappelAxionPar: null, rappelAxionIssue: null };
    expect(libelleRappel(base)).toBe("à faire");
    const pris = { ...base, appelPrisAt: paris("2026-12-16T11:00"), prenom: "Camille" };
    expect(libelleRappel(pris)).toBe("pris par Camille, appel pas encore fait");
    expect(libelleRappel({ ...pris, rappelPersonneAt: paris("2026-12-16T12:30") })).toBe(
      "appel fait le 16/12 à 12 h 30",
    );
  });
});

describe("compteurs du menu (5)", () => {
  it("une ligne appel_v4 échue compte, une prise « Je prends » sans contact compte aussi, un contact ne compte pas", async () => {
    h.lignes = [
      demande({ id: "e", regime: "appel_v4", appelJusquAt: paris("2026-12-16T10:00") }),
      demande({
        id: "p",
        regime: "appel_v4",
        appelPrisAt: paris("2026-12-16T10:00"),
        appelJusquAt: paris("2026-12-16T10:00"),
      }),
      demande({
        id: "c",
        regime: "appel_v4",
        appelPrisAt: paris("2026-12-16T10:00"),
        rappelPersonneAt: paris("2026-12-16T10:30"),
      }),
      demande({
        id: "o",
        regime: "appel_v4",
        appelEtat: "option",
        appelJusquAt: paris("2026-12-17T10:00"),
      }),
    ];
    const db = {
      teamMemberDemande: { findMany: async () => h.lignes },
      emailLog: { findMany: async () => [] },
      apporteurAffectationForcee: { findMany: async () => [] },
    } as never;
    const c = await compterDemandesARappeler(NOW, db);
    expect(c.maintenant).toBe(2);
  });
});

describe("pastille et liste comptent pareil", () => {
  it("mêmes lignes → même nombre « à rappeler maintenant » (appel, inconnu, vide, garde)", async () => {
    h.lignes = [
      demande({ id: "1", regime: "appel_v4", appelPrisAt: paris("2026-12-16T09:00") }),
      demande({
        id: "2",
        regime: "appel_v4",
        appelEtat: "option",
        appelJusquAt: paris("2026-12-17T10:00"),
      }),
      demande({ id: "3", regime: "appel_v4", appelEtat: "option", appelJusquAt: NOW }),
      demande({ id: "4", regime: "appel_v4", gardeJusquAt: paris("2026-12-17T10:00") }),
      demande({ id: "5", regime: "appel_v4", gardeJusquAt: NOW }),
      demande({
        id: "6",
        regime: "futur",
        appelEtat: "option",
        appelJusquAt: paris("2026-12-17T10:00"),
      }),
      demande({
        id: "7",
        regime: "appel_v4",
        repriseAt: paris("2026-12-16T09:00"),
        appelEtat: "option",
        appelJusquAt: paris("2026-12-17T10:00"),
      }),
      demande({
        id: "8",
        regime: "appel_v4",
        appelPrisAt: paris("2026-12-16T09:00"),
        rappelPersonneAt: paris("2026-12-16T09:30"),
      }),
      demande({ id: "9", regime: null, fenetreRappelFinAt: paris("2026-12-17T10:00") }),
      demande({ id: "10", regime: "garde_v3", fenetreRappelFinAt: paris("2026-12-16T10:00") }),
    ];
    const db = {
      teamMemberDemande: { findMany: async () => h.lignes },
      submission: { findMany: async () => [] },
      teamMember: {
        findMany: async () => [{ id: "m1", firstName: "Camille", locationLabel: null }],
      },
      emailLog: { findMany: async () => [] },
      apporteurAffectationForcee: { findMany: async () => [] },
    } as never;
    const pastille = await compterDemandesARappeler(NOW, db);
    const liste = await lireFileRappel(NOW, db);
    const aLEquipe = liste.cartes.filter(
      (c) => c.phase === "axion_maintenant" || c.phase === "alerte",
    );
    expect(pastille.maintenant).toBe(aLEquipe.length);
    expect(aLEquipe.map((c) => c.id).sort()).toEqual(["1", "10", "3", "5", "6", "7"].sort());
  });
});

describe("relances (4)", () => {
  const dbRel = () =>
    ({
      teamMemberDemande: {
        findMany: async () => h.lignes,
        updateMany: h.maj,
      },
      submission: {
        findMany: async () => [
          {
            id: "s1",
            status: "new",
            deletedAt: null,
            contactEmail: "a@exemple.test",
            submittedAt: paris("2026-12-04T10:00"),
            details: {},
          },
        ],
      },
    }) as never;
  it.each([
    ["option", { appelEtat: "option", appelJusquAt: paris("2026-12-17T10:00") }],
    ["essai", { appelEtat: "essai", appelJusquAt: paris("2026-12-17T10:00") }],
    ["offre", { gardeJusquAt: paris("2026-12-17T10:00") }],
  ])("appel_v4 avec %s ouverte : sautée, aucun arrêt posé, aucun envoi", async (_n, p) => {
    // issue close : sans le saut, la ligne serait ARRÊTÉE (motif « close »).
    h.lignes = [demande({ regime: "appel_v4", issue: "devis", ...p })];
    const r = await passerRelancesDemandesPages(NOW, dbRel());
    expect(r).toEqual({ envoyees: 0, arretees: 0 });
    expect(h.maj).not.toHaveBeenCalled();
    expect(h.enqueue).not.toHaveBeenCalled();
  });
  it("appel_v4 sans offre ni option ouverte : traitée comme les autres (arrêt posé)", async () => {
    h.lignes = [demande({ regime: "appel_v4", issue: "devis", appelEtat: "termine" })];
    const r = await passerRelancesDemandesPages(NOW, dbRel());
    expect(r.arretees).toBe(1);
  });
  it.each([
    ["option échue", { appelEtat: "option", appelJusquAt: paris("2026-12-16T15:00") }],
    ["option sans fin", { appelEtat: "option" }],
    ["offre échue", { gardeJusquAt: paris("2026-12-16T15:00") }],
    [
      "offre reprise",
      { gardeJusquAt: paris("2026-12-17T10:00"), repriseAt: paris("2026-12-16T09:00") },
    ],
    [
      "offre contactée",
      { gardeJusquAt: paris("2026-12-17T10:00"), rappelPersonneAt: paris("2026-12-16T09:00") },
    ],
  ])("appel_v4, %s : ne retient plus la relance (arrêt posé)", async (_n, p) => {
    h.lignes = [demande({ regime: "appel_v4", issue: "devis", ...p })];
    const r = await passerRelancesDemandesPages(NOW, dbRel());
    expect(r.arretees).toBe(1);
  });
  it("offre ou option ouverte mais jointe par l'équipe : arrêt « joint » posé tout de suite", async () => {
    h.lignes = [
      demande({
        regime: "appel_v4",
        appelEtat: "option",
        appelJusquAt: paris("2026-12-17T10:00"),
        rappelAxionIssue: "joint",
      }),
    ];
    const r = await passerRelancesDemandesPages(NOW, dbRel());
    expect(r.arretees).toBe(1);
    expect(h.maj.mock.calls[0]?.[0]?.data?.relancesMotif).toBe("joint");
  });
  it("offre ou option ouverte et « pas joint » : la relance est retenue, seul « joint » ferme la suspension", async () => {
    h.lignes = [
      demande({
        regime: "appel_v4",
        gardeJusquAt: paris("2026-12-17T10:00"),
        // Une tentative d'appel a eu lieu (condition de relance posée par #4090).
        rappelAxionAt: paris("2026-12-16T09:00"),
        rappelAxionIssue: "pas_joint",
      }),
    ];
    const r = await passerRelancesDemandesPages(NOW, dbRel());
    expect(r.envoyees).toBe(0);
    expect(r.arretees).toBe(0);
  });
  it("sans régime : comportement inchangé (relance J+2 envoyée)", async () => {
    h.lignes = [
      demande({ rappelAxionAt: paris("2026-12-16T09:00"), rappelAxionIssue: "pas_joint" }),
    ];
    const r = await passerRelancesDemandesPages(NOW, dbRel());
    expect(r.envoyees).toBe(1);
  });
});

describe("filet des régimes inconnus (6)", () => {
  type L = Record<string, unknown>;
  const LIMITE = paris("2026-12-16T14:00");
  function dbG(lignes: L[], evenements: L[] = [], soumissions: L[] = []) {
    return {
      teamMemberDemande: {
        findMany: async (a: { where: { regime?: unknown; appelEtat?: unknown } }) =>
          // le filtre est aussi tenu côté code : on rend tout ce qui a une heure passée, à lui de trier
          // (la requête des orphelines porte `appelEtat` : elle ne rend rien ici)
          a.where.regime && typeof a.where.regime === "object" && !("appelEtat" in a.where)
            ? lignes
            : [],
        updateMany: async (a: { where: { id: string }; data: L }) => {
          const l = lignes.find((x) => x["id"] === a.where.id && x["repriseAt"] === null);
          if (!l) return { count: 0 };
          Object.assign(l, a.data);
          return { count: 1 };
        },
      },
      teamMemberEvent: { create: async (a: { data: L }) => (evenements.push(a.data), {}) },
      submission: { findMany: async () => soumissions },
      presentationEntreprise: {},
      teamMember: {},
      apporteurReseau: {},
      siteSetting: { findUnique: async () => null },
    } as never;
  }
  const dep = () =>
    ({
      envoyer: vi.fn(async () => "envoye"),
      alerter: vi.fn(async () => "envoye"),
      priseEnCharge: vi.fn(async () => ({ ok: true })),
    }) as unknown as DependancesGardes & { alerter: ReturnType<typeof vi.fn> };
  const inconnue = (p: L = {}) => ({
    id: "i1",
    memberId: "m1",
    submissionId: "s1",
    regime: "regime_futur",
    gardeJusquAt: LIMITE,
    repriseAt: null,
    reprisePar: null,
    ...p,
  });

  it("reprise par l'équipe, datée de l'heure limite, alerte sans donnée personnelle", async () => {
    const l = inconnue();
    const d = dep();
    const r = await passerGardes(NOW, dbG([l]), d);
    expect(r.reprises).toBe(1);
    expect(l["repriseAt"]).toEqual(LIMITE);
    expect(l["reprisePar"]).toBe("systeme");
    expect(d.alerter).toHaveBeenCalledTimes(1);
    const arg = d.alerter.mock.calls[0]![0] as Record<string, unknown>;
    expect(Object.keys(arg).sort()).toEqual(["demandeId", "etape", "lienConsole", "motif"]);
  });
  it("interrupteur de la garde ALLUMÉ : même filet", async () => {
    h.garde = true;
    const l = inconnue();
    const d = dep();
    expect((await passerGardes(NOW, dbG([l]), d)).reprises).toBe(1);
    expect(l["repriseAt"]).toEqual(LIMITE);
    expect(d.alerter).toHaveBeenCalledTimes(1);
  });
  it("le nom ou l'adresse saisis ressemblent à un essai : l'alerte part quand même", async () => {
    const d = dep();
    const s = { id: "s1", contactName: "Test Test", contactEmail: "test@axion-ia.com" };
    expect((await passerGardes(NOW, dbG([inconnue()], [], [s]), d)).reprises).toBe(1);
    expect(d.alerter).toHaveBeenCalledTimes(1);
  });
  it("appel_v4 et garde_v3 ne sont PAS repris par le filet", async () => {
    const a = inconnue({ id: "a", regime: "appel_v4" });
    const g = inconnue({ id: "g", regime: "garde_v3" });
    const r = await passerGardes(NOW, dbG([a, g]), dep());
    expect(r.reprises).toBe(0);
    expect(a["repriseAt"]).toBeNull();
    expect(g["repriseAt"]).toBeNull();
  });
  it("heure à venir : rien (l'interrogation ne rend que les heures passées)", async () => {
    const d = dep();
    const l = inconnue({ gardeJusquAt: paris("2026-12-17T14:00") });
    // la doublure rend la ligne ; le filet ne doit pas se fier au seul filtre de la base
    const r = await passerGardes(NOW, dbG([l]), d);
    expect(r.reprises).toBe(0);
    expect(l["repriseAt"]).toBeNull();
    expect(d.alerter).not.toHaveBeenCalled();
  });
});
