// « À faire maintenant » : les demandes d'appel qui attendent un geste, dans les deux accueils. Données FICTIVES.
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { lireDeclarationsDe } from "@/features/apporteurs-reseau/declaration-entreprise";

import type { ContexteEspace } from "../contexte";

const ID = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";
const JETON = "jeton-secret-de-test";

const h = vi.hoisted(() => ({
  compte: "normal" as string,
  lignes: [] as unknown[],
  panne: false,
  fiches: true,
  fenetre: false,
  requetes: [] as unknown[],
  virements: null as null | { indisponible?: boolean; liste?: unknown[] } | Error,
  commissions: true,
}));

vi.mock("@/lib/prisma", () => ({
  prisma: new Proxy(
    {},
    {
      get: (_c, modele) =>
        new Proxy(
          {},
          {
            get: (_m, methode) => async (args: { where?: { transmiseAt?: unknown } }) => {
              if (modele === "teamMemberDemande" && methode === "findMany") {
                if (!args.where?.transmiseAt) return [];
                h.requetes.push(args);
                if (h.panne) throw new Error("panne");
                return h.lignes;
              }
              return methode === "findMany" ? [] : methode === "count" ? 0 : null;
            },
          },
        ),
    },
  ),
}));
vi.mock("@/features/apporteurs-reseau/supports/interrupteur", () => ({
  supportsFichesActifs: () => h.fiches,
}));
vi.mock("@/server/equipe/interrupteurs", () => ({
  CLES_EQUIPE: { fenetreRappel: "f", gardeDemandes: "g", accordProvisoireSignature: "a" },
  interrupteurEquipeActif: async (cle: string) => cle === "f" && h.fenetre,
}));
vi.mock("server-only", () => ({}));
vi.mock("@/features/apporteurs-reseau/page-equipe-lecture", () => ({
  pageEquipeDemandable: async () => true,
}));
vi.mock("@/features/apporteurs-reseau/resiliation", () => ({
  lireResiliationEnCours: async () => ({
    dernierJourLe: "31 janvier 2027",
    dernierJourCourt: "31/01/2027",
    preavis: true,
  }),
}));
vi.mock("next/navigation", () => ({
  useParams: () => ({}),
  useRouter: () => ({ refresh: () => {}, push: () => {} }),
  usePathname: () => "/",
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
}));
vi.mock("@/features/apporteurs-reseau/donnees", () => ({
  vigilanceDemandeeA: vi.fn(async () => true),
}));
vi.mock("@/features/apporteurs-reseau/declaration-entreprise", () => ({
  lireDeclarationsDe: vi.fn(async () => [
    {
      id: "d1",
      denomination: "Boulangerie Martin",
      etat: "reservee",
      recueAt: new Date("2026-11-02T12:00:00Z"),
      jusquAu: new Date("2027-02-02T12:00:00Z"),
      prestation: null,
      horsGrille: false,
    },
  ]),
}));
vi.mock("@/features/apporteurs-reseau/changement-iban-espace-lecture", () => ({
  lireSectionCompte: vi.fn(async () => ({
    etat: { etat: h.compte },
    fin4: "1234",
    demandeId: null,
  })),
}));
vi.mock("@/features/apporteurs-reseau/challenge-donnees", () => ({
  lireEncartChallenge: vi.fn(async () => ({
    id: "0a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d",
    titre: "Challenge de novembre",
    produit: "journee-ia",
    seuil: 10,
    primeHtCents: 200_000,
    debutLe: "2026-11-01",
    finLe: "2026-11-30",
    paiementJusquAu: null,
  })),
  lireAnnonceChallenge: vi.fn(async () => ({
    id: "1b2c3d4e-5f6a-4b7c-8d9e-0f1a2b3c4d5e",
    titre: "Challenge de décembre",
    produit: "journee-ia",
    seuil: 5,
    primeHtCents: 100_000,
    debutLe: "2026-12-01",
    finLe: "2026-12-31",
    paiementJusquAu: null,
  })),
}));
vi.mock("@/features/apporteurs-reseau/interrupteur-mes-commissions", () => ({
  mesCommissionsActive: () => h.commissions,
}));
vi.mock("@/features/apporteurs-reseau/signaler", () => ({ signalerErreurReseau: () => {} }));
vi.mock("@/features/apporteurs-reseau/espace-commissions", () => ({
  lireEspaceCommissions: async () => {
    if (h.virements instanceof Error) throw h.virements;
    return {
      entreprises: [],
      horsEntreprise: [],
      pieces: [],
      tronque: false,
      virements: h.virements?.liste ?? [],
      ...(h.virements?.indisponible ? { virementsIndisponibles: true } : {}),
    };
  },
}));
vi.mock("@/features/apporteurs-reseau/stats-espace-lecture", () => ({
  lireStatsEspace: vi.fn(async () => ({
    periode: 12,
    mois: ["06", "07", "08", "09", "10", "11"].map((m, i) => ({
      cle: `2026-${m}`,
      libelle: m,
      verseCents: i * 10_000,
      declarees: i,
    })),
    entonnoir: { declarees: 0, validees: 0, reglees: 0, versees: 0 },
    parType: [],
    verseCentsPeriode: 150_000,
    maxVerseCents: 50_000,
    maxDeclarees: 5,
    tronque: false,
    vide: false,
  })),
}));
vi.mock("../../actions-deconnexion", () => ({ seDeconnecterAction: async () => {} }));

import { VueAccueil } from "../VueAccueil";

const APPORTEUR: ContexteEspace = {
  mode: "apporteur",
  id: ID,
  jeton: JETON,
  base: `/apporteur/dossier/${ID}/${JETON}`,
};
const CONSOLE: ContexteEspace = {
  mode: "console",
  id: ID,
  base: "/fr/admin-test/apporteurs/" + ID + "/espace",
};
const dossier = {
  id: ID,
  prenom: "Marie",
  nom: "Dupont",
  statut: "signe",
  ibanSaisi: false,
  regimeTva: "assujetti",
  declarations: {},
  pieces: [],
  aContratSigne: false,
} as unknown as Parameters<typeof VueAccueil>[0]["dossier"];

const LIGNE = "Une demande d&#x27;appel vous attend";
const LIEN = `href="${APPORTEUR.base}/demandes"`;
const DANS_2H = () => new Date(Date.now() + 2 * 3_600_000);
const HIER = () => new Date(Date.now() - 24 * 3_600_000);
const ligne = (extra: Record<string, unknown> = {}) => ({
  memberId: null,
  regime: "appel_v4",
  creeAt: new Date(),
  appelEtat: null,
  appelPrisAt: null,
  appelJusquAt: null,
  appelProlongations: null,
  appelContactId: null,
  repriseAt: null,
  gardeJusquAt: DANS_2H(),
  promesseClientAt: new Date(),
  ...extra,
});

const accueil = async (c: ContexteEspace = APPORTEUR) =>
  renderToStaticMarkup((await VueAccueil({ dossier, contexte: c })) ?? <></>);

beforeEach(() => {
  h.lignes = [];
  h.panne = false;
  h.fenetre = false;
  h.requetes = [];
  h.virements = null;
  h.commissions = true;
});

describe.each([
  ["accueil simplifié", true],
  ["accueil complet", false],
])("%s", (_nom, fiches) => {
  beforeEach(() => {
    h.fiches = fiches;
  });

  it.each([
    ["offre encore prenable", ligne()],
    [
      "demande prise sans résultat",
      ligne({ appelEtat: "option", appelPrisAt: new Date(), appelJusquAt: DANS_2H() }),
    ],
    [
      "essai noté, pas de résultat",
      ligne({
        appelEtat: "essai",
        appelProlongations: 1,
        appelPrisAt: new Date(),
        appelJusquAt: DANS_2H(),
      }),
    ],
  ])("%s : une ligne, en tête, vers « Demandes reçues »", async (_cas, l) => {
    h.lignes = [l];
    const html = await accueil();
    const bloc = html.slice(html.indexOf("À faire maintenant"));
    expect(bloc).toContain(LIGNE);
    expect(bloc).toContain(LIEN);
    expect(bloc.indexOf(LIGNE)).toBeLessThan(bloc.indexOf("<li", bloc.indexOf("<li") + 1) >>> 0);
    expect(html).toContain("Demandes reçues");
  });

  it.each([
    ["offre passée", ligne({ gardeJusquAt: HIER() })],
    ["demande reprise", ligne({ repriseAt: HIER() })],
    ["résultat noté", ligne({ appelEtat: "contact", appelContactId: "c", appelPrisAt: HIER() })],
  ])("%s : pas de ligne, mais le lien reste", async (_cas, l) => {
    h.lignes = [l];
    const html = await accueil();
    expect(html).not.toContain(LIGNE);
    expect(html).toContain(LIEN);
  });

  it("aucune demande : ni ligne ni lien", async () => {
    const html = await accueil();
    expect(html).not.toContain(LIGNE);
    expect(html).not.toContain(LIEN);
  });

  it("ancienne demande seule, rubrique fermée : aucun lien vers une page introuvable", async () => {
    h.lignes = [ligne({ regime: null })];
    expect(await accueil()).not.toContain(LIEN);
    h.fenetre = true;
    expect(await accueil()).toContain(LIEN);
  });

  it("lecture en panne : l'accueil s'affiche et n'affirme rien", async () => {
    h.panne = true;
    const html = await accueil();
    expect(html).toContain("Marie");
    expect(html).not.toContain(LIGNE);
    expect(html).not.toContain(LIEN);
  });

  it("une seule requête, bornée, sur les demandes transmises de cette personne", async () => {
    h.lignes = [ligne({ appelEtat: "option", appelPrisAt: new Date(), appelJusquAt: DANS_2H() })];
    await accueil();
    expect(h.requetes).toHaveLength(1);
    expect(h.requetes[0]).toMatchObject({
      where: { apporteurId: ID, transmiseAt: { not: null } },
      take: 50,
    });
  });

  it("console : aucune lecture, aucune ligne, aucun lien d'action", async () => {
    h.lignes = [ligne()];
    const html = await accueil(CONSOLE);
    expect(html).not.toContain(LIGNE);
    expect(html).not.toContain("/demandes");
    expect(h.requetes).toHaveLength(0);
  });
});

describe.each([
  ["accueil simplifié", true, "Aucun virement prévu pour le moment."],
  ["accueil complet", false, "—"],
])("prochain virement, %s", (_nom, fiches, aucun) => {
  const INDISPONIBLE = "indisponible pour le moment";
  beforeEach(() => {
    h.fiches = fiches;
  });

  it("lecture complète, rien à venir : « aucun », jamais « indisponible »", async () => {
    const html = await accueil();
    expect(html).toContain(aucun);
    expect(html).not.toContain(INDISPONIBLE);
  });

  it.each([
    ["liste coupée ou examen illisible", { indisponible: true }],
    ["lecture impossible", new Error("panne")],
  ])("%s : « indisponible », jamais « aucun », la page s'affiche", async (_cas, v) => {
    h.virements = v;
    const html = await accueil();
    expect(html).toContain("Marie");
    expect(html).toContain(INDISPONIBLE);
    expect(html).not.toContain("Aucun virement");
  });

  it("« Mes commissions » éteint : rien sur le virement", async () => {
    h.commissions = false;
    const html = await accueil();
    expect(html).not.toContain("Prochain virement");
    expect(html).not.toContain("Aucun virement");
  });
});

describe.each([
  ["accueil simplifié", true],
  ["accueil complet", false],
])("entreprise de nouveau disponible, %s", (_nom, fiches) => {
  const declaration = (n: number, extra: Record<string, unknown> = {}) => ({
    id: `d${n}`,
    denomination: `Entreprise Inventée ${n}`,
    etat: "reservee" as const,
    recueAt: new Date("2026-11-02T12:00:00Z"),
    jusquAu: new Date("2027-02-02T12:00:00Z"),
    prestation: null,
    horsGrille: false,
    joursRestants: null as number | null,
    ...extra,
  });
  const libre = (n: number) =>
    declaration(n, {
      etat: "en_attente",
      jusquAu: null,
      redeclarableJusquAu: new Date("2027-01-20T22:59:59Z"),
    });

  beforeEach(() => {
    h.fiches = fiches;
  });

  it("ancienne, derrière 3 déclarations plus récentes : elle reste à l'accueil, en tête", async () => {
    vi.mocked(lireDeclarationsDe).mockResolvedValueOnce([
      declaration(1),
      declaration(2),
      declaration(3),
      libre(4),
    ]);
    const html = await accueil();
    expect(html).toContain("Entreprise Inventée 4");
    expect(html.indexOf("Entreprise Inventée 4")).toBeLessThan(
      html.indexOf("Entreprise Inventée 1"),
    );
    // Toujours trois cartes : la plus ancienne des autres cède sa place.
    expect(html).not.toContain("Entreprise Inventée 3");
  });

  it("plus de trois de nouveau disponibles : toutes affichées", async () => {
    vi.mocked(lireDeclarationsDe).mockResolvedValueOnce([
      declaration(1),
      libre(2),
      libre(3),
      libre(4),
      libre(5),
    ]);
    const html = await accueil();
    for (const n of [2, 3, 4, 5]) expect(html).toContain(`Entreprise Inventée ${n}`);
    expect(html).not.toContain("Entreprise Inventée 1");
  });
});
