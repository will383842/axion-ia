import { beforeEach, describe, expect, it, vi } from "vitest";

// Aucune commission sans SIREN actif : l'entreprise de l'apporteur est fermée au registre public (relevé « fermee »),
// sans justificatif d'immatriculation récent : rien ne naît, une seule alerte interne ; sur panne de lecture, rien ne
// naît et aucune alerte. Rien n'est marqué : la commission naît au passage suivant.

const etat = vi.hoisted(() => ({
  registre: null as string | null,
  registreParId: new Map<string, string>(),
  pannesRegistre: false,
  piecesImmat: [] as Array<Record<string, unknown>>,
  confirmees: [] as unknown[],
  reservees: [] as unknown[],
  payees: [] as unknown[],
  lignes: [] as unknown[],
  commissions: [] as Array<Record<string, unknown>>,
  crees: [] as Array<Record<string, unknown>>,
  devisParId: new Map<string, Record<string, unknown>>(),
  siretsDevis: new Map<string, string>(),
  enAttente: [] as Array<{ factureId: string; siren: string; creeAt: Date }>,
  paiements: [] as Array<{ id: string; paidAt: Date | null; client?: { siren: string | null } }>,
  decisions: new Map<
    string,
    { presentationId: string | null; aucune: boolean; decidee: boolean }
  >(),
  ouvertes: new Map<string, { candidats: string[]; siren: string }>(),
  alertes: [] as Array<{ code: string; message: string; jobId: string }>,
  envoyes: new Set<string>(),
  fenetres: new Map<string, { ouverteAt: Date; finAt: Date }>(),
  societeOccupee: false,
  pannes: { societe: false, devis: false },
  relecture: new Map<string, Record<string, unknown>>(),
  presentationsParEmail: [] as unknown[],
  lecturesEmail: 0,
  verrous: 0,
  optionsTransaction: [] as unknown[],
  lignesSousVerrou: new Set<string>(),
  ordre: [] as string[],
  sirens: new Map<string, string | null>(),
  sequences: new Map<string, Array<string | null>>(),
  panneApres: new Map<string, number>(),
  lectures: new Map<string, number>(),
  vigilances: 0,
  etablissements: new Map<
    string,
    { siret: string | null; entreprise: boolean; exclus: string[] }
  >(),
}));

vi.mock("../etablissement-presentation", async (orig) => {
  const vrai = await orig<typeof import("../etablissement-presentation")>();
  return {
    ...vrai,
    lireEtablissements: async (ids: readonly string[]) =>
      new Map(ids.map((id) => [id, etat.etablissements.get(id) ?? vrai.AVANT_2_6] as const)),
    lireSiretsDevis: async () => etat.siretsDevis,
    lireDecisionsAAttribuer: async () => etat.decisions,
    lireAAttribuerEnAttente: async () => etat.enAttente,
    ouvrirAAttribuer: vi.fn(
      async (e: { factureId: string; siren: string; candidats: readonly string[] }) => {
        if (etat.ouvertes.has(e.factureId)) return false;
        etat.ouvertes.set(e.factureId, { candidats: [...e.candidats], siren: e.siren });
        return true;
      },
    ),
  };
});
vi.mock("../occupation", async (orig) => {
  const vrai = await orig<typeof import("../occupation")>();
  return {
    ...vrai,
    priseEnChargeSocieteOccupe: vi.fn(async () => {
      if (etat.pannes.societe) throw new Error("lecture impossible");
      return etat.societeOccupee;
    }),
  };
});
vi.mock("../fenetre-page", async (orig) => {
  const vrai = await orig<typeof import("../fenetre-page")>();
  return {
    ...vrai,
    lireFenetrePage: vi.fn(async (id: string) => etat.fenetres.get(id) ?? null),
  };
});
vi.mock("../avoir-client", () => ({ reprendreApresAvoirsClients: vi.fn(async () => ({})) }));
vi.mock("@sentry/nextjs", () => ({ captureException: vi.fn() }));
vi.mock("@/lib/security/email-hash", () => ({
  hashEmailForLookup: (e: string | null | undefined) => (e ? `h-${e}` : null),
}));
vi.mock("@/lib/pii-crypto", () => ({ decryptPii: (v: unknown) => v }));
vi.mock("@/lib/destinataires-internes", () => ({ destinataireAlertesInternes: () => "a@b.fr" }));
vi.mock("@/server/queue/queues", () => ({
  enqueueEmail: vi.fn(
    async (
      _g: string,
      _d: string,
      _l: string,
      payload: { code: string; message: string },
      opts: { jobId: string },
    ) => {
      etat.envoyes.add(opts.jobId);
      etat.alertes.push({ code: payload.code, message: payload.message, jobId: opts.jobId });
      return { enqueued: true };
    },
  ),
}));
vi.mock("../envois", () => ({ envoyer: vi.fn(async () => "envoye") }));
vi.mock("../jeton", () => ({ urlDossier: () => null }));
vi.mock("../alerte-vigilance", () => ({ alerterPiecesVigilanceDeposees: vi.fn(async () => 0) }));
vi.mock("../commissions", () => ({
  libererSiPiecesValides: vi.fn(async () => 0),
  relancerVigilance: vi.fn(async () => false),
  demanderVigilance: vi.fn(async () => {
    etat.vigilances += 1;
    return "deja";
  }),
  dejaEnvoye: vi.fn(async (jobId: string) => etat.envoyes.has(jobId)),
  piecesVigilanceValides: vi.fn(async () => true),
  statutApresVigilance: vi.fn(async () => ({ statut: "due", demander: false })),
}));
// L'examen de l'appel d'origine a ses propres tests (Postgres réel) : ici les tables de l'examen sont « absentes ».
vi.mock("../examen-commission", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../examen-commission")>()),
  examenDisponible: vi.fn(async () => false),
}));
vi.mock("@/lib/prisma", () => {
  // SIREN de l'apporteur LU EN BASE : valeur fixe, suite de valeurs (une par lecture), ou panne après n lectures.
  const lireSiren = (id: string): string | null => {
    const n = etat.lectures.get(id) ?? 0;
    etat.lectures.set(id, n + 1);
    const limite = etat.panneApres.get(id);
    if (limite !== undefined && n >= limite) throw new Error("lecture impossible");
    const suite = etat.sequences.get(id);
    if (suite) return suite[Math.min(n, suite.length - 1)] ?? null;
    return etat.sirens.get(id) ?? null;
  };
  const creer = async (a: { data: Record<string, unknown> }) => {
    etat.crees.push(a.data);
    etat.commissions.push({
      factureId: a.data.factureId,
      apporteurId: a.data.apporteurId,
      parrainage: a.data.parrainage ?? false,
      statut: a.data.statut,
      montantCents: a.data.montantCents,
    });
    return a.data;
  };
  const relire = async (a: { where: { id: string } }) =>
    etat.relecture.get(a.where.id) ?? {
      statut: "reservee",
      confirmeeAt: null,
      protegeeJusquAt: null,
    };
  const tx = {
    $executeRaw: vi.fn(async () => {
      etat.verrous += 1;
      etat.ordre.push("verrou");
      return 1;
    }),
    commissionApporteur: { create: vi.fn(creer) },
    // SIREN de l'apporteur relu sous le verrou (règle du même SIREN).
    apporteurReseau: {
      findUnique: vi.fn(async (a: { where: { id: string } }) => {
        etat.ordre.push("siren-sous-verrou");
        return { siren: lireSiren(a.where.id) };
      }),
    },
    // Lectures FRAÎCHES sous le verrou : la relecture et la ligne « à attribuer » du moment.
    presentationEntreprise: {
      findUnique: vi.fn(async (a: { where: { id: string } }) => {
        etat.ordre.push("relecture");
        return relire(a);
      }),
    },
    commandeAAttribuer: {
      findFirst: vi.fn(async (a: { where: { factureId: { in: string[] } } }) => {
        etat.ordre.push("ligne");
        const id = a.where.factureId.in.find(
          (x) => etat.decisions.has(x) || etat.ouvertes.has(x) || etat.lignesSousVerrou.has(x),
        );
        return id ? { factureId: id } : null;
      }),
    },
  };
  return {
    prisma: {
      $transaction: vi.fn(async (fn: (t: typeof tx) => unknown, opts?: unknown) => {
        etat.optionsTransaction.push(opts);
        return fn(tx);
      }),
      $executeRaw: vi.fn(async () => 1),
      presentationEntreprise: {
        findMany: vi.fn(
          async (a: { where: { id?: unknown; personneEmailHash?: unknown; statut?: unknown } }) => {
            if (a.where.personneEmailHash) {
              etat.lecturesEmail += 1;
              const voulues = (a.where.personneEmailHash as { in: string[] }).in;
              return (etat.presentationsParEmail as Array<{ personneEmailHash: string }>).filter(
                (x) => voulues.includes(x.personneEmailHash),
              );
            }
            return a.where.id ? etat.reservees : etat.confirmees;
          },
        ),
        findUnique: vi.fn(async (a: { where: { id: string } }) => relire(a)),
        updateMany: vi.fn(async () => ({ count: 0 })),
      },
      factureFormation: {
        findMany: vi.fn(
          async (a: { where: { id?: unknown; statut?: string; avoirDeId?: unknown } }) => {
            if (a.where.id) return etat.paiements;
            if (a.where.statut === "payee") return etat.payees;
            if (a.where.avoirDeId === null) return etat.lignes;
            return [];
          },
        ),
      },
      commissionApporteur: {
        findMany: vi.fn(async (a?: { where?: { palier?: unknown } }) =>
          a?.where?.palier
            ? []
            : etat.commissions.map((c) => ({ creeAt: new Date("2026-07-01T00:00:00Z"), ...c })),
        ),
        groupBy: vi.fn(async () => []),
        create: vi.fn(creer),
      },
      presentationReservation: {
        findMany: vi.fn(async () =>
          (etat.reservees as Array<{ id: string }>).map((p) => ({
            presentationId: p.id,
            reserveeJusquAt: new Date("2026-05-09T00:00:00Z"),
            echueAt: null,
          })),
        ),
      },
      apporteurAvenant: { findMany: vi.fn(async () => []) },
      apporteurControleRegistre: {
        findUnique: vi.fn(async (a: { where: { apporteurId: string } }) => {
          if (etat.pannesRegistre) throw new Error("lecture impossible");
          const e = etat.registreParId.get(a.where.apporteurId) ?? etat.registre;
          return e ? { etat: e } : null;
        }),
      },
      pieceApporteur: { findMany: vi.fn(async () => etat.piecesImmat) },
      devis: {
        findMany: vi.fn(async () => []),
        findUnique: vi.fn(async (a: { where: { id: string } }) => {
          if (etat.pannes.devis) throw new Error("lecture impossible");
          return etat.devisParId.get(a.where.id) ?? null;
        }),
      },
      apporteurReseau: {
        findMany: vi.fn(async (a?: { where?: { id?: { in: string[] } } }) =>
          (a?.where?.id?.in ?? []).map((id) => ({ id, siren: lireSiren(id) })),
        ),
        findUnique: vi.fn(async (a: { where: { id: string }; select?: { siren?: boolean } }) =>
          a.select?.siren
            ? { siren: lireSiren(a.where.id) }
            : { signatureApporteur: { version: "2.8" } },
        ),
      },
    },
  };
});

import { passerReseauApporteurs } from "../passage-quotidien";

const MAINTENANT = new Date("2026-07-09T08:00:00Z");
const SIREN = "123456782"; // fictif, clé de Luhn valable
const AUTRE_SIREN = "356000000"; // fictif, clé de Luhn valable
const CODE = "apporteur_commission_registre_ferme";

const apporteur = {
  prenom: "A",
  nom: "B",
  email: "a@b.fr",
  parrainId: null as string | null,
  signeParSocieteAt: null as Date | null,
  signatureApporteur: { version: "2.8" } as unknown,
};
const reservee = {
  id: "P1",
  apporteurId: "APP1",
  siren: SIREN,
  denomination: "Acme",
  recueAt: new Date("2026-03-10T00:00:00Z"),
  statut: "reservee",
  confirmeeAt: null,
  protegeeJusquAt: null,
  apporteur,
};
const confirmee = {
  ...reservee,
  statut: "confirmee",
  confirmeeAt: new Date("2026-03-12T00:00:00Z"),
  protegeeJusquAt: new Date("2026-09-12T00:00:00Z"),
};

type Opts = {
  client?: Record<string, unknown>;
  id?: string;
  devisId?: string;
  devis?: Record<string, unknown>;
};
function uneLigne(o: Opts = {}) {
  const id = o.id ?? "F1";
  const devisId = o.devisId ?? "D1";
  return {
    id,
    devisId,
    statut: "payee",
    avoirDeId: null,
    activite: "implementation",
    montantHtCents: 400_000,
    emiseAt: new Date("2026-06-01T00:00:00Z"),
    paidAt: new Date("2026-06-15T00:00:00Z"),
    devis: {
      acceptedAt: new Date("2026-03-20T00:00:00Z"),
      sentAt: new Date("2026-03-15T00:00:00Z"),
      createdAt: new Date("2026-03-14T00:00:00Z"),
      replacesDevisId: null,
      ...o.devis,
    },
    client: { siren: SIREN, siret: null, ...o.client },
  };
}
function unePayee(o: Opts = {}) {
  const l = uneLigne(o);
  etat.payees = [{ id: l.id, devisId: l.devisId }];
  etat.lignes = [l];
}

/** Présentation CONFIRMÉE de APP1 : la commission s'écrit sur le chemin direct, sans verrou. */
function cheminDirect() {
  etat.confirmees = [confirmee];
  etat.reservees = [];
}

const alertes = () => etat.alertes.filter((a) => a.code === CODE);

beforeEach(() => {
  etat.registre = null;
  etat.registreParId = new Map();
  etat.pannesRegistre = false;
  etat.piecesImmat = [];
  etat.confirmees = [];
  etat.reservees = [reservee]; // réservée : la commission s'écrit sous le verrou
  etat.payees = [];
  etat.lignes = [];
  etat.commissions = [];
  etat.crees = [];
  etat.devisParId = new Map();
  etat.siretsDevis = new Map();
  etat.enAttente = [];
  etat.paiements = [];
  etat.decisions = new Map();
  etat.ouvertes = new Map();
  etat.alertes = [];
  etat.envoyes = new Set();
  etat.fenetres = new Map();
  etat.societeOccupee = false;
  etat.pannes = { societe: false, devis: false };
  etat.relecture = new Map();
  etat.presentationsParEmail = [];
  etat.lecturesEmail = 0;
  etat.verrous = 0;
  etat.optionsTransaction = [];
  etat.lignesSousVerrou = new Set();
  etat.ordre = [];
  etat.etablissements = new Map();
  etat.sirens = new Map();
  etat.sequences = new Map();
  etat.panneApres = new Map();
  etat.lectures = new Map();
  etat.vigilances = 0;
});

describe("entreprise fermée au registre public : aucune commission", () => {
  it("témoin : entreprise active, la commission naît", async () => {
    unePayee();
    cheminDirect();
    etat.registre = "active";
    etat.sirens.set("APP1", AUTRE_SIREN);
    await passerReseauApporteurs(MAINTENANT);
    expect(etat.crees).toHaveLength(1);
    expect(alertes()).toEqual([]);
  });

  for (const [nom, direct] of [
    ["chemin direct", true],
    ["sous verrou", false],
  ] as const) {
    it(`fermée, ${nom} : aucun create, une alerte sans nom ni SIREN`, async () => {
      unePayee();
      if (direct) cheminDirect();
      etat.registre = "fermee";
      etat.sirens.set("APP1", AUTRE_SIREN);
      await passerReseauApporteurs(MAINTENANT);
      expect(etat.crees).toEqual([]);
      expect(etat.vigilances).toBe(0);
      expect(alertes()).toHaveLength(1);
      expect(alertes()[0]!.jobId).toBe("apporteur-commission-registre-ferme-F1-APP1");
      expect(alertes()[0]!.message).not.toContain(SIREN);
      expect(alertes()[0]!.message).not.toContain("Acme");
    });
  }

  it("fermée + justificatif conforme de moins de 90 jours : la commission naît", async () => {
    unePayee();
    cheminDirect();
    etat.registre = "fermee";
    etat.sirens.set("APP1", AUTRE_SIREN);
    etat.piecesImmat = [
      {
        id: "PI1",
        type: "immatriculation",
        statut: "conforme",
        verifieeAt: new Date("2026-06-20T00:00:00Z"),
      },
    ];
    await passerReseauApporteurs(MAINTENANT);
    expect(etat.crees).toHaveLength(1);
    expect(alertes()).toEqual([]);
  });

  it("introuvable : ne bloque pas", async () => {
    unePayee();
    cheminDirect();
    etat.registre = "introuvable";
    etat.sirens.set("APP1", AUTRE_SIREN);
    await passerReseauApporteurs(MAINTENANT);
    expect(etat.crees).toHaveLength(1);
  });

  it("panne de lecture du registre : aucun create, aucune alerte", async () => {
    unePayee();
    cheminDirect();
    etat.pannesRegistre = true;
    etat.sirens.set("APP1", AUTRE_SIREN);
    await passerReseauApporteurs(MAINTENANT);
    expect(etat.crees).toEqual([]);
    expect(alertes()).toEqual([]);
  });
});

describe("la part du parrain suit la même garde registre", () => {
  const PARRAIN_ID = "PAR1";
  const CODE_PARRAIN = "apporteur-commission-registre-ferme-parrain-F1-PAR1";
  const filleulParraine = {
    ...apporteur,
    parrainId: PARRAIN_ID,
    signeParSocieteAt: new Date("2026-01-10T00:00:00Z"),
  };
  const parrainee = { ...confirmee, apporteur: filleulParraine };
  const alertesParrain = () => etat.alertes.filter((a) => a.jobId.includes("-parrain-"));
  const parts = () => etat.crees.filter((c) => c.parrainage === true);
  const directes = () => etat.crees.filter((c) => c.parrainage !== true);

  function parrainFerme() {
    unePayee();
    etat.confirmees = [parrainee];
    etat.reservees = [];
    etat.sirens.set("APP1", AUTRE_SIREN);
    etat.sirens.set(PARRAIN_ID, "552100554");
    etat.registreParId.set("APP1", "active");
    etat.registreParId.set(PARRAIN_ID, "fermee");
  }

  it("parrain fermé, filleul actif : part directe créée, pas de part du parrain, une alerte", async () => {
    parrainFerme();
    await passerReseauApporteurs(MAINTENANT);
    expect(directes()).toHaveLength(1);
    expect(parts()).toEqual([]);
    expect(alertesParrain()).toHaveLength(1);
    expect(alertesParrain()[0]!.jobId).toBe(CODE_PARRAIN);
    expect(alertesParrain()[0]!.message).not.toContain("Acme");
  });

  it("reprise : fermée au passage 1, active au passage 2, sans doublon ni alerte rejouée", async () => {
    parrainFerme();
    await passerReseauApporteurs(MAINTENANT);
    expect(parts()).toEqual([]);
    expect(alertesParrain()).toHaveLength(1);
    etat.registreParId.set(PARRAIN_ID, "active");
    await passerReseauApporteurs(MAINTENANT);
    expect(parts()).toHaveLength(1);
    expect(directes()).toHaveLength(1);
    expect(alertesParrain()).toHaveLength(1);
    await passerReseauApporteurs(MAINTENANT);
    expect(parts()).toHaveLength(1);
  });

  it("commissions déjà nées puis entreprise du parrain fermée : rien n'est touché", async () => {
    parrainFerme();
    etat.registreParId.set(PARRAIN_ID, "active");
    await passerReseauApporteurs(MAINTENANT);
    expect(parts()).toHaveLength(1);
    etat.registreParId.set(PARRAIN_ID, "fermee");
    etat.registreParId.set("APP1", "fermee");
    const avant = etat.crees.length;
    await passerReseauApporteurs(MAINTENANT);
    expect(etat.crees).toHaveLength(avant);
    expect(etat.commissions).toHaveLength(2);
  });

  it("parrain fermé et même SIREN que le client : l'alerte « propre entreprise » l'emporte", async () => {
    parrainFerme();
    etat.sirens.set(PARRAIN_ID, SIREN);
    await passerReseauApporteurs(MAINTENANT);
    expect(parts()).toEqual([]);
    expect(alertesParrain()).toEqual([]);
  });

  it("deux commandes dans le même passage : l'une bloquée, l'autre non", async () => {
    parrainFerme();
    const l1 = uneLigne();
    const l2 = uneLigne({ id: "F2", devisId: "D2" });
    etat.payees = [
      { id: "F1", devisId: "D1" },
      { id: "F2", devisId: "D2" },
    ];
    etat.lignes = [l1, l2];
    etat.confirmees = [parrainee, { ...parrainee, id: "P2", siren: "356000000" }];
    etat.registreParId.set(PARRAIN_ID, "fermee");
    await passerReseauApporteurs(MAINTENANT);
    expect(parts()).toEqual([]);
    expect(alertesParrain().length).toBeGreaterThanOrEqual(1);
    expect(directes().length).toBeGreaterThanOrEqual(1);
  });
});
