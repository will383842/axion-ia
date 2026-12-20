/**
 * Le Simulateur de gains, corps v2027 : composant SERVEUR, aucun JavaScript client nouveau.
 * Rendu seulement si `pageNouvelle("simulateur", locale)` (aperçu admin, ou clé à « nouvelle »).
 *
 * L'outil est `SimulatorFlow`, RÉUTILISÉ TEL QUEL (déjà dans le chunk de l'ancienne page : 0 octet de plus). La démonstration
 * à trois questions de la maquette n'est PAS reprise : on montre l'outil réel, jamais un faux calcul. Aucun chiffre de
 * résultat n'est affiché hors de l'outil ; les nombres du modèle viennent de `ROI_MODEL_CONSTANTS`.
 * CSS : `public/refonte/pages/simulateur.css` (fichier statique, sous `.p27`), lié par `FeuillePage2027`.
 */
import Link from "next/link";

import { InfographiesDeLaPage } from "@/components/epingles/InfographiesDeLaPage";
import { SimulatorFlow } from "@/components/roi/v2/SimulatorFlow";
import { BoutonAppel } from "@/components/pages-2027/socle/BoutonAppel";
import { CadrePage2027 } from "@/components/pages-2027/socle/CadrePage2027";
import { FeuillePage2027 } from "@/components/pages-2027/socle/FeuillePages2027";
import { FilAriane } from "@/components/pages-2027/socle/FilAriane";
import { JsonLd } from "@/components/pages-2027/socle/JsonLd";
import { Section } from "@/components/pages-2027/socle/Section";
import { Titre } from "@/components/pages-2027/socle/Titre";
import { CLIENT_SECTORS } from "@/content/sectors";
import { getVillesCitablesMaillage } from "@/content/villes/core";
import { decodeAnswers, REPORT_QUERY_PARAM, ROI_QUERY_PARAM } from "@/lib/roi/encode";

import {
  A_AJOUTER_AUX_COUTS,
  APPEL_FINAL,
  CLE_PAGE,
  COUTS,
  DATE_MAJ_ISO,
  ENSUITE,
  EN_BREF,
  FAQ,
  FAQ_D_EMBLEE,
  FIL,
  FORMULE,
  FORMULE_RESULTAT,
  GRANDS_NOMBRES,
  PHRASE_LIMITES,
  PICTOS_RAPPORT,
  H1,
  HYPOTHESES,
  NON,
  POUR_ALLER_PLUS_LOIN,
  RAPPORT,
  REGLES,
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

function Question({
  x,
  groupe,
  ouverte = false,
}: {
  x: QuestionSimulateur;
  groupe: string;
  ouverte?: boolean;
}) {
  return (
    <details name={groupe} open={ouverte || undefined}>
      <summary data-faq-q>{x.q}</summary>
      <div className="p27-rep" data-faq-a>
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

  const villes = getVillesCitablesMaillage().slice(0, 60);
  const premieres = FAQ.slice(0, FAQ_D_EMBLEE);
  const autres = FAQ.slice(FAQ_D_EMBLEE);

  return (
    <CadrePage2027 cle={CLE_PAGE}>
      <FeuillePage2027 cle={CLE_PAGE} />
      <JsonLd graphe={jsonLdSimulateur2027()} />

      {/* 1. L'outil en tête : titre, outil réel, phrase citable */}
      <section className="sm-hero" aria-labelledby="hero-heading">
        <div className="p27-in sm-hero-in">
          <FilAriane items={FIL} />
          <Titre niveau={1} id="hero-heading" texte={H1} />
          <div className="sm-outil" id="simulateur">
            <SimulatorFlow
              locale="fr"
              initialAnswers={reponses}
              initialShowReport={rapportOuvert}
              tone="dark"
            />
          </div>
          <p className="sm-bref" data-en-bref>
            {EN_BREF}
          </p>
          <p className="sm-maj">
            Mis à jour le{" "}
            <time dateTime={DATE_MAJ_ISO.slice(0, 10)}>{dateLisible(DATE_MAJ_ISO)}</time>
          </p>
        </div>
      </section>

      {/* 2. Comment ça se calcule */}
      <Section fond="peche" id="calcul" etiquette="t-ca">
        <Titre niveau={2} id="t-ca" texte={{ avant: "Comment ça se ", accent: "calcule" }} />
        <p className="sm-appui">Quatre éléments, multipliés.</p>
        <ul className="sm-form">
          {FORMULE.map((f) => (
            <li key={f.nom}>
              <b>{f.nom}</b>
              <span>{f.detail}</span>
            </li>
          ))}
        </ul>
        <p className="sm-res">
          {FORMULE_RESULTAT.avant}
          <em>{FORMULE_RESULTAT.mot1}</em>
          {FORMULE_RESULTAT.milieu}
          <em>{FORMULE_RESULTAT.mot2}</em>
        </p>
      </Section>

      {/* 3. Ce que contient le rapport : mise en page, jamais un chiffre */}
      <Section fond="safran" id="rapport" etiquette="t-ra">
        <Titre
          niveau={2}
          id="t-ra"
          texte={{ avant: "Ce que contient votre ", accent: "rapport" }}
        />
        <ul className="sm-rap" tabIndex={0} aria-label="Contenu du rapport">
          {RAPPORT.map((r, i) => (
            <li key={r.titre}>
              <article>
                <span className="sm-ic">
                  <Picto nom={PICTOS_RAPPORT[i] ?? "drapeau"} />
                </span>
                <h3>{r.titre}</h3>
                <p>{r.texte}</p>
              </article>
            </li>
          ))}
        </ul>
        <p className="sm-note">
          Les chiffres du rapport s’inscrivent après vos réponses : aucun résultat n’est affiché
          avant.
        </p>
      </Section>

      {/* 4. Ce que ce simulateur n'est pas : les quatre mentions qui bornent la promesse */}
      <Section fond="mocha" id="limites" etiquette="t-no">
        <Titre niveau={2} id="t-no" texte={PHRASE_LIMITES} />
        <ul className="sm-non">
          {NON.map((n) => (
            <li key={n.titre}>
              <h3>{n.titre}</h3>
              <p>{n.texte}</p>
            </li>
          ))}
        </ul>
      </Section>

      {/* 5. Gains moins coûts */}
      <Section id="calcul-complet" etiquette="t-cc">
        <Titre niveau={2} id="t-cc" texte={{ avant: "Gains moins ", accent: "coûts" }} />
        <p className="sm-appui">Retirez les coûts des gains.</p>
        <div className="sm-net">
          <div className="sm-n1">
            <b>Gains</b>
            <span>heures × coût horaire</span>
          </div>
          <span className="sm-op" aria-hidden="true">
            −
          </span>
          <ul className="sm-couts">
            {COUTS.map((c) => (
              <li key={c.libelle}>
                <span className="sm-ic">
                  <Picto nom={c.picto} />
                </span>
                {c.libelle}
              </li>
            ))}
          </ul>
          <span className="sm-op" aria-hidden="true">
            =
          </span>
          <div className="sm-n1 sm-n2">
            <b>Gain net</b>
            <span>sur l’année</span>
          </div>
        </div>
        <ul className="sm-regles">
          {REGLES.map((r) => (
            <li key={r}>{r}</li>
          ))}
        </ul>
        <p className="sm-appui">À ajouter aux coûts : {A_AJOUTER_AUX_COUTS.join(" ; ")}.</p>
        <p className="sm-liens">
          {POUR_ALLER_PLUS_LOIN.map((l) => (
            <Link key={l.href} href={`/fr${l.href}`} prefetch={false}>
              {l.libelle}
            </Link>
          ))}
        </p>
      </Section>

      {/* 6. Le modèle, à découvert : constantes lues dans le modèle */}
      <Section fond="sable" id="methodologie" etiquette="t-hy">
        <Titre niveau={2} id="t-hy" texte={{ avant: "Le modèle, à ", accent: "découvert" }} />
        <p className="sm-appui">Voici nos hypothèses.</p>
        <ul className="sm-big">
          {GRANDS_NOMBRES.map((g) => (
            <li key={g.legende}>
              <b>{g.valeur}</b>
              <span>{g.legende}</span>
            </li>
          ))}
        </ul>
        <details className="sm-hypd" open>
          <summary>Les {HYPOTHESES.length} hypothèses</summary>
          <div className="p27-faq">
            {HYPOTHESES.map((h) => (
              <details key={h.q} name="hypotheses-simulateur">
                <summary>{h.q}</summary>
                <div className="p27-rep">
                  <p>{h.r}</p>
                </div>
              </details>
            ))}
          </div>
        </details>
      </Section>

      {/* 7. FAQ (texte visible = FAQPage du JSON-LD de la page) */}
      <Section id="questions" etiquette="t-faq">
        <Titre niveau={2} id="t-faq" texte="Vos questions sur le simulateur" />
        <div className="p27-faq" id="faq-simulateur">
          {premieres.map((x) => (
            <Question key={x.q} x={x} groupe="faq-simulateur" />
          ))}
        </div>
        {autres.length > 0 ? (
          <details className="sm-plus">
            <summary>Voir les {autres.length} autres questions</summary>
            <div className="p27-faq" id="faq-simulateur-suite">
              {autres.map((x) => (
                <Question key={x.q} x={x} groupe="faq-simulateur-suite" />
              ))}
            </div>
          </details>
        ) : null}
        <p className="sm-ia">
          <strong>Contenu rédigé avec l’aide de l’IA.</strong> Contrôlé automatiquement avant
          publication, conformément à l’article 50 du règlement européen sur l’IA.{" "}
          <Link href="/fr/transparence" prefetch={false}>
            Transparence IA
          </Link>
        </p>
      </Section>

      {/* 8. Et ensuite ? Trois liens, puis le maillage par secteur et par ville (conservé) */}
      <Section fond="peche" id="ou-aller" etiquette="t-ou">
        <Titre niveau={2} id="t-ou" texte={{ avant: "Et ", accent: "ensuite", apres: " ?" }} />
        <ul className="sm-lies">
          {ENSUITE.map((e) => (
            <li key={e.href}>
              <Link href={`/fr${e.href}`} prefetch={false}>
                <span>
                  {e.titre}
                  <small>{e.detail}</small>
                </span>
                <Picto nom="fleche" />
              </Link>
            </li>
          ))}
        </ul>
        <h3 className="sm-h3">Par secteur</h3>
        <ul className="sm-puces">
          {CLIENT_SECTORS.map((s) => (
            <li key={s.slug}>
              <Link href={`/fr/secteurs/${s.slug}`} prefetch={false}>
                {s.labelFr}
              </Link>
            </li>
          ))}
        </ul>
        <details className="sm-plus">
          <summary>Formations en présentiel dans {villes.length} villes</summary>
          <ul className="sm-puces">
            {villes.map((v) => (
              <li key={v.slug}>
                <Link href={`/fr/formations/par-ville/${v.slug}`} prefetch={false}>
                  Formation IA {v.nameFr}
                </Link>
              </li>
            ))}
          </ul>
        </details>
      </Section>

      {/* Infographies reçues pour cette page (route déclarée côté Studio) : composant serveur existant */}
      <InfographiesDeLaPage chemin="/fr/roi" locale="fr" />

      {/* 9. Dernier écran : un seul bouton principal */}
      <Section fond="mocha" id="appel-final" etiquette="t-final">
        <Titre niveau={2} id="t-final" large texte={APPEL_FINAL.titre} />
        <p className="sm-appui">{APPEL_FINAL.appui}</p>
        <div className="sm-actions">
          <BoutonAppel depuis="simulateur" />
          <Link className="sm-contact" href="/fr/contact" prefetch={false}>
            {APPEL_FINAL.contact}
          </Link>
        </div>
      </Section>
    </CadrePage2027>
  );
}
