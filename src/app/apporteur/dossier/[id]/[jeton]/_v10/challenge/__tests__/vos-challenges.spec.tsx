// Lots 5-E5 et 5-E6 : « Vos challenges » sur l'Accueil V10. Données et montants INVENTÉS.
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  lignes: [] as Array<Record<string, unknown>>,
  findMany: vi.fn(),
  etat: vi.fn(),
  aAccepter: vi.fn(),
  avancement: vi.fn(),
  primes: vi.fn(),
  lots: vi.fn(),
  nature: false,
}));
vi.mock("@/features/apporteurs-reseau/interrupteur-challenges-nature", () => ({
  challengesNatureActifs: () => h.nature,
}));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    challengeApporteur: { findMany: h.findMany },
    challengePrime: { findMany: h.primes },
    challengeRemiseLot: { findMany: h.lots },
  },
}));
vi.mock("@/features/apporteurs-reseau/acceptation-reglement", () => ({
  etatAcceptation: h.etat,
  reglementsAAccepter: h.aAccepter,
}));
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
vi.mock("@/features/apporteurs-reseau/challenge-avancement", () => ({
  avancementChallenge: h.avancement,
}));

import { INTERDITS_V10_TEXTES } from "../../__tests__/interdits";
import type { ContexteEspace } from "../../../_vues/contexte";
import type {
  LigneAvancement,
  LigneJourneeComptee,
  MarcheAvancement,
} from "@/features/apporteurs-reseau/challenge-avancement";
import { lireAfficheChallenge } from "@/features/apporteurs-reseau/challenge-donnees";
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

const jc = (p: Partial<LigneJourneeComptee> = {}): LigneJourneeComptee => ({
  produit: "journee-ia",
  clientNom: "Atelier Essai",
  jourFacture: "2027-01-05",
  journees: 1,
  payeeLe: null,
  ...p,
});
const marche = (p: Partial<MarcheAvancement> = {}): MarcheAvancement => ({
  marche: 1,
  seuil: 2,
  montantHtCents: 11100,
  etat: "en_cours",
  validableAPartirDe: "2027-03-09",
  verseeAuPlusTard: "2027-04-21",
  verseeLe: null,
  ...p,
});
const ligne = (p: Partial<LigneAvancement> = {}): LigneAvancement => ({
  challengeId: "c-jan",
  titre: "Janvier essai",
  typeLigne: "marches",
  periode: { debutLe: "2027-01-01", finLe: "2027-01-31", libelle: null, close: true },
  releve: { nombre: 0, lignes: [] },
  marches: [],
  prime: null,
  totalEnregistreHtCents: null,
  cumulMention: false,
  ...p,
});
/** Un relevé par challenge ; les autres sont sans relevé (`absent`). */
const releves = (parId: Record<string, LigneAvancement>) =>
  h.avancement.mockImplementation(async (_a: string, id: string) =>
    parId[id] ? { etat: "ok", ligne: parId[id] } : { etat: "absent" },
  );

const contexte = (id: string): ContexteEspace => ({
  mode: "apporteur",
  id,
  jeton: "jeton-essai",
  base: `/apporteur/dossier/${id}/jeton-essai`,
});

async function html(
  apporteur = A,
  ctx: ContexteEspace = contexte(apporteur),
  maintenant = MAINTENANT,
): Promise<string> {
  const l = await lireVosChallenges(apporteur, maintenant);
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
  h.aAccepter.mockResolvedValue([]);
  h.primes.mockResolvedValue([]);
  h.lots.mockResolvedValue([]);
  h.nature = false;
  releves({});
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
      expect(h.avancement).not.toHaveBeenCalled();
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
    expect(t).toContain("À partir de 2 Journées IA comptées : 111 € HT en tout");
    expect(t).not.toContain("Accepter le règlement");
    expect(t).not.toContain("Prime enregistrée");
  });

  it("sans données d'avancement : ni Journée, ni zéro, ni prime", async () => {
    const t = texte(await html());
    expect(t).not.toMatch(/Vos Journées IA comptées|Aucune Journée|Prime en tout|Mise à jour/);
  });

  it("source illisible : « mise à jour en cours », jamais un zéro", async () => {
    h.lignes = [JANVIER];
    h.avancement.mockResolvedValue({ etat: "indisponible" });
    const t = texte(await html());
    expect(t).toContain("Mise à jour en cours");
    expect(t).not.toMatch(/Vos Journées IA comptées|Prime en tout|: 0\b/);
    h.avancement.mockRejectedValue(new Error("panne"));
    expect(texte(await html())).toContain("Mise à jour en cours");
  });

  it("l'instant de la page est celui passé à l'avancement", async () => {
    await html();
    for (const c of h.avancement.mock.calls) expect(c[2]).toBe(MAINTENANT);
  });

  it("le titre du relevé compte les Journées, pas les factures", async () => {
    h.lignes = [JANVIER];
    releves({
      "c-jan": ligne({
        releve: {
          nombre: 6,
          lignes: [jc({ journees: 2 }), jc({ journees: 4, clientNom: " " })],
        },
      }),
    });
    const t = texte(await html());
    expect(t).toMatch(/Vos Journées IA comptées [^:]*janvier[^:]*: 6/);
    expect(t).toContain("4 Journées IA");
    expect(t).toContain("Client 5 janvier 2027");
  });

  it("une formation n'est jamais appelée Journée IA", async () => {
    h.lignes = [JANVIER];
    releves({
      "c-jan": ligne({ releve: { nombre: 1, lignes: [jc({ produit: "formation" })] } }),
    });
    const t = texte(await html());
    expect(t).toMatch(/Vos formations comptées [^:]*: 1/);
    expect(t).not.toContain("Vos Journées IA comptées");
  });

  it("relevé vide : rien", async () => {
    h.lignes = [JANVIER];
    releves({ "c-jan": ligne() });
    const rendu = await html();
    expect(rendu).not.toContain("data-releve");
    expect(texte(rendu)).not.toMatch(/Aucune Journée|comptées [^:]*: 0/);
  });

  it("décembre (aucun décompte au règlement) : ni relevé, ni zéro, ni nom de client", async () => {
    h.lignes = [DECEMBRE];
    const t = texte(await html());
    expect(t).not.toMatch(/Vos Journées IA comptées|Aucune Journée|Atelier|Prime enregistrée/);
  });

  it("aucun montant sans ses conditions", async () => {
    h.lignes = [{ ...JANVIER, vue: { ...JANVIER.vue, paiementJusquAu: "2027-03-17" } as never }];
    const t = texte(await html());
    expect(t).toContain("payées en entier par le client, au plus tard le 17 mars 2027");
    expect(t).toContain("les niveaux ne s'additionnent pas");
    expect(t).toContain("lui seul fait foi");
    expect(t).toContain("Rien n'est attendu de vous");
    expect(t).not.toContain("ne se cumule pas");
    h.lignes = [{ ...JANVIER, vue: { ...JANVIER.vue, nonCumulAuReglement: true } as never }];
    expect(texte(await html())).toContain("Cette prime ne se cumule pas");
  });

  it("deux niveaux, une seule prime : prime constatée, pas encore validée : « en cours de vérification » au plus haut", async () => {
    h.lignes = [JANVIER];
    releves({
      "c-jan": ligne({
        marches: [marche(), marche({ marche: 2, seuil: 4, montantHtCents: 33300 })],
        prime: { etat: "enregistree", montantHtCents: 33300 },
        totalEnregistreHtCents: 33300,
      }),
    });
    const t = texte(await html());
    expect(t.match(/Prime en cours de vérification/g)).toHaveLength(1);
    expect(t.match(/Niveau atteint/g)).toHaveLength(1);
    expect(t.indexOf("Niveau atteint")).toBeLessThan(t.indexOf("Prime en cours de vérification"));
    expect(t.match(/À verser au plus tard le 21 avril 2027/g)).toHaveLength(1);
    expect(t).toContain("Prime en tout : 333 € HT");
    // La date interne de validation n'est jamais montrée.
    expect(t).not.toContain("9 mars");
    expect(t).not.toContain("Prime enregistrée");
    expect(t).toContain("Le montant peut changer si un client est remboursé.");
  });

  it("deux niveaux, une seule prime : « Prime enregistrée » une fois, au plus haut", async () => {
    h.lignes = [JANVIER];
    releves({
      "c-jan": ligne({
        marches: [marche(), marche({ marche: 2, seuil: 4, montantHtCents: 33300 })],
        prime: { etat: "validee", montantHtCents: 33300 },
        totalEnregistreHtCents: 33300,
      }),
    });
    const t = texte(await html());
    expect(t.match(/Prime enregistrée/g)).toHaveLength(1);
    expect(t.match(/Niveau atteint/g)).toHaveLength(1);
    expect(t.indexOf("Niveau atteint")).toBeLessThan(t.indexOf("Prime enregistrée"));
    expect(t.match(/À verser au plus tard le 21 avril 2027/g)).toHaveLength(1);
    expect(t).toContain("Prime en tout : 333 € HT");
    // La date interne de validation n'est jamais montrée.
    expect(t).not.toContain("9 mars");
    expect(t).not.toContain("en cours de vérification");
    expect(t).not.toContain("Le montant peut changer");
  });

  it("versée, non retenue (sans motif), en vérification", async () => {
    h.lignes = [JANVIER];
    releves({
      "c-jan": ligne({
        marches: [marche({ etat: "atteinte", verseeLe: "2027-03-02" })],
        prime: { etat: "versee", montantHtCents: 11100 },
      }),
    });
    expect(texte(await html())).toContain("Versée le 2 mars 2027");
    releves({ "c-jan": ligne({ prime: { etat: "non_retenue", montantHtCents: 11100 } }) });
    expect(texte(await html())).toContain("Prime non retenue. Une question ? Écrivez-nous.");
    releves({ "c-jan": ligne({ prime: { etat: "en_verification", montantHtCents: 11100 } }) });
    expect(texte(await html())).toContain("Prime en cours de vérification");
  });

  it("étapes passées : seuls les niveaux atteints ; mention de cumul", async () => {
    h.lignes = [JANVIER];
    releves({
      "c-jan": ligne({ typeLigne: "etapes_passees", marches: [marche()], cumulMention: true }),
    });
    const rendu = await html();
    expect(rendu.match(/data-marche=/g)).toHaveLength(1);
    expect(texte(rendu)).toContain("Les primes de challenges différents se cumulent");
  });

  it("au-delà de cinq lignes, le reste est replié", async () => {
    h.lignes = [JANVIER];
    const lignes = Array.from({ length: 7 }, (_, i) => jc({ clientNom: `Client ${i}` }));
    releves({ "c-jan": ligne({ releve: { nombre: 7, lignes } }) });
    const rendu = await html();
    expect(rendu).toContain("<details>");
    // Au clavier : le contour de la charte, jamais le bleu du site.
    expect(rendu).toMatch(/<summary class="[^"]*focus-visible:outline-terracotta/);
    expect(texte(rendu)).toContain("Afficher tout le relevé");
  });
});

describe("challenges finis et genres", () => {
  it("fini sans prime en attente : replié ; avec une prime en attente : ouvert", async () => {
    h.lignes = [DECEMBRE];
    expect(texte(await html())).toContain("Challenges terminés");
    releves({
      "c-dec": ligne({ prime: { etat: "enregistree", montantHtCents: 11100 } }),
    });
    expect(texte(await html())).not.toContain("Challenges terminés");
  });

  it("au-delà de 120 jours : gardé seulement tant qu'une prime attend", async () => {
    h.lignes = [DECEMBRE];
    const tard = new Date("2027-05-20T10:00:00Z");
    expect(await lireVosChallenges(A, tard)).toEqual([]);
    // Rien n'y attend : son avancement n'est même pas calculé.
    expect(h.avancement).not.toHaveBeenCalled();
    h.primes.mockResolvedValue([{ challengeId: "c-dec" }]);
    releves({ "c-dec": ligne({ prime: { etat: "validee", montantHtCents: 11100 } }) });
    expect(await lireVosChallenges(A, tard)).toHaveLength(1);
    expect(h.primes.mock.calls.every((c) => c[0].where.apporteurId === A)).toBe(true);
    // Une prime validée et pas encore virée attend toujours, comme une prime à valider ou à reprendre.
    expect(h.primes.mock.calls[0]![0].where.statut.in.toSorted()).toEqual([
      "a_reprendre",
      "a_valider",
      "validee",
    ]);
  });

  it("fini depuis longtemps, accord encore attendu : la carte reste", async () => {
    h.lignes = [DECEMBRE];
    h.aAccepter.mockResolvedValue([{ id: "c-dec", titre: "Décembre essai" }]);
    expect(await lireVosChallenges(A, new Date("2027-05-20T10:00:00Z"))).toHaveLength(1);
  });

  it("le deux-points d'un niveau ne passe jamais seul à la ligne", async () => {
    h.lignes = [JANVIER];
    expect(await html()).toMatch(/comptées?\u00a0: /);
  });

  it("seuls les genres mensuel, temps fort, annuel, démarrage (ou sans genre) sont lus", async () => {
    await html();
    expect(h.findMany.mock.calls[0]![0].where.OR).toEqual([
      { niveau: null },
      { niveau: { in: ["mensuel", "temps_fort", "annuel", "demarrage"] } },
    ]);
  });

  it("archivé après sa fin : « Période terminée », pas « arrêté »", async () => {
    h.lignes = [
      { ...JANVIER, statut: "archive", archiveAt: new Date("2027-03-20T10:00:00Z") } as never,
    ];
    const t = texte(await html(A, contexte(A), new Date("2027-03-25T10:00:00Z")));
    expect(t).toContain("Période terminée le 31 janvier 2027");
    expect(t).not.toContain("Challenge arrêté");
  });
});

describe("dates vraies", () => {
  it("date de versement passée : elle n'est plus promise ; le jour même, oui", async () => {
    h.lignes = [JANVIER];
    releves({ "c-jan": ligne({ marches: [marche()] }) });
    const le = (j: string) => html(A, contexte(A), new Date(`${j}T10:00:00Z`)).then(texte);
    expect(await le("2027-04-21")).toContain("À verser au plus tard le 21 avril 2027");
    const apres = await le("2027-04-22");
    expect(apres).toContain("Prime enregistrée");
    expect(apres).not.toContain("À verser");
  });

  it("arrêté pendant la période : dit, et la période écrite s'arrête ce jour-là", async () => {
    h.lignes = [
      { ...JANVIER, statut: "archive", archiveAt: new Date("2027-01-10T10:00:00Z") } as never,
    ];
    releves({
      "c-jan": ligne({
        releve: { nombre: 1, lignes: [jc()] },
        prime: { etat: "enregistree", montantHtCents: 11100 },
      }),
    });
    const t = texte(await html());
    expect(t).toContain("Challenge arrêté le 10 janvier 2027");
    expect(t).toMatch(/Vos Journées IA comptées entre le 1ᵉʳ et le 10 janvier 2027 : 1/);
    expect(t).not.toContain("31 janvier");
  });
});

describe("suspendu", () => {
  it("la carte reste, avec la mention et la prime enregistrée, sans les niveaux", async () => {
    h.lignes = [{ ...JANVIER, vue: { ...JANVIER.vue, suspendu: true } } as never];
    releves({
      "c-jan": ligne({
        releve: { nombre: 2, lignes: [jc(), jc()] },
        prime: { etat: "enregistree", montantHtCents: 11100 },
        totalEnregistreHtCents: 11100,
      }),
    });
    const t = texte(await html());
    expect(t).toContain("Challenge suspendu");
    expect(t).toContain("comptent toujours pour la prime");
    expect(t).toContain("Prime en tout : 111 € HT");
    expect(t).not.toContain("À partir de");
    expect(vi.mocked(lireAfficheChallenge)).toHaveBeenCalledWith(
      "c-jan",
      "2027-01-22",
      true,
      true,
      "aaaaaaaa-0000-4000-8000-000000000001",
      true,
    );
  });
});

describe("accord du règlement", () => {
  it("attendu : lien « Accepter » ; accepté : la date en lettres ; sinon rien", async () => {
    h.lignes = [JANVIER];
    h.etat.mockResolvedValue({ demandee: true, accepteLe: null });
    h.aAccepter.mockResolvedValue([{ id: "c-jan", titre: "Janvier essai" }]);
    const avant = await html();
    expect(texte(avant)).toContain("Accepter le règlement");
    expect(texte(avant)).not.toContain("Rien n'est attendu de vous");
    expect(avant).toContain(`/apporteur/dossier/${A}/jeton-essai/challenge/reglement/c-jan`);
    expect(h.aAccepter.mock.calls[0]![0]).toBe(A);
    // La règle de la page « Challenge » ne l'attend plus : on ne le demande pas.
    h.aAccepter.mockResolvedValue([]);
    expect(texte(await html())).not.toMatch(/Accepter le règlement|Votre accord est demandé/);
    h.etat.mockResolvedValue({ demandee: true, accepteLe: new Date("2027-01-03T10:00:00Z") });
    expect(texte(await html())).toContain("Vous avez accepté ce règlement le 3 janvier 2027.");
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
    h.avancement.mockImplementation(async (id: string) => ({
      etat: "ok",
      ligne: ligne({
        releve: {
          nombre: 1,
          lignes: [jc({ clientNom: id === A ? "Client de A" : "Client de B" })],
        },
      }),
    }));
    const [a, b] = [await html(A), await html(B)];
    expect(a).toContain("Client de A");
    expect(a).not.toContain("Client de B");
    expect(b).toContain("Client de B");
    expect(h.etat.mock.calls.map((c) => c[1])).toEqual([A, B]);
  });
});

describe("récompense enregistrée (lot 5-G2)", () => {
  const PRIME = { id: "p-a", challengeId: "c-jan", apporteurId: A, statut: "validee" };
  const lot = (p: Record<string, unknown> = {}) => ({
    primeId: "p-a",
    libelle: "Coffret d'essai",
    statut: "lot_a_commander",
    remisLe: null,
    ...p,
  });
  /** Les primes filtrées comme en base : par apporteur, challenge et statut. */
  const semer = (primes = [PRIME]) =>
    h.primes.mockImplementation(async ({ where }) =>
      primes.filter(
        (p) =>
          p.apporteurId === where.apporteurId &&
          where.challengeId.in.includes(p.challengeId) &&
          (typeof where.statut === "string"
            ? p.statut === where.statut
            : where.statut.in.includes(p.statut)),
      ),
    );
  beforeEach(() => {
    h.nature = true;
    h.lignes = [JANVIER];
    semer();
    h.lots.mockResolvedValue([lot()]);
    releves({
      "c-jan": ligne({
        marches: [marche({ etat: "atteinte" })],
        prime: { etat: "validee", montantHtCents: 11100 },
      }),
    });
  });

  it("éteint : rien n'est lu, et le rendu est identique", async () => {
    h.nature = false;
    const eteint = await html();
    expect(h.lots).not.toHaveBeenCalled();
    expect(h.primes).not.toHaveBeenCalled();
    h.lots.mockResolvedValue([]);
    expect(await html()).toBe(eteint);
    expect(eteint).not.toContain("data-recompense");
    expect(texte(eteint)).toContain("À verser au plus tard le 21 avril 2027");
  });

  it("enregistrée puis remise : le libellé et la date, aucune valeur, aucune date de virement", async () => {
    let t = texte(await html());
    expect(t).toContain("Récompense enregistrée : Coffret d'essai, remise par Axion-IA.com");
    expect(t).not.toMatch(/Remise le|À verser/);
    h.lots.mockResolvedValue([lot({ statut: "remis", remisLe: new Date("2027-04-01") })]);
    releves({
      "c-jan": ligne({
        marches: [marche({ etat: "atteinte", verseeLe: "2027-03-02" })],
        prime: { etat: "versee", montantHtCents: 11100 },
      }),
    });
    t = texte(await html());
    expect(t).toContain("Remise le 1ᵉʳ avril 2027");
    expect(t).not.toContain("Versée le");
    for (const [nom, r] of INTERDITS_V10_TEXTES) expect(t, nom).not.toMatch(r);
    expect(t).not.toMatch(INTERDITS_ESPACE);
  });

  it("lot refusé : jamais demandé à la base ; la prime suit son affichage ordinaire", async () => {
    h.lots.mockResolvedValue([]);
    const t = texte(await html());
    expect(h.lots.mock.calls[0]![0].where.statut.in).not.toContain("refuse");
    expect(t).not.toContain("Récompense");
    expect(t).toContain("À verser au plus tard le 21 avril 2027");
  });

  it.each(["non_retenue", "en_verification"] as const)(
    "prime %s : aucun lot annoncé",
    async (etat) => {
      releves({ "c-jan": ligne({ prime: { etat, montantHtCents: 11100 } }) });
      expect(texte(await html())).not.toContain("Récompense");
    },
  );

  it("relevé illisible : aucun lot annoncé, la prime a pu être annulée", async () => {
    h.avancement.mockResolvedValue({ etat: "indisponible" });
    const t = texte(await html());
    expect(t).toContain("Mise à jour en cours");
    expect(t).not.toContain("Récompense");
  });

  it("lot annoncé : la carte dit que la prime hors taxes n'est pas versée en plus", async () => {
    expect(texte(await html())).toContain("ce montant n'est pas versé en plus");
  });

  it("prime annulée, challenge fini depuis longtemps : le lot jamais refusé ne retient pas la carte", async () => {
    h.lignes = [DECEMBRE];
    semer([{ ...PRIME, challengeId: "c-dec" }]);
    releves({ "c-dec": ligne({ prime: { etat: "non_retenue", montantHtCents: 11100 } }) });
    expect(await lireVosChallenges(A, new Date("2027-05-20T10:00:00Z"))).toEqual([]);
  });

  it("lecture en panne : la carte reste, sans lot ni date de virement", async () => {
    h.lots.mockRejectedValue(new Error("panne"));
    const t = texte(await html());
    expect(t).toContain("Prime enregistrée");
    expect(t).not.toMatch(/Récompense|À verser/);
  });

  it("challenge fini depuis longtemps, lot pas encore remis : la carte reste, ouverte", async () => {
    h.lignes = [DECEMBRE];
    semer([{ ...PRIME, challengeId: "c-dec" }]);
    releves({ "c-dec": ligne({ prime: { etat: "versee", montantHtCents: 11100 } }) });
    const tard = new Date("2027-05-20T10:00:00Z");
    const t = texte(await html(A, contexte(A), tard));
    expect(t).toContain("Récompense enregistrée");
    expect(t).not.toContain("Challenges terminés");
    h.lots.mockResolvedValue([lot({ statut: "remis", remisLe: new Date("2027-04-01") })]);
    expect(await lireVosChallenges(A, tard)).toEqual([]);
  });

  it("deux apporteurs : B ne voit rien du lot de A", async () => {
    expect(await html(A)).toContain("data-recompense");
    h.lots.mockClear();
    expect(await html(B)).not.toContain("data-recompense");
    expect(h.lots).not.toHaveBeenCalled();
  });
});

describe("mots interdits", () => {
  it("aucun compteur de pression, sur un rendu riche", async () => {
    h.etat.mockResolvedValue({ demandee: true, accepteLe: null });
    h.aAccepter.mockResolvedValue([{ id: "c-jan", titre: "Janvier essai" }]);
    releves({
      "c-jan": ligne({
        releve: { nombre: 1, lignes: [jc()] },
        marches: [marche()],
        totalEnregistreHtCents: 11100,
        cumulMention: true,
      }),
    });
    const rendu = await html();
    const t = texte(rendu);
    for (const [nom, r] of INTERDITS_V10_TEXTES) expect(t, nom).not.toMatch(r);
    expect(t).not.toMatch(INTERDITS_ESPACE);
    expect(rendu).not.toMatch(/<progress|<meter|progressbar|\d+ sur \d+/);
  });
});

// Recette 5-H1, côté espace : ce que la carte dit en plus. Montants INVENTÉS.
describe("prime : ce que la carte doit dire", () => {
  const seul = () => {
    h.lignes = [JANVIER];
  };
  const prime = { etat: "validee" as const, montantHtCents: 11100 };
  const base = { prime, totalEnregistreHtCents: 11100 };
  const lire = async (p: Partial<LigneAvancement>) => {
    seul();
    releves({ "c-jan": ligne(p) });
    return texte(await html());
  };

  it("sans rien de particulier : aucune des phrases neuves", async () => {
    const t = await lire({ ...base, marches: [marche({ etat: "atteinte" })] });
    for (const phrase of [
      "Montant corrigé",
      "suspendu",
      "envoyez-nous votre facture",
      "l'avenant",
      "Pour tous ces challenges",
      "prix minimum",
    ])
      expect(t).not.toContain(phrase);
    expect(t.match(/Prime enregistrée/g)).toHaveLength(1);
  });

  it("G1 : avenant refusé, avant puis après le dernier jour, jamais « en vérification »", async () => {
    const p = {
      avenantRequis: true as const,
      prime: { etat: "en_verification" as const, montantHtCents: 11100 },
    };
    seul();
    releves({
      "c-jan": ligne({ ...p, periode: { ...ligne().periode, finLe: "2027-01-31" } }),
    });
    const avant = texte(await html());
    expect(avant).toContain("si vous acceptez l'avenant, au plus tard le 31 janvier 2027");
    expect(avant).not.toContain("en cours de vérification");
    const apres = texte(await html(A, contexte(A), new Date("2027-02-02T10:00:00Z")));
    expect(apres).toContain("aucun accord sur l'avenant au 31 janvier 2027");
  });

  it("G2 : montant corrigé, dit enregistré, expliqué et daté", async () => {
    const t = await lire({
      prime: { etat: "validee", montantHtCents: 10000 },
      totalEnregistreHtCents: 10000,
      corrigee: true,
      versement: { verseeLe: null, verseeAuPlusTard: "2027-04-21" },
    });
    expect(t).toContain("Prime en tout : 100 € HT");
    expect(t).toContain("Prime enregistrée");
    expect(t).toContain("Montant corrigé par Axion-IA.com. Une question ? Écrivez-nous.");
    expect(t).toContain("À verser au plus tard le 21 avril 2027");
  });

  it("G3 et G4 : suspension dite ; contrat sans avenant, la facture est demandée", async () => {
    const t = await lire({
      ...base,
      marches: [marche({ etat: "atteinte", verseeAuPlusTard: null })],
      suspendue: true,
      surSaFacture: true,
    });
    expect(t).toContain("Versement suspendu pour le moment.");
    expect(t).toContain("nous y disons si nous attendons une facture de vous");
  });

  it("M4 : challenge suspendu, la date est écrite et la prime versée reste dite", async () => {
    h.lignes = [{ ...JANVIER, suspenduLe: new Date("2027-01-12T10:00:00Z") }];
    h.lignes[0]!.vue = { ...JANVIER.vue, suspendu: true };
    releves({
      "c-jan": ligne({
        prime: { etat: "versee", montantHtCents: 11100 },
        totalEnregistreHtCents: 11100,
        versement: { verseeLe: "2027-01-20", verseeAuPlusTard: null },
      }),
    });
    const t = texte(await html());
    expect(t).toContain("Challenge suspendu le 12 janvier 2027");
    expect(t).toContain("Prime enregistrée");
    expect(t).toContain("Versée le 20 janvier 2027");
  });

  it("M6 : prix minimum au règlement, dit sur la carte", async () => {
    h.lignes = [{ ...JANVIER, vue: { ...JANVIER.vue, prixMinimum: true } as typeof JANVIER.vue }];
    expect(texte(await html())).toContain("sous le prix minimum du règlement ne compte pas");
  });

  it("M9 : à deux cartes ouvertes, les phrases communes sont écrites une seule fois", async () => {
    h.lignes = [FEVRIER, JANVIER];
    const t = texte(await html());
    expect(t.match(/Seules comptent les Journées/g)).toHaveLength(1);
    expect(t.match(/Participer reste libre/g)).toHaveLength(1);
    expect(t).toContain("Pour tous ces challenges");
  });
});
