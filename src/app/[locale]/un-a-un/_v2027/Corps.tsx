/**
 * Le Coaching IA, corps v2027 : composant SERVEUR, aucun JavaScript client (aucun « use client » ici ni en dessous).
 * Rendu seulement si `pageNouvelle("coaching", locale)` (aperçu admin, ou clé à « nouvelle »).
 *
 * La carte de France est le composant existant du site (`CarteFranceUnique`), alimenté par la source unique
 * `lireCarteCollaborateurs()` : membres publiés seulement, jamais un prénom ni une ville écrits ici.
 * CSS : `public/refonte/pages/coaching.css` (fichier statique, sous `.p27`), lié par `FeuillePage2027`.
 * Au téléphone : cartes qui défilent (scroll-snap, CSS seul), FAQ à trois questions puis « Plus de questions ».
 */
import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";

import { AffichesDeLaPage } from "@/components/affiches/AffichesDeLaPage";
import { CarteFranceUnique } from "@/components/carte-france/CarteFranceUnique";
import { ImageDeLaPage } from "@/components/images-de-page/ImageDeLaPage";
import { BandeauNuit } from "@/components/pages-2027/socle/BandeauNuit";
import { BoutonAppel } from "@/components/pages-2027/socle/BoutonAppel";
import { VillesOffre2027 } from "@/components/pages-2027/maillage/VillesOffre2027";
import { CadrePage2027 } from "@/components/pages-2027/socle/CadrePage2027";
import { FeuillePage2027 } from "@/components/pages-2027/socle/FeuillePages2027";
import { FilAriane } from "@/components/pages-2027/socle/FilAriane";
import { JsonLd } from "@/components/pages-2027/socle/JsonLd";
import { Section } from "@/components/pages-2027/socle/Section";
import { Titre } from "@/components/pages-2027/socle/Titre";
import { getIndexableRegions } from "@/content/regions";
import { lireCarteCollaborateurs } from "@/lib/equipe/carte-source";
import { lireMiniFichesCarte } from "@/lib/equipe/mini-fiche-carte";

import { BarreAppelPouce } from "./BarreAppelPouce";
import {
  APPEL_FINAL,
  CHOIX,
  CLE_PAGE,
  DATE_MAJ_ISO,
  DATE_MAJ_LISIBLE,
  DEROULE,
  EN_BREF,
  FAQ_TITRE,
  FAQ_VISIBLES,
  FAQ_VISIBLES_D_EMBLEE,
  FIL,
  H1,
  LIVRABLES,
  PARTOUT,
  PROFILS,
  REGULIER,
  type QuestionCoaching,
} from "./contenu-2027";
import { ImagesGalerieService } from "@/components/galerie/ImagesGalerieService";
import { fichesGaleriePourService } from "@/server/image-bank/liens-croises";
import { jsonLdCoaching2027 } from "./jsonld-2027";

const BASE = "/refonte/pages/coaching";

function Fleche() {
  return (
    <svg className="cch-fl" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path
        d="M5 12h13m-5-6 6 6-6 6"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function Coche() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path
        d="M5 12.5l4.5 4.5L19 7"
        fill="none"
        stroke="currentColor"
        strokeWidth="3.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/** Silhouette d'une personne (décor : le nombre est dit en texte à côté). */
function Personnes({ n, classe }: { n: number; classe: string }) {
  return (
    <span className={`cch-pts ${classe}`} aria-hidden="true">
      {Array.from({ length: n }, (_, i) => (
        <svg key={i} viewBox="0 0 20 28" focusable="false">
          <circle cx="10" cy="7" r="6" />
          <path d="M1 28c0-9 4-13 9-13s9 4 9 13z" />
        </svg>
      ))}
    </span>
  );
}

function Agenda({ cases }: { cases: ReadonlyArray<string> }) {
  return (
    <div className="cch-ag" aria-hidden="true">
      {PROFILS.jours.map((j, i) => (
        <span key={i}>{j}</span>
      ))}
      {cases.map((c, i) => (
        <i key={i} className={`cch-a cch-a-${c}`} />
      ))}
    </div>
  );
}

/** Réponse de FAQ : le texte brut (JSON-LD) dont les fragments `liens` deviennent des liens. */
function Reponse({ q }: { q: QuestionCoaching }) {
  let morceaux: ReactNode[] = [q.r];
  for (const l of q.liens ?? []) {
    morceaux = morceaux.flatMap<ReactNode>((m, i) => {
      if (typeof m !== "string" || !m.includes(l.texte)) return [m];
      const [avant, ...reste] = m.split(l.texte);
      return [
        avant,
        <Link key={`${l.texte}-${i}`} href={l.href} prefetch={false}>
          {l.texte}
        </Link>,
        reste.join(l.texte),
      ];
    });
  }
  return <p>{morceaux}</p>;
}

function QuestionFaq({ q, ouverte = false }: { q: QuestionCoaching; ouverte?: boolean }) {
  return (
    <details name="faq-coaching" open={ouverte || undefined}>
      <summary data-faq-q>{q.q}</summary>
      <div className="cch-rep" data-faq-a>
        <Reponse q={q} />
      </div>
    </details>
  );
}

export async function CorpsCoaching2027() {
  const fichesGalerie = await fichesGaleriePourService(["un-a-un"]);
  const { fiches } = await lireCarteCollaborateurs();
  const miniFiches = await lireMiniFichesCarte();
  const premieres = FAQ_VISIBLES.slice(0, FAQ_VISIBLES_D_EMBLEE);
  const autres = FAQ_VISIBLES.slice(FAQ_VISIBLES_D_EMBLEE);

  return (
    <CadrePage2027 cle={CLE_PAGE}>
      <FeuillePage2027 cle={CLE_PAGE} />
      <JsonLd graphe={jsonLdCoaching2027()} />

      {/* 1. Premier écran */}
      <section className="cch-hero" id="coaching-ia" aria-labelledby="hero-heading">
        <div className="p27-in cch-hero-in">
          <div className="cch-hero-t">
            <div className="cch-fil">
              <FilAriane items={FIL} />
            </div>
            <h1 className="p27-h p27-h--1" id="hero-heading">
              {H1.avant}
              <span className="cch-soul">
                <em className="p27-acc">{H1.accent}</em>
                <svg viewBox="0 0 200 14" preserveAspectRatio="none" aria-hidden="true">
                  <path
                    d="M3 9C30 3 60 12 100 6S170 4 197 8"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="3"
                    strokeLinecap="round"
                    vectorEffect="non-scaling-stroke"
                  />
                </svg>
              </span>
              {H1.apres}
            </h1>
            <div className="cch-act">
              <BoutonAppel
                depuis="coaching-heros"
                micro
                classe="btn-p p27-btn"
                fleche={<Fleche />}
              />
            </div>
            <details className="cch-bref">
              <summary>En bref</summary>
              <p data-en-bref>{EN_BREF}</p>
            </details>
          </div>
          <figure className="cch-vis" aria-hidden="true">
            <Image
              src={`${BASE}/carte-coaching-ia.svg`}
              width={480}
              height={320}
              alt=""
              unoptimized
              priority
            />
          </figure>
        </div>
      </section>

      {/* 2. Deux profils */}
      <Section fond="mocha" id="profils" etiquette="t-profils">
        <Titre niveau={2} id="t-profils" texte={PROFILS.titre} />
        <div className="cch-duo">
          <article className="cch-pf cch-pf-d">
            <h3>{PROFILS.dirigeant.titre}</h3>
            <Agenda cases={PROFILS.agendaDirigeant} />
            <p className="cch-pf-l">{PROFILS.dirigeant.phrase}</p>
          </article>
          <article className="cch-pf cch-pf-c">
            <h3>{PROFILS.collaborateur.titre}</h3>
            <Agenda cases={PROFILS.agendaCollaborateur} />
            <p className="cch-pf-l">{PROFILS.collaborateur.phrase}</p>
            <Link className="cch-lien" href={PROFILS.collaborateur.lien.href} prefetch={false}>
              {PROFILS.collaborateur.lien.libelle} <Fleche />
            </Link>
          </article>
        </div>
        <p className="cch-legende" aria-hidden="true">
          <i className="cch-a cch-a-ia" /> {PROFILS.legende}
        </p>
      </Section>

      {/* 3. Quatre temps */}
      <Section id="deroule" etiquette="t-deroule">
        <Titre niveau={2} id="t-deroule" texte={DEROULE.titre} />
        <ol
          className="cch-etapes cch-tel"
          tabIndex={0}
          aria-label="Les quatre temps du Coaching IA"
        >
          {DEROULE.etapes.map((e, i) => (
            <li key={e.titre} className={i === 3 ? "cch-etape cch-dern" : "cch-etape"}>
              <span className="cch-jal" aria-hidden="true">
                {i === 3 ? <Coche /> : i + 1}
              </span>
              <h3>{e.titre}</h3>
              <p>{e.texte}</p>
            </li>
          ))}
        </ol>
        <ImageDeLaPage chemin="/un-a-un" />
      </Section>

      <AffichesDeLaPage chemin="/un-a-un" />

      {/* 4. Ce que le coaching remet */}
      <Section fond="peche" id="livrable" etiquette="t-livrable">
        <Titre niveau={2} id="t-livrable" texte={LIVRABLES.titre} />
        <div className="cch-docs">
          <figure className="cch-doc cch-d1">
            <figcaption>
              <span className="cch-tag">{LIVRABLES.dirigeant.tag}</span>
              <b>{LIVRABLES.dirigeant.titre}</b>
            </figcaption>
            <ul className="cch-bars" aria-label={LIVRABLES.dirigeant.alt}>
              {LIVRABLES.dirigeant.leviers.map((l) => (
                <li key={l.nom} style={{ width: `${l.largeur}%` }}>
                  {l.nom}
                </li>
              ))}
            </ul>
            <p className="cch-lg">{LIVRABLES.dirigeant.legende}</p>
          </figure>
          <figure className="cch-doc cch-d2">
            <figcaption>
              <span className="cch-tag">{LIVRABLES.collaborateur.tag}</span>
              <b>{LIVRABLES.collaborateur.titre}</b>
            </figcaption>
            <ul className="cch-coches">
              {LIVRABLES.collaborateur.methodes.map((m) => (
                <li key={m}>
                  <span>{m}</span>
                </li>
              ))}
            </ul>
            <p className="cch-lg">{LIVRABLES.collaborateur.legende}</p>
          </figure>
        </div>
      </Section>

      {/* 5. Une personne, ou toute l'équipe ? */}
      <Section fond="sable" id="choix" etiquette="t-choix">
        <Titre niveau={2} id="t-choix" texte={CHOIX.titre} />
        <div className="cch-cmp cch-tel">
          {CHOIX.cartes.map((c, i) => (
            <article key={c.id} className={i === 0 ? "cch-cm cch-ici-c" : "cch-cm"}>
              {i === 0 ? <span className="cch-ici">{CHOIX.ici}</span> : null}
              <Personnes n={c.personnes} classe={`cch-${c.id}`} />
              <h3>{c.titre}</h3>
              <p className="cch-qui">{c.qui}</p>
              <p className="cch-pr">{c.prix}</p>
              {c.lien ? (
                <Link className="cch-lien" href={c.lien.href} prefetch={false}>
                  {c.lien.libelle} <Fleche />
                </Link>
              ) : null}
            </article>
          ))}
        </div>
      </Section>

      {/* 6. Le coaching régulier */}
      <Section fond="brique" id="regulier" etiquette="t-regulier">
        <div className="cch-reg">
          <div>
            <Titre niveau={2} id="t-regulier" texte={REGULIER.titre} />
            <p className="cch-appui">{REGULIER.appui}</p>
            <Link className="cch-lien-f" href={REGULIER.lien.href} prefetch={false}>
              {REGULIER.lien.libelle}
            </Link>
          </div>
          <div className="cch-calw" aria-hidden="true">
            <div className="cch-cal">
              {REGULIER.jours.map((j, i) => (
                <b key={i}>{j}</b>
              ))}
              {Array.from({ length: 28 }, (_, k) => (
                <i
                  key={k}
                  className={
                    (REGULIER.rendezVous as ReadonlyArray<number>).includes(k) ? "on" : undefined
                  }
                />
              ))}
            </div>
            <p className="cch-cal-l">
              <i /> {REGULIER.legende}
            </p>
          </div>
        </div>
      </Section>

      {/* 7. Partout en France : la carte du site (membres publiés), aucune personne écrite ici */}
      <Section id="partout" etiquette="t-partout">
        <div className="cch-par">
          <div className="cch-par-t">
            <Titre niveau={2} id="t-partout" texte={PARTOUT.titre} />
            <p className="cch-appui">{PARTOUT.appui}</p>
            <p>
              <Link className="cch-lien" href={PARTOUT.lien.href} prefetch={false}>
                {PARTOUT.lien.libelle} <Fleche />
              </Link>
            </p>
            <nav aria-label={PARTOUT.regions}>
              <ul className="cch-regions">
                {getIndexableRegions()
                  .filter((r) => r.type === "metropole")
                  .map((r) => (
                    <li key={r.slug}>
                      <Link href={`/fr/implantations/${r.slug}`} prefetch={false}>
                        {r.nameFr}
                      </Link>
                    </li>
                  ))}
              </ul>
            </nav>
          </div>
          {/* La carte de référence, au même format qu'à l'accueil ; sans fiche publiée, les villes et le siège.
              Sans outre-mer : choix propre à cette page (la PR 3913). */}
          <div className="cch-carte">
            {fiches.length > 0 ? (
              <CarteFranceUnique
                usage="collaborateurs"
                fiches={fiches}
                miniFiches={miniFiches}
                sansListes
                hrefListe="/fr/equipe"
                sansOutreMer
              />
            ) : (
              <CarteFranceUnique usage="reference" sansListes sansOutreMer />
            )}
          </div>
        </div>
      </Section>

      {/* 8. Questions fréquentes */}
      <Section fond="sable" id="faq" etiquette="t-faq">
        <div className="cch-faq-g">
          <div>
            <Titre niveau={2} id="t-faq" large texte={FAQ_TITRE} />
            <p className="cch-maj">
              Mise à jour le <time dateTime={DATE_MAJ_ISO}>{DATE_MAJ_LISIBLE}</time>
            </p>
          </div>
          <div className="cch-qs p27-faq">
            {premieres.map((q) => (
              <QuestionFaq key={q.q} q={q} />
            ))}
            <details className="cch-autres p27-faq-autres" id="plus-de-questions">
              <summary>Plus de questions</summary>
              {autres.map((q) => (
                <QuestionFaq key={q.q} q={q} />
              ))}
            </details>
          </div>
        </div>
      </Section>

      <ImagesGalerieService
        fiches={fichesGalerie}
        titre={{ avant: "Le Coaching IA ", accent: "en images" }}
      />
      <VillesOffre2027 famille="un-a-un" />
      {/* 9. Appel final : scène de nuit, liste de tâches à cocher à droite */}
      <BandeauNuit
        classe="cch-nuit"
        titre={APPEL_FINAL.titre}
        visuel={
          <ul className="cch-taches">
            {APPEL_FINAL.taches.map((t, i) => (
              <li key={t}>
                <i className={i === 0 ? "on" : undefined} />
                <span>{t}</span>
              </li>
            ))}
          </ul>
        }
      >
        <BoutonAppel depuis="coaching-fin" classe="btn-p p27-btn" fleche={<Fleche />} />
        <Link href={APPEL_FINAL.ecrire.href} prefetch={false}>
          {APPEL_FINAL.ecrire.libelle}
        </Link>
      </BandeauNuit>
      <BarreAppelPouce depuis="coaching-pouce" />
    </CadrePage2027>
  );
}
