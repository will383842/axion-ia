/**
 * Une seule FAQPage par page (corr-faq-unique).
 * Les pages Audit émettaient deux déclarations : celle de la page et celle du <FaqAccordion>.
 * La liste de pages est extensible : la garde finale y ajoutera le reste du site.
 */
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
vi.mock("@/i18n/navigation", () => ({
  Link: (p: { href: unknown; className?: string; children?: React.ReactNode }) => (
    <a href={typeof p.href === "string" ? p.href : "#"} className={p.className}>
      {p.children}
    </a>
  ),
}));

// Composants asynchrones sans lien avec la FAQ : neutralisés pour le rendu synchrone.
vi.mock("@/components/services/RelatedKnowledge", () => ({ RelatedKnowledge: () => null }));
vi.mock("@/components/services/audit/ClientLogosMarqueeBand", () => ({
  ClientLogosMarqueeBand: () => null,
}));

vi.mock("@/components/nav/Breadcrumbs", () => ({ Breadcrumbs: () => null }));

import { AuditDetailPage } from "@/components/sections/AuditDetailPage";

const PAGES_AUDIT = [
  { nom: "/audit/strategique-pme", tier: "audit-strategique-pme" },
  { nom: "/audit/strategique-eti", tier: "audit-strategique-eti" },
  { nom: "/audit/cible", tier: "audit-cible" },
] as const;

const compter = (html: string) => (html.match(/"@type":\s*"FAQPage"/g) ?? []).length;

describe("une seule FAQPage par page", () => {
  for (const { nom, tier } of PAGES_AUDIT) {
    it(`${nom} : exactement une FAQPage dans le HTML rendu`, () => {
      const html = renderToStaticMarkup(<AuditDetailPage tier={tier} locale="fr" />);
      expect(compter(html)).toBe(1);
    });
  }
});
