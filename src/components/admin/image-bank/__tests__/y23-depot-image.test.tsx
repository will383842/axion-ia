// @vitest-environment jsdom
/** G6 : texte alternatif obligatoire, message en français sous le champ, saisie gardée. */
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { ImageUploadDropzone } from "@/components/admin/image-bank/ImageUploadDropzone";

const refus = vi.hoisted(() => ({
  fieldErrors: {} as Record<string, string[]>,
}));
vi.mock("@/server/actions/image-bank/upload.action", () => ({
  uploadImageAction: async () => ({
    success: false,
    error: "Image non enregistrée.",
    fieldErrors: refus.fieldErrors,
  }),
}));

const labels = {
  dropzoneTitle: "Déposer",
  dropzoneSubtitle: "Formats",
  submit: "Envoyer",
  submitting: "Envoi",
  titleField: "Titre",
  altField: "Texte alternatif",
  captionField: "Légende",
  descriptionField: "Description",
  sourceFolderField: "Dossier",
  targetCityField: "Ville",
  successMessage: "Enregistrée",
  errorPrefix: "Erreur",
};

describe("dépôt d'image", () => {
  it("marque le texte alternatif obligatoire, avec sa longueur", () => {
    render(<ImageUploadDropzone labels={labels} />);
    const alt = document.getElementById("image-bank-alt") as HTMLInputElement;
    expect(alt.required).toBe(true);
    expect(alt.minLength).toBe(30);
    expect(screen.getByText(/30 à 125 caractères/)).toBeTruthy();
  });

  it("refus : message sous le champ et saisie gardée", async () => {
    refus.fieldErrors = { alt: ["Texte alternatif : au moins 30 caractères."] };
    render(<ImageUploadDropzone labels={labels} />);
    const titre = document.getElementById("image-bank-title") as HTMLInputElement;
    fireEvent.change(titre, { target: { value: "Mon titre" } });
    fireEvent.submit(titre.closest("form")!);
    const message = await screen.findByText("Texte alternatif : au moins 30 caractères.");
    await new Promise((r) => setTimeout(r, 50));
    const alt = document.getElementById("image-bank-alt")!;
    expect(alt.getAttribute("aria-invalid")).toBe("true");
    expect(alt.getAttribute("aria-describedby")).toContain(message.id);
    expect(titre.value).toBe("Mon titre");
  });
});

describe("Y39 : refus du serveur relié au champ", () => {
  it.each([
    ["alt", "image-bank-alt"],
    ["file", "image-bank-file"],
    ["source_folder", "image-bank-source_folder"],
    ["licenseType", "image-bank-licenseType"],
  ])("%s : aria-invalid, message relié, focus", async (champ, id) => {
    refus.fieldErrors = { [champ]: [`Refus ${champ}.`] };
    render(<ImageUploadDropzone labels={labels} />);
    fireEvent.submit(document.getElementById(id)!.closest("form")!);
    const message = await screen.findByText(`Refus ${champ}.`);
    const cible = document.getElementById(id)!;
    await waitFor(() => expect(document.activeElement).toBe(cible));
    expect(cible.getAttribute("aria-invalid")).toBe("true");
    expect(cible.getAttribute("aria-describedby")).toContain(message.id);
    expect(message.id).not.toBe("");
  });
});
