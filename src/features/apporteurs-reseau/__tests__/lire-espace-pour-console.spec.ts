// Lot 1 du plan ACCES-ESPACE-APPORTEUR : `lireEspacePourConsole` rend, SANS jeton, la même vue
// (ou la même fermeture) que `lireDossierParLien` avec un jeton valide, et n'écrit jamais rien.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/pii-crypto", () => ({
  encryptPii: (v: string | null) => (v === null ? null : `enc:${v}`),
  decryptPii: (v: string | null) => (v ? v.replace(/^enc:/, "") : null),
  ENTETE_OCTETS_V1: Buffer.from("AXB1"),
  chiffrerOctetsPii: (b: Buffer) => b,
  dechiffrerOctetsPii: (b: Buffer) => b,
}));
vi.mock("@/lib/security/email-hash", () => ({ hashEmailForLookup: () => "empreinte" }));
vi.mock("../alerte-interne", () => ({ alerteInterne: vi.fn(async () => true) }));
vi.mock("../signaler", () => ({ signalerErreurReseau: vi.fn() }));
vi.mock("../siret-apporteur", () => ({ siretDe: vi.fn().mockResolvedValue(null) }));

const { retraitDe, argentEnJeu } = vi.hoisted(() => ({
  retraitDe: vi.fn(async () => null as Date | null),
  argentEnJeu: vi.fn(async () => false),
}));
vi.mock("../retrait", () => ({
  retraitDe: (...a: unknown[]) => retraitDe(...(a as [])),
  argentEnJeu: (...a: unknown[]) => argentEnJeu(...(a as [])),
}));

const m = vi.hoisted(() => ({
  statut: "signe" as string,
  existe: true,
  findUnique: vi.fn(),
  ecritures: {
    create: vi.fn(),
    update: vi.fn(),
    upsert: vi.fn(),
    delete: vi.fn(),
    createMany: vi.fn(),
    updateMany: vi.fn(),
    deleteMany: vi.fn(),
  },
}));
vi.mock("@/lib/prisma", () => {
  const modele = () => ({ ...m.ecritures });
  return {
    prisma: {
      apporteurReseau: { findUnique: (...a: unknown[]) => m.findUnique(...a), ...m.ecritures },
      apporteurAvenant: { findMany: async () => [] },
      pieceApporteur: modele(),
      commissionApporteur: modele(),
      activityLog: modele(),
      $executeRaw: m.ecritures.create,
      $transaction: m.ecritures.create,
    },
  };
});

const { facturesAGarder } = vi.hoisted(() => ({ facturesAGarder: vi.fn(async () => false) }));
vi.mock("../espace-solde", () => ({ facturesAGarder }));

import { lireDossierParLien, lireEspacePourConsole } from "../donnees";
import { jetonDossier } from "../jeton";

const ID = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";

function enregistrement() {
  return {
    id: ID,
    statut: m.statut,
    versionLien: 3,
    prenom: "enc:Marie",
    nom: "enc:Dupont",
    email: "enc:marie@exemple.fr",
    telephone: null,
    siren: null,
    denomination: null,
    adresse: null,
    codeNaf: null,
    statutJuridique: null,
    regimeTva: null,
    numeroTva: null,
    iban: null,
    declarations: null,
    dernierMessage: null,
    signeParApporteurAt: null,
    signeParSocieteAt: null,
    contratSigneSha256: null,
    contratSigneCle: null,
    signatureApporteur: null,
    pieces: [
      {
        id: "p1",
        type: "identite",
        libelle: "Pièce d'identité",
        statut: "deposee",
        motif: null,
        nomFichier: "a.pdf",
        deposeeAt: new Date("2026-11-01"),
      },
      {
        id: "p2",
        type: "autre",
        libelle: "Autre",
        statut: "deposee",
        motif: null,
        nomFichier: "b.pdf",
        deposeeAt: new Date("2026-11-02"),
      },
      {
        id: "p3",
        type: "photo",
        libelle: "Photo",
        statut: "deposee",
        motif: null,
        nomFichier: "c.jpg",
        deposeeAt: new Date("2026-11-03"),
      },
    ],
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  m.statut = "signe";
  m.existe = true;
  retraitDe.mockResolvedValue(null);
  argentEnJeu.mockResolvedValue(false);
  m.findUnique.mockImplementation(async (arg: { select?: unknown }) => {
    if (!m.existe) return null;
    return arg.select ? { versionLien: 3, statut: m.statut } : enregistrement();
  });
});
afterEach(() => vi.unstubAllEnvs());

type Cas = { nom: string; statut: string; retire?: boolean; argent?: boolean };
const CAS: Cas[] = [
  { nom: "dossier_en_cours", statut: "dossier_en_cours" },
  { nom: "a_completer", statut: "a_completer" },
  { nom: "a_verifier", statut: "a_verifier" },
  { nom: "signe", statut: "signe" },
  { nom: "refuse", statut: "refuse" },
  { nom: "résilié sans argent", statut: "resilie", argent: false },
  { nom: "résilié avec argent", statut: "resilie", argent: true },
  { nom: "retiré sans argent", statut: "signe", retire: true, argent: false },
  { nom: "retiré avec argent", statut: "signe", retire: true, argent: true },
];

describe("lireEspacePourConsole : même logique que lireDossierParLien", () => {
  for (const c of CAS) {
    it(`${c.nom} : même dossier ou même fermeture`, async () => {
      m.statut = c.statut;
      retraitDe.mockResolvedValue(c.retire ? new Date("2026-10-01") : null);
      argentEnJeu.mockResolvedValue(c.argent ?? false);

      const parLien = await lireDossierParLien(ID, jetonDossier(ID, 3) ?? "");
      const console_ = await lireEspacePourConsole(ID);

      const neutre = c.statut === "refuse" || ((c.statut === "resilie" || c.retire) && !c.argent);
      if (neutre) {
        expect(console_).toEqual({ etat: "ferme", prenom: "Marie" });
        // Pour l'apporteur : soit null, soit un dossier que la page rend neutre (refusé).
        expect(parLien === null || !parLien.restreint).toBe(true);
      } else {
        expect(parLien).not.toBeNull();
        expect(console_).toEqual({ etat: "ouvert", dossier: parLien });
      }
    });
  }

  it("masque les pièces « autre » comme l'espace de l'apporteur, et la photo", async () => {
    const r = await lireEspacePourConsole(ID);
    if (r.etat !== "ouvert") throw new Error("attendu ouvert");
    expect(r.dossier.pieces.map((p) => p.id)).toEqual(["p1"]);
  });

  it("restreint avec argent en jeu : dossier marqué restreint", async () => {
    m.statut = "resilie";
    argentEnJeu.mockResolvedValue(true);
    const r = await lireEspacePourConsole(ID);
    expect(r).toMatchObject({ etat: "ouvert", dossier: { restreint: true } });
  });
});

describe("résilié et tout versé, avec des factures à garder (nouvel espace)", () => {
  it("la page reste, restreinte et marquée soldée ; retiré : toujours fermé", async () => {
    m.statut = "resilie";
    facturesAGarder.mockResolvedValue(true);
    expect(await lireEspacePourConsole(ID)).toMatchObject({
      etat: "ouvert",
      dossier: { restreint: true, solde: true },
    });
    retraitDe.mockResolvedValue(new Date("2026-10-01"));
    expect(await lireEspacePourConsole(ID)).toMatchObject({ etat: "ferme" });
    facturesAGarder.mockResolvedValue(false);
  });
});

describe("lireEspacePourConsole : absent", () => {
  it("identifiant qui n'est pas un UUID : absent, SANS requête", async () => {
    expect(await lireEspacePourConsole("pas-un-uuid")).toEqual({ etat: "absent" });
    expect(m.findUnique).not.toHaveBeenCalled();
  });
  it("fiche inconnue : absent", async () => {
    m.existe = false;
    expect(await lireEspacePourConsole(ID)).toEqual({ etat: "absent" });
  });
  it("base stub.invalid (build) : absent, SANS requête", async () => {
    vi.stubEnv("DATABASE_URL", "postgresql://stub:stub@stub.invalid:5432/stub");
    expect(await lireEspacePourConsole(ID)).toEqual({ etat: "absent" });
    expect(m.findUnique).not.toHaveBeenCalled();
  });
});

describe("lireEspacePourConsole : lecture seule, aucun jeton", () => {
  it("n'appelle AUCUNE écriture, quel que soit le statut", async () => {
    for (const c of CAS) {
      m.statut = c.statut;
      retraitDe.mockResolvedValue(c.retire ? new Date() : null);
      argentEnJeu.mockResolvedValue(c.argent ?? false);
      await lireEspacePourConsole(ID);
    }
    for (const [nom, f] of Object.entries(m.ecritures)) {
      expect(f, `écriture ${nom}`).not.toHaveBeenCalled();
    }
  });

  it("le code de la fonction ne fabrique ni ne lit aucun jeton et n'écrit rien", () => {
    const src = readFileSync(join(__dirname, "../donnees.ts"), "utf8");
    const debut = src.indexOf("export async function lireEspacePourConsole");
    const fin = src.indexOf("/** Faut-il demander les pièces de vigilance");
    expect(debut).toBeGreaterThan(0);
    const corps = src.slice(debut, fin);
    for (const interdit of [
      "jetonDossier",
      "urlDossier",
      "jetonDossierValide",
      "versionLien",
      ".update(",
      ".create(",
      ".upsert(",
      ".delete",
      "$executeRaw",
      "$transaction",
    ]) {
      expect(corps, interdit).not.toContain(interdit);
    }
  });
});
