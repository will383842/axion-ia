// Lot 2b : l'interface des réponses à cliquer. Interrupteur éteint = formulaire actuel inchangé.
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("./actions-v2", () => ({
  enregistrerBrouillonAction: vi.fn(),
  enregistrerBrouillonAutoAction: vi.fn(),
  preparerMaPageAction: vi.fn(),
}));

import { CHOIX_REDACTION, IDS_CHOIX_REDACTION } from "@/lib/equipe/donnees/choix-redaction";
import { FormulaireMaPageV2 } from "./FormulaireMaPageV2";

const rendre = (choixRedaction: boolean, reponses: Record<string, string> = {}) =>
  renderToStaticMarkup(
    <FormulaireMaPageV2
      id="id"
      jeton="jeton"
      brouillon={{ reponses, afficherVille: false, aUnePhoto: false } as never}
      lienExemple="/exemple"
      choixRedaction={choixRedaction}
    />,
  );

describe("formulaire : réponses à cliquer (lot 2b)", () => {
  it("éteint : aucune case, aucun champ caché, rien de plus que le formulaire actuel", () => {
    const html = rendre(false);
    expect(html).not.toContain("choix_redaction_present");
    expect(html).not.toContain("groupe-choix");
    for (const id of IDS_CHOIX_REDACTION) expect(html).not.toContain(`name="q_${id}"`);
    expect(html).toBe(
      renderToStaticMarkup(
        <FormulaireMaPageV2
          id="id"
          jeton="jeton"
          brouillon={{ reponses: {}, afficherVille: false, aUnePhoto: false } as never}
          lienExemple="/exemple"
        />,
      ),
    );
  });
  it("allumé : un fieldset et une legend par liste, cases natives, 8 choix au plus", () => {
    const html = rendre(true);
    // Le formulaire porte déjà d'autres fieldset (périodes) : on compte seulement ceux que l'interrupteur ajoute.
    const nb = (h: string) => h.match(/<fieldset/g)?.length ?? 0;
    expect(nb(html) - nb(rendre(false))).toBe(3);
    for (const id of IDS_CHOIX_REDACTION) {
      const { titre, choix } = CHOIX_REDACTION[id];
      expect(html).toContain(`<legend`);
      expect(html).toContain(titre.replace(/'/g, "&#x27;"));
      expect(choix.length).toBeLessThanOrEqual(8);
      const n = html.match(new RegExp(`name="q_${id}"`, "g")) ?? [];
      expect(n).toHaveLength(choix.length);
    }
    expect(html).toContain('name="choix_redaction_present"');
    // Chaque case est dans un <label> (libellé cliquable) et rien ne dépend de JavaScript.
    expect(html).not.toContain("onChange");
  });
  it("allumé : les choix déjà enregistrés sont cochés, les autres non", () => {
    const html = rendre(true, { qualites: "l'écoute ; le franc-parler" });
    expect(html.match(/<input[^>]*name="q_qualites"[^>]*checked/g)).toHaveLength(2);
    expect(html).not.toMatch(/<input[^>]*name="q_types_entreprises"[^>]*checked/);
  });
  it("aucune promesse « vous validez » ni « généré par IA »", () => {
    const html = rendre(true);
    expect(html).not.toMatch(/vous validez|généré par (l'|une )?(IA|intelligence)/i);
  });
});
