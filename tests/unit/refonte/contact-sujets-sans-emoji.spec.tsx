// @vitest-environment jsdom
/** Charte § 11 : aucun émoji dans les sujets du formulaire de contact, texte seul. */
import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const { langue } = vi.hoisted(() => ({ langue: { valeur: "fr" } }));
vi.mock("@/features/unified-contact/actions", () => ({
  submitUnifiedContactAction: vi.fn(),
  finaliserPiecesJointesAction: vi.fn(),
}));
vi.mock("next-intl", () => ({ useLocale: () => langue.valeur }));
vi.mock("next/navigation", () => ({ usePathname: () => "/fr/contact" }));
vi.mock("@/i18n/navigation", () => ({
  Link: ({ children }: { children?: React.ReactNode }) => <span>{children}</span>,
}));

import { UnifiedContactForm } from "@/components/forms/UnifiedContactForm";
import { UNIFIED_CONTACT_TYPES } from "@/lib/schemas/unified-contact-schema";

vi.stubGlobal(
  "ResizeObserver",
  class {
    observe() {}
    unobserve() {}
    disconnect() {}
  },
);

const EMOJI = /(?![©®™])\p{Extended_Pictographic}|\p{Regional_Indicator}|\uFE0F/u;

afterEach(cleanup);

describe("sujets du formulaire de contact : du texte, aucun émoji", () => {
  it.each(["fr", "en"])("%s", (valeur) => {
    langue.valeur = valeur;
    const { container } = render(<UnifiedContactForm />);
    const radios = [...container.querySelectorAll<HTMLInputElement>('input[name="type"]')];
    expect(radios.map((r) => r.value).sort()).toEqual([...UNIFIED_CONTACT_TYPES].sort());

    for (const radio of radios) {
      const pastille = radio.closest("label")!;
      expect(pastille.textContent?.trim(), radio.value).not.toBe("");
      // Aucun élément vide laissé à la place de l'émoji : le libellé vient en premier.
      expect(pastille.lastElementChild?.firstChild?.nodeType, radio.value).toBe(Node.TEXT_NODE);
    }
    expect(container.textContent).not.toMatch(EMOJI);
  });
});
