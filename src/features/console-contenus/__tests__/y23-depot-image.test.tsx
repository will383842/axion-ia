// @vitest-environment jsdom
/** G6 : texte alternatif obligatoire, message en français sous le champ, saisie gardée. */
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

// eslint-disable-next-line no-restricted-imports -- l'essai vérifie le rendu de l'écran
import { ImageUploadDropzone } from "@/components/admin/image-bank/ImageUploadDropzone";

vi.mock("@/server/actions/image-bank/upload.action", () => ({
  uploadImageAction: async () => ({
    success: false,
    error: "Image non enregistrée.",
    fieldErrors: { alt: ["Texte alternatif : au moins 30 caractères."] },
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
