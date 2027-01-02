// Lot C des corrections de l'espace : la carte « La Journée IA » de la grille (I4), ce qui manque quand aucune date
// de versement n'est promise (I4), les mêmes somme et date sur les trois vues, et l'état des factures (C8).
// Montants inventés ou lus du calcul.
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("../../actions-deconnexion", () => ({
  seDeconnecterAction: Object.assign(
    vi.fn(async () => {}),
    { $$FORM_ACTION: () => ({ action: "/__se-deconnecter" }) },
  ),
}));

import {
  assemblerEspaceCommissions,
  type CommissionLue,
  type PresentationLue,
} from "@/features/apporteurs-reseau/espace-commissions-assemblage";
import { calculerReleve } from "@/features/apporteurs-reseau/releve-mensuel/calcul";
import {
  commission as ligneReleve,
  piece,
} from "@/features/apporteurs-reseau/releve-mensuel/__tests__/fixtures";

import type { ContexteEspace } from "../../_vues/contexte";
import { prochainVersement } from "../commissions/prochain-versement";
import { VueFacturesV10 } from "../VueFacturesV10";
import { VueGrilleV10 } from "../VueGrilleV10";
import { VueMesCommissionsV10 } from "../VueMesCommissionsV10";
import { ID, JETON } from "./commissions-jeux";

const BASE = `/apporteur/dossier/${ID}/${JETON}`;
const CONTEXTE: ContexteEspace = { mode: "apporteur", id: ID, jeton: JETON, base: BASE };
const DOSSIER = { id: ID, prenom: "Marie" };
const MAINTENANT = new Date("2026-11-02T09:00:00Z");
const texte = (h: string) =>
  h
    .replace(/<[^>]+>/g, " ")
    .replace(/&#x27;/g, "'")
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ");

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(MAINTENANT);
  process.env.APPORTEUR_ESPACE_V10_ENABLED = "true";
});
afterEach(() => {
  vi.useRealTimers();
  delete process.env.APPORTEUR_ESPACE_V10_ENABLED;
});

describe("la grille : la carte « La Journée IA »", () => {
  type Journee = Parameters<typeof VueGrilleV10>[0]["journeeIa"];
  const grille = (journeeIa: Journee, sousContrat = true) =>
    renderToStaticMarkup(
      <VueGrilleV10
        dossier={{ id: ID, prenom: "Marie", articleProduitsNouveaux: "annexe 1, A1.7" }}
        contexte={CONTEXTE}
        sousContrat={sousContrat}
        journeeIa={journeeIa}
      />,
    );
  const carte = (h: string) => /<section data-journee-ia[\s\S]*?<\/section>/.exec(h)![0];

  it.each([true, false])("en premier, avec le montant reçu (sous contrat : %s)", (sc) => {
    const h = grille({ cents: 12_345, parAvenant: false }, sc);
    expect(texte(carte(h))).toContain("La Journée IA 123,45 € HT");
    expect(h.indexOf("data-journee-ia")).toBeLessThan(h.indexOf('id="par-prestation"'));
    if (sc) expect(h.indexOf("data-journee-ia")).toBeLessThan(h.indexOf('data-fond="safran"'));
  });

  it("par avenant : à partir de quand", () => {
    expect(texte(carte(grille({ cents: 100, parAvenant: true })))).toContain("avenant");
  });

  it.each([null, "hors_grille" as const, undefined])(
    "%s : aucun montant, « voir votre contrat »",
    (j) => {
      const c = carte(grille(j));
      expect(texte(c)).not.toContain("€");
      expect(texte(c).toLowerCase()).toContain("voir votre contrat");
      expect(c).toContain(`href="${BASE}/documents"`);
    },
  );

  it("plus aucun renvoi à un article", () => {
    for (const j of [null, "hors_grille" as const, { cents: 100, parAvenant: false }])
      expect(texte(grille(j))).not.toMatch(/article A1|A1\.\d|n'est pas dans cette grille/);
  });

  it("le montant n'est pas écrit dans le code de l'écran", () => {
    const src = readFileSync(join(__dirname, "..", "VueGrilleV10.tsx"), "utf8");
    expect(src).not.toMatch(/50[ _]?000|\b500\b/);
  });
});

const pres = (n: number): PresentationLue => ({
  id: `p${n}`,
  denomination: `ENTREPRISE FICTIVE ${n}`,
  recueAt: new Date("2026-09-10T08:00:00Z"),
  statut: "confirmee",
  contactEnvoyeAt: new Date("2026-09-10T10:00:00Z"),
  protegeeJusquAt: new Date("2027-04-01T00:00:00Z"),
});
const com = (o: Partial<CommissionLue> = {}): CommissionLue => ({
  id: "c1",
  presentationId: "p1",
  presentationApporteurId: ID,
  parrainage: false,
  activite: "formation",
  palier: null,
  montantCents: 10_000,
  statut: "due",
  releveMois: null,
  autofactureNumero: null,
  autofactureEmiseAt: null,
  avoirNumero: null,
  autofactureAttenteMotif: null,
  litigeDepuis: null,
  verseeAt: null,
  majAt: new Date("2026-10-15T10:00:00Z"),
  regleAppliquee: null,
  ...o,
});
const vueDe = (commissions: CommissionLue[], o: Record<string, unknown> = {}) =>
  assemblerEspaceCommissions({
    apporteurId: ID,
    regimeTva: "assujetti",
    maintenant: MAINTENANT,
    presentations: [pres(1)],
    reservations: [],
    commissions,
    tronque: false,
    ...o,
  });
const ecran = (vue: ReturnType<typeof vueDe>) =>
  renderToStaticMarkup(
    <VueMesCommissionsV10
      dossier={DOSSIER}
      contexte={CONTEXTE}
      vue={vue}
      releves={[]}
      sousContrat
    />,
  );
const manque = (h: string) =>
  [...h.matchAll(/data-sans-date=""[^>]*>([^<]*)</g)].map((m) => m[1]!.replace(/&#x27;/g, "'"));

describe("aucune date promise : ce qui manque, en mots simples", () => {
  const P = "Pas encore de date de versement : ";

  it.each([
    ["due", {}, "votre facture est en préparation."],
    ["à qualifier", { statut: "a_qualifier" as const }, "votre facture est en préparation."],
    ["pièce", { statut: "en_attente_vigilance" as const }, "une pièce manque."],
    [
      "paiement rejeté",
      { litigeDepuis: new Date("2026-10-20"), rejetBancaire: true },
      "le client n'a pas encore payé.",
    ],
  ])("%s", (_nom, o, suite) => {
    expect(manque(ecran(vueDe([com(o)])))).toEqual([P + suite]);
  });

  it("facture émise, versée, ou virements en examen : rien de plus", () => {
    const facturee = com({
      autofactureNumero: "AXI-APP-2026-0001",
      autofactureEmiseAt: new Date("2026-10-15T10:00:00Z"),
    });
    expect(manque(ecran(vueDe([facturee])))).toEqual([]);
    expect(
      manque(ecran(vueDe([com({ statut: "versee", verseeAt: new Date("2026-10-20") })]))),
    ).toEqual([]);
    expect(manque(ecran(vueDe([com()], { examenIllisible: true })))).toEqual([]);
  });

  it("jamais une date à côté", () => {
    const h = ecran(vueDe([com()]));
    const ligne = /data-sans-date=""[^>]*>[^<]*</.exec(h)![0];
    expect(ligne.slice(ligne.indexOf(">"))).not.toMatch(/\d/);
  });
});

describe("mêmes somme et date à l'accueil, aux commissions et sur le relevé", () => {
  it("le prochain versement porte le montant et l'échéance du relevé", () => {
    const NUMERO = "AXI-APP-2026-0001";
    const emise = new Date("2026-10-15T10:00:00Z");
    const paye = new Date("2026-10-14T10:00:00Z");
    const vue = vueDe([com({ autofactureNumero: NUMERO, autofactureEmiseAt: emise })], {
      paiementsIntegraux: new Map([[NUMERO, paye]]),
    });
    const { contenu } = calculerReleve({
      periode: "2026-10",
      preparationAt: MAINTENANT,
      commissions: [
        ligneReleve({
          autofactureNumero: NUMERO,
          autofactureEmiseAt: emise,
          encaissementIntegralAt: paye,
        }),
      ],
      pieces: [piece({ numero: NUMERO })],
    });
    const ligne = contenu.facturees.lignes[0]!;
    expect(ligne.statut).toEqual({ code: "facturee", echeanceLe: "2026-11-13" });
    // `prochainVersement` est la fonction que lisent l'accueil ET « Mes commissions ».
    const prochain = prochainVersement(vue, MAINTENANT)!;
    expect(prochain.htCents).toBe(ligne.montantHtCents);
    expect(prochain.quand).toContain("13 novembre 2026");
    expect(texte(ecran(vue))).toContain("13 novembre 2026");
  });
});

describe("factures : l'état de chaque facture", () => {
  const vue = vueDe([
    com({
      autofactureNumero: "AXI-APP-2026-0001",
      autofactureEmiseAt: new Date("2026-10-15T10:00:00Z"),
    }),
    com({
      id: "c2",
      statut: "versee",
      verseeAt: new Date("2026-10-20"),
      autofactureNumero: "AXI-APP-2026-0002",
      autofactureEmiseAt: new Date("2026-10-16T10:00:00Z"),
    }),
  ]);
  const page = (etats?: Map<string, "payee" | "a_venir">) =>
    renderToStaticMarkup(
      <VueFacturesV10
        dossier={DOSSIER}
        contexte={CONTEXTE}
        vue={vue}
        releves={[]}
        montants={new Map()}
        {...(etats ? { etats } : {})}
      />,
    );
  const etatsMontres = (h: string) =>
    Object.fromEntries(
      [...h.matchAll(/data-etat-facture="([^"]+)"[^>]*>([^<]*)</g)].map((m) => [m[1], m[2]]),
    );

  it("« Payée » ou « À venir », sur la bonne facture", () => {
    const h = page(
      new Map([
        ["AXI-APP-2026-0001", "a_venir"],
        ["AXI-APP-2026-0002", "payee"],
      ]),
    );
    expect(etatsMontres(h)).toEqual({
      "AXI-APP-2026-0001": "À venir",
      "AXI-APP-2026-0002": "Payée",
    });
  });

  it("état inconnu : rien, jamais un état par défaut", () => {
    expect(etatsMontres(page())).toEqual({});
    expect(etatsMontres(page(new Map()))).toEqual({});
  });
});
