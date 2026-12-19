/**
 * La page « Ce que l'AI Act change pour votre entreprise » v2027 (`/fr/faq/ai-act-2026`, D10). Composant SERVEUR,
 * aucun JavaScript client. Information générale, pas un conseil juridique : le juriste relit à la bascule.
 * L'ancienne fiche « AI Act : quelles obligations… » reste la page en ligne tant que la clé « ai-act » vaut « ancienne ».
 */
import Link from "next/link";

import { CadrePage2027 } from "@/components/pages-2027/socle/CadrePage2027";
import { Faq } from "@/components/pages-2027/socle/Faq";
import { FilAriane } from "@/components/pages-2027/socle/FilAriane";
import { JsonLd } from "@/components/pages-2027/socle/JsonLd";
import { Section } from "@/components/pages-2027/socle/Section";
import { Titre } from "@/components/pages-2027/socle/Titre";

import { AppelFinal, DateMaj, Feuille, Fleche, LienFleche, MentionIA, adresse } from "./commun";
import { AI_ACT, DATE_MAJ_ISO, DATE_MAJ_LISIBLE } from "./contenu-2027";
import { jsonLdAiAct } from "./jsonld-2027";

/** Schéma décoratif : entreprise → rôle → articles (le texte est dit à côté, le schéma est masqué aux lecteurs d'écran). */
function Schema() {
  return (
    <svg className="fq-deco" viewBox="0 0 460 440" aria-hidden="true" focusable="false">
      <rect x="30" y="20" width="400" height="96" rx="22" fill="var(--color-hm-ivoire-doux)" />
      <text
        x="230"
        y="60"
        textAnchor="middle"
        fontWeight="800"
        fontSize="25"
        fill="var(--color-ink)"
      >
        Votre entreprise
      </text>
      <text
        x="230"
        y="90"
        textAnchor="middle"
        fontWeight="700"
        fontSize="19"
        fill="var(--color-ink)"
      >
        utilise l’IA
      </text>
      <path
        d="M230 120v44m-12-12 12 12 12-12"
        fill="none"
        stroke="var(--color-pep-safran)"
        strokeWidth="6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <rect x="30" y="170" width="400" height="96" rx="22" fill="var(--color-pep-safran)" />
      <text
        x="230"
        y="210"
        textAnchor="middle"
        fontWeight="800"
        fontSize="25"
        fill="var(--color-ink)"
      >
        Votre rôle
      </text>
      <text
        x="230"
        y="240"
        textAnchor="middle"
        fontWeight="700"
        fontSize="19"
        fill="var(--color-ink)"
      >
        fournisseur ou déployeur
      </text>
      <path
        d="M230 270v44m-12-12 12 12 12-12"
        fill="none"
        stroke="var(--color-pep-safran)"
        strokeWidth="6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <rect
        x="30"
        y="320"
        width="190"
        height="96"
        rx="22"
        fill="var(--color-ink)"
        stroke="var(--color-pep-safran)"
        strokeWidth="3"
      />
      <text
        x="125"
        y="360"
        textAnchor="middle"
        fontWeight="800"
        fontSize="30"
        fill="var(--color-pep-safran)"
      >
        Art. 4
      </text>
      <text
        x="125"
        y="390"
        textAnchor="middle"
        fontWeight="700"
        fontSize="18"
        fill="var(--color-hm-ivoire-doux)"
      >
        maîtrise de l’IA
      </text>
      <rect
        x="240"
        y="320"
        width="190"
        height="96"
        rx="22"
        fill="var(--color-ink)"
        stroke="var(--color-pep-safran)"
        strokeWidth="3"
      />
      <text
        x="335"
        y="360"
        textAnchor="middle"
        fontWeight="800"
        fontSize="30"
        fill="var(--color-pep-safran)"
      >
        Art. 50
      </text>
      <text
        x="335"
        y="390"
        textAnchor="middle"
        fontWeight="700"
        fontSize="18"
        fill="var(--color-hm-ivoire-doux)"
      >
        transparence
      </text>
    </svg>
  );
}

export function CorpsAiAct2027() {
  return (
    <CadrePage2027 cle="ai-act">
      <Feuille />
      <JsonLd graphe={jsonLdAiAct()} />

      <section className="fq-hero fq-hero--aiact" aria-labelledby="hero-heading">
        <div className="p27-in fq-hero-in fq-hero-in--deco">
          <div>
            <FilAriane
              items={[
                { nom: "Accueil", href: "/" },
                { nom: "FAQ", href: "/faq" },
                { nom: "AI Act", href: "/faq/ai-act-2026" },
              ]}
            />
            <div className="fq-hero-t">
              <Titre niveau={1} texte={AI_ACT.h1} id="hero-heading" />
              <p className="fq-bref" data-en-bref>
                {AI_ACT.enBref}
              </p>
              <DateMaj iso={DATE_MAJ_ISO} lisible={DATE_MAJ_LISIBLE} />
              <a className="p27-btn" href="#dates">
                Voir les dates
              </a>
            </div>
          </div>
          <Schema />
        </div>
      </section>

      <Section fond="safran" id="dates" etiquette="titre-dates">
        <Titre niveau={2} texte={{ avant: "Les dates à ", accent: "retenir" }} id="titre-dates" />
        <ol className="fq-frise" tabIndex={0} aria-label="Les dates de l’AI Act">
          {AI_ACT.frise.map((f) => (
            <li key={f.date}>
              <time>{f.date}</time>
              <b>{f.titre}</b>
              <span>{f.appui}</span>
            </li>
          ))}
        </ol>
        <p className="fq-note">{AI_ACT.precisionArt4}</p>
      </Section>

      <Section id="articles" etiquette="titre-articles">
        <Titre
          niveau={2}
          texte={{ avant: "Les articles qui ", accent: "reviennent" }}
          id="titre-articles"
          large
        />
        <ul className="fq-art">
          {AI_ACT.articles.map((a) => (
            <li key={a.n}>
              <article className={`fq-t-${a.teinte}`}>
                <span className="fq-n" aria-hidden="true">
                  {a.n}
                </span>
                <h3>{a.titre}</h3>
                <p>{a.ligne}</p>
                <details>
                  <summary aria-label={`Le détail : ${a.titre}`}>Le détail</summary>
                  <p>{a.detail}</p>
                </details>
              </article>
            </li>
          ))}
        </ul>
      </Section>

      <Section fond="mocha" id="role" etiquette="titre-role">
        <Titre
          niveau={2}
          texte={{ avant: "Fournisseur ou ", accent: "déployeur", apres: " ?" }}
          id="titre-role"
          large
        />
        <div className="fq-roles">
          {AI_ACT.roles.map((r) => (
            <article key={r.titre}>
              <h3>{r.titre}</h3>
              <p>{r.texte}</p>
            </article>
          ))}
        </div>
        <p className="fq-note">{AI_ACT.precisionRole}</p>
      </Section>

      <Section fond="peche" id="commencer" etiquette="titre-commencer">
        <Titre niveau={2} texte={{ avant: "Par où ", accent: "commencer" }} id="titre-commencer" />
        <ol className="fq-ge" tabIndex={0} aria-label="Les gestes pour commencer">
          {AI_ACT.gestes.map((g) => (
            <li key={g.titre}>
              <h3>{g.titre}</h3>
              <p>{g.texte}</p>
            </li>
          ))}
        </ol>
        <p>
          <LienFleche href="/guide-ia">
            Le registre des usages, dans le Guide IA entreprise
          </LienFleche>
        </p>
      </Section>

      <Section fond="sable" id="axion" etiquette="titre-axion">
        <Titre
          niveau={2}
          texte={{ avant: "Ce que fait Axion-IA.com pour ", accent: "l’AI Act" }}
          id="titre-axion"
          large
        />
        <div className="fq-duo">
          <article>
            <h3>Nous faisons</h3>
            <ul>
              {AI_ACT.nousFaisons.map((x) => (
                <li key={x.gras}>
                  <b>{x.gras}</b>
                  {x.suite}
                </li>
              ))}
            </ul>
          </article>
          <article className="fq-non">
            <h3>Nous ne faisons pas</h3>
            <ul>
              {AI_ACT.nousNeFaisonsPas.map((x) => (
                <li key={x.gras}>
                  <b>{x.gras}</b>
                  {x.suite}
                </li>
              ))}
            </ul>
          </article>
        </div>
        <p>
          <LienFleche href="/journee-ia">Voir la Journée IA</LienFleche>
        </p>
      </Section>

      <Section id="questions" etiquette="titre-faq">
        <Titre niveau={2} texte="Vos questions sur l’AI Act" id="titre-faq" large />
        <Faq id="faq-ai-act" questions={AI_ACT.faq} jsonLd={false} />
        <ul className="fq-lies">
          {AI_ACT.faq
            .flatMap((f) => ("lien" in f ? [f] : []))
            .map((f) => (
              <li key={f.q}>
                <Link href={adresse(f.lien.href)} prefetch={false}>
                  <span>{f.lien.texte}</span>
                  <Fleche />
                </Link>
              </li>
            ))}
        </ul>
        <details className="fq-src">
          <summary>Sources et relecture</summary>
          <ul>
            <li>
              <a href={AI_ACT.sourceUrl} rel="noopener">
                {AI_ACT.sourceNom}
              </a>
            </li>
            <li>Règlement (UE) 2026/1744, qui assouplit l’article 4 (juillet 2026)</li>
          </ul>
          <p>
            Information générale, pas un conseil juridique. Dernière relecture éditoriale :{" "}
            <time dateTime={DATE_MAJ_ISO}>{DATE_MAJ_LISIBLE}</time>.
          </p>
        </details>
        <MentionIA />
      </Section>

      <Section fond="peche" id="liees" etiquette="titre-lires">
        <Titre niveau={2} texte={{ avant: "À lire ", accent: "ensuite" }} id="titre-lires" />
        <ul className="fq-lies">
          {AI_ACT.lires.map((l) => (
            <li key={l.href}>
              <Link href={adresse(l.href)} prefetch={false}>
                <span>
                  {l.titre}
                  <small>{l.appui}</small>
                </span>
                <Fleche />
              </Link>
            </li>
          ))}
        </ul>
      </Section>

      <AppelFinal depuis="ai-act-fin" titre={AI_ACT.finale} appui="Parlons-en." visuel={false} />
    </CadrePage2027>
  );
}
