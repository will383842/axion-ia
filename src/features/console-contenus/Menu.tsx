// Menu à gauche de la console contenus : 6 entrées, dans l'ordre des maquettes validées.
// Server Component, sans JavaScript. L'entrée active est donnée par chaque page (prop `actif`).
// Sur mobile, le menu passe en haut et se replie par <details> (voir contenus.css).

import Link from "next/link";
import { lienConsole, lienConsoleAxion, type PageConsole } from "./liens";
import type { CompteursMenu } from "./compteurs-donnees";

interface EntreeMenu {
  readonly page: PageConsole;
  readonly libelle: string;
  readonly puce: string;
  /** Couleur de la puce (jeton CSS de `contenus.css`). */
  readonly couleur: string;
}

/** Ordre et couleurs : ceux des maquettes validées. */
export const ENTREES_MENU: ReadonlyArray<EntreeMenu> = [
  { page: "accueil", libelle: "Accueil", puce: "★", couleur: "var(--cc-safran)" },
  { page: "relire", libelle: "À relire", puce: "✓", couleur: "var(--cc-peche-vive)" },
  { page: "campagnes", libelle: "Campagnes", puce: "▶", couleur: "var(--cc-lime)" },
  { page: "calendrier", libelle: "Calendrier", puce: "◷", couleur: "var(--cc-framb-doux)" },
  { page: "publies", libelle: "Publiés", puce: "↗", couleur: "var(--cc-or-pale)" },
  { page: "reglages", libelle: "Réglages", puce: "⚙", couleur: "var(--cc-prune-pale)" },
];

function pastille(page: PageConsole, c: CompteursMenu): { nombre: number; texte: string } | null {
  if (page === "relire" && c.aRelire > 0) {
    return { nombre: c.aRelire, texte: "à relire" };
  }
  if (page === "campagnes" && c.campagnesEnCours > 0) {
    return { nombre: c.campagnesEnCours, texte: "en cours" };
  }
  return null;
}

export function Menu({
  adminPrefix,
  actif,
  compteurs,
}: {
  adminPrefix: string;
  actif: PageConsole;
  compteurs: CompteursMenu;
}) {
  return (
    <nav className="cc-side" aria-label="Menu de la console contenus">
      <details className="cc-menu" open>
        <summary className="cc-menu-bouton">
          <span className="cc-marque">
            Axion-IA<b>.com</b>
          </span>
          <span className="cc-sous">
            Console contenus<span className="cc-sr"> : menu</span>
          </span>
        </summary>
        <div className="cc-menu-liens">
          {ENTREES_MENU.map((e) => {
            const p = pastille(e.page, compteurs);
            return (
              <Link
                key={e.page}
                href={lienConsole(adminPrefix, e.page)}
                aria-current={e.page === actif ? "page" : undefined}
              >
                <span className="cc-puce" style={{ background: e.couleur }} aria-hidden="true">
                  {e.puce}
                </span>
                {e.libelle}
                {p ? (
                  <span className="cc-nb">
                    <span aria-hidden="true">{p.nombre}</span>
                    <span className="cc-sr">
                      {p.nombre} {p.texte}
                    </span>
                  </span>
                ) : null}
              </Link>
            );
          })}
          <div className="cc-bas">
            <Link href={lienConsoleAxion(adminPrefix)}>← Console Axion-IA.com</Link>
          </div>
        </div>
      </details>
    </nav>
  );
}
