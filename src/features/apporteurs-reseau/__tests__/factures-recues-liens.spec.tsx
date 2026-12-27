/** Lot 4-F1 : quand une facture reçue s'ouvre, et d'où. Données et montants INVENTÉS. */
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ peutExporter: true }));
vi.mock("server-only", () => ({}));
vi.mock("next/navigation", () => ({ useParams: () => ({}), notFound: () => {} }));
vi.mock("@/app/apporteur/dossier/[id]/[jeton]/actions-deconnexion", () => ({
  seDeconnecterAction: async () => {},
}));
vi.mock("@/server/auth/garde-page", () => ({
  gardePage: async () => ({ autorise: true, role: "x" }),
}));
vi.mock("@/server/auth/habilitations", () => ({ peutEngager: () => h.peutExporter }));
vi.mock("../journal-autofactures", () => ({
  lireJournal: async () => ({
    trous: [],
    lignes: [
      {
        numero: "AXI-FRA-2027-0001",
        genre: "facture",
        emiseAt: new Date("2027-01-20T10:00:00Z"),
        factureRectifiee: null,
        denomination: "Entreprise A",
        siren: "000000000",
        regimeTva: "franchise_293b",
        numeroTva: null,
        totalHtCents: 7_000,
        totalTvaCents: 0,
        totalTtcCents: 7_000,
        origine: "facture_recue",
        viree: [],
        recue: {
          id: "piece-1",
          numero: "F-12",
          dateFacture: new Date("2027-01-10T12:00:00Z"),
          retiree: false,
        },
      },
    ],
  }),
}));

import Journal from "@/app/[locale]/(admin)/[adminPrefix]/apporteurs/commissions/journal/page";
import { VueMesCommissionsV10 } from "@/app/apporteur/dossier/[id]/[jeton]/_v10/VueMesCommissionsV10";
import { VueMesCommissions } from "@/app/apporteur/dossier/[id]/[jeton]/_vues/VueMesCommissions";
import type { ContexteEspace } from "@/app/apporteur/dossier/[id]/[jeton]/_vues/contexte";

import { assemblerEspaceCommissions } from "../espace-commissions-assemblage";

const ID = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";
const CONTEXTE: ContexteEspace = {
  mode: "apporteur",
  id: ID,
  jeton: "j",
  base: `/apporteur/dossier/${ID}/j`,
};

/** Une commission facturée, payée sur `numero` (autofacture, ou référence d'une facture reçue). */
const vue = (numero: string) =>
  assemblerEspaceCommissions({
    apporteurId: ID,
    regimeTva: "franchise_293b",
    maintenant: new Date("2027-01-25T09:00:00Z"),
    presentations: [],
    reservations: [],
    tronque: false,
    recues: new Map([
      [
        "AXI-FRA-2027-0001",
        {
          numero: "F-12",
          dateFacture: new Date("2027-01-10T12:00:00Z"),
          echeanceLe: new Date("2027-02-10T12:00:00Z"),
        },
      ],
    ]),
    commissions: [
      {
        id: "c1",
        presentationId: null,
        presentationApporteurId: null,
        parrainage: false,
        activite: "prime_challenge",
        palier: null,
        montantCents: 7_000,
        statut: "due",
        releveMois: null,
        autofactureNumero: numero,
        autofactureEmiseAt: new Date("2027-01-20T09:00:00Z"),
        avoirNumero: null,
        autofactureAttenteMotif: null,
        litigeDepuis: null,
        verseeAt: null,
        majAt: new Date("2027-01-20T09:00:00Z"),
      },
    ],
  });

beforeEach(() => {
  h.peutExporter = true;
  process.env.APPORTEUR_MES_COMMISSIONS_ENABLED = "true";
  process.env.APPORTEUR_ESPACE_V10_ENABLED = "true";
  // La ligne vient d'une prime : sans ce réglage, l'espace neuf ne la montre pas.
  process.env.APPORTEUR_CHALLENGES_ESPACE_ENABLED = "true";
});
afterEach(() => {
  delete process.env.APPORTEUR_MES_COMMISSIONS_ENABLED;
  delete process.env.APPORTEUR_ESPACE_V10_ENABLED;
  delete process.env.APPORTEUR_CHALLENGES_ESPACE_ENABLED;
});

describe.each([
  ["espace actuel", VueMesCommissions],
  ["espace neuf", VueMesCommissionsV10],
])("lien de téléchargement, %s", (_nom, Vue) => {
  const rendu = (numero: string) =>
    renderToStaticMarkup(
      <Vue
        dossier={{ id: ID, prenom: "Marie" }}
        contexte={CONTEXTE}
        vue={vue(numero)}
        releves={[]}
        sousContrat
      />,
    );

  it("autofacture : le lien existe ; facture reçue : aucun lien, ni ligne ni virement", () => {
    expect(rendu("AXI-APP-2027-0001")).toContain("/factures/AXI-APP-2027-0001");
    const recue = rendu("AXI-FRA-2027-0001");
    expect(recue).toContain("F-12");
    // Datée du 10/01, reçue le 11/01, acceptée le 20/01 : SA date et l'échéance fixée, sur la ligne aussi.
    expect(recue).toContain("facture n° F-12 du 10 janvier 2027");
    expect(recue).not.toContain("20 janvier 2027");
    expect(recue).toContain("10 février 2027");
    expect(recue).not.toContain("/factures/");
    expect(recue).not.toContain("↓");
  });
});

describe("journal : la facture reçue s'ouvre d'ici", () => {
  const rendu = async () =>
    renderToStaticMarkup(
      await Journal({
        params: Promise.resolve({ adminPrefix: "adm" }),
        searchParams: Promise.resolve({ du: "2027-01-01", au: "2027-01-31" }),
      }),
    );

  it("droit « facturer » : lien vers la pièce", async () => {
    expect(await rendu()).toContain(
      'href="/fr/adm/apporteurs/commissions/facture-recue?id=piece-1"',
    );
  });

  it("sans ce droit : le libellé seul", async () => {
    h.peutExporter = false;
    const html = await rendu();
    expect(html).toContain("Facture reçue n° F-12");
    expect(html).not.toContain("facture-recue?id=");
  });
});
