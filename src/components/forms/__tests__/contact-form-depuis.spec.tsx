// @vitest-environment jsdom
import { render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const form = vi.hoisted(() => vi.fn());
vi.mock("@/components/forms/UnifiedContactForm", () => ({
  UnifiedContactForm: (p: { source?: string }) => {
    form(p.source);
    return null;
  },
}));

import { ContactFormDepuis } from "../ContactFormDepuis";

afterEach(() => {
  form.mockClear();
  window.history.replaceState({}, "", "/");
});

describe("/contact garde le rattachement à la page d'un collaborateur", () => {
  it("?depuis=equipe-<slug> : source tracée equipe-page:<slug>", () => {
    window.history.replaceState({}, "", "/fr/contact?depuis=equipe-gaelle-nantes");
    render(<ContactFormDepuis />);
    expect(form).toHaveBeenLastCalledWith("equipe-page:gaelle-nantes");
  });
  it("valeur brute ou absente : /contact", () => {
    window.history.replaceState({}, "", "/fr/contact?depuis=equipe-<x>");
    render(<ContactFormDepuis />);
    expect(form).toHaveBeenLastCalledWith("/contact");
  });
});
