/**
 * Sections du hub fidèle à la maquette validée (gabarit/final/maquette-hub.html, décision de Will du 08/12/2026) :
 * héros, personnes, direction, prestations, rejoindre, questions, transparence. Utilisées par le hub principal ET
 * par les hubs par type (seules les données changent). Composants serveur, aucun JavaScript.
 */
import type { ReactNode } from "react";
import Image from "next/image";
import { Link } from "@/i18n/navigation";
import type { Categorie, FichePublique } from "@/lib/equipe";
import { intertitreCategorie, motCompteurCollaborateurs } from "@/lib/equipe/accords-hub";
import { CATEGORIES } from "@/lib/equipe/categories";
import type { Accord } from "@/lib/equipe/types";
import { FOUNDER } from "@/lib/brand";
import { COORDONNEES_PUBLIQUES } from "@/lib/identite-legale-ssot";
import { WILLIAMS_PHOTO } from "@/lib/seo/williams-person";
import { WILLIAMS_PARCOURS } from "@/content/equipe/williams";
import { PICTOS_PRESTATIONS_HUB, PRESTATIONS_HUB } from "./prestations-hub";
import { PHRASE_CONFIANCE_DIRIGEANT } from "../BlocQuiDirige";
import { altPortrait } from "@/lib/equipe/reponse-courte";
import { libelleRole, paletteCarte } from "../libelle-role";
import { TravailEquipe } from "../TravailEquipe";
import { Fleche, Marque, Picto, ROLE_DE, Visage, decouperTitre } from "./roles";
import {
  HUB_STICKER_REJOINDRE,
  HUB_TYPE_APPEL_BOUTON,
  HUB_TYPE_CARTE_BOUTON,
  HUB_TYPE_ETAPES,
  HUB_TYPE_PERSONNE_PRES,
} from "@/content/equipe/hub-type";

/** Adresse déjà préfixée de la langue : `/fr`, `/fr/…`, `/fr?…`, `/fr#…` (mais pas `/frais`). */
const PREFIXE_LANGUE = /^\/fr(?:\/|\?|#|$)/;

/**
 * Lien du hub : une adresse déjà préfixée de la langue (`/fr/…`) passe par une balise `<a>` ; le `Link` de
 * next-intl ajouterait la langue une seconde fois (`/fr/fr/…`, 404).
 */
function LienHub({
  href,
  className,
  children,
}: {
  href: string;
  className?: string;
  children: ReactNode;
}) {
  if (PREFIXE_LANGUE.test(href)) {
    return (
      <a className={className} href={href}>
        {children}
      </a>
    );
  }
  return (
    <Link className={className} href={href as never}>
      {children}
    </Link>
  );
}

const DATE_LISIBLE = new Intl.DateTimeFormat("fr-FR", {
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});

/** « Axion-IA.com » ne se coupe jamais en fin de ligne (le texte reste celui du code). */
function sansCoupure(texte: string): ReactNode {
  return texte.split(/(Axion-IA\.com)/).map((t, i) =>
    t === "Axion-IA.com" ? (
      <span key={i} className="nb">
        {t}
      </span>
    ) : (
      t
    ),
  );
}

function Accent({
  titre,
  mot,
  souligne = false,
}: {
  titre: string;
  mot: string;
  souligne?: boolean;
}) {
  const d = decouperTitre(titre, mot);
  if (!d) return <>{titre}</>;
  return (
    <>
      {d[0]}
      <span className={souligne ? "accent sou" : "accent"}>{d[1]}</span>
      {d[2]}
    </>
  );
}

/* ───────────── 1. Héros ───────────── */

export function HeroHub({
  ariane,
  idTitre = "titre-page",
  titre,
  motAccent,
  reponse,
  majIso,
  nbCollaborateurs,
  accordsCollaborateurs,
  nbVilles,
  carteDispo,
  carteHref = "#carte",
  appelHref,
  appelPlausible,
  libelleAppel = HUB_TYPE_APPEL_BOUTON,
  libelleCarte = HUB_TYPE_CARTE_BOUTON,
  cacherPrestations = false,
}: {
  ariane: ReactNode;
  idTitre?: string;
  titre: string;
  motAccent: string;
  reponse: string | null;
  majIso: string | null;
  nbCollaborateurs: number;
  /** E4 : accords des personnes comptées ; absent = « collaborateur(s) » comme avant. */
  accordsCollaborateurs?: ReadonlyArray<Accord>;
  nbVilles: number;
  carteDispo: boolean;
  carteHref?: string;
  appelHref: string;
  appelPlausible?: string;
  libelleAppel?: string;
  libelleCarte?: string;
  cacherPrestations?: boolean;
}) {
  const d = decouperTitre(titre, motAccent);
  const maj = majIso ? new Date(`${majIso}T00:00:00Z`) : null;
  const classeAppel = `btn btn-s ${appelPlausible ?? ""}`.trim();
  return (
    <section className="hero" aria-labelledby={idTitre}>
      <div className="w">
        <div className="ariane">{ariane}</div>
        <div className="hg">
          <div className="htxt">
            <h1 id={idTitre}>
              {d ? (
                <>
                  <span className="l">
                    {d[0]}
                    <span className="accent sou">{d[1]}</span>
                  </span>{" "}
                  <span className="l">{sansCoupure(d[2].trim())}</span>
                </>
              ) : (
                <span className="l">{titre}</span>
              )}
            </h1>
            {reponse ? (
              <p className="reponse" data-answer data-hub-reponse>
                {reponse}
              </p>
            ) : null}
            <div className="btns">
              {carteDispo ? (
                <a className="btn btn-p" href={carteHref}>
                  {libelleCarte} <Fleche />
                </a>
              ) : null}
              {PREFIXE_LANGUE.test(appelHref) ? (
                <a className={classeAppel} href={appelHref}>
                  {libelleAppel}
                </a>
              ) : (
                <Link href={appelHref as never} className={classeAppel}>
                  {libelleAppel}
                </Link>
              )}
            </div>
            {cacherPrestations ? null : (
              <ul className="achat achat-bas" aria-label="Ce que fait Axion-IA.com">
                {PRESTATIONS_HUB.map((p) => (
                  <li key={p.id}>
                    <Link href={p.href as never}>
                      <Picto id={PICTOS_PRESTATIONS_HUB[p.id]} />
                      {p.pilule}
                    </Link>
                  </li>
                ))}
              </ul>
            )}
            {maj ? (
              <p className="maj" data-hub-maj>
                Mis à jour le <time dateTime={majIso ?? undefined}>{DATE_LISIBLE.format(maj)}</time>
              </p>
            ) : null}
          </div>
          <div className="hvis dk">
            <div className="mosa">
              <span className="soleil2" aria-hidden="true" />
              {(
                [
                  ["ar-f a1", "f2"],
                  ["ar-m a2", "m1"],
                  ["ar-s a3", "f3"],
                  ["ar-t a4", "m2"],
                ] as const
              ).map(([c, s]) => (
                <div key={c} className={`ar ${c}`} aria-hidden="true">
                  <svg
                    className="sil"
                    viewBox="0 0 200 250"
                    preserveAspectRatio="xMidYMax slice"
                    aria-hidden="true"
                    focusable="false"
                  >
                    <use href={`#hm-${s}`} />
                  </svg>
                </div>
              ))}
              {(
                [
                  ["fm1", "spec"],
                  ["fm2", "dev"],
                  ["fm3", "rel"],
                  ["fm4", "part"],
                ] as const
              ).map(([c, r]) => (
                <span key={c} className={`fm ${c}`} aria-hidden="true">
                  <svg viewBox="0 0 24 24">
                    <use href={`#hm-m-${r}`} />
                  </svg>
                </span>
              ))}
              {nbCollaborateurs > 0 ? (
                <p className="stk" data-hub-compte>
                  <span>
                    <b>{nbCollaborateurs}</b>
                    {accordsCollaborateurs && accordsCollaborateurs.length === nbCollaborateurs
                      ? motCompteurCollaborateurs(accordsCollaborateurs)
                      : `collaborateur${nbCollaborateurs > 1 ? "s" : ""}`}
                    {nbVilles > 0 ? (
                      <>
                        <br />· {nbVilles}&nbsp;ville{nbVilles > 1 ? "s" : ""}
                      </>
                    ) : null}
                  </span>
                </p>
              ) : null}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

/* ───────────── 2 bis. Carte : enveloppe sombre ───────────── */

export function SectionCarte({
  idSection = "carte",
  idTitre = "t-carte",
  titre,
  motAccent,
  children,
}: {
  idSection?: string;
  idTitre?: string;
  titre: string;
  motAccent: string;
  children: ReactNode;
}) {
  return (
    <section className="carte-sec" id={idSection} aria-labelledby={idTitre}>
      <div className="w">
        <div className="ch">
          <h2 id={idTitre}>
            <Accent titre={titre} mot={motAccent} souligne />
          </h2>
          <p>Survolez ou touchez un point pour rencontrer la personne.</p>
        </div>
        {children}
      </div>
    </section>
  );
}

/* ───────────── 3. Personnes ───────────── */

/**
 * Carte d'une personne. Contrat sur `href` : l'adresse de la fiche arrive **complète**, langue comprise
 * (`/fr/equipe/<slug>`), et est rendue telle quelle dans une balise `<a>`. Aucun `Link` de next-intl ici : il
 * ajouterait la langue une seconde fois (`/fr/fr/…`, 404). Testé dans `carte-personne-lien.spec.tsx`.
 */
export function CartePersonne({
  fiche,
  href,
  rang = 0,
  niveauTitre = "h4",
}: {
  fiche: FichePublique;
  href: string;
  rang?: number;
  niveauTitre?: "h2" | "h3" | "h4";
}) {
  const Titre = niveauTitre;
  const palette = paletteCarte(fiche);
  const feminin = palette === "collaboratrice";
  const role = ROLE_DE[fiche.categorie];
  const reseau = fiche.categorie === "apporteur";
  const phrase = fiche.ligneCarte ?? (reseau ? "" : fiche.fonction);
  return (
    <article data-palette={palette} className={`pc ${feminin ? "f" : "m"}`} id={`p-${fiche.slug}`}>
      <div className={`ar ${feminin ? "ar-f" : "ar-m"}`}>
        <Visage
          fiche={fiche}
          rang={rang}
          alt={
            fiche.categorie === "apporteur"
              ? altPortrait(fiche)
              : [fiche.nom, fiche.fonction, fiche.ville].filter(Boolean).join(", ")
          }
        />
      </div>
      <Titre className="pn">{fiche.nom}</Titre>
      {fiche.ville ? (
        <p className="ville">
          <Picto id="ico-pin" />
          {fiche.ville}
        </p>
      ) : null}
      <div className="meta">
        <p className={`rl c-${role}`}>
          <Marque role={role} />
          <span>{libelleRole(fiche)}</span>
        </p>
        {!reseau && palette !== "neutre" ? (
          <span className="etq">{feminin ? "collaboratrice" : "collaborateur"}</span>
        ) : null}
      </div>
      {phrase ? <p className="phr">{phrase}</p> : null}
      <a href={href} className="voir">
        Voir la page de {fiche.nom} <Fleche />
      </a>
    </article>
  );
}

export interface GroupePersonnes {
  categorie: { id: Categorie; libellePluriel: string };
  fiches: ReadonlyArray<FichePublique>;
  /** Adresse du hub du type (l'intertitre devient un lien) ; `null` sans hub indexable. */
  lienHub?: string | null;
  /** Remplace le libellé de la catégorie (hub par type : nom public du type). */
  libelle?: string;
}

export function SectionPersonnes({
  groupes,
  locale = "fr",
  titre = "Les collaborateurs",
  motAccent = "collaborateurs",
  appelHref,
  avecAppelsAuBout = true,
  lienJoindre = { href: "/devenir-commercial-ia", libelle: "Rejoindre l'équipe Axion-IA.com" },
}: {
  groupes: ReadonlyArray<GroupePersonnes>;
  locale?: string;
  titre?: string;
  motAccent?: string;
  appelHref: string;
  avecAppelsAuBout?: boolean;
  /** Lien de la tuile « Vous connaissez des dirigeants… » (le hub principal garde son libellé complet). */
  lienJoindre?: { href: string; libelle: string };
}) {
  const visibles = groupes
    .map((g) => ({ ...g, fiches: g.fiches.filter((f) => !f.estDirigeantPrincipal) }))
    .filter((g) => g.fiches.length > 0);
  if (visibles.length === 0) return null;
  const idxJoin = visibles.findIndex((g) => g.categorie.id === "apporteur");
  const debuts = visibles.map((_, i) =>
    visibles.slice(0, i).reduce((n, g) => n + g.fiches.length, 0),
  );
  const joindre = (
    <aside className="pc-join" key="join">
      <p className="ct">
        Vous connaissez des dirigeants de TPE, PME, ETI, associations ou fédérations ?
      </p>
      <LienHub className="btn" href={lienJoindre.href}>
        {lienJoindre.libelle} <Fleche />
      </LienHub>
    </aside>
  );
  return (
    <section className="pers" aria-labelledby="t-pers">
      <div className="w">
        <h2 id="t-pers">
          <Accent titre={titre} mot={motAccent} />
        </h2>
        <div className="pgrid">
          {visibles.flatMap((g, gi) => {
            const role = ROLE_DE[g.categorie.id];
            const nom =
              g.libelle ??
              intertitreCategorie(
                g.categorie.id,
                {
                  singulier: CATEGORIES[g.categorie.id].libelleSingulier,
                  pluriel: g.categorie.libellePluriel,
                },
                g.fiches.map((f) => f.accord),
              );
            const items: ReactNode[] = [
              <div key={`t-${g.categorie.id}`} className={`role-t c-${role}`}>
                <h3>
                  <Marque role={role} />
                  <span>
                    {g.lienHub ? (
                      <a href={g.lienHub} data-lien-hub-type>
                        {nom}
                      </a>
                    ) : (
                      nom
                    )}
                  </span>
                </h3>
                <small>
                  {g.fiches.length}
                  <span className="sr-only"> personne{g.fiches.length > 1 ? "s" : ""}</span>
                </small>
              </div>,
              ...g.fiches.map((f, fi) => {
                const c = (
                  <CartePersonne
                    key={f.slug}
                    fiche={f}
                    href={`/${locale}/equipe/${f.slug}`}
                    rang={(debuts[gi] ?? 0) + fi}
                  />
                );
                return c;
              }),
            ];
            if (
              avecAppelsAuBout &&
              (gi === idxJoin || (idxJoin < 0 && gi === visibles.length - 1))
            ) {
              items.push(joindre);
            }
            return items;
          })}
          {avecAppelsAuBout ? (
            <aside className="pc-call" key="call">
              <p className="ct">{HUB_TYPE_PERSONNE_PRES}</p>
              <a className="btn" href={appelHref}>
                {HUB_TYPE_APPEL_BOUTON} <Fleche />
              </a>
            </aside>
          ) : null}
        </div>
      </div>
    </section>
  );
}

/* ───────────── 4. Direction ───────────── */

/** Ligne neutre du bloc « Qui dirige » du hub (jamais sur les fiches de villes). */
export const LIGNE_SIEGE_HUB = "Siège à Grenoble, interventions partout en France";

export function SectionDirection({ avecSiege = false }: { avecSiege?: boolean } = {}) {
  const [b1, b2] = WILLIAMS_PARCOURS.blocs;
  return (
    <section className="dir" aria-labelledby="t-dir">
      <div className="w dirg">
        <div className="dir-vis">
          <span className="sun" aria-hidden="true" />
          <div className="portrait">
            <Image
              src={WILLIAMS_PHOTO}
              width={720}
              height={720}
              sizes="(min-width: 900px) 440px, 360px"
              alt={`Portrait de ${FOUNDER.fullName}, fondateur et dirigeant d'Axion-IA.com`}
              loading="lazy"
            />
          </div>
          <span className="stk2" aria-hidden="true">
            Fondateur
          </span>
        </div>
        <div className="dir-txt">
          <h2 id="t-dir">
            Qui dirige <span className="accent">Axion-IA.com</span>
          </h2>
          <h3 className="nom">{FOUNDER.fullName}</h3>
          <p className="fonc">{FOUNDER.jobTitleFr}</p>
          <p className="l1">
            {b1.titre} {b2.titre}
          </p>
          <p className="l2">{PHRASE_CONFIANCE_DIRIGEANT}</p>
          {avecSiege ? <p className="siege">{LIGNE_SIEGE_HUB}</p> : null}
          <div className="btns dk">
            <Link
              className="btn btn-p"
              href={{ pathname: "/equipe/[slug]", params: { slug: "williams" } }}
            >
              <Picto id="ico-person" />
              Voir la page de Williams Jullin
            </Link>
            <a className="btn btn-s" href={FOUNDER.linkedin} target="_blank" rel="noopener">
              <Picto id="ico-in" />
              Williams Jullin sur LinkedIn
            </a>
            <a
              className="btn btn-s"
              href={COORDONNEES_PUBLIQUES.linkedinEntreprise}
              target="_blank"
              rel="noopener"
            >
              <Picto id="ico-in" />
              Axion-IA.com sur LinkedIn
            </a>
          </div>
        </div>
      </div>
    </section>
  );
}

/* ───────────── 5. Ce que fait Axion-IA.com + bandeau de méthode ───────────── */

export function SectionPrestations() {
  const [premiere, ...autres] = PRESTATIONS_HUB;
  return (
    <section className="fait" aria-labelledby="t-fait">
      <div className="w">
        <h2 id="t-fait">
          Ce que fait <span className="accent">Axion-IA.com</span>
        </h2>
        <div className="tg">
          {premiere ? (
            <article className="tv">
              <span className="sun" aria-hidden="true" />
              <span className="ico-b">
                <Picto id={PICTOS_PRESTATIONS_HUB[premiere.id]} />
              </span>
              <span className="vd">{premiere.pastille}</span>
              <h3>{premiere.titre}</h3>
              <p>{premiere.texte}</p>
              <Link className="btn" href={premiere.href as never}>
                {premiere.lien} <Fleche />
              </Link>
            </article>
          ) : null}
          {autres.map((p, i) => (
            <article key={p.id} className={`tl tl-${i + 1}`}>
              <span className="ib">
                <Picto id={PICTOS_PRESTATIONS_HUB[p.id]} />
              </span>
              <h3>{p.titre}</h3>
              <p>{p.texte}</p>
              <Link href={p.href as never}>
                {p.lien} <Fleche />
              </Link>
            </article>
          ))}
        </div>
      </div>
      <TravailEquipe />
    </section>
  );
}

/* ───────────── 6. Rejoindre ───────────── */

export function SectionRejoindre({
  titre,
  motAccent,
  texte,
  lien,
  href,
  lienSecondaire,
}: {
  titre: string;
  motAccent: string;
  texte: string;
  lien: string;
  href: string;
  lienSecondaire?: { href: string; libelle: string };
}) {
  return (
    <section className="rej-sec" aria-labelledby="t-rej">
      <div className="w">
        <div className="rej">
          <span className="stk3" aria-hidden="true">
            {HUB_STICKER_REJOINDRE}
          </span>
          <h2 id="t-rej">
            <Accent titre={titre} mot={motAccent} />
          </h2>
          <p>{texte}</p>
          <LienHub className="btn" href={href}>
            {lien} <Fleche />
          </LienHub>
          {lienSecondaire ? (
            <LienHub className="lien-carrieres" href={lienSecondaire.href}>
              {lienSecondaire.libelle}
            </LienHub>
          ) : null}
          <ol className="etapes">
            {HUB_TYPE_ETAPES.map((e, i) => (
              <li key={e}>
                <b>{i + 1}</b>
                <span>{e}</span>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </section>
  );
}

/* ───────────── 7. Questions ───────────── */

export function SectionFaq({
  titre = "Vos questions",
  motAccent = "questions",
  items,
  idSection,
}: {
  titre?: string;
  motAccent?: string;
  items: ReadonlyArray<{ question: string; answer: string }>;
  idSection?: string;
}) {
  if (items.length === 0) return null;
  return (
    <section className="faq-sec" id={idSection} aria-labelledby="t-faq">
      <div className="w faqg">
        <div className="faq-h">
          <h2 id="t-faq">
            <Accent titre={titre} mot={motAccent} />
          </h2>
        </div>
        <div className="faq">
          {items.map((qr, i) => (
            <details key={qr.question} name="faq" open={i === 0}>
              <summary data-faq-q>{qr.question}</summary>
              <p data-faq-a>{qr.answer}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ───────────── 8. Transparence ───────────── */

export function Transparence({
  texte,
  statut,
  children,
}: {
  texte: string;
  statut: string;
  children?: ReactNode;
}) {
  return (
    <aside className="transp">
      <div className="w">
        <p>
          {texte}
          {children}
        </p>
        <p>{statut}</p>
      </div>
    </aside>
  );
}
