/**
 * Le hub « Questions fréquentes » v2027 : composant SERVEUR, aucun JavaScript client. Rendu seulement si
 * `pageNouvelle("faq", locale)` (aperçu admin, ou clé à « nouvelle »). Les 87 questions sont des liens (index complet,
 * sans recherche en direct : la recherche de la page ancienne demandait du JavaScript, cf. description de la PR).
 * Aucun `FAQPage` ici : les réponses ne sont pas visibles sur le hub (règle de Williams, 16/12).
 */
import Link from "next/link";

import { CadrePage2027 } from "@/components/pages-2027/socle/CadrePage2027";
import { FilAriane } from "@/components/pages-2027/socle/FilAriane";
import { JsonLd } from "@/components/pages-2027/socle/JsonLd";
import { Section } from "@/components/pages-2027/socle/Section";
import { Titre } from "@/components/pages-2027/socle/Titre";

import { AppelFinal, Feuille, LienFleche, adresse } from "./commun";
import { HUB, TEINTE_THEME } from "./contenu-2027";
import { THEMES, premierePhrase, questionParId, questionsDuTheme } from "./donnees-2027";
import { jsonLdHub } from "./jsonld-2027";

export function CorpsHub2027() {
  const depart = HUB.depart
    .map((id) => questionParId(id))
    .filter((q): q is NonNullable<typeof q> => q !== undefined);

  return (
    <CadrePage2027 cle="faq">
      <Feuille />
      <JsonLd graphe={jsonLdHub()} />

      <section className="fq-hero" aria-labelledby="hero-heading">
        <div className="p27-in">
          <FilAriane
            items={[
              { nom: "Accueil", href: "/" },
              { nom: "FAQ", href: "/faq" },
            ]}
          />
          <div className="fq-hero-t">
            <Titre niveau={1} texte={HUB.h1} id="hero-heading" />
            <p className="fq-bref" data-en-bref>
              {HUB.enBref}
            </p>
          </div>
        </div>
      </section>

      <Section id="sujets" etiquette="titre-sujets">
        <Titre niveau={2} texte={HUB.sujets} id="titre-sujets" />
        <ul className="fq-tuiles">
          {THEMES.map((t) => {
            const n = questionsDuTheme(t.slug).length;
            return (
              <li key={t.slug}>
                <Link
                  href={adresse(`/faq/par-thematique/${t.slug}`)}
                  prefetch={false}
                  className={`fq-t-${TEINTE_THEME[t.slug] ?? "sable"}`}
                >
                  <span className="fq-n" aria-hidden="true">
                    {n}
                  </span>
                  <b>{t.label}</b>
                  <small>{n} questions</small>
                </Link>
              </li>
            );
          })}
        </ul>
      </Section>

      <Section fond="mocha" id="demarrer" etiquette="titre-demarrer">
        <Titre niveau={2} texte={HUB.demarrer} id="titre-demarrer" />
        <div className="fq-dep">
          {depart.map((q) => (
            <article key={q.id}>
              <h3>{q.q}</h3>
              <p>{premierePhrase(q)}</p>
              <LienFleche href={`/faq/${q.id}`} etiquette={`Lire la réponse : ${q.q}`}>
                Lire la réponse
              </LienFleche>
            </article>
          ))}
        </div>
        <p className="fq-offres">
          Les offres :{" "}
          {HUB.offres.map((o) => (
            <Link key={o.href} href={adresse(o.href)} prefetch={false}>
              {o.nom}
            </Link>
          ))}
        </p>
      </Section>

      <Section fond="sable" id="questions" etiquette="titre-toutes">
        <Titre niveau={2} texte={HUB.toutes} id="titre-toutes" large />
        <div className="fq-idx">
          {THEMES.map((t, i) => {
            const qs = questionsDuTheme(t.slug);
            return (
              <details key={t.slug} open={i === 0 || undefined}>
                <summary className={`fq-t-${TEINTE_THEME[t.slug] ?? "sable"}`}>
                  <span className="fq-pt" aria-hidden="true" />
                  <span>{t.label}</span>
                  <span className="fq-k">{qs.length}</span>
                </summary>
                <ul>
                  {qs.map((q) => (
                    <li key={q.id}>
                      <Link href={adresse(`/faq/${q.id}`)} prefetch={false}>
                        {q.q}
                      </Link>
                    </li>
                  ))}
                </ul>
              </details>
            );
          })}
        </div>
        <p className="fq-flux">
          <a className="fq-lien" href="/fr/faq/feed.xml">
            Suivre les nouvelles réponses (flux RSS)
          </a>
        </p>
      </Section>

      <AppelFinal depuis="faq-fin" titre={HUB.finale} appui="Posez-la-nous directement." />
    </CadrePage2027>
  );
}
