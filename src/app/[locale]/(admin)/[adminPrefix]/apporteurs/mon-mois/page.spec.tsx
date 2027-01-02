// Page « Mon mois » : les exemples du lot (primes, sommes et personnes INVENTÉES). Les lectures sont
// simulées ici ; leur égalité avec les pages d'origine est jouée sur Postgres réel
// (`tests/integration/apporteurs/mon-mois-postgres.spec.ts`).
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  role: "super_admin" as string,
  primes: [] as unknown[],
  lues: null as unknown,
  releves: null as unknown,
  virements: null as unknown,
  panne: new Set<string>(),
  lectures: [] as string[],
}));

vi.mock("@/auth", () => ({ auth: async () => ({ user: { id: "u1", role: h.role } }) }));
vi.mock("@/lib/prisma", () => ({ prisma: {} }));
vi.mock("@sentry/nextjs", () => ({ captureException: vi.fn() }));
vi.mock("next/navigation", () => ({
  redirect: (u: string) => {
    throw new Error(`redirection ${u}`);
  },
  notFound: () => {
    throw new Error("introuvable");
  },
  useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }),
}));
vi.mock("@/features/apporteurs-reseau/actions-primes-lot", () => ({
  validerPrimesEnLotAction: vi.fn(),
}));
vi.mock("@/features/apporteurs-reseau/releve-mensuel/actions-envoi", () => ({
  envoyerATousAction: vi.fn(),
  renvoyerEchecsAction: vi.fn(),
  envoyerRectificatifAction: vi.fn(),
}));
vi.mock("@/features/apporteurs-reseau/actions-commissions", () => ({
  marquerVerseAction: vi.fn(),
  ouvrirRibAVirerAction: vi.fn(),
  qualifierCommissionAction: vi.fn(),
}));
vi.mock("@/app/[locale]/(admin)/[adminPrefix]/apporteurs/commissions/fiches-factures", () => ({
  lireFichesDesFactures: async () => new Map(),
}));
vi.mock("@/app/[locale]/(admin)/[adminPrefix]/apporteurs/challenges/primes/donnees", () => ({
  lirePrimesATraiter: async () => {
    h.lectures.push("primes");
    if (h.panne.has("primes")) throw new Error("panne");
    return h.primes;
  },
}));
vi.mock("@/features/apporteurs-reseau/mon-mois-lecture", async (original) => {
  const vrai = await original<typeof import("@/features/apporteurs-reseau/mon-mois-lecture")>();
  return {
    ...vrai,
    lirePrimesDuMois: async () => h.lues,
    lireRelevesDuMois: async () => {
      if (h.panne.has("releves")) throw new Error("panne");
      return h.releves;
    },
    lireVirementsDuMois: async () => {
      if (h.panne.has("virements")) throw new Error("panne");
      return h.virements;
    },
  };
});

import Page from "./page";

const rendre = async () =>
  renderToStaticMarkup(await Page({ params: Promise.resolve({ adminPrefix: "x" }) }));

const prete = (n: number, montantCents: number, autre: Record<string, unknown> = {}) => ({
  cle: `p${n}-a_valider`,
  id: `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`,
  challengeId: "11111111-1111-4111-8111-111111111111",
  challenge: "Challenge inventé",
  nom: `Personne ${String(n).padStart(2, "0")}`,
  precision: null,
  cas: "a_valider",
  montantCents,
  nbJournees: 2,
  atteintLe: "12/01/2027",
  verifiable: null,
  dernierControle: null,
  ...autre,
});

const releves = (autre: Record<string, unknown> = {}) => ({
  periode: "2027-01",
  cartes: {
    periode: "2027-01",
    apporteursSignes: 3,
    avecMouvement: 2,
    facturesHtCents: 12_300,
    viresTtcCents: 4_500,
    enAttenteHtCents: 0,
    cumulAnneeHtCents: 12_300,
    source: "releves",
  },
  anomalies: [],
  aEnvoyer: 2,
  dejaEnvoyes: 0,
  echecs: 0,
  bloque: false,
  origines: 2,
  toutEnvoyeAt: null,
  ...autre,
});

const virementsLus = (personnes: unknown[] = []) => ({
  lu: {
    mois: "2027-01",
    moisVersement: "2027-02",
    fenetre: { premier: "2027-02-01", dernier: "2027-02-08" },
    reference: "Axion-IA.com 01/2027",
    personnes,
    totalCents: 0,
    aPart: [],
    arrive: [],
    dejaVire: [],
    primesAValider: 0,
  },
  examens: [],
  seuls: [],
});

const personne = () => ({
  apporteurId: "22222222-2222-4222-8222-222222222222",
  apporteur: "Personne 09",
  siren: null,
  gelee: false,
  compteFin4: null,
  precedentFin4: null,
  repriseEnAttenteCents: 0,
  groupees: [
    {
      numero: "AXI-APP-2027-0001",
      apporteurId: "22222222-2222-4222-8222-222222222222",
      apporteur: "Personne 09",
      totalCents: 7_000,
      lignes: 1,
      emissionAt: new Date("2027-01-15T10:00:00Z"),
      mois: "2027-01",
      echeance: new Date("2027-02-14T12:00:00Z"),
      echeanceDepassee: false,
      echeanceAvantFinDePeriode: false,
      avoirs: [],
      recue: false,
    },
  ],
  totalGroupeCents: 7_000,
  autres: [],
});

const cases = (html: string) => [...html.matchAll(/type="checkbox"[^>]*name="prime"/g)].length;
const boutons = (html: string) => [...html.matchAll(/<button[^>]*>/g)].length;

beforeEach(() => {
  for (const nom of ["CONSOLE", "PRIMES", "PALIERS"])
    vi.stubEnv(`APPORTEUR_CHALLENGES_${nom}_ENABLED`, "true");
  vi.stubEnv("APPORTEUR_VERSEMENT_MENSUEL_ENABLED", "true");
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2027-02-01T08:00:00Z"));
  h.role = "super_admin";
  h.primes = [{}];
  h.lues = { pretes: [], attente: [] };
  h.releves = releves({ aEnvoyer: 0, origines: 0 });
  h.virements = virementsLus();
  h.panne.clear();
  h.lectures.length = 0;
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.useRealTimers();
});

describe("/apporteurs/mon-mois", () => {
  it("trois blocs numérotés et le rappel du virement", async () => {
    const html = await rendre();
    for (const titre of [
      "1. Valider les primes",
      "2. Envoyer les relevés",
      "3. Faire les virements",
    ])
      expect(html).toContain(titre);
    expect(html).toContain(
      "Le virement se fait à votre banque. Ici, vous notez seulement qu&#x27;il est fait.",
    );
  });

  it("3 primes prêtes et 1 en attente : trois cases, 150 €, la quatrième à part avec sa date", async () => {
    h.lues = {
      pretes: [prete(1, 4_000), prete(2, 5_000), prete(3, 6_000)],
      attente: [
        prete(4, 7_000, {
          raison: "En attente : une vente de janvier attend son paiement.",
          atteintLe: "20/01/2027",
        }),
      ],
    };
    const html = await rendre();
    expect(cases(html)).toBe(3);
    expect(html).toContain("150 €");
    expect(html).not.toContain("220 €");
    expect(html).toContain('value="00000000-0000-4000-8000-000000000001:2:4000"');
    // Jamais cochée d'avance : cocher, c'est attester l'origine.
    expect(html).not.toMatch(/name="prime"[^>]*checked/);
    expect(html).toContain("Origine contrôlée");
    expect(html).toContain("Personne 04");
    expect(html).toContain("une vente de janvier attend son paiement");
    expect(html).toContain("20/01/2027");
    expect(html).not.toContain("000000000004:2:7000");
    expect(html).toContain("Valider les primes cochées");
  });

  it("35 primes prêtes : 30 proposées, « 5 autres ensuite »", async () => {
    h.lues = {
      pretes: Array.from({ length: 35 }, (_, i) => prete(i + 1, 1_000)),
      attente: [],
    };
    const html = await rendre();
    expect(cases(html)).toBe(30);
    expect(html).toContain("5 autres ensuite");
    expect(html).toContain("350 €");
  });

  it("une prime refusée au lot précédent reste, avec son motif", async () => {
    h.lues = {
      pretes: [prete(1, 4_000, { dernierControle: "Accord pas encore donné." })],
      attente: [],
    };
    const html = await rendre();
    expect(cases(html)).toBe(1);
    expect(html).toContain("Accord pas encore donné.");
  });

  it("relevés prêts : la confirmation à taper et le bouton d'envoi", async () => {
    h.releves = releves();
    const html = await rendre();
    expect(html).toContain('name="confirmation"');
    expect(html).toContain("Envoyer les relevés à tout le monde");
    expect(html).toContain("123 €");
  });

  it("relevés pas préparés : « Préparation en cours », aucun bouton d'envoi", async () => {
    h.releves = releves({ aEnvoyer: 0, origines: 0, bloque: true });
    const html = await rendre();
    expect(html).toContain("Préparation en cours");
    expect(html).not.toContain("Envoyer les relevés à tout le monde");
    expect(html).not.toContain('name="confirmation"');
  });

  it("un virement par personne, noté par le geste existant", async () => {
    h.virements = virementsLus([personne()]);
    const html = await rendre();
    expect(html).toContain('data-personne="22222222-2222-4222-8222-222222222222"');
    expect(html).toContain("Virement fait");
    expect(html).toContain('name="attenduCents" value="7000"');
  });

  it("rôle sans droit d'agir : lecture seule, aucun bouton ni case", async () => {
    for (const role of ["responsable_qualite"]) {
      h.role = role;
      h.lues = { pretes: [prete(1, 4_000)], attente: [] };
      h.releves = releves();
      h.virements = virementsLus([personne()]);
      h.lectures.length = 0;
      const html = await rendre();
      expect(boutons(html), role).toBe(0);
      expect(cases(html), role).toBe(0);
      expect(html).not.toContain('name="confirmation"');
      // Les noms des primes sont réservés : ils ne sont ni lus ni montrés.
      expect(html).not.toContain("Personne 01");
      expect(h.lectures, role).toEqual([]);
      expect(html).toContain("3. Faire les virements");
      expect(html).not.toContain("Rien à valider");
    }
  });

  it("lecteur : la rubrique lui est fermée, rien n'est lu", async () => {
    h.role = "reader";
    const html = await rendre();
    expect(html).toContain("Cet écran ne vous est pas ouvert");
    expect(boutons(html)).toBe(0);
    expect(h.lectures).toEqual([]);
  });

  it("administrateur : il envoie et note, mais ne valide pas les primes", async () => {
    h.role = "admin";
    h.lues = { pretes: [prete(1, 4_000)], attente: [] };
    h.releves = releves();
    const html = await rendre();
    expect(cases(html)).toBe(0);
    expect(html).toContain("Personne 01");
    expect(html).toContain("Envoyer les relevés à tout le monde");
  });

  it.each(["primes", "releves", "virements"])(
    "lecture en panne (%s) : « Mise à jour en cours » dans ce bloc seul",
    async (bloc) => {
      h.panne.add(bloc);
      const html = await rendre();
      expect(html.match(/Mise à jour en cours/g)).toHaveLength(1);
      expect(html).toContain("1. Valider les primes");
      expect(html).toContain("3. Faire les virements");
      expect(html).not.toContain("Rien à valider, rien à envoyer, rien à virer.");
    },
  );

  it("rien à faire : la phrase et la date de la dernière lecture", async () => {
    const html = await rendre();
    expect(html).toContain("Rien à valider, rien à envoyer, rien à virer.");
    expect(html).toContain("1 février 2027 à 09:00");
    expect(html).not.toContain("Mise à jour en cours");
    // Aucun geste d'ensemble.
    expect(html).not.toMatch(/tout faire|Tout valider/i);
  });

  it("versement mensuel éteint : renvoi à la page des commissions, jamais « rien à faire »", async () => {
    vi.stubEnv("APPORTEUR_VERSEMENT_MENSUEL_ENABLED", "false");
    const html = await rendre();
    expect(html).toContain('href="/fr/x/apporteurs/commissions"');
    expect(html).not.toContain("Rien à valider, rien à envoyer, rien à virer.");
  });

  it("le nombre d'un lot est celui de l'action", async () => {
    const { readFileSync } = await import("node:fs");
    const source = readFileSync("src/features/apporteurs-reseau/actions-primes-lot.ts", "utf8");
    const { MAXIMUM_DU_LOT } = await import("@/features/apporteurs-reseau/mon-mois-lecture");
    expect(source).toContain(`const MAXIMUM = ${MAXIMUM_DU_LOT};`);
  });

  it("aucune action neuve : la page et sa lecture n'exportent aucun « use server »", async () => {
    const { readFileSync, readdirSync } = await import("node:fs");
    const dossier = "src/app/[locale]/(admin)/[adminPrefix]/apporteurs/mon-mois";
    const fichiers = [
      ...readdirSync(dossier).map((f) => `${dossier}/${f}`),
      "src/features/apporteurs-reseau/mon-mois-lecture.ts",
    ].filter((f) => !f.endsWith(".spec.tsx"));
    for (const f of fichiers)
      expect(readFileSync(f, "utf8"), f).not.toMatch(/^\s*["']use server["']/m);
  });
});
