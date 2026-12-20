import { describe, expect, it, vi } from "vitest";
import { render } from "@testing-library/react";
import { ProfilProvisoire } from "../ProfilProvisoire";
import { BlocAxionProvisoire } from "../BlocAxionProvisoire";

vi.mock("@/i18n/navigation", () => ({
  Link: ({ href, children, ...props }: { href: string; children?: unknown }) => (
    <a href={href} {...(props as object)}>
      {children as never}
    </a>
  ),
}));

const gabarit = { h1: "Zoé, Lyon", blocs: [{ id: "a", texte: "Arrivée en 2026" }] } as never;

describe("ProfilProvisoire : bloc Axion-IA.com", () => {
  it("affiche le bloc commun entre les faits et le bouton", () => {
    const { container } = render(
      <ProfilProvisoire slug="zoe-lyon" prenom="Zoé" initiales="Z" gabarit={gabarit} />,
    );
    const bloc = container.querySelector('[data-bloc="axion-provisoire"]');
    expect(bloc).not.toBeNull();
    expect(bloc?.querySelector("h2")?.textContent).toContain("Axion-IA.com");
    const h = container.querySelectorAll("h1, h2");
    expect(h[0]?.tagName).toBe("H1");
    const bouton = container.querySelector('a[href="/equipe/zoe-lyon/contact"]');
    expect(bloc?.compareDocumentPosition(bouton as Node)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
  });

  it("ne porte aucune donnée de personne, aucun prix, aucun mot interdit", () => {
    const { container } = render(<BlocAxionProvisoire />);
    const t = container.textContent ?? "";
    expect(t).not.toMatch(/Zoé|Lyon/);
    expect(t).not.toMatch(/Grenoble|Aucun gain garanti|€/);
    expect(container.querySelector("img, svg")).toBeNull();
  });
});
