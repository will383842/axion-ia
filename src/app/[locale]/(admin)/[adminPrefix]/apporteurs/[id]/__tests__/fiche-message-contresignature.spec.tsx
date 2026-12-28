/**
 * Contresignature depuis l'adresse SANS `?onglet=` : le statut passe à « signe », l'onglet par défaut
 * bascule de « dossier » à « activite » et l'onglet dossier est démonté. Le message de réussite
 * (« Contrat contresigné et envoyé. ») doit survivre : le VRAI `BlocDecision` est monté au niveau
 * de la page, pas dans l'onglet. Rendu client réel de la page pour que l'état local compte.
 */

import { render, screen } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

const d = vi.hoisted(() => ({
  statut: "dossier_en_cours",
  retrait: null as Date | null,
  role: "admin",
  historique: [] as unknown[],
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

vi.mock("@/components/admin/apporteurs/fiche/BlocsFiche", () => ({
  EnvoiLienDossier: () => <span>[[EnvoiLienDossier]]</span>,
  ParrainEtNote: () => <span>[[ParrainEtNote]]</span>,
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
// Le VRAI `BlocDecision` (état client) ; seule la décision est un bouton qui signale la réussite.
vi.mock("@/components/admin/apporteurs/fiche/DecisionDossier", async () => {
  const { useSignalerReussite } = await import("@/components/admin/apporteurs/fiche/BlocDecision");
  return {
    DecisionDossier: () => {
      const signaler = useSignalerReussite();
      return (
        <button type="button" onClick={() => signaler("Contrat contresigné et envoyé.")}>
          Contresigner
        </button>
      );
    },
  };
});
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
vi.mock("@/components/admin/apporteurs/fiche/BlocPageProvisoire", () => ({
  BlocPageProvisoire: () => <span>[[BlocPageProvisoire]]</span>,
}));
vi.mock("@/components/admin/apporteurs/fiche/RetraitDuReseau", () => ({
  RetraitDuReseau: ({ retour }: { retour?: { message: string } | null }) => (
    <span>{`[[RetraitDuReseau ${retour?.message ?? ""}]]`}</span>
  ),
}));
vi.mock("@/components/admin/apporteurs/fiche/FinDeVieEtVigilance", () => ({
  CumulVigilance: () => <span>[[CumulVigilance]]</span>,
  FinDeVie: ({ retour, erreur }: { retour?: string; erreur?: string }) => (
    <span>{`[[FinDeVie ${retour ?? ""} ${erreur ?? ""}]]`}</span>
  ),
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
  lireFicheApporteur: async (id: string) => ({
    ...ficheDe(d.statut),
    dossier: { ...ficheDe(d.statut).dossier, id },
  }),
  lirePiecesHistorique: async () => d.historique,
  lirePhotoCourante: async () => null,
  lireChangementsRegimeTva: async () => [],
  lireHistoriqueEmailsApporteurDetail: async () => ({ emails: [], tronque: false, adresses: [] }),
}));

import Page from "@/app/[locale]/(admin)/[adminPrefix]/apporteurs/[id]/page";
import { requeteScellee } from "@/features/apporteurs-reseau/message-scelle";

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
      signeParApporteurAt: statut === "signe" || statut === "resilie" ? new Date() : null,
      signeParSocieteAt: null,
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
    entreprises: [],
    commissions: [],
    vigilance: { cumulCents: 0, seuilCents: 500000, piecesConformes: false, piecesEnAttente: 0 },
  };
}

const AUTRE_ID = "9b2d3a4f-2222-4333-8444-555566667777";

async function rendreFiche(statut: string, id = ID, requete: Record<string, string> = {}) {
  d.statut = statut;
  return await Page({
    params: Promise.resolve({ adminPrefix: "console", id }),
    searchParams: Promise.resolve(requete),
  });
}

beforeEach(() => {
  d.statut = "a_verifier";
  d.retrait = null;
  d.role = "admin";
  d.historique = [];
  d.lireConnexions.mockReset().mockResolvedValue({ indisponible: true });
  d.resumeConnexions.mockReset().mockResolvedValue({ indisponible: true });
});

describe("fiche apporteur : le message de contresignature survit au changement d'onglet par défaut", () => {
  it("garde le message quand la fiche revalidée (signe, sans onglet) n'a plus l'onglet dossier", async () => {
    const u = userEvent.setup();
    const { rerender } = render(await rendreFiche("a_verifier"));
    await u.click(screen.getByRole("button", { name: "Contresigner" }));
    expect(screen.getByRole("status")).toHaveTextContent("Contrat contresigné et envoyé.");

    rerender(await rendreFiche("signe"));
    expect(screen.queryByRole("button", { name: "Contresigner" })).toBeNull();
    expect(screen.getByRole("status")).toHaveTextContent("Contrat contresigné et envoyé.");
  });

  it("ne reporte pas le message sur la fiche d'un AUTRE apporteur", async () => {
    const u = userEvent.setup();
    const { rerender } = render(await rendreFiche("a_verifier"));
    await u.click(screen.getByRole("button", { name: "Contresigner" }));
    expect(screen.getByRole("status")).toBeInTheDocument();

    rerender(await rendreFiche("signe", AUTRE_ID));
    expect(screen.queryByRole("status")).toBeNull();
  });
});

describe("fiche apporteur : seul un message scellé s'affiche (recette 99, N2)", () => {
  it.each(["retour", "erreur", "retrait", "retraitErreur"] as const)(
    "?%s= : affiché avec son sceau, jamais sans",
    async (cle) => {
      const texte = "Appelez ce numero";
      const sans = render(
        await rendreFiche("signe", ID, { onglet: "fin", [cle]: texte, sceau: "faux" }),
      );
      expect(sans.container.textContent).toContain("[[FinDeVie");
      expect(sans.container.textContent).not.toContain(texte);
      sans.unmount();
      const scelle = Object.fromEntries(new URLSearchParams(requeteScellee(cle, texte)));
      const avec = render(await rendreFiche("signe", ID, { onglet: "fin", ...scelle }));
      expect(avec.container.textContent).toContain(texte);
    },
  );
});
