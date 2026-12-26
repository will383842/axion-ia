// Lots 5-E5 et 5-E6 : « Vos challenges » sur l'Accueil V10. Données et montants INVENTÉS.
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  lignes: [] as Array<Record<string, unknown>>,
  findMany: vi.fn(),
  etat: vi.fn(),
  avancements: vi.fn(),
}));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/prisma", () => ({ prisma: { challengeApporteur: { findMany: h.findMany } } }));
vi.mock("@/features/apporteurs-reseau/acceptation-reglement", () => ({ etatAcceptation: h.etat }));
vi.mock("@/features/apporteurs-reseau/challenge-donnees", () => ({
  lireAfficheChallenge: vi.fn(async (id: string) => h.lignes.find((l) => l.id === id)?.vue ?? null),
}));
vi.mock("@/features/apporteurs-reseau/challenge-paliers", () => ({
  lirePaliers: vi.fn(
    async (l: Array<{ id: string }>) =>
      new Map(
        l.map((c) => [
          c.id,
          [
            { marche: 1, seuil: 2, montantHtCents: 11100 },
            { marche: 2, seuil: 4, montantHtCents: 33300 },
          ],
        ]),
      ),
  ),
}));
vi.mock("../avancement", () => ({ lireAvancements: h.avancements }));

import { INTERDITS_V10_TEXTES } from "../../__tests__/interdits";
import type { ContexteEspace } from "../../../_vues/contexte";
import type { AvancementChallenge } from "../avancement";
import { lireVosChallenges } from "../lecture";
import { VosChallenges } from "../VosChallenges";

const A = "aaaaaaaa-0000-4000-8000-000000000001";
const B = "bbbbbbbb-0000-4000-8000-000000000002";
// La liste de l'espace actuel, LUE dans sa garde (l'importer rejouerait toute sa suite).
const GARDE = readFileSync(join(__dirname, "../../../l-espace-ne-compare-jamais.spec.ts"), "utf8");
const [, SOURCE] = /INTERDITS_ESPACE =\s*\/(.*)\/i;/.exec(GARDE) ?? [];
const INTERDITS_ESPACE = new RegExp(SOURCE!, "i");
const MAINTENANT = new Date("2027-01-22T10:00:00Z");

const challenge = (id: string, titre: string, debutLe: string, finLe: string) => ({
  id,
  version: 1,
  niveau: "mensuel",
  seuil: 2,
  primeHtCents: 11100,
  statut: "publie",
  archiveAt: null,
  vue: {
    id,
    titre,
    produit: "journee-ia",
    seuil: 2,
    primeHtCents: 11100,
    debutLe,
    finLe,
    paiementJusquAu: null,
    affiche: null,
  },
});

const DECEMBRE = challenge("c-dec", "Décembre essai", "2026-12-01", "2026-12-31");
const JANVIER = challenge("c-jan", "Janvier essai", "2027-01-01", "2027-01-31");
const FEVRIER = challenge("c-fev", "Février essai", "2027-02-01", "2027-02-28");

const avancement = (p: Partial<AvancementChallenge> = {}): AvancementChallenge => ({
  journees: [],
  marches: [],
  totalHtCents: null,
  primeRefusee: null,
  majLe: "2027-01-22",
  ...p,
});

const contexte = (id: string): ContexteEspace => ({
  mode: "apporteur",
  id,
  jeton: "jeton-essai",
  base: `/apporteur/dossier/${id}/jeton-essai`,
});

async function html(apporteur = A, ctx: ContexteEspace = contexte(apporteur)): Promise<string> {
  const l = await lireVosChallenges(apporteur, MAINTENANT);
  return renderToStaticMarkup(<VosChallenges challenges={l ?? []} contexte={ctx} />);
}
const texte = (s: string) =>
  s
    .replace(/<[^>]+>/g, " ")
    .replace(/&#x27;/g, "'")
    .replace(/\s+/g, " ");

beforeEach(() => {
  vi.clearAllMocks();
  process.env.APPORTEUR_CHALLENGES_ESPACE_ENABLED = "true";
  process.env.APPORTEUR_CHALLENGES_PALIERS_ENABLED = "true";
  h.lignes = [FEVRIER, JANVIER, DECEMBRE];
  h.findMany.mockImplementation(async () => h.lignes);
  h.etat.mockResolvedValue({ demandee: false });
  h.avancements.mockResolvedValue(new Map());
});
afterEach(() => {
  delete process.env.APPORTEUR_CHALLENGES_ESPACE_ENABLED;
  delete process.env.APPORTEUR_CHALLENGES_PALIERS_ENABLED;
});

describe("éteint", () => {
  it.each(["APPORTEUR_CHALLENGES_ESPACE_ENABLED", "APPORTEUR_CHALLENGES_PALIERS_ENABLED"])(
    "%s absent : null, rien n'est lu",
    async (cle) => {
      delete process.env[cle];
      expect(await lireVosChallenges(A, MAINTENANT)).toBeNull();
      expect(h.findMany).not.toHaveBeenCalled();
      expect(h.avancements).not.toHaveBeenCalled();
    },
  );
  it("panne de lecture : null", async () => {
    h.findMany.mockRejectedValue(new Error("panne"));
    expect(await lireVosChallenges(A, MAINTENANT)).toBeNull();
  });
});

describe("les états écrits", () => {
  it("aucun challenge", async () => {
    h.lignes = [];
    expect(texte(await html())).toContain("Aucun challenge n'est publié en ce moment.");
  });

  it("plusieurs à la fois : en cours, à venir, puis fini ; décembre et janvier sans accord", async () => {
    const t = texte(await html());
    expect(t.indexOf("Janvier essai")).toBeLessThan(t.indexOf("Février essai"));
    expect(t.indexOf("Février essai")).toBeLessThan(t.indexOf("Décembre essai"));
    expect(t).toContain("Période terminée le 31 décembre 2026");
    expect(t).toContain("2 Journées IA comptées : 111 € HT en tout");
    expect(t).not.toContain("Accepter le règlement");
    expect(t).not.toContain("Prime enregistrée");
  });

  it("sans données d'avancement : ni Journée, ni zéro, ni prime", async () => {
    const t = texte(await html());
    expect(t).not.toMatch(/Vos Journées IA comptées|Aucune Journée|Primes en tout|Mis à jour/);
  });

  it("prime enregistrée : la marche, sa date unique, le total lu tel quel", async () => {
    h.lignes = [JANVIER];
    h.avancements.mockResolvedValue(
      new Map([
        [
          "c-jan",
          avancement({
            journees: [{ client: "Atelier Essai", jour: "2027-01-05" }],
            marches: [
              { rang: 1, etat: "enregistree", verseeAuPlusTardLe: "2027-04-21", verseeLe: null },
            ],
            totalHtCents: 11100,
          }),
        ],
      ]),
    );
    const rendu = await html();
    const t = texte(rendu);
    expect(t).toContain("Prime enregistrée");
    expect(t).toContain("À verser au plus tard le 21 avril 2027");
    expect(t).toContain("Primes en tout : 111 € HT");
    expect(t).toMatch(/Vos Journées IA comptées [^:]*janvier[^:]*: 1/);
    expect(rendu.match(/data-marche="neutre"/g)).toHaveLength(1);
  });

  it("prime versée et prime refusée", async () => {
    h.lignes = [DECEMBRE];
    h.avancements.mockResolvedValue(
      new Map([
        [
          "c-dec",
          avancement({
            marches: [
              { rang: 1, etat: "versee", verseeAuPlusTardLe: null, verseeLe: "2027-01-20" },
            ],
            primeRefusee: { motif: "motif d'essai" },
          }),
        ],
      ]),
    );
    const t = texte(await html());
    expect(t).toContain("Versée le 20 janvier 2027");
    expect(t).toContain("Prime non retenue : motif d");
    expect(t).toContain("Aucune Journée IA comptée sur cette période pour le moment.");
  });

  it("au-delà de cinq Journées, le reste est replié", async () => {
    h.lignes = [JANVIER];
    const journees = Array.from({ length: 7 }, (_, i) => ({
      client: `Client ${i}`,
      jour: "2027-01-05",
    }));
    h.avancements.mockResolvedValue(new Map([["c-jan", avancement({ journees })]]));
    const rendu = await html();
    expect(rendu).toContain("<details>");
    expect(texte(rendu)).toContain("Afficher toutes les Journées");
  });
});

describe("accord du règlement", () => {
  it("demandé : lien « Accepter », une fois accepté la date, jamais demandé sinon", async () => {
    h.lignes = [JANVIER];
    h.etat.mockResolvedValue({ demandee: true, accepteLe: null });
    const avant = await html();
    expect(texte(avant)).toContain("Accepter le règlement");
    expect(avant).toContain(`/apporteur/dossier/${A}/jeton-essai/challenge/reglement/c-jan`);
    h.etat.mockResolvedValue({ demandee: true, accepteLe: new Date("2027-01-03T10:00:00Z") });
    expect(texte(await html())).toContain("Vous avez accepté ce règlement le 03/01/2027.");
  });

  it("vue administrateur : aucun lien ne porte le jeton", async () => {
    const rendu = await html(A, {
      mode: "console",
      base: `/console/apporteurs/${A}`,
    } as ContexteEspace);
    expect(rendu).not.toContain("/challenge/reglement/");
  });
});

describe("deux apporteurs", () => {
  it("chacun ne lit et ne voit que ses données", async () => {
    h.lignes = [JANVIER];
    h.avancements.mockImplementation(
      async (id: string) =>
        new Map([
          [
            "c-jan",
            avancement({
              journees: [{ client: id === A ? "Client de A" : "Client de B", jour: "2027-01-05" }],
            }),
          ],
        ]),
    );
    const [a, b] = [await html(A), await html(B)];
    expect(a).toContain("Client de A");
    expect(a).not.toContain("Client de B");
    expect(b).toContain("Client de B");
    expect(h.etat.mock.calls.map((c) => c[1])).toEqual([A, B]);
  });
});

describe("mots interdits", () => {
  it("aucun compteur de pression, sur un rendu riche", async () => {
    h.etat.mockResolvedValue({ demandee: true, accepteLe: null });
    h.avancements.mockResolvedValue(
      new Map([
        [
          "c-jan",
          avancement({
            journees: [{ client: "Atelier Essai", jour: "2027-01-05" }],
            marches: [
              { rang: 1, etat: "enregistree", verseeAuPlusTardLe: "2027-04-21", verseeLe: null },
            ],
            totalHtCents: 11100,
          }),
        ],
      ]),
    );
    const rendu = await html();
    const t = texte(rendu);
    for (const [nom, r] of INTERDITS_V10_TEXTES) expect(t, nom).not.toMatch(r);
    expect(t).not.toMatch(INTERDITS_ESPACE);
    expect(rendu).not.toMatch(/<progress|<meter|progressbar|\d+ sur \d+/);
  });
});
