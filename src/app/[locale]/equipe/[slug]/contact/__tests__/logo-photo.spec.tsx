/** Page « Écrire à » : l'adresse de l'avatar suit l'état de l'interrupteur du logo sur la photo. */
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { indexable } from "@/lib/equipe/__fixtures__/hub-type";

const etat = vi.hoisted(() => ({ logo: false, contact: true, lecture: "ok" as "ok" | "echec" }));

vi.mock("next-intl/server", () => ({ setRequestLocale: () => undefined }));
vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("introuvable");
  },
}));
vi.mock("@/i18n/navigation", () => ({
  Link: ({ href, children }: { href: unknown; children?: ReactNode }) => (
    <a href={typeof href === "string" ? href : "/fr"}>{children}</a>
  ),
}));
vi.mock("@/components/nav/Breadcrumbs", () => ({ Breadcrumbs: () => null }));
vi.mock("@/components/marketing/JsonLd", () => ({ JsonLd: () => null }));
vi.mock("@/components/forms/FormulaireEcrireA", () => ({ FormulaireEcrireA: () => null }));
vi.mock("@/features/unified-contact/actions-equipe", () => ({
  submitContactEquipeAction: vi.fn(),
}));
vi.mock("@/lib/seo", () => ({
  buildProductMetadata: async () => ({}),
  SITE_URL: "https://x.invalid",
}));
vi.mock("@/server/equipe/demandes/promesse", () => ({ promesseInformation: async () => false }));
vi.mock("@/lib/equipe/collaborateurs", () => ({
  lireReperesFiche: async () => null,
  resoudreFicheEquipe: async () => ({
    type: "membre",
    membre: indexable({
      slug: "camille-lyon",
      photoUrl1024: `/api/equipe/photo/${"1a2b3c4d" + "5".repeat(24)}/1024`,
      photoUrl256: `/api/equipe/photo/${"1a2b3c4d" + "5".repeat(24)}/256`,
    }),
  }),
}));
vi.mock("@/server/equipe/interrupteurs", () => ({
  CLES_EQUIPE: { logoPhoto: "equipe.logo_photo" },
  interrupteurEquipeActif: async (cle: string) => {
    if (cle === "equipe.logo_photo") {
      if (etat.lecture === "echec") throw new Error("base indisponible");
      return etat.logo;
    }
    return etat.contact;
  },
}));

import Page from "../page";

const rendre = async () =>
  renderToStaticMarkup(
    await Page({ params: Promise.resolve({ locale: "fr", slug: "camille-lyon" }) }),
  );

beforeEach(() => {
  etat.logo = false;
  etat.lecture = "ok";
});

describe("page de contact : avatar selon l'interrupteur du logo", () => {
  it("allumé : l'avatar est la vignette 256, toujours sans logo ni marqueur l2", async () => {
    etat.logo = true;
    const html = await rendre();
    expect(html).toMatch(/\/equipe\/photo\/camille-lyon-[a-z]+-axion-ia-[a-f0-9]{8}-256\.webp/);
    expect(html).not.toContain("-l2-256");
  });

  it("éteint : l'avatar garde l'adresse d'avant, sans marqueur", async () => {
    const html = await rendre();
    expect(html).toMatch(/\/equipe\/photo\/camille-lyon-[a-z]+-axion-ia-[a-f0-9]{8}-256\.webp/);
    expect(html).not.toContain("-l2-");
  });

  it("lecture de l'interrupteur en échec : traité comme éteint, la page s'affiche", async () => {
    etat.lecture = "echec";
    const html = await rendre();
    expect(html).not.toContain("-l2-");
    expect(html).toContain("Écrire à");
  });
});
