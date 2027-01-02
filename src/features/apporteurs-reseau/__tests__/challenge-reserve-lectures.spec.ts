// Challenges réservés : aucune page ne lit l'encart ou l'annonce sans dire QUI regarde ; le rappel « annonce pas
// décidée » part le 18 du mois d'avant, et seulement pour un challenge qui s'annonce. Données INVENTÉES.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";

type Ligne = Record<string, unknown>;
const h = vi.hoisted(() => ({
  lignes: [] as Ligne[],
  alertes: [] as Array<Record<string, unknown>>,
}));
vi.mock("@/lib/prisma", () => ({
  prisma: { challengeApporteur: { findMany: async () => h.lignes } },
}));
vi.mock("../alerte-interne", () => ({
  alerteInterne: async (a: Record<string, unknown>) => {
    h.alertes.push(a);
    return true;
  },
}));

import { etapeAlerteAnnonceNonDecidee } from "../challenge-alerte-annonce";

const LECTEURS =
  /\b(lireEncartChallenge|lireAnnonceChallenge|lireEncartPourEspace|lireAnnoncePourEspace|lireAffichePourEspace)\(/g;

/** Les arguments d'un appel, à partir de la parenthèse ouvrante (parenthèses imbriquées comprises). */
function arguments_(source: string, debut: number): string[] {
  const liste = [""];
  let profondeur = 0;
  for (let i = debut; i < source.length; i += 1) {
    const c = source[i]!;
    if (c === ")" && profondeur === 0) break;
    if (c === "(" || c === "[" || c === "{") profondeur += 1;
    if (c === ")" || c === "]" || c === "}") profondeur -= 1;
    if (c === "," && profondeur === 0) liste.push("");
    else liste[liste.length - 1] += c;
  }
  return liste.map((a) => a.trim()).filter(Boolean);
}

/** Les appels d'une page : sans identifiant, ou avec `null`. */
function appelsSansIdentifiant(source: string): string[] {
  return [...source.matchAll(LECTEURS)].flatMap((m) => {
    const args = arguments_(source, m.index + m[0].length);
    const identifiant = m[1]!.endsWith("Challenge") ? args[1] : args[0];
    return !identifiant || identifiant === "null" || identifiant === "undefined"
      ? [`${m[1]}(${args.join(", ")})`]
      : [];
  });
}

describe("aucune page ne lit l'encart ou l'annonce sans identifiant", () => {
  const pages: string[] = [];
  const parcourir = (d: string) => {
    for (const e of readdirSync(d, { withFileTypes: true })) {
      if (e.name === "__tests__") continue;
      if (e.isDirectory()) parcourir(join(d, e.name));
      else if (/\.tsx?$/.test(e.name) && !/\.spec\./.test(e.name)) pages.push(join(d, e.name));
    }
  };
  parcourir(join(process.cwd(), "src/app"));

  it("le contrôle rougit bien sur un appel sans identifiant", () => {
    expect(appelsSansIdentifiant("await lireEncartChallenge(jourParis(new Date()))")).toHaveLength(
      1,
    );
    expect(appelsSansIdentifiant("lireAnnonceChallenge(jour, null)")).toHaveLength(1);
    expect(appelsSansIdentifiant("await lireAffichePourEspace()")).toHaveLength(1);
    expect(appelsSansIdentifiant("lireEncartChallenge(jour, dossier.id)")).toEqual([]);
  });

  it("src/app", () => {
    expect(pages.length).toBeGreaterThan(100);
    // Les déclarations des lecteurs elles-mêmes ne sont pas des appels.
    const fautes = pages.flatMap((f) =>
      appelsSansIdentifiant(readFileSync(f, "utf8").replace(/function \w+\(/g, "function (")).map(
        (a) => `${f} : ${a}`,
      ),
    );
    expect(fautes).toEqual([]);
  });
});

describe("« Challenge publié, annonce pas décidée »", () => {
  const jour = (j: string) => new Date(`${j}T00:00:00.000Z`);
  const ligne = (id: string, plus: Ligne = {}): Ligne => ({
    id,
    titre: "Challenge d'essai",
    statut: "publie",
    niveau: "mensuel",
    annonceDecision: null,
    suspenduLe: null,
    debutLe: jour("2031-06-01"),
    ...plus,
  });
  const passage = (j: string) => etapeAlerteAnnonceNonDecidee(new Date(`${j}T07:00:00.000Z`));

  beforeEach(() => {
    vi.stubEnv("APPORTEUR_CHALLENGES_ANNONCE_ENABLED", "true");
    h.alertes = [];
    h.lignes = [ligne("c1")];
  });

  it("rien avant le 18 du mois d'avant ; le 18, une alerte, avec la même clé ensuite", async () => {
    await passage("2031-05-17");
    expect(h.alertes).toEqual([]);
    await passage("2031-05-18");
    await passage("2031-05-19");
    expect(h.alertes.map((a) => a["jobId"])).toEqual([
      "challenge-annonce-pas-decidee-c1",
      "challenge-annonce-pas-decidee-c1",
    ]);
    expect(h.alertes[0]).toMatchObject({ titre: "Challenge publié, annonce pas décidée" });
  });

  it("annonces éteintes : aucune alerte", async () => {
    vi.stubEnv("APPORTEUR_CHALLENGES_ANNONCE_ENABLED", "");
    await passage("2031-05-18");
    expect(h.alertes).toEqual([]);
  });

  it("janvier : le 18 décembre de l'année d'avant", async () => {
    h.lignes = [ligne("c1", { debutLe: jour("2032-01-01") })];
    await passage("2031-12-18");
    expect(h.alertes).toHaveLength(1);
  });

  it.each([
    ["Premiers pas", { niveau: "demarrage" }],
    ["suspendu", { suspenduLe: jour("2031-05-01") }],
    ["annonce décidée", { annonceDecision: "a_envoyer" }],
    ["brouillon", { statut: "brouillon" }],
    ["commencé", { debutLe: jour("2031-05-18") }],
  ])("jamais pour : %s", async (_nom, plus) => {
    h.lignes = [ligne("c1", plus)];
    await passage("2031-05-18");
    expect(h.alertes).toEqual([]);
  });
});
