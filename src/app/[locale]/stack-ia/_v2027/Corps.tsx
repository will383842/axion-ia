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
  Scene2027,
} from "@/components/pages-2027/ressources/commun";
import { ToolLogo } from "@/components/sections/ToolLogo";
import { STACK_CATEGORIES, STACK_FAQS, STACK_TOOLS } from "@/content/stack-ia";
import { buildCollectionPageJsonLd, buildItemListJsonLd, SITE_URL } from "@/lib/seo";
import {
  BREF_STACK_2027,
  DATE_MAJ_STACK_2027,
  DESCRIPTION_STACK_2027,
  ECARTES_STACK_2027,
  DOCTRINE_STACK_2027,
  FAQ_STACK_2027,
  MENTION_STACK_2027,
  PILIERS_STACK_2027,
  PATH_STACK_2027,
  USAGE_OUTIL,
  VERBE_FAMILLE,
} from "./contenu-2027";

/** Liste des outils IA v2027 : corps serveur, aucun JavaScript client. Les 11 outils gardent leur fiche. */
export function CorpsStack2027() {
  const url = `${SITE_URL}/fr${PATH_STACK_2027}`;
  return (
    <CadrePage2027 cle="stack-ia">
      <Feuilles2027 />
      <JsonLd
        graphe={[
          buildCollectionPageJsonLd({
            locale: "fr",
            path: PATH_STACK_2027,
            id: `${url}#webpage`,
            name: "Outils IA en entreprise",
            inLanguage: "fr-FR",
            isPartOf: { "@id": `${SITE_URL}/fr#website` },
            description: DESCRIPTION_STACK_2027,
            abstract: BREF_STACK_2027,
            speakable: { selectors: ["#hero-heading", "[data-en-bref]"] },
            mainEntity: { "@id": `${url}#outils` },
            dateModified: DATE_MAJ_STACK_2027,
          }),
          {
            ...buildItemListJsonLd({
              locale: "fr",
              path: PATH_STACK_2027,
              name: "Fiches outils",
              items: STACK_TOOLS.map((t, i) => ({
                position: i + 1,
                name: t.name,
                url: `${SITE_URL}/fr/stack-ia/${t.id}`,
                description: USAGE_OUTIL[t.id] ?? t.fr.tagline,
              })),
            }),
            "@id": `${url}#outils`,
          },
        ]}
      />
      <Heros2027
        fond="peche"
        fil={[
          { nom: "Accueil", href: "/" },
          { nom: "Outils IA", href: PATH_STACK_2027 },
        ]}
        retour={{ nom: "Accueil", href: "" }}
        titre={{
          avant: "Outils IA en entreprise : ",
          accent: "lesquels vous font gagner du temps ?",
        }}
        bref={BREF_STACK_2027}
        bas={<p className="ac-pastille">Pensé par usage, pas par marque</p>}
        maj={
          <>
            Mis à jour le{" "}
            <time dateTime={DATE_MAJ_STACK_2027}>{dateLongue(DATE_MAJ_STACK_2027)}</time>
          </>
        }
        droite={
          <Scene2027
            nom="implementation"
            alt="Illustration : un atelier avec un classeur validé par une coche"
            prioritaire
          />
        }
      />

      <Section fond="sable" id="outils" etiquette="t-outils">
        <Titre niveau={2} texte={{ avant: "Les outils, par ", accent: "usage" }} id="t-outils" />
        {STACK_CATEGORIES.map((c) => (
          <div className="gg-fam" key={c.id}>
            <h3 className="gg-verbe">{VERBE_FAMILLE[c.id]}</h3>
            <ul className="gg-outils">
              {STACK_TOOLS.filter((t) => t.category === c.id).map((t) => {
                const rang = STACK_TOOLS.indexOf(t) + 1;
                return (
                  <li key={t.id}>
                    <article className="gg-outil">
                      <span
                        className={`gg-init gg-init--${((rang - 1) % 6) + 1}`}
                        aria-hidden="true"
                      >
                        <ToolLogo id={t.id} />
                      </span>
                      <div>
                        <h4>
                          <Link href={`/fr/stack-ia/${t.id}`} prefetch={false}>
                            {t.name}
                          </Link>
                        </h4>
                        <p>{USAGE_OUTIL[t.id] ?? t.fr.tagline}</p>
                      </div>
                    </article>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </Section>

      <Section id="ecartes" etiquette="t-ecartes">
        <Titre niveau={2} texte={{ avant: "Ce qu’on a ", accent: "écarté" }} id="t-ecartes" />
        <ListePoints2027 items={ECARTES_STACK_2027} />
      </Section>

      <Section fond="sable" id="faq" etiquette="t-faq">
        <Titre
          niveau={2}
          texte={{ avant: "Questions sur le choix des ", accent: "outils" }}
          id="t-faq"
        />
        <Faq id="faq-stack" questions={FAQ_STACK_2027} premiereOuverte />
      </Section>

      <Section id="doctrine" etiquette="t-doctrine">
        <Titre
          niveau={2}
          texte={{ avant: "Notre doctrine, en ", accent: "détail" }}
          id="t-doctrine"
        />
        <details className="gg-det" name="stack-plus">
          <summary>Une doctrine, pas un comparatif</summary>
          <p>{DOCTRINE_STACK_2027}</p>
          <ol>
            {PILIERS_STACK_2027.map((x) => (
              <li key={x.titre}>
                <strong>{x.titre}.</strong> {x.texte}
              </li>
            ))}
          </ol>
        </details>
        {STACK_FAQS.map((f) => (
          <details className="gg-det" name="stack-plus" key={f.id}>
            <summary>{f.fr.question}</summary>
            <p>{f.fr.answer}</p>
          </details>
        ))}
        <details className="gg-det" name="stack-plus">
          <summary>Transparence sur les éditeurs cités</summary>
          <p>{MENTION_STACK_2027}</p>
        </details>
        <p className="ac-plus">
          <Link className="ac-lien" href="/fr/formations" prefetch={false}>
            Voir nos formations
          </Link>{" "}
          ·{" "}
          <Link className="ac-lien" href="/fr/audit/tpe-1-jour" prefetch={false}>
            Auditer les outils que vous utilisez déjà
          </Link>
        </p>
      </Section>

      <FinNuit2027
        titre={{ avant: "Quel outil pour ", accent: "quelle tâche" }}
        depuis="stack-ia"
      />
    </CadrePage2027>
  );
}
