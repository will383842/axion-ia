/**
 * La page « Ce que l'AI Act change pour votre entreprise » v2027 (`/fr/faq/ai-act-2026`, D10). Composant SERVEUR,
 * aucun JavaScript client. Information générale, pas un conseil juridique : le juriste relit à la bascule.
 * L'ancienne fiche « AI Act : quelles obligations… » reste la page en ligne tant que la clé « ai-act » vaut « ancienne ».
 */
import Link from "next/link";
import type { ReactNode } from "react";

import { BoutonAppel } from "@/components/pages-2027/socle/BoutonAppel";
import { CadrePage2027 } from "@/components/pages-2027/socle/CadrePage2027";
import { FilAriane } from "@/components/pages-2027/socle/FilAriane";
import { JsonLd } from "@/components/pages-2027/socle/JsonLd";
import { Titre } from "@/components/pages-2027/socle/Titre";
import type { TexteAccent } from "@/components/pages-2027/socle/texte";

import { PointsDefilement } from "./PointsDefilement";
import { AppelFinal, Feuille, Fleche, MentionIA, adresse } from "./commun";
import { AI_ACT, typo } from "./contenu-2027";
import { Pic, PicGeste, PicOuiNon } from "./icones";
import { jsonLdAiAct } from "./jsonld-2027";

type Fond = "mocha" | "safran" | "peche" | "sable" | "ivoire";

/** Bande de page de la maquette 26-aiact : fond, conteneur, titre de section (id = `titre-<id>`). */
function Bande({
  fond,
  id,
  titre,
  appui,
  children,
}: {
  fond: Fond;
  id: string;
  titre: TexteAccent;
  appui?: string;
  children: ReactNode;
}) {
  return (
    <section className={`fq-band fq-band--${fond}`} id={id} aria-labelledby={`titre-${id}`}>
      <div className="p27-in">
        <div className="fq-k-sech">
          <Titre niveau={2} texte={titre} id={`titre-${id}`} />
          {appui ? <p className="fq-st fq-mclip">{appui}</p> : null}
        </div>
        {children}
      </div>
    </section>
  );
}

function LienFl({ href, children }: { href: string; children: ReactNode }) {
  return (
    <p className="fq-k-lf">
      <Link href={adresse(href)} prefetch={false} className="fq-lf">
        {children}
        <Fleche />
      </Link>
    </p>
  );
}

/** « Axion-IA.com » en tête de phrase : insécable, comme dans la maquette. */
function EnBref({ texte }: { texte: string }) {
  const marque = "Axion-IA.com";
  return texte.startsWith(marque) ? (
    <>
      <span className="fq-nw">{marque}</span>
      {texte.slice(marque.length)}
    </>
  ) : (
    <>{texte}</>
  );
}

const ROLE_ICONE = [
  <svg key="f" viewBox="0 0 120 120" role="presentation" aria-hidden="true" focusable="false">
    <rect x="14" y="40" width="68" height="62" rx="10" fill="var(--color-pep-safran)" />
    <path d="M14 52h68" stroke="var(--color-ink)" strokeWidth="4" />
    <rect x="30" y="66" width="36" height="8" rx="4" fill="var(--color-ink)" />
    <path
      d="M92 48l16-16m0 0v16m0-16H92"
      fill="none"
      stroke="var(--color-mocha-fg)"
      strokeWidth="5"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>,
  <svg key="d" viewBox="0 0 120 120" role="presentation" aria-hidden="true" focusable="false">
    <circle cx="46" cy="40" r="20" fill="var(--color-pep-safran)" />
    <path d="M12 104c2-26 18-38 34-38s32 12 34 38Z" fill="var(--color-pep-safran)" />
    <rect x="70" y="58" width="40" height="30" rx="8" fill="var(--color-mocha-fg)" />
    <rect x="78" y="68" width="24" height="5" rx="2.5" fill="var(--color-ink)" />
    <rect x="78" y="77" width="16" height="5" rx="2.5" fill="var(--color-ink)" />
  </svg>,
];

/** Étapes du parcours, lisibles au téléphone (≤ 767 px) à la place du schéma. */
const PASTILLES = [
  "Votre entreprise utilise l’IA",
  "Votre rôle : fournisseur ou déployeur",
  "Art. 4 · maîtrise de l’IA",
  "Art. 50 · transparence",
];

/** Schéma décoratif : entreprise → rôle → articles (le texte est dit à côté, le schéma est masqué aux lecteurs d'écran). */
function Schema() {
  return (
    <svg viewBox="0 0 460 440" role="presentation" aria-hidden="true" focusable="false">
      <rect x="30" y="20" width="400" height="96" rx="22" fill="var(--color-mocha-fg)" />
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
        fill="var(--color-mocha-fg)"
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
        fill="var(--color-mocha-fg)"
      >
        transparence
      </text>
    </svg>
  );
}

export function CorpsAiAct2027() {
  const premieres = AI_ACT.faq.slice(0, 3);
  const autres = AI_ACT.faq.slice(3);
  const reponse = (f: (typeof AI_ACT.faq)[number]) => (
    <details key={f.q} {...(f === AI_ACT.faq[0] ? { open: true, "data-m": "" } : {})}>
      <summary>
        <span>
          <TexteMarque texte={f.q} />
        </span>
      </summary>
      <div className="rep">
        <p>
          <TexteMarque texte={f.r} />
        </p>
        {"lien" in f ? (
          <p>
            <Link href={adresse(f.lien.href)} prefetch={false}>
              {f.lien.texte}
            </Link>
          </p>
        ) : null}
      </div>
    </details>
  );
  return (
    <CadrePage2027 cle="ai-act">
      <Feuille />
      <JsonLd graphe={jsonLdAiAct()} />
      <div className="fq-ai">
        <section className="fq-band fq-band--mocha fq-ai-hero" aria-labelledby="hero-heading">
          <div className="p27-in fq-ai-in">
            <div>
              <FilAriane
                classe="fq-k-fil"
                items={[
                  { nom: "Accueil", href: "/" },
                  { nom: "FAQ", href: "/faq" },
                  { nom: "AI Act", href: "/faq/ai-act-2026" },
                ]}
              />
              <p>
                <Link className="fq-cap" href={adresse("/faq")} prefetch={false}>
                  <Pic nom="help" /> Questions fréquentes
                </Link>
              </p>
              <Titre niveau={1} texte={typo(AI_ACT.h1)} id="hero-heading" />
              <p className="fq-k-bref" data-en-bref>
                <EnBref texte={typo(AI_ACT.enBref)} />
              </p>
              <p className="fq-k-maj">
                Mis à jour le <time dateTime={AI_ACT.majIso}>{AI_ACT.majLisible}</time>
              </p>
              <div className="fq-k-act">
                <a className="fq-btn fq-btn--clair" href="#dates">
                  Voir les dates <Fleche />
                </a>
              </div>
            </div>
            <div className="fq-k-vis">
              <Schema />
            </div>
            <ol className="fq-past">
              {PASTILLES.map((p) => (
                <li key={p}>{p}</li>
              ))}
            </ol>
          </div>
        </section>

        <Bande
          fond="safran"
          id="dates"
          titre={{ avant: "Les dates à ", accent: "retenir" }}
          appui="Une application par étapes."
        >
          <ol className="fq-frise fq-mcar" tabIndex={0} role="region" aria-label="Les dates clés">
            {AI_ACT.frise.map((f) => (
              <li key={f.date}>
                <time>{f.date}</time>
                <b>{typo(f.titre)}</b>
                <span>{typo(f.appui)}</span>
              </li>
            ))}
          </ol>
          <PointsDefilement n={AI_ACT.frise.length} forme="pilule" />
          <details className="fq-k-note" data-m>
            <summary className="fq-plus">Précision sur l’article 4</summary>
            <p>{typo(AI_ACT.precisionArt4)}</p>
          </details>
        </Bande>

        <Bande
          fond="ivoire"
          id="articles"
          titre={{ avant: "Les articles qui ", accent: "reviennent" }}
        >
          <ul
            className="fq-art fq-mcar"
            tabIndex={0}
            role="region"
            aria-label="Les articles du règlement"
          >
            {AI_ACT.articles.map((a) => (
              <li key={a.n}>
                <article className={`fq-ta-${a.teinte}`}>
                  <span className="fq-n" aria-hidden="true" data-n={a.n} />
                  <span className="fq-ic">
                    <Pic nom={a.icone} />
                  </span>
                  <h3>{typo(a.titre)}</h3>
                  <p>{typo(a.ligne)}</p>
                  <details>
                    <summary
                      className="fq-plus"
                      aria-label={`Le détail : ${a.titre.split(" : ")[1]}`}
                    >
                      Le détail
                    </summary>
                    <p>{typo(a.detail)}</p>
                  </details>
                </article>
              </li>
            ))}
          </ul>
          <PointsDefilement n={AI_ACT.articles.length} forme="pilule" />
        </Bande>

        <Bande
          fond="mocha"
          id="role"
          titre={{ avant: "Fournisseur ou ", accent: "déployeur", apres: " ?" }}
        >
          <div className="fq-roles">
            {AI_ACT.roles.map((r, i) => (
              <article key={r.titre}>
                {ROLE_ICONE[i]}
                <div>
                  <h3>{r.titre}</h3>
                  <p>{typo(r.texte)}</p>
                </div>
              </article>
            ))}
          </div>
          <details className="fq-k-note" data-m>
            <summary className="fq-plus">Précision</summary>
            <p>{typo(AI_ACT.precisionRole)}</p>
          </details>
        </Bande>

        <Bande
          fond="peche"
          id="commencer"
          titre={{ avant: "Par où ", accent: "commencer" }}
          appui="Quatre gestes simples, dans cet ordre."
        >
          <ol
            className="fq-ge fq-mcar"
            tabIndex={0}
            role="region"
            aria-label="Les gestes pour commencer"
          >
            {AI_ACT.gestes.map((g) => (
              <li key={g.titre}>
                <span className="fq-gi">
                  <PicGeste nom={g.icone} />
                </span>
                <h3>{g.titre}</h3>
                <p>{typo(g.texte)}</p>
              </li>
            ))}
          </ol>
          <PointsDefilement n={AI_ACT.gestes.length} forme="pilule" />
          <LienFl href="/guide-ia">Le registre des usages, dans le Guide IA entreprise</LienFl>
        </Bande>

        <Bande
          fond="sable"
          id="axion"
          titre={{ avant: "Des équipes formées, qui utilisent l’IA ", accent: "sereinement" }}
        >
          <div className="fq-duo">
            <article>
              <h3>Nous faisons</h3>
              <ul>
                {AI_ACT.nousFaisons.map((x) => (
                  <li key={x.gras}>
                    <PicOuiNon oui />
                    <span>
                      <b>{x.gras}</b>
                      <i>{x.suite}</i>
                    </span>
                  </li>
                ))}
              </ul>
            </article>
            <article className="fq-non">
              <h3>Nous ne faisons pas</h3>
              <ul>
                {AI_ACT.nousNeFaisonsPas.map((x) => (
                  <li key={x.gras}>
                    <PicOuiNon oui={false} />
                    <span>
                      <b>{x.gras}</b>
                      <i>{x.suite}</i>
                    </span>
                  </li>
                ))}
              </ul>
            </article>
          </div>
          <LienFl href="/journee-ia">Voir la Journée IA</LienFl>
          <div className="fq-k-act">
            <BoutonAppel depuis="ai-act-axion" classe="fq-btn" fleche={<Fleche />} />
          </div>
        </Bande>

        <section
          className="fq-band fq-band--ivoire"
          id="questions"
          aria-labelledby="titre-questions"
        >
          <div className="p27-in">
            <div className="fq-k-sech">
              <Titre niveau={2} texte="Vos questions sur l’AI Act" id="titre-questions" />
            </div>
            <div className="fq-k-faq">{premieres.map(reponse)}</div>
            <details className="fq-k-reste" data-m>
              <summary>Voir les {autres.length} autres questions</summary>
              <div className="fq-k-faq fq-k-faq-i">{autres.map(reponse)}</div>
            </details>
            <div className="fq-ai-src">
              <details data-m>
                <summary className="fq-plus">Sources et relecture</summary>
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
                  <time dateTime={AI_ACT.majIso}>{AI_ACT.majLisible}</time>.
                </p>
              </details>
            </div>
            <MentionIA quiSommesNous />
          </div>
        </section>

        <Bande fond="peche" id="liees" titre={{ avant: "À lire ", accent: "ensuite" }}>
          <ul className="fq-k-lies">
            {AI_ACT.lires.map((l) => (
              <li key={l.href}>
                <Link href={adresse(l.href)} prefetch={false}>
                  <span>
                    {typo(l.titre)}
                    <small>{l.appui}</small>
                  </span>
                  <Fleche />
                </Link>
              </li>
            ))}
          </ul>
        </Bande>

        <AppelFinal depuis="ai-act-fin" titre={AI_ACT.finale} />
      </div>
    </CadrePage2027>
  );
}

/** Texte courant : « Axion-IA.com » reste d'un seul tenant (maquette). */
function TexteMarque({ texte }: { texte: string }) {
  const marque = "Axion-IA.com";
  const morceaux = typo(texte).split(marque);
  return (
    <>
      {morceaux.map((m, i) => (
        <span key={i}>
          {i > 0 ? <span className="fq-nw">{marque}</span> : null}
          {m}
        </span>
      ))}
    </>
  );
}
