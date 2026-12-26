// Lot 9 : la page des modèles est réservée à ceux qui peuvent contresigner (même droit que les actions).
import type { ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ role: "admin" as string }));
vi.mock("@/server/auth/garde-page", () => ({
  gardePage: async () => ({ autorise: true, role: h.role }),
}));
vi.mock("@/components/admin/apporteurs/modeles/ModelesEmails", () => ({
  ModelesEmails: ({ modeles }: { modeles: unknown[] }) => <p>{modeles.length} modèles</p>,
}));
vi.mock("@/features/apporteurs-reseau/modeles-emails", () => ({
  GABARITS_MODELES: ["apporteur-kbis-a-deposer"],
  lireModeleEnregistre: async () => null,
  objetParDefaut: async () => "Objet",
}));
vi.mock("@/lib/email/templates/apporteur-demarrage", () => ({
  VARIABLES_DU_GABARIT: { "apporteur-kbis-a-deposer": ["{prenom}"] },
  texteParDefautEnVariables: () => "Texte",
}));
vi.mock("@/features/apporteurs-reseau/modeles-changement-adresse", () => ({
  lireApercusChangementAdresse: async () => [{ gabarit: "apporteur-email-change" }],
}));
vi.mock("@/components/admin/apporteurs/modeles/ModelesChangementAdresse", () => ({
  ModelesChangementAdresse: ({ apercus }: { apercus: unknown[] }) => (
    <p>{apercus.length} e-mails du changement d&apos;adresse (texte fixe)</p>
  ),
}));
vi.mock("@/server/email/outbox-policy", () => ({ libelleTemplateEmail: () => "Kbis" }));

import Page from "../page";

beforeEach(() => {
  h.role = "admin";
});

describe("Modèles d'e-mails (page)", () => {
  it("charge les modèles pour un administrateur", async () => {
    const el = await Page({ params: Promise.resolve({ adminPrefix: "x" }) });
    const html = renderToStaticMarkup(el as ReactElement);
    expect(html).toContain("1 modèles");
  });
  it("montre aussi les e-mails du changement d'adresse, en lecture seule", async () => {
    const el = await Page({ params: Promise.resolve({ adminPrefix: "x" }) });
    expect(renderToStaticMarkup(el as ReactElement)).toContain(
      "1 e-mails du changement d&#x27;adresse (texte fixe)",
    );
  });
  it("refuse un rôle qui ne peut pas contresigner", async () => {
    h.role = "responsable_qualite";
    const el = await Page({ params: Promise.resolve({ adminPrefix: "x" }) });
    expect(renderToStaticMarkup(el as ReactElement)).toContain("Réservé aux administrateurs.");
  });
});
