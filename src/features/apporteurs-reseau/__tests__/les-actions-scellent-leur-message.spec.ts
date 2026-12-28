// Recette 99, N2 : le message posé dans l'adresse par une action doit être reconnu par la page.
import { describe, expect, it, vi } from "vitest";

vi.mock("@/auth", () => ({ auth: async () => null }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(url);
  },
}));
vi.mock("@sentry/nextjs", () => ({ captureException: vi.fn() }));

import { leverSuspensionAction, resilierApporteurAction } from "../actions-commissions";
import { retirerDuReseauFormAction } from "../actions-retrait";
import { messageScelle, type CleMessage } from "../message-scelle";

const fd = new FormData();
fd.set("apporteurId", "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b");

describe("les actions scellent le message qu'elles renvoient", () => {
  it.each<[string, (f: FormData) => Promise<unknown>, CleMessage]>([
    ["Commissions", leverSuspensionAction, "erreur"],
    ["fiche, fin de contrat", resilierApporteurAction, "erreur"],
    ["fiche, retrait", retirerDuReseauFormAction, "retraitErreur"],
  ])("%s", async (_ecran, action, cle) => {
    const adresse = await action(fd).then(
      () => "",
      (e: Error) => e.message,
    );
    const q = new URL(adresse, "https://exemple.test").searchParams;
    const message = q.get(cle) ?? undefined;
    expect(message).toBeTruthy();
    expect(messageScelle(cle, message, q.get("sceau") ?? undefined)).toBe(message);
  });
});
