/**
 * Châssis PROPRE à l'espace client (maquette `53-espace-client` du 29/12) : barre latérale mocha à l'ordinateur, qui
 * devient la barre haute au téléphone, avec des onglets en bas. Un seul `<header>`, donc un seul logo et un seul
 * formulaire « Quitter ». SERVEUR : aucun JavaScript ajouté. `feuille` : une feuille ouverte par-dessus la page, qui
 * devient alors inerte.
 */
import type { ReactNode } from "react";

import { FeuilleNav2027 } from "@/components/nav/v2027/FeuilleNav2027";
import { CadrePage2027 } from "@/components/pages-2027/socle/CadrePage2027";
import { FeuillePage2027 } from "@/components/pages-2027/socle/FeuillePages2027";

import { TEINTE_TYPE } from "./CartePrestation";
import { Picto, type NomPicto } from "./Pictos";
import type { CadreEspace, PageEspace } from "./types";

/** En constantes : liens simples, la garde de l'espace client interdit `next/link`. */
const SITE = "/fr";

const ENTREES: ReadonlyArray<{ page: PageEspace; libelle: string; picto: NomPicto }> = [
  { page: "accueil", libelle: "Accueil", picto: "home" },
  { page: "documents", libelle: "Documents", picto: "doc" },
  { page: "compte", libelle: "Compte", picto: "user" },
];

/** Feuilles du châssis, dans l’ordre : espaces connectés, cadre à barre (commun avec le stagiaire), espace client. */
const FEUILLES = ["espaces-connectes", "chassis-barre", "espace-client"] as const;

const LIENS_LEGAUX: ReadonlyArray<{
  href: string;
  libelle: string;
  lu?: string;
  dessous?: string;
}> = [
  { href: "/fr/contact", libelle: "Nous écrire" },
  { href: "/fr/espace-client/a-savoir", libelle: "À savoir" },
  { href: "/fr/mentions-legales", libelle: "Mentions légales" },
  { href: "/fr/politique-confidentialite", libelle: "Confidentialité" },
  { href: "/fr/mes-donnees", libelle: "Mes données" },
  { href: "/fr/accessibilite", libelle: "Accessibilité" },
  // Le pied du site est masqué ici : revenir sur son choix de cookies reste possible (RGPD, art. 7.3).
  {
    href: "/fr/preferences-cookies",
    libelle: "Cookies",
    lu: "Cookies : choisir mes préférences",
  },
  // En dernier : sa précision s'écrit dessous. La page du site montre la version du jour.
  {
    href: "/fr/conditions-generales",
    libelle: "Conditions générales",
    dessous: "La version de votre commande est celle que vous avez acceptée.",
  },
];

function Pastille({ nombre }: { nombre: number }) {
  return (
    <>
      <span className="pas" aria-hidden="true">
        {nombre}
      </span>
      <span className="sr">{` ${nombre} ${nombre > 1 ? "documents" : "document"} à signer`}</span>
    </>
  );
}

function initiales(texte: string): string {
  const mots = (texte.split("@")[0] ?? texte).split(/[\s._-]+/).filter(Boolean);
  return `${mots[0]?.charAt(0) ?? ""}${mots[1]?.charAt(0) ?? ""}`.toUpperCase() || "?";
}

export function ChassisClient({
  cadre,
  courant,
  sousPage = false,
  feuille,
  children,
}: {
  cadre: CadreEspace;
  /** Absent : une page de bas de page, qu'aucune entrée ne désigne. */
  courant?: PageEspace;
  /** Page rangée sous l'entrée `courant` sans être cette entrée (une prestation, sous « Accueil »). */
  sousPage?: boolean;
  feuille?: ReactNode;
  children: ReactNode;
}) {
  const aSigner = cadre.aSigner ?? 0;
  const prestations = cadre.prestations ?? [];
  const marque = (page: PageEspace) =>
    page === courant ? { "aria-current": sousPage ? ("true" as const) : ("page" as const) } : {};
  const page = (
    <CadrePage2027 cle="espace-client">
      {FEUILLES.map((f) => (
        <FeuillePage2027 key={f} cle={f} />
      ))}
      {/* Règle commune du trait ondulé sous le mot en italique des titres. */}
      <FeuilleNav2027 />
      <div className="esp">
        <div className="sh sh-barre sh-cli">
          <a className="skip" href="#contenu">
            Aller au contenu
          </a>
          <header className="hd">
            <a className="logo" href={SITE} aria-label="Axion-IA.com, accueil">
              {/* eslint-disable-next-line @next/next/no-img-element -- fichier vectoriel, rien à optimiser */}
              <img
                className="logo-img"
                src="/images/axion-ia-logo-vectoriel-couleur.svg"
                width={146}
                height={62}
                alt=""
              />
            </a>
            <p className="lab">Espace client</p>
            <nav className="nav-d" aria-label="Espace client">
              {ENTREES.map((e) => (
                <a key={e.page} className="ni" href={cadre.liens[e.page]} {...marque(e.page)}>
                  <Picto nom={e.picto} />
                  <span className="lib">{e.libelle}</span>
                  {e.page === "documents" && aSigner > 0 ? <Pastille nombre={aSigner} /> : null}
                </a>
              ))}
            </nav>
            {prestations.length > 0 ? (
              <nav className="nav-p" aria-labelledby="ec-nav-prest">
                <p className="lab" id="ec-nav-prest">
                  Mes prestations
                </p>
                {prestations.map((p) => (
                  <a key={p.cle} className="nip" href={p.href}>
                    <span className={`puce ${TEINTE_TYPE[p.type]}`} aria-hidden="true" />
                    <span className="lib">{p.libelle}</span>
                  </a>
                ))}
              </nav>
            ) : null}
            <div className="bas">
              <div className="aide-b">
                <p>Une question ?</p>
                <a href={cadre.liens.ecrire}>
                  <Picto nom="mail" />
                  Nous écrire
                </a>
              </div>
              {cadre.personne ? (
                <div className="hd-user">
                  <span className="av" aria-hidden="true">
                    {initiales(cadre.personne)}
                  </span>
                  <span className="hd-nom">
                    <b>{cadre.personne}</b>
                    <span>{cadre.entreprise}</span>
                  </span>
                  {cadre.quitter}
                </div>
              ) : null}
            </div>
          </header>
          <div className="col">
            <div className="mn" id="contenu" tabIndex={-1}>
              {children}
            </div>
            <footer className="ft">
              <nav className="ft-l" aria-label="Informations légales">
                {LIENS_LEGAUX.map((l) => {
                  const lien = (
                    <a key={l.href} href={l.href} {...(l.lu ? { "aria-label": l.lu } : {})}>
                      {l.libelle}
                    </a>
                  );
                  return l.dessous ? (
                    <span key={l.href} className="ft-d">
                      {lien}
                      <span>{l.dessous}</span>
                    </span>
                  ) : (
                    lien
                  );
                })}
              </nav>
              <p className="ft-c">
                © <span className="nw">Axion-IA.com</span> · Espace privé, non référencé
              </p>
            </footer>
          </div>
          <nav className="tabs-m" aria-label="Espace client">
            {ENTREES.map((e) => (
              <a key={e.page} className="tb" href={cadre.liens[e.page]} {...marque(e.page)}>
                <span className="ic">
                  <Picto nom={e.picto} />
                  {e.page === "documents" && aSigner > 0 ? <Pastille nombre={aSigner} /> : null}
                </span>
                <span>{e.libelle}</span>
              </a>
            ))}
            <a className="tb" href={cadre.liens.ecrire}>
              <span className="ic">
                <Picto nom="mail" />
              </span>
              <span>Écrire</span>
            </a>
          </nav>
        </div>
      </div>
    </CadrePage2027>
  );
  if (!feuille) return page;
  return (
    <>
      <div inert>{page}</div>
      <div className="p27">
        <div className="esp">{feuille}</div>
      </div>
    </>
  );
}
