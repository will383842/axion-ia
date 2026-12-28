// M2 (recette console) : le bouton se ferme pendant l'envoi ; au repos, balisage inchangé.
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ pending: false }));
vi.mock("react-dom", async (o) => ({
  ...(await o<typeof import("react-dom")>()),
  useFormStatus: () => ({ pending: h.pending }),
}));

import { BoutonEnvoi } from "../BoutonEnvoi";

describe("BoutonEnvoi", () => {
  it("au repos : un bouton d'envoi ordinaire", () => {
    h.pending = false;
    expect(renderToStaticMarkup(<BoutonEnvoi className="admin-button">Valider</BoutonEnvoi>)).toBe(
      '<button type="submit" class="admin-button">Valider</button>',
    );
  });
  it("pendant l'envoi : inactif", () => {
    h.pending = true;
    expect(renderToStaticMarkup(<BoutonEnvoi>Valider</BoutonEnvoi>)).toContain('disabled=""');
  });
});
