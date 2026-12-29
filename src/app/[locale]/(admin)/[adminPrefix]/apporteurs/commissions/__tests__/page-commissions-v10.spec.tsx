// DS-23 — page des commissions : éteint = rendu STRICTEMENT inchangé (instantané posé AVANT le code) ; allumé = 5 onglets.
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  role: "super_admin" as string,
  ongletLu: [] as string[],
  gel: false,
}));

vi.mock("@/server/auth/garde-page", () => ({
  gardePage: async () => ({ autorise: true, role: h.role }),
}));
vi.mock("@/lib/prisma", () => ({ prisma: {} }));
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
  lireApporteursSignes: async () => [],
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
        autofactureNumero: "AXI-APP-1",
        autofactureAttenteMotif: null,
        autofactureAttenteDepuis: null,
        avoirNumero: null,
        emissionAt: new Date("2026-11-20"),
        paiementIntegralAt: new Date("2026-11-18"),
        encaisseeAt: new Date("2026-11-18"),
        prestationRealiseeAt: new Date("2026-11-19"),
        prestationRealiseePar: null,
        litigeDepuis: null,
        litigeMotif: null,
      },
    ];
  },
}));

import PageCommissions from "../page";

const ENV = "APPORTEUR_CONSOLE_V10_ENABLED";

async function rendre(role: string, statut: string | undefined, v10: boolean) {
  h.role = role;
  if (v10) process.env[ENV] = "true";
  else delete process.env[ENV];
  const el = await PageCommissions({
    params: Promise.resolve({ adminPrefix: "admin-x" }),
    searchParams: Promise.resolve(statut ? { statut } : {}),
  });
  return renderToStaticMarkup(el);
}

beforeEach(() => {
  h.ongletLu.length = 0;
  h.gel = false;
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-12-10T10:00:00Z"));
});
afterEach(() => {
  vi.useRealTimers();
  delete process.env[ENV];
});

const formes = (html: string) =>
  [...html.matchAll(/<form[^>]*>|<input[^>]*type="hidden"[^>]*>/g)].map((m) => m[0]).sort();

describe("interrupteur console éteint : rendu inchangé", () => {
  for (const statut of ["due", "a_qualifier", "reprise"]) {
    it(`statut ${statut} : instantané identique à l'ancien rendu`, async () => {
      const html = await rendre("super_admin", statut, false);
      expect(html).toMatchSnapshot();
    });
  }
  it("absent = ancien rendu : quatre cartes, trois onglets, aucun tiroir", async () => {
    const html = await rendre("super_admin", "due", false);
    expect(html).not.toContain("Marquer ce virement fait ?");
    expect(html).not.toContain("data-onglet");
  });
});

describe("interrupteur console allumé : onglets Argent", () => {
  it("cinq onglets, plus de cartes ni d'AdminFilterTabs", async () => {
    const html = await rendre("super_admin", "due", true);
    for (const o of ["a_qualifier", "due", "en_attente_vigilance", "versee", "autres"]) {
      expect(html).toContain(`data-onglet="${o}"`);
    }
    expect(html.match(/href="[^"]*\?statut=due"/g)).toHaveLength(1);
  });

  it("somme des onglets affichés = somme des 7 statuts", async () => {
    const html = await rendre("super_admin", "due", true);
    const total = [...html.matchAll(/data-onglet="[a-z_]+" data-compte="(\d+)"/g)].reduce(
      (a, m) => a + Number(m[1]),
      0,
    );
    expect(total).toBe(1 + 1 + 0 + 3 + 2 + 0 + 0);
  });

  it("?statut=autres lit un statut réel (le premier non vide) ; ?statut=retenue reste lisible", async () => {
    await rendre("super_admin", "autres", true);
    expect(h.ongletLu).toEqual(["reprise"]);
    h.ongletLu.length = 0;
    const html = await rendre("super_admin", "retenue", true);
    expect(h.ongletLu).toEqual(["retenue"]);
    expect(html).toContain("Retenues");
  });

  it("« Marquer ce virement fait ? » : confirmation dans un <details> avant l'action existante", async () => {
    const html = await rendre("super_admin", "due", true);
    const i = html.indexOf("Marquer ce virement fait ?");
    expect(i).toBeGreaterThan(-1);
    expect(html.lastIndexOf("<details", i)).toBeGreaterThan(-1);
    expect(html.indexOf("Virement fait", i)).toBeGreaterThan(i);
  });

  it("mêmes formulaires (mêmes action et champs cachés) dans les deux rendus", async () => {
    for (const statut of ["due", "a_qualifier"]) {
      const eteint = formes(await rendre("super_admin", statut, false));
      const allume = formes(await rendre("super_admin", statut, true));
      expect(allume, statut).toEqual(eteint);
    }
  });

  it("DAS2 et PDF invisibles sans le droit « facturer »", async () => {
    const html = await rendre("secretaire", "due", true);
    expect(html).not.toMatch(/DAS2|\/export|\/autofacture/);
    expect(html).not.toContain("Marquer ce virement fait ?");
    expect(html).not.toContain("Ouvrir le RIB");
  });

  it("« Origine des ventes » et tout lien de challenge sont absents", async () => {
    const html = await rendre("super_admin", "due", true);
    expect(html).not.toMatch(/Origine des ventes|challenge|Prime du mois/i);
  });

  it("aucun bleu, aucune couleur en dur, aucun texte interdit", async () => {
    const html = await rendre("super_admin", "due", true);
    expect(html).not.toMatch(/blue-|sky-|indigo-|color-primary/i);
    expect(html).not.toMatch(/il vous reste|depuis 2023|Grenoble|Aucun gain garanti/i);
  });
});

describe("nouveau dessin (6-H8) : mêmes montants, mêmes gestes", () => {
  const D = "APPORTEUR_CONSOLE_DESSIN_ENABLED";
  afterEach(() => {
    delete process.env[D];
  });
  const montants = (html: string) =>
    [
      ...new Set(
        html
          .replace(/<[^>]+>/g, " | ")
          .replace(/&#x27;/g, "'")
          .replace(/[\u00a0\u202f]/g, " ")
          .match(/\d[\d ]*(,\d\d)? €/g) ?? [],
      ),
    ].sort();

  for (const statut of ["due", "a_qualifier", "reprise"]) {
    it(`statut ${statut} : montants et formulaires identiques`, async () => {
      const actuel = await rendre("super_admin", statut, true);
      process.env[D] = "true";
      const neuf = await rendre("super_admin", statut, true);
      expect(neuf).not.toBe(actuel);
      expect(montants(neuf)).toEqual(montants(actuel));
      expect(formes(neuf)).toEqual(formes(actuel));
    });
  }

  it("sans le droit « facturer » : ni formulaire ni export", async () => {
    process.env[D] = "true";
    const html = await rendre("secretaire", "due", true);
    expect(html).not.toContain("<form");
    expect(html).not.toMatch(/DAS2|\/export|\/autofacture/);
  });
});
