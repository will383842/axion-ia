// Lot 6 (refonte console apporteurs) — rendu de la page des commissions et du journal.
// Garde-fous : jamais de lien vers une route qui répondrait 403 (DAS2, PDF d'autofacture) pour un
// rôle sans le droit « facturer » ; cartes et onglets sans doublon ; ligne gelée sans `opacity` ;
// aucun ton bleu ; date « réalisée le » au jour de Paris.

import { anneeDas2Permise } from "@/features/apporteurs-reseau/annees-das2";
import { MOTIF_FACTURE_APPORTEUR } from "@/features/apporteurs-reseau/contrat-primes-reglement";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  role: "super_admin" as string,
  ongletLu: [] as string[],
  gel: false,
  examen: [] as unknown[],
  nonCouvertes: null as string[] | null,
  attente: null as string | null,
  echeanceFigee: null as Date | null,
  motifGel: null as string | null,
  prime: false,
  palier: "",
}));

vi.mock("@/server/auth/garde-page", () => ({
  gardePage: async () => ({ autorise: true, role: h.role }),
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    factureFormation: { findMany: async () => [{ id: "fiche-9", numero: "F-2099-1" }] },
  },
}));
vi.mock("@/features/apporteurs-reseau/actions-commissions", () => {
  const f = async () => undefined;
  return {
    ajusterCommissionAction: f,
    annulerRealisationAction: f,
    classerActiviteAction: f,
    constaterNonCommissionneAction: f,
    leverSuspensionAction: f,
    marquerHorsGrilleAction: f,
    marquerRealiseeAction: f,
    suspendreCommissionAction: f,
    ouvrirRibAVirerAction: f,
    qualifierCommissionAction: f,
    marquerVerseAction: f,
  };
});
vi.mock("@/features/apporteurs-reseau/actions-commission-test", () => ({
  creerCommissionTestAction: async () => undefined,
}));
vi.mock("@/features/apporteurs-reseau/commission-test", () => ({
  lireApporteursSignes: async () => [{ id: "a1", libelle: "Alice Martin" }],
}));
vi.mock("@/features/apporteurs-reseau/actions-etablissement", () => ({
  deciderAttributionAction: async () => undefined,
}));
vi.mock("@/features/apporteurs-reseau/commandes-a-attribuer", () => ({
  lireCommandesAAttribuer: async () => [
    {
      factureId: "f1",
      denomination: "Société Test",
      numero: "F-1",
      montantHtCents: 100_000,
      siret: null,
      creeAt: new Date(),
      candidats: [],
    },
  ],
}));
vi.mock("@/features/apporteurs-reseau/interrupteur-changement-iban", () => ({
  changementIbanActif: () => false,
}));
vi.mock("@/features/apporteurs-reseau/virement-compte", () => ({
  enrichirVirements: async () =>
    new Map([["AXI-APP-1", { gel: h.gel ? gelFixe() : null, compteFin4: "1234" }]]),
}));
function gelFixe() {
  return {
    demandeeAt: new Date("2026-12-01"),
    plusProcheEcheance: new Date("2026-12-30"),
    rouge: false,
  };
}
vi.mock("@/features/apporteurs-reseau/facturation", () => ({
  encaissementRejeteActif: () => false,
  lireEncaissementsRejetables: async () => [],
  PREFIXE_MOTIF_ENCAISSEMENT_REJETE: "[encaissement rejeté]",
  PREFIXE_MOTIF_SOLDE_NEGATIF: "solde négatif",
  lireVirementsAFaire: async () => [
    {
      apporteurId: "a1",
      apporteur: "Alice Martin",
      numero: "AXI-APP-1",
      totalCents: 50_000,
      lignes: 1,
      emissionAt: new Date("2026-11-20"),
      paiementIntegralAt: new Date("2026-11-18"),
      ...(h.nonCouvertes ? { facturesNonCouvertes: h.nonCouvertes } : {}),
      ...(h.echeanceFigee ? { echeanceFigee: h.echeanceFigee } : {}),
    },
  ],
}));
vi.mock("@/features/apporteurs-reseau/commissions", () => ({
  COMMISSIONS_PAR_PAGE: 20,
  compterCommissions: async () => ({
    a_qualifier: 1,
    due: 1,
    en_attente_vigilance: 0,
    versee: 3,
    reprise: 2,
    annulee: 0,
    retenue: 0,
  }),
  lireCommissions: async (statut: string) => {
    h.ongletLu.push(statut);
    return [
      {
        id: "11111111-1111-4111-8111-111111111111",
        statut,
        apporteur: "Alice Martin",
        apporteurId: "a1",
        entreprise: "Société Test",
        activite: "formation",
        montantCents: 50_000,
        factureNumero: "F-1",
        factureHtCents: 150_000,
        parrainage: true,
        palier: null,
        autofactureNumero: h.attente ? null : "AXI-APP-1",
        autofactureAttenteMotif: h.attente,
        autofactureAttenteDepuis: null,
        avoirNumero: null,
        emissionAt: new Date("2026-11-20"),
        paiementIntegralAt: new Date("2026-11-18"),
        encaisseeAt: new Date("2026-11-18"),
        prestationRealiseeAt: new Date("2026-11-19"),
        prestationRealiseePar: null,
        litigeDepuis: h.motifGel ? new Date("2026-11-22") : null,
        litigeMotif: h.motifGel,
        ...(h.prime
          ? {
              activite: "prime_challenge",
              palier: h.palier,
              parrainage: false,
              autofactureNumero: null,
              prestationRealiseeAt: null,
            }
          : {}),
      },
    ];
  },
}));

vi.mock("@/features/apporteurs-reseau/versements-en-examen", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/features/apporteurs-reseau/versements-en-examen")>()),
  lireVersementsEnExamen: async () => h.examen,
}));

import { requeteScellee } from "@/features/apporteurs-reseau/message-scelle";

import PageCommissions from "../page";

async function rendre(role: string, statut = "due", requete: Record<string, string> = {}) {
  h.role = role;
  const el = await PageCommissions({
    params: Promise.resolve({ adminPrefix: "admin-x" }),
    searchParams: Promise.resolve({ statut, ...requete }),
  });
  return renderToStaticMarkup(el);
}

beforeEach(() => {
  h.ongletLu.length = 0;
  h.gel = false;
  h.examen = [];
  h.attente = null;
  h.motifGel = null;
  h.prime = false;
  h.palier = "challenge:22222222-2222-4222-8222-222222222222";
});

describe("page des commissions", () => {
  it("message d'adresse : affiché scellé, jamais sans sceau (recette 99, N2)", async () => {
    const texte = "Appelez ce numero";
    const sans = await rendre("super_admin", "due", { erreur: texte, retour: texte });
    expect(sans).not.toContain(texte);
    const scelle = Object.fromEntries(new URLSearchParams(requeteScellee("retour", texte)));
    expect(await rendre("super_admin", "due", scelle)).toContain(texte);
  });

  it("rôle secretaire : aucun lien vers /export ni /autofacture, mais le numéro reste lisible", async () => {
    const html = await rendre("secretaire");
    expect(html).not.toMatch(/href="[^"]*\/export/);
    expect(html).not.toMatch(/href="[^"]*\/autofacture/);
    expect(html).toContain("AXI-APP-1");
    expect(html).not.toContain("Ouvrir le RIB");
  });

  it("rôle super_admin : exports DAS2 et PDF d'autofacture présents", async () => {
    const html = await rendre("super_admin");
    expect(html).toMatch(/href="[^"]*\/commissions\/export\?annee=\d{4}"/);
    // Jamais un lien vers une année que la route d'export refuse (« Année invalide. »).
    for (const m of html.matchAll(/export\?annee=(\d{4})/g)) {
      expect(anneeDas2Permise(Number(m[1]))).toBe(true);
    }
    expect(html).toMatch(/href="[^"]*\/autofacture\?numero=AXI-APP-1"/);
    expect(html).toContain("Ouvrir le RIB à virer");
    expect(html).toContain("Virement fait");
  });

  it("échéance figée sur la pièce : l'écran dit d'où vient la date", async () => {
    expect(await rendre("super_admin")).not.toContain("date écrite sur la facture");
    h.echeanceFigee = new Date("2027-01-10T00:00:00.000Z");
    const html = await rendre("super_admin");
    h.echeanceFigee = null;
    expect(html).toContain("date écrite sur la facture");
  });

  it("encaissement non enregistré : la raison est affichée, plus de RIB ni de « Virement fait »", async () => {
    h.nonCouvertes = ["F-2099-1"];
    const html = await rendre("super_admin");
    h.nonCouvertes = null;
    expect(html).toContain("Ne pas virer");
    expect(html).toContain("F-2099-1");
    expect(html).not.toContain("Ouvrir le RIB à virer");
    expect(html).toMatch(/href="\/fr\/admin-x\/qualiopi\/facturation\/fiche-9"[^>]*>F-2099-1</);
  });

  it("un virement entièrement en attente d'examen est listé DANS « Virements à faire », même avec des commandes à attribuer", async () => {
    h.examen = [
      {
        numero: "AXI-APP-9",
        apporteurId: "a9",
        apporteur: "Bruno Exemple",
        lignes: 1,
        demandeIds: ["d1"],
        limiteLe: new Date("2030-02-09T12:00:00Z"),
        limiteProche: false,
      },
    ];
    const html = await rendre("super_admin");
    const attribuer = html.indexOf("Commandes à attribuer (1)");
    const virements = html.indexOf("Virements à faire (");
    const nom = html.indexOf("Bruno Exemple");
    expect(attribuer).toBeGreaterThan(-1);
    expect(virements).toBeGreaterThan(attribuer);
    expect(nom).toBeGreaterThan(virements);
    expect(html).toContain("Voir la demande");
  });

  it.each([
    ["admin", false],
    ["super_admin", true],
  ])("prime de challenge, rôle %s : aucune décision ici, un lien vers sa page", async (r, sup) => {
    h.prime = true;
    const html = await rendre(r);
    expect(html).not.toContain("Réduire ou annuler");
    expect(html).not.toContain("Marquer la prestation réalisée");
    expect(html.includes("Suspendre la commission")).toBe(sup);
    expect(html).toContain("/apporteurs/challenges/22222222-2222-4222-8222-222222222222/primes");
  });

  it("commission de test de 1 € (même activité, sans challenge) : elle se réduit et s'annule ici", async () => {
    h.prime = true;
    h.palier = "TEST 1 €";
    const html = await rendre("admin");
    expect(html).toContain("Réduire ou annuler");
    expect(html).not.toContain("page des primes");
  });

  it("prime de challenge, rôle sans décision d'argent : aucun lien vers la page des primes", async () => {
    h.prime = true;
    expect(await rendre("secretaire")).not.toContain("/primes");
  });

  it("le journal est atteignable pour tous les rôles", async () => {
    for (const role of ["secretaire", "super_admin"]) {
      expect(await rendre(role)).toContain("/apporteurs/commissions/journal");
    }
  });

  it("quatre cartes (un statut chacune) et trois onglets, sans doublon", async () => {
    const html = await rendre("super_admin");
    for (const lien of ["a_qualifier", "due", "en_attente_vigilance", "versee"]) {
      expect(html.match(new RegExp(`href="[^"]*\\?statut=${lien}"`, "g"))).toHaveLength(1);
    }
    for (const lien of ["reprise", "annulee", "retenue"]) {
      expect(html.match(new RegExp(`href="[^"]*\\?statut=${lien}"`, "g"))).toHaveLength(1);
    }
  });

  it("les sections d'argent portent un compteur et la teinte terracotta", async () => {
    const html = await rendre("super_admin");
    expect(html).toContain("Commandes à attribuer (1)");
    expect(html).toMatch(/Virements à faire \(1 · /);
    expect(html.match(/admin-bloc--terracotta/g)).toHaveLength(2);
  });

  it("ligne gelée : badge « Gelée », aucune opacity, aucun ton bleu ni info", async () => {
    h.gel = true;
    const html = await rendre("super_admin");
    expect(html).toContain("Gelée");
    expect(html).not.toMatch(/opacity/);
    expect(html).not.toMatch(/blue-|sky-|indigo-|admin-info-soft/i); // hex-ok: aucune couleur en dur ici
  });

  it("« Parrainage » n'est plus un badge info", async () => {
    const html = await rendre("super_admin");
    expect(html).toContain("Parrainage");
    expect(html).not.toMatch(/admin-info-soft/);
  });

  it("lecture seule (due, déjà réalisée, parrainage) : pas de bouton d'argent pour un secretaire", async () => {
    const html = await rendre("secretaire");
    expect(html).not.toContain("Annuler la réalisation");
    expect(html).not.toContain("Suspendre la commission");
  });

  it("commission de test 1 € : cachée interrupteur éteint, visible super_admin interrupteur allumé, jamais pour un admin", async () => {
    delete process.env.APPORTEUR_COMMISSION_TEST_ENABLED;
    expect(await rendre("super_admin")).not.toContain("Créer la commission de test 1 €");
    process.env.APPORTEUR_COMMISSION_TEST_ENABLED = "true";
    try {
      const html = await rendre("super_admin");
      expect(html).toContain("Créer la commission de test 1 €");
      expect(html).toContain("Alice Martin");
      expect(await rendre("admin")).not.toContain("Créer la commission de test 1 €");
    } finally {
      delete process.env.APPORTEUR_COMMISSION_TEST_ENABLED;
    }
  });

  it("un statut inconnu retombe sur l'onglet par défaut", async () => {
    await rendre("super_admin", "n-importe-quoi");
    expect(h.ongletLu).toEqual(["a_qualifier"]);
  });
});

describe("prime sans autofacture", () => {
  it("dit de demander la facture, sans annoncer de départ automatique", async () => {
    h.attente = MOTIF_FACTURE_APPORTEUR;
    const html = await rendre("super_admin");
    expect(html).toContain("Prime sans autofacture : demandez sa facture à la personne.");
    expect(html).not.toContain("Autofacture en attente");
  });
  it("un autre motif garde sa phrase", async () => {
    h.attente = "le SIRET";
    expect(await rendre("super_admin")).not.toContain("Prime sans autofacture");
  });
});

describe("pourquoi une commission est gelée (M5)", () => {
  it.each([
    ["[prime à reprendre] seuil non atteint", "la prime est à reprendre"],
    ["[niveau à vérifier] niveau 1", "le niveau atteint a baissé"],
  ])("gel posé par l'outil « %s » : aucune contestation du client", async (motif, phrase) => {
    h.motifGel = motif;
    const html = await rendre("super_admin");
    expect(html).toContain(phrase);
    expect(html).not.toContain("contestation écrite du client");
    expect(html).toContain("Pas versée.");
  });
  it("contestation du client : dite avec son motif", async () => {
    h.motifGel = "courrier reçu";
    expect(await rendre("super_admin")).toContain("contestation écrite du client (courrier reçu)");
  });
});
