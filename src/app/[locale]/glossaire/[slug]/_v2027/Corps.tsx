import Link from "next/link";
import {
  FeuillesPartenairesHorsBlog,
  FinParrainage,
} from "@/components/partenaires/EncartsParrainage";
import { CadrePage2027 } from "@/components/pages-2027/socle/CadrePage2027";
import { JsonLd } from "@/components/pages-2027/socle/JsonLd";
import { Section } from "@/components/pages-2027/socle/Section";
import { Titre } from "@/components/pages-2027/socle/Titre";
import { FAQ_GLOBAL } from "@/content/transversal";
import {
  ALL_GLOSSARY_TERMS_EXTENDED,
  GLOSSARY_CATEGORY_LABELS,
  GLOSSARY_FAQ_LINKS,
  GLOSSARY_UPDATED_ISO,
  getGlossaryTermBySlug,
  getRelatedGlossaryTerms,
  isGlossaryTermIndexable,
} from "@/content/glossary-extension";
import { LIBELLES_FAQ_2027, offreFiche2027 } from "@/content/contenu-2027/glossaire-ressources";
import { parrainageActif } from "@/lib/partenaires/offres-visibles";
import { FeuillePage2027 } from "@/components/pages-2027/socle/FeuillePages2027";
import { FeuillesGlossaire2027, NuitFinale2027, dateLisible } from "../../_v2027/commun";
import { PICTO_FAMILLE, Picto2027 } from "../../_v2027/Pictos";
import { HerosFiche2027 } from "./HerosFiche";
import { QUESTIONS_FAQ } from "../../../faq/_v2027/contenu-faq-2027";
import { jsonLdFiche2027 } from "./jsonld-2027";

/**
 * Titre visible (H1) : « <terme> : définition simple », 10 mots au plus. Si le libellé complet les dépasse
 * (terme à parenthèse explicative), la parenthèse est retirée du titre ; elle reste dans la définition.
 */
export function titreFiche2027(terme: string): string {
  const complet = `${terme} : définition simple`;
  if (complet.split(/\s+/).length <= 10) return complet;
  return `${terme.replace(/\s*\(.*\)\s*$/, "")} : définition simple`;
}

/** Fiche d'un terme, v2027 : corps serveur, définition citable en tête, trois temps, termes liés complets. */
export function CorpsFiche2027({
  slug,
  maintenant = new Date(),
}: {
  slug: string;
  /** Date de référence des primes partenaires (essais). */
  maintenant?: Date;
}) {
  const term = getGlossaryTermBySlug(slug);
  if (!term) return null;
  const related = getRelatedGlossaryTerms(slug, 5);
  const offre = offreFiche2027(term.offre);
  const categorie = GLOSSARY_CATEGORY_LABELS[term.category];
  const famille = ALL_GLOSSARY_TERMS_EXTENDED.filter((t) => t.category === term.category);
  const rang = famille.findIndex((t) => t.slug === slug);
  const suivant = famille[rang + 1];
  const precedent = rang > 0 ? famille[rang - 1] : undefined;
  const faqLiees = (GLOSSARY_FAQ_LINKS[slug] ?? [])
    .map((id) => FAQ_GLOBAL.find((f) => f.id === id))
    .filter((f): f is NonNullable<typeof f> => Boolean(f))
    .map((f) => ({
      id: f.id,
      question:
        LIBELLES_FAQ_2027[f.id] ?? QUESTIONS_FAQ.find((q) => q.id === f.id)?.q ?? f.fr.question,
    }));
  const titre = titreFiche2027(term.term);
  const nbFamille = ALL_GLOSSARY_TERMS_EXTENDED.filter((t) => t.category === term.category).length;

  return (
    <CadrePage2027 cle="glossaire-fiche">
      <FeuillesGlossaire2027 />
      <FeuillePage2027 cle="glossaire-fiche" />
      {isGlossaryTermIndexable(slug) ? (
        <link rel="alternate" type="text/markdown" href={`/api/markdown/glossaire/${slug}`} />
      ) : null}
      <JsonLd graphe={jsonLdFiche2027(term, titre)} />
      <HerosFiche2027
        slug={slug}
        terme={term.term}
        titre={titre}
        definition={term.definition}
        famille={categorie}
        ancreFamille={`famille-${term.category}`}
        picto={PICTO_FAMILLE[term.category]}
        rang={rang + 1}
        total={nbFamille}
        alias={term.aliases}
        maj={
          <>
            Mis à jour le{" "}
            <time dateTime={GLOSSARY_UPDATED_ISO}>{dateLisible(GLOSSARY_UPDATED_ISO)}</time>
          </>
        }
      />

      <Section id="comprendre" etiquette="t-comp">
        <h2 id="t-comp" className="gr-sr">
          Comprendre en trois temps
        </h2>
        <ul className="gr-trio" tabIndex={0} aria-label="Comprendre en trois temps">
          <li>
            <span className="gr-pt">
              <Picto2027 nom="cog" />
            </span>
            <h2>Comment ça marche</h2>
            <p>{term.fonctionnement}</p>
          </li>
          <li className="gr-ex">
            <span className="gr-pt">
              <Picto2027 nom="dossier" />
            </span>
            <h2>Un exemple en entreprise</h2>
            <p>{term.exemple}</p>
          </li>
          <li className="gr-lim">
            <span className="gr-pt">
              <Picto2027 nom="bouclier" />
            </span>
            <h2>Erreur fréquente ou limite</h2>
            <p>{term.limite}</p>
          </li>
        </ul>
        <span className="gr-vue" aria-hidden="true">
          ● ○ ○
        </span>
        {term.aliases.length > 0 ? (
          <>
            <h2 className="gr-h3" id="t-al">
              Aussi appelé
            </h2>
            <ul className="gr-chips">
              {term.aliases.map((a) => (
                <li key={a}>{a}</li>
              ))}
            </ul>
          </>
        ) : null}
        {/* Carte de fin seule : la fiche est trop courte pour Systeme.io (moins de 900 px de texte). */}
        {parrainageActif() ? <FeuillesPartenairesHorsBlog /> : null}
        <FinParrainage maintenant={maintenant} cible feuille={false} />
      </Section>

      {related.length > 0 ? (
        <Section fond="sable" id="lies" etiquette="t-li">
          <Titre niveau={2} texte={{ avant: "Termes ", accent: "liés" }} id="t-li" />
          <ul className="gr-lies" tabIndex={0} aria-label="Termes liés">
            {related.map((r) => (
              <li key={r.slug}>
                <Link href={`/fr/glossaire/${r.slug}`} prefetch={false}>
                  {r.term}
                </Link>
                <span>{r.definition}</span>
              </li>
            ))}
          </ul>
        </Section>
      ) : null}

      <Section id="suite" etiquette="t-suite">
        <Titre niveau={2} texte={{ avant: "Pour aller ", accent: "plus loin" }} id="t-suite" />
        {faqLiees.length > 0 ? (
          <ul className="gr-faq">
            {faqLiees.map((f) => (
              <li key={f.id}>
                <Link href={`/fr/faq/${f.id}`} prefetch={false}>
                  <span>{f.question}</span>
                  <Picto2027 nom="fleche" />
                </Link>
              </li>
            ))}
          </ul>
        ) : null}
        <p className="gr-offre">
          {offre.texte}{" "}
          <Link href={`/fr${offre.href}`} prefetch={false}>
            {offre.lien}
          </Link>
        </p>
        <div className="gr-pn">
          {precedent ? (
            <Link
              className="gr-lf"
              href={`/fr/glossaire/${precedent.slug}`}
              prefetch={false}
              aria-label={`Mot précédent : ${precedent.term}`}
            >
              ‹ {precedent.term}
            </Link>
          ) : (
            <span />
          )}
          {suivant ? (
            <Link
              className="gr-lf"
              href={`/fr/glossaire/${suivant.slug}`}
              prefetch={false}
              aria-label={`Mot suivant : ${suivant.term}`}
            >
              {suivant.term} ›
            </Link>
          ) : null}
        </div>
        <p className="gr-ia" data-aeo="ai-disclosure">
          <strong>Contenu rédigé avec l’aide de l’IA</strong>
          Contrôlé automatiquement avant publication, chiffres vérifiés après la mise en ligne,
          conformément à l’article 50 du règlement européen sur l’IA.{" "}
          <Link href="/fr/transparence" prefetch={false}>
            Transparence IA
          </Link>
        </p>
      </Section>

      <NuitFinale2027
        depuis="glossaire-fiche"
        appui="Un échange, en visio ou par téléphone, gratuit et sans engagement."
      />
    </CadrePage2027>
  );
}
