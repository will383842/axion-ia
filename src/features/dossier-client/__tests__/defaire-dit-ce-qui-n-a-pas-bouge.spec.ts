// @vitest-environment node
/**
 * « Défaire la fusion » dit combien d'éléments sont restés en place (déjà rendus, rangés ailleurs ou
 * retirés), par le message scellé de la fiche. L'adresse ne porte qu'un nombre : jamais un nom.
 *
 * Mutation qui rougit : rediriger sans message quand `nonRendus` n'est pas nul.
 */

import { beforeEach, describe, expect, it, vi } from "vitest";

const defaire = vi.fn();
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw Object.assign(new Error("NEXT_REDIRECT"), { url, digest: "NEXT_REDIRECT" });
  },
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn(), updateTag: vi.fn() }));
vi.mock("@/lib/prisma", () => ({ prisma: {} }));
vi.mock("../acces", () => ({
  AccesRefuse: class AccesRefuse extends Error {},
  exigerAccesEchanges: vi.fn(async () => ({ userId: "admin-1", role: "admin" })),
}));
vi.mock("../defaire-fusion", () => ({
  ErreurDefaireFusion: class ErreurDefaireFusion extends Error {},
  defaireFusion: (...a: unknown[]) => defaire(...a),
}));

import { defaireFusionAction } from "../actions-rencontres";
import { lireMessageDeRetour } from "../message-de-retour";

const CLIENT = "00000000-0000-4000-8000-000000000001";

async function retour(nonRendus: number): Promise<URL> {
  defaire.mockResolvedValue({ contacts: 1, projets: 1, rencontres: 0, nonRendus });
  const fd = new FormData();
  fd.set("fusionId", "00000000-0000-4000-8000-000000000002");
  fd.set("clientId", CLIENT);
  fd.set("motif", "Camille Fictive n'est pas ce client.");
  const url = await defaireFusionAction(fd).then(
    () => undefined,
    (e: unknown) => (e as { url?: string }).url,
  );
  if (url === undefined) throw new Error("aucune redirection");
  return new URL(url, "https://exemple.invalid");
}
const message = (u: URL) => lireMessageDeRetour(Object.fromEntries(u.searchParams), "message");

describe("après « Défaire », la fiche dit ce qui n'a pas bougé", () => {
  beforeEach(() => defaire.mockReset());

  it("plusieurs éléments, puis un seul", async () => {
    const u = await retour(3);
    expect(u.pathname).toContain(`/qualiopi/clients/${CLIENT}`);
    expect(u.searchParams.get("onglet")).toBe("personnes");
    expect(message(u)).toMatch(/^Fusion défaite\. 3 éléments n'ont pas bougé/);
    expect(message(await retour(1))).toMatch(/^Fusion défaite\. Un élément n'a pas bougé/);
  });

  it("l'adresse ne porte ni le motif ni un nom", async () => {
    expect(decodeURIComponent((await retour(2)).href)).not.toMatch(/Camille|client\.$/);
  });

  it("contre-témoin : tout a été rendu, aucun message", async () => {
    expect([...(await retour(0)).searchParams.keys()]).toEqual(["onglet"]);
  });
});
