/**
 * Corps v2027 de TOUTES les pages légales (mentions, CGV, confidentialité, cookies, réclamations, règlement
 * intérieur, RGPD, politique de déplacement) : un seul gabarit, les mêmes données que `LegalPageTemplate`.
 *
 * RÈGLE D'OR : aucun mot juridique n'est écrit ni modifié ici. Titre, introduction, intitulés et corps de chaque
 * rubrique arrivent tels quels de `legal.ts` (par la page) ; seule la mise en page change. Les ancres sont calculées
 * par le MÊME algorithme que l'ancien gabarit (titre « slugifié », dédoublonné) : tout lien profond existant reste valable.
 *
 * Serveur seulement, sans JavaScript client. Rubriques en `<details>` : tout le texte reste dans le HTML et
 * lisible sans script ; l'impression ouvre tout (feuille `legal.css`).
 */
import type { ReactNode } from "react";
import Link from "next/link";

import { CadrePage2027 } from "@/components/pages-2027/socle/CadrePage2027";
import { FeuillePage2027 } from "@/components/pages-2027/socle/FeuillePages2027";
import { FilAriane } from "@/components/pages-2027/socle/FilAriane";
import { JsonLd } from "@/components/pages-2027/socle/JsonLd";
import { Section } from "@/components/pages-2027/socle/Section";
import { Titre } from "@/components/pages-2027/socle/Titre";
import { SITE_URL, buildWebPageJsonLd } from "@/lib/seo";
import type { Locale } from "@/i18n/routing";

export interface RubriqueLegale {
  title: string;
  body: string;
  anchor?: string;
}

export interface PropsLegal2027 {
  isFr: boolean;
  title: string;
  titleEm?: string;
  intro: string;
  sections: ReadonlyArray<RubriqueLegale>;
  lastUpdated?: string;
  lastUpdatedIso?: string;
  relatedLinks?: ReadonlyArray<{ href: string; label: string }>;
  canonicalPath?: string;
  /** Chemin du fil d'Ariane quand `canonicalPath` est absent (pas de nœud WebPage, comme l'ancien gabarit). */
  cheminFil?: string;
  locale?: Locale;
  preserveLineBreaks?: boolean;
  /** Bloc posé juste sous le fil d'Ariane (bandeau de dépôt de réclamation). */
  avant?: ReactNode;
}

/** Seuil du sommaire : le même que l'ancien gabarit. */
const SOMMAIRE_MIN = 6;

/** Même algorithme que `LegalPageTemplate` (ancres stables) : ne pas le « simplifier ». */
function slugify(input: string): string {
  return input
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");
}

export function ancres(sections: ReadonlyArray<{ title: string; anchor?: string }>): string[] {
  const vus = new Map<string, number>();
  return sections.map((s, i) => {
    const base = (s.anchor && slugify(s.anchor)) || slugify(s.title) || `section-${i + 1}`;
    const n = vus.get(base) ?? 0;
    vus.set(base, n + 1);
    return n === 0 ? base : `${base}-${n + 1}`;
  });
}

/** Lecture : 200 mots par minute, au moins une minute. Valeur calculée, jamais écrite. */
export function minutesDeLecture(sections: ReadonlyArray<RubriqueLegale>, intro: string): number {
  const mots = [intro, ...sections.map((s) => `${s.title} ${s.body}`)]
    .join(" ")
    .split(/\s+/)
    .filter(Boolean).length;
  return Math.max(1, Math.round(mots / 200));
}

/** Une ligne de CGV commence par son numéro d'alinéa (« 6.1 ») : on le met en valeur sans toucher au texte. */
function Ligne({ texte }: { texte: string }) {
  const m = texte.match(/^(\d+(?:\.\d+)+)(\s[\s\S]*)$/);
  if (!m) return <p>{texte}</p>;
  return (
    <p>
      <span className="no">{m[1]}</span>
      {m[2]}
    </p>
  );
}

function Illustration() {
  return (
    <svg
      className="l-ill"
      viewBox="0 0 320 280"
      width="320"
      height="280"
      role="img"
      aria-label="Illustration : un document daté et signé"
    >
      <rect
        x="58"
        y="20"
        width="204"
        height="244"
        rx="18"
        fill="var(--color-paper)"
        stroke="var(--color-mocha)"
        strokeWidth="4"
      />
      <rect x="84" y="52" width="110" height="12" rx="6" fill="var(--color-terracotta)" />
      <rect x="84" y="80" width="152" height="9" rx="4.5" fill="var(--color-sand-deep)" />
      <rect x="84" y="100" width="152" height="9" rx="4.5" fill="var(--color-sand-deep)" />
      <rect x="84" y="120" width="120" height="9" rx="4.5" fill="var(--color-sand-deep)" />
      <rect x="84" y="150" width="152" height="9" rx="4.5" fill="var(--color-sand-deep)" />
      <rect x="84" y="170" width="132" height="9" rx="4.5" fill="var(--color-sand-deep)" />
      <path
        d="M84 224c14-22 22 8 34-8s14-12 24-4"
        fill="none"
        stroke="var(--color-ink)"
        strokeWidth="4"
        strokeLinecap="round"
      />
      <circle
        cx="236"
        cy="226"
        r="26"
        fill="var(--color-pep-safran)"
        stroke="var(--color-mocha)"
        strokeWidth="4"
      />
      <path
        d="m224 226 9 9 17-19"
        fill="none"
        stroke="var(--color-mocha)"
        strokeWidth="5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function CorpsLegal2027({
  isFr,
  title,
  titleEm,
  intro,
  sections,
  lastUpdated,
  lastUpdatedIso,
  relatedLinks,
  canonicalPath,
  cheminFil,
  locale,
  preserveLineBreaks = false,
  avant,
}: PropsLegal2027) {
  const ids = ancres(sections);
  const sommaire = sections.length >= SOMMAIRE_MIN;
  const nomPage = titleEm ? `${title} ${titleEm}` : title;
  const pageJsonLd =
    canonicalPath && locale
      ? buildWebPageJsonLd({
          locale,
          path: canonicalPath,
          id: `${SITE_URL}/${locale}${canonicalPath}`,
          name: nomPage,
          ...(lastUpdatedIso ? { dateModified: lastUpdatedIso } : {}),
        })
      : null;

  return (
    <CadrePage2027 cle="legal">
      <FeuillePage2027 cle="legal" />
      {pageJsonLd ? <JsonLd graphe={[pageJsonLd]} /> : null}
      <section className="l-hero" aria-labelledby="l-h1">
        <div className="p27-in l-hero-g">
          <div className="l-hero-tx">
            <FilAriane
              items={[
                { nom: "Accueil", href: "/" },
                { nom: nomPage, href: canonicalPath ?? cheminFil ?? "/" },
              ]}
            />
            <p className="l-chip">
              <span className="l-chip-ic" aria-hidden="true">
                <svg viewBox="0 0 24 24" width="18" height="18" focusable="false">
                  <path
                    d="M6 3v18M6 4h11l-2 4 2 4H6"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </span>
              {isFr ? "Légal" : "Legal"}
            </p>
            {/* Titre d'un seul tenant, sans mot d'accent : c'est la maquette (38-legal-aide). */}
            <Titre id="l-h1" niveau={1} texte={nomPage} />
            <p className="l-intro" data-en-bref>
              {intro}
            </p>
            <ul className="l-chiffres">
              <li>
                <b>{sections.length}</b>
                <span>rubriques</span>
              </li>
              {lastUpdated ? (
                <li>
                  <b>
                    <time {...(lastUpdatedIso ? { dateTime: lastUpdatedIso } : {})}>
                      {lastUpdated}
                    </time>
                  </b>
                  <span>Mise à jour</span>
                </li>
              ) : null}
              <li>
                <b>{minutesDeLecture(sections, intro)} min</b>
                <span>de lecture</span>
              </li>
            </ul>
            {/* « Tout replier » sans JavaScript : case à cocher stylée en bouton (feuille legal.css). « Imprimer ou
                enregistrer en PDF » de la maquette exige window.print() (JavaScript client) : écart assumé, pages v2027 sans
                JS ; le navigateur imprime par Ctrl/Cmd + P et la feuille déplie tout. */}
            <div className="l-act">
              <input type="checkbox" id="tout-replier" className="l-replier-c" />
              <label htmlFor="tout-replier" className="l-bt">
                <span className="l-bt-a">{isFr ? "Tout replier" : "Collapse all"}</span>
                <span className="l-bt-b">{isFr ? "Tout déplier" : "Expand all"}</span>
              </label>
            </div>
          </div>
          <div className="l-vis">
            <Illustration />
          </div>
        </div>
      </section>

      {avant ? <div className="p27-in l-avant">{avant}</div> : null}

      <section className="l-corps" aria-label={isFr ? "Texte" : "Text"}>
        <div className={`p27-in ${sommaire ? "l-2c" : "l-1c"}`}>
          {sommaire ? (
            <aside className="l-toc">
              <details>
                <summary>
                  <span>{isFr ? "Sommaire" : "Contents"}</span>
                  <span className="pl" aria-hidden="true" />
                </summary>
                <nav aria-label={isFr ? "Sommaire de la page" : "Page contents"}>
                  <ol>
                    {sections.map((s, i) => (
                      <li key={ids[i]}>
                        <a href={`#${ids[i]}`}>{s.title}</a>
                      </li>
                    ))}
                  </ol>
                </nav>
              </details>
            </aside>
          ) : null}
          <div className="l-secs">
            {sections.map((s, i) => (
              <section className="l-sec" id={ids[i]} key={ids[i]}>
                <details>
                  <summary>
                    <span className="nb" aria-hidden="true">
                      {i + 1}
                    </span>
                    <h2>{s.title}</h2>
                    <span className="pl" aria-hidden="true" />
                  </summary>
                  <div className="l-txt">
                    {preserveLineBreaks ? (
                      s.body
                        .split("\n")
                        .map((l, k) => (l.trim() === "" ? null : <Ligne key={k} texte={l} />))
                    ) : (
                      <p>{s.body}</p>
                    )}
                  </div>
                </details>
              </section>
            ))}
          </div>
        </div>
      </section>

      {relatedLinks && relatedLinks.length > 0 ? (
        <section className="l-voir" aria-label={isFr ? "Voir aussi" : "See also"}>
          <div className="p27-in l-voir-g">
            <h2 className="l-voir-t">{isFr ? "Voir aussi" : "See also"}</h2>
            <ul className="l-lies">
              {relatedLinks.map((l) => (
                <li key={l.href}>
                  <Link href={`/fr${l.href}`} prefetch={false}>
                    <span>{l.label}</span>
                    <svg
                      viewBox="0 0 24 24"
                      width="20"
                      height="20"
                      aria-hidden="true"
                      focusable="false"
                    >
                      <path
                        d="M5 12h14m-6-6 6 6-6 6"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </section>
      ) : null}

      <Section fond="mocha" etiquette="t-final">
        <div className="l-final">
          <Titre
            niveau={2}
            id="t-final"
            texte={
              isFr
                ? { avant: "Une question sur ce ", accent: "texte", apres: " ?" }
                : "A question about this text?"
            }
          />
          <p>
            {isFr ? "Une personne de l’équipe vous répond." : "A person on the team answers you."}
          </p>
          <Link className="p27-btn" href="/fr/contact" prefetch={false}>
            {isFr ? "Nous écrire" : "Contact us"}
            <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" focusable="false">
              <path
                d="M5 12h14m-6-6 6 6-6 6"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </Link>
        </div>
      </Section>
    </CadrePage2027>
  );
}
