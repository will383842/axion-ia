// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { MentionRetouchee } from "./MentionRetouchee";

afterEach(cleanup);

describe("MentionRetouchee", () => {
  it("affiche « Retouchée le… » avec la date quand la fiche a été retouchée", () => {
    render(<MentionRetouchee retoucheLe="2026-12-10T00:00:00.000Z" />);
    expect(screen.getByText(/Retouchée le .*10.*déjà chargée/)).toBeTruthy();
  });

  it("n'affiche rien sans date de retouche", () => {
    const { container } = render(<MentionRetouchee retoucheLe={null} />);
    expect(container.textContent).toBe("");
  });
});
