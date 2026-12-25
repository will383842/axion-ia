// @vitest-environment jsdom
/**
 * Lot F2 (F) — après une création réussie on ouvre la page d'édition de l'article créé (le
 * formulaire ne porte pas l'id : un second clic en créerait un second) ; deux enregistrements de
 * suite d'un article existant, sans recharger, ne se mettent pas en conflit avec eux-mêmes.
 */
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const actionMock = vi.fn();
const pushMock = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: pushMock }),
  useParams: () => ({ adminPrefix: "console" }),
}));
vi.mock("@/features/admin-blog/actions", () => ({
  upsertArticleAction: (prev: unknown, fd: FormData) => actionMock(prev, fd),
}));
vi.mock("@/components/admin/TiptapEditor", () => ({ TiptapEditor: () => null }));
vi.mock("@/components/admin/ui", () => ({ AdminConflictDialog: () => null }));

// eslint-disable-next-line no-restricted-imports -- le test vérifie le rendu de l'écran, il doit l'importer
import { BlogForm } from "@/app/[locale]/(admin)/[adminPrefix]/blog/BlogForm";
import { CHAMP_VERSION_ATTENDUE } from "@/server/concurrence/version-attendue";

const ID = "11111111-1111-4111-8111-111111111111";
const trad = (title: string, slug: string) => ({
  title,
  slug,
  excerpt: null,
  body: "",
  metaTitle: null,
  metaDescription: null,
  ogImage: null,
});

beforeEach(() => {
  actionMock.mockReset();
  pushMock.mockReset();
});

describe("création : ouverture de la page d'édition", () => {
  it("après un succès, on va sur l'article créé et le bouton ne permet plus de recréer", async () => {
    actionMock.mockResolvedValue({ ok: true, id: "nouvel-id", created: true });
    render(<BlogForm authors={[]} categories={[]} tags={[]} />);
    const bouton = screen.getByRole("button", { name: "Créer" });
    fireEvent.submit(bouton.closest("form")!);
    await waitFor(() => expect(pushMock).toHaveBeenCalledWith("/fr/console/blog/nouvel-id"));
    expect(
      (screen.getByRole("button", { name: /Créer|Enregistrement/ }) as HTMLButtonElement).disabled,
    ).toBe(true);
    expect(actionMock).toHaveBeenCalledTimes(1);
  });

  it("un refus de création ne navigue pas", async () => {
    actionMock.mockResolvedValue({ ok: false, error: "Refus." });
    render(<BlogForm authors={[]} categories={[]} tags={[]} />);
    fireEvent.submit(screen.getByRole("button", { name: "Créer" }).closest("form")!);
    await screen.findByText("Refus.");
    expect(pushMock).not.toHaveBeenCalled();
  });
});

describe("deux enregistrements de suite", () => {
  function rendre() {
    render(
      <BlogForm
        authors={[]}
        categories={[]}
        tags={[]}
        initial={{
          id: ID,
          authorId: null,
          categoryId: null,
          featuredImage: null,
          status: "draft",
          publishedAt: null,
          readingTime: null,
          commentsEnabled: false,
          tagIds: [],
          updatedAt: "2026-12-01T10:00:00.000Z",
          fr: trad("Titre", "titre"),
          en: trad("", ""),
        }}
      />,
    );
    return screen.getByRole("button", { name: /Mettre à jour|Enregistrement/ }).closest("form")!;
  }

  it("le second enregistrement envoie la version ÉCRITE par le premier, pas celle du chargement", async () => {
    actionMock
      .mockResolvedValueOnce({
        ok: true,
        id: ID,
        created: false,
        updatedAt: "2026-12-01T10:05:00.000Z",
      })
      .mockResolvedValueOnce({
        ok: true,
        id: ID,
        created: false,
        updatedAt: "2026-12-01T10:06:00.000Z",
      })
      .mockResolvedValue({ ok: true, id: ID, created: false });
    const form = rendre();
    fireEvent.submit(form);
    await waitFor(() => expect(screen.getByRole("status")).toBeTruthy());
    fireEvent.submit(form);
    await waitFor(() => expect(actionMock).toHaveBeenCalledTimes(2));
    const premier = actionMock.mock.calls[0]![1] as FormData;
    const second = actionMock.mock.calls[1]![1] as FormData;
    expect(premier.get(CHAMP_VERSION_ATTENDUE)).toBe("2026-12-01T10:00:00.000Z");
    expect(second.get(CHAMP_VERSION_ATTENDUE)).toBe("2026-12-01T10:05:00.000Z");
    await waitFor(() => expect(screen.getByRole("status")).toBeTruthy());
    fireEvent.submit(form);
    await waitFor(() => expect(actionMock).toHaveBeenCalledTimes(3));
    expect((actionMock.mock.calls[2]![1] as FormData).get(CHAMP_VERSION_ATTENDUE)).toBe(
      "2026-12-01T10:06:00.000Z",
    );
  });

  it("un refus entre deux succès ne fait pas revenir à la version du chargement", async () => {
    actionMock
      .mockResolvedValueOnce({
        ok: true,
        id: ID,
        created: false,
        updatedAt: "2026-12-01T10:05:00.000Z",
      })
      .mockResolvedValueOnce({ ok: false, error: "Refus." })
      .mockResolvedValue({ ok: true, id: ID, created: false });
    const form = rendre();
    fireEvent.submit(form);
    await waitFor(() => expect(screen.getByRole("status")).toBeTruthy());
    fireEvent.submit(form);
    await screen.findByText("Refus.");
    fireEvent.submit(form);
    await waitFor(() => expect(actionMock).toHaveBeenCalledTimes(3));
    expect((actionMock.mock.calls[2]![1] as FormData).get(CHAMP_VERSION_ATTENDUE)).toBe(
      "2026-12-01T10:05:00.000Z",
    );
  });
});
