/** IMAGES-171 — vignette de la console : image entière à ses proportions, et aperçu absent dit en toutes lettres. */
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { AdminImageThumb } from "../AdminImageThumb";

const base = { alt: "Logo blanc", width: 1600, height: 900 };
afterEach(cleanup);

describe("AdminImageThumb", () => {
  it.each([null, ""])(
    "aucun fichier (%o) : « Aperçu indisponible », lu par un lecteur d'écran",
    (src) => {
      render(<AdminImageThumb {...base} src={src} />);
      const texte = screen.getByText("Aperçu indisponible");
      expect(texte.closest("[aria-hidden]")).toBeNull();
      expect(document.querySelector("img")).toBeNull();
    },
  );

  it("fichier introuvable sur le serveur : même message", () => {
    render(<AdminImageThumb {...base} src="/images/absente.webp" />);
    fireEvent.error(screen.getByRole("img"));
    expect(screen.getByText("Aperçu indisponible")).toBeTruthy();
    expect(document.querySelector("img")).toBeNull();
  });

  it("donne les proportions de l'image au style (le damier ne déborde pas autour)", () => {
    render(<AdminImageThumb {...base} src="/images/logo.webp" />);
    expect(screen.getByRole("img").style.getPropertyValue("--ratio-image")).toBe("1600 / 900");
  });

  it("dimensions inconnues : aucune proportion inventée", () => {
    render(<AdminImageThumb alt="x" src="/images/logo.webp" width={0} height={0} />);
    expect(screen.getByRole("img").style.getPropertyValue("--ratio-image")).toBe("");
  });
});
