// Longueurs des titres et descriptions des 9 pages de la vague V2a (FR).
// Titre ≤ 60 caractères, description ≤ 160 : au-delà, les moteurs tronquent l'extrait.
import { describe, expect, it, vi } from "vitest";

vi.mock("@/server/qualiopi/config/flag", () => ({
  isQualiopiCertificationObtenue: () => false,
}));
vi.mock("@/auth", () => ({ auth: async () => null }));
vi.mock("next-intl/server", () => ({ setRequestLocale: () => undefined }));
vi.mock("@/i18n/navigation", () => ({
  useRouter: () => ({ push: () => undefined }),
  Link: () => null,
}));
vi.mock("@/lib/seo", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/seo")>()),
  buildProductMetadata: async (o: { title: string; description: string }) => ({
    title: o.title,
    description: o.description,
  }),
}));

const TITRE_MAX = 60;
const DESCRIPTION_MAX = 160;

const PAGES = [
  ["appel", () => import("@/app/[locale]/appel/page")],
  ["audit", () => import("@/app/[locale]/audit/page")],
  ["comparaisons", () => import("@/app/[locale]/comparaisons/page")],
  ["contact", () => import("@/app/[locale]/contact/page")],
  ["formations", () => import("@/app/[locale]/formations/page")],
  ["implantations", () => import("@/app/[locale]/implantations/page")],
  ["implementation", () => import("@/app/[locale]/implementation/page")],
  ["methodologie", () => import("@/app/[locale]/methodologie/page")],
  ["stack-ia", () => import("@/app/[locale]/stack-ia/page")],
] as const;

function texte(v: unknown): string {
  if (typeof v === "string") return v;
  if (v && typeof v === "object" && "absolute" in v)
    return String((v as { absolute: string }).absolute);
  return "";
}

// Chaque cas importe une page entière (et ses textes de ville) : plus de 5 s à froid.
describe("métadonnées V2a : longueurs (FR)", { timeout: 30_000 }, () => {
  it.each(PAGES)("%s : titre ≤ 60 et description ≤ 160", async (_nom, charger) => {
    const { generateMetadata } = await charger();
    const meta = await generateMetadata({
      params: Promise.resolve({ locale: "fr" }),
      searchParams: Promise.resolve({}),
    } as never);
    const titre = texte(meta.title);
    const description = texte(meta.description);
    expect(titre.length).toBeGreaterThan(0);
    expect(titre.length).toBeLessThanOrEqual(TITRE_MAX);
    expect(description.length).toBeGreaterThan(0);
    expect(description.length).toBeLessThanOrEqual(DESCRIPTION_MAX);
  });
});
