/**
 * Coquille de l'espace formateur, version v2027 : le cadre COMMUN des espaces connectés (`chassis-barre.css`, Will,
 * 29/12/2026) : barre mocha à gauche dès 861 px (logo, rubriques à picto coloré, personne, « Se déconnecter »), barre
 * haute compacte et onglets du bas au téléphone. Un seul `<header>`, donc un seul logo et un seul bouton de sortie.
 * SERVEUR, aucun JavaScript client ajouté (le bouton de déconnexion est le formulaire serveur existant). Habillage
 * seulement : la navigation (entrées, ordre, pastille) vient de `_coquille.tsx`, inchangée. L'en-tête et le pied du site
 * sont masqués (`espace-formateur.css`) ; le pied de l'espace reprend les liens légaux. Page privée : `noindex` posé par
 * le layout.
 */
import Link from "next/link";

import type { EspaceNavItem } from "@/components/espace/EspaceShell";
import { CadrePage2027 } from "@/components/pages-2027/socle/CadrePage2027";
import { FeuillePage2027 } from "@/components/pages-2027/socle/FeuillePages2027";

/** Teinte du picto de chaque rubrique (familles de `chassis-barre.css`). */
const TEINTE: Readonly<Record<string, string>> = {
  accueil: "t-or",
  formations: "t-prune",
  remuneration: "t-vert",
  dossier: "t-sable",
  accompagnements: "t-peche",
};

const LIENS_LEGAUX: ReadonlyArray<{ href: string; libelle: string; lu?: string }> = [
  { href: "/fr/contact", libelle: "Nous écrire" },
  { href: "/fr/mentions-legales", libelle: "Mentions légales" },
  { href: "/fr/politique-confidentialite", libelle: "Confidentialité" },
  { href: "/fr/mes-donnees", libelle: "Mes données" },
  { href: "/fr/accessibilite", libelle: "Accessibilité" },
  // Le pied du site est masqué ici : revenir sur son choix de cookies reste possible (RGPD, art. 7.3).
  { href: "/fr/preferences-cookies", libelle: "Cookies", lu: "Cookies : choisir mes préférences" },
];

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
  const liens = (court: boolean) =>
    navigation.map((item) => {
      const Icone = item.icone;
      const actif = item.cle === sectionActive;
      const pastille = item.enAttente ? (
        <>
          <span className="pas" aria-hidden="true">
            {item.enAttente}
          </span>
          <span className="sr-only">{` ${item.enAttente} à signer`}</span>
        </>
      ) : null;
      return (
        <Link
          key={item.cle}
          href={item.href}
          className={court ? "tb" : `ni ${TEINTE[item.cle] ?? ""}`}
          {...(actif ? { "aria-current": "page" as const } : {})}
        >
          {court ? (
            <>
              <span className="ic">
                <Icone aria-hidden="true" strokeWidth={2} />
                {pastille}
              </span>
              <span>{item.labelCourt ?? item.label}</span>
            </>
          ) : (
            <>
              <Icone aria-hidden="true" strokeWidth={2} />
              <span className="lib">{item.label}</span>
              {pastille}
            </>
          )}
        </Link>
      );
    });

  return (
    <CadrePage2027 cle="espace-formateur">
      <FeuillePage2027 cle="chassis-barre" />
      <FeuillePage2027 cle="espace-formateur" />
      <div className="esp">
        <div className="sh sh-barre sh-for ef">
          <a className="skip" href="#contenu-formateur">
            Aller au contenu
          </a>
          <header className="hd">
            <Link prefetch={false} className="logo" href="/fr" aria-label="Axion-IA.com, accueil">
              {/* eslint-disable-next-line @next/next/no-img-element -- fichier vectoriel, rien à optimiser */}
              <img
                className="logo-img"
                src="/images/axion-ia-logo-vectoriel-couleur.svg"
                width={146}
                height={62}
                alt=""
              />
            </Link>
            <p className="lab">
              Espace formateur
              <small>Vos formations et vos documents</small>
            </p>
            <nav className="nav-d" aria-label="Espace formateur">
              {liens(false)}
            </nav>
            <div className="bas">
              <div className="hd-user">
                {nom !== "" ? (
                  <>
                    <span className="av" aria-hidden="true">
                      {initiales(nom)}
                    </span>
                    <span className="hd-nom">
                      <b>{nom}</b>
                    </span>
                  </>
                ) : null}
                <div className="ef-quit">{actionSortie}</div>
              </div>
            </div>
          </header>
          <div className="col">
            <div id="contenu-formateur" className="mn ef-mn" tabIndex={-1}>
              <div className="ef-mn-in">
                {note}
                {children}
              </div>
            </div>
            <footer className="ft">
              <nav className="ft-l" aria-label="Informations légales">
                {LIENS_LEGAUX.map((l) => (
                  <Link
                    key={l.href}
                    prefetch={false}
                    href={l.href}
                    {...(l.lu ? { "aria-label": l.lu } : {})}
                  >
                    {l.libelle}
                  </Link>
                ))}
              </nav>
              <p className="ft-c">© Axion-IA.com · Espace privé, non référencé</p>
            </footer>
          </div>
          <nav className="tabs-m" aria-label="Espace formateur">
            {liens(true)}
          </nav>
        </div>
      </div>
    </CadrePage2027>
  );
}
