/**
 * Console V10, lot DS-22 : la fiche d'un apporteur, aiguillage de l'en-tête et de l'onglet Activité.
 *
 * VRAIE page, composants porteurs de boutons remplacés par des marqueurs `[[Nom]]`.
 *  - Interrupteur éteint : le HTML de la page est IDENTIQUE, au caractère près, à celui de `main`
 *    (fixtures `fixtures/hors-v10/*.html.txt`, écrites depuis la page de `main` avant la première
 *    ligne d'aiguillage ; `ECRIRE_BASE=1` les réécrit, à ne faire que depuis `main`).
 *  - Interrupteur allumé : les huit onglets de la maquette v5 (IMP-19), même action principale par statut,
 *    Connexions et Fin de contrat sont rendus à l'identique, l'Activité garde ses entreprises et ses commissions.
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const d = vi.hoisted(() => ({
  statut: "dossier_en_cours",
  retrait: null as Date | null,
  role: "admin",
  historique: [] as unknown[],
  reprises: [] as Array<{
    statut: string;
    montantCents: number;
    activite: string;
    verseeAt: Date;
    releveMois: string;
  }>,
  lireConnexions: vi.fn(),
  resumeConnexions: vi.fn(),
}));

vi.mock("@/auth", () => ({
  auth: () => Promise.resolve({ user: { id: "u1", role: d.role } }),
}));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`NEXT_REDIRECT ${url}`);
  },
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
  useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }),
}));
vi.mock("next/link", () => ({
  default: ({
    href,
    className,
    children,
  }: {
    href: string;
    className?: string;
    children: React.ReactNode;
  }) => (
    <a href={href} className={className}>
      {children}
    </a>
  ),
}));

// Lot DS-24 : composant serveur ASYNCHRONE (lit la base) ; `renderToStaticMarkup` ne sait pas
// suspendre. Il rend `null` interrupteur éteint, et le tiroir est couvert par
// `fiche/__tests__/tiroir-pourquoi-montant.spec.tsx` : ici on le remplace par `null`.
vi.mock("@/components/admin/apporteurs/v10/fiche/PourquoiMontantDeLaCommission", () => ({
  PourquoiMontantDeLaCommission: () => null,
}));
vi.mock("@/components/admin/apporteurs/fiche/BlocsFiche", () => ({
  EnvoiLienDossier: () => <span>[[EnvoiLienDossier]]</span>,
  ParrainEtNote: () => <span>[[ParrainEtNote]]</span>,
}));
vi.mock("@/components/admin/apporteurs/fiche/BlocPageProvisoire", () => ({
  BlocPageProvisoire: () => <span>[[BlocPageProvisoire]]</span>,
}));
vi.mock("@/components/admin/apporteurs/fiche/ChangerRegimeTva", () => ({
  ChangerRegimeTva: () => <span>[[ChangerRegimeTva]]</span>,
}));
vi.mock("@/components/admin/apporteurs/fiche/BlocPageEquipe", () => ({
  BlocPageEquipe: () => <span>[[BlocPageEquipe]]</span>,
}));
vi.mock("@/components/admin/apporteurs/fiche/PhotoApporteur", () => ({
  PhotoApporteur: () => <span>[[PhotoApporteur]]</span>,
}));
vi.mock("@/components/admin/apporteurs/fiche/BlocRendezVousCalendly", () => ({
  BlocRendezVousCalendly: () => <span>[[BlocRendezVousCalendly]]</span>,
}));
vi.mock("@/components/admin/apporteurs/fiche/HistoriqueEmails", () => ({
  HistoriqueEmails: () => <span>[[HistoriqueEmails]]</span>,
}));
vi.mock("@/components/admin/apporteurs/fiche/RelevesMensuels", () => ({
  RelevesMensuels: () => <span>[[RelevesMensuels]]</span>,
}));
vi.mock("@/components/admin/apporteurs/fiche/CorrigerNom", () => ({
  CorrigerNom: () => <span>[[CorrigerNom]]</span>,
}));
// Le vrai `BlocDecision` est un fournisseur : son marqueur ouvre et ferme, pour vérifier D1.
vi.mock("@/components/admin/apporteurs/fiche/BlocDecision", () => ({
  BlocDecision: ({ children }: { children?: React.ReactNode }) => (
    <div data-bloc-decision="">{children}</div>
  ),
}));
vi.mock("@/components/admin/apporteurs/fiche/DecisionDossier", () => ({
  DecisionDossier: () => <span>[[DecisionDossier]]</span>,
}));
vi.mock("@/components/admin/apporteurs/fiche/NomEtEntreprise", () => ({
  NomEtEntreprise: () => <span>[[NomEtEntreprise]]</span>,
  NomEtEntrepriseEnCours: () => <span>[[NomEtEntrepriseEnCours]]</span>,
}));
vi.mock("@/components/admin/apporteurs/fiche/NomRegistre", () => ({
  NomRegistre: () => <span>[[NomRegistre]]</span>,
  NomRegistreEnCours: () => <span>[[NomRegistreEnCours]]</span>,
}));
vi.mock("@/components/admin/apporteurs/fiche/MessagesRecus", () => ({
  MessagesRecus: () => <span>[[MessagesRecus]]</span>,
}));
vi.mock("@/components/admin/apporteurs/fiche/LienArchive", () => ({
  LienArchive: () => <span>[[LienArchive]]</span>,
}));
vi.mock("@/components/admin/apporteurs/fiche/BlocAvenant", () => ({
  BlocAvenant: () => <span>[[BlocAvenant]]</span>,
}));
vi.mock("@/components/admin/apporteurs/fiche/RetraitDuReseau", () => ({
  RetraitDuReseau: ({ resiliationHref }: { resiliationHref?: string | null }) => (
    <span>{`[[RetraitDuReseau resiliationHref=${resiliationHref ?? "null"}]]`}</span>
  ),
}));
vi.mock("@/components/admin/apporteurs/fiche/FinDeVieEtVigilance", () => ({
  CumulVigilance: () => <span>[[CumulVigilance]]</span>,
  FinDeVie: () => <span>[[FinDeVie]]</span>,
  SoldeNegatifFiche: () => <span>[[SoldeNegatifFiche]]</span>,
}));
vi.mock("@/components/admin/apporteurs/fiche/PiecesVerification", () => ({
  PiecesVerification: ({
    peutJuger,
    peutDeposer,
  }: {
    peutJuger?: boolean;
    peutDeposer?: boolean;
  }) => <span>{`[[PiecesVerification juger=${peutJuger} deposer=${peutDeposer}]]`}</span>,
}));
vi.mock("@/components/admin/apporteurs/fiche/HistoriquePieces", () => ({
  HistoriquePieces: () => <span>[[HistoriquePieces]]</span>,
}));
vi.mock("@/components/admin/apporteurs/fiche/EtatKbis", () => ({
  EtatKbis: () => <span>[[EtatKbis]]</span>,
}));

vi.mock("@/features/apporteurs-reseau/journal-connexions-lecture", () => ({
  lireConnexions: (...a: unknown[]) => d.lireConnexions(...a),
  resumeConnexions: (...a: unknown[]) => d.resumeConnexions(...a),
}));
vi.mock("@/components/admin/apporteurs/fiche/ConnexionsEspace", () => ({
  ConnexionsEspace: () => <span>[[ConnexionsEspace]]</span>,
}));
vi.mock("@/components/admin/apporteurs/fiche/DerniereConnexion", () => ({
  DerniereConnexion: () => <span>[[DerniereConnexion]]</span>,
}));
vi.mock("@/features/apporteurs-reseau/page-equipe-console", () => ({
  lirePageEquipeDeLApporteur: async () => ({}),
}));
vi.mock("@/features/apporteurs-reseau/rendez-vous-calendly-de-la-fiche", () => ({
  lireRendezVousCalendlyDeLaFiche: async () => ({ etat: "sans_dossier" }),
}));
vi.mock("@/features/apporteurs-reseau/solde-negatif", () => ({
  lireSoldeNegatif: async () => ({ solde: 1 }),
}));
vi.mock("@/features/apporteurs-reseau/siret-apporteur", () => ({ siretDe: async () => null }));
vi.mock("@/features/apporteurs-reseau/releve-mensuel/statistiques", () => ({
  lireRelevesDeLApporteur: async () => [],
}));
vi.mock("@/features/apporteurs-reseau/resiliation", () => ({
  lireResiliationEnCours: async () => null,
}));
vi.mock("@/features/apporteurs-reseau/messages-recus", () => ({
  lireMessagesRecus: async () => [],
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
vi.mock("@/features/apporteurs-reseau/reservation-presentation", () => ({
  lireReservations: async () => new Map(),
  suitLaRegleRendezVous: () => false,
}));
vi.mock("@/features/apporteurs-reseau/retrait", () => ({
  retraitDe: async () => d.retrait,
  etatSuppression: async () => null,
  refusSuppression: () => null,
  argentEnJeu: async () => false,
}));
vi.mock("@/features/apporteurs-reseau/verification", () => ({
  preparerDemandePieces: async () => null,
}));
vi.mock("@/features/apporteurs-reseau/suivi-envoi-contrat", () => ({
  lireSuiviDemandePieces: async () => null,
  lireSuiviEnvoiContrat: async () => ({ envoiDossier: null, envoiEspace: null, relances: [] }),
}));
vi.mock("@/features/apporteurs-reseau/requetes-console", () => ({
  LIBELLE_STATUT_APPORTEUR: {
    dossier_en_cours: "Dossier en cours",
    a_verifier: "À vérifier",
    a_completer: "À compléter",
    signe: "Signé",
    refuse: "Refusé",
    resilie: "Terminé",
  },
  // Les totaux viennent de la vraie fonction, comme dans la lecture servie.
  lireFicheApporteur: async () => {
    const f = ficheDe(d.statut);
    const commissions = [...f.commissions, ...d.reprises];
    return { ...f, commissions, ...totauxCommissions(commissions) };
  },
  lirePiecesHistorique: async () => d.historique,
  lirePhotoCourante: async () => null,
  lireChangementsRegimeTva: async () => [],
  lireHistoriqueEmailsApporteurDetail: async () => ({ emails: [], tronque: false, adresses: [] }),
}));

import { totauxCommissions } from "@/features/apporteurs-reseau/totaux-commissions";
import Page from "@/app/[locale]/(admin)/[adminPrefix]/apporteurs/[id]/page";

const ID = "8a1c2f3e-1111-4222-8333-444455556666";

function ficheDe(statut: string) {
  return {
    dossier: {
      id: ID,
      statut,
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
      signeParApporteurAt:
        statut === "signe" || statut === "resilie" ? new Date("2026-10-02T09:00:00Z") : null,
      signeParSocieteAt: statut === "signe" ? new Date("2026-10-03T09:00:00Z") : null,
      pieces: [],
    },
    piecesPurgeesIds: [],
    aContratApporteur: true,
    aContratSigne: true,
    submissionId: null,
    creeAt: new Date("2026-09-30T08:05:00Z"),
    filleuls: [],
    parrainsPossibles: [],
    parrainId: null,
    noteInterne: null,
    signature: null,
    entreprises: [
      {
        id: "e1",
        denomination: "Boulangerie des Tilleuls",
        siren: "552100554",
        statut: "confirmee",
        recueAt: new Date("2026-10-05T09:00:00Z"),
        prolongeeAt: null,
        protegeeJusquAt: new Date("2027-04-05T09:00:00Z"),
      },
    ],
    commissions: [
      {
        id: "c1",
        activite: "Journée IA",
        palier: null,
        factureHtCents: 200000,
        montantCents: 50000,
        statut: "versee",
        parrainage: false,
        creeAt: new Date("2026-10-10T09:00:00Z"),
        verseeAt: new Date("2026-11-12T09:00:00Z"),
        releveMois: null,
        autofactureAttenteMotif: null,
      },
      {
        id: "c2",
        activite: "Journée IA",
        palier: null,
        factureHtCents: 200000,
        montantCents: 50000,
        statut: "due",
        parrainage: false,
        creeAt: new Date("2026-11-20T09:00:00Z"),
        verseeAt: null,
        releveMois: null,
        autofactureAttenteMotif: null,
      },
    ],
    vigilance: { cumulCents: 0, seuilCents: 500000, piecesConformes: false, piecesEnAttente: 0 },
  };
}

/** Une déduction de 120 € imputée et soldée. */
const REPRISE = {
  id: "r1",
  activite: "reprise",
  palier: null,
  factureHtCents: 0,
  montantCents: -12000,
  statut: "reprise",
  parrainage: false,
  creeAt: new Date("2026-12-01T09:00:00Z"),
  verseeAt: new Date("2026-12-05T09:00:00Z"),
  releveMois: "2026-12",
  autofactureAttenteMotif: null,
};

const CLE = "APPORTEUR_CONSOLE_V10_ENABLED";
const FIXTURES = path.join(__dirname, "fixtures", "hors-v10");
const ONGLETS = ["dossier", "contrat", "activite", "echanges", "connexions", "reseau", "fin"];
const ONGLETS_V10 = [
  "dossier",
  "contrat",
  "documents",
  "supports",
  "web",
  "activite",
  "echanges",
  "connexions",
  "fin",
];
const STATUTS = ["dossier_en_cours", "a_verifier", "signe", "resilie"];

beforeEach(() => {
  d.statut = "dossier_en_cours";
  d.retrait = null;
  d.role = "admin";
  d.historique = [];
  d.reprises = [];
  d.lireConnexions.mockReset().mockResolvedValue({ indisponible: true });
  d.resumeConnexions.mockReset().mockResolvedValue({ indisponible: true });
  delete process.env[CLE];
});
afterEach(() => {
  delete process.env[CLE];
});

async function rendre(onglet?: string): Promise<string> {
  const element = await Page({
    params: Promise.resolve({ adminPrefix: "console", id: ID }),
    searchParams: Promise.resolve(onglet ? { onglet } : {}),
  });
  return renderToStaticMarkup(element);
}

/** Le contenu de l'onglet : tout ce qui suit le fournisseur `BlocDecision`. */
// IMP-25 : la carte « Son espace » porte des formulaires d'action serveur : React ajoute alors un script
// de relecture des soumissions en fin de page. Il n'est pas du contenu de l'onglet.
const contenuOnglet = (h: string): string =>
  h.slice(h.indexOf("<div data-bloc-decision")).replace(/<script>[\s\S]*?<\/script>/g, "");
const sansAvisDePreuve = (h: string): string =>
  h
    .replace(/<p role="status" data-preuve-contrat="true"[^>]*>.*?<\/p>/g, "")
    .replace(/(Version signée<\/span><span[^>]*>)non enregistrée/g, "$1—");
const hrefsOnglets = (h: string): string[] => [
  ...new Set([...h.matchAll(/href="([^"]*\?onglet=[a-z]+)"/g)].map((m) => m[1] as string)),
];

describe("« versé » de la fiche : reprises déduites, comme la liste", () => {
  it.each(["false", "true"])("console V10 à %s : 380 €, jamais 500 €", async (valeur) => {
    d.statut = "signe";
    d.reprises = [REPRISE];
    process.env[CLE] = valeur;
    expect(await rendre("activite")).toContain("À verser 500 € · versé 380 €");
  });
});

describe("interrupteur éteint : la fiche est identique à main", () => {
  for (const statut of STATUTS) {
    for (const onglet of ONGLETS) {
      it(`${statut} / ${onglet}`, async () => {
        d.statut = statut;
        const html = await rendre(onglet);
        const fichier = path.join(FIXTURES, `${statut}-${onglet}.html.txt`);
        if (process.env.ECRIRE_BASE === "1") {
          mkdirSync(FIXTURES, { recursive: true });
          writeFileSync(fichier, html);
          return;
        }
        // Seul écart voulu (lot 4-G) : ce jeu n'a aucune signature, la fiche le dit. La
        // référence figée n'est pas régénérée : l'écart est retiré avant comparaison.
        expect(sansAvisDePreuve(html)).toBe(readFileSync(fichier, "utf8"));
        // L'écart retiré doit EXISTER, une fois, sur l'onglet Contrat, et nulle part ailleurs.
        const attendu =
          onglet === "contrat" && (statut === "signe" || statut === "resilie") ? 1 : 0;
        expect(html.split('data-preuve-contrat="true"').length - 1).toBe(attendu);
        expect(html.split(">non enregistrée<").length - 1).toBe(attendu);
      });
    }
  }

  it.each(["false", "TRUE", "1", " true", "true "])(
    "la valeur %j n'allume rien (seul « true » exact allume)",
    async (valeur) => {
      d.statut = "signe";
      process.env[CLE] = valeur;
      const html = await rendre("activite");
      expect(html).toBe(readFileSync(path.join(FIXTURES, "signe-activite.html.txt"), "utf8"));
    },
  );
});

describe("interrupteur allumé", () => {
  beforeEach(() => {
    process.env[CLE] = "true";
  });

  for (const statut of STATUTS) {
    it(`${statut} : les huit onglets de la maquette (plus Connexions), même action principale`, async () => {
      d.statut = statut;
      const allume = await rendre("dossier");
      delete process.env[CLE];
      const eteint = await rendre("dossier");
      // IMP-19 : huit onglets (+ Connexions pour un administrateur) ; l'ancien « Réseau » disparaît.
      const barre = (h: string) => h.slice(h.indexOf("admin-filter-tabs"));
      expect(hrefsOnglets(barre(allume)).map((h) => h.split("onglet=")[1])).toEqual(ONGLETS_V10);
      const cta = (h: string) =>
        [...h.matchAll(/admin-button-cta[^>]*>([^<]+)</g)].map((m) => m[1]);
      expect(cta(allume)).toEqual(cta(eteint));
      expect(cta(allume).length).toBeLessThanOrEqual(1);
    });
  }

  // IMP-19 : seuls « Connexions » et « Fin de contrat » ne bougent pas ; la répartition des autres
  // blocs est verrouillée par `onglets-fiche-v10.spec.tsx`.
  for (const onglet of ["connexions", "fin"]) {
    it(`l'onglet ${onglet} est rendu à l'identique`, async () => {
      d.statut = "signe";
      const allume = await rendre(onglet);
      expect(contenuOnglet(allume)).toBe(
        contenuOnglet(readFileSync(path.join(FIXTURES, `signe-${onglet}.html.txt`), "utf8")),
      );
    });
  }

  it("Activité : la courbe et les chiffres au-dessus, le contenu d'aujourd'hui dessous, inchangé", async () => {
    d.statut = "signe";
    const allume = await rendre("activite");
    const ancien = contenuOnglet(
      readFileSync(path.join(FIXTURES, "signe-activite.html.txt"), "utf8"),
    );
    // IMP-19 : les entreprises, les affectations et les commissions d'aujourd'hui, inchangées ; les
    // relevés, la page web et les e-mails envoyés ont changé d'onglet.
    expect(ancien).toContain("[[RelevesMensuels]]");
    for (const texte of ["Entreprises présentées", "Commissions", "Affectations faites par"])
      expect(allume).toContain(texte);
    expect(allume).not.toContain("[[RelevesMensuels]]");
    expect(allume).not.toContain("[[BlocPageEquipe]]");
    expect(allume).toContain("Commissions versées sur douze mois");
    expect(allume.indexOf("<svg")).toBeGreaterThan(allume.indexOf("<div data-bloc-decision"));
    expect(allume.indexOf("Commissions versées sur douze mois")).toBeLessThan(
      allume.indexOf("Entreprises présentées"),
    );
  });

  it("l'en-tête propose « Renvoyer le lien de son espace » pour un dossier signé, pas pour un dossier en cours", async () => {
    d.statut = "signe";
    expect(await rendre("dossier")).toContain("Renvoyer le lien de son espace");
    d.statut = "dossier_en_cours";
    expect(await rendre("dossier")).not.toContain("Renvoyer le lien de son espace");
  });

  it("une fiche retirée du réseau ne propose plus d'envoyer le lien", async () => {
    d.statut = "signe";
    d.retrait = new Date("2026-11-01T09:00:00Z");
    expect(await rendre("dossier")).not.toContain("Renvoyer le lien de son espace");
  });

  it("aucune trace de challenge, de prime ni de palier (lot DS-24 ; le tiroir « Pourquoi ce montant » est simulé ici)", async () => {
    d.statut = "signe";
    const html = await rendre("activite");
    const v10 = html.slice(html.indexOf("<header"), html.indexOf("Entreprises présentées"));
    expect(v10).not.toMatch(/prime|challenge|palier|pourquoi ce montant/i);
  });

  it("l'ancien nom d'onglet est toujours redirigé", async () => {
    await expect(rendre("commissions")).rejects.toThrow(/NEXT_REDIRECT .*onglet=activite/);
  });

  it("un rôle sans droit de connexion n'a pas l'onglet Connexions", async () => {
    d.role = "reader";
    const h = await rendre("dossier");
    expect(hrefsOnglets(h).some((x) => x.endsWith("onglet=connexions"))).toBe(false);
  });
});
