// @vitest-environment jsdom
/** Un lien ouvert dans un nouvel onglet (PDF d'un devis) n'est pas préchargé. */
import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ prefetch: [] as unknown[] }));
vi.mock("next/link", () => ({
  default: (p: { prefetch?: boolean; href: string }) => {
    h.prefetch.push(p.prefetch);
    return <a href={p.href}>lien</a>;
  },
}));

import { AdminButton } from "./AdminButton";

afterEach(() => {
  cleanup();
  h.prefetch = [];
});

describe("AdminButton en lien", () => {
  it("nouvel onglet : aucun préchargement", () => {
    render(
      <AdminButton href="/api/qualiopi/devis/1/apercu" target="_blank">
        PDF
      </AdminButton>,
    );
    expect(h.prefetch).toEqual([false]);
  });

  it("lien ordinaire : préchargement laissé par défaut", () => {
    render(<AdminButton href="/fr/x">Voir</AdminButton>);
    expect(h.prefetch).toEqual([undefined]);
  });
});
