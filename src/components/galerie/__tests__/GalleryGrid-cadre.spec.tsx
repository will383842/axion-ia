// @vitest-environment node
import { readFileSync } from "node:fs";
import path from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/link", () => ({
  default: ({ href, children }: { href: string; children?: unknown }) => (
    <a href={href}>{children as never}</a>
  ),
}));
vi.mock("next/image", () => ({
  default: ({ alt, className }: { alt: string; className?: string }) => (
    // eslint-disable-next-line @next/next/no-img-element
    <img alt={alt} className={className} />
  ),
}));

import { GalleryGrid } from "../GalleryGrid";
import { MODULES } from "@/server/image-bank/taxonomy";

const img = (module: string) =>
  ({
    id: `i-${module}`,
    filePath: "images/x.webp",
    module,
    lqipDataUri: null,
    fileHash: null,
    updatedAt: new Date(0),
    translations: [{ slug: `s-${module}`, title: "Titre", alt: "Alt" }],
  }) as never;

describe("GalleryGrid : cadre et badge", () => {
  const html = renderToStaticMarkup(
    <GalleryGrid images={MODULES.map((m) => img(m))} locale="fr" firstImagePriority={false} />,
  );
  const source = readFileSync(
    path.join(process.cwd(), "src/components/galerie/GalleryGrid.tsx"),
    "utf8",
  );

  it("jamais recadrée : object-contain, pas object-cover", () => {
    expect(html).toContain("object-contain");
    expect(html).not.toContain("object-cover");
  });

  it("le badge ne contient jamais le nom technique d'un module", () => {
    const badges = [...html.matchAll(/<span class="bg-bg[^>]*>([^<]*)<\/span>/g)].map((m) => m[1]);
    expect(badges.length).toBeGreaterThan(0);
    for (const b of badges) expect(MODULES as readonly string[]).not.toContain(b);
  });

  it("aucune classe gray-", () => {
    expect(html).not.toMatch(/gray-/);
    expect(source).not.toMatch(/gray-/);
  });
});
