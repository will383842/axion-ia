import { getTranslations } from "next-intl/server";

// First focusable element. Visually hidden until focus, then jumps to <main>.
// WCAG 2.4.1 Bypass Blocks (axionia-a11y).
// Retrait posé au focus : `not-sr-only` remet celui de base à zéro (le lien s'affichait sans marge).
// Contour de focus en brique (charte : pas de bleu), sur toutes les pages.
export async function SkipToContent() {
  const t = await getTranslations("common");
  return (
    <a
      href="#main"
      className="bg-fg text-bg focus-visible:ring-terracotta focus-visible:outline-terracotta sr-only z-50 rounded-sm text-[16px] font-medium focus-visible:not-sr-only focus-visible:fixed focus-visible:top-3 focus-visible:left-3 focus-visible:px-4 focus-visible:py-2.5 focus-visible:ring-2 focus-visible:ring-offset-2"
    >
      {t("skipToContent")}
    </a>
  );
}
