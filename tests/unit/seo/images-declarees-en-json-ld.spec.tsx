/**
 * Récidive « images sans métadonnées » : une page refaite peut continuer d'afficher ses photos sans plus émettre
 * leurs `ImageObject`. Chaque page déclarée dans `page-images.ts` est rendue telle qu'elle est servie (interrupteurs
 * de la refonte compris) et son JSON-LD doit porter un `ImageObject` par image déclarée.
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
import CasConcrets from "@/app/[locale]/cas-concrets/page";
import Catalogue from "@/app/[locale]/catalogue/page";
import Certification from "@/app/[locale]/certification-qualiopi/page";
import Fiche from "@/app/[locale]/equipe/[slug]/page";
import GuideIa from "@/app/[locale]/guide-ia/page";
import PresseKit from "@/app/[locale]/presse/kit-media/page";
import Secteurs from "@/app/[locale]/secteurs/page";
import { getPageImages, PAGE_IMAGES_MANIFEST } from "@/lib/seo/page-images";
import { SITE_URL } from "@/lib/seo";

type Page = (props: { params: Promise<never> }) => unknown;

const PAGES: ReadonlyArray<readonly [string, Page, Record<string, string>]> = [
  ["/affiches-ia", Affiches as unknown as Page, {}],
  ["/catalogue", Catalogue as unknown as Page, {}],
  ["/a-propos", APropos as unknown as Page, {}],
  ["/equipe/williams", Fiche as unknown as Page, { slug: "williams" }],
  ["/cas-concrets", CasConcrets as unknown as Page, {}],
  ["/secteurs", Secteurs as unknown as Page, {}],
  ["/certification-qualiopi", Certification as unknown as Page, {}],
  ["/presse/kit-media", PresseKit as unknown as Page, {}],
  ["/guide-ia", GuideIa as unknown as Page, {}],
];

/**
 * Pages déclarées au manifeste qui n'émettent pas aujourd'hui les `ImageObject` de leurs images. À VIDER, jamais à
 * allonger sans décision : une page retirée d'ici dès qu'elle les émet (le test l'exige).
 */
const EXCEPTIONS_SANS_IMAGE_OBJECT: ReadonlySet<string> = new Set([
  // Version 2027 : AboutPage, Person et LocalBusiness, sans `ImageObject` pour le portrait affiché.
  "/a-propos",
]);

/** Rend aussi les composants serveur asynchrones de l'arbre. */
async function rendre(element: ReactElement): Promise<string> {
  const { renderToReadableStream } = await import("react-dom/server.edge");
  const flux = await renderToReadableStream(element);
  await flux.allReady;
  return new Response(flux).text();
}

/** Les `contentUrl` de tous les `ImageObject` du JSON-LD de la page, imbriqués compris. */
function imagesDeclarees(html: string): Set<string> {
  const trouvees = new Set<string>();
  const visiter = (v: unknown): void => {
    if (Array.isArray(v)) return v.forEach(visiter);
    if (typeof v !== "object" || v === null) return;
    const n = v as Record<string, unknown>;
    if (n["@type"] === "ImageObject") trouvees.add(String(n["contentUrl"]));
    Object.values(n).forEach(visiter);
  };
  for (const m of html.matchAll(/<script[^>]*application\/ld\+json[^>]*>([\s\S]*?)<\/script>/g))
    visiter(JSON.parse(m[1]!));
  return trouvees;
}

afterAll(() => void vi.unstubAllEnvs());

describe("pages à images déclarées : le JSON-LD émet leurs ImageObject", () => {
  it("toute page du manifeste est contrôlée ici", () => {
    expect(PAGES.map(([chemin]) => chemin).sort()).toEqual(
      PAGE_IMAGES_MANIFEST.map((p) => p.path).sort(),
    );
  });

  it.each(PAGES)(
    "%s",
    async (chemin, page, params) => {
      const element = (await page({
        params: Promise.resolve({ locale: "fr", ...params }) as Promise<never>,
      })) as ReactElement;
      const declarees = imagesDeclarees(await rendre(element));
      const manquantes = getPageImages(chemin)
        .map((i) => `${SITE_URL}${i.src}`)
        .filter((url) => !declarees.has(url));
      if (EXCEPTIONS_SANS_IMAGE_OBJECT.has(chemin)) expect(manquantes).not.toEqual([]);
      else expect(manquantes).toEqual([]);
    },
    60_000,
  );
});
