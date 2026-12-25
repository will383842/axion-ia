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
  demanderVigilance: vi.fn(async () => "deja"),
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
    apporteurReseau: { findUnique: vi.fn(async () => ({ siren: null })) },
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
      apporteurControleRegistre: { findUnique: vi.fn(async () => null) },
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

function unePayee(
  o: { devis?: Record<string, unknown>; client?: Record<string, unknown>; paidAt?: Date } = {},
) {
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
      paidAt: o.paidAt ?? new Date("2026-06-15T00:00:00Z"),
      devis: unDevis(o.devis),
      client: { siren: SIREN, siret: null, ...o.client },
    } as Ligne,
  ];
}

/** 19/12/2026 à 0 h, heure de Paris (UTC+1 en hiver). */
const SOLDEE_LE_19 = new Date("2026-12-18T23:00:00Z");
const SOLDEE_LA_VEILLE = new Date("2026-12-18T22:59:59Z");

/** Une déclaration qui porte l'empreinte d'adresse de contact `email` (empreinte du mock : `h-`). */
const lienEmail = (email: string, recue: string) => ({
  personneEmailHash: `h-${email}`,
  recueAt: new Date(`${recue}T00:00:00Z`),
});

const q = {
  ...confirmee,
  id: "Q1",
  apporteurId: "APP2",
  recueAt: new Date("2026-03-12T00:00:00Z"),
};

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

  it("client sans SIREN, devis avec SIRET valide, soldée le 19/12/2026 à 0 h (Paris) : 600 €", async () => {
    unePayee({ client: { siren: null }, paidAt: SOLDEE_LE_19 });
    etat.siretsDevis.set("D1", siretValideDe(SIREN));
    await passerReseauApporteurs(MAINTENANT);
    expect(etat.crees).toHaveLength(1);
    expect(etat.crees[0]).toMatchObject({ montantCents: 60_000 });
  });

  it("ni SIREN ni SIRET, mais un lien apporteur par la personne : 0 €, une seule alerte", async () => {
    unePayee({ client: { siren: null, contactEmail: "contact@exemple.fr" } });
    etat.presentationsParEmail = [lienEmail("contact@exemple.fr", "2026-03-10")];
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

describe("la décision de la console l'emporte toujours (présentation confirmée ou non)", () => {
  const devisAnterieur = { sentAt: new Date("2026-03-01T00:00:00Z") };
  const confirmeeEnJuillet = {
    ...reservee,
    statut: "confirmee",
    confirmeeAt: new Date("2026-07-01T00:00:00Z"),
    protegeeJusquAt: new Date("2027-01-01T00:00:00Z"),
  };

  it("« aucune » décidée, PUIS présentation confirmée : 0 €, définitif", async () => {
    unePayee({ devis: devisAnterieur });
    await passerReseauApporteurs(MAINTENANT);
    expect(etat.ouvertes.get("F1")?.candidats).toEqual(["P1"]);
    etat.decisions.set("F1", { presentationId: null, aucune: true, decidee: true });
    await passerReseauApporteurs(MAINTENANT);
    // Rendez-vous tenu ensuite : la présentation est confirmée et sa réservation validée.
    etat.reservees = [];
    etat.confirmees = [confirmeeEnJuillet];
    await passerReseauApporteurs(MAINTENANT);
    expect(etat.crees).toEqual([]);
  });

  it("ligne ouverte NON décidée, puis présentation confirmée : pas de commission", async () => {
    unePayee({ devis: devisAnterieur });
    await passerReseauApporteurs(MAINTENANT);
    etat.decisions.set("F1", { presentationId: null, aucune: false, decidee: false });
    etat.reservees = [];
    etat.confirmees = [confirmeeEnJuillet];
    await passerReseauApporteurs(MAINTENANT);
    expect(etat.crees).toEqual([]);
  });

  it("« aucune » décidée et présentation relue confirmée : la relecture ne lève pas la décision", async () => {
    unePayee({ devis: devisAnterieur });
    etat.decisions.set("F1", { presentationId: null, aucune: true, decidee: true });
    etat.relecture.set("P1", {
      statut: "confirmee",
      confirmeeAt: new Date("2026-07-01T00:00:00Z"),
      protegeeJusquAt: new Date("2027-01-01T00:00:00Z"),
    });
    await passerReseauApporteurs(MAINTENANT);
    expect(etat.crees).toEqual([]);
  });

  it("ligne née pendant le passage, vue SOUS le verrou : rien n'est créé, rien n'est rouvert", async () => {
    unePayee();
    etat.lignesSousVerrou.add("F1");
    await passerReseauApporteurs(MAINTENANT);
    expect(etat.crees).toEqual([]);
    expect(etat.ouvertes.size).toBe(0);
    expect(alertesAAttribuer()).toEqual([]);
  });

  it("présentation confirmée, « apporteur choisi » : 600 € une seule fois", async () => {
    etat.reservees = [];
    etat.confirmees = [confirmee];
    unePayee();
    etat.decisions.set("F1", { presentationId: "P1", aucune: false, decidee: true });
    await passerReseauApporteurs(MAINTENANT);
    await passerReseauApporteurs(MAINTENANT);
    expect(etat.crees).toHaveLength(1);
  });
});

describe("la date du devis écarte p : le résultat de la signature, sinon tous les candidats", () => {
  it("p réservée (APP1), q confirmée (APP2), devis antérieur aux deux : commission de q", async () => {
    etat.reservees = [reservee];
    etat.confirmees = [q];
    unePayee({ devis: { sentAt: new Date("2026-03-01T00:00:00Z") } });
    await passerReseauApporteurs(MAINTENANT);
    expect(etat.crees).toHaveLength(1);
    expect(etat.crees[0]).toMatchObject({
      presentationId: "Q1",
      apporteurId: "APP2",
      montantCents: 60_000,
    });
    expect(etat.ouvertes.size).toBe(0);
  });

  it("q réservée elle aussi, devis antérieur aux deux : à attribuer avec p ET q", async () => {
    etat.reservees = [reservee, { ...reservee, id: "Q1", apporteurId: "APP2", recueAt: q.recueAt }];
    unePayee({ devis: { sentAt: new Date("2026-03-01T00:00:00Z") } });
    await passerReseauApporteurs(MAINTENANT);
    expect(etat.crees).toEqual([]);
    expect(etat.ouvertes.get("F1")?.candidats).toEqual(["P1", "Q1"]);
    expect(alertesAAttribuer()[0]!.message).toMatch(/devis/i);
  });

  it("candidat d'un AUTRE établissement : absent de la liste de la console", async () => {
    const siret = siretValideDe(SIREN);
    etat.reservees = [reservee, { ...reservee, id: "Q1", apporteurId: "APP2", recueAt: q.recueAt }];
    etat.etablissements.set("Q1", { siret: `${SIREN}99999`, entreprise: false, exclus: [] });
    unePayee({
      client: { siret },
      devis: { sentAt: new Date("2026-03-01T00:00:00Z") },
    });
    await passerReseauApporteurs(MAINTENANT);
    expect(etat.crees).toEqual([]);
    expect(etat.ouvertes.get("F1")?.candidats).toEqual(["P1"]);
  });

  it("candidat qui EXCLUT l'établissement de la commande : absent de la liste de la console", async () => {
    const siret = siretValideDe(SIREN);
    etat.reservees = [reservee, { ...reservee, id: "Q1", apporteurId: "APP2", recueAt: q.recueAt }];
    etat.etablissements.set("Q1", { siret: null, entreprise: true, exclus: [siret] });
    unePayee({
      client: { siret },
      devis: { sentAt: new Date("2026-03-01T00:00:00Z") },
    });
    await passerReseauApporteurs(MAINTENANT);
    expect(etat.ouvertes.get("F1")?.candidats).toEqual(["P1"]);
  });

  it("la date écarte p (toute l'entreprise) et laisse deux établissements : à attribuer avec p, q1 et q2", async () => {
    const etab = (n: string) => ({ siret: `${SIREN}0000${n}`, entreprise: false, exclus: [] });
    etat.etablissements.set("Q1", etab("1"));
    etat.etablissements.set("Q2", etab("2"));
    etat.reservees = [reservee];
    etat.confirmees = [q, { ...q, id: "Q2", apporteurId: "APP3" }];
    unePayee({ devis: { sentAt: new Date("2026-03-01T00:00:00Z") } });
    await passerReseauApporteurs(MAINTENANT);
    expect(etat.crees).toEqual([]);
    expect(etat.ouvertes.get("F1")?.candidats).toEqual(["P1", "Q1", "Q2"]);
  });

  it("q réservée, devis inopposable à q (fenêtre de page) : les contrôles de q sont rejoués (Société première)", async () => {
    etat.reservees = [reservee, { ...reservee, id: "Q1", apporteurId: "APP2", recueAt: q.recueAt }];
    etat.fenetres.set("Q1", {
      ouverteAt: new Date("2026-02-28T00:00:00Z"),
      finAt: new Date("2026-03-20T00:00:00Z"),
    });
    unePayee({ devis: { sentAt: new Date("2026-03-01T00:00:00Z") } });
    etat.societeOccupee = true;
    await passerReseauApporteurs(MAINTENANT);
    expect(etat.crees).toEqual([]);
    expect(etat.ouvertes.get("F1")?.candidats).toEqual(["Q1", "P1"]);
    expect(alertesAAttribuer()[0]!.message).toMatch(/Société/);
  });

  it("même cas sans Société première : commission de q", async () => {
    etat.reservees = [reservee, { ...reservee, id: "Q1", apporteurId: "APP2", recueAt: q.recueAt }];
    etat.fenetres.set("Q1", {
      ouverteAt: new Date("2026-02-28T00:00:00Z"),
      finAt: new Date("2026-03-20T00:00:00Z"),
    });
    unePayee({ devis: { sentAt: new Date("2026-03-01T00:00:00Z") } });
    await passerReseauApporteurs(MAINTENANT);
    expect(etat.crees).toHaveLength(1);
    expect(etat.crees[0]).toMatchObject({ presentationId: "Q1", apporteurId: "APP2" });
  });
});

describe("Société première : verrou d'abord, lectures fraîches ensuite (Read Committed)", () => {
  it("la transaction est en Read Committed, le verrou précède la ligne et la relecture", async () => {
    unePayee();
    await passerReseauApporteurs(MAINTENANT);
    expect(etat.crees).toHaveLength(1);
    expect(etat.optionsTransaction).toEqual([{ isolationLevel: "ReadCommitted" }]);
    // Le verrou d'abord ; puis l'état de la présentation (appel non retenu / démentie) ; puis la ligne ; puis la relecture.
    expect(etat.ordre).toEqual(["verrou", "relecture", "ligne", "relecture"]);
  });

  it("confirmée sous le verrou : Société première n'est pas opposée, la commission naît", async () => {
    unePayee();
    etat.societeOccupee = true;
    let lectures = 0;
    etat.relecture.set("P1", {
      get statut() {
        return lectures > 0 ? "confirmee" : "reservee";
      },
      get confirmeeAt() {
        lectures += 1;
        return lectures > 1 ? new Date("2026-07-01T00:00:00Z") : null;
      },
      protegeeJusquAt: null,
    });
    await passerReseauApporteurs(MAINTENANT);
    expect(etat.crees).toHaveLength(1);
  });
});

describe("client sans SIREN : SIREN tiré du SIRET, date fixe du 19/12/2026 (heure de Paris)", () => {
  it("SIRET du devis, soldée la veille de la date : à attribuer, alerte sans délai déjà passé", async () => {
    unePayee({ client: { siren: null }, paidAt: SOLDEE_LA_VEILLE });
    etat.siretsDevis.set("D1", siretValideDe(SIREN));
    await passerReseauApporteurs(MAINTENANT);
    await passerReseauApporteurs(MAINTENANT);
    expect(etat.crees).toEqual([]);
    expect(etat.ouvertes.get("F1")).toEqual({ candidats: ["P1"], siren: SIREN });
    const a = alertesAAttribuer();
    expect(a).toHaveLength(1);
    expect(a[0]!.message).toMatch(/soldée avant le 19\/12\/2026/);
    expect(a[0]!.message).not.toMatch(/15 jours|encaissement/);
  });

  it("facture sans date de paiement : traitée comme antérieure (à attribuer)", async () => {
    unePayee({ client: { siren: null } });
    (etat.lignes[0] as Ligne).paidAt = null;
    etat.siretsDevis.set("D1", siretValideDe(SIREN));
    await passerReseauApporteurs(MAINTENANT);
    expect(etat.crees).toEqual([]);
    expect(etat.ouvertes.has("F1")).toBe(true);
  });

  it("même règle pour une présentation CONFIRMÉE : à attribuer avant la date, 600 € après", async () => {
    etat.reservees = [];
    etat.confirmees = [confirmee];
    unePayee({ client: { siren: null }, paidAt: SOLDEE_LA_VEILLE });
    etat.siretsDevis.set("D1", siretValideDe(SIREN));
    await passerReseauApporteurs(MAINTENANT);
    expect(etat.crees).toEqual([]);
    expect(etat.ouvertes.has("F1")).toBe(true);
    etat.ouvertes = new Map();
    unePayee({ client: { siren: null }, paidAt: SOLDEE_LE_19 });
    await passerReseauApporteurs(MAINTENANT);
    expect(etat.crees).toHaveLength(1);
  });

  it("SIRET de la FICHE client (pas de SIRET sur le devis), soldée après la date : 600 €", async () => {
    unePayee({ client: { siren: null, siret: siretValideDe(SIREN) }, paidAt: SOLDEE_LE_19 });
    await passerReseauApporteurs(MAINTENANT);
    expect(etat.crees).toHaveLength(1);
    expect(etat.crees[0]).toMatchObject({ montantCents: 60_000 });
  });

  it("SIRET de la fiche client, soldée avant la date : à attribuer", async () => {
    unePayee({ client: { siren: null, siret: siretValideDe(SIREN) }, paidAt: SOLDEE_LA_VEILLE });
    await passerReseauApporteurs(MAINTENANT);
    expect(etat.crees).toEqual([]);
    expect(etat.ouvertes.has("F1")).toBe(true);
  });

  it("client AVEC SIREN, soldée avant la date : règle normale (600 €)", async () => {
    unePayee({ paidAt: SOLDEE_LA_VEILLE });
    await passerReseauApporteurs(MAINTENANT);
    expect(etat.crees).toHaveLength(1);
  });

  it("SIRET du devis de 14 chiffres mais FAUX (clé de Luhn), sans SIREN : pas de commission", async () => {
    unePayee({ client: { siren: null }, paidAt: SOLDEE_LE_19 });
    const bon = siretValideDe(SIREN);
    const faux = `${bon.slice(0, 13)}${(Number(bon[13]) + 1) % 10}`;
    etat.siretsDevis.set("D1", faux);
    await passerReseauApporteurs(MAINTENANT);
    expect(etat.crees).toEqual([]);
    expect(etat.ouvertes.size).toBe(0);
  });

  it("SIRET faux sur le devis, SIRET juste sur la fiche : jamais de repli silencieux, à attribuer avec un motif clair", async () => {
    unePayee({ client: { siren: null, siret: siretValideDe(SIREN) }, paidAt: SOLDEE_LE_19 });
    const bon = siretValideDe(SIREN);
    etat.siretsDevis.set("D1", `${bon.slice(0, 13)}${(Number(bon[13]) + 1) % 10}`);
    await passerReseauApporteurs(MAINTENANT);
    await passerReseauApporteurs(MAINTENANT);
    expect(etat.crees).toEqual([]);
    expect(etat.ouvertes.get("F1")).toEqual({ candidats: ["P1"], siren: SIREN });
    const a = alertesAAttribuer();
    expect(a).toHaveLength(1);
    expect(a[0]!.message).toMatch(/SIRET porté par son devis/);
    expect(a[0]!.message).toMatch(/invalide/);
  });

  it("SIRET faux sur le devis, client AVEC SIREN : pas de commission automatique, à attribuer", async () => {
    unePayee({ paidAt: SOLDEE_LE_19 });
    const bon = siretValideDe(SIREN);
    etat.siretsDevis.set("D1", `${bon.slice(0, 13)}${(Number(bon[13]) + 1) % 10}`);
    await passerReseauApporteurs(MAINTENANT);
    expect(etat.crees).toEqual([]);
    expect(etat.ouvertes.has("F1")).toBe(true);
    expect(alertesAAttribuer()).toHaveLength(1);
  });

  it("SIRET faux sur le devis, puis apporteur choisi en console : une commission, une seule fois", async () => {
    unePayee({ paidAt: SOLDEE_LE_19 });
    const bon = siretValideDe(SIREN);
    etat.siretsDevis.set("D1", `${bon.slice(0, 13)}${(Number(bon[13]) + 1) % 10}`);
    etat.decisions.set("F1", { presentationId: "P1", aucune: false, decidee: true });
    await passerReseauApporteurs(MAINTENANT);
    await passerReseauApporteurs(MAINTENANT);
    expect(etat.crees).toHaveLength(1);
  });

  it("SIRET faux sur le devis : la liste de la console ne filtre pas par établissement", async () => {
    const bon = siretValideDe(SIREN);
    etat.reservees = [reservee, { ...reservee, id: "Q1", apporteurId: "APP2", recueAt: q.recueAt }];
    etat.etablissements.set("Q1", { siret: `${SIREN}99999`, entreprise: false, exclus: [] });
    unePayee({ client: { siren: null, siret: bon }, paidAt: SOLDEE_LE_19 });
    etat.siretsDevis.set("D1", `${bon.slice(0, 13)}${(Number(bon[13]) + 1) % 10}`);
    await passerReseauApporteurs(MAINTENANT);
    expect(etat.crees).toEqual([]);
    expect(etat.ouvertes.get("F1")?.candidats).toEqual(["P1", "Q1"]);
  });

  it("SIRET du devis d'une mauvaise longueur, fiche valide, soldée après la date : à attribuer, jamais de repli sur la fiche", async () => {
    const bon = siretValideDe(SIREN);
    unePayee({ client: { siren: null, siret: bon }, paidAt: SOLDEE_LE_19 });
    etat.siretsDevis.set("D1", bon.slice(0, 13));
    await passerReseauApporteurs(MAINTENANT);
    expect(etat.crees).toEqual([]);
    expect(etat.ouvertes.has("F1")).toBe(true);
    expect(alertesAAttribuer()[0]!.message).toMatch(/invalide/);
  });

  it("SIRET du devis non numérique, client AVEC SIREN : à attribuer, pas de commission automatique", async () => {
    unePayee({ paidAt: SOLDEE_LE_19 });
    etat.siretsDevis.set("D1", "abc");
    await passerReseauApporteurs(MAINTENANT);
    expect(etat.crees).toEqual([]);
    expect(etat.ouvertes.has("F1")).toBe(true);
  });

  it("SIRET du devis vide ou blanc : traité comme absent (repli sur la fiche, commission automatique)", async () => {
    unePayee({ client: { siren: null, siret: siretValideDe(SIREN) }, paidAt: SOLDEE_LE_19 });
    etat.siretsDevis.set("D1", "   ");
    await passerReseauApporteurs(MAINTENANT);
    expect(etat.crees).toHaveLength(1);
    expect(etat.ouvertes.size).toBe(0);
  });

  it("commission déjà née, SIRET du devis faux : jamais touchée, rien ouvert, aucune alerte", async () => {
    unePayee({ paidAt: SOLDEE_LE_19 });
    const bon = siretValideDe(SIREN);
    etat.siretsDevis.set("D1", `${bon.slice(0, 13)}${(Number(bon[13]) + 1) % 10}`);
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

  it("commission déjà née, SIREN tiré du SIRET, soldée avant la date : jamais touchée", async () => {
    unePayee({ client: { siren: null }, paidAt: SOLDEE_LA_VEILLE });
    etat.siretsDevis.set("D1", siretValideDe(SIREN));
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

  it("la lecture des clients sans SIREN est bornée par la plus ancienne déclaration", async () => {
    const { prisma } = await import("@/lib/prisma");
    unePayee({ client: { siren: null }, paidAt: SOLDEE_LE_19 });
    await passerReseauApporteurs(MAINTENANT);
    const appel = vi
      .mocked(prisma.factureFormation.findMany)
      .mock.calls.map((c) => c[0] as { where?: { statut?: string } })
      .find((a) => a?.where?.statut === "payee");
    expect(JSON.stringify(appel)).toContain(
      JSON.stringify({ client: { OR: [{ siren: null }, { siren: "" }] } }).slice(1, -1),
    );
    expect(JSON.stringify(appel)).toContain(`"emiseAt":{"gte":"2026-03-10T00:00:00.000Z"}`);
  });
});

describe("ni SIREN ni SIRET : lien par la personne, borné par la date, lu en une requête", () => {
  it("déclaration reçue APRÈS la commande : aucune alerte", async () => {
    unePayee({ client: { siren: null, contactEmail: "contact@exemple.fr" } });
    // Commande signée le 20 mars ; la déclaration n'arrive que le 21.
    etat.presentationsParEmail = [lienEmail("contact@exemple.fr", "2026-03-21")];
    await passerReseauApporteurs(MAINTENANT);
    expect(alertesConcernees()).toEqual([]);
  });

  it("déclaration reçue le jour de la commande : une alerte", async () => {
    unePayee({ client: { siren: null, contactEmail: "contact@exemple.fr" } });
    etat.presentationsParEmail = [lienEmail("contact@exemple.fr", "2026-03-20")];
    await passerReseauApporteurs(MAINTENANT);
    expect(etat.alertes.filter((a) => a.code === "apporteur_commande_sans_siren")).toHaveLength(1);
  });

  it("alerte déjà envoyée : aucune lecture des déclarations au passage suivant", async () => {
    unePayee({ client: { siren: null, contactEmail: "contact@exemple.fr" } });
    etat.presentationsParEmail = [lienEmail("contact@exemple.fr", "2026-03-10")];
    await passerReseauApporteurs(MAINTENANT);
    expect(etat.lecturesEmail).toBe(1);
    await passerReseauApporteurs(MAINTENANT);
    expect(etat.lecturesEmail).toBe(1);
  });

  it("deux commandes sans SIREN : UNE seule lecture des empreintes, deux alertes", async () => {
    unePayee({ client: { siren: null, contactEmail: "un@exemple.fr" } });
    const l = etat.lignes[0] as Ligne;
    etat.payees = [
      { id: "F1", devisId: "D1" },
      { id: "F2", devisId: "D2" },
    ];
    etat.lignes = [
      l,
      {
        ...l,
        id: "F2",
        devisId: "D2",
        client: { siren: null, siret: null, contactEmail: "deux@exemple.fr" },
      },
    ];
    etat.presentationsParEmail = [
      lienEmail("un@exemple.fr", "2026-03-10"),
      lienEmail("deux@exemple.fr", "2026-03-10"),
    ];
    await passerReseauApporteurs(MAINTENANT);
    expect(etat.lecturesEmail).toBe(1);
    expect(etat.alertes.filter((a) => a.code === "apporteur_commande_sans_siren")).toHaveLength(2);
  });
});

describe("chaîne des devis remplacés illisible : à attribuer", () => {
  /** Chaîne D1 → D2 → … → Dn ; seul le dernier est antérieur à rien (tous émis après la déclaration). */
  function chaine(n: number) {
    for (let i = 2; i <= n; i++)
      etat.devisParId.set(`D${i}`, {
        sentAt: new Date("2026-03-15T00:00:00Z"),
        createdAt: new Date("2026-03-14T00:00:00Z"),
        replacesDevisId: i < n ? `D${i + 1}` : null,
      });
    unePayee({ devis: { replacesDevisId: n > 1 ? "D2" : null } });
  }

  it("trou dans la chaîne (devis remplacé introuvable) : 0 €, à attribuer, motif dans l'alerte", async () => {
    unePayee({ devis: { replacesDevisId: "D-SUPPRIME" } });
    await passerReseauApporteurs(MAINTENANT);
    await passerReseauApporteurs(MAINTENANT);
    expect(etat.crees).toEqual([]);
    expect(etat.ouvertes.get("F1")?.candidats).toEqual(["P1"]);
    const a = alertesAAttribuer();
    expect(a).toHaveLength(1);
    expect(a[0]!.message).toMatch(/illisible/);
  });

  it("chaîne de 10 devis, complète : lisible, 600 €", async () => {
    chaine(10);
    await passerReseauApporteurs(MAINTENANT);
    expect(etat.crees).toHaveLength(1);
  });

  it("chaîne de 11 devis (plus de 10 maillons) : à attribuer", async () => {
    chaine(11);
    await passerReseauApporteurs(MAINTENANT);
    expect(etat.crees).toEqual([]);
    expect(etat.ouvertes.has("F1")).toBe(true);
    expect(alertesAAttribuer()[0]!.message).toMatch(/illisible/);
  });

  it("chaîne illisible mais présentation confirmée : 600 € (le contrôle ne vaut que pour une réservation)", async () => {
    etat.reservees = [];
    etat.confirmees = [confirmee];
    unePayee({ devis: { replacesDevisId: "D-SUPPRIME" } });
    await passerReseauApporteurs(MAINTENANT);
    expect(etat.crees).toHaveLength(1);
  });
});

describe("relances des commandes à attribuer : libellé selon le motif", () => {
  const ouverteIlYA10Jours = () => [
    { factureId: "F1", siren: SIREN, creeAt: new Date(MAINTENANT.getTime() - 10 * 86_400_000) },
  ];
  const relances = () =>
    etat.alertes.filter((a) => a.code === "apporteur_commande_a_attribuer_relance");

  it("ligne ouverte par la règle de la date fixe (soldée avant) : aucune référence à l'encaissement", async () => {
    etat.enAttente = ouverteIlYA10Jours();
    etat.paiements = [{ id: "F1", paidAt: SOLDEE_LA_VEILLE, client: { siren: null } }];
    await passerReseauApporteurs(MAINTENANT);
    expect(relances()).toHaveLength(1);
    expect(relances()[0]!.message).not.toMatch(/encaissement/);
    expect(relances()[0]!.message).toMatch(/Commandes à attribuer/);
  });

  it("facture sans date de paiement : même libellé (traitée comme antérieure)", async () => {
    etat.enAttente = ouverteIlYA10Jours();
    etat.paiements = [{ id: "F1", paidAt: null, client: { siren: null } }];
    await passerReseauApporteurs(MAINTENANT);
    expect(relances()[0]!.message).not.toMatch(/encaissement/);
  });

  it("autre motif (soldée après la date fixe) : libellé du contrat inchangé", async () => {
    etat.enAttente = ouverteIlYA10Jours();
    etat.paiements = [{ id: "F1", paidAt: SOLDEE_LE_19, client: { siren: null } }];
    await passerReseauApporteurs(MAINTENANT);
    expect(relances()[0]!.message).toMatch(/15 jours de l'encaissement/);
  });

  it("ligne ouverte pour le devis (client AVEC SIREN), soldée avant la date fixe : libellé du contrat", async () => {
    etat.enAttente = ouverteIlYA10Jours();
    etat.paiements = [{ id: "F1", paidAt: SOLDEE_LA_VEILLE, client: { siren: SIREN } }];
    await passerReseauApporteurs(MAINTENANT);
    expect(relances()).toHaveLength(1);
    expect(relances()[0]!.message).toMatch(/15 jours de l'encaissement/);
    expect(relances()[0]!.message).not.toMatch(/soldée avant/);
  });

  it("le texte donne le nombre réel de jours écoulés, pas le seuil", async () => {
    etat.enAttente = [
      { factureId: "F1", siren: SIREN, creeAt: new Date(MAINTENANT.getTime() - 12.5 * 86_400_000) },
    ];
    etat.paiements = [{ id: "F1", paidAt: SOLDEE_LE_19, client: { siren: null } }];
    await passerReseauApporteurs(MAINTENANT);
    expect(relances()).toHaveLength(1);
    expect(relances()[0]!.message).toMatch(/depuis 12 jours/);
    expect(relances()[0]!.jobId).toMatch(/-j10$/);
  });
});
