/**
 * Gabarit de fiche /fr/formations/<slug> v2027 : composant SERVEUR, aucun JavaScript client. Balisage et feuille de la
 * MAQUETTE (`20-formations/maquette-fiche-formation.html`, exemple rempli « IA pour les RH », décision de Will du
 * 19/12/2026), feuille `formations.css` sous `.p27`. Les textes viennent du catalogue (nettoyé de toute durée) et de
 * la surcouche de la fiche (`SURCOUCHE_FICHES`).
 */
import Link from "next/link";
import { Fragment } from "react";

import { CadrePage2027 } from "@/components/pages-2027/socle/CadrePage2027";
import { FeuillePage2027 } from "@/components/pages-2027/socle/FeuillePages2027";
import { JsonLd } from "@/components/pages-2027/socle/JsonLd";

import { ECHANGE_GRATUIT, FaqMq, Fil, Maj, Nuit } from "../../audit/_v2027/pieces";
import { FICHE, METIERS, SECTEURS, SURCOUCHE_FICHES } from "./contenu-2027";
import { preparerFiche } from "./fiche-donnees";
import { AVANT_APRES, GO2, PICTOS, SITUATIONS } from "./icones";
import { grapheFiche2027 } from "./jsonld-2027";

const MOTS = ["", "Un", "Deux", "Trois", "Quatre", "Cinq", "Six", "Sept", "Huit", "Neuf"];
const SOUL = (
  <svg viewBox="0 0 200 14" preserveAspectRatio="none" aria-hidden="true">
    <path
      d="M3 9C30 3 60 12 100 6S170 4 197 8"
      fill="none"
      stroke="var(--color-pep-braise)"
      strokeWidth="3"
      strokeLinecap="round"
      vectorEffect="non-scaling-stroke"
    />
  </svg>
);
const FLECHE = (
  <svg aria-hidden="true" focusable="false" viewBox="0 0 24 24">
    <path
      d="M5 12h14M13 6l6 6-6 6"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

/** Apostrophes droites du catalogue → apostrophes typographiques de la maquette. */
const typo = (t: string) =>
  t
    .replace(/(\p{L})'(\p{L})/gu, "$1’$2")
    .replace("méthode AXION", "méthode Axion")
    .replace("support d’onboarding", "support d’accueil");

export function CorpsFormationFiche2027({ slug }: { slug: string }) {
  const d = preparerFiche(slug);
  if (!d) return null;
  const sur = SURCOUCHE_FICHES[slug] ?? {};
  const nbModules = d.modules.length;
  const titreModules = sur.titreModules ?? {
    avant: `${MOTS[nbModules] ?? nbModules} `,
    accent: nbModules > 1 ? "modules" : "module",
  };
  const titreSituations = sur.titreSituations ?? {
    avant: `${MOTS[d.situations.length] ?? d.situations.length} situations du quotidien `,
    accent: d.nom,
  };
  const titreAvantApres = sur.titreAvantApres ?? { avant: "Avant, ", accent: "après" };
  const titreFaq = sur.titreFaq ?? { avant: "Questions sur cette ", accent: "formation" };
  const titreFin = sur.titreFin ?? { avant: "Formez vos équipes, ", accent: "sur leurs dossiers" };
  const categorieVoisines =
    d.categorie === "metier" ? "métiers" : d.categorie === "secteur" ? "secteurs" : "formations";
  const fil = [
    { nom: "Accueil", href: "/" },
    { nom: "Formations IA", href: "/formations" },
    { nom: d.nomLong, href: `/formations/${d.slug}` },
  ];
  const maxBarre = [...d.barre].sort((a, b) => b.poids - a.poids)[0];
  return (
    <CadrePage2027 cle="formation-fiche">
      <FeuillePage2027 cle="formations" />
      <section className="fm-fiche" aria-labelledby="hero-heading">
        <div className="in">
          <div>
            <Fil items={fil} />
            <h1 className="h1" id="hero-heading">
              {d.h1.avant}
              {d.h1.accent ? (
                <span className="soul">
                  <em className="acc">{d.h1.accent}</em>
                  {SOUL}
                </span>
              ) : null}
            </h1>
            {d.appui ? <p className="appui">{d.appui}</p> : null}
            <p className="appui-long" data-en-bref="">
              {d.enBref}
            </p>
            <div className="fm-pills">
              {d.pastilles.map((p) => (
                <i key={p}>{p}</i>
              ))}
            </div>
            <div className="fm-act">
              <Link className="btn-p" href="/fr/appel?depuis=formation-fiche-hero" prefetch={false}>
                Réserver un appel {FLECHE}
              </Link>
              <p className="micro">{ECHANGE_GRATUIT}</p>
            </div>
          </div>
          <figure className="h2l-vis" aria-hidden="true">
            {/* eslint-disable-next-line @next/next/no-img-element -- SVG statique de la maquette, dimensions réservées */}
            <img
              src="/refonte/pages/formations/carte-formations.svg"
              alt=""
              width="480"
              height="320"
              decoding="async"
              fetchPriority="high"
            />
          </figure>
        </div>
      </section>

      {d.avantApres ? (
        <section className="band serre" id="avant-apres" aria-labelledby="t-ab">
          <div className="in">
            <div className="tete">
              <h2 className="h2 large" id="t-ab">
                {titreAvantApres.avant}
                <em className="acc">{titreAvantApres.accent}</em>
              </h2>
            </div>
            <div className="fm-ab">
              <div className="av">
                {AVANT_APRES[0]?.()}
                <span className="k">{FICHE.avantApres.avant}</span>
                <p>{typo(d.avantApres.avant)}</p>
              </div>
              <span className="fl" aria-hidden="true">
                {AVANT_APRES[1]?.()}
              </span>
              <div className="ap">
                {AVANT_APRES[2]?.()}
                <span className="k">{FICHE.avantApres.apres}</span>
                <p>{typo(d.avantApres.apres)}</p>
              </div>
            </div>
          </div>
        </section>
      ) : null}

      {d.situations.length > 0 ? (
        <section className="band sable" id="usages" aria-labelledby="t-cas">
          <div className="in">
            <div className="tete">
              <h2 className="h2" id="t-cas">
                {titreSituations.avant}
                <em className="acc">{titreSituations.accent}</em>
              </h2>
            </div>
            <ul className="fm-cas">
              {d.situations.map((s, i) => {
                const Ico = SITUATIONS[i % SITUATIONS.length];
                return (
                  <li className="fm-c" key={s.titre}>
                    <span className="pic">{Ico ? <Ico /> : null}</span>
                    <h3 className="n">{typo(s.titre)}</h3>
                  </li>
                );
              })}
            </ul>
            <div className="fm-plus" style={{ marginTop: "var(--s-5)" }}>
              <details>
                <summary>
                  Le détail des{" "}
                  {(MOTS[d.situations.length] ?? "").toLowerCase() || d.situations.length}{" "}
                  situations
                </summary>
                <dl>
                  {d.situations.map((s) => (
                    <Fragment key={s.titre}>
                      <dt>{typo(s.titre)}</dt>
                      <dd>{typo(s.detail)}</dd>
                    </Fragment>
                  ))}
                </dl>
              </details>
            </div>
          </div>
        </section>
      ) : null}

      {d.modules.length > 0 ? (
        <section className="band mocha" id="programme" aria-labelledby="t-prog">
          <div className="in">
            <div className="tete">
              <h2 className="h2" id="t-prog">
                {titreModules.avant}
                <em className="acc">{titreModules.accent}</em>
              </h2>
            </div>
            <div className="fm-prog">
              <ol className="fm-mods">
                {d.modules.map((m) => (
                  <li className="fm-m" key={m.n}>
                    <b aria-hidden="true">{m.n}</b>
                    <div>
                      <h3>{typo(m.titre)}</h3>
                      <small>Module {m.n}</small>
                    </div>
                  </li>
                ))}
              </ol>
              {d.barre.length > 0 ? (
                <>
                  <div
                    className="fm-barre"
                    role="img"
                    aria-label="Répartition du temps : cadre, démonstration, atelier (la plus grande part) et contrôle"
                  >
                    {d.barre.map((b) => (
                      <span
                        key={b.cle}
                        className={
                          b.cle === "cadre"
                            ? "c"
                            : b.cle === "demo"
                              ? "d"
                              : b.cle === "atelier"
                                ? "p"
                                : "v"
                        }
                        style={{ flex: b.poids }}
                        data-l={b.label}
                      />
                    ))}
                  </div>
                  <ul className="fm-legende">
                    {d.barre.map((b) => (
                      <li key={b.cle}>
                        <i
                          className={
                            b.cle === "cadre"
                              ? "c"
                              : b.cle === "demo"
                                ? "d"
                                : b.cle === "atelier"
                                  ? "p"
                                  : "v"
                          }
                        />
                        {b.label}
                      </li>
                    ))}
                  </ul>
                  {maxBarre?.cle === "atelier" ? <p className="fm-leg2">{FICHE.barre}</p> : null}
                </>
              ) : null}
            </div>
          </div>
        </section>
      ) : null}

      <section className="band brique serre" id="renvoi" aria-labelledby="t-ren">
        <div className="in fm-split">
          <div className="tete" style={{ margin: 0 }}>
            <h2 className="h2" id="t-ren">
              {FICHE.renvoi.titre.avant}
              <em className="acc">{FICHE.renvoi.titre.accent}</em>
              {FICHE.renvoi.titre.apres}
            </h2>
          </div>
          <div className="fm-etape b">
            <span className="k">{FICHE.renvoi.cle}</span>
            <h3 className="t">
              <Link className="cov" href="/fr/journee-ia" prefetch={false}>
                {FICHE.renvoi.carte}
              </Link>
            </h3>
            <p className="d">{FICHE.renvoi.appui}</p>
            <span className="go2" aria-hidden="true">
              {GO2[0]?.()}
            </span>
          </div>
        </div>
      </section>

      <section className="band" id="questions" aria-labelledby="t-faq">
        <div className="in">
          <div className="tete">
            <h2 className="h2 large" id="t-faq">
              {titreFaq.avant}
              <em className="acc">{titreFaq.accent}</em>
            </h2>
          </div>
          {d.faq.length > 0 ? <FaqMq plie questions={d.faq} /> : null}
          <div className="fm-plus" style={{ marginTop: "var(--s-3)" }}>
            <details>
              <summary>Objectifs et public</summary>
              <dl>
                {d.publicVise ? (
                  <>
                    <dt>Pour qui</dt>
                    <dd>{typo(d.publicVise)}</dd>
                  </>
                ) : null}
                {d.objectifs.length > 0 ? (
                  <>
                    <dt>À l’issue, le participant est capable de</dt>
                    <dd>
                      <ul className="fm-obj">
                        {d.objectifs.map((o) => (
                          <li key={o}>{typo(o)}</li>
                        ))}
                      </ul>
                    </dd>
                  </>
                ) : null}
                {d.benefice ? (
                  <>
                    <dt>Ce que la direction y gagne</dt>
                    <dd>{typo(d.benefice)}</dd>
                  </>
                ) : null}
              </dl>
            </details>
            <details>
              <summary>Format, matériel, évaluation et prix</summary>
              <dl>
                <dt>Format</dt>
                <dd>{typo(d.pratique.format)}</dd>
                {d.pratique.materiel ? (
                  <>
                    <dt>Matériel</dt>
                    <dd>{typo(d.pratique.materiel)}</dd>
                  </>
                ) : null}
                {d.pratique.evaluation ? (
                  <>
                    <dt>Évaluation des acquis</dt>
                    <dd>{typo(d.pratique.evaluation)}</dd>
                  </>
                ) : null}
                <dt>Accessibilité</dt>
                <dd>
                  Formation accessible aux personnes en situation de handicap : le référent handicap
                  d’Axion-IA.com étudie avec vous toute demande d’adaptation.
                </dd>
                <dt>Prix</dt>
                <dd>{FICHE.prixTexte}</dd>
              </dl>
            </details>
          </div>
          <Maj />
        </div>
      </section>

      {d.voisines.length > 0 ? (
        <section className="band sable serre" id="voisines" aria-labelledby="t-v">
          <div className="in">
            <div className="tete">
              <h2 className="h2 large" id="t-v">
                D’autres <em className="acc">{categorieVoisines}</em>
              </h2>
            </div>
            <nav
              className="fm-voisines"
              aria-label={`Autres formations par ${categorieVoisines.replace(/s$/, "")}`}
            >
              {d.voisines.map((v) => {
                const slugV = v.href.split("/").pop() ?? "";
                const nomIcone = METIERS[slugV]?.icone ?? SECTEURS[slugV]?.icone;
                const Picto = nomIcone ? PICTOS[nomIcone] : undefined;
                return (
                  <Link key={v.href} href={`/fr${v.href}`} prefetch={false}>
                    {Picto ? <Picto /> : null}
                    {v.nom}
                  </Link>
                );
              })}
              <Link href={`/fr${d.listeHref}`} prefetch={false}>
                {d.listeNom}
              </Link>
            </nav>
          </div>
        </section>
      ) : null}

      <Nuit
        titre={
          <>
            {titreFin.avant}
            <em className="acc">{titreFin.accent}</em>
            {"apres" in titreFin ? (titreFin as { apres?: string }).apres : null}
          </>
        }
        liens={[
          { nom: "Toutes les formations", href: "/fr/formations" },
          { nom: "La Journée IA", href: "/fr/journee-ia" },
        ]}
        dossier="formations"
        depuis="formation-fiche-fin"
      />
      <JsonLd graphe={grapheFiche2027(d)} />
    </CadrePage2027>
  );
}
