import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
}));
vi.mock("@/features/console-contenus/contrat-serveur", () => ({
  Cadre: () => null,
}));

import PageFiche from "../article/[cle]/page";
import { lireCleFicheUrl } from "@/features/console-contenus/liens";

const appeler = (cle: string) => PageFiche({ params: Promise.resolve({ adminPrefix: "x", cle }) });

describe("fiche : clé d'adresse", () => {
  it("un « % » mal formé donne un 404, pas une URIError", async () => {
    await expect(appeler("a-%E0%A4%A")).rejects.toThrow("NEXT_NOT_FOUND");
    await expect(appeler("%")).rejects.toThrow("NEXT_NOT_FOUND");
  });

  it("une clé valide s'affiche", async () => {
    await expect(appeler("a-123")).resolves.toBeTruthy();
  });

  it("lireCleFicheUrl ne lève jamais", () => {
    expect(lireCleFicheUrl("%")).toBeNull();
    expect(lireCleFicheUrl("a-1")).toEqual({ genre: "a", id: "1" });
  });
});
