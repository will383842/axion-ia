// Lot 5-E7 : « Premiers pas » et « Carte de l'année » sur l'Accueil V10. Données et montants INVENTÉS.
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  lignes: [] as Array<Record<string, unknown>>,
  avancement: vi.fn(),
  primes: vi.fn(),
}));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    challengeApporteur: { findMany: vi.fn(async () => h.lignes) },
    challengePrime: { findMany: h.primes },
  },
}));
vi.mock("@/features/apporteurs-reseau/acceptation-reglement", () => ({
  etatAcceptation: vi.fn(async () => ({ demandee: false })),
  reglementsAAccepter: vi.fn(async () => []),
}));
vi.mock("@/features/apporteurs-reseau/challenge-donnees", () => ({
  // Comme la vraie lecture : « Premiers pas » est tu, sauf pour qui écrit la période de la personne.
  lireAfficheChallenge: vi.fn(
    async (id: string, _jour: string, _suspendu?: boolean, deChacun?: boolean) => {
      const l = h.lignes.find((x) => x.id === id);
      return l && (l.niveau !== "demarrage" || deChacun) ? l.vue : null;
    },
  ),
}));
vi.mock("@/features/apporteurs-reseau/challenge-paliers", () => ({
  lirePaliers: vi.fn(
    async (l: Array<{ id: string }>) =>
      new Map(
        l.map((c) => [
          c.id,
          [
            { marche: 1, seuil: 3, montantHtCents: 11100 },
            { marche: 2, seuil: 5, montantHtCents: 33300 },
          ],
        ]),
      ),
  ),
}));
vi.mock("@/features/apporteurs-reseau/challenge-avancement", () => ({
  avancementChallenge: h.avancement,
}));

import type {
  LigneAvancement,
  MarcheAvancement,
} from "@/features/apporteurs-reseau/challenge-avancement";
import type { VueEncartChallenge } from "@/features/apporteurs-reseau/challenge-donnees";
import { INTERDITS_V10_TEXTES } from "../../__tests__/interdits";
import { lireVosChallenges } from "../lecture";
import { horsPremiersPas, PremiersPasPremierJour } from "../PremiersPas";
import { VosChallenges } from "../VosChallenges";

const A = "aaaaaaaa-0000-4000-8000-000000000001";
const MAINTENANT = new Date("2027-04-10T10:00:00Z");
const contexte = {
  mode: "apporteur" as const,
  id: A,
  jeton: "j",
  base: `/apporteur/dossier/${A}/j`,
};

const challenge = (id: string, niveau: string, titre: string) => ({
  id,
  version: 1,
  niveau,
  seuil: 3,
  primeHtCents: 11100,
  statut: "publie",
  archiveAt: null,
  vue: {
    id,
    titre,
    produit: "journee-ia",
    seuil: 3,
    primeHtCents: 11100,
    debutLe: niveau === "annuel" ? "2027-01-01" : "2027-03-01",
    finLe: "2027-12-31",
    paiementJusquAu: "2028-02-15",
    affiche: null,
  },
});
const DEMARRAGE = {
  ...challenge("c-pp", "demarrage", "Premiers pas essai"),
  dureeIndividuelleJours: 120,
};
const CARTE = challenge("c-an", "annuel", "Carte essai");

const marche = (p: Partial<MarcheAvancement> = {}): MarcheAvancement => ({
  marche: 1,
  seuil: 3,
  montantHtCents: 11100,
  etat: "en_cours",
  validableAPartirDe: null,
  verseeAuPlusTard: null,
  verseeLe: null,
  ...p,
});
const ligne = (p: Partial<LigneAvancement> = {}): LigneAvancement => ({
  challengeId: "x",
  titre: "x",
  typeLigne: "marches",
  periode: { debutLe: "2027-03-10", finLe: "2027-07-08", libelle: null, close: false },
  releve: { nombre: 0, lignes: [] },
  marches: [],
  prime: null,
  totalEnregistreHtCents: null,
  cumulMention: false,
  ...p,
});
const releves = (parId: Record<string, LigneAvancement>) =>
  h.avancement.mockImplementation(async (_a: string, id: string) =>
    parId[id] ? { etat: "ok", ligne: parId[id] } : { etat: "absent" },
  );
const texte = (s: string) =>
  s
    .replace(/<[^>]+>/g, " ")
    .replace(/&#x27;/g, "'")
    .replace(/\s+/g, " ");
async function rendre(maintenant = MAINTENANT) {
  const l = await lireVosChallenges(A, maintenant);
  return renderToStaticMarkup(<VosChallenges challenges={l ?? []} contexte={contexte} />);
}

beforeEach(() => {
  vi.clearAllMocks();
  process.env.APPORTEUR_CHALLENGES_ESPACE_ENABLED = "true";
  process.env.APPORTEUR_CHALLENGES_PALIERS_ENABLED = "true";
  h.primes.mockResolvedValue([]);
  h.lignes = [DEMARRAGE];
  releves({});
});
afterEach(() => {
  delete process.env.APPORTEUR_CHALLENGES_ESPACE_ENABLED;
  delete process.env.APPORTEUR_CHALLENGES_PALIERS_ENABLED;
});

describe("Premiers pas", () => {
  it("pas commencé pour la personne (aucun relevé) : aucune carte", async () => {
    expect(await rendre()).not.toContain("Premiers pas essai");
  });

  it("interrupteur des paliers éteint : rien n'est lu", async () => {
    delete process.env.APPORTEUR_CHALLENGES_PALIERS_ENABLED;
    expect(await lireVosChallenges(A, MAINTENANT)).toBeNull();
    expect(h.avancement).not.toHaveBeenCalled();
  });

  it("sa période, « Contrat signé » sans somme, tous les niveaux", async () => {
    releves({ "c-pp": ligne() });
    const rendu = await rendre();
    const t = texte(rendu);
    expect(t).toContain(
      "Vos 120 premiers jours\u00a0: du 10 mars au 8 juillet 2027".replace("\u00a0", " "),
    );
    expect(t).not.toContain("31 décembre 2027");
    expect(t).not.toContain("15 février 2028");
    expect(t).toContain("Le client paie en entier, dans le délai du règlement.");
    expect(t).toContain("✓ Contrat signé");
    expect(rendu.match(/data-marche="neutre"/g)).toHaveLength(2);
    expect(t).not.toMatch(/Prime enregistrée|Prime en tout|!/);
  });

  it("sa période finie, même si le challenge court toujours : terminée et repliée", async () => {
    releves({ "c-pp": ligne() });
    const t = texte(await rendre(new Date("2027-08-01T10:00:00Z")));
    expect(t).toContain("Période terminée le 8 juillet 2027");
    expect(t).toContain("Challenges terminés");
  });

  it("finie depuis longtemps sans rien en attente : plus de carte", async () => {
    releves({ "c-pp": ligne() });
    expect(await lireVosChallenges(A, new Date("2027-12-01T10:00:00Z"))).toEqual([]);
  });

  it("source illisible : aucune période inventée", async () => {
    h.avancement.mockResolvedValue({ etat: "indisponible" });
    const t = texte(await rendre());
    expect(t).toContain("Mise à jour en cours");
    expect(t).not.toMatch(/premiers jours :|Votre période|Contrat signé|facturées entre/);
  });

  it("source illisible avant le premier jour : rien n'est annoncé", async () => {
    h.avancement.mockResolvedValue({ etat: "indisponible" });
    expect(await lireVosChallenges(A, new Date("2027-02-25T10:00:00Z"))).toEqual([]);
  });

  it("premier jour : la carte est là, et sa règle n'est pas redite par « Prime du mois »", async () => {
    releves({ "c-pp": ligne() });
    const l = await lireVosChallenges(A, MAINTENANT);
    const rendu = renderToStaticMarkup(
      <PremiersPasPremierJour challenges={l} contexte={contexte} />,
    );
    expect(rendu).toContain("data-premiers-pas");
    const encart = { ...DEMARRAGE.vue, autres: [CARTE.vue] } as unknown as VueEncartChallenge;
    expect(horsPremiersPas(encart, l)?.id).toBe("c-an");
    expect(horsPremiersPas(DEMARRAGE.vue as unknown as VueEncartChallenge, l)).toBeNull();
    expect(horsPremiersPas(encart, null)).toBe(encart);
  });
});

describe("Carte de l'année", () => {
  beforeEach(() => {
    h.lignes = [CARTE];
  });

  it("rien d'atteint : la règle en une phrase, aucun niveau en liste", async () => {
    releves({ "c-an": ligne() });
    const rendu = await rendre();
    expect(rendu).not.toContain("data-marche=");
    expect(texte(rendu)).toContain("lui seul fait foi");
    expect(texte(rendu)).not.toContain("À partir de 3 Journées IA comptées :");
  });

  it("un niveau passé : lui seul, jamais le suivant, et le total", async () => {
    releves({
      "c-an": ligne({
        marches: [marche()],
        prime: { etat: "enregistree", montantHtCents: 11100 },
        totalEnregistreHtCents: 11100,
      }),
    });
    const rendu = await rendre();
    const t = texte(rendu);
    expect(rendu.match(/data-marche=/g)).toHaveLength(1);
    expect(t).toContain("Prime en tout : 111 € HT");
    expect(t).not.toContain("À partir de 5 Journées IA comptées :");
    expect(t).not.toMatch(/il vous reste|\d+ sur \d+/i);
    for (const [nom, r] of INTERDITS_V10_TEXTES) expect(t, nom).not.toMatch(r);
  });
});
