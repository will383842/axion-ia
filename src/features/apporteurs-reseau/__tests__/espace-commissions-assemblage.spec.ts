import { afterEach, describe, expect, it, vi } from "vitest";

import { MOTIF_FACTURE_APPORTEUR } from "../contrat-primes-reglement";
import {
  assemblerEspaceCommissions,
  type CommissionLue,
  type PresentationLue,
} from "../espace-commissions-assemblage";

const A = "aaaaaaaa-0000-4000-8000-000000000001";
const B = "bbbbbbbb-0000-4000-8000-000000000002";
const NOW = new Date("2026-11-25T10:00:00Z");

const pres = (id: string, nom: string): PresentationLue => ({
  id,
  denomination: nom,
  recueAt: new Date("2026-10-03T08:00:00Z"),
  statut: "reservee",
  contactEnvoyeAt: new Date("2026-10-04T08:00:00Z"),
  protegeeJusquAt: new Date("2027-04-03T08:00:00Z"),
});
const lig = (o: Partial<CommissionLue>): CommissionLue => ({
  id: "l1",
  presentationId: "p1",
  presentationApporteurId: A,
  parrainage: false,
  activite: "implementation",
  palier: "formation-generale-1j",
  montantCents: 50_000,
  statut: "due",
  releveMois: null,
  autofactureNumero: null,
  autofactureEmiseAt: null,
  avoirNumero: null,
  autofactureAttenteMotif: "SECRET-MOTIF",
  litigeDepuis: null,
  verseeAt: null,
  majAt: new Date("2026-11-18T09:00:00Z"),
  ...o,
});
const vue = (commissions: CommissionLue[], extra: object = {}) =>
  assemblerEspaceCommissions({
    apporteurId: A,
    regimeTva: "assujetti",
    maintenant: NOW,
    presentations: [pres("p1", "MENUISERIE DURAND")],
    reservations: [],
    commissions,
    tronque: false,
    ...extra,
  });

describe("assemblage de « Mes commissions »", () => {
  it("rattache la commission à son entreprise, montant tel quel, palier en clair", () => {
    const v = vue([lig({})]);
    const c = v.entreprises[0]!.commissions[0]!;
    expect(c.montantCents).toBe(50_000);
    expect(c.nature).toBe("Formation générale, 1 jour");
    expect(c.etat).toBe("en_attente_fiche");
  });

  it("aucune date de réservation sans PresentationReservation (jamais les 6 mois)", () => {
    expect(vue([]).entreprises[0]!.reserveeJusquAu).toBeNull();
    const v = vue([], {
      reservations: [
        {
          presentationId: "p1",
          reserveeJusquAt: new Date("2026-12-01T22:00:00Z"),
          valideeAt: new Date("2026-10-12T08:00:00Z"),
        },
      ],
    });
    expect(v.entreprises[0]!.reserveeJusquAu).toEqual(new Date("2026-12-01T22:00:00Z"));
    expect(v.entreprises[0]!.valideeLe).toEqual(new Date("2026-10-12T08:00:00Z"));
    expect(v.entreprises[0]!.reserveeJusquAu).not.toEqual(pres("p1", "x").protegeeJusquAt);
  });

  it("IDOR : une ligne rattachée à la présentation d'un autre apporteur est écartée", () => {
    const v = vue([lig({ id: "x", presentationId: "pB", presentationApporteurId: B })]);
    expect(JSON.stringify(v)).not.toContain("pB");
    expect(v.entreprises[0]!.commissions).toHaveLength(0);
  });

  it("parrainage : regroupé par autofacture, sans entreprise ni date de commande ; absent avant facture", () => {
    const faits = [
      lig({
        id: "s1",
        presentationId: "pFilleul",
        presentationApporteurId: B,
        parrainage: true,
        montantCents: 3_000,
        statut: "due",
        autofactureNumero: "AXI-APP-2026-0014",
        autofactureEmiseAt: new Date("2026-11-18T09:00:00Z"),
      }),
      lig({
        id: "s2",
        presentationId: "pFilleul2",
        presentationApporteurId: B,
        parrainage: true,
        montantCents: 2_000,
        statut: "due",
        autofactureNumero: "AXI-APP-2026-0014",
        autofactureEmiseAt: new Date("2026-11-18T09:00:00Z"),
      }),
      lig({
        id: "s3",
        presentationId: "pF3",
        presentationApporteurId: B,
        parrainage: true,
        montantCents: 900,
      }),
    ];
    // Le parrainage porte la présentation du filleul : le garde ne doit PAS l'écarter à tort.
    const v = vue(faits);
    expect(v.horsEntreprise).toHaveLength(1);
    expect(v.horsEntreprise[0]!.montantCents).toBe(5_000);
    expect(JSON.stringify(v)).not.toMatch(/pFilleul|pF3|"s1"|"s2"/);
    expect(v.entreprises[0]!.commissions).toHaveLength(0);
  });

  it("parrainage : une part contestée n'apparaît pas, une part versée est séparée de la due", () => {
    const e = new Date("2026-11-18T09:00:00Z");
    const base = {
      parrainage: true,
      presentationApporteurId: B,
      autofactureNumero: "AXI-APP-2026-0014",
      autofactureEmiseAt: e,
      autofactureAttenteMotif: null,
    };
    const v = vue([
      lig({
        ...base,
        id: "a",
        statut: "versee",
        montantCents: 2_000,
        verseeAt: new Date("2026-11-20"),
      }),
      lig({ ...base, id: "b", statut: "due", montantCents: 3_000, litigeDepuis: e }),
      lig({ ...base, id: "c", statut: "due", montantCents: 1_000 }),
    ]);
    expect(v.horsEntreprise.map((h) => [h.etat, h.montantCents])).toEqual([
      ["versee", 2_000],
      ["facturee", 1_000],
    ]);
  });

  it("lecture tronquée : ni parrainage ni virement (une autofacture pourrait être coupée)", () => {
    const e = new Date("2026-11-18T09:00:00Z");
    const num = {
      autofactureNumero: "AXI-APP-2026-0042",
      autofactureAttenteMotif: null,
      autofactureEmiseAt: e,
    };
    const v = vue(
      [
        lig({
          ...num,
          id: "a",
          parrainage: true,
          presentationApporteurId: B,
          montantCents: 12_000,
        }),
        lig({ ...num, id: "b" }),
      ],
      { tronque: true },
    );
    expect(v.horsEntreprise).toHaveLength(0);
    expect(v.virements).toHaveLength(0);
    expect(v.tronque).toBe(true);
  });

  it("régime inconnu : aucun virement quand rien n'est à virer", () => {
    const e = new Date("2026-11-18T09:00:00Z");
    const num = {
      autofactureNumero: "AXI-APP-2026-0014",
      autofactureAttenteMotif: null,
      autofactureEmiseAt: e,
    };
    const v = vue(
      [
        lig({ ...num, id: "a", montantCents: 10_000 }),
        lig({ ...num, id: "b", montantCents: 30_000, litigeDepuis: e }),
        lig({
          ...num,
          id: "r",
          statut: "reprise",
          montantCents: -15_000,
          avoirNumero: "AXI-APP-2026-0011",
        }),
      ],
      { regimeTva: null },
    );
    expect(v.virements).toHaveLength(0);
  });

  it("ne rend jamais un champ interdit (motif d'attente, litige, palier brut, identifiants)", () => {
    const v = vue([
      lig({ litigeDepuis: new Date(), litigeMotif: "SECRET-LITIGE" } as Partial<CommissionLue>),
    ]);
    const s = JSON.stringify(v);
    expect(s).not.toMatch(/SECRET|formation-generale-1j|"l1"/);
  });

  it("virement à venir : TVA selon le régime ; régime inconnu → aucun chiffre", () => {
    const l = lig({
      autofactureNumero: "AXI-APP-2026-0014",
      autofactureAttenteMotif: null,
      autofactureEmiseAt: new Date("2026-11-18T09:00:00Z"),
    });
    const a = vue([l]).virements[0]!;
    expect(a.montants).toEqual({ htCents: 50_000, tvaCents: 10_000, ttcCents: 60_000 });
    expect(a.echeanceLe).toEqual(new Date(Date.UTC(2026, 11, 18, 12)));
    const f = vue([l], { regimeTva: "franchise_293b" }).virements[0]!;
    expect(f.montants).toEqual({ htCents: 50_000, tvaCents: null, ttcCents: 50_000 });
    expect(vue([l], { regimeTva: null }).virements[0]!.montants).toBeNull();
  });

  it("une ligne suspendue n'est pas dans le virement ; une reprise y est déduite", () => {
    const e = new Date("2026-11-18T09:00:00Z");
    const num = "AXI-APP-2026-0014";
    const ok = lig({
      id: "a",
      autofactureNumero: num,
      autofactureAttenteMotif: null,
      autofactureEmiseAt: e,
    });
    const susp = lig({
      id: "b",
      autofactureNumero: num,
      autofactureAttenteMotif: null,
      autofactureEmiseAt: e,
      montantCents: 20_000,
      litigeDepuis: e,
    });
    const v = vue([ok, susp]).virements[0]!;
    expect(v.montants!.htCents).toBe(50_000);
  });

  describe("présentation dont l'appel d'origine est en examen ou non retenu", () => {
    const e = new Date("2026-11-18T09:00:00Z");
    const num = "AXI-APP-2026-0014";
    const facturee = (o: Partial<CommissionLue>) =>
      lig({ autofactureNumero: num, autofactureAttenteMotif: null, autofactureEmiseAt: e, ...o });
    const libre = facturee({ id: "a", presentationId: "p2", montantCents: 50_000 });
    const examen = facturee({ id: "b", presentationId: "p1", montantCents: 20_000 });

    it("la ligne n'est pas comptée « à virer » : même chemin que le litige", () => {
      const litige = vue([libre, { ...examen, litigeDepuis: e }]).virements;
      const suspendu = vue([libre, examen], { presentationsSuspendues: new Set(["p1"]) }).virements;
      expect(suspendu).toEqual(litige);
      expect(suspendu[0]!.montants!.htCents).toBe(50_000);
    });
    it("une pièce dont toutes les lignes sont en examen n'affiche aucun virement", () => {
      expect(vue([examen], { presentationsSuspendues: new Set(["p1"]) }).virements).toEqual([]);
    });
    it("sans examen (absent ou vide) : résultat strictement identique à avant", () => {
      const avant = vue([libre, examen]);
      expect(avant.virements[0]!.montants!.htCents).toBe(70_000);
      expect(vue([libre, examen], { presentationsSuspendues: new Set() })).toEqual(avant);
      expect(vue([libre, examen], { presentationsSuspendues: new Set(["autre"]) })).toEqual(avant);
    });
    it("la raison n'est jamais dite : la vue des lignes est la même, avec ou sans examen", () => {
      const avec = vue([libre, examen], { presentationsSuspendues: new Set(["p1"]) });
      const sans = vue([libre, examen]);
      expect(avec.entreprises).toEqual(sans.entreprises);
      expect(avec.horsEntreprise).toEqual(sans.horsEntreprise);
      expect(avec.pieces).toEqual(sans.pieces);
      expect(JSON.stringify(avec)).not.toMatch(/examen|non retenu|appel/i);
    });
    it("une prime sans présentation reste à virer", () => {
      const prime = facturee({ id: "c", presentationId: null, presentationApporteurId: null });
      const v = vue([prime], { presentationsSuspendues: new Set(["p1"]) }).virements;
      expect(v).toHaveLength(1);
    });
  });

  it("pièces : factures et avoirs, une fois chacun", () => {
    const v = vue([
      lig({
        id: "a",
        autofactureNumero: "AXI-APP-2026-0014",
        autofactureEmiseAt: new Date("2026-11-18"),
      }),
      lig({
        id: "b",
        autofactureNumero: "AXI-APP-2026-0014",
        autofactureEmiseAt: new Date("2026-11-18"),
      }),
      lig({ id: "c", statut: "reprise", montantCents: -1000, avoirNumero: "AXI-APP-2026-0011" }),
    ]);
    expect(v.pieces.map((p) => `${p.genre}:${p.numero}`).sort()).toEqual([
      "avoir:AXI-APP-2026-0011",
      "facture:AXI-APP-2026-0014",
    ]);
  });

  it("aucun total, compteur ni classement dans la vue", () => {
    const cles = Object.keys(vue([lig({})]));
    expect(cles.sort()).toEqual([
      "entreprises",
      "horsEntreprise",
      "pieces",
      "tronque",
      "virements",
    ]);
  });
});

describe("« Mes commissions » : échéance au paiement intégral, TVA au régime de la pièce", () => {
  const num = "AXI-APP-2026-0014";
  const l = lig({
    autofactureNumero: num,
    autofactureAttenteMotif: null,
    autofactureEmiseAt: new Date("2026-11-20T09:00:00Z"),
  });

  it("autofacture émise le 20/11 pour un paiement intégral du 10/11 : échéance du 10/12, pas du 20/12", () => {
    const v = vue([l], { paiementsIntegraux: new Map([[num, new Date("2026-11-10T09:00:00Z")]]) });
    expect(v.virements[0]!.echeanceLe).toEqual(new Date(Date.UTC(2026, 11, 10, 12)));
    expect(v.entreprises[0]!.commissions[0]!.echeanceLe).toEqual(
      new Date(Date.UTC(2026, 11, 10, 12)),
    );
  });

  it("sans date de paiement connue : repli sur l'émission (comme avant)", () => {
    expect(vue([l]).virements[0]!.echeanceLe).toEqual(new Date(Date.UTC(2026, 11, 20, 12)));
  });

  it("le régime FIGÉ de la pièce prime sur celui de la fiche (fiche passée en franchise, pièce assujettie)", () => {
    const v = vue([l], {
      regimeTva: "franchise_293b",
      regimes: new Map([[num, "assujetti"]]),
    });
    expect(v.virements[0]!.montants).toEqual({
      htCents: 50_000,
      tvaCents: 10_000,
      ttcCents: 60_000,
    });
  });

  it("symétrique : pièce en franchise, fiche passée assujettie → 500 €, jamais 600", () => {
    const v = vue([l], { regimeTva: "assujetti", regimes: new Map([[num, "franchise_293b"]]) });
    expect(v.virements[0]!.montants).toEqual({ htCents: 50_000, tvaCents: null, ttcCents: 50_000 });
  });
});

describe("déduction : la date du virement n'est dite qu'une fois virée", () => {
  const le = new Date("2026-11-20T08:00:00Z");
  const deduite = (verseeAt: Date | null) =>
    vue([lig({ statut: "reprise", montantCents: -20_000, releveMois: "2026-11", verseeAt })])
      .entreprises[0]!.commissions[0]!;

  it("imputée et non virée : aucune date", () => {
    expect(deduite(null).etat).toBe("reprise_deduite");
    expect(deduite(null).verseeLe).toBeNull();
  });

  it("virée : la date est transmise à la vue", () => {
    expect(deduite(le).verseeLe).toEqual(le);
  });
});

describe("virement à venir : une prime est signalée", () => {
  const piece = (activite: string) =>
    vue([
      lig({
        activite: activite as never,
        presentationId: null,
        autofactureNumero: "AXI-APP-2026-0099",
        autofactureEmiseAt: new Date("2026-11-18T09:00:00Z"),
      }),
    ]).virements[0]!;

  it("prime : marquée ; commission : non", () => {
    expect(piece("prime_challenge").prime).toBe(true);
    expect(piece("implementation").prime).toBeUndefined();
  });
});

describe("prime avec mandat en attente des pièces", () => {
  it("elle se voit, avec son montant ; aucune facture ni virement annoncés", () => {
    const v = vue([
      lig({
        activite: "prime_challenge" as never,
        presentationId: null,
        statut: "en_attente_vigilance",
        autofactureAttenteMotif: null,
      }),
    ]);
    expect(v.horsEntreprise).toEqual([
      expect.objectContaining({
        etat: "en_attente_pieces",
        montantCents: 50_000,
        prime: true,
        numeroFacture: null,
      }),
    ]);
    expect(v.virements).toEqual([]);
    expect(JSON.stringify(v)).not.toContain("SECRET-MOTIF");
  });

  it("une information manque pour la facture : elle se voit aussi, sans dire le motif", () => {
    const v = vue([
      lig({
        activite: "prime_challenge" as never,
        presentationId: null,
        statut: "due",
        autofactureAttenteMotif: "SECRET-MOTIF",
      }),
    ]);
    expect(v.horsEntreprise).toEqual([
      expect.objectContaining({ etat: "en_attente_fiche", montantCents: 50_000, prime: true }),
    ]);
    expect(v.virements).toEqual([]);
    expect(JSON.stringify(v)).not.toContain("SECRET-MOTIF");
  });
});

describe("prime et accord de facturation", () => {
  const prime = (o: Partial<CommissionLue>) =>
    lig({ activite: "prime_challenge" as never, presentationId: null, statut: "due", ...o });

  it("accord donné, facture pas encore établie : la prime reste visible, réglage allumé seulement", () => {
    const ligne = prime({ autofactureAttenteMotif: null });
    expect(vue([ligne]).horsEntreprise).toEqual([]);
    expect(vue([ligne], { primesEnPreparation: true }).horsEntreprise).toEqual([
      expect.objectContaining({ etat: "due", montantCents: 50_000, prime: true }),
    ]);
    expect(vue([ligne], { primesEnPreparation: true }).virements).toEqual([]);
  });

  it("accord possible : dit sur SA ligne seulement", () => {
    const lignes = [
      prime({ id: "x1", autofactureAttenteMotif: MOTIF_FACTURE_APPORTEUR }),
      prime({ id: "x2", autofactureAttenteMotif: MOTIF_FACTURE_APPORTEUR }),
    ];
    const v = vue(lignes, { accordsPossibles: new Set(["x2"]) });
    expect(v.horsEntreprise.map((c) => c.accordPossible)).toEqual([undefined, true]);
  });
});

describe("virement à venir avec l'avoir d'une ligne suspendue (versement mensuel)", () => {
  const e = new Date("2026-11-18T09:00:00Z");
  const facturee = (o: Partial<CommissionLue>) =>
    lig({
      autofactureNumero: "AXI-APP-2026-0014",
      autofactureAttenteMotif: null,
      autofactureEmiseAt: e,
      ...o,
    });
  const lignes = () => [
    facturee({ id: "a", montantCents: 50_000 }),
    facturee({ id: "b", montantCents: 20_000, litigeDepuis: e }),
    facturee({
      id: "c",
      montantCents: -5_000,
      statut: "reprise",
      palier: "reprise-de:b",
      avoirNumero: "AXI-APP-2026-0015",
    }),
  ];

  afterEach(() => vi.unstubAllEnvs());

  it("allumé : l'avoir attend avec sa ligne", () => {
    vi.stubEnv("APPORTEUR_VERSEMENT_MENSUEL_ENABLED", "true");
    expect(vue(lignes()).virements[0]!.montants!.htCents).toBe(50_000);
  });
  it("éteint : comme avant", () => {
    vi.stubEnv("APPORTEUR_VERSEMENT_MENSUEL_ENABLED", "false");
    expect(vue(lignes()).virements[0]!.montants!.htCents).toBe(45_000);
  });
});
