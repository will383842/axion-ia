/**
 * Châssis v2027 des espaces connectés « ressources » : en-tête (logo, libellé, navigation, personne connectée),
 * colonne de lecture, pied. Maquettes `45-espaces-connectes`. SERVEUR : aucun JavaScript ajouté (le bouton de
 * déconnexion est le composant client existant, passé en `deconnexion`). Feuille : `espaces-connectes.css`.
 */
import Link from "next/link";
import type { ReactNode } from "react";

import { CadrePage2027 } from "@/components/pages-2027/socle/CadrePage2027";
import { FeuillePage2027 } from "@/components/pages-2027/socle/FeuillePages2027";
import { Icone } from "@/components/espace-ressources/v2027/Icone";
import { SceneUsage, type NomSceneUsage } from "@/components/pages-2027/usage/ScenesUsage";
import type { PageRefonte } from "@/lib/refonte/pages";

export type Courant = "documents" | "ressources" | null;

const FEUILLE_CHASSIS = "espaces-connectes";
/** Cadre commun à barre latérale (variante `barre`), après la feuille des espaces connectés. */
const FEUILLE_BARRE = "chassis-barre";
/** Scènes d'illustration : écrite en dernier. */
const FEUILLE_USAGE = "pages-usage";

/** Logo vectoriel de la marque, comme le pied v2027. `alt` vide quand le lien qui l'entoure porte déjà le nom. */
function logo(alt: string) {
  return (
    // eslint-disable-next-line @next/next/no-img-element -- fichier vectoriel, rien à optimiser
    <img
      className="logo-img"
      src="/images/axion-ia-logo-vectoriel-couleur.svg"
      width={88}
      height={37}
      alt={alt}
    />
  );
}

function initiales(texte: string): string {
  const base = texte.split("@")[0] ?? texte;
  const mots = base.split(/[\s._-]+/).filter(Boolean);
  const a = mots[0]?.charAt(0) ?? "";
  const b = mots[1]?.charAt(0) ?? "";
  return `${a}${b}`.toUpperCase() || "?";
}

export function Chassis({
  cle,
  libelle,
  courant = null,
  avecMesRessources = courant === "ressources",
  personne,
  deconnexion,
  large = false,
  pied = "court",
  feuillesEnPlus = [],
  courrierSeulement,
  scene,
  classe,
  navigation,
  onglets,
  barre = false,
  children,
}: {
  /** Cadre à barre latérale (Will, 29/12/2026) : « Mes documents » et « Mes ressources » seulement. */
  barre?: boolean;
  /** Espace qui porte son propre menu (espace client) : classe du cadre, menu de l'en-tête, onglets du téléphone. */
  classe?: string;
  navigation?: ReactNode;
  onglets?: ReactNode;
  /** Illustration propre à la page (écrans sans menu) : à droite à l'ordinateur, vignette au téléphone. */
  scene?: NomSceneUsage;
  cle: PageRefonte;
  libelle: string;
  /** Navigation « Mon espace » : montrée seulement si `courant` est défini. */
  courant?: Courant;
  /**
   * Entrée « Mes ressources » : la page demande une session de la console (`auth()`), que le lien reçu par e-mail
   * n'ouvre pas. À ne passer à vrai que si cette session existe ; toujours montrée sur la page elle-même.
   */
  avecMesRessources?: boolean;
  personne?: string | null;
  deconnexion?: ReactNode;
  large?: boolean;
  pied?: "court" | "long";
  feuillesEnPlus?: string[];
  /**
   * Adresse e-mail : le pied n'offre alors que `mailto:`, aucun lien vers le site. Obligatoire pour les pages dont
   * l'adresse porte un jeton (questionnaire client) : un lien sortant enverrait le jeton dans `document.referrer`.
   */
  courrierSeulement?: string;
  children: ReactNode;
}) {
  const avecNav = courant !== null;
  // L'en-tête et le pied du site sont masqués sur ces pages (`espaces-connectes.css`, repère `data-page`) : le logo de
  // l'espace est alors le seul retour à l'accueil. Ailleurs (questionnaire à jeton), il reste une image.
  const seulEnTete =
    (cle === "espace-ressources" || cle === "espace-client" || cle === "verifier-attestation") &&
    !courrierSeulement;
  // Chaque feuille une seule fois (elle n'est plus dédoublonnée par React, cf. feuille-en-ligne.tsx) : la feuille du
  // châssis d'abord, puis les feuilles en plus dans l'ordre donné, puis celle des scènes, sans répétition.
  const feuilles = [
    ...new Set([
      FEUILLE_CHASSIS,
      ...(barre ? [FEUILLE_BARRE] : []),
      ...feuillesEnPlus,
      FEUILLE_USAGE,
    ]),
  ];
  const entrees = [
    {
      cle: "documents",
      href: "/fr/espace-ressources",
      libelle: "Mes documents",
      icone: "doc",
      teinte: "t-or",
    },
    ...(avecMesRessources
      ? [
          {
            cle: "ressources",
            href: "/fr/mes-ressources",
            libelle: "Mes ressources",
            icone: "folder",
            teinte: "t-prune",
          },
        ]
      : []),
  ] as const;
  const courante = (cle: string) =>
    cle === courant ? { "aria-current": "page" as const } : ({} as const);
  const piedDePage = (
    <footer className="ft">
      <div className="ft-in">
        {courrierSeulement ? (
          <p className="ft-q">
            Une question ?{" "}
            <a
              href={`mailto:${courrierSeulement}`}
              className="inline-flex min-h-11 items-center md:min-h-0"
            >
              Nous écrire.
            </a>
          </p>
        ) : (
          <>
            <p className="ft-q">
              Une question ?{" "}
              <Link
                prefetch={false}
                href="/fr/contact"
                className="inline-flex min-h-11 items-center md:min-h-0"
              >
                Nous écrire.
              </Link>
            </p>
            <nav className="ft-l" aria-label="Informations légales">
              <Link prefetch={false} href="/fr/contact">
                Nous écrire
              </Link>
              {pied === "long" ? (
                <Link prefetch={false} href="/fr/mentions-legales">
                  Mentions légales
                </Link>
              ) : null}
              <Link prefetch={false} href="/fr/politique-confidentialite">
                Confidentialité
              </Link>
              {pied === "long" ? (
                <Link prefetch={false} href="/fr/mes-donnees">
                  Mes données
                </Link>
              ) : null}
              {pied === "long" ? (
                <Link prefetch={false} href="/fr/accessibilite">
                  Accessibilité
                </Link>
              ) : null}
              {/* Le pied du site est masqué ici : revenir sur son choix de cookies reste possible (RGPD, art. 7.3).
                  Un lien vers la page dédiée, pas `BoutonCookies` : il ajoute 5 ko de script à ces pages. */}
              {seulEnTete ? (
                <Link
                  prefetch={false}
                  href="/fr/preferences-cookies"
                  aria-label="Cookies : choisir mes préférences"
                >
                  Cookies
                </Link>
              ) : null}
            </nav>
          </>
        )}
        <p className="ft-c">
          © <span className="nw">Axion-IA.com</span> · Espace privé, non référencé
        </p>
      </div>
    </footer>
  );
  if (barre) {
    return (
      <CadrePage2027 cle={cle}>
        {feuilles.map((f) => (
          <FeuillePage2027 key={f} cle={f} />
        ))}
        <div className="esp">
          <div className={`sh sh-barre sh-res ${large ? "large" : ""}`}>
            <a className="skip" href="#contenu">
              Aller au contenu
            </a>
            <header className="hd">
              <Link prefetch={false} className="logo" href="/fr" aria-label="Axion-IA.com, accueil">
                {logo("")}
              </Link>
              <p className="lab">{libelle}</p>
              <nav className="nav-d" aria-label="Mon espace">
                {entrees.map((e) => (
                  <Link
                    key={e.cle}
                    prefetch={false}
                    className={`ni ${e.teinte}`}
                    href={e.href}
                    {...courante(e.cle)}
                  >
                    <Icone nom={e.icone} />
                    <span className="lib">{e.libelle}</span>
                  </Link>
                ))}
              </nav>
              <div className="bas">
                {personne ? (
                  <div className="hd-user">
                    <span className="av" aria-hidden="true">
                      {initiales(personne)}
                    </span>
                    <span className="hd-nom">
                      <b>{personne}</b>
                    </span>
                    {deconnexion}
                  </div>
                ) : null}
              </div>
            </header>
            <div className="col">
              <div className="mn" id="contenu" tabIndex={-1}>
                {children}
              </div>
              {piedDePage}
            </div>
            {/* Une seule destination : pas de barre d'onglets, elle n'orienterait personne. */}
            {entrees.length > 1 ? (
              <nav className="tabs-m" aria-label="Mon espace">
                {entrees.map((e) => (
                  <Link
                    key={e.cle}
                    prefetch={false}
                    className="tb"
                    href={e.href}
                    {...courante(e.cle)}
                  >
                    <span className="ic">
                      <Icone nom={e.icone} />
                    </span>
                    <span>{e.libelle}</span>
                  </Link>
                ))}
              </nav>
            ) : null}
          </div>
        </div>
      </CadrePage2027>
    );
  }
  return (
    <CadrePage2027 cle={cle}>
      {feuilles.map((f) => (
        <FeuillePage2027 key={f} cle={f} />
      ))}
      <div className="esp">
        <div
          className={`sh ${classe ?? (avecNav ? "sh-res" : "sh-jeton")} ${large ? "large" : ""}`}
        >
          {seulEnTete ? (
            <a className="skip" href="#contenu">
              Aller au contenu
            </a>
          ) : null}
          <header className="hd">
            <div className="hd-in">
              {seulEnTete ? (
                <Link
                  prefetch={false}
                  className="logo"
                  href="/fr"
                  aria-label="Axion-IA.com, accueil"
                >
                  {logo("")}
                </Link>
              ) : (
                logo("Axion-IA.com")
              )}
              <span className="hd-lbl">{libelle}</span>
              {avecNav ? (
                <nav className="nav-d n2" aria-label="Mon espace">
                  <Link
                    prefetch={false}
                    className="ni"
                    href="/fr/espace-ressources"
                    {...(courant === "documents" ? { "aria-current": "page" as const } : {})}
                  >
                    Mes documents
                  </Link>
                  {avecMesRessources ? (
                    <Link
                      prefetch={false}
                      className="ni"
                      href="/fr/mes-ressources"
                      {...(courant === "ressources" ? { "aria-current": "page" as const } : {})}
                    >
                      Mes ressources
                    </Link>
                  ) : null}
                </nav>
              ) : null}
              {navigation}
              {personne ? (
                <div className="hd-user">
                  <span className="av" aria-hidden="true">
                    {initiales(personne)}
                  </span>
                  <span className="hd-nom">{personne}</span>
                  {deconnexion}
                </div>
              ) : null}
            </div>
          </header>
          {scene && !avecNav ? (
            <div className="us-duo">
              <div className="mn" id="contenu" {...(seulEnTete ? { tabIndex: -1 } : {})}>
                {children}
              </div>
              <div className="us-vis">
                <SceneUsage nom={scene} />
              </div>
            </div>
          ) : (
            <div className="mn" id="contenu" {...(seulEnTete ? { tabIndex: -1 } : {})}>
              {children}
            </div>
          )}
          {piedDePage}
          {onglets}
        </div>
      </div>
    </CadrePage2027>
  );
}
