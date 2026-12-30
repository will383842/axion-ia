import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

const h = vi.hoisted(() => ({ erreur: "" }));

vi.mock("./ZoneActivation", () => ({
  useActivation: () => ({
    state: { ok: false, error: h.erreur },
    formAction: () => undefined,
    pending: false,
  }),
}));

import { MSG_MOT_DE_PASSE_INCORRECT } from "@/features/admin-auth/messages-identite";
import { Setup2FAForm } from "./Setup2FAForm";

const champ = (html: string, id: string) =>
  html.match(new RegExp(`<input[^>]*id="${id}"[^>]*>`))?.[0] ?? "";

beforeEach(() => {
  h.erreur = "";
});

describe("Setup2FAForm", () => {
  it("mot de passe faux : l'erreur est reliée au champ mot de passe et au champ code", () => {
    h.erreur = MSG_MOT_DE_PASSE_INCORRECT;
    const html = renderToStaticMarkup(<Setup2FAForm />);
    expect(champ(html, "password")).toContain('aria-describedby="code-erreur"');
    expect(champ(html, "password")).toContain('aria-invalid="true"');
    expect(champ(html, "code")).toContain('aria-describedby="code-erreur"');
  });

  it("code faux : le champ mot de passe n'est pas marqué", () => {
    h.erreur = "Code 2FA incorrect.";
    const html = renderToStaticMarkup(<Setup2FAForm />);
    expect(champ(html, "password")).not.toContain("aria-invalid");
    expect(champ(html, "password")).not.toContain("aria-describedby");
    expect(champ(html, "code")).toContain('aria-describedby="code-erreur"');
  });
});
