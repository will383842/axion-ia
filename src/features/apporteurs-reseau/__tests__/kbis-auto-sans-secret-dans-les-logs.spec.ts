/* eslint-disable @typescript-eslint/no-explicit-any -- doubles */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Le passage Kbis automatique ne laisse sortir NI adresse, NI URL, NI jeton : ni par `console.*`,
 * ni vers Sentry — y compris quand une panne porte l'adresse dans son message.
 */
const h = vi.hoisted(() => ({ sentry: [] as unknown[] }));

vi.mock("@/lib/pii-crypto", () => ({
  decryptPii: (v: string | null) => (typeof v === "string" ? v.replace("enc:v1:", "") : v),
}));
vi.mock("../jeton", () => ({
  urlDossier: () => "https://secret.test/apporteur/dossier/app-1/JETON-SECRET",
}));
vi.mock("../siret-apporteur", () => ({ siretDe: async () => null }));
vi.mock("../annuaire", () => ({
  lireRegistre: async () => ({ ok: false, raison: "indisponible" }),
}));
vi.mock("@/server/email/envoi-monde", async (importOriginal) => ({
  ...(await importOriginal<any>()),
  retirerEnvoiEchoue: async () => {},
}));
// Le VRAI envoyer() tourne ; seule la file tombe en panne, avec un message qui cite adresse et lien.
vi.mock("@/server/queue/queues", () => ({
  enqueueEmail: async () => {
    throw new Error(
      "refus du relais pour camille@exemple.test via https://secret.test/x?JETON-SECRET",
    );
  },
}));
vi.mock("../commissions", () => ({ dejaEnvoye: async () => false }));
vi.mock("../retrait", async (importOriginal) => ({
  ...(await importOriginal<any>()),
  retraitDe: async () => null,
}));
vi.mock("@/server/queue/lib/sentry-worker", () => ({
  captureWorkerError: (...args: unknown[]) => h.sentry.push(args),
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    pieceApporteur: { count: async () => 0 },
    emailLog: { findFirst: async () => null, count: async () => 0 },
    apporteurReseau: {
      findMany: async () => [
        {
          id: "app-1",
          statut: "a_verifier",
          prenom: "enc:v1:Camille",
          nom: "enc:v1:Durand",
          email: "enc:v1:camille@exemple.test",
          siren: "123456789",
          siret: null,
          versionLien: 1,
          declarations: { _registre_indisponible: new Date().toISOString() },
        },
      ],
    },
  },
}));

import { passerKbisAuto } from "../kbis-auto";
import { captureWorkerError } from "@/server/queue/lib/sentry-worker";

describe("kbis-auto : aucun secret dans les journaux", () => {
  const sorties: string[] = [];
  const espions: Array<ReturnType<typeof vi.spyOn>> = [];
  beforeEach(() => {
    sorties.length = 0;
    h.sentry.length = 0;
    process.env.APPORTEURS_KBIS_AUTO = "true";
    for (const m of ["log", "info", "warn", "error", "debug"] as const) {
      espions.push(
        vi.spyOn(console, m).mockImplementation((...a: unknown[]) => {
          sorties.push(
            a.map((x) => (x instanceof Error ? `${x.name} ${x.message}` : String(x))).join(" "),
          );
        }),
      );
    }
  });
  afterEach(() => {
    espions.splice(0).forEach((e) => e.mockRestore());
    delete process.env.APPORTEURS_KBIS_AUTO;
  });

  it("une panne qui cite l'adresse et le lien ne sort ni en console ni vers Sentry", async () => {
    const b = await passerKbisAuto();
    // Le vrai envoyer() attrape la panne, la signale, et rend « indisponible » : pas d'envoi.
    expect(b.demandes).toBe(0);
    expect(h.sentry.length).toBeGreaterThan(0);
    const tout = JSON.stringify([sorties, h.sentry.map((a) => (a as any[])[3]?.message)]);
    expect(tout).not.toMatch(/https?:\/\//);
    expect(tout).not.toMatch(/@/);
    expect(tout).not.toContain("JETON-SECRET");
    expect(tout).not.toContain("Camille");
    // Le contexte (gabarit) et le nom de l'erreur, eux, sont bien là.
    expect(tout).toContain("envoi apporteur-kbis-a-deposer");
    expect(captureWorkerError).toBeDefined();
  });
});
