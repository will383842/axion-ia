// @vitest-environment jsdom
/**
 * Lot B : un refus ne vide plus la saisie, et « Écraser » ne reste jamais armé.
 */
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const actionMock = vi.fn();

vi.mock("@/features/admin-blog/actions", () => ({
  upsertArticleAction: (prev: unknown, fd: FormData) => actionMock(prev, fd),
}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn() }),
  useParams: () => ({ adminPrefix: "console" }),
}));
vi.mock("@/components/admin/TiptapEditor", () => ({ TiptapEditor: () => null }));
vi.mock("@/components/admin/ui", () => ({
  AdminConflictDialog: ({ onOverride }: { onOverride: () => void }) => (
    <button type="button" onClick={onOverride}>
      Écraser
    </button>
  ),
}));

// eslint-disable-next-line no-restricted-imports -- le test vérifie le rendu de l'écran, il doit l'importer
import { BlogForm } from "@/app/[locale]/(admin)/[adminPrefix]/blog/BlogForm";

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

function rendre(en = trad("", "")) {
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
        fr: trad("Titre d'origine", "titre-origine"),
        en,
      }}
    />,
  );
  return screen.getByRole("button", { name: /Mettre à jour|Enregistrement/ }).closest("form")!;
}

const champ = (id: string) => document.getElementById(id) as HTMLInputElement;

beforeEach(() => {
  actionMock.mockReset();
});

describe("BlogForm : saisie conservée", () => {
  it("un refus garde le titre saisi", async () => {
    actionMock.mockResolvedValue({ ok: false, error: "Refus du serveur." });
    const form = rendre();
    fireEvent.change(champ("fr_title"), { target: { value: "Titre modifié" } });
    fireEvent.submit(form);
    await screen.findByText("Refus du serveur.");
    expect(champ("fr_title").value).toBe("Titre modifié");
  });

  it("« Écraser » est désarmé à l'envoi suivant", async () => {
    const { CHAMP_FORCER_ECRASEMENT } = await import("@/server/concurrence/version-attendue");
    actionMock
      .mockResolvedValueOnce({
        ok: false,
        conflit: { versionServeur: "2026-12-02T10:00:00.000Z", versionLocale: "x" },
      })
      .mockResolvedValue({ ok: true, id: ID, created: false });
    const form = rendre();
    fireEvent.submit(form);
    fireEvent.click(await screen.findByRole("button", { name: "Écraser" }));
    await waitFor(() => expect(actionMock).toHaveBeenCalledTimes(2));
    expect((actionMock.mock.calls[1]![1] as FormData).get(CHAMP_FORCER_ECRASEMENT)).toBe("1");
    await waitFor(() => expect(screen.getByRole("status")).toBeTruthy());
    fireEvent.submit(form);
    await waitFor(() => expect(actionMock).toHaveBeenCalledTimes(3));
    expect((actionMock.mock.calls[2]![1] as FormData).get(CHAMP_FORCER_ECRASEMENT)).toBe("");
  });

  it("anglais vidé puis deux enregistrements : le second n'envoie pas l'ancien anglais", async () => {
    actionMock.mockResolvedValue({ ok: true, id: ID, created: false });
    const form = rendre(trad("Old title", "old-title"));
    fireEvent.change(champ("en_title"), { target: { value: "" } });
    fireEvent.change(champ("en_slug"), { target: { value: "" } });
    fireEvent.submit(form);
    await waitFor(() => expect(screen.getByRole("status")).toBeTruthy());
    fireEvent.submit(form);
    await waitFor(() => expect(actionMock).toHaveBeenCalledTimes(2));
    const second = actionMock.mock.calls[1]![1] as FormData;
    expect(second.get("en_title")).toBe("");
    expect(second.get("en_slug")).toBe("");
  });
});
