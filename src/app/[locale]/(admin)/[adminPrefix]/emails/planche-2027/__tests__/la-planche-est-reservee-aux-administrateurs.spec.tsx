/**
 * Planche des e-mails 2027 : réservée aux ADMINISTRATEURS (super_admin, admin).
 *
 * Un passage à `gardePage("consultation")` seul l'avait ouverte à tout rôle de la console
 * (`reader`, `editor`, `secretaire`, `responsable_qualite`). Ce test rend la VRAIE page, avec la
 * vraie garde ; seuls la session et le rendu des gabarits sont doublés. Hors administrateurs,
 * aucun gabarit n'est rendu et le refus nomme le rôle.
 */
import type { ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { peutVoirPlancheEmails2027 } from "@/server/auth/habilitations";

const d = vi.hoisted(() => ({
  session: null as unknown,
  renderEmailTemplate: vi.fn(),
}));

vi.mock("@/auth", () => ({ auth: () => Promise.resolve(d.session) }));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`NEXT_REDIRECT ${url}`);
  },
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
}));
vi.mock("@/lib/email/templates", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/email/templates")>()),
  renderEmailTemplate: (...args: unknown[]) => d.renderEmailTemplate(...args),
}));

import Page from "../page";

const TOUS_LES_ROLES = [
  "super_admin",
  "admin",
  "responsable_qualite",
  "secretaire",
  "editor",
  "reader",
] as const;

async function rendre(role: string | null): Promise<string> {
  d.session = { user: { id: "u-1", role } };
  const el = (await Page({
    params: Promise.resolve({ adminPrefix: "p" }),
    searchParams: Promise.resolve({ famille: "alertes" }),
  })) as ReactElement;
  return renderToStaticMarkup(el);
}

beforeEach(() => {
  d.renderEmailTemplate.mockReset();
  d.renderEmailTemplate.mockResolvedValue({
    subject: "Objet",
    html: "<p>corps</p>",
    text: "corps",
  });
});

describe("planche 2027 : administrateurs seulement", () => {
  it.each(TOUS_LES_ROLES)("prédicat du SSOT, rôle « %s »", (role) => {
    expect(peutVoirPlancheEmails2027(role)).toBe(role === "super_admin" || role === "admin");
  });

  it("rôle inconnu, vide ou absent : refusé", () => {
    for (const r of [undefined, null, "", "Admin", "root"]) {
      expect(peutVoirPlancheEmails2027(r)).toBe(false);
    }
  });

  it.each(["responsable_qualite", "secretaire", "editor", "reader"])(
    "rôle « %s » : refus nommé, aucun e-mail rendu",
    async (role) => {
      const html = await rendre(role);
      expect(html).toContain("réservée aux administrateurs");
      expect(d.renderEmailTemplate).not.toHaveBeenCalled();
    },
  );

  it.each(["super_admin", "admin"])("rôle « %s » : la planche rend les gabarits", async (role) => {
    const html = await rendre(role);
    expect(html).not.toContain("réservée aux administrateurs");
    expect(d.renderEmailTemplate).toHaveBeenCalled();
  });

  it("sans rôle reconnu : refus, aucun e-mail rendu", async () => {
    const html = await rendre(null);
    expect(html).toContain("pas de rôle reconnu");
    expect(d.renderEmailTemplate).not.toHaveBeenCalled();
  });

  it("sans session : redirection vers la connexion", async () => {
    d.session = null;
    await expect(
      Page({
        params: Promise.resolve({ adminPrefix: "p" }),
        searchParams: Promise.resolve({}),
      }),
    ).rejects.toThrow("NEXT_REDIRECT /fr/p/login");
    expect(d.renderEmailTemplate).not.toHaveBeenCalled();
  });
});
