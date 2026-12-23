import Image from "next/image";
import { getLocale } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { ROUTES } from "@/lib/routes";
import { classeEvenementAppel } from "@/lib/appel/evenement-appel";
import { casConcretsAllumes } from "@/lib/cas-concrets/cle";
import { JOURNEE_IA_TIER, formatTierPrice } from "@/content/pricing";
import { CAS_CONCRETS_AFFICHES } from "@/content/preuves-sociales";
import { FeuilleNav2027 } from "./FeuilleNav2027";
import { MobileNav } from "./MobileNav";
import { NavLink } from "./NavLink";
import { PrestationsMenu } from "./PrestationsMenu";
import { Ico, SpriteEntete, type NomIcone } from "./NavSprite";
import {
  A_PROPOS,
  ECRIRE_ENTETE_QUERY,
  JOURNEE_IA,
  MICRO_DIAGNOSTIC,
  NOM_MARQUE,
  PRESTATIONS,
  RDV,
  RDV_COURT,
  RECHERCHE,
  RESSOURCES_MENU,
  TARIFS,
  TOUTES_RESSOURCES,
  description,
  descriptionCourte,
  filtrer,
  libelle,
  libelleAccessible,
  type LienNav,
} from "./nav-registre";

// Server Component. En-tête v5 : maquette validée par Williams le 09/12/2026
// (`refonte-2027/03-header/maquette-header.html`, dépôt des plans), libellés du registre unique
// `nav-registre.ts`.
//
//   [logo]  La Journée IA  Prestations ▾  Ressources ▾  Tarifs  À propos      | (loupe) Nous écrire [Réserver un appel →]
//
// - Barre ORANGE (terracotta), logo en pilule (`axion-ia-logo-vectoriel-couleur.svg`), pas d'accroche.
//   Seuls les panneaux et le menu téléphone sont sur fond clair. Contrastes : `scripts/check-contrast.ts`.
// - Le seul montant est le prix de la Journée IA, lu dans `pricing.ts` (jamais écrit en dur).
// - Un seul « Réserver un appel » (même verbe, même adresse) ; forme courte « Réserver » sous 360 px.
// - Interaction côté client : `NavLink` (page courante), le menu déroulant (`PrestationsMenu`) et le menu
//   téléphone (`MobileNav`, chargé à la demande). Tout le contenu est rendu ici, côté serveur : aucun
//   JavaScript ajouté au chargement hors menu.
// - 🔑 `data-chrome="entete-public"` et `data-tone` : sentinelles lues par le layout admin (masquage CSS),
//   `tests/e2e/a11y.spec.ts` et `gate-a11y-cablage.spec.ts`. Ne pas les retirer.

const SRC_LOGO = "/images/axion-ia-logo-vectoriel-couleur.svg";

export async function HeaderV2027() {
  const locale = await getLocale();
  const isFr = locale === "fr";
  const l = (x: LienNav) => libelle(x, isFr);
  // « Cas concrets » : même condition que le pied (anciens cas, ou hub de la refonte 2027).
  const ressources = filtrer(RESSOURCES_MENU, {
    isFr,
    avis: false,
    cas: CAS_CONCRETS_AFFICHES || casConcretsAllumes(),
  });

  // Seul montant de l'en-tête — source unique des prix (« 1 490 € HT »).
  // formatTierPrice reste la source ; l'espace fine insécable (U+202F) est remplacée par l'insécable simple
  // (U+00A0), car le letter-spacing négatif de `.nv-price` la fait disparaître (« 1490 € HT »).
  const prixJournee = formatTierPrice(JOURNEE_IA_TIER, isFr ? "fr" : "en").replace(
    /\u202f/g,
    "\u00a0",
  );

  const ariaAppel = libelleAccessible(RDV, isFr);
  const ecrireLabel = isFr ? "Nous écrire" : "Email us";
  const phraseJournee = isFr
    ? "Audit le matin, formation l’après-midi, dans vos locaux."
    : "Audit in the morning, training in the afternoon, at your premises.";
  const etiquettePhare = isFr ? "Notre offre phare" : "Our flagship offer";
  const pastilles = isFr
    ? ["Dans vos locaux", "Une seule journée"]
    : ["At your premises", "One single day"];
  const parJournee = isFr ? "la journée" : "per day";
  const voirJournee = isFr ? "Voir la Journée IA" : "See the AI Day";
  const groupePrestations = isFr ? "Prestations" : "Services";
  const groupeRessources = isFr ? "Ressources" : "Resources";
  const pasSur = isFr ? "Pas sûr de ce qu’il vous faut ?" : "Not sure what you need?";
  const micro = isFr ? MICRO_DIAGNOSTIC.fr : MICRO_DIAGNOSTIC.en;
  const marque = NOM_MARQUE;

  const logo = (taille: "barre" | "menu") => (
    <Image
      src={SRC_LOGO}
      alt=""
      aria-hidden="true"
      width={104}
      height={44}
      unoptimized
      priority={taille === "barre"}
      className={taille === "menu" ? "nv-lg" : undefined}
    />
  );

  const ligne = (x: LienNav) => (
    <li key={x.id}>
      <Link href={x.href as never}>
        {x.icone ? <Ico n={x.icone as NomIcone} zone="nv" /> : null}
        <span>
          <b>{l(x)}</b>
          <span>{description(x, isFr)}</span>
        </span>
      </Link>
    </li>
  );

  // Menu téléphone — couleurs du repère : celles de la famille du pied (formes).
  const tuiles = ["nv-c1", "nv-c2", "nv-c3", "nv-c4", "nv-c5"] as const;
  const icones = ["nv-c1i", "nv-c2i", "nv-c3i", "nv-c4i", "nv-c5i"] as const;

  return (
    <header id="top" data-chrome="entete-public" data-tone="terracotta" className="nv-hd">
      <FeuilleNav2027 />
      <SpriteEntete />
      <div className="nv-hd-shell">
        <div className="nv-hd-row">
          <Link
            href={ROUTES.home}
            aria-label={isFr ? `${marque}, accueil` : `${marque}, home`}
            className="nv-logo"
          >
            {logo("barre")}
          </Link>

          {/* Navigation principale — visible dès 1024 px, menu téléphone en dessous. */}
          <nav aria-label={isFr ? "Navigation principale" : "Main navigation"} className="nv-nav">
            <NavLink href={JOURNEE_IA.href} className="nv-ni nv-rel">
              {l(JOURNEE_IA)}
            </NavLink>
            <PrestationsMenu
              label={groupePrestations}
              panelLabel={groupePrestations}
              hrefs={PRESTATIONS.map((p) => p.href)}
            >
              <div className="nv-panel-grid">
                <Link href={JOURNEE_IA.href as never} className="nv-feature">
                  <span>
                    <span className="nv-k">{etiquettePhare}</span>
                    <span className="nv-t">{l(JOURNEE_IA)}</span>
                    <span className="nv-d">{phraseJournee}</span>
                    <span className="nv-pills">
                      {pastilles.map((p) => (
                        <i key={p}>{p}</i>
                      ))}
                    </span>
                  </span>
                  <span>
                    <span className="nv-price">
                      {prixJournee} <small>{parJournee}</small>
                    </span>
                    <span className="nv-go">
                      {voirJournee} <Ico n="arrow" zone="nv" />
                    </span>
                  </span>
                </Link>
                <ul className="nv-plist">{PRESTATIONS.map(ligne)}</ul>
              </div>
              <div className="nv-panel-foot">
                <span>
                  <b>{pasSur}</b> {micro}
                </span>
              </div>
            </PrestationsMenu>
            <PrestationsMenu
              label={groupeRessources}
              panelLabel={groupeRessources}
              etroit
              hrefs={[...ressources.map((r) => r.href), TOUTES_RESSOURCES.href]}
            >
              <ul className="nv-plist nv-rgrid">
                {ressources.map(ligne)}
                <li>
                  <Link href={TOUTES_RESSOURCES.href as never} className="nv-all">
                    <b>
                      {l(TOUTES_RESSOURCES)} <Ico n="arrow" zone="nv" />
                    </b>
                  </Link>
                </li>
              </ul>
            </PrestationsMenu>
            <NavLink href={TARIFS.href} className="nv-ni nv-rel">
              {l(TARIFS)}
            </NavLink>
            <NavLink href={A_PROPOS.href} className="nv-ni nv-rel">
              {l(A_PROPOS)}
            </NavLink>
          </nav>

          {/* Droite, visible dès 1024 px (en dessous : « Réserver » + « Menu »). */}
          <div className="nv-right">
            <span className="nv-sep" aria-hidden="true" />
            <Link
              href={ROUTES.search}
              aria-label={isFr ? RECHERCHE.fr : RECHERCHE.en}
              data-cta="header-search"
              className="nv-loupe nv-rel"
            >
              <Ico n="search" zone="nv" />
            </Link>
            <Link
              href={{ pathname: ROUTES.contact, query: { ...ECRIRE_ENTETE_QUERY } }}
              data-cta="header-secondary"
              data-cta-tracking="cta_header_contact_click"
              className="nv-txtlink nv-rel"
            >
              {ecrireLabel}
            </Link>
            <Link
              prefetch={false}
              href={ROUTES.appel}
              aria-label={ariaAppel}
              data-cta="header-primary"
              data-cta-tracking="cta_header_book_call_click"
              className={`${classeEvenementAppel("entete")} nv-cta nv-rel`}
            >
              {l(RDV)} <Ico n="arrow" zone="nv" />
            </Link>
          </div>

          {/* Sous 1024 px : « Réserver un appel » (« Réserver » sous 360 px) + « Menu ». */}
          <div className="nv-mright">
            <Link
              prefetch={false}
              href={ROUTES.appel}
              aria-label={ariaAppel}
              data-cta="header-primary-compact"
              data-cta-tracking="cta_header_book_call_click"
              className={`${classeEvenementAppel("entete-mobile")} nv-m-cta`}
            >
              <span className="nv-lg">{l(RDV)}</span>
              <span className="nv-sh" aria-hidden="true">
                {isFr ? RDV_COURT.fr : RDV_COURT.en}
              </span>
            </Link>
            <MobileNav
              logo={logo("menu")}
              libelles={{
                menu: "Menu",
                fermer: isFr ? "Fermer" : "Close",
                ouvrirAria: isFr ? "Ouvrir le menu" : "Open the menu",
                fermerAria: isFr ? "Fermer le menu" : "Close the menu",
                description: isFr ? `Navigation de ${marque}` : `${marque} navigation`,
              }}
              pied={
                <>
                  <Link
                    href={{ pathname: ROUTES.contact, query: { ...ECRIRE_ENTETE_QUERY } }}
                    data-cta="header-mobile-secondary"
                    data-cta-tracking="cta_header_contact_click"
                    className="nv-d-write"
                  >
                    <Ico n="mail" zone="nv" />
                    {ecrireLabel}
                  </Link>
                  <Link
                    prefetch={false}
                    href={ROUTES.appel}
                    aria-label={ariaAppel}
                    data-cta="header-mobile-primary"
                    data-cta-tracking="cta_header_book_call_click"
                    className={`${classeEvenementAppel("entete-mobile")} nv-d-cta`}
                  >
                    {l(RDV)} <Ico n="arrow" zone="nv" />
                  </Link>
                  <p>{micro}</p>
                </>
              }
            >
              <>
                <Link
                  href={ROUTES.search}
                  className="nv-d-search"
                  style={{ "--i": 0 } as React.CSSProperties}
                >
                  <Ico n="search" zone="nv" />
                  {isFr ? RECHERCHE.fr : RECHERCHE.en}
                </Link>
                <NavLink
                  href={JOURNEE_IA.href}
                  className="nv-d-vedette"
                  style={{ "--i": 1 } as React.CSSProperties}
                >
                  <i className="nv-sun" aria-hidden="true" />
                  <span>
                    <span className="nv-k">{etiquettePhare}</span>
                    <span className="nv-t">{l(JOURNEE_IA)}</span>
                    <span className="nv-d">{phraseJournee}</span>
                    <span className="nv-pl">
                      {pastilles.map((p) => (
                        <i key={p}>{p}</i>
                      ))}
                    </span>
                  </span>
                  <span className="nv-bv">
                    <span className="nv-price">{`${prixJournee} ${parJournee}`}</span>
                    <span className="nv-go" aria-hidden="true">
                      <Ico n="arrow" zone="nv" />
                    </span>
                  </span>
                </NavLink>
                <nav
                  aria-label={isFr ? "Navigation principale" : "Main navigation"}
                  className="nv-d-nav"
                >
                  {/* Accordéons natifs : zéro JavaScript, ouvert/fermé annoncé par le navigateur. */}
                  <details style={{ "--i": 2 } as React.CSSProperties}>
                    <summary>
                      <span className="nv-fm nv-p" aria-hidden="true" />
                      {groupePrestations} <Ico n="chev" zone="nv" className="nv-chv" />
                    </summary>
                    <ul className="nv-d-sub">
                      {PRESTATIONS.map((p, i) => (
                        <li key={p.id}>
                          <Link href={p.href as never}>
                            <span className={`nv-tile ${tuiles[i % 5]}`} aria-hidden="true">
                              <Ico n={p.icone as NomIcone} zone="nv" />
                            </span>
                            <span>
                              <b>{l(p)}</b>
                              <small>{descriptionCourte(p, isFr)}</small>
                            </span>
                          </Link>
                        </li>
                      ))}
                    </ul>
                  </details>
                  <details style={{ "--i": 3 } as React.CSSProperties}>
                    <summary>
                      <span className="nv-fm nv-r" aria-hidden="true" />
                      {groupeRessources} <Ico n="chev" zone="nv" className="nv-chv" />
                    </summary>
                    <ul className="nv-d-grid">
                      {ressources.map((r, i) => (
                        <li key={r.id}>
                          <Link href={r.href as never}>
                            <Ico n={r.icone as NomIcone} zone="nv" className={icones[i % 5]} />
                            {l(r)}
                          </Link>
                        </li>
                      ))}
                      <li>
                        <Link href={TOUTES_RESSOURCES.href as never} className="nv-all">
                          <Ico n="arrow" zone="nv" />
                          {l(TOUTES_RESSOURCES)}
                        </Link>
                      </li>
                    </ul>
                  </details>
                  <NavLink
                    href={TARIFS.href}
                    className="nv-d-row"
                    style={{ "--i": 4 } as React.CSSProperties}
                  >
                    <span className="nv-fm nv-t" aria-hidden="true" />
                    {l(TARIFS)}
                  </NavLink>
                  <NavLink
                    href={A_PROPOS.href}
                    className="nv-d-row"
                    style={{ "--i": 5 } as React.CSSProperties}
                  >
                    <span className="nv-fm nv-a" aria-hidden="true" />
                    {l(A_PROPOS)}
                  </NavLink>
                </nav>
              </>
            </MobileNav>
          </div>
        </div>
      </div>
    </header>
  );
}
