// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import path from "node:path";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { TEXTES_AIDE } from "@/features/apporteurs-reseau/demande-aide-textes";

import { LienAide } from "./LienAide";

vi.mock("next/navigation", () => ({ useParams: () => ({ id: "a b", jeton: "j" }) }));
afterEach(cleanup);

describe("lien « Besoin d'aide ? »", () => {
  it("affiche le texte commun et mène à la page d'aide", () => {
    render(<LienAide />);
    const lien = screen.getByRole("link", { name: TEXTES_AIDE.lien });
    expect(lien.getAttribute("href")).toBe("/apporteur/dossier/a%20b/j/aide");
  });

  it("n'embarque pas les textes du formulaire : il est sur presque toutes les pages", () => {
    const source = readFileSync(path.join(__dirname, "LienAide.tsx"), "utf8");
    expect(source).not.toContain("demande-aide-textes");
  });
});
