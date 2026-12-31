import Link from "next/link";
import { parrainageActif } from "@/lib/partenaires/offres-visibles";
import { CadrePage2027 } from "@/components/pages-2027/socle/CadrePage2027";
import { Faq } from "@/components/pages-2027/socle/Faq";
import { JsonLd } from "@/components/pages-2027/socle/JsonLd";
import { Section } from "@/components/pages-2027/socle/Section";
import { Titre } from "@/components/pages-2027/socle/Titre";
import {
  FeuillesPartenairesHorsBlog,
  FinParrainage,
} from "@/components/partenaires/EncartsParrainage";
import { AppelFinal2027, Bref2027, Feuille2027, Heros2027, dateLisible } from "../../_v2027/commun";
import {
  DATE_CONSULTATION_SOURCES,
  FICHES_2027,
  MAJ_COMPARATIFS_2027,
  SLUGS_2027,
  titreFiche,
  type Option2027,
} from "../../_v2027/contenu-2027";
import { PICTOS_VERSUS, Picto, VisuelVersus } from "../../_v2027/visuels/Visuels";
import { jsonLdFiche2027 } from "./jsonld-2027";

function Carte({ o, cote, pic }: { o: Option2027; cote: "a" | "b"; pic: string }) {
  return (
    <article className={`cx-opt cx-opt--${cote}`}>
      <div className="cx-opt-t">
        <span className={`cx-pic ${cote === "a" ? "t" : "j"}`}>
          <Picto nom={pic} />
        </span>
        <div>
          <h3>{o.nom}</h3>
          <p className="cx-ex">{o.exemple}</p>
        </div>
      </div>
      <dl>
        <div>
          <dt>Pour qui</dt>
          <dd>{o.pourQui}</dd>
        </div>
        <div>
          <dt className="cx-fort">
            <i aria-hidden="true">+</i>Point fort
          </dt>
          <dd>{o.fort}</dd>
        </div>
        <div>
          <dt className="cx-lim">
            <i aria-hidden="true">−</i>Limite
          </dt>
          <dd>{o.limite}</dd>
        </div>
      </dl>
    </article>
  );
}

/** Fiche d'un comparatif v2027 : options à armes égales, tableau de critères, verdicts, sources, limites, FAQ. */
export function CorpsFiche2027({
  slug,
  maintenant = new Date(),
}: {
  slug: string;
  /** Date de référence des primes partenaires (essais). */
  maintenant?: Date;
}) {
  const f = FICHES_2027[slug];
  if (!f) return null;
  const titre = titreFiche(slug);
  const court = titre.replace(/\s*:\s*que choisir\s*\?\s*$/i, "");
  const pics = PICTOS_VERSUS[Math.max(0, SLUGS_2027.indexOf(slug))] ?? ["logiciel", "mesure"];
  const autres = SLUGS_2027.filter((s) => s !== slug);
  return (
    <CadrePage2027 cle="comparatif-fiche">
      <Feuille2027 />
      <JsonLd graphe={jsonLdFiche2027(slug)} />
      <Heros2027
        fil={[
          { nom: "Accueil", href: "/" },
          { nom: "Comparatifs IA", href: "/comparaisons" },
          { nom: court, href: `/comparaisons/${slug}` },
        ]}
        pastille={["Comparatif"]}
        titre={{ avant: f.titreAvant, accent: "que choisir", apres: "\u00a0?" }}
        interet={f.interet}
        actions={
          <a className="p27-btn" href="#criteres">
            Voir le tableau
          </a>
        }
        maj={
          <>
            Mis à jour le{" "}
            <time dateTime={MAJ_COMPARATIFS_2027}>{dateLisible(MAJ_COMPARATIFS_2027)}</time>
          </>
        }
        visuel={<VisuelVersus gauche={f.optionA.nom} droite={f.optionB.nom} />}
      />
      <Bref2027 texte={f.bref} />

      <Section id="options" etiquette="t-opt">
        <Titre
          niveau={2}
          texte={{ avant: "Deux options, ", accent: "à armes égales" }}
          id="t-opt"
        />
        <div className="cx-opts">
          <Carte o={f.optionA} cote="a" pic={pics[0]} />
          <span className="cx-ou" aria-hidden="true">
            ou
          </span>
          <Carte o={f.optionB} cote="b" pic={pics[1]} />
        </div>
      </Section>

      <Section fond="sable" id="criteres" etiquette="t-crit">
        <Titre
          niveau={2}
          texte={{
            avant: `${f.criteres.length === 6 ? "Six" : String(f.criteres.length)} critères, `,
            accent: "côte à côte",
          }}
          id="t-crit"
        />
        <table className="cx-tab">
          <caption className="cx-sr">
            Comparaison : {f.optionA.nom} et {f.optionB.nom}, critère par critère
          </caption>
          <thead>
            <tr>
              <th scope="col">Critère</th>
              <th scope="col">{f.optionA.nom}</th>
              <th scope="col">{f.optionB.nom}</th>
            </tr>
          </thead>
          <tbody>
            {f.criteres.map((c) => (
              <tr key={c.critere}>
                <th scope="row">{c.critere}</th>
                <td data-o={f.optionA.nom}>{c.a}</td>
                <td data-o={f.optionB.nom}>{c.b}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Section>

      <Section fond="peche" id="choisir" etiquette="t-v">
        <Titre
          niveau={2}
          texte={{ avant: "Quand choisir ", accent: "quoi", apres: "\u00a0?" }}
          id="t-v"
        />
        <ul className="cx-verdicts">
          {f.verdicts.map((v) => (
            <li key={v.si} className="cx-v">
              <p className="cx-si">
                <b>Si</b>
                {v.si}
              </p>
              <p className="cx-alors">{v.alors}</p>
            </li>
          ))}
        </ul>
        <p className="cx-suite-lien">
          <Link className="cx-lien" href="/fr/journee-ia" prefetch={false}>
            Un doute ? Voir la Journée IA
          </Link>
        </p>
      </Section>

      <Section fond="mocha" id="sources" etiquette="t-src">
        <Titre niveau={2} texte={{ avant: "Nos sources et nos ", accent: "limites" }} id="t-src" />
        <div className="cx-src">
          <details className="cx-plie" open>
            <summary>Sources consultées</summary>
            <div>
              <ol>
                {f.sources.map((s) => (
                  <li key={s.url}>
                    <a href={s.url} rel="noopener">
                      {s.nom}
                    </a>
                    <small>
                      {s.note}
                      {DATE_CONSULTATION_SOURCES ? (
                        <>
                          {" "}
                          · consultée le{" "}
                          <time dateTime={DATE_CONSULTATION_SOURCES}>
                            {dateLisible(DATE_CONSULTATION_SOURCES)}
                          </time>
                        </>
                      ) : null}
                    </small>
                  </li>
                ))}
              </ol>
              <p>
                <Link className="cx-lien" href="/fr/charte-editoriale" prefetch={false}>
                  Notre charte éditoriale
                </Link>
              </p>
            </div>
          </details>
          <div className="cx-limites">
            <h3>Ce que ce comparatif ne dit&nbsp;pas</h3>
            <ul>
              {f.limites.map((l) => (
                <li key={l}>{l}</li>
              ))}
            </ul>
          </div>
        </div>
      </Section>

      <Section id="faq" etiquette="t-faq">
        <div className="cx-faq-g">
          <Titre
            niveau={2}
            texte={{ avant: "Vos questions sur ce ", accent: "choix" }}
            id="t-faq"
            large
          />
          <Faq id={`faq-${slug}`} questions={f.faq} premiereOuverte />
        </div>
        {/* Carte de fin seule : jamais Systeme.io sur un comparatif. */}
        {parrainageActif() ? <FeuillesPartenairesHorsBlog /> : null}
        <FinParrainage maintenant={maintenant} cible sansMontant feuille={false} />
      </Section>

      <Section fond="sable" id="autres" etiquette="t-autres">
        <Titre niveau={2} texte={{ avant: "Autres ", accent: "comparatifs" }} id="t-autres" />
        <ul className="cx-autres">
          {autres.map((s) => (
            <li key={s}>
              <Link href={`/fr/comparaisons/${s}`} prefetch={false}>
                <span>{titreFiche(s)}</span>
                <Picto nom="fleche" />
              </Link>
            </li>
          ))}
          <li>
            <Link href="/fr/comparaisons" prefetch={false}>
              <span>Tous les comparatifs</span>
              <Picto nom="fleche" />
            </Link>
          </li>
        </ul>
      </Section>

      <AppelFinal2027
        titre={{ avant: "Quel est ", accent: "votre", apres: " besoin\u00a0?" }}
        depuis={`comparatif-${slug}`}
      />
    </CadrePage2027>
  );
}
