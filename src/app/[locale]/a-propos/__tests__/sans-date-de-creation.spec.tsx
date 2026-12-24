// @vitest-environment node
/** `/a-propos` — l'année de création sort de la page quand `IDENTITE_SANS_DATE_CREATION_ENABLED` est allumé. */
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";

vi.mock("next-intl/server", () => ({
  setRequestLocale: () => undefined,
  getLocale: async () => "fr",
  getTranslations: async () => (k: string) => k,
}));
vi.mock("@/i18n/navigation", () => ({
  useRouter: () => ({ push: () => undefined }),
  Link: ({ href, children, ...rest }: { href: string; children?: ReactNode }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));
vi.mock("next/image", () => ({
  // eslint-disable-next-line @next/next/no-img-element
  default: ({ src, alt }: { src: string; alt: string }) => <img src={src} alt={alt} />,
}));
vi.mock("@/components/nav/Breadcrumbs", () => ({ Breadcrumbs: () => null }));
vi.mock("@/components/epingles/InfographiesDeLaPage", () => ({ InfographiesDeLaPage: () => null }));
vi.mock("@/components/reviews/BlocAvis", () => ({ BlocAvis: () => null }));

// Aperçu de la refonte 2027 : éteint ici (l'ancien corps est testé), et `@/auth` n'est pas chargé.
vi.mock("@/lib/refonte/choix", () => ({
  pageNouvelle: async () => false,
  avecApercu: (_id: string, meta: unknown) => meta,
}));

// Entité complète : composant asynchrone, que le rendu statique ne sait pas attendre. La page pose un repère,
// remplacé dans `rendre` par le rendu du VRAI composant (seule la certification, lue en base, est neutralisée).
const REPERE_ENTITE = '<i data-entite="complete"></i>';
vi.mock("@/components/seo/EntiteComplete", () => ({
  EntiteComplete: () => <i data-entite="complete" />,
}));
vi.mock("@/components/qualiopi/organization-credential", () => ({
  getQualiopiCredentialForJsonLd: async () => null,
}));
vi.mock("@/lib/equipe/carte-source", () => ({
  lireCarteCollaborateurs: async () => ({ fiches: [] }),
}));

import Page from "../page";
import { CorpsAPropos2027 } from "../_v2027/Corps";

afterEach(() => vi.unstubAllEnvs());

async function entite(locale: "fr" | "en"): Promise<string> {
  const { EntiteComplete } = await vi.importActual<
    typeof import("@/components/seo/EntiteComplete")
  >("@/components/seo/EntiteComplete");
  return renderToStaticMarkup(await EntiteComplete({ locale }));
}

async function rendre(locale: "fr" | "en"): Promise<string> {
  const html = renderToStaticMarkup(await Page({ params: Promise.resolve({ locale }) }));
  expect(html.split(REPERE_ENTITE)).toHaveLength(2);
  const bloc = await entite(locale);
  return html.replace(REPERE_ENTITE, () => bloc);
}

/** La version 2027 (en ligne, en français seulement) : même entité, puis le nouveau corps. */
async function rendre2027(): Promise<string> {
  return (await entite("fr")) + renderToStaticMarkup(await CorpsAPropos2027());
}

/** Texte lisible : sans balises ni scripts, et sans la date de mise à jour (qui n'est pas la création). */
function texteVisible(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/g, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&#x27;/g, "'")
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ")
    .replace(
      /(?:Mis à jour|Mise à jour|Dernière mise à jour|Updated|Last updated)[^0-9]*\d{1,2}[^0-9]*\d{4}/gi,
      " ",
    );
}

interface QuestionLd {
  name: string;
  acceptedAnswer: { text: string };
}

interface BlocLd {
  "@type"?: string;
  mainEntity?: QuestionLd[];
}

function blocsJsonLd(html: string): BlocLd[] {
  return [...html.matchAll(/<script[^>]*ld\+json[^>]*>([\s\S]*?)<\/script>/g)].map(
    (m) => JSON.parse(m[1] ?? "null") as BlocLd,
  );
}

function questionsJsonLd(html: string): QuestionLd[] {
  return blocsJsonLd(html).find((b) => b["@type"] === "FAQPage")?.mainEntity ?? [];
}

/** TOUS les blocs JSON-LD, sans les dates de mise à jour et de parution (qui ne sont pas la création). */
function jsonLdSansDatesDePage(html: string): string {
  return JSON.stringify(blocsJsonLd(html), (cle, valeur: unknown) =>
    cle === "dateModified" || cle === "datePublished" ? undefined : valeur,
  );
}

const CREATION =
  /\b2026\b|foundingDate|(?:fondée?|créée?) (?:en )?\d{4}|(?:depuis|since) (?:l['’]année )?20\d{2}|société a été créée|founded (?:in )?\d{4}|Depuis quand|How long has|ancienneté|Création d['’]Axion/i;

/** Aucune année de création, ni dans le texte de la page, ni dans un seul de ses blocs JSON-LD. */
function sansAnneeDeCreation(html: string): void {
  expect(texteVisible(html).match(CREATION)?.[0]).toBeUndefined();
  expect(blocsJsonLd(html).length).toBeGreaterThan(1);
  const jsonLd = jsonLdSansDatesDePage(html);
  // Témoin : l'entité complète, qui porte `foundingDate`, est bien dans ce qui est contrôlé.
  expect(jsonLd).toContain('"legalName"');
  expect(jsonLd.match(CREATION)?.[0]).toBeUndefined();
}

describe("a-propos — année de création", () => {
  it("éteint : la page garde l'année, en français", async () => {
    vi.stubEnv("IDENTITE_SANS_DATE_CREATION_ENABLED", "");
    const texte = texteVisible(await rendre("fr"));
    expect(texte).toContain("Depuis quand Axion-IA.com existe-t-il ?");
    expect(texte).toContain("Axion-IA.com a été fondé en 2026.");
    expect(texte).toContain("Fondé 2026");
    expect(texte).toContain("Fondée 2026");
    expect(texte).toContain("Spécialiste français de l'IA, fondé en 2026.");
    expect(texte).toContain("Création d'Axion-IA.com");
    expect(texte).not.toContain("Qui est Axion-IA.com ?");
  });

  it("éteint : la page garde l'année, en anglais", async () => {
    vi.stubEnv("IDENTITE_SANS_DATE_CREATION_ENABLED", "");
    const texte = texteVisible(await rendre("en"));
    expect(texte).toContain("Axion-IA.com was founded in 2026.");
    expect(texte).toContain("Founded 2026");
    expect(texte).not.toContain("Who is Axion-IA.com?");
  });

  it.each([
    ["fr", "Qui est Axion-IA.com ?", "Partout en France"],
    ["en", "Who is Axion-IA.com?", "Across France"],
  ] as const)("allumé (%s) : ni année ni date de création", async (locale, question, repere) => {
    vi.stubEnv("IDENTITE_SANS_DATE_CREATION_ENABLED", "true");
    const html = await rendre(locale);
    const texte = texteVisible(html);
    sansAnneeDeCreation(html);
    expect(questionsJsonLd(html).length).toBeGreaterThan(5);
    expect(texte).toContain(question);
    expect(texte).toContain(repere);
  });

  it("allumé, version 2027 : ni année ni date de création", async () => {
    vi.stubEnv("IDENTITE_SANS_DATE_CREATION_ENABLED", "true");
    sansAnneeDeCreation(await rendre2027());
  });

  it("témoin : éteint, le contrôle voit `foundingDate` dans les deux versions", async () => {
    vi.stubEnv("IDENTITE_SANS_DATE_CREATION_ENABLED", "");
    for (const html of [await rendre("fr"), await rendre2027()])
      expect(jsonLdSansDatesDePage(html)).toContain('"foundingDate":"2026"');
  });

  it.each(["", "true"])("réglage « %s » : le FAQPage reprend le texte visible", async (reglage) => {
    vi.stubEnv("IDENTITE_SANS_DATE_CREATION_ENABLED", reglage);
    const html = await rendre("fr");
    const texte = texteVisible(html);
    const questions = questionsJsonLd(html);
    expect(questions.length).toBeGreaterThan(5);
    for (const q of questions) {
      expect(texte).toContain(q.name.replace(/\s+/g, " "));
      expect(texte).toContain(q.acceptedAnswer.text.replace(/\s+/g, " "));
    }
  });
});
