/**
 * Les deux refus de `reaffectation.ts`, sans base. Les verrous, les courses et la trace sont
 * prouvés contre un vrai Postgres : `tests/integration/verrou-dossier/reaffectations-postgres.spec.ts`.
 */
import { describe, expect, it } from "vitest";

import {
  refusChangementEmployeur,
  refusFactureGlobale,
  refusPassageInter,
  refusRetourIntra,
  retenirSession,
  verrouillerInscription,
  verrouillerSession,
  type PayeurPlace,
} from "../reaffectation";

type Tx = Parameters<typeof refusRetourIntra>[0];
/** Une place que l'entreprise paie. */
const salarie = (employeur: string | null): PayeurPlace => ({
  employeur,
  destinataire: "entreprise",
});
const FACTURE = {
  statut: "emise",
  montantHtCents: 1000,
  destinataireSiret: "73282932000074",
  avoirs: [] as Array<{ statut: string; montantHtCents: number; gesteCommercial?: boolean }>,
};

function fausseTx(p: {
  factures?: unknown[];
  pieces?: unknown[];
  places?: unknown[];
  client?: { siren: string | null; siret: string | null };
  session?: { clientId: string | null };
}) {
  const journal: string[] = [];
  const lire = (nom: string, valeur: unknown) => async () => {
    journal.push(nom);
    return valeur;
  };
  const tx = {
    $queryRaw: async (sql: TemplateStringsArray) => {
      journal.push(sql.join("?"));
      return [];
    },
    factureFormation: { findMany: lire("factures", p.factures ?? []) },
    documentGenere: { findMany: lire("pieces", p.pieces ?? []) },
    client: { findUnique: lire("client", p.client ?? null) },
    enrollment: { findMany: lire("places", p.places ?? []), findUnique: lire("place", null) },
    trainingSession: { findUnique: lire("session", p.session ?? null) },
  };
  return { tx: tx as unknown as Tx, journal };
}

const changer = (p: Parameters<typeof fausseTx>[0], avant: string | null, apres: string | null) =>
  refusChangementEmployeur(
    fausseTx(p).tx,
    "e",
    { sessionId: "s", traineeId: "t", clientId: avant },
    apres,
  );

describe("refusChangementEmployeur", () => {
  it("la même valeur n'est jamais refusée", async () => {
    expect(await changer({ factures: [FACTURE] }, "a", "a")).toBeNull();
    expect(await changer({ factures: [FACTURE] }, null, null)).toBeNull();
  });

  it("une facture vivante bloque et dit quoi faire ; un avoir total la libère", async () => {
    expect(await changer({ factures: [FACTURE] }, "a", "b")).toBe(
      "Une facture est déjà émise pour cette place. Annulez-la par un avoir total (hors geste commercial) avant de changer d'entreprise.",
    );
    const rectifiee = { ...FACTURE, avoirs: [{ statut: "emise", montantHtCents: -1000 }] };
    expect(await changer({ factures: [rectifiee] }, "a", "b")).toBeNull();
  });

  it("un avoir de geste commercial ne libère pas, même s'il couvre tout", async () => {
    const geste = { statut: "emise", montantHtCents: -1000, gesteCommercial: true };
    expect(await changer({ factures: [{ ...FACTURE, avoirs: [geste] }] }, "a", "b")).toMatch(
      /facture/,
    );
  });

  it("geste commercial puis annulation du reste : libre au centime près", async () => {
    const avec = (reste: number, statut = "emise") => ({
      ...FACTURE,
      avoirs: [
        { statut: "emise", montantHtCents: -100, gesteCommercial: true },
        { statut, montantHtCents: -reste, gesteCommercial: false },
      ],
    });
    expect(await changer({ factures: [avec(900)] }, "a", "b")).toBeNull();
    expect(await changer({ factures: [avec(899)] }, "a", "b")).toMatch(/facture/);
    // Un avoir d'annulation lui-même annulé ne fait pas compter le geste.
    expect(await changer({ factures: [avec(900, "annulee")] }, "a", "b")).toMatch(/facture/);
  });

  it("une pièce bloque, un spécimen non, quelle que soit la forme de metadata", async () => {
    for (const metadata of [{}, null, { specimen: false }]) {
      expect(await changer({ pieces: [{ metadata }] }, "a", null)).toMatch(/attestation/);
    }
    expect(await changer({ pieces: [{ metadata: { specimen: true } }] }, "a", "b")).toBeNull();
  });

  it("depuis « aucun employeur » : même SIREN permis, lu sur le SIREN puis sur le SIRET", async () => {
    const factures = [FACTURE];
    const vers = (siren: string | null, siret: string | null) =>
      changer({ factures, client: { siren, siret } }, null, "b");
    expect(await vers("732829320", null)).toBeNull();
    expect(await vers(null, "732 829 320 00099")).toBeNull();
    expect(await vers("552100554", "73282932000074")).toMatch(/facture/);
    expect(await vers(null, null)).toMatch(/facture/);
    // Deux SIREN inconnus ne sont pas « le même ».
    expect(
      await changer(
        {
          factures: [{ ...FACTURE, destinataireSiret: null }],
          client: { siren: null, siret: null },
        },
        null,
        "b",
      ),
    ).toMatch(/facture/);
  });
});

describe("depuis « aucun employeur », une pièce du stagiaire existe", () => {
  const vers = (p: Parameters<typeof fausseTx>[0]) =>
    changer({ pieces: [{ metadata: {} }], ...p }, null, "b");

  it("refus si la session est celle d'une autre entreprise, même facture au bon nom", async () => {
    const session = { clientId: "a" };
    expect(await vers({ session })).toMatch(/attestation/);
    const client = { siren: "732829320", siret: null };
    expect(await vers({ session, factures: [FACTURE], client })).toMatch(/attestation/);
    expect(await vers({ session, pieces: [{ metadata: { specimen: true } }] })).toBeNull();
    expect(await vers({ session, pieces: [] })).toBeNull();
  });

  it("permis si la session n'a pas de client, ou si c'est le nouvel employeur", async () => {
    expect(await vers({ session: { clientId: null } })).toBeNull();
    expect(await vers({ session: { clientId: "b" } })).toBeNull();
  });
});

describe("refusRetourIntra", () => {
  const place = (statut: string) => ({ id: "e", statut, traineeId: "t" });
  const factures = [{ ...FACTURE, enrollmentId: "e" }];

  it("sans client de session : refus dès qu'une place compte, permis sinon", async () => {
    const pour = (p: Parameters<typeof fausseTx>[0]) => refusRetourIntra(fausseTx(p).tx, "s", null);
    expect(await pour({ places: [place("planifiee")] })).toMatch(/pas d'entreprise cliente/);
    expect(await pour({ places: [place("abandon")], factures })).toMatch(
      /pas d'entreprise cliente/,
    );
    expect(await pour({ places: [place("abandon")] })).toBeNull();
    expect(await pour({})).toBeNull();
  });

  it("compte les places à corriger, au singulier et au pluriel", async () => {
    const pour = (places: unknown[]) => refusRetourIntra(fausseTx({ places }).tx, "s", "a");
    expect(await pour([])).toBeNull();
    expect(await pour([place("planifiee")])).toMatch(/^1 place de cette session n'a pas/);
    expect(await pour([place("planifiee"), place("presente"), place("abandon")])).toMatch(
      /^2 places de cette session n'ont pas/,
    );
  });

  it("une sortie ne compte qu'avec une facture ou une pièce", async () => {
    const pour = (p: Parameters<typeof fausseTx>[0]) => refusRetourIntra(fausseTx(p).tx, "s", "a");
    expect(await pour({ places: [place("exclu")] })).toBeNull();
    expect(await pour({ places: [place("exclu")], factures })).toMatch(/^1 place/);
    const pieces = [{ traineeId: "t", metadata: {} }];
    expect(await pour({ places: [place("abandon")], pieces })).toMatch(/^1 place/);
  });
});

describe("refusRetourIntra : une facture éteinte d'une place sortie ne compte plus", () => {
  const places = [{ id: "e", statut: "abandon", traineeId: "t" }];
  const avec = (avoir: { gesteCommercial?: boolean; montantHtCents: number }) =>
    refusRetourIntra(
      fausseTx({
        places,
        factures: [{ ...FACTURE, enrollmentId: "e", avoirs: [{ statut: "emise", ...avoir }] }],
      }).tx,
      "s",
      "a",
    );

  it("avoir total : permis ; partiel ou geste commercial : refus", async () => {
    expect(await avec({ montantHtCents: -1000 })).toBeNull();
    expect(await avec({ montantHtCents: -999 })).toMatch(/^1 place/);
    expect(await avec({ montantHtCents: -1000, gesteCommercial: true })).toMatch(/^1 place/);
  });
});

describe("facture globale vivante", () => {
  const globale = { ...FACTURE, numero: "F-1", enrollmentId: null };

  it("sans facture : ni l'un ni l'autre ne refuse", async () => {
    expect(await refusPassageInter(fausseTx({}).tx, "s")).toBeNull();
    expect(await refusFactureGlobale(fausseTx({}).tx, "s", salarie(null))).toBeNull();
  });

  it("les deux refus nomment la facture et disent quoi faire", async () => {
    const { tx } = fausseTx({ factures: [globale] });
    expect(await refusPassageInter(tx, "s")).toMatch(/F-1.*avoir total.*inter-entreprises/);
    expect(await refusFactureGlobale(tx, "s", salarie(null))).toMatch(
      /facture globale \(F-1\).*avoir total/,
    );
  });
});

describe("facture globale : reports et devis", () => {
  type Maillon = { sessionReporteeId: string | null; devisId: string | null };
  /** Rend le `where` des factures demandé pour la session « s3 » de cette chaîne de reports. */
  async function demande(chaine: Record<string, Maillon>, place: PayeurPlace) {
    let where: unknown;
    const tx = {
      trainingSession: {
        findUnique: async (a: { where: { id: string } }) => chaine[a.where.id] ?? null,
      },
      factureFormation: {
        findMany: async (a: { where: unknown }) => {
          where = a.where;
          return [];
        },
      },
    } as unknown as Tx;
    expect(await refusFactureGlobale(tx, "s3", place)).toBeNull();
    return where;
  }
  const chaine = {
    s3: { sessionReporteeId: "s2", devisId: null },
    s2: { sessionReporteeId: "s1", devisId: null },
    s1: { sessionReporteeId: null, devisId: "d1" },
  };

  it("remonte toute la chaîne ; le devis ne vaut que pour son client", async () => {
    expect(await demande(chaine, salarie("a"))).toEqual({
      avoirDeId: null,
      enrollmentId: null,
      OR: [
        { sessionId: { in: ["s3", "s2", "s1"] } },
        {
          sessionId: null,
          devisId: { in: ["d1"] },
          OR: [{ clientId: null }, { clientId: "a" }],
        },
      ],
    });
  });

  it("employeur inconnu : toute facture du devis compte", async () => {
    expect(await demande(chaine, salarie(null))).toMatchObject({
      OR: [{}, { sessionId: null, devisId: { in: ["d1"] } }],
    });
    expect(JSON.stringify(await demande(chaine, salarie(null)))).not.toContain("clientId");
  });

  it("sans employeur, payée par France Travail ou par la personne : le devis ne compte pas", async () => {
    for (const destinataire of ["france_travail", "stagiaire"] as const) {
      expect(await demande(chaine, { employeur: null, destinataire })).toEqual({
        avoirDeId: null,
        enrollmentId: null,
        OR: [{ sessionId: { in: ["s3", "s2", "s1"] } }],
      });
    }
  });

  it("sans devis, aucune facture hors session ; une boucle de reports s'arrête", async () => {
    const boucle = {
      s3: { sessionReporteeId: "s2", devisId: null },
      s2: { sessionReporteeId: "s3", devisId: null },
    };
    expect(await demande(boucle, salarie("a"))).toMatchObject({
      OR: [{ sessionId: { in: ["s3", "s2"] } }],
    });
  });
});

describe("le verrou est posé AVANT la lecture", () => {
  it.each([
    ["inscription", verrouillerInscription, "enrollments", "place", "FOR UPDATE"],
    ["session", verrouillerSession, "training_sessions", "session", "FOR UPDATE"],
    ["session, émission", retenirSession, "training_sessions", "session", "FOR KEY SHARE"],
  ] as const)("%s", async (_n, verrouiller, table, lecture, force) => {
    const { tx, journal } = fausseTx({});
    await verrouiller(tx, "x");
    expect(journal).toHaveLength(2);
    expect(journal[0]).toMatch(new RegExp(`"${table}".*${force}$`));
    expect(journal[1]).toBe(lecture);
  });

  it("les places de la session, avant de les lire", async () => {
    const { tx, journal } = fausseTx({});
    await refusRetourIntra(tx, "s", "a");
    expect(journal[0]).toMatch(/"enrollments".*session_id.*FOR UPDATE/);
    expect(journal[1]).toBe("places");
  });
});
