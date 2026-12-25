/**
 * Corps v2027 de /fr/sous-processeurs : mêmes données (SSOT `@/content/subprocessors`), mêmes textes, mêmes chiffres
 * que la page actuelle, dans le cadre des pages de texte du socle.
 *
 * RÈGLE D'OR : aucun fait n'est écrit ici. La page prépare chaque libellé, chaque badge et chaque fiche ; ce corps ne
 * fait que les poser. Aucune table à défiler : chaque sous-traitant est une carte empilée (une colonne au téléphone,
 * deux dès 900 px), tout le texte reste dans le HTML et rien ne déborde à 390 px.
 *
 * Serveur seulement, sans JavaScript client.
 */
import { Fragment, type ReactNode } from "react";

import { Section } from "@/components/pages-2027/socle/Section";
import { Titre } from "@/components/pages-2027/socle/Titre";
import { CadreTexte2027 } from "../../accessibilite/_v2027/CadreTexte";

export type TonBadge = "ok" | "info" | "attente" | "neutre";
export interface BadgeVue {
  label: string;
  ton: TonBadge;
}

export interface FicheVue {
  name: string;
  location: string;
  statut: "actif" | "attente" | "historique";
  titreAttente: string;
  dpa: BadgeVue;
  transfert: BadgeVue;
  purpose: string;
  data: string;
  servers: string;
  legalBasis: string;
  documentationUrl?: string;
}

export interface GroupeVue {
  id: string;
  titre: string;
  intro: string;
  compte: number;
  libelleCompte: string;
  fiches: ReadonlyArray<FicheVue>;
}

export interface PropsCorpsSousProcesseurs {
  isFr: boolean;
  chip: string;
  title: string;
  titleEm: string;
  intro: string;
  nomFil: string;
  chemin: string;
  libelleMaj: string;
  dateIso: string;
  dateAffichee: string;
  enBref: string;
  stats: ReadonlyArray<{ valeur: string; libelle: string }>;
  sommaire: ReadonlyArray<{ href: string; label: string }>;
  groupes: ReadonlyArray<GroupeVue>;
  faq: ReadonlyArray<{ question: string; answer: string }>;
  voirAussi: ReadonlyArray<{ href: string; label: string }>;
  jsonLd: ReadonlyArray<Record<string, unknown> | null | undefined | false>;
  /** Textes des trois blocs « Comment lire » et « Cadre réglementaire », repris de la page. */
  lecture: {
    titre: string;
    description: string;
    cartes: ReadonlyArray<{ titre: string; texte: string; badges?: ReadonlyArray<BadgeVue> }>;
  };
  cadre: {
    titre: string;
    description: string;
    cartes: ReadonlyArray<{
      titre: string;
      texte: string;
      sous?: ReadonlyArray<{ titre: string; texte: string }>;
    }>;
  };
  titreFaq: string;
  titreEnBref: string;
  libelleAllerA: string;
  libelleSommaire: string;
}

/** Le texte de la page garde ses `retours` en code : rendus en <code> (jamais les accents graves à l'écran). */
function AvecCode({ texte }: { texte: string }): ReactNode {
  return texte
    .split("`")
    .map((morceau, i) =>
      i % 2 === 1 ? <code key={i}>{morceau}</code> : <Fragment key={i}>{morceau}</Fragment>,
    );
}

function Pastille({ b }: { b: BadgeVue }) {
  return (
    <span className={`t-pill${b.ton === "neutre" ? "" : ` t-pill--${b.ton}`}`}>{b.label}</span>
  );
}

export function CorpsSousProcesseurs2027(p: PropsCorpsSousProcesseurs): ReactNode {
  const { isFr } = p;
  return (
    <CadreTexte2027
      cle="sous-processeurs"
      chip={p.chip}
      title={p.title}
      titleEm={p.titleEm}
      intro={p.intro}
      nomFil={p.nomFil}
      chemin={p.chemin}
      maj={
        <>
          {p.libelleMaj} : <time dateTime={p.dateIso}>{p.dateAffichee}</time>
        </>
      }
      jsonLd={p.jsonLd}
      voirAussi={p.voirAussi}
      libelleVoirAussi={isFr ? "Voir aussi" : "See also"}
      libelleTexte={isFr ? "Texte" : "Text"}
      large
      brefDansCorps
    >
      <Section etiquette="sp-en-bref">
        <Titre niveau={2} id="sp-en-bref" large texte={p.titreEnBref} />
        <p className="t-intro" data-answer data-en-bref>
          {p.enBref}
        </p>
        <dl className="t-stats">
          {p.stats.map((s) => (
            <div className="t-stat" key={s.libelle}>
              <dt>{s.libelle}</dt>
              <dd data-answer>{s.valeur}</dd>
            </div>
          ))}
        </dl>
        <nav className="t-aller" aria-label={p.libelleSommaire}>
          <p>{p.libelleAllerA}</p>
          <ul>
            {p.sommaire.map((l) => (
              <li key={l.href}>
                <a href={l.href}>{l.label}</a>
              </li>
            ))}
          </ul>
        </nav>
      </Section>

      <Section fond="sable" etiquette="sp-lire">
        <Titre niveau={2} id="sp-lire" large texte={p.lecture.titre} />
        <p className="t-intro">{p.lecture.description}</p>
        <div className="t-grille t-grille--3">
          {p.lecture.cartes.map((c) => (
            <div className="t-carte" key={c.titre}>
              <h3>{c.titre}</h3>
              <p>{c.texte}</p>
              {c.badges ? (
                <div className="t-pills">
                  {c.badges.map((b) => (
                    <Pastille key={b.label} b={b} />
                  ))}
                </div>
              ) : null}
            </div>
          ))}
        </div>
      </Section>

      <Section>
        {p.groupes.map((g) => (
          <div className="t-cat" id={`sp-${g.id}`} key={g.id}>
            <h2 data-speakable>
              {g.titre}
              <span>
                {g.compte} {g.libelleCompte}
              </span>
            </h2>
            <p className="t-cat-i">{g.intro}</p>
            <div className="t-grille t-grille--2">
              {g.fiches.map((s) => (
                <article className="t-carte" key={s.name}>
                  {/* Fiche repliée au téléphone (25 fiches dépliées = 38 000 px), dépliée dès 768 px par la feuille :
                      tout le texte reste dans le HTML. */}
                  <details>
                    <summary>
                      <div className="t-tete">
                        <h3>{s.name}</h3>
                        {s.statut === "attente" ? (
                          <span className="t-pill t-pill--attente" title={s.titreAttente}>
                            {isFr ? "Activation en attente" : "Pending activation"}
                          </span>
                        ) : s.statut === "historique" ? (
                          <span className="t-pill t-pill--histo">
                            {isFr ? "Historique" : "Historical"}
                          </span>
                        ) : (
                          <span className="t-pill t-pill--ok">{isFr ? "Actif" : "Active"}</span>
                        )}
                      </div>
                      <p className="t-lieu">{s.location}</p>
                      <span className="pl" aria-hidden="true" />
                    </summary>
                    <div className="t-fiche-c">
                      <div className="t-pills">
                        <Pastille b={s.dpa} />
                        <Pastille b={s.transfert} />
                      </div>
                      <dl className="t-champs">
                        <div className="t-large-c">
                          <dt>{isFr ? "Finalité" : "Purpose"}</dt>
                          <dd>
                            <AvecCode texte={s.purpose} />
                          </dd>
                        </div>
                        <div className="t-large-c">
                          <dt>{isFr ? "Données traitées" : "Data processed"}</dt>
                          <dd>
                            <AvecCode texte={s.data} />
                          </dd>
                        </div>
                        <div>
                          <dt>{isFr ? "Serveurs" : "Servers"}</dt>
                          <dd>
                            <AvecCode texte={s.servers} />
                          </dd>
                        </div>
                        <div>
                          <dt>{isFr ? "Base légale" : "Legal basis"}</dt>
                          <dd>
                            <AvecCode texte={s.legalBasis} />
                          </dd>
                        </div>
                      </dl>
                      {s.documentationUrl ? (
                        <p className="t-doc">
                          <a
                            className="t-lien"
                            href={s.documentationUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                          >
                            {isFr
                              ? "Documentation & DPA du prestataire\u00a0→"
                              : "Provider documentation & DPA\u00a0→"}
                          </a>
                        </p>
                      ) : null}
                    </div>
                  </details>
                </article>
              ))}
            </div>
          </div>
        ))}
      </Section>

      <Section fond="sable" id="cadre-reglementaire" etiquette="sp-cadre">
        <Titre niveau={2} id="sp-cadre" large texte={p.cadre.titre} />
        <p className="t-intro">{p.cadre.description}</p>
        <div className="t-grille t-grille--3">
          {p.cadre.cartes.map((c) => (
            <div className="t-carte" key={c.titre}>
              <h3>{c.titre}</h3>
              <p>{c.texte}</p>
              {c.sous?.map((x) => (
                <div key={x.titre}>
                  <h4>{x.titre}</h4>
                  <p>{x.texte}</p>
                </div>
              ))}
            </div>
          ))}
        </div>
      </Section>

      <Section id="faq" etiquette="sp-faq">
        <Titre niveau={2} id="sp-faq" large texte={p.titreFaq} />
        <div className="t-faq">
          {p.faq.map((f) => (
            <div key={f.question}>
              <h3 data-faq-q>{f.question}</h3>
              <p data-faq-a>{f.answer}</p>
            </div>
          ))}
        </div>
      </Section>
    </CadreTexte2027>
  );
}
