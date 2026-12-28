// L6 — file des avis collaborateurs : gardes de rôle, date de première publication posée une
// seule fois, refus sans motif refusé, et SÉPARATION stricte d'avec les avis clients.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";

const session = vi.hoisted(() => ({ current: null as null | { user: Record<string, unknown> } }));
const prismaMock = vi.hoisted(() => ({
  collaboratorReview: {
    findUnique: vi.fn(),
    updateMany: vi.fn(),
    count: vi.fn(),
    findMany: vi.fn(),
    groupBy: vi.fn(),
  },
  activityLog: { create: vi.fn() },
}));
const cache = vi.hoisted(() => ({ tag: vi.fn(), path: vi.fn() }));

vi.mock("@/auth", () => ({ auth: async () => session.current }));
vi.mock("@/lib/prisma", () => ({ prisma: prismaMock }));
vi.mock("next/cache", () => ({ revalidateTag: cache.tag, revalidatePath: cache.path }));
vi.mock("@sentry/nextjs", () => ({ captureException: vi.fn() }));
vi.mock("@/server/careers/cv-storage", () => ({ lireCvVerifie: vi.fn() }));
vi.mock("@/server/reviews/photo-storage", () => ({ storeReviewPhotoPublic: vi.fn() }));

import {
  archiverAvisCollaborateurAction,
  detailAvisCollaborateur,
  listerAvisCollaborateurs,
  publierAvisCollaborateurAction,
  refuserAvisCollaborateurAction,
} from "../actions";

const VIDE = { ok: false as const, error: "" };
function form(champs: Record<string, string>): FormData {
  const fd = new FormData();
  for (const [k, v] of Object.entries(champs)) fd.set(k, v);
  return fd;
}
const ID = "11111111-1111-4111-8111-111111111111";

beforeEach(() => {
  vi.clearAllMocks();
  session.current = { user: { id: "u1", email: "a@x.fr", role: "super_admin" } };
  prismaMock.collaboratorReview.updateMany.mockResolvedValue({ count: 1 });
  prismaMock.collaboratorReview.findUnique.mockResolvedValue({
    id: ID,
    auteurPrenom: "Marie",
    auteurInitiale: "D.",
    photoStoragePath: null,
    photoUrl: null,
    premierePublicationAt: null,
  });
  prismaMock.activityLog.create.mockResolvedValue({});
});

describe("gardes de rôle", () => {
  it.each(["admin", "editor", "reader"])("refuse publier au rôle %s", async (role) => {
    session.current = { user: { id: "u2", email: "b@x.fr", role } };
    const r = await publierAvisCollaborateurAction(VIDE, form({ id: ID }));
    expect(r.ok).toBe(false);
    expect(prismaMock.collaboratorReview.updateMany).not.toHaveBeenCalled();
  });

  it("refuse sans session", async () => {
    session.current = null;
    const r = await archiverAvisCollaborateurAction(VIDE, form({ id: ID }));
    expect(r.ok).toBe(false);
    expect(prismaMock.collaboratorReview.updateMany).not.toHaveBeenCalled();
  });

  it("la lecture est refusée à un rôle sans droit, permise à un éditeur", async () => {
    session.current = { user: { id: "u3", email: "c@x.fr", role: "reader" } };
    await expect(detailAvisCollaborateur(ID)).rejects.toThrow();
    session.current = { user: { id: "u3", email: "c@x.fr", role: "editor" } };
    prismaMock.collaboratorReview.findUnique.mockResolvedValue(null);
    await expect(detailAvisCollaborateur(ID)).resolves.toBeNull();
    prismaMock.collaboratorReview.count.mockResolvedValue(0);
    prismaMock.collaboratorReview.findMany.mockResolvedValue([]);
    prismaMock.collaboratorReview.groupBy.mockResolvedValue([]);
    await expect(listerAvisCollaborateurs("pending", 1)).resolves.toMatchObject({ total: 0 });
  });

  it("la fiche ne sélectionne jamais l'e-mail chiffré ni l'IP hachée", async () => {
    await detailAvisCollaborateur(ID);
    const select = prismaMock.collaboratorReview.findUnique.mock.calls.at(-1)![0].select;
    expect(select).not.toHaveProperty("contactEmailEnc");
    expect(select).not.toHaveProperty("ipHash");
  });
});

describe("publier", () => {
  it("pose premiere_publication_at une seule fois (filtre IS NULL) et publiée", async () => {
    const r = await publierAvisCollaborateurAction(VIDE, form({ id: ID }));
    expect(r.ok).toBe(true);
    const appels = prismaMock.collaboratorReview.updateMany.mock.calls.map((c) => c[0]);
    const statut = appels.find((a) => a.data.status === "published");
    expect(statut.data.publishedAt).toBeInstanceOf(Date);
    expect(statut.data).not.toHaveProperty("premierePublicationAt");
    const premiere = appels.find((a) => "premierePublicationAt" in a.data);
    expect(premiere.where).toEqual({ id: ID, premierePublicationAt: null });
  });

  it("revalide le tag, les pages collaborateurs et journalise sans donnée de personne", async () => {
    await publierAvisCollaborateurAction(VIDE, form({ id: ID }));
    expect(cache.tag).toHaveBeenCalledWith("avis-collaborateurs", { expire: 0 });
    const chemins = cache.path.mock.calls.map((c) => c[0]);
    expect(chemins).toContain("/fr/apporteur-affaires");
    expect(chemins).toContain("/fr/carrieres");
    const log = prismaMock.activityLog.create.mock.calls[0]![0].data;
    expect(log.targetType).toBe("collaborator_review");
    expect(JSON.stringify(log)).not.toContain("Marie");
  });

  it("une transition sans effet (déjà publié) ne pose pas de date", async () => {
    prismaMock.collaboratorReview.updateMany.mockResolvedValue({ count: 0 });
    const r = await publierAvisCollaborateurAction(VIDE, form({ id: ID }));
    expect(r.ok).toBe(false);
    expect(prismaMock.collaboratorReview.updateMany).toHaveBeenCalledTimes(1);
  });
});

describe("refuser", () => {
  it("refuse sans motif ou avec un motif hors liste", async () => {
    expect((await refuserAvisCollaborateurAction(VIDE, form({ id: ID }))).ok).toBe(false);
    expect(
      (await refuserAvisCollaborateurAction(VIDE, form({ id: ID, motif: "n_importe_quoi" }))).ok,
    ).toBe(false);
    expect(prismaMock.collaboratorReview.updateMany).not.toHaveBeenCalled();
  });

  it("enregistre le motif de la liste fermée", async () => {
    const r = await refuserAvisCollaborateurAction(VIDE, form({ id: ID, motif: "hors_sujet" }));
    expect(r.ok).toBe(true);
    expect(prismaMock.collaboratorReview.updateMany.mock.calls[0]![0].data).toMatchObject({
      status: "rejected",
      motifRefus: "hors_sujet",
    });
  });
});

describe("séparation", () => {
  function sources(dir: string): string[] {
    return readdirSync(dir).flatMap((n) => {
      const p = join(dir, n);
      if (statSync(p).isDirectory()) return n === "__tests__" ? [] : sources(p);
      return /\.(ts|tsx)$/.test(n) ? [p] : [];
    });
  }
  it("aucun fichier de la console collaborateurs ne touche customerReview", () => {
    const racines = [
      join(process.cwd(), "src/features/admin-avis-collaborateurs"),
      join(process.cwd(), "src/app/[locale]/(admin)/[adminPrefix]/avis/collaborateurs"),
    ];
    for (const f of racines.flatMap(sources)) {
      expect(readFileSync(f, "utf8"), f).not.toMatch(/customerReview|customer_review/);
    }
  });

  it("aucune suppression dure dans les actions", () => {
    const src = readFileSync(
      join(process.cwd(), "src/features/admin-avis-collaborateurs/actions.ts"),
      "utf8",
    );
    expect(src).not.toMatch(/\.delete(Many)?\(/);
  });
});
