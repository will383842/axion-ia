/* eslint-disable @typescript-eslint/no-explicit-any -- double de base en mémoire */
import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Anti-requalification (docs/partners/ANTI-REQUALIFICATION.md) : un e-mail écrit à la main depuis
 * Zoho vers l'adresse d'un apporteur n'apparaît PAS sur sa fiche apporteur. La lecture des envois
 * Zoho n'est même pas lancée.
 *
 * Aucune adresse réelle : domaine `.test` (RFC 2606).
 */
const bd = vi.hoisted(() => ({ zohoAppels: 0 }));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/pii-crypto", () => ({
  decryptPii: (v: string | null) =>
    typeof v === "string" && v.startsWith("enc:v1:") ? v.slice("enc:v1:".length) : v,
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    apporteurReseau: {
      findUnique: async () => ({
        id: "app-1",
        submissionId: null,
        email: "enc:v1:camille@exemple.test",
      }),
    },
    submission: { findUnique: async () => null },
    emailLog: { findMany: async () => [] },
    emailZohoEnvoye: {
      findMany: async (arg: any) => {
        bd.zohoAppels += 1;
        return [
          {
            id: "z1",
            zohoMessageId: "Z1",
            destinataireHash: arg.where.destinataireHash.in[0],
            envoyeLe: new Date("2026-12-01T10:00:00Z"),
            objet: "Écrit à la main",
            effaceLe: null,
          },
        ];
      },
    },
  },
}));

import { lireHistoriqueEmailsApporteurDetail } from "../requetes-console";

beforeEach(() => {
  bd.zohoAppels = 0;
});

describe("fiche apporteur : pas d'envoi Zoho écrit à la main", () => {
  it("un envoi Zoho vers l'adresse d'un apporteur n'est pas rendu sur sa fiche", async () => {
    const r = await lireHistoriqueEmailsApporteurDetail("app-1", "camille@exemple.test");
    expect(r.emails.map((e) => e.origine)).not.toContain("zoho-manuel");
    expect(r.emails).toEqual([]);
    expect(bd.zohoAppels).toBe(0);
  });
});
