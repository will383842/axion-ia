import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { CadrePage2027 } from "@/components/pages-2027/socle/CadrePage2027";
import { Faq } from "@/components/pages-2027/socle/Faq";
import { JsonLd } from "@/components/pages-2027/socle/JsonLd";
import { Section } from "@/components/pages-2027/socle/Section";
import { Titre } from "@/components/pages-2027/socle/Titre";
import { ObservatoireFilters } from "@/components/observatoire/ObservatoireFilters";
import { SITE_URL } from "@/lib/seo";
import { KB_SECTOR_TAGS } from "@/content/knowledge/sector-tags";
import { libelleValeurScore } from "@/lib/score-ia-pme/libelles";
import { BAROMETER_QUESTIONS, COMPANY_SIZE_VALUES } from "@/content/observatoire/questions";
import {
  BAROMETER_INSIGHT_KEYS,
  STUDY_ATTRIBUTION,
  STUDY_LICENSE_LABEL,
  STUDY_LICENSE_URL,
  STUDY_PERIOD_START,
  STUDY_REGIONS,
  STUDY_VARIABLES_MEASURED,
} from "@/content/observatoire/study";
import type { SegmentMetric } from "@/server/observatoire/snapshot";
import {
  AppelFinal2027,
  Bref2027,
  Feuille2027,
  Heros2027,
  dateLisible,
} from "../../comparaisons/_v2027/commun";
import { Picto, VisuelObservatoire } from "../../comparaisons/_v2027/visuels/Visuels";
import { Courbe } from "./Courbe";
import {
  BREF_OBSERVATOIRE_2027,
  CHIFFRES_ETUDE,
  FAQ_OBSERVATOIRE_2027,
  LIMITES_2027,
  MAJ_OBSERVATOIRE_2027,
  METHODE_2027,
  PHARES_2027,
  TAILLES_2027,
} from "./contenu-2027";
import { chargerObservatoire } from "./donnees";
import { jsonLdObservatoire2027 } from "./jsonld-2027";

const PICTOS_METHODE = ["bulle", "personnes", "cadenas", "carte48"] as const;

/** Espace insécable devant « ? ! : ; » et après un nombre : pas de ponctuation ni de nom orphelin en début de ligne. */
const insecable = (texte: string) =>
  texte.replace(/ ([?!:;])/g, "\u00a0$1").replace(/(\d) (?=\p{L})/gu, "$1\u00a0");

const CSV_URL = `${SITE_URL}/api/observatoire/export-csv`;
const JSON_URL = `${SITE_URL}/api/observatoire/export-json`;

function Barres({
  lignes,
}: {
  lignes: ReadonlyArray<{ id: string; label: string; pct: number; suffixe?: string }>;
}) {
  return (
    <ul className="cx-barres">
      {lignes.map((l) => (
        <li key={l.id}>
          <span>{l.label}</span>
          <em>{`${l.pct}\u00a0%`}</em>
          <span className="cx-jauge" aria-hidden="true">
            <i style={{ width: `${Math.min(100, Math.max(0, l.pct))}%` }} />
          </span>
        </li>
      ))}
    </ul>
  );
}

/**
 * Observatoire v2027 : corps serveur, aucun JavaScript client. Les parts, effectifs et dates sont LUS du relevé ;
 * sans réponse réelle, la page dit « enquête en cours » et n'affiche aucun chiffre.
 */
export async function CorpsObservatoire2027({
  searchParams = {},
}: {
  searchParams?: Record<string, string | string[] | undefined>;
}) {
  const t = await getTranslations({ locale: "fr", namespace: "observatoire" });
  const d = await chargerObservatoire(searchParams);
  const { payload, total, aDesDonnees } = d;

  const sectorLabel = (slug: string) =>
    KB_SECTOR_TAGS.find((s) => s.slug === slug)?.labelFr ??
    libelleValeurScore("sector", slug, "fr") ??
    slug;
  const regionLabel = (slug: string) =>
    STUDY_REGIONS.find((r) => r.slug === slug)?.nameFr ??
    libelleValeurScore("region", slug, "fr") ??
    slug;
  const libelleOption = (qid: string, source: string, v: string) =>
    source === "sector"
      ? sectorLabel(v)
      : source === "region"
        ? regionLabel(v)
        : t(`questions.${qid}.options.${v}`);

  const phares = aDesDonnees
    ? BAROMETER_INSIGHT_KEYS.map((k) => ({ k, v: payload?.insights?.[k] ?? 0 })).filter(
        (f) => f.v > 0,
      )
    : [];
  const seg = !d.filtre_actif && aDesDonnees ? payload?.segments : undefined;
  const barresSeg = (
    liste: ReadonlyArray<SegmentMetric> | undefined,
    nom: (v: string) => string,
    max: number,
  ) =>
    (liste ?? [])
      .slice(0, max)
      .map((s) => ({ id: s.value, label: nom(s.value), pct: Math.round(s.maturityScore) }));
  const effectif = (liste: ReadonlyArray<SegmentMetric> | undefined) =>
    (liste ?? []).reduce((n, s) => n + s.total, 0);

  return (
    <CadrePage2027 cle="observatoire">
      <Feuille2027 />
      <JsonLd graphe={jsonLdObservatoire2027(aDesDonnees ? total : 0)} />
      <Heros2027
        fil={[
          { nom: "Accueil", href: "/" },
          { nom: "Observatoire de l’IA", href: "/observatoire-ia" },
        ]}
        pastille={["Étude ouverte", "· collecte continue", "· CC BY 4.0"]}
        titre={{
          avant: "L’Observatoire de l’",
          accent: "IA",
          apres: " dans les entreprises françaises 2026",
        }}
        appui="Où en sont les entreprises avec l’IA ? Les résultats, la méthode, les limites."
        actions={
          <>
            <Link className="p27-btn" href="/fr/observatoire-ia/participer" prefetch={false}>
              Répondre à l’étude
            </Link>
            <a className="cx-lien" href="#constats">
              Voir les résultats
            </a>
          </>
        }
        maj={
          <>
            Page mise à jour le{" "}
            <time dateTime={MAJ_OBSERVATOIRE_2027}>{dateLisible(MAJ_OBSERVATOIRE_2027)}</time>
          </>
        }
        visuel={<VisuelObservatoire />}
        extra={
          <ul className="cx-chiffres">
            {CHIFFRES_ETUDE.map((c) => (
              <li key={c.l}>
                <b>{c.n}</b>
                <span>{c.l}</span>
              </li>
            ))}
          </ul>
        }
      />
      <Bref2027 texte={BREF_OBSERVATOIRE_2027} />

      <Section fond="peche" id="constats" etiquette="t-constats">
        <Titre
          niveau={2}
          texte={
            phares.length === 4
              ? { avant: "Quatre constats ", accent: "phares" }
              : { avant: "Constats ", accent: "phares" }
          }
          id="t-constats"
        />
        {aDesDonnees && phares.length > 0 ? (
          <>
            <ul className="cx-phares" tabIndex={0} aria-label="Les constats phares">
              {phares.map((f) => (
                <li key={f.k} className="cx-phare">
                  <p className="cx-val">
                    <span>{f.v}</span>
                    <small>%</small>
                  </p>
                  <h3>{PHARES_2027[f.k]?.titre}</h3>
                  <p>{PHARES_2027[f.k]?.phrase}</p>
                  <span className="cx-jauge" aria-hidden="true">
                    <i style={{ width: `${Math.min(100, Math.max(0, f.v))}%` }} />
                  </span>
                </li>
              ))}
            </ul>
            <p className="cx-n">{t("results.basedOn", { count: total })}</p>
          </>
        ) : (
          <p className="cx-st">{t("results.pending")}</p>
        )}
      </Section>

      {seg ? (
        <Section id="segments" etiquette="t-seg">
          <Titre niveau={2} texte={{ avant: "Résultats par ", accent: "segment" }} id="t-seg" />
          <p className="cx-st">
            Indice de maturité de 0 à 100 : plus la barre est longue, plus les répondants du segment
            sont avancés.
          </p>
          <div className="cx-segs">
            <article className="cx-seg">
              <h3>
                <span className="cx-pic t">
                  <Picto nom="personnes" />
                </span>{" "}
                Par taille
              </h3>
              <p className="cx-n">{`n = ${effectif(seg["companySize"]).toLocaleString("fr-FR")} réponses`}</p>
              <Barres lignes={barresSeg(seg["companySize"], (v) => TAILLES_2027[v] ?? v, 4)} />
            </article>
            <article className="cx-seg">
              <h3>
                <span className="cx-pic j">
                  <Picto nom="graph" />
                </span>{" "}
                Par secteur
              </h3>
              <p className="cx-n">{`n = ${effectif(seg["sector"]).toLocaleString("fr-FR")} réponses`}</p>
              <Barres lignes={barresSeg(seg["sector"], sectorLabel, 4)} />
              {(seg["sector"]?.length ?? 0) > 4 ? (
                <details className="cx-plie">
                  <summary>{`Les ${seg["sector"]?.length} secteurs`}</summary>
                  <div>
                    <Barres lignes={barresSeg(seg["sector"], sectorLabel, 99)} />
                  </div>
                </details>
              ) : null}
            </article>
            <article className="cx-seg cx-seg--region">
              <h3>
                <span className="cx-pic e">
                  <Picto nom="carte48" />
                </span>{" "}
                Par région
              </h3>
              <p className="cx-n">{`n = ${effectif(seg["region"]).toLocaleString("fr-FR")} réponses`}</p>
              <img
                className="cx-carte"
                src="/refonte/pages/accueil/visuels/carte-france-fond.svg"
                alt=""
                width="260"
                height="316"
                loading="lazy"
                decoding="async"
              />
              <p className="cx-st">Une part par région, avec le nombre de réponses.</p>
              <Barres lignes={barresSeg(seg["region"], regionLabel, 99)} />
            </article>
          </div>
          <p className="cx-n">Seuls les segments comptant au moins 5 réponses sont affichés.</p>
        </Section>
      ) : null}

      {d.historique.length >= 2 ? (
        <Section fond="sable" id="evolution" etiquette="t-ev">
          <Titre niveau={2} texte={{ avant: "Ce qui ", accent: "évolue" }} id="t-ev" />
          <p className="cx-st">
            Collecte continue depuis le{" "}
            <time dateTime={STUDY_PERIOD_START}>{dateLisible(STUDY_PERIOD_START)}</time> : chaque
            relevé est daté.
          </p>
          <Courbe points={d.historique} />
        </Section>
      ) : null}

      <Section fond="mocha" id="methode" etiquette="t-m">
        <Titre niveau={2} texte={{ avant: "Méthode et ", accent: "limites" }} id="t-m" />
        <ul className="cx-method">
          {METHODE_2027.map((m, i) => (
            <li key={m}>
              <span className="cx-pic t">
                <Picto nom={PICTOS_METHODE[i] ?? "bulle"} />
              </span>
              <span>{insecable(m)}</span>
            </li>
          ))}
        </ul>
        <div className="cx-limites">
          <h3>Les limites, dites franchement</h3>
          <ul>
            {LIMITES_2027.map((l) => (
              <li key={l}>{l}</li>
            ))}
          </ul>
        </div>
        <details className="cx-plie">
          <summary>Les variables mesurées</summary>
          <div>
            <ul className="cx-puces">
              {STUDY_VARIABLES_MEASURED.map((v) => (
                <li key={v}>{v}</li>
              ))}
            </ul>
          </div>
        </details>
        <div className="cx-citer">
          <b>Comment citer</b>
          {STUDY_ATTRIBUTION}. Licence{" "}
          <a href={STUDY_LICENSE_URL} rel="license noopener">
            {STUDY_LICENSE_LABEL}
          </a>
          .
        </div>
        <div className="cx-telech">
          <a href={CSV_URL}>
            <Picto nom="telecharger" />
            Données CSV
          </a>
          <a href={JSON_URL}>
            <Picto nom="telecharger" />
            Données JSON
          </a>
        </div>
        <p className="cx-suite-lien">
          <Link className="cx-lien cx-lien--clair" href="/fr/methodologie" prefetch={false}>
            Lire notre méthodologie
          </Link>
        </p>
      </Section>

      <Section id="details" etiquette="t-det">
        <Titre niveau={2} texte={{ avant: "Détail par ", accent: "question" }} id="t-det" />
        <div className="cx-filtres">
          <ObservatoireFilters
            action="/fr/observatoire-ia"
            current={d.filtre}
            sizeOptions={COMPANY_SIZE_VALUES.map((v) => ({
              value: v,
              label: t(`questions.companySize.options.${v}`),
            }))}
            sectorOptions={KB_SECTOR_TAGS.map((s) => ({ value: s.slug, label: s.labelFr }))}
            regionOptions={STUDY_REGIONS.map((r) => ({ value: r.slug, label: r.nameFr }))}
            labels={{
              title: t("results.filtersTitle"),
              size: t("results.filterSize"),
              sector: t("results.filterSector"),
              region: t("results.filterRegion"),
              all: t("results.filterAll"),
              apply: t("results.filterApply"),
              reset: t("results.filterReset"),
            }}
          />
        </div>
        {aDesDonnees ? (
          <>
            <p className="cx-n">{t("results.basedOn", { count: total })}</p>
            <div className="cx-grille-q">
              {BAROMETER_QUESTIONS.map((q) => {
                const dist = payload?.distributions?.[q.id] ?? [];
                if (dist.length === 0) return null;
                return (
                  <article key={q.id} className="cx-seg">
                    <h3>{insecable(t(`questions.${q.id}.label`))}</h3>
                    <Barres
                      lignes={dist.map((x) => ({
                        id: x.value,
                        label: libelleOption(q.id, q.source, x.value),
                        pct: x.pct,
                      }))}
                    />
                  </article>
                );
              })}
            </div>
          </>
        ) : (
          <p className="cx-st">{t("results.pending")}</p>
        )}
      </Section>

      <Section fond="peche" id="participer" etiquette="t-p">
        <div className="cx-part">
          <div>
            <Titre niveau={2} texte={{ avant: "Répondez à ", accent: "l’étude" }} id="t-p" />
            <ul className="cx-part-liste">
              <li>
                <span className="cx-pic t" aria-hidden="true">
                  <Picto nom="licence" />
                </span>
                Votre réponse rejoint des résultats ouverts à tous
              </li>
            </ul>
            <div className="cx-act">
              <Link className="p27-btn" href="/fr/observatoire-ia/participer" prefetch={false}>
                Répondre à l’étude
              </Link>
            </div>
          </div>
          <div className="cx-sceau" aria-hidden="true">
            <b>CC BY</b>
            <span>4.0</span>
            <small>données ouvertes</small>
          </div>
        </div>
      </Section>

      <Section id="faq" etiquette="t-faq">
        <div className="cx-faq-g">
          <Titre
            niveau={2}
            texte={{ avant: "Questions sur l’", accent: "Observatoire" }}
            id="t-faq"
            large
          />
          <Faq id="faq-observatoire" questions={FAQ_OBSERVATOIRE_2027} premiereOuverte />
        </div>
      </Section>

      <AppelFinal2027
        titre={{ avant: "Et dans ", accent: "votre", apres: " entreprise\u00a0?" }}
        depuis="observatoire"
      />
    </CadrePage2027>
  );
}
