/** Les filtres dans la recherche : faux service local, base et mémoire simulées. */
// @vitest-environment node
import { createHmac } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ disponibles: true, debit: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@sentry/nextjs", () => ({ captureException: vi.fn() }));
vi.mock("@/lib/prisma", () => ({
  prisma: { apporteurReseau: { findUnique: async () => ({ statut: "signe" }) } },
}));
vi.mock("../../../verifier-disponibilite", () => ({
  DUREE_REPONSE_MS: 2000,
  aDureeFixe: (_: number, f: () => unknown) => f(),
  verifierDisponibilite: async () => "disponible",
}));
vi.mock("../../../verifications-enregistrees", () => ({ enregistrerFicheOuverte: vi.fn() }));
vi.mock("../../ouverture", () => ({ annuaireOuvertPour: async () => true }));
vi.mock("../../plafonds", () => ({
  debitDemandes: async () => {
    h.debit();
    return "ok";
  },
  compterFiches: async () => "ok",
  figerDisponibilites: async (_: string, m: Map<string, string>) => m,
}));
vi.mock("../disponibles", () => ({
  get FILTRES_DISPONIBLES() {
    return h.disponibles;
  },
}));

import { CHEMIN_RECHERCHE, corpsRecherche } from "../../format";
import { rechercherEntreprises, viderMemoireAnnuaire } from "../../lecture";
import { communesVoisines } from "../communes";
import { FAMILLES_METIERS } from "../metiers";

const SECRET = "secret-d-essai-".repeat(3);
const VIDE = { version: "v1", entreprises: [], total_borne: 0 };
const crm = vi.fn(async (..._a: unknown[]) => Response.json(VIDE));

const corps = (n = 0) => String((crm.mock.calls[n]![1] as RequestInit).body);
const filtresEnvoyes = (n = 0) => (JSON.parse(corps(n)) as { filtres: unknown }).filtres;
type Demande = Parameters<typeof rechercherEntreprises>[1];
const chercher = (d: unknown) => rechercherEntreprises("apporteur-a", d as Demande);

beforeEach(() => {
  h.disponibles = true;
  h.debit.mockClear();
  crm.mockClear();
  viderMemoireAnnuaire();
  vi.stubEnv("APPORTEUR_ANNUAIRE_ENABLED", "true");
  vi.stubEnv("CRM_ESPACE_URL", "https://crm.example");
  vi.stubEnv("CRM_ESPACE_KID", "essai-1");
  vi.stubEnv("CRM_ESPACE_SECRET", SECRET);
  vi.stubGlobal("fetch", (...a: unknown[]) => crm(...a));
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("sans filtre", () => {
  const ATTENDU =
    '{"departement_reference":"38","filtres":{"departements":["38"],"texte":"essai"},"tri":"proximite","page":1}';
  const base = { departementReference: "38", departements: ["38"], texte: "essai" };

  it.each([
    ["allumés", true],
    ["fermés", false],
  ])("filtres %s : octet pour octet la demande d'avant", async (_, disponibles) => {
    h.disponibles = disponibles;
    for (const filtres of [undefined, {}, { taille: "toutes" }, { ville: "", metier: "" }]) {
      viderMemoireAnnuaire();
      crm.mockClear();
      expect((await chercher({ ...base, filtres })).etat).toBe("ok");
      expect(corps()).toBe(ATTENDU);
    }
  });

  it("des tranches passées à la main par l'appelant ne partent pas", async () => {
    await chercher({ ...base, tranchesEffectif: ["53"] });
    expect(corps()).toBe(ATTENDU);
  });
});

describe("constante fermée", () => {
  it.each([{ ville: "44109" }, { metier: "garages" }, { taille: "petite" }])(
    "%j : refusé, rien n'est envoyé ni compté",
    async (filtres) => {
      h.disponibles = false;
      expect(await chercher({ departements: ["38"], filtres })).toEqual({
        etat: "demande_invalide",
      });
      expect(crm).not.toHaveBeenCalled();
      expect(h.debit).not.toHaveBeenCalled();
    },
  );

  it("est fausse dans le code livré", () => {
    const source = readFileSync(
      path.resolve("src/features/apporteurs-reseau/annuaire/filtres/disponibles.ts"),
      "utf8",
    );
    expect(source).toMatch(/export const FILTRES_DISPONIBLES: boolean = false;/);
  });
});

describe("filtres ouverts", () => {
  it("ville : communes voisines à la place du département", async () => {
    await chercher({ departements: ["38"], texte: "essai", filtres: { ville: "44109" } });
    expect(filtresEnvoyes()).toEqual({
      communes_insee: communesVoisines("44109"),
      texte: "essai",
    });
  });

  it("métier et taille : les codes de la liste fermée", async () => {
    await chercher({ departements: ["38"], filtres: { metier: "garages", taille: "petite" } });
    expect(filtresEnvoyes()).toEqual({
      departements: ["38"],
      naf: [...FAMILLES_METIERS.garages],
      tranches_effectif: ["11", "12"],
    });
  });

  it("« toutes » n'envoie aucune tranche", async () => {
    await chercher({ filtres: { metier: "garages", taille: "toutes" } });
    expect(filtresEnvoyes()).toEqual({ naf: [...FAMILLES_METIERS.garages] });
  });

  it("la taille seule ne suffit pas au service : critère demandé", async () => {
    expect(await chercher({ filtres: { taille: "petite" } })).toEqual({ etat: "critere_requis" });
    expect(crm).not.toHaveBeenCalled();
  });

  it.each([
    { ville: "00000" },
    { ville: "Nantes" },
    { ville: ["44109"] },
    { metier: "plombiers" },
    { metier: "43.21A" },
    { taille: "TPE" },
    { taille: 3 },
    { naf: ["43.21A"] },
    { ville: "44109", autre: "x" },
    "garages",
    ["garages"],
    null,
  ])("hors liste %j : refusé, rien n'est envoyé", async (filtres) => {
    expect(await chercher({ departements: ["38"], filtres })).toEqual({
      etat: "demande_invalide",
    });
    expect(crm).not.toHaveBeenCalled();
  });

  it("mémoire : chaque filtre change la clé ; la même demande n'appelle qu'une fois", async () => {
    const demandes = [
      {},
      { taille: "petite" },
      { taille: "moyenne" },
      { metier: "garages" },
      { ville: "44109" },
    ];
    for (const filtres of [...demandes, ...demandes])
      await chercher({ departements: ["38"], filtres });
    expect(crm).toHaveBeenCalledTimes(demandes.length);
  });

  it("signature : calculée sur le corps qui porte les filtres", async () => {
    await chercher({ filtres: { ville: "44109", metier: "restaurants", taille: "grande" } });
    const e = (crm.mock.calls[0]![1] as RequestInit).headers as Record<string, string>;
    expect(e["X-Espace-Signature"]).toBe(
      createHmac("sha256", SECRET)
        .update(
          `${e["X-Espace-Timestamp"]}.POST ${CHEMIN_RECHERCHE}.${e["X-Espace-Nonce"]}.${corps()}`,
        )
        .digest("hex"),
    );
    expect(corps()).toContain("tranches_effectif");
  });

  it("format : tranche hors de la liste du contrat refusée", () => {
    expect(corpsRecherche({ departements: ["38"], tranchesEffectif: ["99"] })).toEqual({
      ok: false,
      motif: "demande_invalide",
    });
  });
});
