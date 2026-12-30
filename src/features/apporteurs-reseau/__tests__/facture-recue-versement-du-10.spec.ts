/** Facture reçue d'un apporteur : la date limite suit le contrat de la personne. Montants INVENTÉS. */
import { beforeEach, describe, expect, it, vi } from "vitest";

const base = vi.hoisted(() => ({
  fiches: vi.fn(),
  avenants: vi.fn(),
  facture: vi.fn(),
  lignes: vi.fn(),
  maj: vi.fn(async () => ({ count: 1 })),
}));

vi.mock("@/lib/prisma", () => {
  const tx = {
    $executeRaw: vi.fn(),
    apporteurFactureRecue: {
      findUnique: base.facture,
      findFirst: vi.fn(async () => null),
      updateMany: base.maj,
    },
    commissionApporteur: {
      findMany: base.lignes,
      updateMany: vi.fn(async () => ({ count: 1 })),
    },
  };
  return {
    prisma: {
      ...tx,
      apporteurReseau: { findMany: base.fiches },
      $transaction: async (f: (t: typeof tx) => unknown) => f(tx),
    },
  };
});
vi.mock("../avenant/depot", () => ({ lireAvenantsEnregistres: base.avenants }));
vi.mock("../tva-pieces", () => ({ figerPiece: vi.fn(), regimeApplicableAu: vi.fn() }));

// Antivirus des pièces « à contrôler » : « ok » par défaut (fichier jamais marqué).
const verifier = vi.hoisted(() => vi.fn(async () => "ok" as "ok" | "infecte" | "muet"));
vi.mock("@/server/securite/reprise-fichiers-a-controler", () => ({ verifierFichier: verifier }));
import { declarerConforme } from "../facture-recue";
import { CASES_CONTROLE, echeanceFactureRecue, texteDetail } from "../facture-recue-regles";

describe("contrat 2.13 : le 10 du mois qui suit la réception", () => {
  it.each([
    ["2027-01-01", "2027-02-10"],
    ["2027-01-31", "2027-02-10"],
    ["2027-02-28", "2027-03-10"],
    ["2027-12-15", "2028-01-10"],
    ["2027-12-31", "2028-01-10"],
  ])("reçue le %s : %s", (recue, echeance) => {
    expect(echeanceFactureRecue(recue, null, "dix_du_mois_suivant")).toBe(echeance);
  });

  it("la date promise plus proche l'emporte, si la facture arrive cinq jours ouvrés avant", () => {
    const dix = "dix_du_mois_suivant";
    expect(echeanceFactureRecue("2027-01-11", "2027-01-20", dix)).toBe("2027-01-20");
    expect(echeanceFactureRecue("2027-01-31", "2027-02-08", dix)).toBe("2027-02-08");
    // Trop tard pour la date promise, ou date promise plus lointaine : le 10.
    expect(echeanceFactureRecue("2027-01-18", "2027-01-20", dix)).toBe("2027-02-10");
    expect(echeanceFactureRecue("2027-01-11", "2027-03-01", dix)).toBe("2027-02-10");
  });

  it.each([
    ["2027-01-01", "2027-01-31"],
    ["2027-01-31", "2027-03-02"],
    ["2027-02-28", "2027-03-30"],
    ["2027-12-15", "2028-01-14"],
  ])("contrats d'avant inchangés : reçue le %s, %s", (recue, echeance) => {
    expect(echeanceFactureRecue(recue, null)).toBe(echeance);
    expect(echeanceFactureRecue(recue, null, "trente_jours")).toBe(echeance);
  });
});

const avenant = (enregistreAt: string) => [
  { statut: "enregistre", enregistreAt: new Date(enregistreAt), versionCible: "2.13" },
];

/** L'échéance écrite au contrôle d'une facture reçue ce jour-là, sous ce contrat. */
async function controlee(recueLe: string, version: string, avenants: unknown = null) {
  base.fiches.mockResolvedValue([{ id: "a1", signatureApporteur: { version } }]);
  base.avenants.mockResolvedValue(new Map(avenants ? [["a1", avenants]] : []));
  base.facture.mockResolvedValue({
    id: "f1",
    apporteurId: "a1",
    statut: "a_controler",
    cleR2: "cle",
    commissionIds: ["c1"],
    totalHtCents: 7_000,
    totalTvaCents: 0,
    totalTtcCents: 7_000,
    regimeTva: "franchise_293b",
    numeroTva: null,
    recueLe: new Date(`${recueLe}T00:00:00Z`),
    saisiePar: "x",
  });
  base.maj.mockClear();
  const { MOTIF_FACTURE_APPORTEUR } = await import("../contrat-primes-reglement");
  // Premier appel : la lecture des primes (aucune, donc aucune date promise) ; ensuite, les lignes.
  base.lignes.mockReset();
  base.lignes.mockResolvedValueOnce([]).mockResolvedValue([
    {
      factureId: "p1",
      statut: "due",
      montantCents: 7_000,
      autofactureNumero: null,
      autofactureAttenteMotif: MOTIF_FACTURE_APPORTEUR,
      litigeDepuis: null,
    },
  ]);
  const r = await declarerConforme({ id: "f1", cases: Object.keys(CASES_CONTROLE), adminId: "y" });
  expect(r).toMatchObject({ ok: true });
  const appel = base.maj.mock.calls[0] as unknown as [{ data: { echeanceLe: Date } }];
  return appel[0].data.echeanceLe.toISOString().slice(0, 10);
}

describe("au contrôle : la règle du contrat de la personne au jour de réception", () => {
  beforeEach(() => vi.clearAllMocks());

  it("2.13 signé d'origine", async () => {
    expect(await controlee("2027-01-31", "2.13")).toBe("2027-02-10");
  });
  it("2.12 : trente jours", async () => {
    expect(await controlee("2027-01-31", "2.12")).toBe("2027-03-02");
  });
  it("avenant : reçue le mois de la prise d'effet, trente jours ; le mois suivant, le 10", async () => {
    const effet = avenant("2027-01-15T10:00:00Z");
    expect(await controlee("2027-01-31", "2.9", effet)).toBe("2027-03-02");
    expect(await controlee("2027-02-01", "2.9", effet)).toBe("2027-03-10");
  });
});

describe("le détail envoyé à la personne", () => {
  const detail = (regle?: "trente_jours" | "dix_du_mois_suivant", datePromise?: string) =>
    texteDetail({
      prenom: "Camille",
      titre: "Essai",
      montantHtCents: 7_000,
      nbJournees: 10,
      joursFacture: [],
      atteintLe: null,
      datePromise: datePromise ?? null,
      regimeTva: "franchise_293b",
      societe: {
        raisonSociale: "Société",
        adresse: "Adresse",
        siren: "000000000",
        email: "compta@example.test",
        tvaIntracom: null,
      },
      regle,
    });

  it("2.13 : ni « votre contrat ne nous permet pas », ni l'avenant refusé", () => {
    const t = detail("dix_du_mois_suivant");
    expect(t).toContain("Cette facture est à établir par vous.");
    expect(t).not.toContain("ne nous permet pas");
    expect(t).not.toContain("avenant");
    expect(detail()).toContain("Votre contrat actuel ne nous permet pas de faire cette facture");
    expect(detail()).toContain("même si vous n'avez pas accepté l'avenant");
    expect(detail()).not.toContain("Donnez votre accord");
  });

  it("2.13 : le 10 du mois qui suit, et aucun « 30 jours »", () => {
    for (const texte of [
      detail("dix_du_mois_suivant"),
      detail("dix_du_mois_suivant", "2027-04-21"),
    ]) {
      expect(texte).toContain("au plus tard le 10 du mois qui suit sa réception");
      expect(texte).toContain("Paiement au plus tard le 10 du mois qui suit la réception");
      expect(texte).not.toMatch(/30 jours/);
    }
  });
  it("contrats d'avant : texte inchangé", () => {
    expect(detail()).toContain("Nous la payons dans les 30 jours qui suivent sa réception.");
    expect(detail("trente_jours")).toBe(detail());
    expect(detail()).toContain("« Paiement à 30 jours.");
  });
});

describe("facture « à contrôler » : jamais déclarée conforme sans verdict sain", () => {
  it("antivirus muet : refus, aucune commission touchée", async () => {
    vi.clearAllMocks();
    base.facture.mockResolvedValue({ id: "f1", statut: "a_controler", cleR2: "cle" });
    verifier.mockResolvedValueOnce("muet");
    const r = await declarerConforme({
      id: "f1",
      cases: Object.keys(CASES_CONTROLE),
      adminId: "y",
    });
    expect(r).toMatchObject({ ok: false, message: expect.stringContaining("à contrôler") });
    expect(base.maj).not.toHaveBeenCalled();
  });
});
