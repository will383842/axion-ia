/**
 * Le nom s'écrit « Axion-IA.com » partout où il se voit (charte § 0). Le VRAI formulaire est rendu ici : le nom seul
 * relevé en ligne venait de sa case de consentement, que `video-2027.spec.tsx` remplace par un bloc vide.
 */
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/i18n/navigation", () => ({
  useRouter: () => ({ push: () => undefined }),
  Link: ({ href, children }: { href: string; children?: ReactNode }) => (
    <a href={href}>{children}</a>
  ),
}));

import { VSL_MERCI, VSL_META, commissionVsl, faqVsl } from "@/content/recrutement/vsl-apporteur";

import { CorpsVideo2027 } from "../Corps";

const NOM_INCOMPLET = /Axion[-\s\u00a0\u202f]?IA(?!\.com)/i;
const refus = async () => ({ ok: false as const, error: "unknown" as const });

/** Texte entre les balises, plus les attributs lus à voix haute ou affichés. */
function visible(html: string): string {
  const attributs = [...html.matchAll(/ (?:alt|aria-label|title|placeholder)="([^"]*)"/g)];
  const texte = html.replace(/<(style|script)[\s\S]*?<\/\1>/g, " ").replace(/<[^>]+>/g, " ");
  return [texte, ...attributs.map((a) => a[1])].join("\n");
}

describe("page vidéo des apporteurs : nom de marque", () => {
  it.each([true, false])("film présent : %s", (film) => {
    const texte = visible(
      renderToStaticMarkup(
        <CorpsVideo2027
          film={film}
          sousTitres={undefined}
          transcription={[]}
          commission={commissionVsl("500 €")}
          faq={faqVsl("500 €", "15 %")}
          capturer={refus as never}
          completer={refus as never}
        />,
      ),
    );
    // Témoin : la case de consentement est bien rendue.
    expect(texte).toContain("Axion-IA.com m&#x27;écrive");
    expect(texte).not.toMatch(NOM_INCOMPLET);
  });

  it("titres et descriptions des deux pages (vidéo et merci)", () => {
    expect(JSON.stringify([VSL_META, VSL_MERCI])).not.toMatch(NOM_INCOMPLET);
  });
});
