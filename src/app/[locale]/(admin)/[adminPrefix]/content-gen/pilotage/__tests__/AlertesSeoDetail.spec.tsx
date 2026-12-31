/** Alertes envoyées : le détail et l'action sont à l'écran, une alerte close le dit. */
// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { AlertesSeoEtats } from "../_v2/AlertesSeoEtats";

vi.mock("@/server/actions/content-gen/marquer-alerte-seo", () => ({
  marquerAlerteSeoAction: vi.fn(),
}));
afterEach(cleanup);

const ligne = {
  cle: "a",
  titre: "Titre inventé",
  etat: "en_cours" as const,
  renvois: 3,
  derniereLe: "2026-12-16T10:00:00Z",
  quoi: "/fr/exemple : balise de partage absente.",
  action: "Corriger les balises.",
};

describe("AlertesSeoEtats", () => {
  it("affiche le détail et quoi faire", () => {
    render(<AlertesSeoEtats lignes={[ligne]} />);
    expect(screen.getByText(ligne.quoi)).toBeTruthy();
    expect(screen.getByText(ligne.action, { exact: false })).toBeTruthy();
  });

  it("une alerte close le dit, avec sa date", () => {
    render(<AlertesSeoEtats lignes={[{ ...ligne, closeeLe: "2026-12-18T10:00:00Z" }]} />);
    expect(screen.getByText("Close")).toBeTruthy();
    expect(document.body.textContent).toContain("close le 18/12/2026");
  });
});
