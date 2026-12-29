import QRCode from "qrcode";
import { describe, expect, it, vi } from "vitest";

import { imagesDesCartes, MAX_IMAGES } from "./images";

describe("QR des cartes au nouveau dessin", () => {
  it("chaque image encode l'adresse de SA carte, et le nombre est borné", async () => {
    const espion = vi.spyOn(QRCode, "toString");
    const lignes = Array.from({ length: MAX_IMAGES + 5 }, (_, i) => ({
      code: `c${i}`,
      url: `https://exemple.invalid/c/c${i}`,
    }));
    const images = await imagesDesCartes(lignes);
    expect(Object.keys(images)).toHaveLength(MAX_IMAGES);
    expect(espion.mock.calls[3]![0]).toBe("https://exemple.invalid/c/c3");
    const svg = Buffer.from(images["c3"]!.split(",")[1]!, "base64").toString("utf8");
    expect(svg).toBe(
      await QRCode.toString("https://exemple.invalid/c/c3", { type: "svg", margin: 1 }),
    );
    expect(images["c3"]).not.toBe(images["c4"]);
  });
});
