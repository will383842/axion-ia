/**
 * Coquille 2027 des pages du tunnel apporteurs (`/apporteur-affaires/commissions`, `/video`, `/video/merci`).
 * Même contrat que `TunnelFacebookShell` (classe `tunnel-facebook`, menu et pied du site masqués par une règle CSS
 * servie avec la page, pied légal à trois liens) ; seule la présentation change : logo rectangle officiel, jetons
 * de la charte. Composant SERVEUR, aucun JavaScript client. Styles : bloc « coquille » de la feuille de chaque page.
 */
import Link from "next/link";
import type { ReactNode } from "react";

import { CadreSansMaquette } from "@/components/pages-2027/sans-maquette/Cadre";
import { PIED } from "@/content/recrutement/tunnel-facebook";
import type { CleACreer } from "@/lib/refonte/cles-a-creer";
import { ROUTES } from "@/lib/routes";

/** Mêmes sélecteurs que `TunnelFacebookShell` : l'en-tête et le pied 2027 portent les mêmes sentinelles. */
const STYLE_SANS_CHROME = `
body:has(.tunnel-facebook) header[data-chrome="entete-public"],
body:has(.tunnel-facebook) footer[data-chrome="pied-public"],
body:has(.tunnel-facebook) aside.bg-sage-soft { display: none !important; }
`.trim();

/** « Axion-IA » seul n'est jamais écrit au public (charte § 0) : les contenus repris sont complétés à l'affichage. */
export function nomComplet(texte: string): string {
  return texte.replace(/Axion-IA(?!\.com)/g, "Axion-IA.com");
}

const LIENS_LEGAUX = [
  { href: ROUTES.legalNotice, libelle: "Mentions légales" },
  { href: ROUTES.privacy, libelle: "Confidentialité" },
  { href: ROUTES.cookies, libelle: "Cookies" },
] as const;

export function CoquilleTunnel2027({
  cle,
  sousTitre,
  children,
}: {
  cle: CleACreer;
  /** Ce que dit la barre, à droite du logo. */
  sousTitre: string;
  children: ReactNode;
}) {
  return (
    <CadreSansMaquette cle={cle}>
      <div className="tunnel-facebook atn">
        <style dangerouslySetInnerHTML={{ __html: STYLE_SANS_CHROME }} />
        {/* Barre haute : le logo et le contexte. Pas de lien vers l'accueil : la page a une seule action. */}
        <div className="atn-barre">
          <div className="p27-in atn-barre-in">
            {/* eslint-disable-next-line @next/next/no-img-element -- logo officiel, fichier statique, dimensions réservées */}
            <img
              className="atn-logo"
              src="/logo-axion-ia-rectangle-clair.png"
              alt="Axion-IA.com"
              width={1257}
              height={533}
              decoding="async"
            />
            <span className="atn-contexte">{sousTitre}</span>
          </div>
        </div>

        {children}

        <footer className="atn-pied">
          <div className="p27-in atn-pied-in">
            <p>{PIED.ligne}</p>
            <nav aria-label="Informations légales">
              {LIENS_LEGAUX.map((l) => (
                <Link key={l.href} href={`/fr${l.href}`} prefetch={false}>
                  {l.libelle}
                </Link>
              ))}
            </nav>
          </div>
        </footer>
      </div>
    </CadreSansMaquette>
  );
}
