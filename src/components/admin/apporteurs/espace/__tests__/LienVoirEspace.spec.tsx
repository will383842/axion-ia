import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/link", () => ({
  default: ({ href, children, ...r }: { href: string; children: React.ReactNode }) => (
    <a href={href} {...r}>
      {children}
    </a>
  ),
}));

import { LienVoirEspace } from "../LienVoirEspace";

const ID = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";
const rendre = (role: string | null) =>
  renderToStaticMarkup(<LienVoirEspace role={role} adminPrefix="admin-x" apporteurId={ID} />);

describe("LienVoirEspace", () => {
  it.each(["super_admin", "admin"])(
    "%s voit le lien vers la route console (« voir en tant que »)",
    (role) => {
      const html = rendre(role);
      expect(html).toContain("Voir son espace");
      expect(html).toContain(`href="/fr/admin-x/apporteurs/${ID}/espace"`);
      expect(html).not.toContain("jeton");
    },
  );
  // « Voir en tant que » (2026-12-11) : réservé aux administrateurs.
  it.each(["responsable_qualite", "secretaire", "editor", "reader", null])(
    "%s ne voit rien",
    (role) => {
      expect(rendre(role)).toBe("");
    },
  );
});
