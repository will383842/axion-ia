// L'accueil « Que voulez-vous faire ? » (menu simplifié, interrupteur des fiches ALLUMÉ) : « À faire maintenant »
// seulement s'il y a quelque chose, les quatre actions, « Où en sont mes entreprises ». Éteint : l'accueil d'avant, à l'identique. Montage de
// `l-accueil-montre-encart-et-annonce.spec.tsx`. Données FICTIVES.
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const ID = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";

const h = vi.hoisted(() => ({
  virements: [] as Array<{
    numero: string;
    echeanceLe: Date;
    montants: { htCents: number; tvaCents: number | null; ttcCents: number } | null;
  }>,
  declarations: [] as Array<Record<string, unknown>>,
  rendezVous: null as { denomination: string; le: Date } | null,
  verseCentsPeriode: 0,
  encart: null as Record<string, unknown> | null,
  annonce: null as Record<string, unknown> | null,
  avenant: null as { statut: string } | null,
  iban: true,
  vigilance: false,
  provisoire: false,
  surLeSite: false,
}));
vi.mock("@/lib/prisma", () => ({
  prisma: { apporteurAvenant: { findFirst: vi.fn(async () => h.avenant) } },
}));

vi.mock("server-only", () => ({}));
vi.mock("@/features/apporteurs-reseau/page-equipe-lecture", () => ({
  pageEquipeDemandable: async () => false,
}));
vi.mock("@/features/apporteurs-reseau/page-provisoire-espace", () => ({
  pageProvisoireEnLigne: async () => h.provisoire,
  surLeSiteProposable: async () => h.surLeSite,
}));
vi.mock("@/features/apporteurs-reseau/resiliation", () => ({
  lireResiliationEnCours: async () => null,
}));
vi.mock("next/navigation", () => ({
  useParams: () => ({}),
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
}));
vi.mock("@/features/apporteurs-reseau/donnees", () => ({
  lireDossierParLien: vi.fn(async () => ({
    id: "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b",
    prenom: "Marie",
    nom: "Dupont",
    restreint: false,
    statut: "signe",
    aContratSigne: true,
    ibanSaisi: h.iban,
    pieces: [],
  })),
  vigilanceDemandeeA: vi.fn(async () => h.vigilance),
}));
vi.mock("@/features/apporteurs-reseau/declaration-entreprise", () => ({
  lireDeclarationsDe: vi.fn(async () => h.declarations),
}));
vi.mock("@/features/apporteurs-reseau/contrat-pdf", () => ({
  empreinte: () => "",
  texteDuContrat: () => "",
}));
vi.mock("@/features/apporteurs-reseau/signature", async () => {
  const regles = await import("@/features/apporteurs-reseau/signature-regles");
  return {
    etatDeLaPage: regles.etatDeLaPage,
    libelleMotif: regles.libelleMotif,
    manquesDuDossier: regles.manquesDuDossier,
    valeursDuContrat: regles.valeursDuContrat,
  };
});
// Les deux lectures du challenge : chacune sa vue, deux challenges DIFFÉRENTS.
vi.mock("@/features/apporteurs-reseau/challenge-donnees", () => ({
  lireEncartChallenge: vi.fn(async () => h.encart),
  lireAnnonceChallenge: vi.fn(async () => h.annonce),
}));
// Interrupteur « Mes commissions » allumé : l'état de compte est lu, la vue peut être vide.
vi.mock("@/features/apporteurs-reseau/interrupteur-mes-commissions", () => ({
  mesCommissionsActive: () => true,
}));
vi.mock("@/features/apporteurs-reseau/espace-commissions", () => ({
  lireEspaceCommissions: vi.fn(async () => ({
    entreprises: [],
    horsEntreprise: [],
    virements: h.virements,
    pieces: [],
    tronque: false,
  })),
}));
vi.mock("@/features/apporteurs-reseau/stats-espace-lecture", () => ({
  lireStatsEspace: vi.fn(async () => ({
    periode: 12,
    mois: [
      { cle: "2026-06", libelle: "juin", verseCents: 0, declarees: 0 },
      { cle: "2026-07", libelle: "juil.", verseCents: 0, declarees: 0 },
      { cle: "2026-08", libelle: "août", verseCents: 0, declarees: 0 },
      { cle: "2026-09", libelle: "sept.", verseCents: 0, declarees: 0 },
      { cle: "2026-10", libelle: "oct.", verseCents: 0, declarees: 0 },
      { cle: "2026-11", libelle: "nov.", verseCents: 0, declarees: 0 },
    ],
    entonnoir: { declarees: 0, validees: 0, reglees: 0, versees: 0 },
    parType: [],
    verseCentsPeriode: h.verseCentsPeriode,
    maxVerseCents: h.verseCentsPeriode,
    maxDeclarees: 0,
    tronque: false,
    vide: true,
  })),
}));
vi.mock("./actions-deconnexion", () => ({ seDeconnecterAction: async () => {} }));
vi.mock("./DepotPiece", () => ({ DepotPiece: () => null }));
vi.mock("./DossierEnLigne", () => ({ DossierEnLigne: () => null }));
vi.mock("./ContratLisible", () => ({ ContratLisible: () => null }));

import Page from "./page";
import { TEXTES } from "./textes";

const rendre = async (): Promise<string> =>
  renderToStaticMarkup(await Page({ params: Promise.resolve({ id: ID, jeton: "jeton-valide" }) }));

const texte = (x: string) =>
  x
    .replace(/<[^>]+>/g, " ")
    .replace(/&#x27;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/\s+/g, " ");

beforeEach(() => {
  vi.clearAllMocks();
  h.virements = [];
  h.declarations = [];
  h.rendezVous = null;
  h.encart = null;
  h.annonce = null;
  h.avenant = null;
  h.iban = true;
  h.vigilance = false;
  h.provisoire = false;
  h.surLeSite = false;
  delete process.env.APPORTEUR_CHALLENGES_ESPACE_ENABLED;
  delete process.env.APPORTEUR_KIT_RESEAUX_ENABLED;
  process.env.APPORTEUR_SUPPORTS_FICHES_ENABLED = "true";
  process.env.APPORTEUR_CARTE_VISITE_ENABLED = "true";
});

const DECLARATION = {
  id: "d1",
  denomination: "Boulangerie Test",
  etat: "en_cours",
};

describe("accueil simplifié (fiches allumées)", () => {
  it("page provisoire en ligne : « Retirer ma page du site » dans « Ma page web », vers la confirmation", async () => {
    h.provisoire = true;
    const html = await rendre();
    expect(texte(html)).toContain("Retirer ma page du site");
    expect(html).toContain('href="/apporteur/dossier/' + ID + '/jeton-valide/ma-page/retirer"');
  });

  it("accord proposable (interrupteur allumé, pas d'accord) : l'encart « Votre page sur le site » mène à l'écran", async () => {
    h.surLeSite = true;
    const html = await rendre();
    expect(texte(html)).toContain("Votre page sur le site");
    expect(html).toContain('href="/apporteur/dossier/' + ID + '/jeton-valide/ma-page/sur-le-site"');
    expect(texte(html)).not.toMatch(/apporteur/i);
  });

  it("l'encart « Votre page sur le site » vient juste après « À faire maintenant » et avant « Que voulez-vous faire ? »", async () => {
    h.surLeSite = true;
    h.vigilance = true;
    const html = await rendre();
    const urgent = html.indexOf("data-a-faire");
    const encart = html.indexOf('data-encart="sur-le-site"');
    const actions = html.indexOf('id="que-faire"');
    expect(urgent).toBeGreaterThan(-1);
    expect(encart).toBeGreaterThan(urgent);
    expect(encart).toBeLessThan(actions);
    // Un seul encart, et plus dans « Ma page web » en bas de l'accueil.
    expect(html.split('data-encart="sur-le-site"')).toHaveLength(2);
  });

  it("accord non proposable : aucun encart, l'accueil d'avant", async () => {
    const html = await rendre();
    expect(html).not.toContain("ma-page/sur-le-site");
    expect(texte(html)).not.toContain("Votre page sur le site");
  });

  it("aucune page provisoire en ligne : aucun lien de retrait sur l'accueil", async () => {
    const html = await rendre();
    expect(texte(html)).not.toContain("Retirer ma page du site");
  });

  it("les quatre actions, dans l'ordre", async () => {
    const html = await rendre();
    const t = texte(html);
    expect(t).toContain("Que voulez-vous faire ?");
    expect(t).toContain("Déclarer une entreprise");
    expect(t).toContain("Remettre une fiche à un client");
    expect(t).toContain("Commander mes cartes et fiches");
    expect(t).toContain("Voir mes commissions");
    expect(t).toContain("Aucun virement prévu pour le moment.");
    expect(t).toContain("Aucune entreprise déclarée pour le moment.");
    expect(t).not.toContain("Votre premier jour");
    expect(html).toContain('href="/apporteur/dossier/' + ID + '/jeton-valide/supports#remettre"');
    expect(html).toContain('href="/apporteur/dossier/' + ID + '/jeton-valide/supports#imprimer"');
    expect(html).toContain('href="/apporteur/dossier/' + ID + '/jeton-valide/mes-commissions"');
    expect(html).toContain("/entreprises#declarer");
    expect(texte(/<main[\s\S]*<\/main>/.exec(html)?.[0] ?? "")).not.toContain("!");
    // Rien de rien à faire : pas de bloc « À faire maintenant ».
    expect(html).not.toContain("data-a-faire");
    // Les anciens blocs ont disparu de l'accueil.
    expect(t).not.toContain("Versé ces 6 derniers mois");
    expect(t).not.toContain("Dernières nouvelles");
  });

  it("Pour démarrer : trois cartes 1-2-3, un bouton chacune, page d'abord", async () => {
    process.env.APPORTEUR_KIT_RESEAUX_ENABLED = "true";
    const html = await rendre();
    const t = texte(html);
    expect(html).toContain("data-pour-demarrer");
    expect(t).toContain("Créer ma page web");
    expect(t).toContain("Récupérer mes visuels");
    expect(t).toContain("Mes cartes et fiches");
    expect(t).toContain("Après la page");
    expect(t).toContain("Faites d'abord votre page web");
    expect(html).toContain('href="/apporteur/dossier/' + ID + '/jeton-valide/ma-page"');
    // Étapes 2 et 3 grisées : sans lien tant que la page n'est pas faite.
    expect(html).not.toContain(
      'href="/apporteur/dossier/' + ID + '/jeton-valide/supports/kit-reseaux"',
    );
  });

  it("une entreprise déclarée : plus de premier jour, l'entreprise est listée", async () => {
    h.declarations = [DECLARATION];
    const html = await rendre();
    expect(texte(html)).toContain("Boulangerie Test");
    expect(texte(html)).toContain("Voir toutes mes entreprises");
  });

  it("« À faire maintenant » : trois lignes au plus, avenant d'abord", async () => {
    h.avenant = { statut: "propose" };
    h.vigilance = true;
    h.iban = false;
    const html = await rendre();
    const t = texte(html);
    expect(html).toContain("data-a-faire");
    expect(t).toContain("Un avenant à votre contrat attend votre accord");
    expect(t).toContain("Déposez vos attestations de vigilance");
    expect(t).toContain("Ajoutez votre compte bancaire pour recevoir vos virements");
    expect(html.indexOf("avenant à votre")).toBeLessThan(html.indexOf("attestations de vigilance"));
    expect(html).toContain('href="/apporteur/dossier/' + ID + '/jeton-valide/avenant"');
    expect(html).toContain('href="#depot"');
  });

  it("un avenant déjà traité n'apparaît pas", async () => {
    h.avenant = { statut: "accepte" };
    const html = await rendre();
    expect(texte(html)).not.toContain("avenant");
  });

  it("accueil d'avant (interrupteur éteint) : l'encart vient après les alertes et avant « Une entreprise à nous présenter ? »", async () => {
    delete process.env.APPORTEUR_SUPPORTS_FICHES_ENABLED;
    h.surLeSite = true;
    h.vigilance = true;
    const html = await rendre();
    const encart = html.indexOf('data-encart="sur-le-site"');
    const alerte = html.indexOf(TEXTES.signeLigneVigilance);
    const heros = html.indexOf("Une entreprise à nous présenter ?");
    expect(encart).toBeGreaterThan(-1);
    expect(heros).toBeGreaterThan(-1);
    expect(alerte).toBeGreaterThan(-1);
    expect(encart).toBeGreaterThan(alerte);
    expect(encart).toBeLessThan(heros);
    expect(html.split('data-encart="sur-le-site"')).toHaveLength(2);
  });

  it("accueil d'avant : accord non proposable, aucun encart", async () => {
    delete process.env.APPORTEUR_SUPPORTS_FICHES_ENABLED;
    expect(await rendre()).not.toContain('data-encart="sur-le-site"');
  });

  it("interrupteur éteint : l'accueil d'avant (vignettes, « Dernières nouvelles »)", async () => {
    delete process.env.APPORTEUR_SUPPORTS_FICHES_ENABLED;
    const t = texte(await rendre());
    expect(t).toContain("Dernières nouvelles");
    expect(t).toContain("Une entreprise à nous présenter ?");
    expect(t).not.toContain("Que voulez-vous faire ?");
  });
});
