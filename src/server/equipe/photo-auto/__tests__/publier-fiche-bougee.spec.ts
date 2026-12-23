/**
 * @vitest-environment node
 *
 * AU27 A8 : la version de la fiche a bougé entre la lecture et l'écriture (fin d'un cycle du chef). Une relecture
 * et UN nouvel essai ; jamais si la photo de la fiche a changé entre-temps (choix plus récent de la personne).
 */
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/server/cache/revalidate-and-purge", () => ({ revalidateAndPurge: vi.fn() }));
vi.mock("@/features/apporteurs-reseau/alerte-telegram", () => ({ alerterPhotoApporteur: vi.fn() }));

import { publierDansTransaction, type Fiche, type Tx } from "../publier";

const AVANT = new Date("2026-12-20T10:00:00Z");
const APRES = new Date("2026-12-20T10:00:05Z");

const fiche = (sur: Record<string, unknown> = {}) =>
  ({
    id: "m1",
    slug: "camille",
    status: "en_preparation",
    firstName: "Camille",
    updatedAt: AVANT,
    apporteurReseauId: "a1",
    erasureRequestedAt: null,
    photoEffaceeAt: null,
    photoUrl256: null,
    photoStoragePath: null,
    photoValideeAt: null,
    photoConsentAt: null,
    photoAlt: null,
    categoryAnswers: {},
    ...sur,
  }) as unknown as Fiche;

function faux(relue: Fiche, ecritures: number[]) {
  const updateMany = vi.fn();
  for (const count of ecritures) updateMany.mockResolvedValueOnce({ count });
  const tx = {
    $queryRaw: vi.fn(),
    teamMember: { updateMany, findUnique: vi.fn(async () => relue) },
    teamMemberEvent: { count: vi.fn(async () => 0), create: vi.fn() },
    teamMemberPhoto: {
      findFirst: vi.fn(async () => null),
      findUnique: vi.fn(async () => ({
        id: "p1",
        memberId: "m1",
        etat: "en_examen",
        originalPath: "o",
      })),
      update: vi.fn(),
      create: vi.fn(),
    },
  };
  return { tx: tx as unknown as Tx, updateMany };
}

const publier = (tx: Tx) =>
  publierDansTransaction(tx, {
    fiche: fiche(),
    ligneId: "p1",
    jeton: "j".repeat(32),
    action: "photo_publiee_auto",
    maintenant: APRES,
  });

describe("publication d'une photo quand la fiche a bougé", () => {
  it("seule la version a bougé : un nouvel essai avec la version relue", async () => {
    const { tx, updateMany } = faux(fiche({ updatedAt: APRES, status: "a_valider" }), [0, 1]);
    await expect(publier(tx)).resolves.toMatchObject({ ok: true });
    expect(updateMany).toHaveBeenCalledTimes(2);
    expect(updateMany.mock.calls[1]![0].where.updatedAt).toEqual(APRES);
  });

  it.each([
    ["une autre photo", { photoUrl256: "/api/equipe/photo/autre/256" }],
    ["une photo retirée puis son accord", { photoConsentAt: APRES }],
    ["la fiche retirée", { status: "retire" }],
    ["un effacement demandé", { erasureRequestedAt: APRES }],
  ])("choix plus récent (%s) : rien n'est écrasé", async (_cas, sur) => {
    const { tx, updateMany } = faux(fiche({ updatedAt: APRES, ...sur }), [0, 1]);
    await expect(publier(tx)).resolves.toEqual({ ok: false, raison: "erreur" });
    expect(updateMany).toHaveBeenCalledTimes(1);
  });

  it("un seul nouvel essai", async () => {
    const { tx, updateMany } = faux(fiche({ updatedAt: APRES }), [0, 0]);
    await expect(publier(tx)).resolves.toEqual({ ok: false, raison: "erreur" });
    expect(updateMany).toHaveBeenCalledTimes(2);
  });
});
