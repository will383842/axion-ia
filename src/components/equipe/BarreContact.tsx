import type { ReactNode } from "react";

/**
 * Barre collante du téléphone : les deux boutons de contact restent visibles en bas de l'écran sous
 * 768 px et disparaissent au-delà (les boutons du héros et de l'appel final suffisent). Habillée par la
 * feuille de la fiche (`.barre-fiche`, boutons pilules v4), CSS seulement, aucun JS. Hors flux : aucun
 * décalage de mise en page. Un espace de la même hauteur clôt la page, pour qu'aucun contenu ne reste
 * caché derrière.
 */
export function BarreContact({
  children,
  libelle = "Contacter Axion-IA.com",
}: {
  children: ReactNode;
  /** Nom accessible de la barre ; défaut : celui de la page du fondateur. */
  libelle?: string;
}) {
  return (
    <>
      <div aria-hidden="true" data-barre-espace="" className="barre-espace h-20 md:hidden" />
      <nav
        aria-label={libelle}
        data-fond="clair"
        className="barre-fiche barre-mobile border-border-strong bg-paper fixed inset-x-0 bottom-0 z-40 border-t md:hidden"
      >
        <div className="barre-in flex h-20 items-center gap-3 px-4 pb-[env(safe-area-inset-bottom)]">
          {children}
        </div>
      </nav>
    </>
  );
}
