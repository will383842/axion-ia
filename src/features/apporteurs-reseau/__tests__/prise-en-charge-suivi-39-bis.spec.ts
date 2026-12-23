// Suivi #39 (bis) de la file d'attente Société (art. 3.5) : état « à la date » de réception,
// file complète à la saisie, lien console, et départ d'une déclaration déjà `deja_connue`.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  prises: [] as Array<Record<string, unknown>>,
  creations: [] as Array<Record<string, unknown>>,
  attente: "en_attente" as "en_attente" | "file_complete",
  mises: [] as string[],
}));

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@sentry/nextjs", () => ({ captureException: vi.fn() }));
vi.mock("@/auth", () => ({ auth: async () => ({ user: { id: "U", role: "super_admin" } }) }));
vi.mock("@/features/admin-calendly/acces", () => ({ peutVoirLesAppels: () => true }));
vi.mock("@/lib/pii-crypto", () => ({ encryptPii: (v: string) => v, decryptPii: (v: string) => v }));
vi.mock("@/lib/security/email-hash", () => ({ hashEmailForLookup: () => "h" }));
vi.mock("../annuaire", () => ({
  lireEntrepriseParSiren: vi.fn(),
  lireEtablissementParSiret: vi.fn(),
}));
vi.mock("../file-attente", async (orig) => ({
  ...(await orig<typeof import("../file-attente")>()),
  mettreEnAttente: vi.fn(async (_tx: unknown, id: string) => {
    h.mises.push(id);
    return h.attente;
  }),
}));
vi.mock("../etablissement-presentation", async (orig) => {
  const vrai = await orig<typeof import("../etablissement-presentation")>();
  return {
    ...vrai,
    lireEtablissements: async (ids: readonly string[]) =>
      new Map(ids.map((id) => [id, vrai.AVANT_2_6] as const)),
    enregistrerEtablissement: vi.fn(async () => undefined),
  };
});
vi.mock("@/lib/prisma", () => {
  const api = {
    apporteurReseau: { findUnique: async () => ({ statut: "signe", signatureApporteur: null }) },
    presentationEntreprise: {
      findMany: async () => [],
      create: async (a: { data: Record<string, unknown> }) => {
        h.creations.push(a.data);
        return { id: "NEW" };
      },
    },
    presentationReservation: { findMany: async () => [], create: async () => ({}) },
    apporteurAvenant: { findFirst: async () => null, findMany: async () => [] },
    priseEnChargeSociete: { findMany: async () => h.prises },
    teamMemberDemande: { findMany: async () => [] },
    $executeRaw: async () => 0,
  };
  return { prisma: { ...api, $transaction: async (f: (t: unknown) => unknown) => f(api) } };
});

import { lirePrisesEnChargeVivantes, priseEnChargeSocieteOccupe } from "../occupation";
import { creerPresentationAction } from "../actions-presentations";
import { ATTENTE_MAX_PAR_ENTREPRISE } from "../file-attente-regles";
import { creerPresentation } from "../presentations";
import { creerFauxPrisesEnCharge, D, prise } from "./prise-en-charge-faux";

const SIRET = "73282932000074";
const SIREN = "732829320";
const saisie = {
  apporteurId: "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b",
  siret: SIRET,
  denomination: "Entreprise Test",
  personneNom: "Personne Test",
  personneFonction: null,
  personneEmail: "p@exemple.fr",
  personneTelephone: null,
  besoin: null,
  dateEchange: null,
};
const prisePosee = (o: Record<string, unknown> = {}) => ({
  siret: null,
  enregistreeAt: D("2026-11-01T10:00:00Z"),
  reserveeJusquAt: D("2026-12-30T22:59:59.999Z"),
  protegeeJusquAt: D("2027-05-01T10:00:00Z"),
  echueAt: null,
  rendezVousPrisAt: null,
  termineeAt: null,
  ...o,
});

beforeEach(() => {
  h.prises = [];
  h.creations = [];
  h.mises = [];
  h.attente = "en_attente";
});

describe("(1) « à la date » : une prise en charge terminée depuis occupait à la réception", () => {
  const perimetre = { siren: "123456782", siret: null, entreprise: true };
  const ligne = prise({
    id: "A",
    siret: null,
    protegeeJusquAt: D("2027-05-01T10:00:00Z"),
    termineeAt: D("2026-12-01T10:00:00Z"),
  });

  it("évaluée AVANT sa fin : occupe (la déclaration reçue alors est postérieure à la Société)", async () => {
    const { db } = creerFauxPrisesEnCharge({ prises: [ligne] });
    expect(
      await priseEnChargeSocieteOccupe(perimetre, D("2026-11-15T10:00:00Z"), db as never),
    ).toBe(true);
  });

  it("évaluée à sa fin, ou après : n'occupe plus rien", async () => {
    const { db } = creerFauxPrisesEnCharge({ prises: [ligne] });
    expect(
      await priseEnChargeSocieteOccupe(perimetre, D("2026-12-01T10:00:00Z"), db as never),
    ).toBe(false);
    expect(
      await priseEnChargeSocieteOccupe(perimetre, D("2026-12-02T10:00:00Z"), db as never),
    ).toBe(false);
  });

  it("évaluée AVANT sa saisie : n'occupe pas (même borne, même date)", async () => {
    const { db } = creerFauxPrisesEnCharge({ prises: [ligne] });
    expect(
      await priseEnChargeSocieteOccupe(perimetre, D("2026-10-31T10:00:00Z"), db as never),
    ).toBe(false);
  });

  it("égalité à la milliseconde : la Société est première, comme `recuesAvant` (strict)", async () => {
    const { db } = creerFauxPrisesEnCharge({ prises: [ligne] });
    expect(
      await priseEnChargeSocieteOccupe(perimetre, D("2026-11-01T10:00:00Z"), db as never),
    ).toBe(true);
  });

  it("la lecture en base garde une ligne terminée après la date", async () => {
    const { db } = creerFauxPrisesEnCharge({ prises: [ligne] });
    expect(
      await lirePrisesEnChargeVivantes("123456782", D("2026-11-15T10:00:00Z"), db),
    ).toHaveLength(1);
    // Terminée avant la date : le filtre en base ne la remonte plus.
    expect(
      await lirePrisesEnChargeVivantes("123456782", D("2026-12-02T10:00:00Z"), db),
    ).toHaveLength(0);
  });
});

describe("(2) saisie sur une entreprise prise en charge : file d'attente pleine", () => {
  it("file ouverte : `deja_connue`, mise en file, `attente: en_attente`", async () => {
    h.prises = [prisePosee()];
    const r = await creerPresentation(saisie, D("2026-11-20T10:00:00Z"));
    expect(r).toMatchObject({ ok: true, id: "NEW", attente: "en_attente" });
    expect(h.creations[0]).toMatchObject({ statut: "deja_connue", siren: SIREN });
    expect(h.mises).toEqual(["NEW"]);
  });

  it("file complète : `deja_connue`, pas conservée, `attente: file_complete` remonte à l'appelant", async () => {
    h.prises = [prisePosee()];
    h.attente = "file_complete";
    const r = await creerPresentation(saisie, D("2026-11-20T10:00:00Z"));
    expect(r).toMatchObject({ ok: true, id: "NEW", attente: "file_complete" });
    expect(h.creations[0]).toMatchObject({ statut: "deja_connue" });
  });

  it("entreprise libre : réservée, aucun `attente`, jamais mise en file", async () => {
    const r = await creerPresentation(saisie, D("2026-11-20T10:00:00Z"));
    expect(r.ok).toBe(true);
    expect(r).not.toHaveProperty("attente");
    expect(h.creations[0]).not.toHaveProperty("statut");
    expect(h.mises).toEqual([]);
  });
});

describe("(3) message de la console (`creerPresentationAction`)", () => {
  // `protegeeJusquAt` vaut 2027-05-01 : sans date figée, ces tests casseraient le 01/05/2027.
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-11-15T10:00:00Z"));
  });
  afterEach(() => {
    vi.useRealTimers();
  });
  const formulaire = () => {
    const fd = new FormData();
    for (const [k, v] of Object.entries(saisie)) if (typeof v === "string") fd.set(k, v);
    return fd;
  };

  it("file complète : le message reprend la limite réelle de la file, sans « À traiter »", async () => {
    h.prises = [prisePosee()];
    h.attente = "file_complete";
    const r = await creerPresentationAction({ etat: "initial" }, formulaire());
    expect(r.etat).toBe("ok");
    const message = (r as { message: string }).message;
    expect(message).toContain(`(${ATTENTE_MAX_PAR_ENTREPRISE} déclarations)`);
    expect(message).toContain("n'entre pas dans la file d'attente");
    expect(message).toContain("reste enregistrée mais écartée");
    expect(message).not.toContain("conservée");
    expect(message).not.toContain("À traiter");
  });

  it("file ouverte : message propre, sans « À traiter »", async () => {
    h.prises = [prisePosee()];
    const r = await creerPresentationAction({ etat: "initial" }, formulaire());
    expect(r).toEqual({
      etat: "ok",
      message:
        "Enregistrée : l'entreprise est déjà prise en charge, la déclaration est en file d'attente.",
    });
  });

  it("entreprise libre : elle est toujours dans « À traiter »", async () => {
    const r = await creerPresentationAction({ etat: "initial" }, formulaire());
    expect(r).toEqual({ etat: "ok", message: "Enregistrée : elle est dans « À traiter »." });
  });
});

describe("(4) lien de la console vers la liste", () => {
  it("pointe l'onglet réel « a-traiter » de la page des entreprises", async () => {
    const { readFileSync } = await import("node:fs");
    const { resolve } = await import("node:path");
    const ici = resolve(process.cwd(), "src/features/apporteurs-reseau");
    const decl = readFileSync(resolve(ici, "declaration-entreprise.ts"), "utf8");
    expect(decl).toContain("apporteurs/entreprises?onglet=a-traiter");
    const page = readFileSync(
      resolve(
        process.cwd(),
        "src/app/[locale]/(admin)/[adminPrefix]/apporteurs/entreprises/page.tsx",
      ),
      "utf8",
    );
    expect(page).toMatch(/cle:\s*"a-traiter"/);
  });
});
