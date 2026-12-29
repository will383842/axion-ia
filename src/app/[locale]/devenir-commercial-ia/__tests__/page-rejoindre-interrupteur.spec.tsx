/**
 * F3 : `/devenir-commercial-ia` — interrupteur `equipe.page_rejoindre`.
 * Éteint = page actuelle inchangée ; allumé = page « Rejoindre l'équipe ».
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";

const etat = vi.hoisted(() => ({ actif: false }));

// Refonte 2027 : la clé « landing-apporteurs » reste à « ancienne » ; ces tests ne passent pas par l'aperçu admin.
vi.mock("@/lib/refonte/choix", () => ({
  pageNouvelle: async () => false,
  avecApercu: (_id: string, meta: unknown) => meta,
}));
vi.mock("next-intl/server", () => ({
  setRequestLocale: () => undefined,
  getLocale: async () => "fr",
  getTranslations: async () => (k: string) => k,
}));
vi.mock("@/i18n/navigation", () => ({
  useRouter: () => ({ push: () => undefined }),
  Link: ({ href, children, ...rest }: { href: string; children?: ReactNode }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));
vi.mock("@/components/nav/Breadcrumbs", () => ({ Breadcrumbs: () => null }));
vi.mock("next/image", () => ({
  // eslint-disable-next-line @next/next/no-img-element
  default: ({ src, alt }: { src: string; alt: string }) => <img src={src} alt={alt} />,
}));
vi.mock("@/components/reviews/BlocAvisCollaborateurs", () => ({
  BlocAvisCollaborateurs: () => null,
}));
vi.mock("@/server/equipe/interrupteurs", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/server/equipe/interrupteurs")>()),
  interrupteurEquipeActif: async () => etat.actif,
}));
vi.mock("@/lib/equipe/collaborateurs", () => ({ listPublishedMembers: async () => [] }));

import Page, { generateMetadata } from "../page";

const rendre = async () =>
  renderToStaticMarkup(await Page({ params: Promise.resolve({ locale: "fr" }) }));

describe("/devenir-commercial-ia — interrupteur page_rejoindre", () => {
  beforeEach(() => {
    etat.actif = false;
  });

  it("éteint : page actuelle, aucune trace de la nouvelle", async () => {
    const h = await rendre();
    expect(h).not.toContain("data-page-rejoindre");
    expect(h).not.toContain("Qui est dans votre région");
    const m = await generateMetadata({ params: Promise.resolve({ locale: "fr" }) });
    expect(JSON.stringify(m.title)).toContain("Devenir apporteur d’affaires IA · Axion-IA.com");
  });

  it("allumé : nouvelle page et métadonnées v8, même adresse", async () => {
    etat.actif = true;
    const h = await rendre();
    expect(h).toContain("data-page-rejoindre");
    expect(h.replace(/<[^>]+>/g, "")).toContain("Devenez apporteur d’affaires");
    // Fil d'Ariane du socle 2027 : mêmes liens, mêmes libellés, même BreadcrumbList.
    expect(h).toContain('class="p27-fil"');
    for (const x of ['href="/fr"', 'href="/fr/equipe"', '"name":"Rejoindre l\'équipe"'])
      expect(h).toContain(x);
    const m = await generateMetadata({ params: Promise.resolve({ locale: "fr" }) });
    expect(JSON.stringify(m.title)).toContain("Devenir apporteur d’affaires IA · Axion-IA.com");
    expect(m.alternates?.canonical).toMatch(/\/fr\/devenir-commercial-ia$/);
  });
});
