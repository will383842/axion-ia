import { beforeEach, describe, expect, it, vi } from "vitest";

// Mêmes contrôles à la signature et au paiement pour une présentation NON confirmée :
// devis émis avant la présentation, Société première. Exemple fictif : 4 000 € HT, 15 % = 600 €.

type Ligne = Record<string, unknown>;

const etat = vi.hoisted(() => ({
  confirmees: [] as unknown[],
  reservees: [] as unknown[],
  payees: [] as unknown[],
  lignes: [] as unknown[],
  commissions: [] as Array<Record<string, unknown>>,
  crees: [] as Array<Record<string, unknown>>,
  devisParId: new Map<string, Record<string, unknown>>(),
  siretsDevis: new Map<string, string>(),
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
}));

vi.mock("../etablissement-presentation", async (orig) => {
  const vrai = await orig<typeof import("../etablissement-presentation")>();
  return {
    ...vrai,
    lireEtablissements: async (ids: readonly string[]) =>
      new Map(ids.map((id) => [id, vrai.AVANT_2_6] as const)),
    lireSiretsDevis: async () => etat.siretsDevis,
    lireDecisionsAAttribuer: async () => etat.decisions,
    lireAAttribuerEnAttente: async () => [],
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
  demanderVigilance: vi.fn(async () => "deja"),
  dejaEnvoye: vi.fn(async (jobId: string) => etat.envoyes.has(jobId)),
  piecesVigilanceValides: vi.fn(async () => true),
  statutApresVigilance: vi.fn(async () => ({ statut: "due", demander: false })),
}));
vi.mock("@/lib/prisma", () => {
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
  const tx = {
    $executeRaw: vi.fn(async () => 1),
    commissionApporteur: { create: vi.fn(creer) },
    presentationEntreprise: { findUnique: vi.fn(async () => null) },
  };
  return {
    prisma: {
      $transaction: vi.fn(async (fn: (t: typeof tx) => unknown) => fn(tx)),
      $executeRaw: vi.fn(async () => 1),
      presentationEntreprise: {
        findMany: vi.fn(
          async (a: { where: { id?: unknown; personneEmailHash?: unknown; statut?: unknown } }) => {
            if (a.where.personneEmailHash) return etat.presentationsParEmail;
            return a.where.id ? etat.reservees : etat.confirmees;
          },
        ),
        findUnique: vi.fn(
          async (a: { where: { id: string } }) =>
            etat.relecture.get(a.where.id) ?? {
              statut: "reservee",
              confirmeeAt: null,
              protegeeJusquAt: null,
            },
        ),
        updateMany: vi.fn(async () => ({ count: 0 })),
      },
      factureFormation: {
        findMany: vi.fn(async (a: { where: { statut?: string; avoirDeId?: unknown } }) => {
          if (a.where.statut === "payee") return etat.payees;
          if (a.where.avoirDeId === null) return etat.lignes;
          return [];
        }),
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
      pieceApporteur: { findMany: vi.fn(async () => []) },
      devis: {
        findMany: vi.fn(async () => []),
        findUnique: vi.fn(async (a: { where: { id: string } }) => {
          if (etat.pannes.devis) throw new Error("lecture impossible");
          return etat.devisParId.get(a.where.id) ?? null;
        }),
      },
      apporteurReseau: {
        findMany: vi.fn(async () => []),
        findUnique: vi.fn(async () => ({ signatureApporteur: { version: "2.8" } })),
      },
    },
  };
});

import { passerReseauApporteurs } from "../passage-quotidien";

const MAINTENANT = new Date("2026-07-09T08:00:00Z");
const SIREN = "123456782";

/** SIRET fictif valide (clé de Luhn) construit sur le SIREN de l'exemple. */
function siretValideDe(siren: string): string {
  for (let n = 0; n < 100000; n++) {
    const s = `${siren}${String(n).padStart(5, "0")}`;
    let somme = 0;
    for (let i = 0; i < 14; i++) {
      let c = Number(s[13 - i]);
      if (i % 2 === 1) {
        c *= 2;
        if (c > 9) c -= 9;
      }
      somme += c;
    }
    if (somme % 10 === 0) return s;
  }
  throw new Error("aucun SIRET");
}

const apporteur = {
  prenom: "A",
  nom: "B",
  email: "a@b.fr",
  parrainId: null,
  signeParSocieteAt: null,
  signatureApporteur: { version: "2.8" } as unknown,
};

// Présentation du 10 mars, jamais confirmée : réservation de 60 jours (jusqu'au 9 mai).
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

function unDevis(o: Record<string, unknown> = {}) {
  return {
    acceptedAt: new Date("2026-03-20T00:00:00Z"),
    sentAt: new Date("2026-03-15T00:00:00Z"),
    createdAt: new Date("2026-03-14T00:00:00Z"),
    replacesDevisId: null,
    ...o,
  };
}

function unePayee(o: { devis?: Record<string, unknown>; client?: Record<string, unknown> } = {}) {
  etat.payees = [{ id: "F1", devisId: "D1" }];
  etat.lignes = [
    {
      id: "F1",
      devisId: "D1",
      statut: "payee",
      avoirDeId: null,
      activite: "implementation",
      montantHtCents: 400_000,
      emiseAt: new Date("2026-06-01T00:00:00Z"),
      devis: unDevis(o.devis),
      client: { siren: SIREN, siret: null, ...o.client },
    } as Ligne,
  ];
}

const alertesConcernees = () =>
  etat.alertes.filter(
    (a) =>
      a.code === "apporteur_commande_a_attribuer" || a.code === "apporteur_commande_sans_siren",
  );
const alertesAAttribuer = () =>
  etat.alertes.filter((a) => a.code === "apporteur_commande_a_attribuer");

beforeEach(() => {
  etat.confirmees = [];
  etat.reservees = [reservee];
  etat.payees = [];
  etat.lignes = [];
  etat.commissions = [];
  etat.crees = [];
  etat.devisParId = new Map();
  etat.siretsDevis = new Map();
  etat.decisions = new Map();
  etat.ouvertes = new Map();
  etat.alertes = [];
  etat.envoyes = new Set();
  etat.fenetres = new Map();
  etat.societeOccupee = false;
  etat.pannes = { societe: false, devis: false };
  etat.relecture = new Map();
  etat.presentationsParEmail = [];
});

describe("commission au paiement : mêmes contrôles qu'à la signature (présentation non confirmée)", () => {
  it("signé à J+50 pendant la réservation, payé à J+120 : 600 €", async () => {
    unePayee({
      devis: {
        acceptedAt: new Date("2026-04-29T00:00:00Z"),
        sentAt: new Date("2026-04-20T00:00:00Z"),
      },
    });
    await passerReseauApporteurs(MAINTENANT);
    expect(etat.crees).toHaveLength(1);
    expect(etat.crees[0]).toMatchObject({ montantCents: 60_000, presentationId: "P1" });
    expect(etat.ouvertes.size).toBe(0);
  });

  it("devis du 1er mars, présentation du 10, signé le 20, payé : 0 €, une ligne à attribuer, une alerte ; rejoué : inchangé", async () => {
    unePayee({ devis: { sentAt: new Date("2026-03-01T00:00:00Z") } });
    await passerReseauApporteurs(MAINTENANT);
    await passerReseauApporteurs(MAINTENANT);
    expect(etat.crees).toEqual([]);
    expect([...etat.ouvertes.keys()]).toEqual(["F1"]);
    expect(etat.ouvertes.get("F1")?.candidats).toEqual(["P1"]);
    const a = alertesAAttribuer();
    expect(a).toHaveLength(1);
    expect(a[0]!.message).toMatch(/devis/i);
    expect(a[0]!.message).not.toMatch(/commission reste due/i);
  });

  it("même cas, apporteur choisi en console : 600 € une seule fois", async () => {
    unePayee({ devis: { sentAt: new Date("2026-03-01T00:00:00Z") } });
    etat.decisions.set("F1", { presentationId: "P1", aucune: false, decidee: true });
    await passerReseauApporteurs(MAINTENANT);
    await passerReseauApporteurs(MAINTENANT);
    expect(etat.crees).toHaveLength(1);
    expect(etat.crees[0]).toMatchObject({ montantCents: 60_000 });
  });

  it("même cas, « aucune » en console : 0 € définitif", async () => {
    unePayee({ devis: { sentAt: new Date("2026-03-01T00:00:00Z") } });
    etat.decisions.set("F1", { presentationId: null, aucune: true, decidee: true });
    await passerReseauApporteurs(MAINTENANT);
    await passerReseauApporteurs(MAINTENANT);
    expect(etat.crees).toEqual([]);
  });

  it("décision déjà prise « apporteur choisi » : elle l'emporte aussi sur Société première", async () => {
    unePayee();
    etat.societeOccupee = true;
    etat.decisions.set("F1", { presentationId: "P1", aucune: false, decidee: true });
    await passerReseauApporteurs(MAINTENANT);
    expect(etat.crees).toHaveLength(1);
  });

  it("même cas couvert par l'exception de fenêtre de page : 600 €", async () => {
    unePayee({ devis: { sentAt: new Date("2026-03-01T00:00:00Z") } });
    etat.fenetres.set("P1", {
      ouverteAt: new Date("2026-02-28T00:00:00Z"),
      finAt: new Date("2026-03-20T00:00:00Z"),
    });
    await passerReseauApporteurs(MAINTENANT);
    expect(etat.crees).toHaveLength(1);
    expect(etat.crees[0]).toMatchObject({ montantCents: 60_000 });
    expect(etat.ouvertes.size).toBe(0);
  });

  it("devis récent remplaçant un devis antérieur à la présentation : 0 €, à attribuer", async () => {
    unePayee({
      devis: { sentAt: new Date("2026-03-15T00:00:00Z"), replacesDevisId: "D0" },
    });
    etat.devisParId.set("D0", {
      sentAt: new Date("2026-03-01T00:00:00Z"),
      createdAt: new Date("2026-02-28T00:00:00Z"),
      replacesDevisId: null,
    });
    await passerReseauApporteurs(MAINTENANT);
    expect(etat.crees).toEqual([]);
    expect(etat.ouvertes.get("F1")?.candidats).toEqual(["P1"]);
    expect(alertesAAttribuer()).toHaveLength(1);
  });

  it("devis antérieur mais présentation déjà confirmée : 600 € (inchangé)", async () => {
    etat.confirmees = [confirmee];
    etat.reservees = [];
    unePayee({ devis: { sentAt: new Date("2026-03-11T00:00:00Z") } });
    await passerReseauApporteurs(MAINTENANT);
    expect(etat.crees).toHaveLength(1);
    expect(etat.crees[0]).toMatchObject({ montantCents: 60_000 });
    expect(etat.ouvertes.size).toBe(0);
  });

  it("présentation confirmée à l'instant (relue avant la commission) : traitée comme confirmée", async () => {
    unePayee({ devis: { sentAt: new Date("2026-03-01T00:00:00Z") } });
    etat.relecture.set("P1", {
      statut: "confirmee",
      confirmeeAt: new Date("2026-03-20T00:00:00Z"),
      protegeeJusquAt: new Date("2026-09-20T00:00:00Z"),
    });
    await passerReseauApporteurs(MAINTENANT);
    expect(etat.crees).toHaveLength(1);
    expect(etat.ouvertes.size).toBe(0);
  });

  it("Société première avant la présentation : 0 €, à attribuer, motif dans l'alerte", async () => {
    unePayee();
    etat.societeOccupee = true;
    await passerReseauApporteurs(MAINTENANT);
    await passerReseauApporteurs(MAINTENANT);
    expect(etat.crees).toEqual([]);
    expect(etat.ouvertes.get("F1")?.candidats).toEqual(["P1"]);
    const a = alertesAAttribuer();
    expect(a).toHaveLength(1);
    expect(a[0]!.message).toMatch(/Société/);
  });

  it("client sans SIREN, devis avec SIRET valide : 600 €", async () => {
    unePayee({ client: { siren: null } });
    etat.siretsDevis.set("D1", siretValideDe(SIREN));
    await passerReseauApporteurs(MAINTENANT);
    expect(etat.crees).toHaveLength(1);
    expect(etat.crees[0]).toMatchObject({ montantCents: 60_000 });
  });

  it("ni SIREN ni SIRET, mais un lien apporteur par la personne : 0 €, une seule alerte", async () => {
    unePayee({ client: { siren: null, contactEmail: "contact@exemple.fr" } });
    etat.presentationsParEmail = [{ id: "P1", apporteurId: "APP1" }];
    await passerReseauApporteurs(MAINTENANT);
    await passerReseauApporteurs(MAINTENANT);
    expect(etat.crees).toEqual([]);
    expect(etat.alertes.filter((a) => a.code === "apporteur_commande_sans_siren")).toHaveLength(1);
  });

  it("ni SIREN ni SIRET et aucun lien apporteur : ni commission ni alerte", async () => {
    unePayee({ client: { siren: null, contactEmail: "contact@exemple.fr" } });
    await passerReseauApporteurs(MAINTENANT);
    expect(etat.crees).toEqual([]);
    expect(alertesConcernees()).toEqual([]);
  });

  it("commission déjà existante : inchangée, rien n'est ouvert ni alerté (devis antérieur ou Société première)", async () => {
    unePayee({ devis: { sentAt: new Date("2026-03-01T00:00:00Z") } });
    etat.societeOccupee = true;
    etat.commissions = [
      {
        factureId: "F1",
        apporteurId: "APP1",
        parrainage: false,
        statut: "due",
        montantCents: 60_000,
      },
    ];
    await passerReseauApporteurs(MAINTENANT);
    expect(etat.crees).toEqual([]);
    expect(etat.ouvertes.size).toBe(0);
    expect(alertesConcernees()).toEqual([]);
  });

  it("panne de lecture (Société) : rien créé, rien ouvert, aucune conclusion", async () => {
    unePayee();
    etat.pannes.societe = true;
    await passerReseauApporteurs(MAINTENANT);
    expect(etat.crees).toEqual([]);
    expect(etat.ouvertes.size).toBe(0);
    expect(etat.alertes.filter((a) => a.code === "apporteur_commande_a_attribuer")).toEqual([]);
  });

  it("panne de lecture (chaîne des devis) : rien créé, rien ouvert, aucune conclusion", async () => {
    unePayee({ devis: { replacesDevisId: "D0" } });
    etat.pannes.devis = true;
    await passerReseauApporteurs(MAINTENANT);
    expect(etat.crees).toEqual([]);
    expect(etat.ouvertes.size).toBe(0);
    expect(etat.alertes.filter((a) => a.code === "apporteur_commande_a_attribuer")).toEqual([]);
  });

  it("au prochain passage, la panne levée : la commission naît", async () => {
    unePayee();
    etat.pannes.societe = true;
    await passerReseauApporteurs(MAINTENANT);
    etat.pannes.societe = false;
    await passerReseauApporteurs(MAINTENANT);
    expect(etat.crees).toHaveLength(1);
  });
});
