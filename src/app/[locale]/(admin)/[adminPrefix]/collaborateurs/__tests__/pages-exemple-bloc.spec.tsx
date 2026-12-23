import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/server/equipe/page-exemple-serveur", () => ({
  lecteurPagesExemple: () => ({ slugs: async () => ["paul-nantes"], estPublie: async () => true }),
}));
vi.mock("@/server/actions/equipe/pages-exemple", () => ({
  enregistrerPagesExempleAction: vi.fn(),
}));

import { ReglagePagesExemple } from "@/components/admin/collaborateurs/ReglagePagesExemple";

async function html(peutEcrire: boolean) {
  const ui = await ReglagePagesExemple({ peutEcrire });
  return renderToStaticMarkup(ui);
}

describe("ReglagePagesExemple", () => {
  it("tout administrateur lit la liste et la cible ; seul le super_admin a le formulaire", async () => {
    const lecture = await html(false);
    expect(lecture).toContain("Pages d&#x27;exemple");
    expect(lecture).toContain("paul-nantes");
    expect(lecture).toContain("/fr/equipe/paul-nantes");
    expect(lecture).not.toMatch(/<form|<textarea|<button/);
    const ecriture = await html(true);
    expect(ecriture).toMatch(/<form/);
    expect(ecriture).toContain("Adresses des pages d&#x27;exemple, une par ligne (trois au plus)");
    expect(ecriture).toContain("Une page non publiée est sautée.");
    expect(ecriture).not.toContain("ALLUMER");
  });
});
