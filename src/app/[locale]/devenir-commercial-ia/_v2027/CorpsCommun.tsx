/**
 * Landing « Devenir collaborateur : apporteur d'affaires » v2027, corps SERVEUR : aucun JavaScript client (aucun
 * « use client » ici ni en dessous). Rendu seulement si `pageNouvelle("landing-apporteurs", locale)` (aperçu admin, ou
 * clé à « nouvelle »), après le choix `PageRejoindre` de `page.tsx` (zone équipe, lecture seule).
 * Aucun prix tapé : commission lue de `pricing.ts` ; aucun montant de prime (ils changent chaque mois).
 * Captures : seulement les vraies (`captures-2027.ts`), jamais d'image provisoire.
 * CSS : `public/refonte/pages/landing-apporteurs.css` (fichier statique, sous `.p27`).
 *
 * Corps COMMUN à la page principale (`Corps.tsx`) et aux pages annexes (`PageAnnexe.tsx`). Le fil d'Ariane et les
 * données structurées sont REÇUS (`fil`, `donnees`), jamais importés ici : `FilAriane`, `JsonLd` et `Faq` mènent à
 * `next/script`, un module client que les anciennes pages annexes n'atteignent pas. L'importer ici le ferait entrer
 * dans leurs routes et redécouper les lots JavaScript partagés des pages publiques (+16 kB mesurés le 22/12/2026).
 */
import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";

import { CadrePage2027 } from "@/components/pages-2027/socle/CadrePage2027";
import { FaqListe } from "@/components/pages-2027/socle/FaqListe";
import { FeuillePage2027 } from "@/components/pages-2027/socle/FeuillePages2027";
import { Section } from "@/components/pages-2027/socle/Section";
import { Titre } from "@/components/pages-2027/socle/Titre";

import { liensCommission, liensComprendre } from "@/features/pages-apporteurs/liens-entree";

import { CAPTURES, type CaptureEcran } from "./captures-2027";
import {
  CLE_PAGE,
  COMMISSION,
  COMMISSION_VISIBLE,
  FAQ,
  LIENS,
  LIBELLE_BOUTON,
  QUI_EST,
  RESERVATION,
  STATUT_PIED,
  TAUX_MISE_EN_SERVICE,
  TEXTES_PRINCIPAUX,
  type QuestionApporteur,
  type TextesCorpsApporteurs,
} from "./contenu-2027";
import {
  ICONE_MISE_EN_SERVICE,
  ICONES_COMMENCER,
  IllustrationHero,
  SCENES_ETAPES,
  SCENES_PROFILS,
  SCENES_UN_OU_DIX,
} from "./visuels";

/** Emplacement d'un bouton de réservation dans la page. */
export type Place = "haut" | "bas" | "mobile";

/**
 * Ce qui distingue la page principale d'une page ANNEXE (`/apporteur-affaires`,
 * `/apporteur-affaires-independant-formation-ia-entreprise` : même landing, servie en `noindex`).
 */
export interface ReglagesCorpsApporteurs {
  /** Valeur de `?depuis=` de chaque bouton (une annexe garde les valeurs de mesure de l'ancienne page). */
  depuis: Readonly<Record<Place, string>>;
  /** Données structurées de la page : la principale seulement (une annexe n'en émet pas). */
  donnees?: ReactNode;
  /** Textes affichés ; absents : ceux de la page principale. */
  textes?: TextesCorpsApporteurs;
  /** Questions affichées ; absentes : celles de la page principale. */
  questions?: ReadonlyArray<QuestionApporteur>;
  /** Fil d'Ariane : la principale seulement. */
  fil?: ReactNode;
  /** Bloc « Qui est Axion-IA.com » au pied : la principale seulement (pas de texte en double). */
  identite?: boolean;
  /** Bloc « Challenges du mois », après les primes : `/apporteur-affaires` seulement. */
  challenges?: ReactNode;
}

/** Libellé du bouton coupé avant son dernier mot (« Axion-IA.com »), pour le garder d'un seul tenant à l'écran. */
const COUPE_LIBELLE = LIBELLE_BOUTON.lastIndexOf(" ") + 1;
const LIBELLE_DEBUT = LIBELLE_BOUTON.slice(0, COUPE_LIBELLE);
const LIBELLE_MARQUE = LIBELLE_BOUTON.slice(COUPE_LIBELLE);

/** Bouton vers la réservation d'un échange apporteur (`?depuis=` = emplacement du clic, forme acceptée par `lireDepuis`). */
function BoutonDevenir({
  place,
  depuis,
  clair = false,
}: {
  place: Place;
  depuis: Readonly<Record<Place, string>>;
  clair?: boolean;
}) {
  return (
    <Link
      className={["p27-btn", clair ? "lap-btn--clair" : "", place === "haut" ? "lap-btn-haut" : ""]
        .filter(Boolean)
        .join(" ")}
      href={`${RESERVATION}?depuis=${depuis[place]}`}
      prefetch={false}
    >
      {/* Un seul enfant (le bouton est un flex), et le nom de la marque ne se coupe jamais après son trait d'union. */}
      <span className="lap-lib">
        {LIBELLE_DEBUT}
        <span className="lap-nb">{LIBELLE_MARQUE}</span>
      </span>
    </Link>
  );
}

/** Les écrans du nouvel espace : [téléphone, ordinateur, montre un montant]. */
const ECRANS_ESPACE = [
  ["espaceTel", "espaceBureau", true],
  ["suiviTel", "suiviBureau", false],
  ["commissionsTel", "commissionsBureau", true],
  ["supportsTel", "supportsBureau", false],
] as const;

/** Une vraie capture, cadre dessiné en CSS autour ; rien si la capture n'est pas encore prise. */
function Ecran({
  capture,
  type,
  legende,
}: {
  capture: CaptureEcran | null;
  type: "tel" | "pc";
  legende: string;
}) {
  if (!capture) return null;
  return (
    <figure className={`lap-fig lap-fig--${type}`}>
      <div className={`lap-cadre lap-cadre--${type}`}>
        <Image
          src={capture.src}
          width={capture.largeur}
          height={capture.hauteur}
          alt={capture.alt}
          loading="lazy"
          sizes={type === "tel" ? "300px" : "(min-width: 1024px) 60vw, 100vw"}
        />
      </div>
      <figcaption>{capture.legende ?? legende}</figcaption>
    </figure>
  );
}

function Duo({
  tel,
  pc,
  legende,
  inverse = false,
}: {
  tel: CaptureEcran | null;
  pc: CaptureEcran | null;
  legende: string;
  inverse?: boolean;
}): ReactNode {
  if (!tel && !pc) return null;
  return (
    <div className={["lap-duo", inverse ? "lap-duo--inv" : ""].filter(Boolean).join(" ")}>
      <Ecran capture={tel} type="tel" legende={legende} />
      <Ecran capture={pc} type="pc" legende={legende} />
    </div>
  );
}

export function CorpsCommunApporteurs2027({
  depuis,
  donnees = null,
  questions = FAQ,
  fil = null,
  identite = false,
  challenges = null,
  textes = TEXTES_PRINCIPAUX,
}: ReglagesCorpsApporteurs) {
  const {
    hero,
    unOuDix,
    primes,
    profils,
    comment,
    pageWeb,
    espace,
    commissions,
    commencer,
    appelFinal,
  } = textes;
  return (
    <CadrePage2027 cle={CLE_PAGE}>
      <FeuillePage2027 cle={CLE_PAGE} />
      {donnees}

      {/* 1. Premier écran : le montant, en grand */}
      <section className="lap-hero" aria-labelledby="lap-h1">
        <div className="p27-in">
          {fil}
          <div className="lap-hero-g">
            <div className="lap-hero-t">
              <p className="lap-kick">{textes.surtitre}</p>
              <Titre niveau={1} id="lap-h1" texte={textes.h1} />
              {COMMISSION_VISIBLE ? (
                <p className="lap-gros" role="img" aria-label={`${COMMISSION} ${textes.montantLu}`}>
                  <b aria-hidden="true">{COMMISSION}</b>
                  <small aria-hidden="true"> HT</small>
                </p>
              ) : null}
              <p className="lap-lead" data-en-bref>
                <span className="lap-m">{COMMISSION_VISIBLE ? hero.court : hero.sansMontant}</span>
                <span className="lap-d">{COMMISSION_VISIBLE ? hero.long : hero.sansMontant}</span>
              </p>
              <p className="lap-prudence">{hero.prudence}</p>
              <div className="lap-actions">
                <BoutonDevenir place="haut" depuis={depuis} />
                <a className="p27-btn p27-btn--contour lap-d" href="#comment">
                  {hero.secondaire}
                </a>
              </div>
            </div>
            <figure className="lap-hero-fig">
              <IllustrationHero />
            </figure>
          </div>
        </div>
      </section>

      {/* 2. Une ou dix Journées IA payées : la condition est DANS chaque carte (exception charte : B3 à deux chiffres,
          plus un taux posé à part) */}
      <Section fond="sable" id="un-ou-dix" etiquette="lap-t-un-ou-dix">
        <Titre niveau={2} id="lap-t-un-ou-dix" texte={unOuDix.titre} />
        <div className="lap-ud">
          {unOuDix.cartes.map((c) => (
            <article key={c.id} className={`lap-ud-c lap-ud-c--${c.id}`} data-carte={c.id}>
              {SCENES_UN_OU_DIX[c.id]}
              <h3>{c.titre}</h3>
              {c.montant ? (
                <p className="lap-ud-n">
                  {c.montant}
                  <small> HT</small>
                </p>
              ) : null}
              <p className="lap-ud-cond">{c.condition}</p>
              <p className="lap-ud-mention">{c.mention}</p>
            </article>
          ))}
          {TAUX_MISE_EN_SERVICE ? (
            <aside className="lap-ud-c lap-ud-c--part" data-carte="mise-en-service">
              {ICONE_MISE_EN_SERVICE}
              <h3>{unOuDix.miseEnService.titre}</h3>
              <p className="lap-ud-n">{TAUX_MISE_EN_SERVICE}</p>
              <p className="lap-ud-cond">{unOuDix.miseEnService.condition}</p>
              <p className="lap-ud-mention">{unOuDix.cartes[0]!.mention}</p>
            </aside>
          ) : null}
        </div>
        <p className="lap-detail">{unOuDix.regle}</p>
        <p className="lap-rythme">
          {unOuDix.rythme.avant}
          <b>{unOuDix.rythme.fort}</b>
          {unOuDix.rythme.apres}
        </p>
      </Section>

      {/* 3. Les primes et les challenges : cette section n'écrit ni montant ni palier. Les seuls montants viennent du
          challenge publié, par `challenges` (`/apporteur-affaires`), juste en dessous. */}
      <Section fond="safran" id="primes" etiquette="lap-t-primes">
        <Titre niveau={2} id="lap-t-primes" texte={primes.titre} />
        <p className="lap-lead2">
          <span className="lap-m">{primes.court}</span>
          <span className="lap-d">{primes.long}</span>
        </p>
        <ul className="lap-cartes">
          {primes.cartes.map((c) => (
            <li key={c.id} className={`lap-carte lap-carte--${c.id}`}>
              <h3>{c.titre}</h3>
              <p className="lap-n">{c.gros}</p>
              <p className="lap-ct">{c.texte}</p>
            </li>
          ))}
        </ul>
        <p className="lap-regle">
          <svg className="lap-coche" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
            <circle cx="12" cy="12" r="9" />
            <path d="M8 12.5l3 3 5-6" />
          </svg>
          {primes.regle}
        </p>
        <p className="lap-detail">{primes.detail}</p>
        <Duo tel={CAPTURES.primesTel} pc={CAPTURES.primesBureau} legende={primes.legende} inverse />
      </Section>

      {challenges}

      {/* 4. Trois profils */}
      <Section id="profils" etiquette="lap-t-profils">
        <Titre niveau={2} id="lap-t-profils" texte={profils.titre} />
        <ul className="lap-cartes lap-profils">
          {profils.cartes.map((c, i) => (
            <li key={c.titre} className="lap-carte">
              {SCENES_PROFILS[i]}
              <h3>{c.titre}</h3>
              <p className="lap-ct">{c.texte}</p>
            </li>
          ))}
        </ul>
        {liensComprendre()
          .filter((l) => l.href.endsWith(`/${profils.guide}`))
          .map((l) => (
            <p key={l.href} className="lap-lien">
              <Link href={l.href} prefetch={false}>
                {profils.lien}
              </Link>
            </p>
          ))}
      </Section>

      {/* 5. Comment ça marche */}
      <Section fond="mocha" id="comment" etiquette="lap-t-comment">
        <Titre niveau={2} id="lap-t-comment" texte={comment.titre} />
        <ol className="lap-etapes">
          {comment.etapes.map((e, i) => (
            <li key={e.titre}>
              {SCENES_ETAPES[i]}
              <span className="lap-num" aria-hidden="true">
                {i + 1}
              </span>
              <div>
                <h3>{e.titre}</h3>
                <p className="lap-d">{e.texte}</p>
              </div>
            </li>
          ))}
        </ol>
      </Section>

      {/* 6. Votre page web */}
      <Section fond="peche" id="page-web" etiquette="lap-t-page">
        <Titre niveau={2} id="lap-t-page" texte={pageWeb.titre} />
        <p className="lap-lead2">
          <span className="lap-m">{pageWeb.court}</span>
          <span className="lap-d">{pageWeb.long}</span>
        </p>
        <Duo tel={CAPTURES.pageTel} pc={CAPTURES.pageBureau} legende={pageWeb.legende} />
      </Section>

      {/* 7. Votre espace */}
      <Section fond="sable" id="espace" etiquette="lap-t-espace">
        <Titre niveau={2} id="lap-t-espace" texte={espace.titre} />
        <p className="lap-lead2">
          <span className="lap-m">{espace.court}</span>
          <span className="lap-d">{espace.long}</span>
        </p>
        {ECRANS_ESPACE.map(([tel, pc, montreUnMontant]) =>
          // Un écran qui montre un virement d'exemple suit l'interrupteur de la commission.
          montreUnMontant && !COMMISSION_VISIBLE ? null : (
            <Duo key={tel} tel={CAPTURES[tel]} pc={CAPTURES[pc]} legende={espace.legende} />
          ),
        )}
      </Section>

      {/* 8. La commission (montant public seulement si l'interrupteur R7 le permet) */}
      <Section fond="brique" id="commission" etiquette="lap-t-commission">
        <Titre niveau={2} id="lap-t-commission" texte={commissions.titre} />
        {COMMISSION_VISIBLE ? (
          <p className="lap-com">
            <b>{COMMISSION}</b>
            <span> HT {commissions.libelle}</span>
          </p>
        ) : null}
        <p className="lap-detail">{commissions.regle}</p>
        <p className="lap-lien">
          <Link href={LIENS.journee.href} prefetch={false}>
            {LIENS.journee.libelle}
          </Link>
        </p>
        {liensCommission().map((l) => (
          <p key={l.href} className="lap-lien">
            <Link href={l.href} prefetch={false}>
              {l.libelle}
            </Link>
          </p>
        ))}
      </Section>

      {/* 9. Pour commencer, questions */}
      <Section id="commencer" etiquette="lap-t-commencer">
        <Titre niveau={2} id="lap-t-commencer" texte={commencer.titre} />
        <ul className="lap-trois">
          {commencer.items.map((t, i) => (
            <li key={t}>
              {ICONES_COMMENCER[i]}
              <b>{t}</b>
            </li>
          ))}
        </ul>
        <p className="lap-detail lap-detail--sombre">{commencer.statut}</p>
        <div className="lap-faq">
          <h3 className="lap-faq-t">{textes.faqTitre}</h3>
          <FaqListe id="faq-apporteurs" questions={questions} />
        </div>
        {liensComprendre().map((l) => (
          <p key={l.href} className="lap-lien">
            <Link href={l.href} prefetch={false}>
              {l.libelle}
            </Link>
          </p>
        ))}
      </Section>

      {/* 10. Appel final */}
      <Section fond="mocha" id="devenir" etiquette="lap-t-fin">
        <div className="lap-final">
          <Titre niveau={2} id="lap-t-fin" texte={appelFinal.titre} />
          <BoutonDevenir place="bas" depuis={depuis} clair />
          <p className="lap-lien">
            <Link href={LIENS.dossier.href} prefetch={false}>
              {LIENS.dossier.libelle}
            </Link>
          </p>
          {identite ? (
            <>
              <h3>{QUI_EST.titre}</h3>
              <p className="lap-src">{QUI_EST.texte}</p>
              <p className="lap-lien">
                <Link href={QUI_EST.lien.href} prefetch={false}>
                  {QUI_EST.lien.libelle}
                </Link>
              </p>
            </>
          ) : null}
          <p className="lap-src">
            {STATUT_PIED} Page mise à jour le{" "}
            <time dateTime={textes.dateMajIso}>{textes.dateMajLisible}</time>.
          </p>
        </div>
      </Section>

      {/* Barre collante, téléphone seulement : CSS pur (sticky), aucun JavaScript */}
      <div className="lap-barre">
        <BoutonDevenir place="mobile" depuis={depuis} />
      </div>
    </CadrePage2027>
  );
}
