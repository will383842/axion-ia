/**
 * La fiche d'un apporteur porte e-mail, téléphone, adresse, IBAN et pièces d'identité.
 * Un compte `reader` est refusé ; un administrateur voit tout.
 * Les pièces purgées n'ont ni lien ni bouton « Ouvrir ».
 *
 * VRAIE page, VRAIE `gardePage`, session et lecture doublées.
 */

import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const d = vi.hoisted(() => ({
  session: null as unknown,
  statut: "a_verifier",
  ecarte: false,
  recue: false,
}));
vi.mock("@/server/crm-sync/reseau-apporteur", () => ({
  lireEcartes: async (ids: string[]) => new Set(d.ecarte ? ids : []),
}));
vi.mock("@/server/crm-sync/suivi-reseau", () => ({
  lireSuiviReseau: async () => (d.recue ? { etat: "synchronise", acquitteLe: new Date() } : null),
}));

vi.mock("@/auth", () => ({ auth: () => Promise.resolve(d.session) }));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`NEXT_REDIRECT ${url}`);
  },
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
  useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }),
}));
vi.mock("@/features/apporteurs-reseau/actions-apporteurs", () => ({
  jugerPieceAction: vi.fn(),
  decisionDossierAction: vi.fn(),
}));
vi.mock("@/components/admin/apporteurs/fiche/BlocsFiche", () => ({
  EnvoiLienDossier: () => null,
  ParrainEtNote: () => null,
}));
vi.mock("@/components/admin/apporteurs/fiche/DecisionDossier", () => ({
  DecisionDossier: () => null,
}));
// Nom comparé au registre (10/10) : relit le registre, hors du sujet de ce test.
vi.mock("@/components/admin/apporteurs/fiche/NomEtEntreprise", () => ({
  NomEtEntreprise: () => null,
  NomEtEntrepriseEnCours: () => null,
}));
vi.mock("@/components/admin/apporteurs/fiche/FinDeVieEtVigilance", () => ({
  CumulVigilance: () => null,
  FinDeVie: () => null,
  SoldeNegatifFiche: () => null,
}));
// Solde négatif (art. 12.4) : hors du sujet de ce test, simulé.
vi.mock("@/features/apporteurs-reseau/rendez-vous-calendly-de-la-fiche", () => ({
  lireRendezVousCalendlyDeLaFiche: async () => ({ etat: "sans_dossier" }),
}));
vi.mock("@/features/apporteurs-reseau/solde-negatif", () => ({
  lireSoldeNegatif: async () => null,
}));
vi.mock("@/features/apporteurs-reseau/siret-apporteur", () => ({ siretDe: async () => null }));
// Relevés mensuels (lot 4b'), lecture : hors du sujet de ce test, simulés.
vi.mock("@/features/apporteurs-reseau/releve-mensuel/statistiques", () => ({
  lireRelevesDeLApporteur: async () => [],
}));
vi.mock("@/components/admin/apporteurs/fiche/ChangerRegimeTva", () => ({
  ChangerRegimeTva: () => null,
}));
vi.mock("@/features/apporteurs-reseau/resiliation", () => ({
  lireResiliationEnCours: async () => null,
}));
// Retirer / supprimer (2026-10-07) : hors du sujet de ce test, simulés.
vi.mock("@/components/admin/apporteurs/fiche/BlocPageProvisoire", () => ({
  BlocPageProvisoire: () => <span>[[BlocPageProvisoire]]</span>,
}));
vi.mock("@/components/admin/apporteurs/fiche/RetraitDuReseau", () => ({
  RetraitDuReseau: () => null,
}));
// Avenant 2.8 (lot S3) : hors du sujet de ce test, simulés.
vi.mock("@/components/admin/apporteurs/fiche/BlocAvenant", () => ({
  BlocAvenant: () => null,
}));
vi.mock("@/features/apporteurs-reseau/avenant-page/proposition", () => ({
  lireAvenantPageConsole: async () => null,
}));
vi.mock("@/components/admin/apporteurs/fiche/BlocAvenantPage", () => ({
  BlocAvenantPage: () => null,
}));
vi.mock("@/features/apporteurs-reseau/avenant/console", () => ({
  lireAvenantPourLaConsole: async () => null,
}));
vi.mock("@/features/apporteurs-reseau/retrait", () => ({
  retraitDe: async () => null,
  etatSuppression: async () => null,
  refusSuppression: () => null,
}));
vi.mock("@/features/apporteurs-reseau/requetes-console", async () => {
  const fiche = {
    dossier: {
      id: "8a1c2f3e-1111-4222-8333-444455556666",
      statut: "a_verifier",
      prenom: "Camille",
      nom: "Durand",
      email: "camille.durand@exemple.test",
      telephone: "0611223344",
      siren: "123456789",
      denomination: "Durand Conseil",
      adresse: "12 rue des Lilas, 69003 Lyon",
      codeNaf: "7022Z",
      statutJuridique: "ei",
      regimeTva: "franchise",
      numeroTva: null,
      ibanMasque: "FR76 •••• •••• 1234",
      declarations: {},
      dernierMessage: null,
      signeParApporteurAt: null,
      signeParSocieteAt: null,
      pieces: [
        {
          id: "aaaaaaaa-1111-4222-8333-444455556666",
          type: "identite",
          statut: "conforme",
          motif: null,
          nomFichier: "cni.pdf",
          deposeeAt: new Date("2026-10-01T10:00:00Z"),
        },
        {
          id: "bbbbbbbb-1111-4222-8333-444455556666",
          type: "rib",
          statut: "deposee",
          motif: null,
          nomFichier: "rib.pdf",
          deposeeAt: new Date("2026-10-01T10:00:00Z"),
        },
      ],
    },
    piecesPurgeesIds: ["aaaaaaaa-1111-4222-8333-444455556666"],
    aContratApporteur: true,
    aContratSigne: false,
    submissionId: "99999999-1111-4222-8333-444455556666",
    creeAt: new Date("2026-09-30T08:05:00Z"),
    filleuls: [],
    parrainsPossibles: [],
    parrainId: null,
    noteInterne: null,
    entreprises: [],
    commissions: [],
    vigilance: { cumulCents: 0, seuilCents: 500000, piecesConformes: false, piecesEnAttente: 0 },
  };
  return {
    LIBELLE_STATUT_APPORTEUR: { a_verifier: "À vérifier" },
    lireFicheApporteur: () =>
      Promise.resolve({ ...fiche, dossier: { ...fiche.dossier, statut: d.statut } }),
    lirePiecesHistorique: () => Promise.resolve([]),
    lirePhotoCourante: () => Promise.resolve(null),
    lireChangementsRegimeTva: async () => [],
    lireHistoriqueEmailsApporteur: async () => [
      {
        id: "eeeeeeee-1111-4222-8333-444455556666",
        template: "apporteur-lien-espace",
        objet: "Votre espace apporteur",
        status: "sent",
        date: new Date("2026-10-02T09:30:00Z"),
        error: null,
      },
    ],
    lireHistoriqueEmailsApporteurDetail: async () => ({
      emails: [
        {
          id: "eeeeeeee-1111-4222-8333-444455556666",
          template: "apporteur-lien-espace",
          objet: "Votre espace apporteur",
          status: "sent",
          date: new Date("2026-10-02T09:30:00Z"),
          error: null,
        },
      ],
      tronque: false,
      adresses: [],
    }),
  };
});

// Suivi d'envoi du bloc « Contrat et documents » : lu au journal des e-mails, hors du sujet.
vi.mock("@/features/apporteurs-reseau/suivi-envoi-contrat", () => ({
  lireSuiviDemandePieces: async () => null,
  lireSuiviEnvoiContrat: async () => ({ envoiDossier: null, envoiEspace: null, relances: [] }),
}));

// Historique des changements d'adresse e-mail (lot 4) : lu en base, hors du sujet ; masques seulement.
vi.mock("@/features/apporteurs-reseau/changements-adresse-console", () => ({
  lireChangementsAdresse: async () => ({
    lignes: [
      {
        id: "c1",
        demandeeAt: new Date("2026-12-10T09:00:00Z"),
        confirmeeAt: new Date("2026-12-10T09:05:00Z"),
        origine: "espace",
        nomAdmin: null,
        ancienMasque: "c***@exemple.test",
        nouveauMasque: "d***@exemple.test",
        statut: "confirmee",
      },
    ],
    enAttente: null,
    panne: false,
  }),
}));

const lirePresentePar = vi.hoisted(() => vi.fn());
vi.mock("../presente-par", async (original) => ({
  ...(await original<typeof import("../presente-par")>()),
  lirePresentePar,
}));

import Page from "@/app/[locale]/(admin)/[adminPrefix]/apporteurs/[id]/page";

beforeEach(() => vi.clearAllMocks());

async function rendre(role: string): Promise<string> {
  d.session = { user: { id: "u1", role } };
  // Refonte lot 2 : la fiche est découpée en onglets (`?onglet=`) et seul l'onglet actif est lu.
  // Ces attentes portent sur le CONTENU de la fiche, pas sur l'onglet : on rend les six.
  let html = "";
  for (const onglet of ["dossier", "contrat", "activite", "echanges", "reseau", "fin"]) {
    const element = await Page({
      params: Promise.resolve({
        adminPrefix: "console",
        id: "8a1c2f3e-1111-4222-8333-444455556666",
      }),
      searchParams: Promise.resolve({ onglet }),
    });
    html += renderToStaticMarkup(element);
  }
  return html;
}

describe("fiche apporteur : données personnelles selon le rôle", () => {
  it("un administrateur voit e-mail, téléphone, adresse, IBAN masqué et pièces", async () => {
    const html = await rendre("admin");
    expect(html).toContain("camille.durand@exemple.test");
    expect(html).toContain("0611223344");
    expect(html).toContain("12 rue des Lilas");
    expect(html).toContain("FR76 •••• •••• 1234");
    expect(html).toContain("rib.pdf");
    expect(html).toContain("Contrat signé par l&#x27;apporteur");
  });

  it("un administrateur voit le bloc « Changements d'adresse » avec des adresses MASQUÉES", async () => {
    const html = await rendre("admin");
    expect(html).toContain("Changements d&#x27;adresse");
    expect(html).toContain("c***@exemple.test → d***@exemple.test");
    expect(html).toContain("10 décembre 2026");
  });

  it("un compte lecteur est refusé : ni nom, ni coordonnées, ni pièces, ni e-mails", async () => {
    const html = await rendre("reader");
    for (const interdit of [
      "Camille",
      "Durand",
      "camille.durand@exemple.test",
      "0611223344",
      "12 rue des Lilas",
      "FR76",
      "cni.pdf",
      "rib.pdf",
      "/pieces/",
      "/contrat?",
      "Changements d&#x27;adresse",
      "c***@exemple.test",
      "Historique des e-mails",
      "Votre espace apporteur",
    ])
      expect(html).not.toContain(interdit);
    expect(html).toContain("n&#x27;est pas ouverte à votre rôle");
  });

  it("une pièce purgée affiche « Fichier effacé après vérification », sans lien ni bouton Ouvrir", async () => {
    const html = await rendre("admin");
    expect(html).toContain("Fichier effacé après vérification");
    expect(html).not.toContain('aaaaaaaa-1111-4222-8333-444455556666"');
    // Une seule façon d'ouvrir une pièce : « Agrandir » (la visionneuse porte le lien). La pièce
    // effacée n'en a pas, et le bouton « Ouvrir » de la ligne n'existe plus.
    expect(html.match(/>Agrandir</g)).toHaveLength(1);
    expect(html).not.toContain(">Ouvrir<");
  });

  it("un administrateur voit l'historique des e-mails, la date d'entrée et le lien vers la fiche contact", async () => {
    const html = await rendre("admin");
    expect(html).toContain("Historique des e-mails (1)");
    expect(html).toContain("Votre espace apporteur");
    expect(html).toContain("2 oct. 2026, 11:30"); // Europe/Paris (UTC+2)
    expect(html).toContain("/fr/console/emails-envoyes/eeeeeeee-1111-4222-8333-444455556666");
    expect(html).toContain("Date d&#x27;entrée");
    expect(html).toContain("/fr/console/contacts/messages/99999999-1111-4222-8333-444455556666");
  });
});

describe("« Présenté par » : la fiche est fermée au lecteur et au rédacteur", () => {
  beforeEach(() => {
    lirePresentePar.mockImplementation(async (_id: string, voitNoms: boolean) =>
      voitNoms
        ? {
            etat: "connu",
            presentateur: { id: "p1", nom: "Alice Exemple" },
            source: "lien personnel suivi",
            ecarte: false,
          }
        : null,
    );
  });

  it("un administrateur voit la carte", async () => {
    expect(await rendre("admin")).toContain("Alice Exemple");
  });

  it.each(["reader", "editor"])("%s : aucun nom", async (role) => {
    expect(await rendre(role)).not.toContain("Alice Exemple");
    expect(lirePresentePar).not.toHaveBeenCalled();
  });
});

describe("demande d'effacement : le bandeau", () => {
  it("contrat en cours et demande : affiché ; « Suspendu au CRM » seulement s'il l'a reçu", async () => {
    d.statut = "signe";
    expect(await rendre("admin")).not.toContain("effacement en cours");
    d.ecarte = true;
    const sans = await rendre("admin");
    expect(sans).toContain("Demande d&#x27;effacement en cours");
    expect(sans).not.toContain("Suspendu au CRM");
    d.recue = true;
    expect(await rendre("admin")).toContain("Suspendu au CRM");
    d.statut = "a_verifier";
    d.ecarte = false;
    d.recue = false;
  });
});
