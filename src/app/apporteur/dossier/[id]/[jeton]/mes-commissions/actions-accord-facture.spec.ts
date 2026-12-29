/** Après le clic, la page se relit : même adresse, seule l'ancre change, le navigateur garderait la carte d'avant. */
import { beforeEach, expect, it, vi } from "vitest";

const ID = "5b0c7e0e-6f0e-4d57-9a64-0d9d6b1f4a10";
const h = vi.hoisted(() => ({ appels: [] as string[], issue: { ok: true } as object }));
vi.mock("next/cache", () => ({ revalidatePath: (p: string) => h.appels.push(`relire ${p}`) }));
vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("404");
  },
  redirect: (p: string) => {
    h.appels.push(`aller ${p}`);
    throw new Error("REDIRECTION");
  },
}));
vi.mock("@/features/apporteurs-reseau/accord-facture-prime", () => ({
  donnerAccord: async () => h.issue,
}));
vi.mock("@/features/apporteurs-reseau/donnees", () => ({
  lireDossierParLien: async () => ({ id: ID, statut: "signe", restreint: false }),
}));
vi.mock("@/features/apporteurs-reseau/emprunt/garde-acte", () => ({
  refusActeEnEmprunt: async () => null,
}));
vi.mock("@/lib/client-ip", () => ({ getClientIp: async () => "192.0.2.1" }));
vi.mock("@/lib/rate-limit", () => ({ checkRateLimit: async () => ({ allowed: true }) }));
vi.mock("@/lib/security/ip-hash", () => ({ hashIp: () => "h" }));

import { autoriserFactureDePrimeAction } from "./actions-accord-facture";

beforeEach(() => {
  h.appels.length = 0;
  vi.stubEnv("APPORTEUR_PRIMES_ACCORD_FACTURE_ENABLED", "true");
});

it.each([
  [{ ok: true }, ""],
  [{ ok: false, code: "change" }, ""],
  [{ ok: false, code: "ferme" }, "?accord=ferme"],
])("issue %o : la page est relue, puis rouverte sur la carte", async (issue, suite) => {
  h.issue = issue;
  const fd = new FormData();
  for (const [k, v] of Object.entries({ id: ID, jeton: "j", challengeId: ID, empreinte: "e" }))
    fd.set(k, v);
  await expect(autoriserFactureDePrimeAction(fd)).rejects.toThrow("REDIRECTION");
  const page = `/apporteur/dossier/${ID}/j/mes-commissions`;
  expect(h.appels).toEqual([`relire ${page}`, `aller ${page}${suite}#accord`]);
});
