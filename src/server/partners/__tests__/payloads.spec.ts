/**
 * Les payloads du contrat, construits depuis le PRODUCTEUR RÉEL.
 *
 * REQ-INT-005 (`paiement.recu`), REQ-INT-006 (`devis.signe`), REQ-INT-032 (les payloads
 * manquants + les deux formes de remboursement), REQ-DM-018 (le HT fourni),
 * REQ-DM-039 (`destinataire` + `echeanceFinanceurAt`), REQ-DM-040 (les lignes de devis),
 * REQ-ARG-005 (multi-payeurs, résolution du bénéficiaire), REQ-DM-021 (jamais de silence),
 * REQ-CPL-015 (`source`, `utm`, `campagneId` du transfert candidat).
 *
 * 🔑 CE QUE CE FICHIER NE FAIT PAS, ET C'EST LE POINT. Il ne décrit aucun payload « à la
 * main » : chaque cas part d'une LIGNE au format du modèle Prisma réel, et lit ce que le
 * constructeur de production en fait. Les types d'entrée sont des `Pick<>` des modèles
 * générés — une colonne supprimée dans `schema.prisma` casse la COMPILATION de ce
 * fichier, elle ne le laisse pas passer au vert sur une forme périmée.
 */
import { calculerCommission, PALIERS_FORMATION } from "@/features/apporteurs-reseau/regles";
import { describe, expect, it } from "vitest";

import { champsInterditsSelonFrontiere } from "../frontiere";
import {
  MOTIFS_REMBOURSEMENT,
  codesDesOffresDuDevis,
  payloadAvoirEmis,
  payloadCandidatureRecue,
  payloadClientCree,
  payloadDevisSigne,
  payloadFactureAnnulee,
  payloadFactureEmise,
  payloadFinancementMisAJour,
  payloadPaiementRecu,
  payloadPaiementRembourse,
  prixReferenceDeLaLigne,
  resoudreClientBeneficiaire,
} from "../payloads";

const CLIENT_ID = "11111111-1111-4111-8111-111111111111";
const FACTURE_ID = "22222222-2222-4222-8222-222222222222";

const clientEntreprise = {
  id: CLIENT_ID,
  numero: "AXI-CLI-001",
  type: "entreprise" as const,
  raisonSociale: "Fournitures Girard SAS",
  siren: "111222333",
  nafCode: "6201Z",
  secteur: "Informatique",
  taille: "pme_10_49" as never,
  createdAt: new Date("2026-01-02T10:00:00.000Z"),
  updatedAt: new Date("2026-01-02T10:00:00.000Z"),
};

const factureBase = {
  id: FACTURE_ID,
  numero: "AXI-FACT-2026-014",
  activite: "formation" as const,
  clientId: CLIENT_ID,
  sessionId: null,
  enrollmentId: null,
  coachingContractId: null,
  dossierFinancementId: null,
  destinataire: "opco" as const,
  destinataireSiret: "99988877700011",
  montantHtCents: 100_000,
  montantTvaCents: 20_000,
  montantTtcCents: 120_000,
  regimeTva: "assujetti",
  subrogation: true,
  avoirDeId: null,
  devisId: null,
  statut: "emise" as never,
  emiseAt: new Date("2026-03-01T09:00:00.000Z"),
  echeanceAt: new Date("2026-03-31T09:00:00.000Z"),
  paidAt: null,
  createdAt: new Date("2026-03-01T09:00:00.000Z"),
  updatedAt: new Date("2026-03-01T09:00:00.000Z"),
};

describe("REQ-ARG-005 / REQ-DM-021 — la résolution du client BÉNÉFICIAIRE", () => {
  it("prend le client de la FACTURE quand il est là", () => {
    expect(resoudreClientBeneficiaire({ ...factureBase }).clientId).toBe(CLIENT_ID);
  });

  it("remonte la chaîne facture -> session -> enrollment -> dossier, dans CET ordre", () => {
    const parLaSession = resoudreClientBeneficiaire({
      ...factureBase,
      clientId: null,
      session: { clientId: "aaaa1111-1111-4111-8111-111111111111" },
    });
    expect(parLaSession.clientId).toBe("aaaa1111-1111-4111-8111-111111111111");
    expect(parLaSession.origine).toBe("session");

    const parLeDossier = resoudreClientBeneficiaire({
      ...factureBase,
      clientId: null,
      dossierFinancement: { clientId: "dddd4444-4444-4444-8444-444444444444" },
    });
    expect(parLeDossier.origine).toBe("dossier");
  });

  describe("REQ-DM-021 amendée (arbitrage -d7 sur délégation de Williams du 2026-09-29) : l'inscription avant la session", () => {
    const A = "aaaa1111-1111-4111-8111-111111111111";
    const B = "bbbb2222-2222-4222-8222-222222222222";

    it("🔴 TÉMOIN (veto securite #1228) — session A, participant de B : B porte l'attribution, JAMAIS A", () => {
      const r = resoudreClientBeneficiaire({
        ...factureBase,
        clientId: null,
        session: { clientId: A },
        enrollment: { clientId: B },
      });
      expect(r).toEqual({ clientId: B, origine: "enrollment" });
      expect(r.clientId).not.toBe(A);
    });

    it("REQ-DM-021 : inscription sans client → on descend à la session", () => {
      expect(
        resoudreClientBeneficiaire({
          ...factureBase,
          clientId: null,
          session: { clientId: A },
          enrollment: { clientId: null },
        }),
      ).toEqual({ clientId: A, origine: "session" });
    });

    it("REQ-DM-021 : aucun client nulle part → non_resolue, jamais une devinette", () => {
      expect(
        resoudreClientBeneficiaire({
          ...factureBase,
          clientId: null,
          session: { clientId: null },
          enrollment: { clientId: null },
          dossierFinancement: { clientId: null },
        }),
      ).toEqual({ clientId: null, origine: "non_resolue" });
    });

    it("REQ-DM-021 : le client de la FACTURE prime sur tout, inscription comprise", () => {
      expect(
        resoudreClientBeneficiaire({ ...factureBase, enrollment: { clientId: B } }).origine,
      ).toBe("facture");
    });
  });

  it("🔴 n'utilise JAMAIS `destinataireSiret` — le destinataire n'est pas le bénéficiaire", () => {
    // C'est le cœur de REQ-ARG-005 : sur une facture subrogée, le destinataire est
    // l'OPCO. Commissionner l'OPCO au lieu de l'entreprise formée serait attribuer la
    // vente au FINANCEUR. La facture porte bien un SIRET de destinataire ici, et il ne
    // doit apparaître nulle part dans la résolution.
    const r = resoudreClientBeneficiaire({ ...factureBase, clientId: null });
    expect(r.clientId).toBeNull();
    expect(JSON.stringify(r)).not.toContain("99988877700011");
  });

  it("un bénéficiaire introuvable rend `null` et le DIT — l'événement n'est jamais ignoré", () => {
    // REQ-DM-021 : « jamais un silence ». La résolution rend un verdict explicite que
    // le récepteur transforme en ligne `non_resolue` alertée, pas un rejet muet.
    const r = resoudreClientBeneficiaire({ ...factureBase, clientId: null });
    expect(r.clientId).toBeNull();
    expect(r.origine).toBe("non_resolue");
  });
});

describe("REQ-INT-005 + REQ-DM-018 — `paiement.recu`", () => {
  const paiement = {
    id: "33333333-3333-4333-8333-333333333333",
    factureFormationId: FACTURE_ID,
    provider: "stripe" as never,
    amountCents: 40_000,
    currency: "EUR",
    status: "succeeded" as never,
    type: "deposit" as never,
    paidAt: new Date("2026-03-10T12:00:00.000Z"),
    createdAt: new Date("2026-03-10T12:00:00.000Z"),
  };

  it("porte les ONZE champs que REQ-INT-005 énumère", () => {
    const p = payloadPaiementRecu({
      paiement,
      facture: { ...factureBase, client: clientEntreprise },
      totalEncaisseTtcCents: 40_000,
    });

    for (const champ of [
      "paymentId",
      "factureId",
      "clientId",
      "siren",
      "montantEncaisseTtcCents",
      "factureMontantHtCents",
      "factureMontantTtcCents",
      "regimeTva",
      "totalEncaisseTtcCents",
      "paidAt",
      "provider",
    ]) {
      expect(p, `champ manquant : ${champ}`).toHaveProperty(champ);
    }
  });

  it("REQ-DM-018 — le HT encaissé est FOURNI par axionia, pas laissé à déduire", () => {
    const p = payloadPaiementRecu({
      paiement,
      facture: { ...factureBase, client: clientEntreprise },
      totalEncaisseTtcCents: 40_000,
    });
    expect(p.montantHtCents).toBe(33_333);
  });

  it("le `clientId` est le BÉNÉFICIAIRE, jamais le destinataire de la facture", () => {
    const p = payloadPaiementRecu({
      paiement,
      facture: { ...factureBase, client: clientEntreprise },
      totalEncaisseTtcCents: 40_000,
    });
    expect(p.clientId).toBe(CLIENT_ID);
    expect(p.siren).toBe("111222333");
  });

  it("un paiement SANS facture ne se devine pas : il lève", () => {
    // Un encaissement orphelin ne peut porter ni HT ni bénéficiaire. Fabriquer un
    // payload à trous serait exactement le « helper qui complète » que l'acceptation
    // de la tâche interdit.
    expect(() =>
      payloadPaiementRecu({
        paiement: { ...paiement, factureFormationId: null },
        facture: null,
        totalEncaisseTtcCents: 40_000,
      }),
    ).toThrow(/facture/i);
  });

  it("un paiement sans `paidAt` lève — `occurred_at` ne s'invente pas", () => {
    expect(() =>
      payloadPaiementRecu({
        paiement: { ...paiement, paidAt: null },
        facture: { ...factureBase, client: clientEntreprise },
        totalEncaisseTtcCents: 40_000,
      }),
    ).toThrow(/paidAt/i);
  });
});

describe("REQ-INT-032 — `paiement.rembourse` couvre les DEUX formes, et six motifs", () => {
  it("l'énumération des motifs est celle de l'exigence, mot pour mot", () => {
    expect([...MOTIFS_REMBOURSEMENT]).toEqual([
      "remboursement",
      "avoir",
      "litige_tranche",
      "rejet_prelevement",
      "virement_rappele",
      "autre",
    ]);
  });

  it("FORME 1 — un `Payment` de type `refund` (une ligne neuve, négative)", () => {
    const p = payloadPaiementRembourse({
      paiement: {
        id: "44444444-4444-4444-8444-444444444444",
        factureFormationId: FACTURE_ID,
        provider: "stripe" as never,
        amountCents: 12_000,
        currency: "EUR",
        status: "succeeded" as never,
        type: "refund" as never,
        paidAt: new Date("2026-04-01T09:00:00.000Z"),
        createdAt: new Date("2026-04-01T09:00:00.000Z"),
      },
      facture: { ...factureBase, client: clientEntreprise },
      totalEncaisseTtcCents: 12_000,
      motif: "remboursement",
    });
    expect(p.forme).toBe("payment_type_refund");
    expect(p.montantHtCents).toBe(10_000);
    expect(p.motif).toBe("remboursement");
  });

  it("FORME 2 — un `Payment` existant passé au statut `refunded`", () => {
    // AFF-02 : le remboursement n'est PAS un modèle dans ce dépôt, c'est une valeur
    // d'enum. Il en existe donc exactement deux formes, et pas une de plus.
    const p = payloadPaiementRembourse({
      paiement: {
        id: "55555555-5555-4555-8555-555555555555",
        factureFormationId: FACTURE_ID,
        provider: "stripe" as never,
        amountCents: 12_000,
        currency: "EUR",
        status: "refunded" as never,
        type: "deposit" as never,
        paidAt: new Date("2026-04-01T09:00:00.000Z"),
        createdAt: new Date("2026-04-01T09:00:00.000Z"),
      },
      facture: { ...factureBase, client: clientEntreprise },
      totalEncaisseTtcCents: 12_000,
      motif: "rejet_prelevement",
    });
    expect(p.forme).toBe("payment_status_refunded");
    expect(p.motif).toBe("rejet_prelevement");
  });

  it("🔴 un rejet bancaire EST un remboursement au sens du contrat", () => {
    // REQ-INT-032 : « l'événement couvre TOUTE annulation d'encaissement, pas seulement
    // un remboursement volontaire ; axionia doit donc l'émettre aussi sur un rejet
    // bancaire ou un litige tranché ».
    for (const motif of ["rejet_prelevement", "virement_rappele", "litige_tranche"] as const) {
      expect(MOTIFS_REMBOURSEMENT).toContain(motif);
    }
  });

  it("un motif hors énumération lève — jamais un repli sur « autre »", () => {
    expect(() =>
      payloadPaiementRembourse({
        paiement: {
          id: "66666666-6666-4666-8666-666666666666",
          factureFormationId: FACTURE_ID,
          provider: "stripe" as never,
          amountCents: 1_200,
          currency: "EUR",
          status: "refunded" as never,
          type: "deposit" as never,
          paidAt: new Date("2026-04-01T09:00:00.000Z"),
          createdAt: new Date("2026-04-01T09:00:00.000Z"),
        },
        facture: { ...factureBase, client: clientEntreprise },
        totalEncaisseTtcCents: 1_200,
        motif: "geste_commercial" as never,
      }),
    ).toThrow(/motif/i);
  });
});

/** Aucun prix public connu : chaque ligne part sans prix de référence. */
const SANS_PRIX: ReadonlyMap<string, number | null> = new Map();
const SANS_DUREE: ReadonlyMap<string, number | null> = new Map();

describe("REQ-INT-006 + REQ-DM-040 — `devis.signe`", () => {
  const devis = {
    id: "77777777-7777-4777-8777-777777777777",
    numero: "AXI-DEV-2026-009",
    activite: "formation" as const,
    clientId: CLIENT_ID,
    montantTotalHtCents: 500_000,
    statut: "accepte" as never,
    // Contrat v3 : le devis a été envoyé avant d'être signé (fait « devis émis »).
    sentAt: new Date("2026-02-10T10:00:00.000Z"),
    acceptedAt: new Date("2026-02-14T15:00:00.000Z"),
    createdAt: new Date("2026-02-01T15:00:00.000Z"),
    updatedAt: new Date("2026-02-14T15:00:00.000Z"),
    journeeIa: false,
    lignes: [
      {
        designation: "Formation IA 2 jours",
        quantite: 2,
        prixUnitaireHtCents: 250_000,
        offreCode: "AXI-OFF-004",
      },
    ],
  };

  it("porte par ligne les quatre champs de REQ-INT-006 et ceux de REQ-DM-040", () => {
    const p = payloadDevisSigne({
      devis,
      client: clientEntreprise,
      prixPublics: SANS_PRIX,
      dureesOffres: SANS_DUREE,
    });
    const ligne = p.lignes[0];

    expect(ligne).toBeDefined();
    for (const champ of [
      "commissionId",
      "montantHtCents",
      "activite",
      "designation",
      "jours",
      "offreCode",
    ]) {
      expect(ligne, `champ manquant : ${champ}`).toHaveProperty(champ);
    }
  });

  it("🔴 A-2 : 2 journées = 1 000 € (500 € × 2), jamais un forfait de palier compté deux fois", () => {
    // Le prix public de l'offre (1 900 €/jour) est la référence du prorata (art. 4.1 bis) ; la
    // ligne est vendue au-dessus (2 500 €/jour) : commission pleine, 2 × 500 €.
    const p = payloadDevisSigne({
      devis,
      client: clientEntreprise,
      prixPublics: new Map([["AXI-OFF-004", 1900]]),
      // L'offre dure 1 journée ; la ligne en vend 2 sessions.
      dureesOffres: new Map([["AXI-OFF-004", 1]]),
    });
    const ligne = p.lignes[0];
    expect(ligne?.jours).toBe(2);
    expect(ligne?.commissionId).toBe("com-formation-2j");
    expect(ligne?.commission.montantCents).toBe(100_000);
  });

  it("formation sans prix public de référence : bloquée « à qualifier » (aucun montant inventé)", () => {
    const p = payloadDevisSigne({
      devis,
      client: clientEntreprise,
      prixPublics: SANS_PRIX,
      dureesOffres: SANS_DUREE,
    });
    expect(p.lignes[0]?.commission.statut).toBe("bloquee");
    expect(p.lignes[0]?.commission.montantCents).toBeNull();
  });

  // 2026-10-08 (relecture de a1) : un devis catalogue porte « prix par GROUPE, Qté = 1 » ; la
  // quantité compte des SESSIONS et la durée vient de l'offre. Comparé au MOTEUR du réseau.
  describe("ligne de devis CATALOGUE : durée de l'offre × sessions, comme le moteur", () => {
    const cas = [
      { nom: "formation 2 jours, Qté 1", palier: "formation-generale-2j", duree: 2, qte: 1 },
      { nom: "formation 4 heures, Qté 1", palier: "formation-generale-4h", duree: 0.5, qte: 1 },
      { nom: "formation 2 jours, Qté 2", palier: "formation-generale-2j", duree: 2, qte: 2 },
    ] as const;
    for (const c of cas) {
      it(c.nom, () => {
        const p = PALIERS_FORMATION.find((x) => x.id === c.palier)!;
        const ligneCatalogue = {
          ...devis,
          montantTotalHtCents: c.qte * p.prixCents,
          lignes: [
            {
              designation: c.nom,
              quantite: c.qte,
              prixUnitaireHtCents: p.prixCents,
              offreCode: "AXI-OFF-CAT",
            },
          ],
        };
        const r = payloadDevisSigne({
          devis: ligneCatalogue,
          client: clientEntreprise,
          prixPublics: new Map([["AXI-OFF-CAT", p.prixCents / 100]]),
          dureesOffres: new Map([["AXI-OFF-CAT", c.duree]]),
        });
        const moteur = calculerCommission({
          activite: "formation",
          factureHtCents: c.qte * p.prixCents,
          palier: c.palier,
          quantite: c.qte,
        });
        expect(moteur.statut).toBe("calculee");
        expect(r.lignes[0]?.jours).toBe(c.duree * c.qte);
        expect(r.lignes[0]?.commission.montantCents).toBe(
          moteur.statut === "calculee" ? moteur.montantCents : Number.NaN,
        );
      });
    }

    it("remise sur une ligne catalogue : même prorata que le moteur", () => {
      const p = PALIERS_FORMATION.find((x) => x.id === "formation-generale-1j")!;
      const ht = Math.floor(p.prixCents * 0.8);
      const r = payloadDevisSigne({
        devis: {
          ...devis,
          montantTotalHtCents: ht,
          lignes: [
            {
              designation: "1 j remisé",
              quantite: 1,
              prixUnitaireHtCents: ht,
              offreCode: "AXI-OFF-CAT",
            },
          ],
        },
        client: clientEntreprise,
        prixPublics: new Map([["AXI-OFF-CAT", p.prixCents / 100]]),
        dureesOffres: new Map([["AXI-OFF-CAT", 1]]),
      });
      const moteur = calculerCommission({
        activite: "formation",
        factureHtCents: ht,
        palier: p.id,
        quantite: 1,
      });
      expect(r.lignes[0]?.commission.montantCents).toBe(
        moteur.statut === "calculee" ? moteur.montantCents : Number.NaN,
      );
    });

    it("offre SANS durée connue : bloquée « à qualifier », jamais la quantité prise pour des journées", () => {
      const r = payloadDevisSigne({
        devis,
        client: clientEntreprise,
        prixPublics: new Map([["AXI-OFF-004", 1900]]),
        dureesOffres: SANS_DUREE,
      });
      expect(r.lignes[0]?.jours).toBeNull();
      expect(r.lignes[0]?.commission.statut).toBe("bloquee");
    });
  });

  describe("devis à PLUSIEURS lignes : la somme transmise face au moteur sur le total", () => {
    const p = PALIERS_FORMATION.find((x) => x.id.endsWith("-1j"))!;
    const OFFRE = "AXI-OFF-CAT";
    /** Prix public ferme, mais aucune durée : jamais calculée en formation. */
    const SANS_DUREE_CONNUE = "AXI-OFF-SANS-DUREE";
    type Ligne = { quantite: number; prixUnitaireHtCents: number; offreCode?: string };

    const signer = (activite: "formation" | "audit" | "implementation", lignes: Ligne[]) =>
      payloadDevisSigne({
        devis: {
          ...devis,
          activite,
          montantTotalHtCents: lignes.reduce((s, l) => s + l.quantite * l.prixUnitaireHtCents, 0),
          lignes: lignes.map((l, i) => ({ designation: `Prestation ${i + 1}`, ...l })),
        },
        client: clientEntreprise,
        prixPublics: new Map([
          [OFFRE, p.prixCents / 100],
          [SANS_DUREE_CONNUE, p.prixCents / 100],
        ]),
        dureesOffres: new Map([[OFFRE, 1]]),
      });
    const session = (part: number, quantite = 1): Ligne => ({
      quantite,
      prixUnitaireHtCents: Math.round(p.prixCents * part),
      offreCode: OFFRE,
    });
    const moteurSurLeTotal = (r: ReturnType<typeof signer>, quantite: number): number => {
      const m = calculerCommission({
        activite: r.activite as "formation" | "audit" | "implementation",
        factureHtCents: r.montantTotalHtCents,
        ...(r.activite === "formation" ? { palier: p.id, quantite } : {}),
      });
      if (m.statut !== "calculee") throw new Error("le moteur devait calculer");
      return m.montantCents;
    };
    const somme = (r: ReturnType<typeof signer>) =>
      r.lignes.reduce((s, l) => s + (l.commission.montantCents ?? Number.NaN), 0);
    /** Ce que donnerait chaque ligne prise seule : l'écart que le blocage évite. */
    const sommeLigneALigne = (lignes: Ligne[]) =>
      lignes.reduce(
        (s, l) => s + (signer("formation", [l]).lignes[0]?.commission.montantCents ?? 0),
        0,
      );
    const toutesAQualifier = (r: ReturnType<typeof signer>) => {
      for (const l of r.lignes) {
        expect(l.commission).toMatchObject({
          statut: "bloquee",
          motifBlocage: "a_qualifier",
          montantCents: null,
        });
        expect(l.commission.commissionId).toBe(l.commissionId);
      }
    };

    it("🔴 une session sous le prix public, une au-dessus : le moteur compense → toutes à qualifier", () => {
      const lignes = [session(0.5), session(1.5)];
      const r = signer("formation", lignes);
      expect(moteurSurLeTotal(r, 2)).toBe(2 * p.forfaitCents);
      expect(sommeLigneALigne(lignes)).toBeLessThan(moteurSurLeTotal(r, 2));
      toutesAQualifier(r);
      expect(r.lignes.map((l) => l.commissionId)).toEqual(["com-formation-1j", "com-formation-1j"]);
    });

    it("🔴 une session remisée et une ligne de frais sans prix public : toutes à qualifier", () => {
      const lignes = [
        session(0.5),
        { quantite: 1, prixUnitaireHtCents: Math.round(p.prixCents / 4) },
      ];
      const r = signer("formation", lignes);
      expect(sommeLigneALigne(lignes)).toBeLessThan(moteurSurLeTotal(r, 1));
      toutesAQualifier(r);
    });

    it.each([
      ["exactement à son prix public", 1],
      ["sous son prix public", 0.9],
    ])("🔴 une session remisée et une ligne à prix ferme sans durée, vendue %s", (_cas, part) => {
      const lignes = [session(0.5), { ...session(part), offreCode: SANS_DUREE_CONNUE }];
      const r = signer("formation", lignes);
      expect(r.lignes[1]?.prixReferenceHtCents).toBe(p.prixCents);
      expect(sommeLigneALigne(lignes)).toBeLessThan(moteurSurLeTotal(r, 1));
      toutesAQualifier(r);
    });

    it("une ligne bloquée sous son prix public ne bloque pas une session au prix public", () => {
      const r = signer("formation", [
        session(1),
        { ...session(0.5), offreCode: SANS_DUREE_CONNUE },
      ]);
      expect(r.lignes[0]?.commission.montantCents).toBe(moteurSurLeTotal(r, 1));
      expect(r.lignes[1]?.commission.statut).toBe("bloquee");
    });

    it.each(["formation", "audit", "implementation"] as const)(
      "🔴 ligne à prix négatif (%s) : aucun montant, le moteur la déduirait du total",
      (activite) => {
        const r = signer(activite, [session(1), session(-0.5)]);
        const seule = signer(activite, [session(1)]);
        expect(somme(seule)).toBeGreaterThan(moteurSurLeTotal(r, 1));
        toutesAQualifier(r);
      },
    );

    it("sans remise, une ligne de frais ou au-dessus du prix public ne bloque rien : égal au moteur", () => {
      const frais = { quantite: 1, prixUnitaireHtCents: Math.round(p.prixCents / 4) };
      const avecFrais = signer("formation", [session(1), frais]);
      expect(avecFrais.lignes[0]?.commission.montantCents).toBe(moteurSurLeTotal(avecFrais, 1));
      expect(avecFrais.lignes[1]?.commission.statut).toBe("bloquee");
      const auDessus = signer("formation", [session(1), session(1.5)]);
      expect(somme(auDessus)).toBe(moteurSurLeTotal(auDessus, 2));
    });

    it("une ligne OFFERTE sans prix public ne bloque pas une session remisée : égal au moteur", () => {
      const r = signer("formation", [session(0.5), { quantite: 1, prixUnitaireHtCents: 0 }]);
      expect(r.lignes[0]?.commission.montantCents).toBe(moteurSurLeTotal(r, 1));
    });

    it("la règle ne vise que la formation : un audit garde ses montants", () => {
      const r = signer("audit", [session(0.5), session(1.5)]);
      expect(somme(r)).toBe(moteurSurLeTotal(r, 1));
    });

    it("borne d'arrondi : un demi-centime par ligne, plus un demi-centime pour la commande", () => {
      let ecartMax = 0;
      for (const activite of ["formation", "audit", "implementation"] as const) {
        for (let n = 1; n <= 10; n++) {
          for (let decalage = 0; decalage < 40; decalage++) {
            // Des remises qui ne tombent pas juste, au centime près.
            const lignes = Array.from({ length: n }, (_, i) => ({
              ...session(1),
              prixUnitaireHtCents: p.prixCents - 1 - decalage - (i % 3) * 7,
            }));
            const r = signer(activite, lignes);
            const ecart = Math.abs(somme(r) - moteurSurLeTotal(r, n));
            expect(ecart, `${activite}, ${n} ligne(s), ${decalage}`).toBeLessThanOrEqual(
              (n + 1) / 2,
            );
            ecartMax = Math.max(ecartMax, ecart);
          }
        }
      }
      // Contre-témoin : l'écart existe, la borne n'est pas verte faute de cas.
      expect(ecartMax).toBeGreaterThan(0);
    });
  });

  it("le montant HT de la ligne est celui du devis, pas un produit recalculé de travers", () => {
    const p = payloadDevisSigne({
      devis,
      client: clientEntreprise,
      prixPublics: SANS_PRIX,
      dureesOffres: SANS_DUREE,
    });
    expect(p.lignes[0]?.montantHtCents).toBe(500_000); // 2 × 250 000
    expect(p.montantTotalHtCents).toBe(500_000);
  });

  it("une ligne hors grille part quand même, en `bloquee` — jamais supprimée du payload", () => {
    const siteWeb = {
      ...devis,
      activite: "site_web" as const,
      lignes: [{ designation: "Site vitrine", quantite: 1, prixUnitaireHtCents: 300_000 }],
    };
    const p = payloadDevisSigne({
      devis: siteWeb,
      client: clientEntreprise,
      prixPublics: SANS_PRIX,
      dureesOffres: SANS_DUREE,
    });
    expect(p.lignes).toHaveLength(1);
    expect(p.lignes[0]?.commission.statut).toBe("bloquee");
    expect(p.lignes[0]?.commission.motifBlocage).toBe("a_qualifier");
  });

  it("devis d'intégration avec maintenance : seule la mise en service est commissionnée", () => {
    const p = payloadDevisSigne({
      devis: {
        ...devis,
        activite: "implementation",
        montantTotalHtCents: 1_100_000,
        lignes: [
          { designation: "Mise en service", quantite: 1, prixUnitaireHtCents: 1_000_000 },
          { designation: "Maintenance annuelle", quantite: 1, prixUnitaireHtCents: 100_000 },
        ],
      },
      client: clientEntreprise,
      prixPublics: SANS_PRIX,
      dureesOffres: SANS_DUREE,
    });
    expect(p.lignes.map((l) => l.commission.montantCents)).toEqual([150_000, null]);
  });

  it("devis marqué Journée IA : ligne bloquée, et le marqueur ne traverse pas", () => {
    const p = payloadDevisSigne({
      devis: { ...devis, activite: "audit", journeeIa: true },
      client: clientEntreprise,
      prixPublics: SANS_PRIX,
      dureesOffres: SANS_DUREE,
    });
    expect(p.lignes[0]?.commission.statut).toBe("bloquee");
    expect(JSON.stringify(p)).not.toContain("journeeIa");
  });

  it("un devis NON signé lève : `devis.signe` n'est pas `devis.envoye`", () => {
    expect(() =>
      payloadDevisSigne({
        devis: { ...devis, acceptedAt: null },
        client: clientEntreprise,
        prixPublics: SANS_PRIX,
        dureesOffres: SANS_DUREE,
      }),
    ).toThrow(/sign/i);
  });

  it("une ligne au format inattendu lève — elle n'est pas silencieusement ignorée", () => {
    // `Devis.lignes` est du JSON libre : rien en base ne garantit sa forme. Une ligne
    // sans montant lisible ferait disparaître une commission si on la sautait.
    expect(() =>
      payloadDevisSigne({
        devis: { ...devis, lignes: [{ designation: "???" }] as never },
        client: clientEntreprise,
        prixPublics: SANS_PRIX,
        dureesOffres: SANS_DUREE,
      }),
    ).toThrow(/ligne/i);
  });

  it("REQ-INT-006 : TÉMOIN — chaque ligne porte prixReferenceHtCents, le prix public de la LIGNE (arbitrage d'A02)", () => {
    const p = payloadDevisSigne({
      devis,
      client: clientEntreprise,
      prixPublics: new Map([["AXI-OFF-004", 1900]]),
      dureesOffres: SANS_DUREE,
    });
    expect(p.lignes[0]?.prixReferenceHtCents).toBe(380_000); // 2 × 190 000
  });

  it("REQ-INT-006 : TÉMOIN — sans offre, ou sans prix public ferme, null : jamais 0", () => {
    const sansOffre = {
      ...devis,
      lignes: [{ designation: "Atelier", quantite: 1, prixUnitaireHtCents: 100_000 }],
    };
    expect(
      payloadDevisSigne({
        devis: sansOffre,
        client: clientEntreprise,
        prixPublics: new Map(),
        dureesOffres: SANS_DUREE,
      }).lignes[0]?.prixReferenceHtCents,
    ).toBeNull();
    expect(
      payloadDevisSigne({
        devis,
        client: clientEntreprise,
        prixPublics: new Map([["AXI-OFF-004", null]]),
        dureesOffres: SANS_DUREE,
      }).lignes[0]?.prixReferenceHtCents,
    ).toBeNull();
    expect(
      payloadDevisSigne({
        devis,
        client: clientEntreprise,
        prixPublics: SANS_PRIX,
        dureesOffres: SANS_DUREE,
      }).lignes[0]?.prixReferenceHtCents,
    ).toBeNull();
  });

  it("REQ-INT-006 : les codes d'offre d'un devis, lus dans ses lignes, dédoublonnés", () => {
    expect(
      codesDesOffresDuDevis([
        { offreCode: "AXI-OFF-004" },
        { offreCode: "AXI-OFF-004" },
        { designation: "sans offre" },
        { offreCode: "" },
        { offreCode: "AXI-OFF-007" },
      ]),
    ).toEqual(["AXI-OFF-004", "AXI-OFF-007"]);
    expect(codesDesOffresDuDevis("pas un tableau")).toEqual([]);
  });
});

describe("REQ-DM-039 — `facture.emise` porte le destinataire et l'échéance financeur", () => {
  it("transporte `destinataire` tel que l'enum d'axionia le définit", () => {
    const p = payloadFactureEmise({
      facture: { ...factureBase, client: clientEntreprise },
      payeurs: [],
      echeanceFinanceurAt: null,
    });
    expect(p.destinataire).toBe("opco");
    expect(p.subrogation).toBe(true);
  });

  it("transporte `echeanceFinanceurAt` pour la ventilation B13", () => {
    const p = payloadFactureEmise({
      facture: { ...factureBase, client: clientEntreprise },
      payeurs: [],
      echeanceFinanceurAt: new Date("2026-05-15T00:00:00.000Z"),
    });
    expect(p.echeanceFinanceurAt).toBe("2026-05-15T00:00:00.000Z");
  });

  it("K-18 — `payers[]` porte la ventilation multi-payeurs", () => {
    const p = payloadFactureEmise({
      facture: { ...factureBase, client: clientEntreprise },
      payeurs: [
        { payeurType: "opco_subroge" as never, montantAttenduCents: 90_000 },
        { payeurType: "entreprise" as never, montantAttenduCents: 30_000 },
      ],
      echeanceFinanceurAt: null,
    });
    expect(p.payers).toHaveLength(2);
    expect(p.payers[0]).toEqual({ payeurType: "opco_subroge", montantAttenduCents: 90_000 });
  });

  it("🔴 aucun NOM de payeur ne traverse : `payeurNom` reste côté axionia", () => {
    // `DossierPayeur.payeurNom` existe en base. C'est le nom d'une personne morale, mais
    // la frontière de REQ-INT-029 échoue FERMÉ sur tout ce qui ressemble à une identité :
    // la ventilation a besoin du TYPE et du MONTANT, pas d'un nom.
    const p = payloadFactureEmise({
      facture: { ...factureBase, client: clientEntreprise },
      payeurs: [{ payeurType: "opco_subroge" as never, montantAttenduCents: 90_000 }],
      echeanceFinanceurAt: null,
    });
    expect(JSON.stringify(p)).not.toMatch(/payeurNom/);
  });

  it("le HT, le TTC et le régime voyagent ensemble — Partners n'infère aucun taux", () => {
    const p = payloadFactureEmise({
      facture: { ...factureBase, client: clientEntreprise },
      payeurs: [],
      echeanceFinanceurAt: null,
    });
    expect(p.montantHtCents).toBe(100_000);
    expect(p.montantTtcCents).toBe(120_000);
    expect(p.regimeTva).toBe("assujetti");
  });
});

describe("`avoir.emis` et `facture.annulee`", () => {
  it("un avoir DÉCLARE la facture qu'il rectifie", () => {
    const p = payloadAvoirEmis({
      avoir: {
        ...factureBase,
        id: "88888888-8888-4888-8888-888888888888",
        numero: "AXI-AV-2026-003",
        avoirDeId: FACTURE_ID,
        montantHtCents: -40_000,
        montantTvaCents: -8_000,
        montantTtcCents: -48_000,
        client: clientEntreprise,
      },
    });
    expect(p.avoirDeFactureId).toBe(FACTURE_ID);
    expect(p.montantHtCents).toBe(-40_000);
  });

  it("une facture sans `avoirDeId` n'est PAS un avoir : elle lève", () => {
    expect(() => payloadAvoirEmis({ avoir: { ...factureBase, client: clientEntreprise } })).toThrow(
      /avoir/i,
    );
  });

  it("REQ-INT-032 — `facture.annulee` porte `{factureId, motif}`", () => {
    const p = payloadFactureAnnulee({
      facture: { ...factureBase, client: clientEntreprise },
      motif: "doublon",
    });
    expect(p).toMatchObject({ factureId: FACTURE_ID, motif: "doublon" });
  });
});

describe("REQ-INT-032 — `financement.mis_a_jour` porte `{factureId, payers[], echeanceFinanceurAt}`", () => {
  it("porte exactement ces trois clés", () => {
    const p = payloadFinancementMisAJour({
      factureId: FACTURE_ID,
      payeurs: [{ payeurType: "france_travail" as never, montantAttenduCents: 50_000 }],
      echeanceFinanceurAt: new Date("2026-06-01T00:00:00.000Z"),
    });
    expect(Object.keys(p).sort()).toEqual(["echeanceFinanceurAt", "factureId", "payers"]);
  });
});

describe("REQ-INT-032 + REQ-CPL-015 — `candidature.recue`", () => {
  const details = {
    unifiedType: "recrutement",
    subType: "candidature-commerciale",
    score: 72,
    scorePriorite: "haute",
    scoreParts: {
      carnet: 25,
      b2bAnnees: 25,
      statut: 12,
      typesClients: 10,
      deplacement: 0,
      ia: 0,
      informatique: 0,
      zone: 0,
    },
    source: "/devenir-commercial-ia/candidature",
    funnel: { utm: { utm_source: "linkedin", utm_campaign: "apporteurs-q1" } },
    candidature: { version: 1, ville: "Grenoble", codePostal: "38000", pitch: "…" },
  };

  // 🔑 `submittedAt`, PAS `createdAt` : le modèle `Submission` ne porte AUCUNE colonne
  // `createdAt` (vérifié dans `schema.prisma` le 2026-09-05). Cette fixture disait
  // `createdAt` — elle décrivait ce que son auteur croyait du producteur, pas le
  // producteur. Le `Pick<Submission, …>` de `payloads.ts` fait désormais rougir `tsc`
  // sur cette confusion, ce qu'aucun test à l'exécution n'aurait attrapé.
  const submission = {
    id: "99999999-9999-4999-8999-999999999999",
    type: "contact" as never,
    submittedAt: new Date("2026-08-20T08:30:00.000Z"),
    details,
  };

  it("porte le score, ses PARTS et le canal — la note reste explicable chez le récepteur", () => {
    const p = payloadCandidatureRecue({ submission });
    expect(p.candidatureId).toBe(submission.id);
    expect(p.scoreInitial).toBe(72);
    expect(p.scorePartsJson).toEqual(details.scoreParts);
    expect(p.sourceCanal).toBe("/devenir-commercial-ia/candidature");
    expect(p.utm).toEqual({ utm_source: "linkedin", utm_campaign: "apporteurs-q1" });
  });

  it("🔴 `campagneId` est `null` : AUCUN producteur n'existe dans axionia", () => {
    // REQ-CPL-015 exige `campagneId` et un modèle `CampagneRecrutement {canal, coût,
    // période}`. Mesuré le 2026-09-05 : ce modèle n'existe pas dans `schema.prisma`, et
    // la chaîne « campagne » n'apparaît nulle part dans `src/`. Le champ est donc
    // explicitement NUL, jamais rempli avec `utm_campaign` — qui est une étiquette
    // publicitaire déclarative, pas l'identifiant d'une campagne budgétée. Les
    // confondre rendrait le « € / actif » de l'exigence faux sans que rien ne le dise.
    expect(payloadCandidatureRecue({ submission }).campagneId).toBeNull();
  });

  it("🔴 `parrainCodeCapture` est `null` : aucun producteur non plus", () => {
    expect(payloadCandidatureRecue({ submission }).parrainCodeCapture).toBeNull();
  });

  it("`scoreBaremeVersion` est DÉRIVÉ des poids du barème, pas un numéro tapé", () => {
    expect(payloadCandidatureRecue({ submission }).scoreBaremeVersion).toMatch(/^[0-9a-f]{12}$/);
  });

  it("🔴 AUCUNE donnée personnelle ne traverse : ni nom, ni e-mail, ni téléphone", () => {
    const p = payloadCandidatureRecue({ submission });
    const serialise = JSON.stringify(p);
    expect(serialise).not.toMatch(/@/);
    expect(champsInterditsSelonFrontiere("candidature.recue", p)).toEqual([]);
  });

  it("une submission qui n'est PAS une candidature commerciale lève", () => {
    expect(() =>
      payloadCandidatureRecue({
        submission: { ...submission, details: { unifiedType: "contact" } },
      }),
    ).toThrow(/candidature/i);
  });

  it("un score ABSENT lève — il n'est pas remplacé par 0", () => {
    // Un score à zéro se lit « candidat sans aucun atout » et l'envoie au vivier. Un
    // score absent veut dire « on ne sait pas ». Les confondre trie un vrai candidat
    // dans la mauvaise file, en silence.
    const sansScore = { ...details } as Record<string, unknown>;
    delete sansScore.score;
    expect(() =>
      payloadCandidatureRecue({ submission: { ...submission, details: sansScore } }),
    ).toThrow(/score/i);
  });
});

describe("REQ-INT-029 — la frontière tient sur les payloads RÉELS", () => {
  it("`client.cree` ne porte AUCUN montant : la phase d'avant-signature n'en a pas", () => {
    const p = payloadClientCree({ client: clientEntreprise });
    expect(champsInterditsSelonFrontiere("client.cree", p)).toEqual([]);
    expect(JSON.stringify(p)).not.toMatch(/[Cc]ents/);
  });

  it("🔴 la raison sociale d'un PARTICULIER ne traverse pas : c'est un nom de personne", () => {
    // `schema.prisma` l'écrit : « Pour un particulier, raisonSociale = "Prénom Nom" ».
    // Le champ n'est donc pas une donnée d'entreprise selon la ligne, mais selon le
    // TYPE de la ligne. Émettre sans regarder `type` ferait traverser une identité.
    const particulier = {
      ...clientEntreprise,
      type: "particulier" as const,
      raisonSociale: "Jean Dupont",
    };
    const p = payloadClientCree({ client: particulier });
    expect(JSON.stringify(p)).not.toContain("Jean Dupont");
    expect(p.raisonSociale).toBeNull();
  });

  it("la raison sociale d'une ENTREPRISE traverse — sinon le récepteur ne sait rien afficher", () => {
    // Témoin positif : sans lui, on aurait pu tout couper et croire la frontière tenue.
    expect(payloadClientCree({ client: clientEntreprise }).raisonSociale).toBe(
      "Fournitures Girard SAS",
    );
  });

  it("le détecteur de frontière SAIT rougir sur un payload fautif", () => {
    // Contre-témoin du détecteur lui-même. Une garde qu'on n'a pas vue refuser n'est
    // qu'une intention.
    expect(
      champsInterditsSelonFrontiere("client.cree", { contacts: ["jean.dupont@exemple.fr"] }),
    ).not.toEqual([]);
    expect(champsInterditsSelonFrontiere("client.cree", { montantHtCents: 1 })).not.toEqual([]);
  });
});

describe("REQ-INT-006 — le prix public de la LIGNE d'un devis signé (prixReferenceHtCents, arbitrage d'A02)", () => {
  it("REQ-INT-006 : prix public ferme × quantité, en centimes ENTIERS", () => {
    expect(prixReferenceDeLaLigne(1900, 1)).toBe(190_000);
    expect(prixReferenceDeLaLigne(1900, 3)).toBe(570_000);
  });

  it("REQ-INT-006 : TÉMOIN — une quantité non entière s'arrondit comme montantHtCents (le prix public vendu tel quel donne le même montant)", () => {
    for (const [eur, quantite] of [
      [1900, 0.5],
      [1190.55, 1.5],
      [333.33, 0.25],
      [12.345, 2.5],
    ] as const) {
      const prixUnitaireHtCents = Math.round(eur * 100);
      const montantHtCents = Math.round(quantite * prixUnitaireHtCents);
      expect(prixReferenceDeLaLigne(eur, quantite), `${eur} × ${quantite}`).toBe(montantHtCents);
    }
  });

  it("REQ-INT-006 : TÉMOIN — sans prix public ferme, null : une absence n'est jamais un prix nul", () => {
    expect(prixReferenceDeLaLigne(null, 2)).toBeNull();
  });

  it("REQ-INT-006 : un montant sous le minimum du contrat (1 centime) part null, jamais 0", () => {
    expect(prixReferenceDeLaLigne(1900, 0)).toBeNull();
    expect(prixReferenceDeLaLigne(0, 1)).toBeNull();
  });
});
