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
    challengePalier: { findMany: vi.fn(async () => h.paliers) },
  },
}));

import { EncartApercu } from "@/components/admin/apporteurs/challenges/EncartApercu";
import { EncartChallenge } from "@/app/apporteur/dossier/[id]/[jeton]/challenge/EncartChallenge";
import { EncartChallengeConsole } from "@/app/apporteur/dossier/[id]/[jeton]/_vues/ChallengeConsole";
import { PrimeDuMois } from "@/app/apporteur/dossier/[id]/[jeton]/_v10/accueil/PrimeDuMois";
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

const lire = async () => (await lireEncartChallenge("2027-01-10"))!;
const rendus = (vue: Awaited<ReturnType<typeof lire>>) => {
  const ctx = { mode: "apporteur" as const, id: "a", jeton: "j", base: "/b" };
  return {
    encart: renderToStaticMarkup(<EncartChallenge vue={vue} id="a" jeton="j" />),
    console: renderToStaticMarkup(<EncartChallengeConsole vue={vue} />),
    v10: renderToStaticMarkup(<PrimeDuMois vue={vue} contexte={ctx} />),
    onglet: renderToStaticMarkup(
      <VueChallenge ctx={ctx} affiche={{ enCours: vue, aVenir: null }} />,
    ),
    apercu: renderToStaticMarkup(<EncartApercu vue={vue} />),
  };
};

describe("trois niveaux", () => {
  it("les trois sont lus, « en tout », aux mêmes endroits", async () => {
    for (const [nom, html] of Object.entries(rendus(await lire()))) {
      for (const morceau of ["111 € HT en tout", "444 € HT en tout", "999 € HT en tout"])
        expect(html, nom).toContain(morceau);
    }
  });

  it("l'aperçu de la console les lit aussi", async () => {
    const vue = vueDeChallenge((await lireChallenge("c1"))!);
    expect(phrasesDeLEncart(vue).principale).toContain("999 € HT en tout");
  });

  it("l'affiche : plus haut montant en tête, aucune formule interdite, pas de « Pas de palier »", async () => {
    const m = modeleAffiche(await lire());
    expect(m.hero.montant).toBe("999 € HT");
    expect(m.hero.pour.pastille).toBe("10 Journées IA");
    expect(m.cartes.map((c) => c.cle)).not.toContain("pas-de-palier");
    expect(formulesInterdites(JSON.stringify(m))).toEqual([]);
    expect(formulesInterdites(phrasesDeLEncart(await lire()).principale)).toEqual([]);
  });

  it("prix minimum au règlement : « compte pour une » est retiré", async () => {
    h.lignes = [ligne("c1", "Janvier fictif", AVEC_PRIX)];
    expect(JSON.stringify(modeleAffiche(await lire()))).not.toContain(UN_SEUL);
  });
});

describe("deux challenges en cours", () => {
  it("les deux sont montrés, avec des identifiants distincts", async () => {
    h.lignes = [ligne("c1", "Janvier fictif"), ligne("c2", "Carte fictive")];
    h.paliers = trois("c1");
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

  it("réglage éteint : aucune donnée neuve, même avec trois paliers et deux challenges", async () => {
    h.lignes = [ligne("c1", "Janvier fictif", AVEC_PRIX), ligne("c2", "Carte fictive")];
    const { vue, html } = await avant();
    expect(Object.keys(vue)).not.toEqual(
      expect.arrayContaining(["niveaux", "autres", "prixMinimum"]),
    );
    expect(html.encart).not.toContain("en tout");
    expect(html.encart).not.toContain("Carte fictive");
    expect(JSON.stringify(modeleAffiche(vue))).toContain(UN_SEUL);
  });

  it("un seul seuil, réglage allumé : même rendu qu'éteint", async () => {
    h.paliers = [palier("c1", 1, 2, 11_100)];
    const eteint = await avant();
    vi.stubEnv("APPORTEUR_CHALLENGES_PALIERS_ENABLED", "true");
    expect(rendus(await lire())).toEqual(eteint.html);
    expect(modeleAffiche(await lire())).toEqual(modeleAffiche(eteint.vue));
  });
});
