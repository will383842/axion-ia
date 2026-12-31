// @vitest-environment node
/** La mention IA que les gabarits servis écrivent est reconnue ; son absence reste signalée. */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { renderToString } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("bullmq", () => ({ Worker: class {} }));
vi.mock("../../connection", () => ({ getBullConnectionOrThrow: () => ({}) }));
vi.mock("@/server/queue/lib/sentry-worker", () => ({ captureWorkerError: vi.fn() }));
vi.mock("@/lib/prisma", () => ({ prisma: {} }));

import { detectAiDisclaimer } from "../site-route-inspector-worker";

const lireSource = (f: string) =>
  readFileSync(join(process.cwd(), "src", "app", "[locale]", f), "utf8");
const mention = (texte: string) =>
  renderToString(
    <p className="ac-ia">
      <strong>Rédaction.</strong> {texte} <span>Notre transparence</span>
    </p>,
  );

const MENTION_IA_2027 = /MENTION_IA_2027 =\s*"([^"]+)"/.exec(
  lireSource("actualites/_v2027/contenu-2027.ts"),
)![1]!;

describe("mention IA", () => {
  it.each([
    ["actualité", MENTION_IA_2027],
    ["article de blog", "Article rédigé avec l’aide d’une IA générative, sous la direction de"],
    ["guide", "Guide rédigé avec l’aide d’une IA générative, puis contrôlé avant publication."],
  ])("%s : reconnue dans le HTML servi", (_n, texte) => {
    expect(detectAiDisclaimer(mention(texte))).toBe(true);
  });

  it("bloc de transparence de l'ancien rendu : reconnu", () => {
    expect(detectAiDisclaimer('<aside data-aeo="ai-disclosure">Contenu</aside>')).toBe(true);
  });

  it.each([
    ["blog/_v2027/CorpsArticle.tsx", /<strong>Rédaction\.<\/strong> Article rédigé avec l’aide/],
    ["actualites/[slug]/_v2027/Corps.tsx", /<strong>Rédaction\.<\/strong> \{MENTION_IA_2027\}/],
    ["guides/[slug]/_v2027/Corps.tsx", /<strong>Rédaction\.<\/strong> \{MENTION_GUIDE_2027\}/],
  ])("%s : écrit toujours la mention sous la forme reconnue", (fichier, forme) => {
    expect(lireSource(fichier).replace(/\s+/g, " ")).toMatch(forme);
  });

  it("témoin : sans mention, même si l'article parle d'IA, l'absence reste signalée", () => {
    expect(
      detectAiDisclaimer("<article><p>Un texte rédigé avec l’aide d’une IA.</p></article>"),
    ).toBe(false);
    expect(detectAiDisclaimer(mention("Article écrit par notre équipe."))).toBe(false);
  });
});
