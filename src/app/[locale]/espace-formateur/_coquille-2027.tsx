/**
 * Coquille de l'espace formateur, version v2027 (maquette « 56-espace-formateur ») : en-tête de l'espace, menu à gauche
 * sur ordinateur, onglets en bas sur téléphone. SERVEUR, aucun JavaScript client ajouté (le bouton de déconnexion est le
 * formulaire serveur existant). Habillage seulement : la navigation (entrées, ordre, pastille) vient de `_coquille.tsx`,
 * inchangée. Le logo et le pied sont ceux du site. Page privée : `noindex` posé par le layout.
 */
import Link from "next/link";

import type { EspaceNavItem } from "@/components/espace/EspaceShell";
import { CadrePage2027 } from "@/components/pages-2027/socle/CadrePage2027";
import { FeuillePage2027 } from "@/components/pages-2027/socle/FeuillePages2027";

function initiales(nom: string): string {
  return nom
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((m) => m.charAt(0).toUpperCase())
    .join("");
}

export function CoquilleFormateur2027({
  navigation,
  sectionActive,
  nom,
  actionSortie,
  note,
  children,
}: {
  navigation: readonly EspaceNavItem[];
  sectionActive: string;
  nom: string;
  actionSortie: React.ReactNode;
  note?: React.ReactNode;
  children: React.ReactNode;
}) {
  const liens = (court: boolean, classe: string) =>
    navigation.map((item) => {
      const Icone = item.icone;
      const actif = item.cle === sectionActive;
      return (
        <Link
          key={item.cle}
          href={item.href}
          className={classe}
          {...(actif ? { "aria-current": "page" as const } : {})}
        >
          <Icone aria-hidden="true" strokeWidth={2} />
          {court ? (item.labelCourt ?? item.label) : item.label}
          {item.enAttente ? (
            <span className="ef-bdg" aria-label={`${item.enAttente} à signer`}>
              {item.enAttente}
            </span>
          ) : null}
        </Link>
      );
    });

  return (
    <CadrePage2027 cle="espace-formateur">
      <FeuillePage2027 cle="espace-formateur" />
      <div className="ef">
        <header className="ef-hd">
          <div className="ef-hd-in">
            <p className="ef-lbl">
              Espace formateur
              <small>Vos formations et vos documents</small>
            </p>
            <div className="ef-user">
              {nom !== "" ? (
                <span className="ef-av" aria-hidden="true">
                  {initiales(nom)}
                </span>
              ) : null}
              <div className="ef-quit">{actionSortie}</div>
            </div>
          </div>
        </header>
        <div className="ef-wrap">
          <nav className="ef-nav-d" aria-label="Espace formateur">
            {liens(false, "")}
          </nav>
          <main id="main" className="ef-mn" tabIndex={-1}>
            <div className="ef-mn-in">
              {note}
              {children}
            </div>
          </main>
          <nav className="ef-tabs" aria-label="Espace formateur">
            {liens(true, "ef-tb")}
          </nav>
        </div>
      </div>
    </CadrePage2027>
  );
}
