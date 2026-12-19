/**
 * Le Guide IA entreprise, corps v2027 : composant SERVEUR, aucun JavaScript client nouveau.
 * Rendu seulement si `pageNouvelle("guide-ia", locale)` (aperçu admin, ou clé à « nouvelle »).
 *
 * Îlots clients RÉUTILISÉS TELS QUELS (déjà dans le chunk de l'ancienne page, donc 0 octet de plus) :
 * `NewsletterForm` (les deux formulaires) et `BarreGuideCollante` (barre du bas au téléphone).
 * CSS : `public/refonte/pages/guide-ia.css` (fichier statique, sous `.p27`), lié par `FeuillePage2027`.
 */
import Image from "next/image";
import Link from "next/link";

import { BarreGuideCollante } from "@/components/guide-ia/BarreGuideCollante";
import { ATTRIBUT_FORMULAIRE_GUIDE } from "@/components/guide-ia/attribut-formulaire";
import { NewsletterForm } from "@/components/forms/NewsletterForm";
import { BoutonAppel } from "@/components/pages-2027/socle/BoutonAppel";
import { CadrePage2027 } from "@/components/pages-2027/socle/CadrePage2027";
import { Faq } from "@/components/pages-2027/socle/Faq";
import { FeuillePage2027 } from "@/components/pages-2027/socle/FeuillePages2027";
import { FilAriane } from "@/components/pages-2027/socle/FilAriane";
import { JsonLd } from "@/components/pages-2027/socle/JsonLd";
import { Section } from "@/components/pages-2027/socle/Section";
import { Titre } from "@/components/pages-2027/socle/Titre";
import { libellesFormulaireGuide } from "@/content/guide-ia-formulaire";

import {
  ALT_COUVERTURE,
  ANCRE_FORMULAIRE,
  APERCUS,
  APERCU_DIMENSIONS,
  BARRE,
  CHAPITRES_AUTRES,
  CHAPITRES_VISIBLES,
  CLE_PAGE,
  COUVERTURE_GUIDE,
  DATE_MAJ_ISO,
  EN_BREF,
  FAQ_D_EMBLEE,
  FAQ_VISIBLES,
  FICHE,
  FIL,
  GAGES,
  H1,
  OUTILS,
  OUTILS_AUTRES,
  OUTILS_VISIBLES,
  PAGES,
  PROFILS,
  SOUS_TITRE,
  SOURCES,
  SUITE,
} from "./contenu-2027";
import { jsonLdGuideIa2027 } from "./jsonld-2027";

type Chapitre = (typeof CHAPITRES_VISIBLES)[number];

/** Date lisible, dérivée de l'ISO du JSON-LD : les deux ne peuvent pas diverger. */
function dateLisible(iso: string): string {
  return new Date(iso).toLocaleDateString("fr-FR", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
}

function Formulaire({ source, nom }: { source: "guide-ia" | "guide-ia-bas"; nom: string }) {
  return (
    <div {...{ [ATTRIBUT_FORMULAIRE_GUIDE]: "" }} className="gd-form" id={nom}>
      <NewsletterForm source={source} libelles={libellesFormulaireGuide("guide", "fr")} />
    </div>
  );
}

function Chapitres({ liste }: { liste: ReadonlyArray<Chapitre> }) {
  return (
    <ol className="gd-som">
      {liste.map((c) => (
        <li key={c.numero}>
          <details>
            <summary>
              <span className="gd-n" aria-hidden="true">
                {c.numero}
              </span>
              <span className="gd-t">{c.titre}</span>
              <span className="gd-p">
                p. {c.page}–{c.fin}
              </span>
            </summary>
            <ul>
              {c.parties.map(([partie, page]) => (
                <li key={partie}>
                  {partie}
                  <span>p. {page}</span>
                </li>
              ))}
            </ul>
          </details>
        </li>
      ))}
    </ol>
  );
}

function Outils({ liste }: { liste: ReadonlyArray<{ titre: string; page: number }> }) {
  return (
    <ul className="gd-outils">
      {liste.map((o) => (
        <li key={o.titre}>
          {o.titre}
          <b>p. {o.page}</b>
        </li>
      ))}
    </ul>
  );
}

export function CorpsGuideIa2027() {
  const premieres = FAQ_VISIBLES.slice(0, FAQ_D_EMBLEE);
  const autres = FAQ_VISIBLES.slice(FAQ_D_EMBLEE);

  return (
    <CadrePage2027 cle={CLE_PAGE}>
      <FeuillePage2027 cle={CLE_PAGE} />
      <JsonLd graphe={jsonLdGuideIa2027()} />

      {/* 1. Premier écran : titre, phrase d'appui, formulaire complet, couverture */}
      <section className="gd-hero" id="haut" aria-labelledby="hero-heading">
        <div className="p27-in gd-hero-in">
          <FilAriane items={FIL} />
          <Titre niveau={1} id="hero-heading" texte={H1} />
          <p className="gd-sous">{SOUS_TITRE}</p>
          <p className="gd-bref" data-en-bref>
            {EN_BREF}
          </p>
          <Formulaire source="guide-ia" nom={ANCRE_FORMULAIRE} />
          <div className="gd-couv">
            <Image
              src={COUVERTURE_GUIDE.src}
              width={COUVERTURE_GUIDE.width}
              height={COUVERTURE_GUIDE.height}
              alt={ALT_COUVERTURE}
              preload
              sizes="(min-width: 900px) 270px, 96px"
            />
            <span className="gd-badge">
              <b>{PAGES}</b> pages
            </span>
          </div>
        </div>
      </section>

      {/* 2. Quatre pages du guide */}
      <Section fond="mocha" id="apercu" etiquette="t-ap">
        <Titre niveau={2} id="t-ap" texte={{ avant: "Feuilletez le ", accent: "guide" }} />
        <p className="gd-appui">Quatre pages sur {PAGES}.</p>
        <ul className="gd-prev" tabIndex={0} aria-label="Quatre pages du guide">
          {APERCUS.map((p) => (
            <li key={p.page}>
              <figure>
                <Image
                  src={p.src}
                  width={APERCU_DIMENSIONS.width}
                  height={APERCU_DIMENSIONS.height}
                  alt={p.alt}
                  sizes="(min-width: 900px) 300px, (min-width: 640px) 44vw, 62vw"
                />
                <figcaption>
                  <small>Page {p.page}</small>
                  {p.legende}
                </figcaption>
              </figure>
            </li>
          ))}
        </ul>
      </Section>

      {/* 3. Les 13 outils */}
      <Section fond="safran" id="outils" etiquette="t-ou">
        <Titre
          niveau={2}
          id="t-ou"
          texte={{ avant: `${OUTILS.length} outils pour `, accent: "décider vite" }}
        />
        <p className="gd-appui">Prêtes à remplir, avec leur page.</p>
        <Outils liste={OUTILS_VISIBLES} />
        <details className="gd-plus">
          <summary>Les {OUTILS_AUTRES.length} autres outils</summary>
          <Outils liste={OUTILS_AUTRES} />
        </details>
      </Section>

      {/* 4. Sommaire réel */}
      <Section id="sommaire" etiquette="t-so">
        <Titre niveau={2} id="t-so" texte={{ avant: "Au ", accent: "sommaire" }} />
        <p className="gd-appui">Sept parties.</p>
        <Chapitres liste={CHAPITRES_VISIBLES} />
        <details className="gd-plus gd-plus--clair">
          <summary>Voir les {CHAPITRES_AUTRES.length} autres parties</summary>
          <Chapitres liste={CHAPITRES_AUTRES} />
        </details>
      </Section>

      {/* 5. Pour qui */}
      <Section fond="sable" id="pour-qui" etiquette="t-pq">
        <Titre niveau={2} id="t-pq" texte={{ avant: "Pour qui, ", accent: "pour quoi faire" }} />
        <p className="gd-appui">Quatre parcours, selon votre taille.</p>
        <ul className="gd-pro">
          {PROFILS.map((p) => (
            <li key={p.nom}>
              <article>
                <span className="gd-eff">{p.effectif}</span>
                <h3>{p.nom}</h3>
                <details className="gd-lundi" open>
                  <summary>Lundi matin</summary>
                  <p>{p.lundi}</p>
                </details>
              </article>
            </li>
          ))}
        </ul>
      </Section>

      {/* 6. Pourquoi s'y fier : quatre gages, fiche et sources */}
      <Section fond="mocha" id="confiance" etiquette="t-cr">
        <Titre niveau={2} id="t-cr" texte={{ avant: "Un guide écrit pour ", accent: "décider" }} />
        <ul className="gd-cr">
          {GAGES.map((g) => (
            <li key={g.titre}>
              <h3>{g.titre}</h3>
              <p>{g.texte}</p>
            </li>
          ))}
        </ul>
        <details className="gd-fiche">
          <summary>Fiche du guide et sources</summary>
          <dl>
            {FICHE.map(([cle, valeur]) => (
              <div key={cle}>
                <dt>{cle}</dt>
                <dd>{valeur}</dd>
              </div>
            ))}
          </dl>
          <ul>
            {SOURCES.map((s) => (
              <li key={s.libelle}>
                {s.href ? (
                  <a href={s.href} target="_blank" rel="noopener noreferrer external">
                    {s.libelle}
                  </a>
                ) : (
                  s.libelle
                )}
              </li>
            ))}
          </ul>
        </details>
      </Section>

      {/* 7. Second formulaire */}
      <Section fond="sable" id="guide-second" etiquette="t-g2">
        <div className="gd-second">
          <div className="gd-couv gd-couv--petite">
            <Image
              src={COUVERTURE_GUIDE.src}
              width={COUVERTURE_GUIDE.width}
              height={COUVERTURE_GUIDE.height}
              alt=""
              sizes="200px"
            />
          </div>
          <div>
            <Titre niveau={2} id="t-g2" texte={{ avant: "Recevoir le ", accent: "guide" }} />
            <p className="gd-appui">
              {PAGES} pages, {OUTILS.length} outils. Envoyé par e-mail, gratuitement.
            </p>
            <Formulaire source="guide-ia-bas" nom={`${ANCRE_FORMULAIRE}-bas`} />
          </div>
        </div>
      </Section>

      {/* 8. FAQ (texte visible = FAQPage du JSON-LD de la page) */}
      <Section id="questions" etiquette="t-faq">
        <Titre niveau={2} id="t-faq" texte="Vos questions sur le guide" />
        <Faq id="faq-guide-ia" questions={premieres} jsonLd={false} />
        {autres.length > 0 ? (
          <details className="gd-plus gd-plus--clair">
            <summary>Voir les {autres.length} autres questions</summary>
            <Faq id="faq-guide-ia-suite" questions={autres} jsonLd={false} />
          </details>
        ) : null}
        <p className="gd-maj">
          Page mise à jour le{" "}
          <time dateTime={DATE_MAJ_ISO.slice(0, 10)}>{dateLisible(DATE_MAJ_ISO)}</time>. Guide :
          édition de septembre 2026.
        </p>
        <p className="gd-ia">
          <strong>Contenu rédigé avec l’aide de l’IA.</strong> Contrôlé automatiquement avant
          publication, conformément à l’article 50 du règlement européen sur l’IA.{" "}
          <Link href="/fr/transparence" prefetch={false}>
            Transparence IA
          </Link>{" "}
          ·{" "}
          <Link href="/fr/a-propos" prefetch={false}>
            Qui sommes-nous
          </Link>
        </p>
      </Section>

      {/* 9. De la lecture à l'action */}
      <Section fond="peche" id="suite" etiquette="t-su">
        <Titre niveau={2} id="t-su" texte={SUITE.titre} />
        <div className="gd-suite">
          <article>
            <h3>{SUITE.score.titre}</h3>
            <p>{SUITE.score.texte}</p>
            <Link className="gd-lien" href={`/fr${SUITE.score.href}`} prefetch={false}>
              {SUITE.score.lien}
            </Link>
          </article>
          <article className="gd-suite-b">
            <h3>{SUITE.appel.titre}</h3>
            <p>{SUITE.appel.texte}</p>
            <BoutonAppel depuis="guide-ia" />
          </article>
        </div>
        <p className="gd-liens">
          {SUITE.liens.map((l) => (
            <Link key={l.href} className="gd-lien" href={`/fr${l.href}`} prefetch={false}>
              {l.libelle}
            </Link>
          ))}
        </p>
      </Section>

      <BarreGuideCollante libelle={BARRE.libelle} cta={BARRE.cta} cible={ANCRE_FORMULAIRE} />
    </CadrePage2027>
  );
}
