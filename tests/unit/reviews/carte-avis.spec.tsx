// @vitest-environment node
// Lot L2 — carte d'avis : étoiles, deux dates, badge « expérience vérifiée », entreprise au choix.
import { renderToStaticMarkup } from "react-dom/server";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/prisma", () => ({ prisma: {} }));
vi.mock("@/i18n/navigation", () => ({
  Link: ({ children }: { children?: ReactNode }) => <a href="#x">{children}</a>,
}));
vi.mock("next/image", () => ({
  default: (p: { alt: string }) => <img alt={p.alt} />,
}));

import { ReviewCard } from "@/components/reviews/ReviewCard";

function avis(extra: Record<string, unknown> = {}) {
  return {
    id: "1",
    slug: "avis-1",
    authorFirstName: "Marie",
    authorLastInitial: "D.",
    companyName: "Cabinet Dupont",
    clientSector: null,
    cityName: null,
    serviceLine: null,
    offre: "journee_ia",
    rating: 4,
    title: "Utile",
    comment: "Une journée très utile pour toute l'équipe.",
    photoUrl: null,
    photoAlt: null,
    replyBody: null,
    isVerified: false,
    origine: "spontane",
    entrepriseAffichee: true,
    dateExperience: new Date("2026-03-01T00:00:00Z"),
    premierePublicationAt: new Date("2026-10-02T10:00:00Z"),
    publishedAt: new Date("2026-11-20T10:00:00Z"),
    createdAt: new Date("2026-09-01T10:00:00Z"),
    ...extra,
  } as never;
}
const rendre = (r: never) =>
  renderToStaticMarkup(<ReviewCard review={r} />).replace(/<[^>]+>/g, "");

describe("ReviewCard", () => {
  it("montre la date de l'expérience ET la date de publication", () => {
    const html = rendre(avis());
    expect(html).toContain("Expérience : mars 2026");
    expect(html).toContain("Publié le 2 octobre 2026");
    expect(html).toContain("Journée IA");
  });
  it("badge « Expérience vérifiée » seulement pour un avis reçu par invitation", () => {
    expect(rendre(avis())).not.toContain("Expérience vérifiée");
    expect(rendre(avis({ origine: "invitation" }))).toContain("Expérience vérifiée");
  });
  it("entreprise masquée quand l'auteur ne veut pas qu'elle apparaisse", () => {
    expect(rendre(avis())).toContain("Cabinet Dupont");
    expect(rendre(avis({ entrepriseAffichee: false }))).not.toContain("Cabinet Dupont");
  });
  it("note lisible sans image (texte pour lecteur d'écran)", () => {
    expect(renderToStaticMarkup(<ReviewCard review={avis()} />)).toMatch(/Note : 4 sur 5/);
  });
  it("sans date d'expérience, pas de ligne vide", () => {
    expect(rendre(avis({ dateExperience: null }))).not.toContain("Expérience :");
  });
});
