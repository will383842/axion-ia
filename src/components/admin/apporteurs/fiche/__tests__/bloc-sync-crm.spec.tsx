/**
 * Fiche CRM6 — le bloc « CRM Pro » de la fiche apporteur et la ligne de compteurs de la page
 * Synchro CRM. VRAIES pages ; la base est une doublure.
 */
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const d = vi.hoisted(() => ({
  statut: "dossier_en_cours",
  retrait: null as Date | null,
  role: "admin",
  historique: [] as unknown[],
  lireConnexions: vi.fn(),
  resumeConnexions: vi.fn(),
  findUnique: vi.fn(),
  findMany: vi.fn(),
  apporteurs: vi.fn(),
  lireFiche: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    crmReseauSynchro: { findUnique: d.findUnique, findMany: d.findMany },
    apporteurReseau: { findMany: d.apporteurs },
  },
}));
vi.mock("@/server/crm-sync/health", () => ({
  getCrmSyncHealth: async () => ({
    enabled: true,
    candidatesEnabled: false,
    guideEnabled: false,
    configured: false,
    backlog: 0,
    backlogThreshold: 100,
    lastSentAt: null,
    sent24h: 0,
    failures24h: 0,
    counts: { gave_up: 0 },
    oldestPendingMinutes: null,
    oldestPendingAt: null,
    reconciliation: { enabled: false, windowDays: 7, since: null, families: [] },
    inbound: { total: 0, last24h: 0, lastAt: null },
    errors: [],
  }),
}));
vi.mock("@/server/crm-sync/table-reseau", () => ({ lireEtatTableReseau: async () => "presente" }));
vi.mock("@/server/actions/crm-sync/replay", () => ({ rejouerLigneCrmSyncAction: vi.fn() }));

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
  ParrainEtNote: ({ contratSigne }: { contratSigne?: boolean }) => (
    <span>[[ParrainEtNote]]{contratSigne ? "[[contratSigne]]" : ""}</span>
  ),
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
  lireFicheApporteur: (...a: unknown[]) => d.lireFiche(...a),
  lirePiecesHistorique: async () => d.historique,
  lirePhotoCourante: async () => null,
  lireChangementsRegimeTva: async () => [],
  lireHistoriqueEmailsApporteurDetail: async () => ({ emails: [], tronque: false, adresses: [] }),
}));

import { BlocSyncCrm } from "@/components/admin/apporteurs/fiche/BlocSyncCrm";
import { LienCrm } from "@/components/admin/apporteurs/fiche/LienCrm";
import SynchroCrmPage from "@/app/[locale]/(admin)/[adminPrefix]/synchro-crm/page";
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
        autofactureAttenteMotif: null,
      },
    ],
    vigilance: { cumulCents: 0, seuilCents: 500000, piecesConformes: false, piecesEnAttente: 0 },
  };
}

const CLE_V10 = "APPORTEUR_CONSOLE_V10_ENABLED";
const ACQUITTEE = {
  acquitteLe: new Date("2026-12-22T23:30:00Z"),
  empreinteRefusee: null,
  refuseLe: null,
  dernierEssaiLe: new Date("2026-12-22T23:29:59Z"),
};
const panne = (code: string) => Object.assign(new Error("panne"), { code });

beforeEach(() => {
  d.statut = "signe";
  d.role = "admin";
  d.historique = [];
  d.lireConnexions.mockReset().mockResolvedValue({ indisponible: true });
  d.resumeConnexions.mockReset().mockResolvedValue({ indisponible: true });
  d.lireFiche.mockReset().mockImplementation(async () => ficheDe(d.statut));
  d.findUnique.mockReset().mockResolvedValue(ACQUITTEE);
  d.findMany.mockReset().mockResolvedValue([{ apporteurId: ID, ...ACQUITTEE }]);
  // Une ligne complète : le compteur lit aussi ce qui fait reconnaître un dossier d'essai.
  d.apporteurs
    .mockReset()
    .mockResolvedValue([
      { id: ID, siren: null, nom: "Durand", email: "durand@exemple.invalid", noteInterne: null },
    ]);
  vi.spyOn(console, "error").mockImplementation(() => undefined);
  vi.stubEnv("CRM_SYNC_ENABLED", "true");
  vi.stubEnv("CRM_SYNC_RESEAU_ENABLED", "true");
  vi.stubEnv(CLE_V10, "");
  vi.stubEnv("CRM_RESEAU_LIEN_BASE_URL", "");
});
afterEach(() => vi.unstubAllEnvs());

async function fiche(onglet: string): Promise<string> {
  return renderToStaticMarkup(
    await Page({
      params: Promise.resolve({ adminPrefix: "console", id: ID }),
      searchParams: Promise.resolve({ onglet }),
    }),
  );
}
const synchro = async () =>
  renderToStaticMarkup(
    await SynchroCrmPage({ params: Promise.resolve({ locale: "fr", adminPrefix: "console" }) }),
  );

/** Les deux emplacements de `ParrainEtNote` : onglet « Réseau », et le dossier en console V10. */
const EMPLACEMENTS = [
  ["onglet Réseau", "reseau", ""],
  ["dossier (console V10)", "dossier", "true"],
] as const;

describe("BlocSyncCrm", () => {
  it.each([
    [{ etat: "synchronise", acquitteLe: ACQUITTEE.acquitteLe }, "synchronisé le 23 décembre 2026"],
    [{ etat: "en_attente", dernierEssaiLe: null }, "CRM Pro : pas encore reçu"],
    [{ etat: "en_attente", dernierEssaiLe: ACQUITTEE.acquitteLe }, "(dernier essai le 23 déc"],
    [{ etat: "refuse", refuseLe: ACQUITTEE.acquitteLe }, "CRM Pro : refusé"],
    [{ etat: "ignore", ignoreLe: ACQUITTEE.acquitteLe }, "CRM Pro : envoi ignoré par le CRM"],
    [
      {
        etat: "dernier_essai_echoue",
        dernierSuccesLe: ACQUITTEE.acquitteLe,
        dernierEssaiLe: ACQUITTEE.acquitteLe,
      },
      "CRM Pro : dernier essai échoué (dernier succès le 23 déc",
    ],
    [{ etat: "non_disponible" }, "CRM Pro : état non disponible"],
  ] as const)("%o", (suivi, attendu) => {
    const html = renderToStaticMarkup(<BlocSyncCrm suivi={suivi} />);
    expect(html).toContain(attendu);
    expect(html).not.toContain("à jour");
    expect(html).not.toContain("<a ");
  });

  it("sans suivi : rien", () => {
    expect(renderToStaticMarkup(<BlocSyncCrm suivi={null} />)).toBe("");
  });
});

describe.each(EMPLACEMENTS)("fiche apporteur, %s", (_nom, onglet, v10) => {
  beforeEach(() => vi.stubEnv(CLE_V10, v10));

  it("« À vérifier » déjà signé : l'écran montre la case d'antériorité du parrain", async () => {
    d.lireFiche.mockImplementation(async () => {
      const f = ficheDe("a_verifier");
      f.dossier.signeParApporteurAt = new Date("2026-10-02T09:00:00Z");
      return f;
    });
    expect(await fiche(onglet)).toContain("[[contratSigne]]");
  });

  it.each(["signe", "resilie"])("%s, ligne acquittée : « synchronisé le »", async (statut) => {
    d.statut = statut;
    expect(await fiche(onglet)).toContain("CRM Pro : synchronisé le 23 décembre 2026");
  });

  it.each(["dossier_en_cours", "a_verifier"])("%s : ni bloc ni lecture", async (statut) => {
    d.statut = statut;
    expect(await fiche(onglet)).not.toContain("CRM Pro");
    expect(d.findUnique).not.toHaveBeenCalled();
  });

  it.each(["P2021", "P1001"])("erreur %s : la page s'affiche", async (code) => {
    d.findUnique.mockRejectedValue(panne(code));
    const html = await fiche(onglet);
    expect(html).toContain("[[ParrainEtNote]]");
    expect(html).toContain("CRM Pro : état non disponible");
  });

  it("éteint : aucun rendu, aucune requête", async () => {
    vi.stubEnv("CRM_SYNC_RESEAU_ENABLED", "");
    const html = await fiche(onglet);
    expect(html).toContain("[[ParrainEtNote]]");
    expect(html).not.toContain("CRM Pro");
    expect(d.findUnique).not.toHaveBeenCalled();
  });
});

const BASE_CRM = "https://crm.exemple.test";
const HREF_CRM = `${BASE_CRM}/reseau/lien/${ID}`;

describe("LienCrm", () => {
  it("avec une adresse : nouvel onglet, sans référent, et le nom le dit", () => {
    const html = renderToStaticMarkup(<LienCrm href={HREF_CRM} />);
    expect(html).toContain(`href="${HREF_CRM}"`);
    expect(html).toContain('target="_blank"');
    expect(html).toContain('rel="noopener noreferrer"');
    expect(html).toContain("Voir dans le CRM Pro (nouvel onglet)</a>");
  });

  it("sans adresse : rien", () => {
    expect(renderToStaticMarkup(<LienCrm href={null} />)).toBe("");
  });
});

describe.each(EMPLACEMENTS)("lien vers le CRM, %s", (_nom, onglet, v10) => {
  beforeEach(() => {
    vi.stubEnv(CLE_V10, v10);
    vi.stubEnv("CRM_RESEAU_LIEN_BASE_URL", BASE_CRM);
  });

  it("arrivé : le lien est posé une fois", async () => {
    expect((await fiche(onglet)).split(`href="${HREF_CRM}"`)).toHaveLength(2);
  });

  it("jamais arrivé : pas de lien", async () => {
    d.findUnique.mockResolvedValue(null);
    expect(await fiche(onglet)).not.toContain(BASE_CRM);
  });

  it("panne : la page s'affiche sans lien", async () => {
    d.findUnique.mockRejectedValue(panne("P1001"));
    const html = await fiche(onglet);
    expect(html).toContain("[[ParrainEtNote]]");
    expect(html).not.toContain(BASE_CRM);
  });

  it("variable vide : pas de lien, une seule lecture (celle du suivi)", async () => {
    vi.stubEnv("CRM_RESEAU_LIEN_BASE_URL", "");
    expect(await fiche(onglet)).not.toContain(BASE_CRM);
    expect(d.findUnique).toHaveBeenCalledTimes(1);
  });

  it.each(["dossier_en_cours", "a_verifier"])("%s : ni lien ni lecture", async (statut) => {
    d.statut = statut;
    expect(await fiche(onglet)).not.toContain(BASE_CRM);
    expect(d.findUnique).not.toHaveBeenCalled();
  });
});

it("un onglet sans le bloc ne lit pas le suivi", async () => {
  await fiche("contrat");
  expect(d.findUnique).not.toHaveBeenCalled();
});

it("accès refusé à la fiche : rien n'est lu", async () => {
  d.role = "inconnu";
  await fiche("reseau");
  expect(d.lireFiche).not.toHaveBeenCalled();
  expect(d.findUnique).not.toHaveBeenCalled();
});

describe("page Synchro CRM", () => {
  it("une ligne de compteurs, sans nom ni identifiant", async () => {
    const html = await synchro();
    expect(html).toContain("Apporteurs contresignés : 1 · reçus : 1 · refusés : 0");
    expect(html).not.toContain(ID);
    expect(html).not.toContain("Durand");
  });

  it.each(["P2021", "P1001"])("erreur %s : la page s'affiche", async (code) => {
    d.apporteurs.mockRejectedValue(panne(code));
    const html = await synchro();
    expect(html).toContain("table présente");
    expect(html).toContain("Arrivées des apporteurs : non disponible");
  });

  it("éteint : aucun rendu, aucune requête", async () => {
    vi.stubEnv("CRM_SYNC_RESEAU_ENABLED", "");
    const html = await synchro();
    expect(html).not.toContain("contresignés");
    expect(d.apporteurs).not.toHaveBeenCalled();
    expect(d.findMany).not.toHaveBeenCalled();
  });

  it("accès refusé : rien n'est lu", async () => {
    d.role = "inconnu";
    await synchro();
    expect(d.apporteurs).not.toHaveBeenCalled();
    expect(d.findMany).not.toHaveBeenCalled();
  });
});
