// Lot 5-B7 : les niveaux et les challenges en cours sont MONTRÉS partout. Réglage éteint ou un seul
// seuil : rendu identique. Données FICTIVES, deux challenges.
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  lignes: [] as Array<Record<string, unknown>>,
  paliers: [] as Array<Record<string, unknown>>,
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    challengeApporteur: {
      findFirst: vi.fn(async () => h.lignes[0] ?? null),
      findMany: vi.fn(async () => h.lignes),
      findUnique: vi.fn(async () => h.lignes[0] ?? null),
    },
    challengePalier: {
      findMany: vi.fn(async () => h.paliers),
      count: vi.fn(async () => h.paliers.length),
    },
  },
}));

import { EncartApercu } from "@/components/admin/apporteurs/challenges/EncartApercu";
import { EncartChallenge } from "@/app/apporteur/dossier/[id]/[jeton]/challenge/EncartChallenge";
import { EncartChallengeConsole } from "@/app/apporteur/dossier/[id]/[jeton]/_vues/ChallengeConsole";
import { AnnonceEtReglements } from "@/app/apporteur/dossier/[id]/[jeton]/_v10/accueil/AnnonceEtReglements";
import { ChallengeCourt } from "@/app/apporteur/dossier/[id]/[jeton]/_v10/accueil/ChallengeCourt";
import { VueChallenge } from "@/app/apporteur/dossier/[id]/[jeton]/_vues/VueChallenge";

import { modeleAffiche } from "@/features/apporteurs-reseau/challenge-affiche";
import { lireChallenge, lireEncartChallenge } from "@/features/apporteurs-reseau/challenge-donnees";
import { phrasesDeLEncart } from "@/features/apporteurs-reseau/challenge-encart";
import { formulesInterdites } from "@/features/apporteurs-reseau/challenge-textes-interdits";
import { vueDeChallenge } from "@/features/apporteurs-reseau/challenge-vue-console";

const j = (s: string) => new Date(`${s}T00:00:00.000Z`);
const ligne = (id: string, titre: string, reglement = "Règlement de test.") => ({
  id,
  titre,
  produit: "journee-ia",
  critere: "facturees_dans_la_periode",
  seuil: 2,
  primeHtCents: 11_100,
  version: 1,
  paiementJusquAu: null,
  affiche: null,
  reglement,
  debutLe: j("2027-01-01"),
  finLe: j("2027-01-31"),
  statut: "publie",
  publieAt: j("2026-12-30"),
  archiveAt: null,
  creeAt: j("2026-12-29"),
  majAt: j("2026-12-29"),
});
const palier = (challengeId: string, rang: number, seuil: number, cents: number) => ({
  challengeId,
  versionReglement: 1,
  rang,
  seuilJournees: seuil,
  montantHtCents: cents,
});
const trois = (id: string) => [
  palier(id, 1, 2, 11_100),
  palier(id, 2, 6, 44_400),
  palier(id, 3, 10, 99_900),
];
const AVEC_PRIX = "Une Journée compte si son prix net facturé est d’au moins 999 € HT.";
const UN_SEUL = "vendue à prix réduit compte pour une.";

beforeEach(() => {
  vi.stubEnv("APPORTEUR_CHALLENGES_ESPACE_ENABLED", "true");
  vi.stubEnv("APPORTEUR_CHALLENGES_PALIERS_ENABLED", "true");
  h.lignes = [ligne("c1", "Janvier fictif")];
  h.paliers = trois("c1");
});
afterEach(() => vi.unstubAllEnvs());

const lire = async () => (await lireEncartChallenge("2027-01-10", null))!;
const rendus = (vue: Awaited<ReturnType<typeof lire>>) => {
  const ctx = { mode: "apporteur" as const, id: "a", jeton: "j", base: "/b" };
  return {
    encart: renderToStaticMarkup(<EncartChallenge vue={vue} id="a" jeton="j" />),
    console: renderToStaticMarkup(<EncartChallengeConsole vue={vue} />),
    // Comme l'Accueil : une carte courte par challenge.
    v10: renderToStaticMarkup(
      <>
        {[vue, ...(vue.autres ?? [])].map((v) => (
          <ChallengeCourt key={v.id} vue={v} contexte={ctx} />
        ))}
      </>,
    ),
    onglet: renderToStaticMarkup(
      <VueChallenge ctx={ctx} affiche={{ enCours: vue, aVenir: null }} />,
    ),
    apercu: renderToStaticMarkup(<EncartApercu vue={vue} />),
  };
};

describe("trois niveaux", () => {
  it("les trois sont lus, « en tout », aux mêmes endroits", async () => {
    for (const [nom, html] of Object.entries(rendus(await lire()))) {
      // Lot D (G2) : la carte courte de l'Accueil ne dit que le premier niveau pas encore atteint.
      for (const morceau of nom === "v10"
        ? ["111 € HT en tout"]
        : ["111 € HT en tout", "444 € HT en tout", "999 € HT en tout"])
        expect(html.replace(/\u00a0|&nbsp;/g, " "), nom).toContain(morceau);
    }
  });

  it("le montant et « € HT » ne se coupent pas, « ; » ne commence pas une ligne", async () => {
    const { principale } = phrasesDeLEncart(await lire());
    expect(principale).toContain("444\u00a0€\u00a0HT en tout\u00a0; ");
  });

  it("version 2 du règlement : ce sont ses paliers qui sont montrés, pas ceux de la version 1", async () => {
    h.lignes = [{ ...ligne("c1", "Janvier fictif"), version: 2 }];
    h.paliers = [
      ...trois("c1"),
      ...[palier("c1", 1, 2, 11_100), palier("c1", 2, 7, 55_500)].map((p) => ({
        ...p,
        versionReglement: 2,
      })),
    ];
    expect((await lire()).niveaux).toEqual([
      { seuil: 2, montantHtCents: 11_100 },
      { seuil: 7, montantHtCents: 55_500 },
    ]);
  });

  it("l'aperçu de la console les lit aussi", async () => {
    const vue = vueDeChallenge((await lireChallenge("c1"))!);
    expect(phrasesDeLEncart(vue).principale.replace(/\u00a0/g, " ")).toContain("999 € HT en tout");
  });

  it("l'affiche : plus haut montant en tête, aucune formule interdite, pas de « Pas de palier »", async () => {
    const m = modeleAffiche(await lire());
    expect(m.hero.montant).toBe("999 € HT");
    expect(m.hero.pour.pastille).toBe("10 Journées IA");
    expect(m.cartes.map((c) => c.cle)).not.toContain("pas-de-palier");
    // Dix cases dessinées : la note dit que la prime commence avant.
    expect(m.seuil.note).toMatch(/^La prime commence à 2 Journées IA\./);
    // La facture n'est pas toujours une autofacture.
    expect(JSON.stringify(m.etapes)).not.toContain("autofacture");
    expect(formulesInterdites(JSON.stringify(m))).toEqual([]);
    expect(formulesInterdites(phrasesDeLEncart(await lire()).principale)).toEqual([]);
  });

  it("prix minimum au règlement : « compte pour une » est retiré", async () => {
    h.lignes = [ligne("c1", "Janvier fictif", AVEC_PRIX)];
    expect(JSON.stringify(modeleAffiche(await lire()))).not.toContain(UN_SEUL);
  });
});

describe("niveaux illisibles : rien n'est montré", () => {
  it.each([
    ["aucun palier", []],
    ["un niveau manque", [palier("c1", 1, 2, 11_100), palier("c1", 3, 10, 99_900)]],
    [
      "un montant descend",
      [palier("c1", 1, 2, 11_100), palier("c1", 2, 6, 5_000), palier("c1", 3, 10, 99_900)],
    ],
    ["première marche différente du challenge", [palier("c1", 1, 3, 22_200), trois("c1")[2]!]],
    ["autre version", trois("c1").map((p) => ({ ...p, versionReglement: 2 }))],
  ])("%s", async (_, paliers) => {
    h.paliers = paliers;
    expect(await lireEncartChallenge("2027-01-10", null)).toBeNull();
    const vue = vueDeChallenge((await lireChallenge("c1"))!);
    const html = renderToStaticMarkup(<EncartApercu vue={vue} />);
    expect(html).toContain("ne voient pas ce challenge");
    expect(html).not.toContain("€");
  });

  it.each(["demarrage", "cooptation"])("%s : la phrase commune serait fausse", async (niveau) => {
    h.lignes = [{ ...ligne("c1", "Premiers pas fictif"), niveau }];
    expect(await lireEncartChallenge("2027-01-10", null)).toBeNull();
  });

  it("l'autre challenge en cours reste montré", async () => {
    h.lignes = [ligne("c1", "Janvier fictif"), ligne("c2", "Carte fictive")];
    h.paliers = trois("c2");
    const vue = await lire();
    expect(vue.titre).toBe("Carte fictive");
    expect(vue.autres).toBeUndefined();
  });

  it("challenge d'avant les niveaux, sans palier : son seuil unique, comme avant", async () => {
    h.lignes = [{ ...ligne("c1", "Janvier fictif"), version: null, niveau: null }];
    h.paliers = [];
    expect(phrasesDeLEncart(await lire()).principale).toContain("Une prime de 111 € HT");
  });
});

describe("deux challenges en cours", () => {
  it("les deux sont montrés, avec des identifiants distincts", async () => {
    h.lignes = [ligne("c1", "Janvier fictif"), ligne("c2", "Carte fictive")];
    h.paliers = [...trois("c1"), ...trois("c2")];
    for (const [nom, html] of Object.entries(rendus(await lire()))) {
      if (nom === "apercu") continue; // l'aperçu de la console montre UN challenge
      expect(html, nom).toContain("Janvier fictif");
      expect(html, nom).toContain("Carte fictive");
      const ids = [...html.matchAll(/ id="([^"]+)"/g)].map((x) => x[1]);
      expect(new Set(ids).size, nom).toBe(ids.length);
    }
  });
});

describe("rendu identique", () => {
  const avant = async () => {
    vi.stubEnv("APPORTEUR_CHALLENGES_PALIERS_ENABLED", "");
    return { vue: await lire(), html: rendus(await lire()) };
  };

  it("réglage éteint : aucune donnée neuve pour des challenges à un seul seuil", async () => {
    h.lignes = [ligne("c1", "Janvier fictif"), ligne("c2", "Carte fictive")];
    h.paliers = [palier("c1", 1, 2, 11_100)];
    const { vue, html } = await avant();
    expect(Object.keys(vue)).not.toEqual(
      expect.arrayContaining(["niveaux", "autres", "prixMinimum"]),
    );
    expect(html.encart).not.toContain("en tout");
    expect(html.encart).not.toContain("Carte fictive");
    expect(JSON.stringify(modeleAffiche(vue))).toContain(UN_SEUL);
  });

  it("réglage éteint, trois niveaux publiés (retour arrière) : rien n'est montré", async () => {
    vi.stubEnv("APPORTEUR_CHALLENGES_PALIERS_ENABLED", "");
    expect(await lireEncartChallenge("2027-01-10", null)).toBeNull();
    expect((await lireChallenge("c1"))!.aTaire).toBe(true);
  });

  it.each([
    AVEC_PRIX,
    "Vous acceptez ce règlement dans votre espace avant le versement d’une prime.",
  ])(
    "réglage éteint, un seul seuil, prix minimum ou accord demandé : tu, sinon l'affiche mentirait",
    async (reglement) => {
      vi.stubEnv("APPORTEUR_CHALLENGES_PALIERS_ENABLED", "");
      h.lignes = [ligne("c1", "Janvier fictif", reglement)];
      h.paliers = [palier("c1", 1, 2, 11_100)];
      expect(await lireEncartChallenge("2027-01-10", null)).toBeNull();
    },
  );

  it("M5 : premier jour et annonce, l'accord demandé est dit", async () => {
    const vue = { ...(await lire()), acceptationRequise: true };
    const contexte = { mode: "apporteur" as const, id: "a", jeton: "j", base: "/b" };
    // Lot D (G2) : sur l'Accueil, la carte courte ne le dit plus ; la phrase est écrite une fois sous les
    // challenges (`accueil-sans-trou.spec.tsx`).
    for (const html of [
      renderToStaticMarkup(<AnnonceEtReglements annonce={vue} contexte={contexte} />),
    ]) {
      expect(html).toContain("Votre accord est demandé avant tout versement.");
      expect(html).not.toContain("Rien n&#x27;est attendu de vous");
    }
  });

  it.each(["demarrage", "cooptation", "entrants_decembre"])(
    "réglage éteint, %s : tu aussi, même à un seul seuil",
    async (niveau) => {
      vi.stubEnv("APPORTEUR_CHALLENGES_PALIERS_ENABLED", "");
      h.lignes = [{ ...ligne("c1", "Présentation fictive"), niveau }];
      h.paliers = [palier("c1", 1, 2, 8_800)];
      expect(await lireEncartChallenge("2027-01-10", null)).toBeNull();
    },
  );

  it("un seul seuil, réglage allumé : même rendu qu'éteint", async () => {
    h.paliers = [palier("c1", 1, 2, 11_100)];
    const eteint = await avant();
    vi.stubEnv("APPORTEUR_CHALLENGES_PALIERS_ENABLED", "true");
    expect(rendus(await lire())).toEqual(eteint.html);
    expect(modeleAffiche(await lire())).toEqual(modeleAffiche(eteint.vue));
  });
});

describe("lot D : le cumul est lu au règlement", () => {
  it("la vue ne le porte que si le règlement le dit", async () => {
    h.lignes = [ligne("c1", "Janvier fictif", "Les primes de challenges différents se cumulent.")];
    expect((await lire()).cumulAuReglement).toBe(true);
    h.lignes = [ligne("c1", "Janvier fictif")];
    expect((await lire()).cumulAuReglement).toBeUndefined();
  });
});
