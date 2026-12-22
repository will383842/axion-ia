import Link from "next/link";
import { Heros2027, dateLongue } from "@/app/[locale]/actualites/_v2027/commun";
import { CadrePage2027 } from "@/components/pages-2027/socle/CadrePage2027";
import { Faq } from "@/components/pages-2027/socle/Faq";
import { JsonLd } from "@/components/pages-2027/socle/JsonLd";
import { Section } from "@/components/pages-2027/socle/Section";
import { Titre } from "@/components/pages-2027/socle/Titre";
import {
  Feuilles2027,
  FinNuit2027,
  ListePoints2027,
} from "@/components/pages-2027/ressources/commun";
import { ToolLogo } from "@/components/sections/ToolLogo";
import { STACK_CATEGORIES, type StackTool } from "@/content/stack-ia";
import {
  getComparableStackTools,
  type StackPricingTier,
  type StackToolDetail,
} from "@/content/stack-ia-details";
import { buildFaqJsonLd } from "@/lib/seo";
import { DATE_MAJ_STACK_2027, USAGE_OUTIL, VERBE_FAMILLE } from "../../_v2027/contenu-2027";
import { jsonLdOutil2027 } from "./jsonld-2027";
import { questionsOutil2027 } from "./contenu-2027";

const FORMULE: Record<StackPricingTier, string> = {
  free: "Gratuit",
  freemium: "Version gratuite et offres payantes",
  paid: "Payant",
  enterprise: "Offre entreprise",
};

/** Fiche d'un outil IA v2027 : corps serveur, aucun JavaScript client. Tout vient de `stack-ia` et `stack-ia-details`. */
export function CorpsOutil2027({ tool, detail }: { tool: StackTool; detail: StackToolDetail }) {
  const copie = tool.fr;
  const fiche = detail.fr;
  const proches = getComparableStackTools(detail);
  const categorie = STACK_CATEGORIES.find((c) => c.id === tool.category);
  const verbe = categorie ? VERBE_FAMILLE[categorie.id] : "";
  const questions = questionsOutil2027(tool, detail);
  return (
    <CadrePage2027 cle="stack-ia-outil">
      <Feuilles2027 />
      <JsonLd
        graphe={[
          ...jsonLdOutil2027(tool, detail),
          buildFaqJsonLd({ items: questions.map((x) => ({ question: x.q, answer: x.r })) }),
        ]}
      />
      <Heros2027
        fond="peche"
        fil={[
          { nom: "Accueil", href: "/" },
          { nom: "Outils IA", href: "/stack-ia" },
          { nom: tool.name, href: `/stack-ia/${tool.id}` },
        ]}
        retour={{ nom: "Outils IA", href: "/stack-ia" }}
        titre={{ avant: `${tool.name} en entreprise\u00a0: `, accent: "à quoi ça sert" }}
        bref={fiche.summary}
        bas={
          <>
            <p className="ac-pastille">Fiche outil · {verbe}</p>
            <p className="ac-act">
              <a
                className="ac-lien"
                href={tool.url}
                target="_blank"
                rel="noreferrer nofollow noopener"
              >
                Site de l’éditeur ({tool.vendor})
              </a>
            </p>
          </>
        }
        maj={
          <>
            Mis à jour le{" "}
            <time dateTime={DATE_MAJ_STACK_2027}>{dateLongue(DATE_MAJ_STACK_2027)}</time>
          </>
        }
        droite={
          <ul className="ac-pict">
            <li>
              <span className="gg-init" aria-hidden="true">
                <ToolLogo id={tool.id} />
              </span>
              <div>
                <b>{tool.name}</b>
                <span>
                  {verbe} · {USAGE_OUTIL[tool.id] ?? copie.tagline}
                </span>
              </div>
            </li>
            <li>
              <div>
                <b>Formule</b>
                <span>{FORMULE[detail.pricingTier]}</span>
              </div>
            </li>
            <li>
              <div>
                <b>Hébergement</b>
                <span>{detail.hostingRegions.join(" · ")}</span>
              </div>
            </li>
          </ul>
        }
      />

      <Section fond="sable" id="role" etiquette="t-role">
        <Titre niveau={2} texte={{ avant: "Son ", accent: "rôle" }} id="t-role" />
        <p>{copie.useCase}</p>
        <ul className="ac-pict">
          {copie.whenToUse.map((t) => (
            <li key={t}>
              <div>
                <b>{t}</b>
              </div>
            </li>
          ))}
        </ul>
      </Section>

      <Section id="limites" etiquette="t-limites">
        <Titre niveau={2} texte={{ avant: "Là où on s’en ", accent: "méfie" }} id="t-limites" />
        <ListePoints2027 items={[...fiche.cons, ...copie.whenToAvoid]} icone="alerte" />
      </Section>

      {proches.length > 0 ? (
        <Section fond="sable" id="proches" etiquette="t-proches">
          <Titre niveau={2} texte={{ avant: "Outils ", accent: "proches" }} id="t-proches" />
          <ul className="gg-outils">
            {proches.map(({ tool: p }, i) => (
              <li key={p.id}>
                <article className="gg-outil">
                  <span className={`gg-init gg-init--${(i % 5) + 2}`} aria-hidden="true">
                    <ToolLogo id={p.id} />
                  </span>
                  <div>
                    <h3>
                      <Link href={`/fr/stack-ia/${p.id}`} prefetch={false}>
                        {p.name}
                      </Link>
                    </h3>
                    <p>{USAGE_OUTIL[p.id] ?? p.fr.tagline}</p>
                  </div>
                </article>
              </li>
            ))}
          </ul>
          <p className="gg-plus">
            <Link className="ac-lien" href="/fr/comparaisons" prefetch={false}>
              Voir toutes les comparaisons d’outils IA
            </Link>
          </p>
        </Section>
      ) : null}

      <Section id="verdict" etiquette="t-verdict">
        <Titre niveau={2} texte={{ avant: "", accent: "Verdict" }} id="t-verdict" />
        <div className="gg-verdict">
          <div className="gg-fort">
            <h3>À retenir</h3>
            <ul>
              {fiche.pros.map((p) => (
                <li key={p}>{p}</li>
              ))}
            </ul>
          </div>
          <div>
            <h3>À éviter</h3>
            <ul>
              {copie.whenToAvoid.map((p) => (
                <li key={p}>{p}</li>
              ))}
            </ul>
          </div>
          <div>
            <h3>Notre avis</h3>
            <p>{fiche.axionVerdict}</p>
          </div>
        </div>
        <p className="ac-src">
          Ce verdict reflète l’usage terrain du cabinet. Aucun partenariat commercial ni
          rémunération avec l’éditeur cité.
        </p>
      </Section>

      <Section fond="sable" id="faq" etiquette="t-faq">
        <Titre niveau={2} texte={{ avant: "Vos questions sur ", accent: tool.name }} id="t-faq" />
        <Faq id={`faq-${tool.id}`} questions={questions} jsonLd={false} premiereOuverte />
      </Section>

      <FinNuit2027
        titre={{ avant: "Cet outil, ", accent: "pour quelle tâche" }}
        depuis={`stack-ia-${tool.id}`}
      />
    </CadrePage2027>
  );
}
