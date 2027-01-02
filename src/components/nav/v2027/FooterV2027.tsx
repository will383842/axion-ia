import { CAS_CONCRETS_AFFICHES } from "@/content/preuves-sociales";
import { classeEvenementAppel } from "@/lib/appel/evenement-appel";
import { casConcretsAllumes } from "@/lib/cas-concrets/cle";
import { catalogueOuvert } from "@/lib/refonte/catalogue-ouvert";
import { getLocale } from "next-intl/server";
import { useId } from "react";
import Image from "next/image";
import NextLink from "next/link";
import { Link } from "@/i18n/navigation";
import { MENTION_NON_AGREMENT, NDA_NUMERO } from "@/server/qualiopi/legal/legal-mentions";
import { BRAND } from "@/lib/brand";
import { EMAIL_LEGAL } from "@/lib/email/legal-footer";
import {
  LIGNE_INFO_AXION_AMORCE,
  LIGNE_INFO_AXION_EN_AMORCE,
  SLOGAN_AXION_LONG,
  SLOGAN_AXION_LONG_EN,
} from "@/lib/marque/slogan";
import { ROUTES } from "@/lib/routes";
import { avisPublies } from "@/server/reviews/presence";
import { FeuilleNav2027 } from "./FeuilleNav2027";
import { BoutonCookies } from "./BoutonCookies";
import { Ico, SpritePied } from "./NavSprite";
import {
  AIDE,
  ECRIRE_PIED,
  FACEBOOK_URL,
  GROUPES_PIED,
  LEGAL,
  LINKEDIN_URL,
  NOM_MARQUE,
  RDV,
  REGIONS,
  filtrer,
  libelle,
  libelleAccessible,
  type GroupePied,
  type LienNav,
} from "./nav-registre";

const EMAIL_CONTACT = EMAIL_LEGAL.contactEmail;
const SRC_LOGO = "/images/axion-ia-logo-vectoriel-couleur.svg";

/**
 * Pied de page v5 — maquette validée par Williams le 09/12/2026 (`refonte-2027/04-footer/maquette-footer.html`,
 * dépôt des plans). Liens, libellés et ordre : le registre unique `nav-registre.ts`.
 *
 * - Fond mocha. Carte d'appel en dégradé (« Quelle tâche pourrait se faire sans vous ? »), identité (logo, signature,
 *   régions, e-mail, centre d'aide, réseaux, « Haut de la page »), cinq groupes à tuile de couleur (quatre en anglais), ligne légale.
 * - UN SEUL « Cookies » : un lien `/cookies` dont le clic rouvre le panneau de choix (`BoutonCookies`).
 * - Mentions : déclaration d'activité AVEC sa phrase obligatoire (art. L.6352-12 C. trav., constantes de
 *   `legal-mentions.ts`), « Prix hors taxes. Prestations réservées aux professionnels. », © et raison sociale.
 * - ⛔ Retirés par décision de Williams : accroche « Partenaire IA des PME et TPE », badge et lien Qualiopi,
 *   badge « Site réalisé par CodeTrendy », double entrée « Gérer mes cookies ».
 * - Sous interrupteur : « Avis clients » (tant qu'aucun avis n'est publié) et « Cas concrets » (anciens cas ou hub 2027).
 * - ⚠️ Pas de ligne « Page mise à jour le … » : aucune constante de fraîcheur À L'ÉCHELLE DU SITE.
 * - 🔑 F0 : aucun titre `h1`-`h6` (des paragraphes ; chaque liste est nommée par `aria-labelledby`).
 * - 🔑 `data-chrome="pied-public"` : sentinelle lue par le layout admin pour masquer le pied (console, portail).
 */
export async function FooterV2027() {
  const locale = await getLocale();
  const isFr = locale === "fr";
  const year = new Date().getFullYear();
  // Lien « Avis clients » : présent dès qu'au moins un avis est publié (règle automatique,
  // src/content/preuves-sociales.ts ; compte en cache 5 min).
  const avisEnLigne = await avisPublies();
  const opts = {
    isFr,
    avis: avisEnLigne,
    cas: CAS_CONCRETS_AFFICHES || casConcretsAllumes(),
    catalogue: catalogueOuvert(),
  };
  const l = (x: LienNav) => libelle(x, isFr);

  const classeAppel = classeEvenementAppel("pied");
  // Les liens sous interrupteur éteint sont retirés ICI : le composant de groupe ne reçoit que du rendu.
  const groupes = GROUPES_PIED.map((g) => ({ ...g, liens: filtrer(g.liens, opts) }));

  return (
    <footer
      data-chrome="pied-public"
      aria-label={isFr ? "Pied de page" : "Footer"}
      className="pd-pied pd-theme-mocha"
    >
      <FeuilleNav2027 />
      <SpritePied />

      {/* Carte d'appel : le seul bouton plein du pied. Un seul libellé, une seule adresse. */}
      <div className="pd-appel">
        <div className="pd-appel-txt">
          <span className="pd-appel-k">
            {isFr ? "Gratuit · sans engagement" : "Free · no commitment"}
          </span>
          <p className="pd-appel-t">
            {isFr ? (
              <>
                Quelle tâche pourrait se faire <span className="pd-mot">sans vous</span>
                {"\u202f"}?
              </>
            ) : (
              <>
                Which task could be done <span className="pd-mot">without you</span>?
              </>
            )}
          </p>
          <p className="pd-appel-s">
            <span className="pd-s-long">
              {isFr ? "Un échange en visio ou par téléphone" : "A conversation by video or phone"}
            </span>
            <span className="pd-s-court">
              {isFr
                ? "En visio ou par téléphone · sans engagement"
                : "By video or phone · no commitment"}
            </span>
          </p>
        </div>
        <div className="pd-appel-act">
          <Link
            href={ECRIRE_PIED.href as never}
            prefetch={false}
            data-cta="footer-secondary"
            className="pd-lien-fort"
          >
            {l(ECRIRE_PIED)}
          </Link>
          <Link
            href={RDV.href as never}
            prefetch={false}
            data-cta="footer-primary"
            className={`${classeAppel} pd-btn`}
          >
            {l(RDV)}
          </Link>
        </div>
      </div>

      <div className="pd-corps">
        <div className="pd-ident">
          <Link
            href={ROUTES.home}
            prefetch={false}
            aria-label={isFr ? `${NOM_MARQUE}, retour à l’accueil` : `${NOM_MARQUE}, back to home`}
            className="pd-logo-lien"
          >
            <Image
              src={SRC_LOGO}
              alt=""
              aria-hidden="true"
              width={104}
              height={44}
              unoptimized
              loading="lazy"
              className="pd-logo"
            />
          </Link>
          <p className="pd-baseline">{isFr ? SLOGAN_AXION_LONG : SLOGAN_AXION_LONG_EN}</p>
          <p className="pd-regions">
            {isFr ? LIGNE_INFO_AXION_AMORCE : LIGNE_INFO_AXION_EN_AMORCE}
            <Link href={REGIONS.href as never} prefetch={false} className="pd-fort">
              {l(REGIONS)}
            </Link>
          </p>
          <p className="pd-coord">
            <a href={`mailto:${EMAIL_CONTACT}`}>
              <span className="pd-ico-t" aria-hidden="true">
                <Ico n="mail" zone="pd" />
              </span>
              {EMAIL_CONTACT}
            </a>
          </p>
          <p className="pd-coord">
            <Link href={AIDE.href as never} prefetch={false}>
              <span className="pd-ico-t" aria-hidden="true">
                <Ico n="help" zone="pd" />
              </span>
              {l(AIDE)}
            </Link>
          </p>
          <ul className="pd-reseaux" aria-label={isFr ? "Réseaux sociaux" : "Social networks"}>
            <li>
              <a
                className="pd-pastille"
                href={LINKEDIN_URL}
                target="_blank"
                rel="me noopener noreferrer external"
                aria-label={
                  isFr
                    ? `LinkedIn d’${NOM_MARQUE} (nouvel onglet)`
                    : `${NOM_MARQUE} on LinkedIn (new tab)`
                }
              >
                <Ico n="in" zone="pd" />
              </a>
            </li>
            <li>
              <a
                className="pd-pastille"
                href={FACEBOOK_URL}
                target="_blank"
                rel="me noopener noreferrer external"
                aria-label={
                  isFr
                    ? `Facebook d’${NOM_MARQUE} (nouvel onglet)`
                    : `${NOM_MARQUE} on Facebook (new tab)`
                }
              >
                <Ico n="fb" zone="pd" />
              </a>
            </li>
          </ul>
          {/* « Haut de la page » sans script : l'ancre `#top` (début du document) ramène en haut. */}
          <a className="pd-haut" href="#top" aria-label={isFr ? "Haut de la page" : "Back to top"}>
            <Ico n="up" zone="pd" />
          </a>
        </div>

        <nav aria-label={isFr ? "Liens du pied de page" : "Footer links"} className="pd-groupes">
          <div className="pd-col-pile">
            <Groupe g={groupes[0]!} isFr={isFr} index={0} />
            {/* « Pour qui » : pages en français seulement, donc aucun groupe vide en anglais. */}
            {groupes[4]!.liens.length > 0 && <Groupe g={groupes[4]!} isFr={isFr} index={4} />}
          </div>
          <Groupe g={groupes[1]!} isFr={isFr} index={1} />
          <div className="pd-col-pile">
            <Groupe g={groupes[2]!} isFr={isFr} index={2} />
            <Groupe g={groupes[3]!} isFr={isFr} index={3} />
          </div>
        </nav>
      </div>

      <div className="pd-bas">
        <ul className="pd-legal" aria-label={isFr ? "Informations légales" : "Legal information"}>
          {LEGAL.map((x) => (
            <li key={x.id}>
              {x.id === "cookies" ? (
                <BoutonCookies
                  libelle={l(x)}
                  aria={
                    isFr ? "Cookies : choisir mes préférences" : "Cookies: choose my preferences"
                  }
                  repli={`/${locale}${x.href}`}
                />
              ) : // Page « à créer » (Plan du site) : tant qu'elle n'existe pas, lien brut vers le repli (le plan
              // XML, hors routage localisé : aucun préfixe de langue).
              x.repli ? (
                <a href={x.repli} data-repli-de={x.href}>
                  {l(x)}
                </a>
              ) : (
                <Link href={x.href as never} prefetch={false}>
                  {l(x)}
                </Link>
              )}
            </li>
          ))}
        </ul>
        <div className="pd-mentions">
          {/* Déclaration d'activité : numéro et phrase obligatoire SOUDÉS (art. L.6352-12 C. trav.).
              Français seulement, comme la phrase légale. */}
          {isFr ? (
            <p>{`Enregistré sous le numéro ${NDA_NUMERO}. ${MENTION_NON_AGREMENT}`}</p>
          ) : null}
          <p>
            {isFr
              ? "Prix hors taxes. Prestations réservées aux professionnels. "
              : "Prices exclude VAT. Services for professionals only. "}
            <span className="pd-copy">{`© ${year} ${BRAND.legalName}${isFr ? ", entreprise française" : ""}`}</span>
          </p>
        </div>
      </div>
    </footer>
  );
}

const FORMES = ["f0", "f1", "f2", "f3", "f4"] as const;

function Groupe({ g, isFr, index }: { g: GroupePied; isFr: boolean; index: number }) {
  const titreId = useId();
  const liens = g.liens;
  return (
    <div className="pd-grp">
      {/* F0 : un `<p>`, et non un titre — le pied n'injecte aucun h1-h6 dans les pages. Chaque liste est
          nommée par son intitulé visible (`aria-labelledby`). */}
      <p className="pd-grp-t" id={titreId}>
        <span className={`pd-tuile pd-t${index}`} aria-hidden="true">
          <span className={`pd-forme pd-${FORMES[index]}`} />
        </span>
        {isFr ? g.fr : g.en}
      </p>
      <ul aria-labelledby={titreId}>
        {liens.map((x) => (
          <li key={x.id} className={x.long ? "pd-long" : undefined}>
            <LienPied x={x} isFr={isFr} />
          </li>
        ))}
      </ul>
    </div>
  );
}

function LienPied({ x, isFr }: { x: LienNav; isFr: boolean }) {
  const texte = libelle(x, isFr);
  const aria = libelleAccessible(x, isFr);
  // Nom de marque insécable : « Axion-IA.com » ne se coupe jamais au trait d'union.
  const contenu =
    x.id === "apporteur" ? (
      isFr ? (
        <span>
          Devenir collaborateur <span className="pd-nw">{NOM_MARQUE}</span>
        </span>
      ) : (
        texte
      )
    ) : x.id === "aiact" ? (
      texte.replace("(article 4)", "(article 4)")
    ) : x.id === "allres" ? (
      <>
        {texte} <Ico n="arrow" zone="pd" />
      </>
    ) : (
      texte
    );
  const classe = x.id === "allres" ? "pd-porte" : undefined;

  // `/apporteur/*` est HORS du routage localisé : `next/link` brut, jamais de préfixe de langue.
  if (x.horsRoutage) {
    return (
      <NextLink
        href={x.href}
        prefetch={false}
        rel={x.nofollow ? "nofollow" : undefined}
        aria-label={aria}
        className={classe}
      >
        {contenu}
      </NextLink>
    );
  }
  // 🔴 `prefetch={false}` — POSÉ LE 2026-09-24, SUR MESURE : le HTML de `/fr` répète les mêmes URL (menu, pied,
  // corps) et chaque occurrence déclenchait son propre préchargement RSC. Un lien de pied est le moins
  // probable des clics suivants.
  return (
    <Link
      href={x.href as never}
      prefetch={false}
      rel={x.nofollow ? "nofollow" : undefined}
      aria-label={aria}
      className={classe}
    >
      {contenu}
    </Link>
  );
}
