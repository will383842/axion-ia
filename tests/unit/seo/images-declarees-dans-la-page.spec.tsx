/**
 * IMAGES-145 — chaque image déclarée dans le manifeste (plan des images, données structurées) est
 * dans une balise d'image de la page rendue, avec le même texte alternatif quand la page en écrit un.
 */
import type { ReactElement } from "react";
import { afterAll, describe, expect, it, vi } from "vitest";

// Base bouchon (ADR 0026) ; la certification est ouverte pour que sa page se rende.
vi.hoisted(() => {
  process.env["DATABASE_URL"] ??= "postgresql://stub:stub@stub.invalid:5432/stub";
  process.env["REDIS_URL"] ??= "redis://stub.invalid:6379";
  process.env["SKIP_ENV_VALIDATION"] ??= "true";
  process.env["OF_PUBLIC_DISCLOSURE_ENABLED"] = "true";
  process.env["QUALIOPI_CERTIFICATION_OBTENUE"] = "true";
});

vi.mock("@/auth", () => ({ auth: async () => null, signIn: vi.fn(), signOut: vi.fn() }));
vi.mock("next-auth", () => ({ default: () => ({ auth: async () => null }), AuthError: Error }));
vi.mock("next/link", () => ({
  default: ({ href, children, prefetch: _p, ...reste }: Record<string, unknown>) => (
    <a href={String(href)} {...reste}>
      {children as React.ReactNode}
    </a>
  ),
}));
vi.mock("@/i18n/navigation", () => ({
  Link: ({ href, children }: { href: unknown; children: React.ReactNode }) => (
    <a href={String(href)}>{children}</a>
  ),
  usePathname: () => "/",
  useRouter: () => ({}),
  redirect: () => {},
  permanentRedirect: () => {},
  getPathname: () => "/fr",
}));
vi.mock("next-intl/server", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next-intl/server")>()),
  setRequestLocale: () => {},
  getLocale: async () => "fr",
  getTranslations: async () => Object.assign((cle: string) => cle, { rich: (c: string) => c }),
}));
vi.mock("next-intl", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next-intl")>()),
  useLocale: () => "fr",
  useTranslations: () => Object.assign((cle: string) => cle, { rich: (c: string) => c }),
}));

import Affiches from "@/app/[locale]/affiches-ia/page";
import APropos from "@/app/[locale]/a-propos/page";
import Catalogue from "@/app/[locale]/catalogue/page";
import Certification from "@/app/[locale]/certification-qualiopi/page";
import Fiche from "@/app/[locale]/equipe/[slug]/page";
import GuideIa from "@/app/[locale]/guide-ia/page";
import PresseKit from "@/app/[locale]/presse/kit-media/page";
import Secteurs from "@/app/[locale]/secteurs/page";
import { getPageImages, PAGE_IMAGES_MANIFEST } from "@/lib/seo/page-images";

type Page = (props: { params: Promise<never> }) => unknown;

const PAGES: ReadonlyArray<readonly [string, Page, Record<string, string>]> = [
  ["/affiches-ia", Affiches as unknown as Page, {}],
  ["/catalogue", Catalogue as unknown as Page, {}],
  ["/a-propos", APropos as unknown as Page, {}],
  ["/equipe/williams", Fiche as unknown as Page, { slug: "williams" }],
  ["/secteurs", Secteurs as unknown as Page, {}],
  ["/certification-qualiopi", Certification as unknown as Page, {}],
  ["/presse/kit-media", PresseKit as unknown as Page, {}],
  ["/guide-ia", GuideIa as unknown as Page, {}],
];

/** Rend aussi les composants serveur asynchrones de l'arbre. */
async function rendre(element: ReactElement): Promise<string> {
  const { renderToReadableStream } = await import("react-dom/server.edge");
  const flux = await renderToReadableStream(element);
  await flux.allReady;
  return new Response(flux).text();
}

const balises = (html: string): string[] =>
  [...html.matchAll(/<(?:img|source|image)\b[^>]*>/g)].map((m) =>
    // `/_next/image?url=…` porte le chemin encodé ; un `%` seul dans un texte reste tel quel.
    m[0].replace(/%2F/gi, "/"),
  );

/** Entités HTML et apostrophe typographique ramenées à la même forme des deux côtés. */
const texte = (s: string): string =>
  s
    .replace(/’/g, "'")
    .replace(/&#x27;|&#39;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, "&");

afterAll(() => void vi.unstubAllEnvs());

describe("manifeste des images : chaque image déclarée est dans la page rendue", () => {
  it("toute page qui déclare une image est contrôlée ici", () => {
    const declarantes = PAGE_IMAGES_MANIFEST.filter((p) => p.images.length > 0).map((p) => p.path);
    expect(declarantes.sort()).toEqual(PAGES.map(([chemin]) => chemin).sort());
  });

  it.each(PAGES)(
    "%s",
    async (chemin, page, params) => {
      const element = (await page({
        params: Promise.resolve({ locale: "fr", ...params }) as Promise<never>,
      })) as ReactElement;
      const images = balises(await rendre(element));
      expect(getPageImages(chemin).length).toBeGreaterThan(0);
      for (const image of getPageImages(chemin)) {
        const trouvees = images.filter((b) => b.includes(image.src));
        expect(trouvees.length, `${chemin} n'affiche pas ${image.src}`).toBeGreaterThan(0);
        // `alt=""` = image décorative à cet endroit : rien à comparer.
        const alts = trouvees
          .map((b) => texte(/\balt="([^"]*)"/.exec(b)?.[1] ?? ""))
          .filter((a) => a !== "");
        if (alts.length > 0) expect(alts, `${chemin} ${image.src}`).toContain(texte(image.altFr));
      }
    },
    60_000,
  );
});
