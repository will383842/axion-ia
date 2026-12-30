/**
 * Annuaire des entreprises contre un vrai PostgreSQL, à DEUX apporteurs : la disponibilité montrée
 * est celle de chacun, et les plafonds sont séparés. CRM simulé, aucun appel réel.
 *
 *     pnpm exec vitest run --config vitest.integration.config.ts tests/integration/apporteurs/annuaire-postgres.spec.ts
 */
// @vitest-environment node
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.hoisted(() => {
  const brut = process.env["DATABASE_URL"];
  if (!brut) throw new Error("DATABASE_URL absent : ce test exige Postgres");
  const u = new URL(brut);
  const base = u.pathname.slice(1);
  if (
    !["localhost", "127.0.0.1", "postgres"].includes(u.hostname) ||
    !(/test/i.test(base) || base === "axion_ia_ci")
  )
    throw new Error("REFUS : ce test écrit des lignes, base jetable seulement.");
  if (!process.env["PII_ENCRYPTION_KEY"]) process.env["PII_ENCRYPTION_KEY"] = "a1".repeat(32);
});

vi.mock("server-only", () => ({}));
// La mémoire partagée est simulée : seul PostgreSQL est réel ici.
vi.mock("@/lib/rate-limit", () => ({
  checkRateLimit: async () => ({ allowed: true, panne: false }),
}));
const vus = vi.hoisted(() => [] as string[]);
const gardees = vi.hoisted(() => new Map<string, string>());
vi.mock("@/lib/redis", () => ({
  redis: {
    zrem: async () => 0,
    pipeline: () => {
      const ops: (() => unknown)[] = [];
      const un = () => (ops.push(() => 1), p);
      const p = {
        zremrangebyscore: un,
        zadd: (cle: string) => (vus.push(cle), un()),
        zcard: un,
        pexpire: un,
        set: (c: string, v: string) => (
          ops.push(() => (gardees.has(c) ? null : gardees.set(c, v) && "OK")),
          p
        ),
        get: (c: string) => (ops.push(() => gardees.get(c)), p),
        exec: async () => ops.map((op) => [null, op()]),
      };
      return p;
    },
  },
}));

import { prisma } from "@/lib/prisma";
import { siretValide } from "@/features/apporteurs-reseau/etablissement-presentation";
import {
  lireFicheEntreprise,
  rechercherEntreprises,
  viderMemoireAnnuaire,
} from "@/features/apporteurs-reseau/annuaire/lecture";

/** SIRET fictif à clé juste, tiré au sort. */
function siretAuHasard(): string {
  for (;;) {
    const s = String(Math.floor(Math.random() * 1e14)).padStart(14, "0");
    if (siretValide(s)) return s;
  }
}
const SIRET = siretAuHasard();
const SIREN = SIRET.slice(0, 9);
/** Libre : ni présentation, ni prise en charge. */
const LIBRE = siretAuHasard();
let courant = SIRET;
const ids: string[] = [];
const sauvegarde = { ...process.env };

async function semer(nom: string): Promise<string> {
  const a = await prisma.apporteurReseau.create({
    data: {
      prenom: "Test",
      nom,
      email: `annuaire-${randomUUID()}@example.test`,
      emailHash: (randomUUID() + randomUUID()).replace(/-/g, ""),
      statut: "signe",
      signeParApporteurAt: new Date(),
      signeParSocieteAt: new Date(),
      signatureApporteur: { version: "2.13", nom },
    },
    select: { id: true },
  });
  ids.push(a.id);
  return a.id;
}

let a = "";
let b = "";

beforeAll(async () => {
  Object.assign(process.env, {
    APPORTEUR_ANNUAIRE_ENABLED: "true",
    CRM_ESPACE_URL: "https://crm.example",
    CRM_ESPACE_KID: "essai-1",
    CRM_ESPACE_SECRET: "secret-d-essai-".repeat(3),
  });
  a = await semer("A");
  b = await semer("B");
  const reponse = {
    siren: SIREN,
    siret: SIRET,
    denomination: "SOCIETE FICTIVE",
    enseigne: null,
    secteur: null,
    secteur_libelle: null,
    naf: null,
    naf_libelle: null,
    commune: "Lyon",
    departement: "69",
    tranche_effectif: null,
    site_web: null,
  };
  vi.stubGlobal("fetch", async (url: string) => {
    const lue = { ...reponse, siren: courant.slice(0, 9), siret: courant };
    return Response.json(
      url.endsWith("/fiche")
        ? { ...lue, adresse_commune: "Lyon", date_creation: null }
        : {
            version: "v1",
            page: 1,
            par_page: 20,
            total_borne: 1,
            avertissement: null,
            entreprises: [lue],
          },
    );
  });
  await prisma.presentationEntreprise.create({
    data: {
      apporteurId: a,
      siren: SIREN,
      denomination: "SOCIETE FICTIVE",
      statut: "confirmee",
      personneEmail: "Essai",
      personneNom: "Essai",
      contactEnvoyeAt: new Date(),
      protegeeJusquAt: new Date(Date.now() + 90 * 86_400_000),
      recueAt: new Date(),
    },
  });
});

afterAll(async () => {
  await prisma.apporteurVerification.deleteMany({ where: { apporteurId: { in: ids } } });
  await prisma.presentationEntreprise.deleteMany({ where: { apporteurId: { in: ids } } });
  await prisma.apporteurReseau.deleteMany({ where: { id: { in: ids } } });
  await prisma.$disconnect();
  process.env = sauvegarde;
  vi.unstubAllGlobals();
});

const disponibilite = async (id: string) => {
  const r = await rechercherEntreprises(id, { departements: ["69"] });
  if (r.etat !== "ok") throw new Error(r.etat);
  return r.entreprises.map((e) => e.disponibilite);
};

describe("annuaire : deux apporteurs", () => {
  it("la même entreprise est à l'un et prise pour l'autre, sans rien dire de qui", async () => {
    expect(await disponibilite(a)).toEqual(["deja_a_vous"]);
    expect(await disponibilite(b)).toEqual(["non_disponible"]);
    const fiche = await lireFicheEntreprise(b, SIRET);
    expect(fiche.etat === "ok" && fiche.fiche.disponibilite).toBe("non_disponible");
    expect(JSON.stringify(fiche)).not.toContain(a);
  }, 30_000);

  it("la liste n'enregistre rien ; la fiche ouverte, une fois par jour, pour celui qui l'ouvre", async () => {
    courant = LIBRE;
    viderMemoireAnnuaire();
    const lignes = () =>
      prisma.apporteurVerification.findMany({
        where: { apporteurId: { in: ids } },
        select: { apporteurId: true, origine: true, siret: true, reponse: true },
      });
    expect(await disponibilite(a)).toEqual(["disponible"]);
    expect(await disponibilite(b)).toEqual(["disponible"]);
    expect(await lignes()).toEqual([]);
    for (let i = 0; i < 2; i++) {
      const r = await lireFicheEntreprise(b, LIBRE);
      expect(r.etat === "ok" && r.fiche.disponibilite).toBe("disponible");
    }
    expect(await lignes()).toEqual([
      { apporteurId: b, origine: "trouver", siret: LIBRE, reponse: "disponible" },
    ]);
  }, 30_000);

  it("chaque apporteur a son propre compte de fiches", () => {
    expect(new Set(vus)).toEqual(
      new Set([`apporteur-annuaire:fiches:${a}`, `apporteur-annuaire:fiches:${b}`]),
    );
  });
});
