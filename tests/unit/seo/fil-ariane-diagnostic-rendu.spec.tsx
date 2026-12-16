// @vitest-environment node
/**
 * N6 (réserve du relecteur) — le test de source compte des motifs ; celui-ci RENDU le composant
 * qui émet le fil et compte les BreadcrumbList réellement produits : un fil ré-émis par un
 * autre composant ou par une option oubliée serait vu ici.
 */
import { createElement, type ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("next-intl/server", () => ({
  getLocale: async () => "fr",
  getTranslations: async () => (k: string) => (k === "home" ? "Accueil" : k),
}));
vi.mock("@/i18n/navigation", () => ({
  Link: ({ href, children }: { href: string; children: unknown }) =>
    createElement("a", { href: String(href) }, children as never),
}));

import { Breadcrumbs } from "@/components/nav/Breadcrumbs";
import { NOM_PUBLIC } from "@/content/score-ia-pme/textes";

const items = [{ href: "/diagnostic", label: NOM_PUBLIC }];

function compterListes(html: string): number {
  return (html.match(/"@type":"BreadcrumbList"/g) ?? []).length;
}

async function rendre(props: { emitJsonLd?: boolean }): Promise<string> {
  const el = (await Breadcrumbs({ items, ...props })) as ReactElement;
  return renderToStaticMarkup(el);
}

describe("rendu du fil d'Ariane", () => {
  it("par défaut : Accueil > Score IA TPE-PME : un BreadcrumbList, dernier = page courante (libellé à confirmer par Will)", async () => {
    const html = await rendre({});
    expect(compterListes(html)).toBe(1);
    const json = html.match(/<script type="application\/ld\+json">(.*?)<\/script>/)?.[1] ?? "";
    const liste = JSON.parse(json.replace(/&quot;/g, '"')) as {
      itemListElement: { position: number; name: string }[];
    };
    expect(liste.itemListElement.map((e) => e.position)).toEqual([1, 2]);
    expect(liste.itemListElement.at(-1)?.name).toBe(NOM_PUBLIC);
  });

  it("emitJsonLd={false} : le fil reste visible mais n'émet aucun BreadcrumbList", async () => {
    const html = await rendre({ emitJsonLd: false });
    expect(compterListes(html)).toBe(0);
    expect(html).toContain(NOM_PUBLIC);
  });
});
