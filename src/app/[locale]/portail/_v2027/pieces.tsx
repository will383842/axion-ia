/**
 * Pièces communes du portail v2027 (écrans à jeton et espace stagiaire), d'après `45-espaces-connectes`.
 * SERVEUR seulement, aucun JavaScript client ajouté. Les formulaires et actions existants sont passés en `children`
 * tels quels : ce fichier ne change que l'enveloppe, jamais ce que fait une page.
 */
import type { CSSProperties, ReactNode } from "react";
import Image from "next/image";
import Link from "next/link";

import { FeuilleNav2027 } from "@/components/nav/v2027/FeuilleNav2027";
import { CadrePage2027 } from "@/components/pages-2027/socle/CadrePage2027";
import { FeuillePage2027 } from "@/components/pages-2027/socle/FeuillePages2027";
import type { TexteAccent } from "@/components/pages-2027/socle/texte";

import { SceneUsage, type NomSceneUsage } from "@/components/pages-2027/usage/ScenesUsage";

import { Ico, Sprite, type NomIcone } from "./icones";

const LOGO = "/images/axion-ia-logo-vectoriel-couleur.svg";

export function Accent({ texte }: { texte: TexteAccent }) {
  if (typeof texte === "string") return <>{texte}</>;
  return (
    <>
      {texte.avant}
      <em>{texte.accent}</em>
      {texte.apres}
    </>
  );
}

function Logo() {
  return (
    <Link className="logo" href="/fr" prefetch={false} aria-label="Axion-IA.com, accueil">
      <Image src={LOGO} alt="" width={104} height={44} unoptimized priority />
    </Link>
  );
}

function Pied({ complet }: { complet: boolean }) {
  return (
    <footer className="ft">
      <div className="ft-in">
        <p className="ft-q">
          Une question ?{" "}
          <Link href="/fr/contact" prefetch={false}>
            Nous écrire.
          </Link>
        </p>
        <nav className="ft-l" aria-label="Informations légales">
          <Link href="/fr/contact" prefetch={false}>
            Nous écrire
          </Link>
          {complet ? (
            <Link href="/fr/mentions-legales" prefetch={false}>
              Mentions légales
            </Link>
          ) : null}
          <Link href="/fr/politique-confidentialite" prefetch={false}>
            Confidentialité
          </Link>
          {complet ? (
            <>
              <Link href="/fr/mes-donnees" prefetch={false}>
                Mes données
              </Link>
              <Link href="/fr/accessibilite" prefetch={false}>
                Accessibilité
              </Link>
            </>
          ) : null}
        </nav>
        <p className="ft-c">
          © <span className="nw">Axion-IA.com</span> · Espace privé, non référencé
        </p>
      </div>
    </footer>
  );
}

/** Châssis d'une page à jeton ou d'une porte : logo + « Page privée » (ou le nom de l'espace), contenu étroit. */
export function ChassisJeton({
  children,
  etiquette = "privee",
  scene,
}: {
  children: ReactNode;
  etiquette?: "privee" | "stagiaire" | "client";
  /** Illustration propre à la page : à droite à l'ordinateur, en vignette au-dessus au téléphone. */
  scene?: NomSceneUsage;
}) {
  return (
    <CadrePage2027 cle="portail">
      <FeuillePage2027 cle="espaces-connectes" />
      <FeuillePage2027 cle="portail" />
      <FeuillePage2027 cle="pages-usage" />
      <div className="esp">
        <Sprite />
        <div className="sh sh-jeton">
          <a className="skip" href="#contenu">
            Aller au contenu
          </a>
          <header className="hd">
            <div className="hd-in">
              <Logo />
              {etiquette === "privee" ? (
                <span className="hd-lbl hd-priv">
                  <Ico n="lock" />
                  Page privée
                </span>
              ) : (
                <span className="hd-lbl">
                  {etiquette === "client" ? "Espace client" : "Espace stagiaire"}
                </span>
              )}
            </div>
          </header>
          {scene ? (
            <div className="us-duo">
              <div className="mn" id="contenu" tabIndex={-1}>
                {children}
              </div>
              <div className="us-vis">
                <SceneUsage nom={scene} />
              </div>
            </div>
          ) : (
            <div className="mn" id="contenu" tabIndex={-1}>
              {children}
            </div>
          )}
          <Pied complet={false} />
        </div>
      </div>
    </CadrePage2027>
  );
}

export interface EntreeNav {
  cle: string;
  href: string;
  libelle: string;
  court: string;
  icone: NomIcone;
  /** Faux : seulement dans la barre latérale (l'onglet « Supports » vit dans « Documents »). */
  onglet?: boolean;
}

/** Teinte de chaque rubrique (picto de la barre, bandeau et feuille) : la couleur accompagne toujours un libellé. */
export const TEINTE_RUBRIQUE: Readonly<Record<string, string>> = {
  accueil: "t-or",
  formations: "t-prune",
  documents: "t-mandarine",
  supports: "t-vert",
  compte: "t-peche",
};

/**
 * Châssis de l'espace stagiaire, au cadre de l'espace client (`chassis-barre.css`) : barre latérale mocha à partir de
 * 861 px, barre haute compacte et onglets du bas au téléphone. Un seul `<header>`, donc un seul logo et un seul bouton
 * de sortie. Sans entrée de navigation : l'écran de refus d'accès, au même dessin.
 */
export function ChassisStagiaire({
  children,
  navigation,
  actif,
  actifOnglet = actif,
  nom,
  sortie,
  enAttente = 0,
}: {
  children: ReactNode;
  navigation: ReadonlyArray<EntreeNav>;
  actif: string;
  /** Onglet du bas à marquer (différent de `actif` pour « Supports »). */
  actifOnglet?: string;
  nom: string;
  /** Le bouton de sortie existant (action serveur inchangée). */
  sortie: ReactNode;
  enAttente?: number;
}) {
  const initiales = nom
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((m) => m.charAt(0).toUpperCase())
    .join("");
  const page = (e: EntreeNav) => (e.cle === actif ? ({ "aria-current": "page" } as const) : {});
  const onglet = (e: EntreeNav) =>
    e.cle === actifOnglet ? ({ "aria-current": "page" } as const) : {};
  const menu = navigation.length > 0;
  return (
    <CadrePage2027 cle="portail">
      <FeuillePage2027 cle="espaces-connectes" />
      <FeuillePage2027 cle="chassis-barre" />
      <FeuillePage2027 cle="portail" />
      <FeuillePage2027 cle="pages-usage" />
      {/* Règle commune du trait ondulé sous le mot en italique des titres. */}
      <FeuilleNav2027 />
      <div className="esp">
        <Sprite />
        <div className={`sh sh-barre sh-stag ${menu ? "avec-menu" : "sans-menu"}`}>
          <a className="skip" href="#contenu">
            Aller au contenu
          </a>
          <header className="hd">
            <Logo />
            <p className="lab">Espace stagiaire</p>
            {menu ? (
              <nav className="nav-d" aria-label="Mon espace">
                {navigation.map((e) => (
                  <a
                    key={e.cle}
                    className={`ni ${TEINTE_RUBRIQUE[e.cle] ?? ""}`}
                    href={e.href}
                    {...page(e)}
                  >
                    <Ico n={e.icone} />
                    <span className="lib">{e.libelle}</span>
                    {e.cle === "accueil" && enAttente > 0 ? (
                      // `--n` : la feuille de style en retranche les envois faits sur place, sans JavaScript.
                      <span className="pastille" style={{ "--n": enAttente } as CSSProperties}>
                        <span className="total"> ({enAttente})</span>
                      </span>
                    ) : null}
                  </a>
                ))}
              </nav>
            ) : null}
            <div className="bas">
              <div className="aide-b">
                <p>Une question ?</p>
                <Link href="/fr/contact" prefetch={false}>
                  <Ico n="mail" />
                  Nous écrire
                </Link>
              </div>
              {nom !== "" || sortie ? (
                <div className="hd-user">
                  <span className="av" aria-hidden="true">
                    {initiales}
                  </span>
                  <span className="hd-nom">
                    <b>{nom}</b>
                  </span>
                  <span className="quit-w">{sortie}</span>
                </div>
              ) : null}
            </div>
          </header>
          <div className="col">
            <div className="mn" id="contenu" tabIndex={-1}>
              {children}
            </div>
            <Pied complet />
          </div>
          {menu ? (
            <nav className="tabs-m" aria-label="Mon espace">
              {navigation
                .filter((e) => e.onglet !== false)
                .map((e) => (
                  <a key={e.cle} className="tb" href={e.href} {...onglet(e)}>
                    <span className="ic">
                      <Ico n={e.icone} />
                    </span>
                    <span>{e.court}</span>
                    {e.cle === "accueil" && enAttente > 0 ? (
                      <span className="pastille" style={{ "--n": enAttente } as CSSProperties}>
                        <span className="total"> ({enAttente})</span>
                      </span>
                    ) : null}
                  </a>
                ))}
            </nav>
          ) : null}
        </div>
      </div>
    </CadrePage2027>
  );
}

/** Date de session en feuille de calendrier. Décorative : la date est toujours écrite en toutes lettres à côté. */
export function FeuilleDate({ date }: { date: Date }) {
  const partie = (o: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat("fr-FR", { ...o, timeZone: "Europe/Paris" }).format(date);
  return (
    <span
      className="jr"
      aria-hidden="true"
      data-mois={partie({ month: "short" })}
      data-jour={partie({ day: "numeric" })}
    />
  );
}

/** Titre de page : « Bonjour <em>Prénom</em> » + une phrase. */
export function EnTete({
  surt,
  titre,
  phrase,
  scene,
}: {
  surt?: string;
  titre: TexteAccent;
  phrase?: ReactNode;
  /** Bandeau de tête illustré (espace stagiaire) : le titre à gauche, la scène de la page à droite. */
  scene?: NomSceneUsage;
}) {
  if (scene) {
    return (
      <header className={`pt us-tete us-tete--${scene}`}>
        <div className="us-tete-tx">
          {surt ? <p className="surt">{surt}</p> : null}
          <h1>
            <Accent texte={titre} />
          </h1>
          {phrase ? <p>{phrase}</p> : null}
        </div>
        <SceneUsage nom={scene} classe="us-scene us-scene--tete" />
      </header>
    );
  }
  return (
    <>
      {surt ? <p className="surt">{surt}</p> : null}
      <header className="pt">
        <h1>
          <Accent texte={titre} />
        </h1>
        {phrase ? <p>{phrase}</p> : null}
      </header>
    </>
  );
}

/** Écran d'état : une icône ronde, un titre (h1 ou h2), une phrase, des actions. */
export function Etat({
  ton,
  icone,
  titre,
  phrase,
  niveau = 1,
  role,
  children,
}: {
  ton: "ok" | "att" | "err" | "neu";
  icone: NomIcone;
  titre: string;
  phrase: ReactNode;
  niveau?: 1 | 2;
  role?: "status" | "alert";
  children?: ReactNode;
}) {
  const Balise = niveau === 1 ? "h1" : "h2";
  return (
    <section className={`etat ${ton}`} {...(role ? { role } : {})}>
      <span className="ico">
        <Ico n={icone} />
      </span>
      <Balise className="et-t">{titre}</Balise>
      <p className="et-l">{phrase}</p>
      {children ? <div className="et-a">{children}</div> : null}
    </section>
  );
}

export function LienEcrire({ principal = true }: { principal?: boolean }) {
  return (
    <Link className={principal ? "btn" : "lnk"} href="/fr/contact" prefetch={false}>
      {principal ? <Ico n="mail" /> : null}
      Nous écrire
    </Link>
  );
}

export type { NomIcone };
export { Ico };
