import Link from "next/link";
import { CadrePage2027 } from "@/components/pages-2027/socle/CadrePage2027";
import { FeuillePage2027 } from "@/components/pages-2027/socle/FeuillePages2027";
import { BoutonAppel } from "@/components/pages-2027/socle/BoutonAppel";
import { Faq } from "@/components/pages-2027/socle/Faq";
import { FilAriane } from "@/components/pages-2027/socle/FilAriane";
import { JsonLd } from "@/components/pages-2027/socle/JsonLd";
import { Section } from "@/components/pages-2027/socle/Section";
import { Titre } from "@/components/pages-2027/socle/Titre";
import type { TexteAccent } from "@/components/pages-2027/socle/texte";
import {
  DATE_MAJ_2027,
  DATE_MAJ_2027_LISIBLE,
  FICHE,
  METIERS,
  SECTEURS,
  SURCOUCHE_FICHES,
} from "./contenu-2027";
import { preparerFiche } from "./fiche-donnees";
import { Fleche, Icone } from "./Icone";
import { grapheFiche2027 } from "./jsonld-2027";

const MOTS = ["", "Un", "Deux", "Trois", "Quatre", "Cinq", "Six", "Sept", "Huit", "Neuf"];

/** Gabarit de fiche /fr/formations/<slug> v2027 : composant serveur, aucun JavaScript client. */
export function CorpsFormationFiche2027({ slug }: { slug: string }) {
  const d = preparerFiche(slug);
  if (!d) return null;
  const sur = SURCOUCHE_FICHES[slug] ?? {};
  const icone = METIERS[slug]?.icone ?? SECTEURS[slug]?.icone ?? "etincelle";
  const nbModules = d.modules.length;
  const titreModules: TexteAccent = {
    avant: `${MOTS[nbModules] ?? nbModules} `,
    accent: nbModules > 1 ? "modules" : "module",
    apres: ", du cadre à la pratique",
  };
  const titreSituations: TexteAccent = sur.titreSituations ?? {
    avant: `${MOTS[d.situations.length] ?? d.situations.length} situations du quotidien `,
    accent: d.nom,
  };
  const titreAvantApres: TexteAccent = sur.titreAvantApres ?? {
    avant: "Avant, ",
    accent: "après",
  };
  const titreFaq: TexteAccent = sur.titreFaq ?? {
    avant: "Questions sur cette ",
    accent: "formation",
  };
  const titreFin: TexteAccent = sur.titreFin ?? {
    avant: "Formez vos équipes, ",
    accent: "sur leurs dossiers",
  };
  return (
    <CadrePage2027 cle="formation-fiche">
      <FeuillePage2027 cle="formations" />
      <section className="fm-fiche" aria-labelledby="fm-h1">
        <div className="p27-in fm-hero-in">
          <div>
            <FilAriane
              items={[
                { nom: "Accueil", href: "/" },
                { nom: "Formations IA", href: "/formations" },
                { nom: d.nom, href: `/formations/${d.slug}` },
              ]}
            />
            <Titre
              niveau={1}
              texte={d.h1.accent ? { avant: d.h1.avant, accent: d.h1.accent } : d.h1.avant}
              id="fm-h1"
            />
            <p className="fm-appui" data-en-bref>
              {d.enBref}
            </p>
            <ul className="fm-pills">
              {d.pastilles.map((p) => (
                <li key={p}>{p}</li>
              ))}
            </ul>
            <div className="fm-act">
              <BoutonAppel depuis={`formation-${d.slug}`} micro />
            </div>
          </div>
          <div className="fm-badge">
            <svg viewBox="0 0 400 400" role="img" aria-label={`Formation IA ${d.nom}`}>
              <circle cx="200" cy="200" r="190" className="fm-ill-fond" />
              <circle cx="200" cy="200" r="150" className="fm-ill-anneau" />
              <circle cx="200" cy="200" r="86" className="fm-ill-centre" />
            </svg>
            <span className="fm-badge-ico" aria-hidden="true">
              <Icone nom={icone} />
            </span>
          </div>
        </div>
      </section>

      {d.avantApres ? (
        <Section id="avant-apres" etiquette="t-ab">
          <Titre niveau={2} texte={titreAvantApres} large id="t-ab" />
          <div className="fm-ab">
            <div className="fm-ab-av">
              <span className="fm-k">{FICHE.avantApres.avant}</span>
              <p>{d.avantApres.avant}</p>
            </div>
            <span className="fm-fl" aria-hidden="true">
              <Fleche />
            </span>
            <div className="fm-ab-ap">
              <span className="fm-k">{FICHE.avantApres.apres}</span>
              <p>{d.avantApres.apres}</p>
            </div>
          </div>
        </Section>
      ) : null}

      {d.situations.length > 0 ? (
        <Section fond="sable" id="usages" etiquette="t-cas">
          <Titre niveau={2} texte={titreSituations} id="t-cas" />
          <ul className="fm-cas">
            {d.situations.map((s) => (
              <li className="fm-c" key={s.titre}>
                <span className="fm-pic">
                  <Icone nom={icone} />
                </span>
                <h3 className="fm-n">{s.titre}</h3>
              </li>
            ))}
          </ul>
          <div className="fm-plus">
            <details>
              <summary>
                Le détail des {MOTS[d.situations.length]?.toLowerCase() ?? d.situations.length}{" "}
                situations
              </summary>
              <dl>
                {d.situations.map((s) => (
                  <div key={s.titre}>
                    <dt>{s.titre}</dt>
                    <dd>{s.detail}</dd>
                  </div>
                ))}
              </dl>
            </details>
          </div>
        </Section>
      ) : null}

      <Section fond="mocha" id="programme" etiquette="t-prog">
        <Titre niveau={2} texte={titreModules} id="t-prog" />
        <ol className="fm-mods">
          {d.modules.map((m) => (
            <li className="fm-m" key={m.n}>
              <b aria-hidden="true">{m.n}</b>
              <div>
                <h3>{m.titre}</h3>
                <small>Module {m.n}</small>
              </div>
            </li>
          ))}
        </ol>
        <div
          className="fm-barre"
          role="img"
          aria-label="Répartition du temps : cadre, démonstration, atelier et contrôle"
        >
          {d.barre.map((b) => (
            <span
              className={`fm-bar-${b.cle}`}
              style={{ flexGrow: b.poids }}
              data-l={b.label}
              key={b.cle}
            />
          ))}
        </div>
        <ul className="fm-legende">
          {d.barre.map((b) => (
            <li key={b.cle}>
              <i className={`fm-bar-${b.cle}`} />
              {b.label}
            </li>
          ))}
        </ul>
        <p className="fm-leg2">{FICHE.barre}</p>
      </Section>

      <Section fond="brique" id="renvoi" etiquette="t-ren">
        <div className="fm-split">
          <Titre niveau={2} texte={FICHE.renvoi.titre} id="t-ren" />
          <div className="fm-etape fm-etape--b">
            <span className="fm-k">{FICHE.renvoi.cle}</span>
            <h3 className="fm-t">
              <Link className="fm-cov" href="/fr/journee-ia" prefetch={false}>
                {FICHE.renvoi.carte}
              </Link>
            </h3>
            <p className="fm-d">{FICHE.renvoi.appui}</p>
            <span className="fm-go" aria-hidden="true">
              <Fleche />
            </span>
          </div>
        </div>
      </Section>

      <Section id="questions" etiquette="t-faq">
        <Titre niveau={2} texte={titreFaq} large id="t-faq" />
        {d.faq.length > 0 ? <Faq id="faq-fiche" questions={d.faq} jsonLd /> : null}
        <div className="fm-plus">
          <details>
            <summary>Objectifs et public</summary>
            <dl>
              {d.publicVise ? (
                <div>
                  <dt>Pour qui</dt>
                  <dd>{d.publicVise}</dd>
                </div>
              ) : null}
              {d.objectifs.length > 0 ? (
                <div>
                  <dt>À l’issue, le participant est capable de</dt>
                  <dd>
                    <ul className="fm-obj">
                      {d.objectifs.map((o) => (
                        <li key={o}>{o}</li>
                      ))}
                    </ul>
                  </dd>
                </div>
              ) : null}
              {d.benefice ? (
                <div>
                  <dt>Ce que la direction y gagne</dt>
                  <dd>{d.benefice}</dd>
                </div>
              ) : null}
            </dl>
          </details>
          <details>
            <summary>Format, matériel, évaluation et prix</summary>
            <dl>
              <div>
                <dt>Format</dt>
                <dd>{d.pratique.format}</dd>
              </div>
              {d.pratique.materiel ? (
                <div>
                  <dt>Matériel</dt>
                  <dd>{d.pratique.materiel}</dd>
                </div>
              ) : null}
              {d.pratique.evaluation ? (
                <div>
                  <dt>Évaluation des acquis</dt>
                  <dd>{d.pratique.evaluation}</dd>
                </div>
              ) : null}
              <div>
                <dt>Prix</dt>
                <dd>{FICHE.prixTexte}</dd>
              </div>
            </dl>
          </details>
        </div>
        <p className="fm-maj">
          Page mise à jour le <time dateTime={DATE_MAJ_2027}>{DATE_MAJ_2027_LISIBLE}</time> ·{" "}
          <Link href="/fr/equipe/williams" prefetch={false}>
            Williams Jullin
          </Link>
          , fondateur d’Axion-IA.com
        </p>
      </Section>

      {d.voisines.length > 0 ? (
        <Section fond="sable" id="voisines" etiquette="t-v">
          <Titre
            niveau={2}
            texte={{
              avant: "D’autres ",
              accent: d.categorie === "secteur" ? "secteurs" : "formations",
            }}
            large
            id="t-v"
          />
          <nav className="fm-voisines" aria-label="Autres formations">
            {d.voisines.map((v) => (
              <Link
                key={v.href}
                href={`/fr${v.href}`}
                prefetch={false}
                aria-label={`Formation IA ${v.nom}`}
              >
                {v.nom}
              </Link>
            ))}
            <Link href={`/fr${d.listeHref}`} prefetch={false}>
              {d.listeNom}
            </Link>
          </nav>
        </Section>
      ) : null}

      <Section fond="mocha" etiquette="t-fin">
        <div className="fm-fin">
          <Titre niveau={2} texte={titreFin} id="t-fin" />
          <BoutonAppel depuis={`formation-${d.slug}-fin`} micro />
          <nav className="fm-liens" aria-label={FICHE.fin.liens}>
            <Link href="/fr/formations" prefetch={false}>
              Toutes les formations
            </Link>
            <Link href="/fr/journee-ia" prefetch={false}>
              La Journée IA
            </Link>
          </nav>
        </div>
      </Section>
      <JsonLd graphe={grapheFiche2027(d)} />
    </CadrePage2027>
  );
}
