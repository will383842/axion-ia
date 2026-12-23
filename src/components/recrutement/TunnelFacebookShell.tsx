// Coquille des pages du tunnel Facebook (`/apporteur-affaires`, `/apporteur-affaires/merci`) :
// SANS le menu du site, SANS son pied de page — une barre avec le nom, la
// page, puis trois liens légaux.
//
// ── Pourquoi on retire le menu ──────────────────────────────────────────────
// Un visiteur venu d'un post a cliqué pour UNE chose. Chaque lien du menu
// (« Formations », « Audit », « Réserver un appel »…) est une sortie payée au
// clic, vers des pages écrites pour des DIRIGEANTS — pas pour lui. La règle
// des pages d'atterrissage : une promesse, une action, aucune porte de côté.
//
// ── Comment on le retire ────────────────────────────────────────────────────
// L'en-tête et le pied de page sont rendus par le layout racine, et un layout
// imbriqué s'AJOUTE à son parent sans jamais le remplacer. On fait donc
// exactement ce que fait la console admin : une règle CSS servie avec la page
// (`body:has(.tunnel-facebook) header…`), qui agit dès le premier rendu — un
// garde côté client ne dé-rendrait pas ce que le serveur a écrit (React 19 :
// « This won't be patched up »). Les sélecteurs sont ceux du layout admin.
//
// Le pied légal reste : mentions, confidentialité, cookies. Une page qui
// recueille des données personnelles ne peut pas s'en passer, et Meta vérifie
// aussi que la page d'arrivée en a.

import type { ReactNode } from "react";
import { Link } from "@/i18n/navigation";
import { ROUTES } from "@/lib/routes";
import { PIED } from "@/content/recrutement/tunnel-facebook";

const STYLE_SANS_CHROME = `
body:has(.tunnel-facebook) header[data-chrome="entete-public"],
body:has(.tunnel-facebook) footer[data-chrome="pied-public"],
body:has(.tunnel-facebook) aside.bg-sage-soft { display: none !important; }
`.trim();

// `/apporteur-affaires` (décision de Will, 11/12/2026) : le MENU COMPLET du site, comme toutes les pages publiques.
// L'en-tête est déjà rendu par le layout racine (son JavaScript est déjà dans la page) : on cesse seulement de le
// masquer, donc 0 octet de JavaScript en plus. Le pied de page du site reste masqué (le pied légal suffit).
const STYLE_AVEC_MENU = `
body:has(.tunnel-facebook) footer[data-chrome="pied-public"],
body:has(.tunnel-facebook) aside.bg-sage-soft { display: none !important; }
`.trim();

export function TunnelFacebookShell({
  children,
  sousTitre,
  avecMenuDuSite = false,
}: {
  children: ReactNode;
  /** Ce que dit la barre, à droite du nom (« Réseau d'apporteurs d'affaires »). */
  sousTitre: string;
  /** Montrer l'en-tête complet du site (menu) au lieu de la barre « nom seul ». */
  avecMenuDuSite?: boolean;
}) {
  return (
    <div className="tunnel-facebook" data-avec-menu={avecMenuDuSite ? "" : undefined}>
      <style
        dangerouslySetInnerHTML={{ __html: avecMenuDuSite ? STYLE_AVEC_MENU : STYLE_SANS_CHROME }}
      />

      {/* Barre haute : nom + contexte. Pas de lien vers l'accueil — c'est une
          sortie, et le nom suffit à dire où l'on est. Absente avec le menu du site (il porte déjà le logo). */}
      {avecMenuDuSite ? null : (
        <div className="border-border bg-paper border-b">
          <div className="mx-auto flex h-14 max-w-6xl items-center justify-between px-4 sm:px-6">
            <span
              className="text-fg shrink-0 text-xl leading-none font-medium tracking-tight"
              style={{ fontFamily: "var(--font-serif)" }}
            >
              Axion
              <span aria-hidden="true" className="text-fg/70 mx-0.5">
                -
              </span>
              <span className="text-terracotta italic">IA</span>
              <span
                className="text-fg-soft text-[0.55em] font-semibold tracking-normal"
                style={{ fontFamily: "var(--font-sans)" }}
              >
                .com
              </span>
            </span>
            <span className="text-fg-muted text-[14px] font-semibold tracking-[0.12em] uppercase">
              {sousTitre}
            </span>
          </div>
        </div>
      )}

      {children}

      {/* Pied légal minimal. */}
      <footer className="border-border bg-paper border-t py-6">
        <div className="text-fg-muted mx-auto flex max-w-6xl flex-col gap-2 px-4 text-[14px] sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <p>{PIED.ligne}</p>
          {/* Liens à 44 px de haut au téléphone : on les touche au pouce. */}
          <nav aria-label="Informations légales" className="flex flex-wrap gap-x-4 sm:gap-y-1">
            <Link
              href={ROUTES.legalNotice as never}
              className="hover:text-fg inline-flex min-h-11 items-center underline-offset-2 hover:underline sm:min-h-6 sm:pointer-coarse:min-h-11"
            >
              Mentions légales
            </Link>
            <Link
              href={ROUTES.privacy as never}
              className="hover:text-fg inline-flex min-h-11 items-center underline-offset-2 hover:underline sm:min-h-6 sm:pointer-coarse:min-h-11"
            >
              Confidentialité
            </Link>
            <Link
              href={ROUTES.cookies as never}
              className="hover:text-fg inline-flex min-h-11 items-center underline-offset-2 hover:underline sm:min-h-6 sm:pointer-coarse:min-h-11"
            >
              Cookies
            </Link>
          </nav>
        </div>
      </footer>
    </div>
  );
}
