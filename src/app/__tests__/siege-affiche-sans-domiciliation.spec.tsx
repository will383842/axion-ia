/**
 * Décision du propriétaire (2026-12-26) : l'adresse affichée sur `/mentions-legales` (fr et en) ne porte
 * plus le complément de domiciliation. La page est rendue en entier, avec les deux gabarits, à partir
 * d'un `legal_overrides` qui contient l'adresse complète (celle des factures, inchangée).
 *
 * `/conditions-generales` n'est PAS couverte : son texte est lié à `CGV_VERSION` par le cliquet
 * d'empreinte (`src/content/__tests__/cgv-version.spec.ts`), donc il ne change qu'avec une nouvelle version.
 */
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ adresse: "", nouvelle: true }));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    siteSetting: { findUnique: async () => ({ value: { addressSiege: h.adresse } }) },
  },
}));
vi.mock("next-intl/server", () => ({ setRequestLocale: () => undefined }));
vi.mock("@/i18n/navigation", () => ({
  Link: ({ href, children }: { href: string; children: ReactNode }) => (
    <a href={String(href)}>{children}</a>
  ),
}));
vi.mock("@/components/nav/Breadcrumbs", () => ({ Breadcrumbs: () => null }));
vi.mock("@/components/qualiopi/certifications-section", () => ({
  buildDeclarationActiviteSection: async () => null,
  buildQualiopiCertificationsSection: async () => null,
}));
vi.mock("@/lib/refonte/choix", () => ({
  pageNouvelle: async () => h.nouvelle,
  avecApercu: (_: string, meta: unknown) => meta,
}));

import MentionsLegales from "@/app/[locale]/mentions-legales/page";
import { IDENTITE_LEGALE, adresseSiegeUneLigne } from "@/lib/identite-legale-ssot";
import { adresseSiegeAffichee, resolveLegalIdentity } from "@/lib/legal-identity";

const INTERDITS = [/bo[îi]te 53/i, /ELITE BUREAUX/i];

beforeEach(() => {
  h.adresse = adresseSiegeUneLigne();
});

describe("mentions légales : siège affiché sans le complément de domiciliation", () => {
  for (const locale of ["fr", "en"] as const) {
    for (const nouvelle of [true, false]) {
      it(`${locale}, gabarit ${nouvelle ? "2027" : "d'origine"}`, async () => {
        h.nouvelle = nouvelle;
        const html = renderToStaticMarkup(
          await MentionsLegales({ params: Promise.resolve({ locale }) }),
        );
        for (const motif of INTERDITS) expect(html).not.toMatch(motif);
        expect(html).toContain("11 Avenue Paul Verlaine, 38100 Grenoble");
      });
    }
  }

  it("l'adresse complète reste celle que lisent les factures", async () => {
    expect(adresseSiegeUneLigne()).toContain(IDENTITE_LEGALE.complement);
    expect((await resolveLegalIdentity()).addressSiege).toBe(adresseSiegeUneLigne());
  });
});

describe("adresseSiegeAffichee : graphies possibles en console", () => {
  it.each([
    [
      "11 Avenue Paul Verlaine, ELITE BUREAUX - boîte 53, 38100 Grenoble",
      "11 Avenue Paul Verlaine, 38100 Grenoble",
    ],
    [
      "11 Avenue Paul Verlaine — Elite Bureaux boite 53 — 38100 Grenoble",
      "11 Avenue Paul Verlaine — 38100 Grenoble",
    ],
    [
      "11 Avenue Paul Verlaine, Boîte 53, 38100 Grenoble",
      "11 Avenue Paul Verlaine, 38100 Grenoble",
    ],
    [
      "ELITE BUREAUX - boîte 53, 11 Avenue Paul Verlaine, 38100 Grenoble",
      "11 Avenue Paul Verlaine, 38100 Grenoble",
    ],
    ["11 Avenue Paul Verlaine, 38100 Grenoble", "11 Avenue Paul Verlaine, 38100 Grenoble"],
    [
      "11 Avenue Paul Verlaine, ELITE BUREAUX - Bte 53, 38100 Grenoble",
      "11 Avenue Paul Verlaine, 38100 Grenoble",
    ],
    ["11 Avenue Paul Verlaine, Bte. 53, 38100 Grenoble", "11 Avenue Paul Verlaine, 38100 Grenoble"],
    [
      "11 Avenue Paul Verlaine, ELITE BUREAUX, BP 53, 38100 Grenoble",
      "11 Avenue Paul Verlaine, 38100 Grenoble",
    ],
    ["11 Avenue Paul Verlaine, B.P. 53, 38100 Grenoble", "11 Avenue Paul Verlaine, 38100 Grenoble"],
    [
      "11 Avenue Paul Verlaine - boîte postale 53, 38100 Grenoble",
      "11 Avenue Paul Verlaine, 38100 Grenoble",
    ],
    [
      "11 Avenue Paul Verlaine, ELITE BUREAUX - Boite postale n° 53, 38100 Grenoble",
      "11 Avenue Paul Verlaine, 38100 Grenoble",
    ],
    [
      "11 Avenue Paul Verlaine ELITE BUREAUX - boîte 53 , 38100 Grenoble",
      "11 Avenue Paul Verlaine, 38100 Grenoble",
    ],
    ["11 Avenue Paul Verlaine , BP 53 , 38100 Grenoble", "11 Avenue Paul Verlaine, 38100 Grenoble"],
    ["11 Avenue Paul Verlaine , 38100 Grenoble", "11 Avenue Paul Verlaine, 38100 Grenoble"],
    ["12 rue de l'IA, BP 530, 38000 Grenoble", "12 rue de l'IA, BP 530, 38000 Grenoble"],
    ["12 rue de l'IA, Bte 5, 38000 Grenoble", "12 rue de l'IA, Bte 5, 38000 Grenoble"],
    ["12 rue de l'IA, boîte 530, 38000 Grenoble", "12 rue de l'IA, boîte 530, 38000 Grenoble"],
    ["12 rue de l'IA, boîte 53a, 38000 Grenoble", "12 rue de l'IA, boîte 53a, 38000 Grenoble"],
    ["12 rue de l'IA, boîte 53", "12 rue de l'IA"],
    ["12 rue de l'IA, Bte 53, 38000 Grenoble", "12 rue de l'IA, 38000 Grenoble"],
  ])("%s", (saisie, affichee) => {
    expect(adresseSiegeAffichee(saisie)).toBe(affichee);
  });
});
