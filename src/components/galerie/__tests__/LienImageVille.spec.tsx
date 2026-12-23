import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/server/image-bank/liens-croises", () => ({
  ficheGalerieDeVille: async () => "fiche",
}));
vi.mock("@/i18n/navigation", () => ({
  Link: ({ children }: { children: React.ReactNode }) => <span data-lien>{children}</span>,
}));

import { LienImageVille } from "../LienImageVille";

describe("LienImageVille — français correct quel que soit le nom (G3)", () => {
  it.each(["Le Mans", "Le Havre", "Angers"])(
    "%s : aucune préposition devant le nom",
    async (nom) => {
      const html = renderToStaticMarkup(await LienImageVille({ villeSlug: "x", villeNom: nom }));
      expect(html).toContain(`${nom} : voir`);
      expect(html).not.toContain(`de ${nom}`);
    },
  );
});
