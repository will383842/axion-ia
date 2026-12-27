/** Un site en mémoire : pages ouvertes, pages fermées et plan du site. */
export const BASE = "https://axion-ia.com";
export const chemin = (slug: string): string => `/fr/devenir-commercial-ia/guide/${slug}`;

export const page = (slug: string, liens: ReadonlyArray<string> = []): string =>
  `<html><head><link rel="canonical" href="${BASE}${chemin(slug)}"/>` +
  `<script type="application/ld+json">{"@type":"WebPage"}</script></head><body><h1>Titre</h1>` +
  liens.map((l) => `<a href="${chemin(l)}">lien</a>`).join("") +
  `</body></html>`;

export interface Site {
  /** Slug → HTML servi en 200. Le reste répond 404. */
  pages: Map<string, string>;
  plan: string[];
  sha: string;
}

export function site(ouvertes: ReadonlyArray<string>): Site {
  return {
    pages: new Map(ouvertes.map((s) => [s, page(s, ouvertes)])),
    plan: [...ouvertes],
    sha: "abc",
  };
}

export function repondre(s: Site, url: string): Response {
  const { pathname } = new URL(url);
  const entetes = { "x-axion-build-sha": s.sha };
  if (pathname === "/sitemap-recrutement.xml")
    return new Response(s.plan.map((x) => `<url><loc>${BASE}${chemin(x)}</loc></url>`).join(""), {
      status: 200,
      headers: entetes,
    });
  const html = s.pages.get(pathname.split("/").pop()!);
  return new Response(html ?? "non", { status: html ? 200 : 404, headers: entetes });
}
