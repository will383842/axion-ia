/**
 * @vitest-environment node
 *
 * Champ photo de « Ma page » : la reprise de la photo d'espace n'apparaît que si le serveur la propose.
 */
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/prisma", () => ({ prisma: {} }));

import { ReprisePhotoEspace } from "./ReprisePhotoEspace";

const rendu = (proposee: boolean) =>
  renderToStaticMarkup(
    <ReprisePhotoEspace id="d1" jeton="j" proposee={proposee}>
      <input type="file" name="photo" />
    </ReprisePhotoEspace>,
  );

describe("reprise de la photo d'espace", () => {
  it("proposée : aperçu protégé, texte, garder coché par défaut, dépôt présent", () => {
    const h = rendu(true);
    expect(h).toContain("Photo reprise de votre espace");
    expect(h).toContain('src="/apporteur/dossier/d1/j/ma-page/photo-espace"');
    expect(h).toMatch(/value="garder"[^>]*checked|checked[^>]*value="garder"/);
    expect(h).toContain("Garder cette photo");
    expect(h).toContain("Changer de photo");
    expect(h).toContain('name="photo"');
  });
  it("non proposée : seulement le champ de dépôt", () => {
    const h = rendu(false);
    expect(h).not.toContain("photoEspace");
    expect(h).not.toContain("photo-espace");
    expect(h).toContain('name="photo"');
  });
});
