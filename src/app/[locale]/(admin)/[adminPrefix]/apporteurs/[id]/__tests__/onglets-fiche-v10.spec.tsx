/**
 * IMP-19 — la fiche en HUIT onglets (maquette console v5), interrupteur de la console V10 ALLUMÉ.
 * L'interrupteur éteint garde les six onglets d'aujourd'hui (`onglets-fiche.spec.tsx` et les
 * fixtures de `fiche-v10-aiguillage.spec.tsx`).
 *
 * Refonte console apporteurs, lot 2 — la fiche en six onglets.
 *
 * Chaque composant porteur d'un bouton est remplacé par un MARQUEUR `[[Nom]]` : on lit donc, pour
 * chaque onglet et chaque statut, la liste exacte des blocs rendus (celle de la table du § 1.3 du
 * plan). Si un bloc change d'onglet, apparaît deux fois ou disparaît, un test rougit.
 */

import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const d = vi.hoisted(() => ({
  statut: "dossier_en_cours",
  retrait: null as Date | null,
  role: "admin",
  historique: [] as unknown[],
  codeNaf: "7022Z",
  contresigneLe: null as Date | null,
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
vi.mock("@/components/admin/apporteurs/fiche/BlocPageProvisoire", () => ({
  BlocPageProvisoire: () => <span>[[BlocPageProvisoire]]</span>,
}));
vi.mock("@/components/admin/apporteurs/v10/fiche/PourquoiMontantDeLaCommission", () => ({
  PourquoiMontantDeLaCommission: () => null,
}));
vi.mock("@/components/admin/apporteurs/fiche/DocumentsRemis", () => ({
  DocumentsRemis: () => <span>[[DocumentsRemis]]</span>,
}));
vi.mock("@/components/admin/apporteurs/fiche/EmailsEnvoyesApporteur", () => ({
  EmailsEnvoyesApporteur: () => <span>[[EmailsEnvoyesApporteur]]</span>,
}));
vi.mock("@/components/admin/apporteurs/espace/LienVoirEspace", () => ({
  LienVoirEspace: () => <span>[[LienVoirEspace]]</span>,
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

vi.mock("@/components/admin/apporteurs/fiche/BlocSyncCrm", () => ({
  BlocSyncCrm: () => <span data-arrive-crm="" />,
}));
vi.mock("@/components/admin/apporteurs/fiche/LienCrm", () => ({
  LienCrm: ({ href }: { href: string | null }) => <span data-voir-crm={href ?? ""} />,
}));
vi.mock("@/server/crm-sync/suivi-reseau", () => ({ lireSuiviReseau: async () => null }));
vi.mock("@/server/crm-sync/lien-crm", () => ({
  lireLienCrm: async () => "https://crm.exemple.test/fiche",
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
  lireFicheApporteur: async () => ficheDe(d.statut),
  lirePiecesHistorique: async () => d.historique,
  lirePhotoCourante: async () => null,
  lireChangementsRegimeTva: async () => [],
  lireHistoriqueEmailsApporteurDetail: async () => ({ emails: [], tronque: false, adresses: [] }),
}));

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
      codeNaf: d.codeNaf,
      statutJuridique: "ei",
      regimeTva: "franchise",
      numeroTva: null,
      ibanMasque: "FR76 •••• •••• 1234",
      declarations: {},
      dernierMessage: null,
      signeParApporteurAt: statut === "signe" || statut === "resilie" ? new Date() : null,
      signeParSocieteAt: d.contresigneLe,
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

afterEach(() => {
  delete process.env["APPORTEUR_CONSOLE_V10_ENABLED"];
});

beforeEach(() => {
  process.env["APPORTEUR_CONSOLE_V10_ENABLED"] = "true";
  d.statut = "dossier_en_cours";
  d.retrait = null;
  d.role = "admin";
  d.historique = [];
  d.codeNaf = "7022Z";
  d.contresigneLe = null;
  d.lireConnexions.mockReset().mockResolvedValue({ indisponible: true });
  d.resumeConnexions.mockReset().mockResolvedValue({ indisponible: true });
});

async function rendre(onglet?: string): Promise<string> {
  const element = await Page({
    params: Promise.resolve({ adminPrefix: "console", id: ID }),
    searchParams: Promise.resolve(onglet ? { onglet } : {}),
  });
  return renderToStaticMarkup(element);
}

/** La liste, dans l'ordre, des marqueurs `[[…]]` rendus. */
const blocs = (html: string): string[] =>
  [...html.matchAll(/\[\[([^\]]+)\]\]/g)].map((m) => m[1] as string);

// « Voir son espace » est dans l'en-tête ET dans l'onglet Supports : même composant, même garde.
const ENTETE = ["PhotoApporteur", "DerniereConnexion", "LienVoirEspace"];

describe("fiche apporteur V10 : huit onglets, chaque bloc dans UN seul", () => {
  const attendu: Record<string, Record<string, string[]>> = {
    // statut → onglet → blocs rendus
    dossier_en_cours: {
      dossier: [
        "NomEtEntreprise",
        "NomRegistre",
        "PiecesVerification juger=true deposer=true",
        "HistoriquePieces",
        "CorrigerNom",
        "ParrainEtNote",
      ].sort(),
      contrat: ["EnvoiLienDossier", "BlocAvenant", "CumulVigilance", "SoldeNegatifFiche"],
      documents: ["RelevesMensuels", "DocumentsRemis"],
      supports: ["LienVoirEspace"],
      web: ["BlocPageEquipe"],
      activite: [],
      echanges: [
        "BlocRendezVousCalendly",
        "MessagesRecus",
        "HistoriqueEmails",
        "EmailsEnvoyesApporteur",
      ],
      fin: ["FinDeVie", "RetraitDuReseau resiliationHref=null"],
    },
    a_verifier: {
      dossier: [
        "DecisionDossier",
        "NomEtEntreprise",
        "NomRegistre",
        "PiecesVerification juger=true deposer=true",
        "HistoriquePieces",
        "CorrigerNom",
        "ParrainEtNote",
      ].sort(),
      contrat: ["EnvoiLienDossier", "BlocAvenant", "CumulVigilance", "SoldeNegatifFiche"],
      documents: ["RelevesMensuels", "DocumentsRemis"],
      supports: ["LienVoirEspace"],
      web: ["BlocPageEquipe"],
      activite: [],
      echanges: [
        "BlocRendezVousCalendly",
        "MessagesRecus",
        "HistoriqueEmails",
        "EmailsEnvoyesApporteur",
      ],
      fin: ["FinDeVie", "RetraitDuReseau resiliationHref=null"],
    },
    signe: {
      dossier: [
        "NomEtEntreprise",
        "NomRegistre",
        "PiecesVerification juger=true deposer=true",
        "HistoriquePieces",
        "ParrainEtNote",
      ].sort(),
      contrat: [
        "EnvoiLienDossier",
        "BlocAvenant",
        "ChangerRegimeTva",
        "CumulVigilance",
        "SoldeNegatifFiche",
      ],
      documents: ["RelevesMensuels", "DocumentsRemis"],
      supports: ["LienVoirEspace"],
      web: ["BlocPageEquipe"],
      activite: [],
      echanges: [
        "BlocRendezVousCalendly",
        "MessagesRecus",
        "HistoriqueEmails",
        "EmailsEnvoyesApporteur",
      ],
      fin: [
        "BlocPageProvisoire",
        "FinDeVie",
        `RetraitDuReseau resiliationHref=/fr/console/apporteurs/${ID}?onglet=fin#resiliation`,
      ],
    },
    resilie: {
      dossier: [
        "NomEtEntreprise",
        "NomRegistre",
        "PiecesVerification juger=true deposer=true",
        "HistoriquePieces",
        "ParrainEtNote",
      ].sort(),
      contrat: ["EnvoiLienDossier", "BlocAvenant", "CumulVigilance", "SoldeNegatifFiche"],
      documents: ["RelevesMensuels", "DocumentsRemis"],
      supports: ["LienVoirEspace"],
      web: ["BlocPageEquipe"],
      activite: [],
      echanges: [
        "BlocRendezVousCalendly",
        "MessagesRecus",
        "HistoriqueEmails",
        "EmailsEnvoyesApporteur",
      ],
      fin: ["FinDeVie", "RetraitDuReseau resiliationHref=null"],
    },
  };

  for (const [statut, parOnglet] of Object.entries(attendu)) {
    for (const [onglet, liste] of Object.entries(parOnglet)) {
      it(`${statut} / ${onglet} : les blocs attendus, ni plus ni moins`, async () => {
        d.statut = statut;
        const html = await rendre(onglet);
        const rendus = blocs(html).filter((b) => {
          if (b.endsWith("EnCours")) return false;
          // L'en-tête V10 porte déjà « Renvoyer le lien » (EnvoiLienDossier) sur chaque onglet.
          if (b === "EnvoiLienDossier") return onglet === "contrat";
          return !ENTETE.includes(b) || (onglet === "supports" && b === "LienVoirEspace");
        });
        expect([...rendus].sort()).toEqual([...liste].sort());
      });
    }
  }

  it("fiche retirée du réseau : l'onglet contrat dit pourquoi rien ne part et reste atteignable", async () => {
    d.retrait = new Date("2026-11-01T10:00:00Z");
    const html = await rendre("contrat");
    expect(blocs(html)).toContain("EnvoiLienDossier");
    expect(html).toContain("Retiré du réseau");
  });

  it("« Arrivé dans le CRM » et « Voir dans le CRM Pro » sont dans l'onglet Dossier", async () => {
    d.statut = "signe";
    const html = await rendre("dossier");
    expect(html).toContain("data-arrive-crm");
    expect(html).toContain('data-voir-crm="https://crm.exemple.test/fiche"');
  });

  it("un même bloc n'est jamais rendu dans deux onglets", async () => {
    d.statut = "signe";
    const vus = new Map<string, string>();
    for (const onglet of [
      "dossier",
      "contrat",
      "documents",
      "supports",
      "web",
      "activite",
      "echanges",
      "fin",
    ]) {
      for (const b of blocs(await rendre(onglet))) {
        if (ENTETE.includes(b) || b === "EnvoiLienDossier") continue;
        const nom = b.split(" ")[0] as string;
        expect(vus.get(nom), `${nom} rendu dans ${vus.get(nom)} ET ${onglet}`).toBeUndefined();
        vus.set(nom, onglet);
      }
    }
  });
});

describe("fiche apporteur : en-tête et onglets", () => {
  it("huit onglets de la maquette v5 (plus « Connexions » entre Échanges et Fin), « Fin de contrat » en dernier", async () => {
    const html = await rendre("dossier");
    const barre = html.slice(html.indexOf("admin-filter-tabs"));
    const labels = [...barre.matchAll(/\?onglet=(\w+)"/g)].map((m) => m[1]);
    expect(labels.slice(0, 9)).toEqual([
      "dossier",
      "contrat",
      "documents",
      "supports",
      "web",
      "activite",
      "echanges",
      "connexions",
      "fin",
    ]);
    expect(html).toContain("← Apporteurs");
  });

  it("onglet par défaut : « Activité » si signé, « Dossier » sinon", async () => {
    d.statut = "signe";
    expect(await rendre()).toContain("Entreprises présentées");
    d.statut = "a_verifier";
    expect(blocs(await rendre())).toContain("DecisionDossier");
  });

  it.each([
    ["a_verifier", "Vérifier le dossier", "?onglet=dossier"],
    ["dossier_en_cours", "Envoyer le lien du dossier", "?onglet=contrat"],
    ["signe", "Voir les commissions", "?onglet=activite#commissions"],
  ])(
    "%s : UNE action principale « %s », qui mène à l'onglet du geste",
    async (statut, libelle, cible) => {
      d.statut = statut;
      const html = await rendre("echanges");
      expect(html.match(/admin-button-cta/g)).toHaveLength(1);
      expect(html).toContain(`href="/fr/console/apporteurs/${ID}${cible}"`);
      expect(html).toContain(libelle);
    },
  );

  it("dossier terminé : pas d'action principale", async () => {
    d.statut = "resilie";
    expect(await rendre("echanges")).not.toContain("admin-button-cta");
  });

  it("aucun ton « info » (bleu) dans l'en-tête", async () => {
    const html = await rendre("dossier");
    expect(html).not.toMatch(/info|blue-|sky-/);
  });

  it("anciennes adresses : ?onglet=resiliation ouvre « fin » par une redirection serveur", async () => {
    await expect(rendre("resiliation")).rejects.toThrow(
      `NEXT_REDIRECT /fr/console/apporteurs/${ID}?onglet=fin`,
    );
  });

  it("ancien onglet « Réseau » : redirigé vers « dossier » (le parrainage y est), aucune adresse ne casse", async () => {
    await expect(rendre("reseau")).rejects.toThrow(
      `NEXT_REDIRECT /fr/console/apporteurs/${ID}?onglet=dossier`,
    );
  });

  it("« Supports » : rien que le lien « Voir son espace » ; un rôle sans ce droit lit « réservé à l'administration »", async () => {
    d.role = "secretaire";
    expect(await rendre("supports")).toContain("Supports : réservé à l&#x27;administration");
  });

  it("« Documents » : ouvert à tout rôle qui ouvre la fiche", async () => {
    d.role = "secretaire";
    expect(await rendre("documents")).not.toContain("Documents : réservé");
  });

  it("onglet inconnu : l'onglet par défaut, sans erreur", async () => {
    d.statut = "a_verifier";
    expect(blocs(await rendre("nimporte-quoi"))).toContain("DecisionDossier");
  });
});

describe("fiche apporteur : D1 — le message de décision enveloppe tout l'onglet dossier", () => {
  it("la carte des pièces et la décision sont sous le même fournisseur", async () => {
    d.statut = "a_verifier";
    const html = await rendre("dossier");
    const debut = html.indexOf("data-bloc-decision");
    expect(debut).toBeGreaterThan(-1);
    const dedans = html.slice(debut);
    expect(dedans).toContain("[[DecisionDossier]]");
    expect(dedans).toContain("[[PiecesVerification");
    expect(dedans).toContain("[[HistoriquePieces]]");
  });
});

describe("fiche apporteur : D2 — lien « Résilier le contrat »", () => {
  it("dossier signé : le lien ouvre l'onglet fin ; sinon, pas de lien", async () => {
    d.statut = "signe";
    expect(await rendre("fin")).toContain(
      `resiliationHref=/fr/console/apporteurs/${ID}?onglet=fin#resiliation`,
    );
    d.statut = "a_verifier";
    expect(await rendre("fin")).toContain("resiliationHref=null");
  });
});

describe("fiche apporteur : D4 — droits (lecture gardée, gestes réservés)", () => {
  it.each(["secretaire", "responsable_qualite"])(
    "%s : garde l'accès en LECTURE au contrat et aux pièces (décision du 04/12/2026), sans les gestes",
    async (role) => {
      d.role = role;
      d.statut = "signe";
      d.historique = [
        {
          id: "aaaaaaaa-1111-4222-8333-444455556666",
          type: "cni",
          libelle: null,
          statut: "conforme",
          nomFichier: "cni.pdf",
          deposeeAt: new Date(),
          remplaceeAt: null,
          purgee: false,
          deposeePar: "apporteur",
        },
      ];
      const contrat = await rendre("contrat");
      expect(contrat).toContain(`/apporteurs/${ID}/contrat?quel=apporteur`);
      expect(contrat).toContain(`/apporteurs/${ID}/contrat?quel=signe`);
      const dossier = await rendre("dossier");
      // Aucun geste d'écriture : juger, déposer, corriger, décider.
      expect(dossier).toContain("[[PiecesVerification juger=false deposer=false]]");
      expect(dossier).not.toContain("[[DecisionDossier]]");
      expect(contrat).not.toContain("[[ChangerRegimeTva]]");
      expect(contrat).not.toContain("Changer le compte bancaire");
    },
  );

  it("secrétaire sur un dossier à vérifier : la décision est remplacée par « réservée à l'administration »", async () => {
    d.role = "secretaire";
    d.statut = "a_verifier";
    const html = await rendre("dossier");
    expect(html).not.toContain("[[DecisionDossier]]");
    expect(html).toContain("réservée à l&#x27;administration");
  });

  it("administrateur : tous les gestes", async () => {
    d.statut = "signe";
    expect(await rendre("dossier")).toContain("[[PiecesVerification juger=true deposer=true]]");
    expect(await rendre("contrat")).toContain("[[ChangerRegimeTva]]");
  });

  it.each(["reader", "editor"])(
    "rôle %s : la fiche est refusée, sur chaque onglet",
    async (role) => {
      d.role = role;
      for (const onglet of ["dossier", "contrat", "echanges", "connexions"]) {
        const html = await rendre(onglet);
        expect(html).toContain("n&#x27;est pas ouverte à votre rôle");
        expect(html).not.toContain("/contrat?");
        expect(html).not.toContain("/pieces/");
      }
    },
  );
});

describe("fiche apporteur : parcours « Changer le compte bancaire »", () => {
  it("le lien mène à la page « nouvelle » avec le paramètre `apporteur` que cette page lit", async () => {
    d.statut = "resilie";
    const html = await rendre("contrat");
    expect(html).toContain(
      `href="/fr/console/apporteurs/changements-de-compte/nouvelle?apporteur=${ID}"`,
    );
  });

  it("sous contrat : pas de lien, une phrase", async () => {
    d.statut = "signe";
    const html = await rendre("contrat");
    expect(html).not.toContain("changements-de-compte/nouvelle");
    expect(html).toContain("depuis son espace");
  });
});

describe("fiche apporteur : « Connexions » réservé à peutVoirConnexionsApporteur", () => {
  const AVEC = ["super_admin", "admin", "responsable_qualite", "secretaire"];
  const SANS = ["editor", "reader"];
  const onglets = (html: string): string[] =>
    [...html.slice(html.indexOf("admin-filter-tabs")).matchAll(/\?onglet=(\w+)"/g)].map(
      (m) => m[1] as string,
    );

  it.each(AVEC)("rôle %s : l'onglet, son contenu et la dernière connexion", async (role) => {
    d.role = role;
    d.resumeConnexions.mockResolvedValue({
      indisponible: false,
      derniere: null,
      visites30j: 0,
      echecs7j: 0,
      debutSuivi: new Date(),
    });
    const onglet = await rendre("connexions");
    expect(onglets(onglet)).toContain("connexions");
    expect(blocs(onglet)).toContain("ConnexionsEspace");
    expect(blocs(onglet)).toContain("DerniereConnexion");
    expect(d.lireConnexions).toHaveBeenCalledTimes(1);
  });

  it.each(SANS)("rôle %s : ni onglet, ni lecture, ni dernière connexion", async (role) => {
    d.role = role;
    const html = await rendre("connexions");
    expect(onglets(html)).not.toContain("connexions");
    expect(blocs(html)).not.toContain("ConnexionsEspace");
    expect(blocs(html)).not.toContain("DerniereConnexion");
    expect(d.lireConnexions).not.toHaveBeenCalled();
    expect(d.resumeConnexions).not.toHaveBeenCalled();
  });

  it("onglet inactif : la liste des connexions n'est pas lue", async () => {
    await rendre("dossier");
    expect(d.lireConnexions).not.toHaveBeenCalled();
  });
});

describe("onglet Dossier : activité du vendeur à domicile à vérifier", () => {
  const PHRASE =
    "Vendeur à domicile : vérifier que l&#x27;apport d&#x27;affaires figure dans l&#x27;activité déclarée";

  it.each(["47.99A", "4799a"])("code %s, avant contresignature : signalé", async (naf) => {
    d.statut = "a_verifier";
    d.codeNaf = naf;
    expect(await rendre("dossier")).toContain(PHRASE);
  });

  it("autre code : rien", async () => {
    d.statut = "a_verifier";
    expect(await rendre("dossier")).not.toContain("Vendeur à domicile");
  });

  it("contrat déjà contresigné : rien", async () => {
    d.statut = "signe";
    d.codeNaf = "47.99A";
    d.contresigneLe = new Date("2026-10-01T08:00:00Z");
    expect(await rendre("dossier")).not.toContain("Vendeur à domicile");
  });
});
