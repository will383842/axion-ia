import { beforeEach, describe, expect, it, vi } from "vitest";

// Règle du même SIREN : quand l'entreprise qui commande est celle de l'apporteur, aucune commission ne naît
// (ni vigilance, ni part de parrain, ni ligne « à attribuer »), une seule alerte interne par commande.
// Exemple fictif : 4 000 € HT, 15 % = 600 €.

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
      // Aucun relevé du registre : la règle « SIREN actif » ne bloque pas (testée à part).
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

import { memeEntrepriseQueLApporteur, passerReseauApporteurs } from "../passage-quotidien";

const MAINTENANT = new Date("2026-07-09T08:00:00Z");
const SIREN = "123456782"; // fictif, clé de Luhn valable
const AUTRE_SIREN = "356000000"; // fictif, clé de Luhn valable
const CODE = "apporteur_commande_propre_entreprise";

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

describe("entreprise de l'apporteur qui commande : aucune commission", () => {
  it("témoin : SIREN de l'apporteur différent, la commission naît (600 €)", async () => {
    unePayee();
    cheminDirect();
    etat.sirens.set("APP1", AUTRE_SIREN);
    await passerReseauApporteurs(MAINTENANT);
    expect(etat.crees).toHaveLength(1);
    expect(etat.crees[0]).toMatchObject({ montantCents: 60_000, apporteurId: "APP1" });
    expect(alertes()).toEqual([]);
  });

  it("même SIREN, chemin direct : rien ne naît, ni vigilance, ni ligne à attribuer ; une alerte sans nom ni SIREN", async () => {
    unePayee();
    cheminDirect();
    etat.sirens.set("APP1", SIREN);
    await passerReseauApporteurs(MAINTENANT);
    expect(etat.crees).toEqual([]);
    expect(etat.vigilances).toBe(0);
    expect(etat.ouvertes.size).toBe(0);
    expect(alertes()).toHaveLength(1);
    expect(alertes()[0]!.jobId).toBe("apporteur-commande-propre-entreprise-F1");
    expect(alertes()[0]!.message).not.toContain(SIREN);
    expect(alertes()[0]!.message).not.toContain("Acme");
  });

  it("même SIREN, sous verrou (présentation réservée) : rien ne naît", async () => {
    unePayee();
    etat.sirens.set("APP1", SIREN);
    await passerReseauApporteurs(MAINTENANT);
    expect(etat.crees).toEqual([]);
    expect(etat.ouvertes.size).toBe(0);
    expect(alertes()).toHaveLength(1);
  });

  it("même SIREN, autre établissement (SIRET différent du siège) : même entreprise, rien ne naît", async () => {
    unePayee({ client: { siren: SIREN, siret: siretValideDe(SIREN) } });
    cheminDirect();
    etat.sirens.set("APP1", SIREN);
    await passerReseauApporteurs(MAINTENANT);
    expect(etat.crees).toEqual([]);
    expect(alertes()).toHaveLength(1);
  });

  it("client sans SIREN, SIREN tiré du SIRET du devis : comparé aussi", async () => {
    unePayee({ client: { siren: null, siret: siretValideDe(SIREN) } });
    etat.lignes[0] = { ...(etat.lignes[0] as object), paidAt: new Date("2026-12-19T10:00:00Z") };
    cheminDirect();
    etat.sirens.set("APP1", SIREN);
    await passerReseauApporteurs(new Date("2026-12-20T08:00:00Z"));
    expect(etat.crees).toEqual([]);
    expect(alertes()).toHaveLength(1);
  });

  it("espaces autour et dans le SIREN de l'apporteur : normalisé, même entreprise", async () => {
    unePayee();
    cheminDirect();
    etat.sirens.set("APP1", ` ${SIREN.slice(0, 3)} ${SIREN.slice(3, 6)} ${SIREN.slice(6)} `);
    await passerReseauApporteurs(MAINTENANT);
    expect(etat.crees).toEqual([]);
    expect(alertes()).toHaveLength(1);
  });

  it("SIREN de l'apporteur absent, vide ou blanc : la commission naît", async () => {
    for (const valeur of [null, "", "   "]) {
      etat.crees = [];
      etat.commissions = [];
      etat.alertes = [];
      unePayee();
      cheminDirect();
      etat.sirens.set("APP1", valeur);
      await passerReseauApporteurs(MAINTENANT);
      expect(etat.crees, `valeur ${JSON.stringify(valeur)}`).toHaveLength(1);
      expect(alertes()).toEqual([]);
    }
  });

  it("deux SIREN identiques mais INVALIDES (clé de Luhn fausse) : jamais égaux, la commission naît", async () => {
    const faux = "123456789";
    etat.confirmees = [{ ...confirmee, siren: faux }];
    etat.reservees = [];
    unePayee({ client: { siren: faux } });
    etat.sirens.set("APP1", faux);
    await passerReseauApporteurs(MAINTENANT);
    expect(etat.crees).toHaveLength(1);
    expect(alertes()).toEqual([]);
  });

  it("le SIREN de la PRÉSENTATION retenue compte aussi : client sans lien de SIREN avec l'apporteur, présentation du même SIREN que lui", async () => {
    // La fiche client porte un autre SIREN ; la présentation retenue (même SIREN que l'apporteur) est la seule à compter.
    etat.confirmees = [{ ...confirmee, siren: AUTRE_SIREN }];
    etat.reservees = [];
    unePayee({ client: { siren: AUTRE_SIREN } });
    etat.sirens.set("APP1", AUTRE_SIREN);
    await passerReseauApporteurs(MAINTENANT);
    expect(etat.crees).toEqual([]);
    expect(alertes()).toHaveLength(1);
  });

  it("SIREN ajouté à l'apporteur ENTRE la lecture et le verrou : le contrôle sous verrou l'arrête", async () => {
    unePayee();
    etat.sequences.set("APP1", [null, SIREN]);
    await passerReseauApporteurs(MAINTENANT);
    expect(etat.crees).toEqual([]);
    expect(etat.verrous).toBe(1);
    expect(alertes()).toHaveLength(1);
  });

  it("SIREN ajouté juste avant l'écriture sur le chemin direct : relu, il l'arrête", async () => {
    unePayee();
    cheminDirect();
    etat.sequences.set("APP1", [null, SIREN]);
    await passerReseauApporteurs(MAINTENANT);
    expect(etat.crees).toEqual([]);
    expect(alertes()).toHaveLength(1);
  });

  it("le SIREN est relu sous le verrou APRÈS le verrou (jamais avant)", async () => {
    unePayee();
    etat.sirens.set("APP1", AUTRE_SIREN);
    await passerReseauApporteurs(MAINTENANT);
    const o = etat.ordre;
    expect(o.indexOf("siren-sous-verrou")).toBeGreaterThan(o.indexOf("verrou"));
    expect(o.indexOf("siren-sous-verrou")).toBeGreaterThan(-1);
  });

  it("choix fait en console : la présentation choisie est de l'entreprise de l'apporteur, rien ne naît, aucune ligne rouverte", async () => {
    unePayee();
    etat.reservees = [{ ...reservee, recueAt: new Date("2026-03-18T00:00:00Z") }];
    etat.decisions.set("F1", { presentationId: "P1", aucune: false, decidee: true });
    etat.sirens.set("APP1", SIREN);
    await passerReseauApporteurs(MAINTENANT);
    expect(etat.crees).toEqual([]);
    expect(etat.ouvertes.size).toBe(0);
    expect(alertes()).toHaveLength(1);
  });

  it("deux candidats, tous deux de l'entreprise qui commande : aucune ligne « à attribuer », une alerte", async () => {
    unePayee({ devis: { sentAt: new Date("2026-03-01T00:00:00Z") } });
    etat.reservees = [
      reservee,
      { ...reservee, id: "Q1", apporteurId: "APP2", recueAt: new Date("2026-03-12T00:00:00Z") },
    ];
    etat.sirens.set("APP1", SIREN);
    etat.sirens.set("APP2", SIREN);
    await passerReseauApporteurs(MAINTENANT);
    expect(etat.crees).toEqual([]);
    expect(etat.ouvertes.size).toBe(0);
    expect(alertes()).toHaveLength(1);
  });

  it("ligne « à attribuer » (deux établissements, aucun choix possible) : tous les candidats sont de l'entreprise qui commande, aucune ligne, une alerte", async () => {
    const etab = (n: string) => ({ siret: `${SIREN}0000${n}`, entreprise: false, exclus: [] });
    etat.etablissements.set("Q1", etab("1"));
    etat.etablissements.set("Q2", etab("2"));
    etat.reservees = [];
    etat.confirmees = [
      { ...confirmee, id: "Q1", apporteurId: "APP2" },
      { ...confirmee, id: "Q2", apporteurId: "APP3" },
    ];
    unePayee({ devis: { sentAt: new Date("2026-03-01T00:00:00Z") } });
    etat.sirens.set("APP2", SIREN);
    etat.sirens.set("APP3", SIREN);
    await passerReseauApporteurs(MAINTENANT);
    expect(etat.crees).toEqual([]);
    expect(etat.ouvertes.size).toBe(0);
    expect(alertes()).toHaveLength(1);
  });

  it("ligne « à attribuer » (deux établissements) dont un candidat seulement est de l'entreprise qui commande : la ligne s'ouvre avec les deux", async () => {
    const etab = (n: string) => ({ siret: `${SIREN}0000${n}`, entreprise: false, exclus: [] });
    etat.etablissements.set("Q1", etab("1"));
    etat.etablissements.set("Q2", etab("2"));
    etat.reservees = [];
    etat.confirmees = [
      { ...confirmee, id: "Q1", apporteurId: "APP2" },
      { ...confirmee, id: "Q2", apporteurId: "APP3" },
    ];
    unePayee({ devis: { sentAt: new Date("2026-03-01T00:00:00Z") } });
    etat.sirens.set("APP2", SIREN);
    await passerReseauApporteurs(MAINTENANT);
    expect(etat.ouvertes.get("F1")?.candidats).toEqual(["Q1", "Q2"]);
    expect(alertes()).toEqual([]);
  });

  it("deux candidats, l'un est de l'entreprise qui commande mais n'est pas celui que le passage retient : la ligne « à attribuer » s'ouvre comme avant", async () => {
    unePayee({ devis: { sentAt: new Date("2026-03-01T00:00:00Z") } });
    etat.reservees = [
      reservee,
      { ...reservee, id: "Q1", apporteurId: "APP2", recueAt: new Date("2026-03-12T00:00:00Z") },
    ];
    etat.sirens.set("APP2", SIREN);
    await passerReseauApporteurs(MAINTENANT);
    expect([...etat.ouvertes.keys()]).toEqual(["F1"]);
    expect(alertes()).toEqual([]);
  });

  it("deux candidats, celui que le passage retient est de l'entreprise qui commande : aucune ligne « à attribuer », une alerte", async () => {
    unePayee({ devis: { sentAt: new Date("2026-03-01T00:00:00Z") } });
    etat.reservees = [
      reservee,
      { ...reservee, id: "Q1", apporteurId: "APP2", recueAt: new Date("2026-03-12T00:00:00Z") },
    ];
    etat.sirens.set("APP1", SIREN);
    await passerReseauApporteurs(MAINTENANT);
    expect(etat.ouvertes.size).toBe(0);
    expect(alertes()).toHaveLength(1);
  });

  it("commission DÉJÀ née : jamais touchée, aucune alerte, rien de nouveau", async () => {
    unePayee();
    cheminDirect();
    etat.sirens.set("APP1", SIREN);
    etat.commissions = [
      {
        factureId: "F1",
        apporteurId: "APP1",
        parrainage: false,
        statut: "due",
        montantCents: 60_000,
      },
    ];
    const avant = JSON.stringify(etat.commissions);
    await passerReseauApporteurs(MAINTENANT);
    expect(etat.crees).toEqual([]);
    expect(JSON.stringify(etat.commissions)).toBe(avant);
    expect(alertes()).toEqual([]);
  });

  it("alerte unique sur deux passages (même clé stable)", async () => {
    unePayee();
    cheminDirect();
    etat.sirens.set("APP1", SIREN);
    await passerReseauApporteurs(MAINTENANT);
    await passerReseauApporteurs(MAINTENANT);
    expect(etat.crees).toEqual([]);
    expect(alertes()).toHaveLength(1);
  });
});

describe("panne de lecture du SIREN : rien ne naît, rejoué au passage suivant, les autres commandes passent", () => {
  /** F1 : APP1 (SIREN). F2 : APP3 (AUTRE_SIREN), autre devis. */
  function deuxCommandes() {
    const l1 = uneLigne();
    const l2 = uneLigne({ id: "F2", devisId: "D2", client: { siren: AUTRE_SIREN } });
    etat.payees = [
      { id: "F1", devisId: "D1" },
      { id: "F2", devisId: "D2" },
    ];
    etat.lignes = [l1, l2];
    etat.confirmees = [
      confirmee,
      { ...confirmee, id: "P3", apporteurId: "APP3", siren: AUTRE_SIREN },
    ];
    etat.reservees = [];
  }

  it("lecture en panne dès la première lecture : F1 ne crée rien, F2 est traitée ; panne levée, F1 naît", async () => {
    deuxCommandes();
    etat.panneApres.set("APP1", 0);
    await passerReseauApporteurs(MAINTENANT);
    expect(etat.crees.map((c) => c.factureId)).toEqual(["F2"]);
    etat.panneApres = new Map();
    await passerReseauApporteurs(MAINTENANT);
    expect(etat.crees.map((c) => c.factureId).sort()).toEqual(["F1", "F2"]);
  });

  it("lecture en panne juste avant l'écriture (chemin direct) : rien pour F1, F2 traitée, F1 rejouée ensuite", async () => {
    deuxCommandes();
    etat.panneApres.set("APP1", 1);
    await passerReseauApporteurs(MAINTENANT);
    expect(etat.crees.map((c) => c.factureId)).toEqual(["F2"]);
    etat.panneApres = new Map();
    etat.lectures = new Map();
    await passerReseauApporteurs(MAINTENANT);
    expect(etat.crees.map((c) => c.factureId).sort()).toEqual(["F1", "F2"]);
  });

  it("lecture du SIREN du PARRAIN en panne : la commande suivante est traitée quand même", async () => {
    deuxCommandes();
    etat.confirmees = [
      {
        ...confirmee,
        apporteur: {
          ...apporteur,
          parrainId: "PAR1",
          signeParSocieteAt: new Date("2026-03-01T00:00:00Z"),
        },
      },
      { ...confirmee, id: "P3", apporteurId: "APP3", siren: AUTRE_SIREN },
    ];
    etat.panneApres.set("PAR1", 0);
    await passerReseauApporteurs(MAINTENANT);
    expect(etat.crees.map((c) => c.factureId)).toEqual(["F1", "F2"]);
    expect(etat.crees.some((c) => c.parrainage === true)).toBe(false);
  });

  it("lecture en panne sous le verrou : rien pour F1, aucune erreur ne remonte, F2 traitée", async () => {
    deuxCommandes();
    etat.confirmees = [];
    etat.reservees = [reservee, { ...reservee, id: "P3", apporteurId: "APP3", siren: AUTRE_SIREN }];
    etat.panneApres.set("APP1", 1);
    await passerReseauApporteurs(MAINTENANT);
    expect(etat.crees.map((c) => c.factureId)).toEqual(["F2"]);
  });
});

describe("part de parrain", () => {
  const filleul = {
    ...apporteur,
    parrainId: "PAR1",
    signeParSocieteAt: new Date("2026-03-01T00:00:00Z"),
  };

  it("témoin : le parrain d'une autre entreprise reçoit sa part", async () => {
    unePayee();
    etat.confirmees = [{ ...confirmee, apporteur: filleul }];
    etat.reservees = [];
    etat.sirens.set("PAR1", AUTRE_SIREN);
    await passerReseauApporteurs(MAINTENANT);
    expect(etat.crees.map((c) => [c.apporteurId, c.parrainage ?? false])).toEqual([
      ["APP1", false],
      ["PAR1", true],
    ]);
  });

  it("l'entreprise du PARRAIN commande : la commission du filleul reste normale, aucune part, aucune alerte", async () => {
    unePayee();
    etat.confirmees = [{ ...confirmee, apporteur: filleul }];
    etat.reservees = [];
    etat.sirens.set("PAR1", SIREN);
    await passerReseauApporteurs(MAINTENANT);
    expect(etat.crees.map((c) => [c.apporteurId, c.parrainage ?? false])).toEqual([
      ["APP1", false],
    ]);
    expect(alertes()).toEqual([]);
  });

  it("l'entreprise du FILLEUL commande : ni commission ni part de parrain", async () => {
    unePayee();
    etat.confirmees = [{ ...confirmee, apporteur: filleul }];
    etat.reservees = [];
    etat.sirens.set("APP1", SIREN);
    await passerReseauApporteurs(MAINTENANT);
    expect(etat.crees).toEqual([]);
    expect(alertes()).toHaveLength(1);
  });

  it("lecture du SIREN du parrain en panne : pas de part cette fois, rejouée ensuite (le filleul n'est pas recréé)", async () => {
    unePayee();
    etat.confirmees = [{ ...confirmee, apporteur: filleul }];
    etat.reservees = [];
    etat.sirens.set("PAR1", AUTRE_SIREN);
    etat.panneApres.set("PAR1", 0);
    await passerReseauApporteurs(MAINTENANT);
    expect(etat.crees.map((c) => c.apporteurId)).toEqual(["APP1"]);
    etat.panneApres = new Map();
    await passerReseauApporteurs(MAINTENANT);
    expect(etat.crees.map((c) => c.apporteurId)).toEqual(["APP1", "PAR1"]);
  });
});

describe("même SIREN : la règle partagée avec la console", () => {
  it("un SIRET du même SIREN est la même entreprise", () => {
    expect(memeEntrepriseQueLApporteur("732829320", "73282932000074")).toBe(true);
  });
  it("deux valeurs vides, nulles ou invalides ne sont jamais égales", () => {
    expect(memeEntrepriseQueLApporteur("", "")).toBe(false);
    expect(memeEntrepriseQueLApporteur(null, null, undefined)).toBe(false);
    expect(memeEntrepriseQueLApporteur("123456789", "123456789")).toBe(false);
  });
  it("un autre SIREN valide n'est pas la même entreprise", () => {
    expect(memeEntrepriseQueLApporteur("732829320", "552100554")).toBe(false);
  });
});
