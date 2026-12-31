// @vitest-environment jsdom
/** D3 : nouvelle connaissance. Slug FR vide = identifiant commun ; refus : saisie gardée. */
/* eslint-disable no-restricted-imports -- l'essai vérifie le rendu de l'écran, il doit l'importer */
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { ConnaissancesNouvelleForm } from "@/app/[locale]/(admin)/[adminPrefix]/connaissances/nouvelle/ConnaissancesNouvelleForm";

const { creer, push } = vi.hoisted(() => ({ creer: vi.fn(), push: vi.fn() }));
vi.mock("@/server/actions/knowledge/create-entry", () => ({ createEntryAction: creer }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));
vi.mock("@/components/admin/TiptapEditor", () => ({
  TiptapEditor: () => <textarea name="body_fr_html" aria-label="Corps (FR)" />,
}));

const champ = (id: string) => document.getElementById(id) as HTMLInputElement;
const saisir = (el: HTMLElement, value: string) => fireEvent.change(el, { target: { value } });
const envoyer = () => fireEvent.submit(champ("slug").closest("form")!);

beforeEach(() => {
  creer.mockReset();
  push.mockReset();
});

describe("nouvelle connaissance", () => {
  it.each(["", "   "])("slug FR « %s » : l'identifiant commun est repris", async (vide) => {
    creer.mockResolvedValue({ ok: true, entryId: "e1" });
    render(<ConnaissancesNouvelleForm adminPrefix="a" />);
    saisir(champ("slug"), "ma-fiche");
    saisir(champ("slug_fr"), vide);
    envoyer();
    await waitFor(() => expect(push).toHaveBeenCalledWith("/fr/a/connaissances/e1"));
    expect(creer.mock.calls[0]![0].translations[0].slug).toBe("ma-fiche");
    expect(push).toHaveBeenCalledTimes(1);
  });

  it.each([
    [
      "refus désignant un champ",
      () =>
        creer.mockResolvedValue({
          ok: false,
          error: "validation",
          champ: "slug_fr",
          message: "Slug FR : format non valide.",
        }),
      "Slug FR : format non valide.",
    ],
    [
      "erreur levée",
      () => creer.mockRejectedValue(new Error("forbidden")),
      "La création a échoué. Réessayez ; votre saisie est conservée.",
    ],
  ])("%s : la saisie reste, texte riche compris", async (_nom, preparer, attendu) => {
    preparer();
    render(<ConnaissancesNouvelleForm adminPrefix="a" />);
    const corps = screen.getByRole("textbox", { name: "Corps (FR)" }) as HTMLTextAreaElement;
    saisir(champ("title_fr"), "Mon titre");
    saisir(champ("slug_fr"), "Mauvais Slug");
    saisir(corps, "Mon texte");
    envoyer();
    expect((await screen.findByRole("alert")).textContent).toBe(attendu);
    await new Promise((r) => setTimeout(r, 50));
    expect(champ("title_fr").value).toBe("Mon titre");
    expect(corps.value).toBe("Mon texte");
    if (attendu.startsWith("Slug")) {
      await waitFor(() => expect(document.activeElement).toBe(champ("slug_fr")));
    }
    expect(push).not.toHaveBeenCalled();
  });
});
