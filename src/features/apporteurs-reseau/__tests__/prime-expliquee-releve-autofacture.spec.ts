import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// Lot 5-E3 : la prime s'explique sur le relevé et la facture, réglage des paliers allumé ; éteint, rien
// ne change. Montants inventés.

const CHALLENGE = "5b0c7e0e-6f0e-4d57-9a64-0d9d6b1f4a10";
const PALIER = `challenge:${CHALLENGE}`;

type Ligne = Record<string, unknown> & { id: string };
const d = vi.hoisted(() => ({
  lectures: 0,
  challenge: {} as Record<string, unknown>,
  primes: [] as Array<Record<string, unknown>>,
  commissions: [] as Array<Record<string, unknown> & { id: string }>,
  versements: [] as Array<{ commissionId: string; palierRang: number }>,
  pieces: [] as Array<{ lignes: Array<{ designation: string }> }>,
}));

// Seul le rendu du PDF est remplacé : les données de la pièce sont celles du vrai code.
vi.mock("@/server/qualiopi/documents/render", () => ({
  renderPdfToBuffer: async (e: { props: { data: (typeof d.pieces)[number] } }) => {
    d.pieces.push(e.props.data);
    return { buffer: Buffer.from("x") };
  },
  storeAndSignPdf: async () => "ok",
}));
vi.mock("@/server/qualiopi/documents/templates/autofacture-honoraires", () => ({
  AutofactureHonorairesPdf: () => null,
}));
vi.mock("../signaler", () => ({
  signalerErreurReseau: (_: string, e: unknown) => {
    throw e;
  },
}));
vi.mock("@/server/qualiopi/documents/organisme", () => ({
  getOrganismeIdentite: async () => ({}),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    challengeApporteur: { findMany: async () => [d.challenge] },
    challengePrime: {
      findFirst: async () => null,
      findMany: async () => d.primes,
      findUnique: async () => null,
    },
    challengePrimeVersement: {
      findFirst: async () => null,
      findMany: async () => d.versements,
      findUnique: async () => null,
    },
    apporteurReseauSiret: { findUnique: async () => null },
    apporteurAvenant: { findMany: async () => [] },
    apporteurReseau: {
      findMany: async () => [],
      findUnique: async () => ({
        prenom: "Alex",
        nom: "Essai",
        email: "essai@exemple.invalid",
        denomination: "Essai",
        siren: "123456789",
        adresse: "1 rue d'Essai",
        regimeTva: "franchise_293b",
        numeroTva: null,
      }),
    },
    commissionApporteur: {
      findMany: async (a: {
        where: { id?: { in: string[] }; palier?: { in: string[] }; factureId?: string };
      }) => {
        // La date promise cherche la ligne par sa pièce : rien ici.
        if (a.where.factureId) return [];
        d.lectures += 1;
        return d.commissions.filter((c) =>
          a.where.id
            ? a.where.id.in.includes(c.id)
            : a.where.palier!.in.includes(c["palier"] as string),
        );
      },
    },
    challengePalier: {
      findMany: async () =>
        [
          [1, 3, 111_100],
          [2, 6, 444_400],
        ].map(([rang, seuilJournees, montantHtCents]) => ({
          challengeId: d.challenge["id"],
          versionReglement: 2,
          rang,
          seuilJournees,
          montantHtCents,
        })),
    },
  },
}));

import { designationCommission } from "../autofacture-donnees";
import { explicationsDesPrimes, titresDesPrimes } from "../prime-challenge";
import { calculerReleve } from "../releve-mensuel/calcul";
import { textesDuReleve } from "../releve-mensuel/pdf";
import type { CommissionLue, EntreeReleve } from "../releve-mensuel/types";

/** Une commission de prime en base ; la première est rangée sous l'identifiant de la prime. */
const enBase = (id: string, montantCents: number, jour: number, plus: object = {}): Ligne => ({
  id,
  apporteurId: "a1",
  factureId: id === "c1" ? "p1" : `versement-${id}`,
  activite: "prime_challenge",
  palier: PALIER,
  montantCents,
  statut: "due",
  creeAt: new Date(Date.UTC(2027, 2, jour)),
  majAt: new Date(Date.UTC(2027, 2, jour)),
  ...plus,
});
const prime = (id: string, plus: object = {}) => ({
  id,
  challengeId: CHALLENGE,
  apporteurId: "a1",
  versionReglement: 2,
  fenetreDebutLe: null,
  fenetreFinLe: null,
  ...plus,
});
const LIGNES = [
  { id: "c1", activite: "prime_challenge", palier: PALIER },
  { id: "c2", activite: "prime_challenge", palier: PALIER },
];

function commission(id: string, montantCents: number): CommissionLue {
  return {
    id,
    activite: "prime_challenge",
    palier: PALIER,
    parrainage: false,
    statut: "autofacturee",
    montantCents,
    factureHtCents: 0,
    prixPublicHtCents: null,
    entreprise: null,
    factureClientNumero: null,
    factureClientDate: null,
    encaissementIntegralAt: null,
    autofactureNumero: "AXI-APP-2027-0001",
    autofactureEmiseAt: new Date("2027-03-10T10:00:00Z"),
    avoirNumero: null,
    autofactureAttenteMotif: null,
    autofactureAttenteDepuis: null,
    litigeDepuis: null,
    verseeAt: null,
    creeAt: new Date("2027-03-05T10:00:00Z"),
    majAt: new Date("2027-03-10T10:00:00Z"),
    regleAppliquee: "prime_challenge",
    versionContrat: null,
  };
}

const entree = (commissions: CommissionLue[]): EntreeReleve => ({
  periode: "2027-03",
  preparationAt: new Date("2027-04-02T08:00:00Z"),
  commissions,
  pieces: [],
});

const textes = (e: EntreeReleve) =>
  textesDuReleve(calculerReleve(e).contenu, { numero: "REL-2027-03-0001", destinataire: "Essai" })
    .join(" ")
    .replace(/\s+/g, " ");

beforeEach(() => {
  d.lectures = 0;
  d.challenge = {
    id: CHALLENGE,
    titre: "Paliers d'essai",
    debutLe: new Date("2027-02-01T00:00:00Z"),
    finLe: new Date("2027-02-28T00:00:00Z"),
    seuil: 3,
    primeHtCents: 111_100,
    niveau: "mensuel",
    version: 1,
  };
  d.primes = [prime("p1")];
  d.versements = [];
  d.pieces = [];
  d.commissions = [enBase("c1", 111_100, 5), enBase("c2", 333_300, 9)];
});
afterEach(() => vi.unstubAllEnvs());

const designation = async (id: string, montantCents: number) =>
  designationCommission({
    activite: "prime_challenge",
    palier: PALIER,
    parrainage: false,
    montantCents,
    prixPublicHtCents: null,
    factureHtCents: 0,
    statut: "due",
    titrePrime: (await titresDesPrimes(LIGNES)).get(id)!,
  } as never).replace(/\s/g, " ");

const COMPLEMENT =
  "du 01/02/2027 au 28/02/2027, niveau de 6 Journées : 4 444,00 € HT en tout, moins 1 111,00 € HT déjà comptés";

describe.each([
  ["réglage des paliers éteint", "false", "mensuel", 1],
  ["réglage allumé, challenge d'avant les niveaux", "true", null, null],
])("%s : rien ne change", (_nom, reglage, niveau, version) => {
  beforeEach(() => {
    vi.stubEnv("APPORTEUR_CHALLENGES_PALIERS_ENABLED", reglage);
    Object.assign(d.challenge, { niveau, version });
  });

  it("la ligne du relevé est celle d'avant", async () => {
    expect((await explicationsDesPrimes(LIGNES)).size).toBe(0);
    if (reglage === "false") expect(d.lectures).toBe(0);
    const e = entree([commission("c1", 111_100)]);
    expect(calculerReleve(e).contenu.facturees.lignes[0]).toMatchObject({
      entreprise: null,
      prestation: "Prime exceptionnelle",
      baseHtCents: 0,
    });
    // Le défaut connu (R56), inchangé pour ces pièces.
    expect(textes(e)).toContain("Entreprise présentée");
    expect(textes(e)).toContain("Base 0,00 € HT");
  });

  it("l'autofacture porte le seul titre", async () => {
    expect(await designation("c1", 111_100)).toBe(
      "Prime exceptionnelle — Paliers d'essai (complément de commission)",
    );
  });
});

describe("réglage allumé, challenge à niveaux", () => {
  beforeEach(() => vi.stubEnv("APPORTEUR_CHALLENGES_PALIERS_ENABLED", "true"));

  const releve = async () => {
    const x = await explicationsDesPrimes(LIGNES);
    return entree([
      { ...commission("c1", 111_100), prime: x.get("c1")! },
      { ...commission("c2", 333_300), prime: x.get("c2")! },
    ]);
  };

  it("le relevé dit le titre, la période, le palier et le calcul ; jamais une base ni une entreprise", async () => {
    const e = await releve();
    const t = textes(e);
    expect(t).toContain("Paliers d'essai");
    expect(t).toContain("Prime exceptionnelle, du 01/02/2027 au 28/02/2027, niveau de 3 Journées");
    expect(t).toContain(`Complément de prime, ${COMPLEMENT}`);
    expect(t).not.toMatch(/Entreprise présentée|Base 0,00|reprise|prorata|sans remboursement/i);
    expect(
      calculerReleve(e)
        .contenu.facturees.lignes.map((l) => l.montantHtCents)
        .sort(),
    ).toEqual([111_100, 333_300]);
  });

  it("deux sommes sur la même pièce : chaque ligne d'autofacture dit SON niveau", async () => {
    expect(await designation("c1", 111_100)).toBe(
      "Prime exceptionnelle — Paliers d'essai, du 01/02/2027 au 28/02/2027, niveau de 3 Journées (complément de commission)",
    );
    expect(await designation("c2", 333_300)).toBe(
      `Prime exceptionnelle — Paliers d'essai, ${COMPLEMENT} (complément de commission)`,
    );
  });

  it("une somme rendue par un avoir garde sa phrase ; la ligne neuve ne se dit pas complément", async () => {
    d.commissions = [
      enBase("c1", 444_400, 5, { statut: "retenue" }),
      enBase("avoir", -444_400, 12, { activite: "neutralisation", palier: "reprise-de:c1" }),
      enBase("c2", 111_100, 13),
    ];
    const x = await explicationsDesPrimes([
      ...LIGNES,
      { id: "avoir", activite: "neutralisation", palier: "reprise-de:c1" },
    ]);
    expect(x.get("c1")).toMatchObject({ seuil: 6, complement: false });
    expect(x.get("c2")).toMatchObject({ seuil: 3, complement: false });
    expect(x.get("avoir")).toMatchObject({ seuil: 6, avoir: true });
  });

  it("la première somme rendue APRÈS le complément : le complément garde son calcul", async () => {
    d.commissions = [
      enBase("c1", 111_100, 5, { statut: "retenue" }),
      enBase("c2", 333_300, 9),
      enBase("avoir", -111_100, 12, { activite: "neutralisation", palier: "reprise-de:c1" }),
    ];
    expect((await explicationsDesPrimes(LIGNES)).get("c2")).toMatchObject({
      seuil: 6,
      complement: true,
      dejaCompteCents: 111_100,
    });
  });

  it("la pièce générée porte la phrase de chaque ligne", async () => {
    const { genererPdfAutofacture } = await import("../commissions");
    await genererPdfAutofacture({
      apporteurId: "a1",
      numero: "AF-ESSAI",
      periodeLibelle: "essai",
      commissionIds: ["c1", "c2"],
      totalCents: 444_400,
      regime: { regimeTva: "franchise_293b", numeroTva: null },
    });
    const dit = d.pieces[0]!.lignes.map((l) => l.designation.replace(/\s/g, " "));
    expect(dit[0]).toContain("niveau de 3 Journées");
    expect(dit[1]).toContain(COMPLEMENT);
  }, 30_000);

  it("une somme d'avant baissée sur place : la ligne facturée ne dit jamais un autre niveau", async () => {
    d.versements = [{ commissionId: "c2", palierRang: 3 }];
    expect((await explicationsDesPrimes(LIGNES)).get("c2")).toMatchObject({
      seuil: null,
      complement: true,
      dejaCompteCents: null,
    });
    d.versements = [{ commissionId: "c2", palierRang: 2 }];
    expect((await explicationsDesPrimes(LIGNES)).get("c2")).toMatchObject({ seuil: 6 });
  });

  it("des montants qui ne se recoupent pas : ni niveau ni calcul", async () => {
    d.commissions[1] = enBase("c2", 200_000, 9);
    expect((await explicationsDesPrimes(LIGNES)).get("c2")).toMatchObject({
      seuil: null,
      complement: true,
      dejaCompteCents: null,
    });
  });

  it("version retenue par la prime, et période propre à la personne", async () => {
    d.primes = [
      prime("p1", {
        fenetreDebutLe: new Date("2027-02-10T00:00:00Z"),
        fenetreFinLe: new Date("2027-05-10T00:00:00Z"),
      }),
    ];
    // La version du challenge (1) n'a plus ces paliers : c'est celle de la prime (2) qui se lit.
    expect((await explicationsDesPrimes(LIGNES)).get("c1")).toMatchObject({
      seuil: 3,
      debutLe: "2027-02-10",
      finLe: "2027-05-10",
    });
  });

  it("deux primes de la même personne au même challenge : la seconde n'est pas un complément", async () => {
    d.primes = [prime("p1"), prime("p2")];
    d.commissions[1] = enBase("c2", 111_100, 9, { factureId: "p2" });
    expect((await explicationsDesPrimes(LIGNES)).get("c2")).toMatchObject({
      seuil: 3,
      complement: false,
    });
  });
});
