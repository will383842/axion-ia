/**
 * `adressesConnuesDeLApporteur` (plan 2026-12-12, lot 2, point 8) : les adresses quittées par un changement d'adresse
 * e-mail restent rattachées à la personne, pour retrouver les e-mails qui leur ont été envoyés.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const bd = vi.hoisted(() => ({
  apporteurs: [] as Array<{ id: string; submissionId: string | null }>,
  submissions: [] as Array<{ id: string; contactEmail: string | null }>,
  lignes: [] as Array<Record<string, unknown>>,
  panneChangements: false,
  demandesChangements: [] as Array<Record<string, unknown>>,
}));

vi.mock("server-only", () => ({}));
// Le chiffrement est simulé : `enc:v2:[donnée liée]clair` ; une donnée liée fausse lève, comme le vrai.
vi.mock("@/lib/pii-crypto", () => ({
  decryptPii: (v: string | null, o?: { aad?: string }) => {
    if (typeof v !== "string") return v;
    const m = /^enc:v2:\[(.*?)\](.*)$/.exec(v);
    if (m) {
      if (m[1] !== (o?.aad ?? "")) throw new Error("donnée liée fausse");
      return m[2];
    }
    return v.startsWith("enc:v1:") ? v.slice(7) : v;
  },
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    apporteurReseau: {
      findUnique: async ({ where }: { where: { id: string } }) =>
        bd.apporteurs.find((a) => a.id === where.id) ?? null,
    },
    submission: {
      findUnique: async ({ where }: { where: { id: string } }) =>
        bd.submissions.find((s) => s.id === where.id) ?? null,
    },
    apporteurChangementEmail: {
      findMany: async (a: Record<string, unknown>) => {
        bd.demandesChangements.push(a);
        if (bd.panneChangements) throw new Error("base muette");
        // La base simulée applique le filtre d'état demandé par le code.
        const statut = (a["where"] as { statut?: string }).statut;
        return bd.lignes.filter((l) => !statut || l["statut"] === statut);
      },
    },
  },
}));

import { adressesConnuesDeLApporteur } from "../adresses-de-la-personne";

const v2 = (id: string, qui: "ancien" | "nouvel", clair: string) =>
  `enc:v2:[changement-email:${id}:${qui}]${clair}`;

beforeEach(() => {
  bd.apporteurs = [{ id: "app-1", submissionId: null }];
  bd.submissions = [];
  bd.lignes = [];
  bd.panneChangements = false;
  bd.demandesChangements = [];
});

describe("adresses quittées par un changement d'adresse", () => {
  it("ajoute l'ANCIENNE adresse déchiffrée (avec sa donnée liée) d'une demande confirmée", async () => {
    bd.lignes = [
      {
        id: "d1",
        statut: "confirmee",
        ancienEmail: v2("d1", "ancien", "ancienne@exemple.invalid"),
        nouvelEmail: v2("d1", "nouvel", "nouvelle@exemple.invalid"),
      },
    ];
    expect(await adressesConnuesDeLApporteur("app-1", "nouvelle@exemple.invalid")).toEqual([
      "nouvelle@exemple.invalid",
      "ancienne@exemple.invalid",
    ]);
  });

  it("une demande remise en arrière : la NOUVELLE adresse n'est PAS rattachée (peut être celle d'un tiers), l'ancienne non plus", async () => {
    bd.lignes = [
      {
        id: "d2",
        statut: "annulee_retour",
        ancienEmail: v2("d2", "ancien", "ancienne@exemple.invalid"),
        nouvelEmail: v2("d2", "nouvel", "nouvelle@exemple.invalid"),
      },
    ];
    expect(await adressesConnuesDeLApporteur("app-1", "ancienne@exemple.invalid")).toEqual([
      "ancienne@exemple.invalid",
    ]);
  });

  it("ne lit que les demandes CONFIRMÉES de CET apporteur (jamais les retours en arrière)", async () => {
    await adressesConnuesDeLApporteur("app-1", "x@exemple.invalid");
    expect(bd.demandesChangements[0]).toMatchObject({
      where: { apporteurId: "app-1", statut: "confirmee" },
    });
  });

  it("combinée avec l'adresse de la candidature d'origine, sans doublon", async () => {
    bd.apporteurs = [{ id: "app-1", submissionId: "sub-1" }];
    bd.submissions = [{ id: "sub-1", contactEmail: "enc:v1:candidature@exemple.invalid" }];
    bd.lignes = [
      {
        id: "d1",
        statut: "confirmee",
        ancienEmail: v2("d1", "ancien", "candidature@exemple.invalid"),
        nouvelEmail: null,
      },
    ];
    expect(await adressesConnuesDeLApporteur("app-1", "actuelle@exemple.invalid")).toEqual([
      "actuelle@exemple.invalid",
      "candidature@exemple.invalid",
    ]);
  });

  it("ligne neutralisée (adresses vides) ou donnée liée fausse : ignorée, jamais d'erreur", async () => {
    bd.lignes = [
      { id: "d1", statut: "confirmee", ancienEmail: null, nouvelEmail: null },
      {
        id: "d2",
        statut: "confirmee",
        ancienEmail: v2("autre-id", "ancien", "piege@exemple.invalid"),
        nouvelEmail: null,
      },
    ];
    expect(await adressesConnuesDeLApporteur("app-1", "actuelle@exemple.invalid")).toEqual([
      "actuelle@exemple.invalid",
    ]);
  });

  it("table absente ou base muette sur les changements : la fiche garde ses autres adresses", async () => {
    bd.apporteurs = [{ id: "app-1", submissionId: "sub-1" }];
    bd.submissions = [{ id: "sub-1", contactEmail: "enc:v1:candidature@exemple.invalid" }];
    bd.panneChangements = true;
    expect(await adressesConnuesDeLApporteur("app-1", "actuelle@exemple.invalid")).toEqual([
      "actuelle@exemple.invalid",
      "candidature@exemple.invalid",
    ]);
  });
});
