/**
 * Le Simulateur de gains, corps v2027 : composant SERVEUR, aucun JavaScript client nouveau.
 * Rendu seulement si `pageNouvelle("simulateur", locale)` (aperçu admin, ou clé à « nouvelle »).
 *
 * Premier écran = celui de la maquette : fil, titre, phrase citable, puis un APERÇU de la première question (liens, pas
 * de faux calcul). Un clic sur un choix ou sur « Lancer la simulation » ouvre l'outil réel `SimulatorFlow`
 * (`#simulateur`, sélecteur CSS `:target`, 0 JS) ; un lien partagé (`?r=`) ouvre directement l'outil. `SimulatorFlow`
 * est RÉUTILISÉ TEL QUEL. Aucun chiffre de résultat hors de l'outil ; les nombres du modèle viennent de `ROI_MODEL_CONSTANTS`.
 * CSS : `public/refonte/pages/simulateur.css` (fichier statique, sous `.p27 .roi27`), lié par `FeuillePage2027`.
 */
import Link from "next/link";

import { InfographiesDeLaPage } from "@/components/epingles/InfographiesDeLaPage";
import { SimulatorFlow } from "@/components/roi/v2/SimulatorFlow";
import { BoutonAppel } from "@/components/pages-2027/socle/BoutonAppel";
import { CadrePage2027 } from "@/components/pages-2027/socle/CadrePage2027";
import { FeuillePage2027 } from "@/components/pages-2027/socle/FeuillePages2027";
import { JsonLd } from "@/components/pages-2027/socle/JsonLd";
import { buildBreadcrumbJsonLd } from "@/lib/seo";
import { decodeAnswers, REPORT_QUERY_PARAM, ROI_QUERY_PARAM } from "@/lib/roi/encode";

import {
  APPEL_FINAL,
  CLE_PAGE,
  COUTS,
  DATE_MAJ_ISO,
  DEMO,
  ENSUITE,
  EN_BREF,
  FAQ,
  FAQ_D_EMBLEE,
  FIL,
  FORMULE,
  FORMULE_RESULTAT,
  GRANDS_NOMBRES,
  H1,
  HYPOTHESES,
  PHRASE_LIMITES,
  PICTOS_FORMULE,
  PICTOS_RAPPORT,
  RAPPORT,
  VIGNETTE,
  type QuestionSimulateur,
} from "./contenu-2027";
import { jsonLdSimulateur2027 } from "./jsonld-2027";
import { Picto } from "./pictos-2027";

type ParamsRecherche = Record<string, string | string[] | undefined>;

function dateLisible(iso: string): string {
  return new Date(iso).toLocaleDateString("fr-FR", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
}

function Question({ x, premiere = false }: { x: QuestionSimulateur; premiere?: boolean }) {
  return (
    <details data-m={premiere ? "" : undefined}>
      <summary data-faq-q>
        <span>{x.q}</span>
      </summary>
      <div className="rep" data-faq-a>
        <p>{x.r}</p>
        {x.lien ? (
          <p>
            <Link href={`/fr${x.lien.href}`} prefetch={false}>
              {x.lien.libelle}
            </Link>
          </p>
        ) : null}
      </div>
    </details>
  );
}

export async function CorpsSimulateur2027({
  searchParams,
}: {
  searchParams: Promise<ParamsRecherche>;
}) {
  // Reprise d'un lien partagé (même lecture que l'ancienne page) : réponses décodées de l'URL.
  const sp = await searchParams;
  const brut = typeof sp[ROI_QUERY_PARAM] === "string" ? sp[ROI_QUERY_PARAM] : null;
  const reponses = decodeAnswers(brut);
  const rapportOuvert = sp[REPORT_QUERY_PARAM] === "1" && reponses !== null;

  const premieres = FAQ.slice(0, FAQ_D_EMBLEE);
  const autres = FAQ.slice(FAQ_D_EMBLEE);
  const dernier = FIL.length - 1;

  return (
    <CadrePage2027 cle={CLE_PAGE}>
      <FeuillePage2027 cle={CLE_PAGE} />
      <JsonLd graphe={jsonLdSimulateur2027()} />
      <JsonLd
        graphe={[
          buildBreadcrumbJsonLd({
            locale: "fr",
            items: FIL.map((i) => ({ name: i.nom, href: i.href })),
          }),
        ]}
      />
      <div className="roi27 k-pg">
        {/* 1. Premier écran : titre, phrase citable, aperçu de la première question (ou l'outil réel) */}
        <section className="band mocha k-hero s-hero" aria-labelledby="hero-heading">
          <div className="in">
            <div>
              <nav aria-label="Fil d’Ariane">
                <ol className="k-fil">
                  {FIL.map((it, i) => (
                    <li key={it.href}>
                      {i === dernier ? (
                        <span aria-current="page">{it.nom}</span>
                      ) : (
                        <Link href={`/fr${it.href === "/" ? "" : it.href}`} prefetch={false}>
                          {it.nom}
                        </Link>
                      )}
                    </li>
                  ))}
                </ol>
              </nav>
              <h1 className="k-h1" id="hero-heading">
                {H1.avant}
                <em className="acc">{H1.accent}</em>
                {H1.apres}
              </h1>
              <p className="k-bref" data-en-bref>
                {EN_BREF}
              </p>
              <p className="k-maj">
                Mis à jour le{" "}
                <time dateTime={DATE_MAJ_ISO.slice(0, 10)}>{dateLisible(DATE_MAJ_ISO)}</time>
              </p>
            </div>
            <div className="s-col">
              <div
                className={`sm-outil ${reponses !== null ? "sm-outil--ouvert" : ""}`}
                id="simulateur"
              >
                <SimulatorFlow
                  locale="fr"
                  initialAnswers={reponses}
                  initialShowReport={rapportOuvert}
                  tone="dark"
                />
              </div>
              <div className="s-demo" role="region" aria-label="Simulateur : aperçu des questions">
                <div className="s-prog">
                  <i className="on" />
                  <i />
                  <i />
                  <b>{DEMO.progression}</b>
                </div>
                <div className="s-qa">
                  <p className="s-q" id="sq0">
                    {DEMO.q}
                  </p>
                  <p className="s-aide">{DEMO.aide}</p>
                  <ul className="s-choix" aria-labelledby="sq0">
                    {DEMO.choix.map((c, i) => (
                      <li key={c}>
                        <a
                          href="#simulateur"
                          className={i === DEMO.choix.length - 1 ? "nsp" : undefined}
                        >
                          {c}
                        </a>
                      </li>
                    ))}
                  </ul>
                </div>
                <p className="s-note">{DEMO.note}</p>
                <div className="s-fin">
                  <p className="s-q">{DEMO.fin.titre}</p>
                  <ul className="s-sq">
                    {DEMO.fin.lignes.map((l) => (
                      <li key={l}>
                        {l}
                        <i />
                      </li>
                    ))}
                  </ul>
                  <p className="s-note">{DEMO.fin.note}</p>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 2. Comment ça se calcule */}
        <section className="band peche" id="calcul" aria-labelledby="t-ca">
          <div className="in">
            <div className="k-sec-h">
              <h2 className="h2" id="t-ca">
                Comment ça se <em className="acc">calcule</em>
              </h2>
              <p className="st m-clip">Quatre éléments, multipliés.</p>
            </div>
            <ul className="s-form">
              {FORMULE.map((f, i) => (
                <li key={f.nom}>
                  <span className="ic">
                    <Picto nom={PICTOS_FORMULE[i] ?? "chart"} />
                  </span>
                  <b>{f.nom}</b>
                  <span className="d">{f.detail}</span>
                </li>
              ))}
            </ul>
            <p className="s-res">
              <svg width="28" height="28" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
                <g
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.75"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M13 3L5 14h6l-1 7 8-11h-6z" />
                </g>
                <circle className="ac" cx="17" cy="6" r="2" />
              </svg>{" "}
              <span>
                {FORMULE_RESULTAT.avant}
                <em>{FORMULE_RESULTAT.mot1}</em>
                {FORMULE_RESULTAT.milieu}
                <em>{FORMULE_RESULTAT.mot2}</em>
              </span>
            </p>
          </div>
        </section>

        {/* 3. Ce que contient le rapport : vignette décorative + cinq cartes, jamais un chiffre */}
        <section className="band safran" id="rapport" aria-labelledby="t-ra">
          <div className="in">
            <div className="k-sec-h">
              <h2 className="h2" id="t-ra">
                Ce que contient votre <em className="acc">rapport</em>
              </h2>
            </div>
            <div className="s-rap2">
              <div className="s-vign" aria-hidden="true">
                <div className="vh">
                  <b>{VIGNETTE.titre}</b>
                  <span>{VIGNETTE.mention}</span>
                </div>
                {VIGNETTE.lignes.map(([a, b]) => (
                  <div className="vl" key={a}>
                    <span>{a}</span>
                    <i>{b}</i>
                  </div>
                ))}
                {VIGNETTE.taches.map(([n, a]) => (
                  <div className="vt" key={n}>
                    <b>{n}</b>
                    <span>{a}</span>
                    <i>x h</i>
                  </div>
                ))}
                <div className="vv">
                  {VIGNETTE.vagues.map((v) => (
                    <u key={v}>{v}</u>
                  ))}
                </div>
              </div>
              <ul
                className="s-rap m-car"
                aria-label="Ce que contient votre rapport : faire défiler"
                tabIndex={0}
              >
                {RAPPORT.map((r, i) => (
                  <li key={r.titre}>
                    <article>
                      <span className="ic">
                        <Picto nom={PICTOS_RAPPORT[i] ?? "flag"} />
                      </span>
                      <h3>{r.titre}</h3>
                      <p>{r.texte}</p>
                    </article>
                  </li>
                ))}
              </ul>
              <div className="m-pts" aria-hidden="true">
                {RAPPORT.map((r) => (
                  <i key={r.titre} />
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* 4. Limites : une phrase, la Journée IA mesure ensuite */}
        <section className="band mocha" id="limites" aria-labelledby="t-no">
          <div className="in">
            <p className="h2" id="t-no">
              {PHRASE_LIMITES}
            </p>
          </div>
        </section>

        {/* 5. Gains moins coûts */}
        <section className="band" id="calcul-complet" aria-labelledby="t-cc">
          <div className="in">
            <div className="k-sec-h">
              <h2 className="h2" id="t-cc">
                Gains moins <em className="acc">coûts</em>
              </h2>
              <p className="st m-clip">Retirez les coûts des gains.</p>
            </div>
            <div className="s-net">
              <div className="n1">
                <b>Gains</b>
                <span>heures × coût horaire</span>
              </div>
              <span className="op" aria-hidden="true">
                −
              </span>
              <ul className="s-couts">
                {COUTS.map((c) => (
                  <li key={c.libelle}>
                    <span className="ic">
                      <Picto nom={c.picto} />
                    </span>
                    {c.libelle}
                  </li>
                ))}
              </ul>
              <span className="op" aria-hidden="true">
                =
              </span>
              <div className="n1 n2">
                <b>Gain net</b>
                <span>sur l’année</span>
              </div>
            </div>
          </div>
        </section>

        {/* 6. Le modèle, à découvert : constantes lues dans le modèle */}
        <section className="band sable" id="methodologie" aria-labelledby="t-hy">
          <div className="in">
            <div className="k-sec-h">
              <h2 className="h2" id="t-hy">
                Le modèle, à <em className="acc">découvert</em>
              </h2>
              <p className="st m-clip">Voici nos hypothèses.</p>
            </div>
            <ul className="s-big">
              {GRANDS_NOMBRES.map((g) => (
                <li key={g.legende}>
                  <b>{g.valeur}</b>
                  <span>{g.legende}</span>
                </li>
              ))}
            </ul>
            <details className="s-hypd" data-m="">
              <summary className="k-plus">Les {HYPOTHESES.length} hypothèses</summary>
              <div className="s-hyp">
                {HYPOTHESES.map((h) => (
                  <details key={h.q}>
                    <summary>{h.q}</summary>
                    <p>{h.r}</p>
                  </details>
                ))}
              </div>
            </details>
          </div>
        </section>

        {/* 7. FAQ (texte visible = FAQPage du JSON-LD de la page) */}
        <section className="band" id="questions" aria-labelledby="t-faq">
          <div className="in">
            <div className="k-sec-h">
              <h2 className="h2" id="t-faq">
                Vos questions sur le simulateur
              </h2>
            </div>
            <div className="k-faq">
              {premieres.map((x, i) => (
                <Question key={x.q} x={x} premiere={i === 0} />
              ))}
            </div>
            {autres.length > 0 ? (
              <details className="k-reste" data-m="">
                <summary>Voir les {autres.length} autres questions</summary>
                <div className="k-faq k-faq-i">
                  {autres.map((x) => (
                    <Question key={x.q} x={x} />
                  ))}
                </div>
              </details>
            ) : null}
            <p className="k-ia">
              <strong>Contenu rédigé avec l’aide de l’IA</strong>
              Contrôlé automatiquement avant publication, conformément à l’article 50 du règlement
              européen sur l’IA.{" "}
              <Link href="/fr/transparence" prefetch={false}>
                Transparence IA
              </Link>
            </p>
          </div>
        </section>

        {/* 8. Et ensuite ? Trois liens */}
        <section className="band peche" id="ou-aller" aria-labelledby="t-ou">
          <div className="in">
            <div className="k-sec-h">
              <h2 className="h2" id="t-ou">
                Et <em className="acc">ensuite</em> ?
              </h2>
            </div>
            <ul className="k-lies">
              {ENSUITE.map((e) => (
                <li key={e.href}>
                  <Link href={`/fr${e.href}`} prefetch={false}>
                    <span>
                      {e.titre}
                      <small>{e.detail}</small>
                    </span>
                    <Picto nom="arrow" />
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* Infographies reçues pour cette page (route déclarée côté Studio) : composant serveur existant */}
        <InfographiesDeLaPage chemin="/fr/roi" locale="fr" />

        {/* 9. Dernier écran : un seul bouton principal */}
        <section className="nuit" id="appel-final" aria-labelledby="t-final">
          <div className="in">
            <h2 className="h2" id="t-final">
              {APPEL_FINAL.titre.avant}
              <em className="acc">{APPEL_FINAL.titre.accent}</em>
              {APPEL_FINAL.titre.apres}
            </h2>
            <p className="st">{APPEL_FINAL.appui}</p>
            <div className="actions">
              <BoutonAppel depuis="simulateur" classe="btn-p" fleche={<Picto nom="arrow" />} />
              <Link className="l lien-f" href="/fr/contact" prefetch={false}>
                {APPEL_FINAL.contact}
              </Link>
            </div>
          </div>
          <picture>
            <source
              media="(max-width:767px)"
              srcSet="/refonte/pages/simulateur/nuit-m.svg"
              width="390"
              height="180"
            />
            {}
            <img
              className="fen"
              src="/refonte/pages/simulateur/nuit-d.svg"
              alt=""
              width="1440"
              height="300"
              loading="lazy"
              decoding="async"
            />
          </picture>
        </section>
      </div>
    </CadrePage2027>
  );
}
