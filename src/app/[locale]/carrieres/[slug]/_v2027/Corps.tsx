/**
 * Fiche d'une offre d'emploi v2027, corps SERVEUR, aucun JavaScript client. Rendu seulement si
 * `pageNouvelle(CLE_OFFRE, locale)`. Toutes les données sont calculées par `page.tsx` (inchangé) et passées telles
 * quelles : même JobPosting, même WebPage, même FAQ, mêmes liens, même adresse de candidature.
 * Idée visuelle : le billet d'entrée. Les faits clés du poste tiennent sur un billet à talon détachable, incliné.
 * Aucune photo de banque d'images (charte § 10) : vignette dessinée du métier. Vouvoiement (charte § 2).
 * CSS : `public/refonte/pages/carriere-offre.css` (+ `carrieres.css` pour les cartes d'offre et les vignettes).
 */
import Link from "next/link";

import { JOURNEE_IA, PRESTATIONS } from "@/components/nav/v2027/nav-registre";
import { CadrePage2027 } from "@/components/pages-2027/socle/CadrePage2027";
import { Faq } from "@/components/pages-2027/socle/Faq";
import { FeuillePage2027 } from "@/components/pages-2027/socle/FeuillePages2027";
import { FilAriane } from "@/components/pages-2027/socle/FilAriane";
import { JsonLd } from "@/components/pages-2027/socle/JsonLd";
import { Section } from "@/components/pages-2027/socle/Section";
import { Titre } from "@/components/pages-2027/socle/Titre";
import { BlocAvisCollaborateurs } from "@/components/reviews/BlocAvisCollaborateurs";
import { careerCategoryLabel } from "@/content/careers/categories";
import { EMPLOYER_BRAND } from "@/content/careers/employer-brand";

import type { JobOffer } from "../../../../../../prisma/generated/client";
import { typo } from "../../../presse/_v2027/Morceaux";
import { CarteOffre } from "../../_v2027/CarteOffre";
import { CLE_OFFRE, marqueComplete, marqueCompleteHtml } from "../../_v2027/cles";
import { Picto, VignetteMetier, type NomPicto } from "../../_v2027/pictos";

export interface DonneesOffre2027 {
  offre: JobOffer;
  titre: string;
  resume: string;
  /** Corps déjà assaini et liens internes déjà préfixés (même traitement que l'ancienne page). */
  corpsHtml: string;
  faits: ReadonlyArray<{ label: string; value: string }>;
  /** Libellé de la pastille : « Vivier de candidatures », « Recrutement permanent » ou « Poste ouvert ». */
  etat: string;
  lieu: string;
  paysEligibles: ReadonlyArray<string>;
  mentionDate: string;
  /** Offre en vivier : phrase lisible, au-dessus du bouton. */
  phraseVivier: string | null;
  /** Offre ouverte aux indépendants : mention discrète sous la date (inchangée). */
  mentionReguliere: string | null;
  cloturee: boolean;
  pourvue: boolean;
  lienPostuler: string;
  avantages: ReadonlyArray<string>;
  villes: ReadonlyArray<string>;
  /** Étapes réelles d'un intervenant (formateur) ; `null` pour les autres offres. */
  etapes: ReadonlyArray<string> | null;
  titreEtapes: string;
  faq: ReadonlyArray<{ question: string; answer: string }>;
  suggerees: JobOffer[];
  encadreIndependant: { lien: string; tarif: string | null } | null;
  jsonLd: ReadonlyArray<Record<string, unknown> | null>;
}

/** Les cinq offres, dans l'ordre du menu : libellés et liens lus dans le registre de navigation. */
const EXPERTISES = [JOURNEE_IA, ...PRESTATIONS];

const ACCOMPAGNEMENT: ReadonlyArray<{ picto: NomPicto; titre: string; texte: string }> = [
  { picto: "diplome", titre: "Votre formation", texte: EMPLOYER_BRAND.formationFr },
  { picto: "main", titre: "Votre intégration", texte: EMPLOYER_BRAND.integrationFr },
  {
    picto: "bulle",
    titre: "Autonomie et franchise",
    texte:
      "Peu de réunions, beaucoup de confiance. On dit ce qui marche, ce qui ne marchera pas, et on livre.",
  },
];

/** Un « · » ne commence jamais une ligne : il reste collé au mot qui le précède. */
const insecable = (s: string): string => s.replace(/ · /g, "\u00a0· ");

function BoutonPostuler({
  lien,
  depuis,
  libelle = "Postuler",
}: {
  lien: string;
  depuis: string;
  libelle?: string;
}) {
  return (
    <Link
      className="p27-btn"
      href={`/fr${lien}`}
      prefetch={false}
      data-cta={`career-apply-${depuis}`}
    >
      {libelle}
    </Link>
  );
}

/**
 * Une annonce peut ouvrir sur des `h3` sans `h2` au-dessus (saut de niveau sous le `h1`). Ceux qui précèdent le premier
 * `h2` passent en `h2` ; la classe `cof-h3` leur garde le dessin d'un `h3` (`carriere-offre.css`). Les suivants ne
 * changent pas. Affichage seulement : le JobPosting est construit par `page.tsx` à partir du texte de l'offre.
 */
function niveauxDeTitres(html: string): string {
  const premier = html.search(/<h2[\s>]/i);
  const fin = premier < 0 ? html.length : premier;
  const tete = html
    .slice(0, fin)
    .replace(/<h3(?=[\s>])([^>]*)>/gi, (_, attributs: string) =>
      /\sclass="/i.test(attributs)
        ? `<h2${attributs.replace(/(\sclass=")/i, "$1cof-h3 ")}>`
        : `<h2 class="cof-h3"${attributs}>`,
    )
    .replace(/<\/h3>/gi, "</h2>");
  return tete + html.slice(fin);
}

export async function CorpsOffre2027({ d }: { d: DonneesOffre2027 }) {
  const { offre } = d;
  const [premier, ...autres] = d.faits;
  const fil = [
    { nom: "Accueil", href: "/" },
    { nom: "Carrières", href: "/carrieres" },
    { nom: d.titre, href: `/carrieres/${offre.slug}` },
  ];

  return (
    <CadrePage2027 cle={CLE_OFFRE}>
      <FeuillePage2027 cle="carrieres" />
      <FeuillePage2027 cle="carriere-offre" />
      {/* Repli calibré lettre à lettre (`@font-face` seuls), utilisé par le premier écran. */}
      <FeuillePage2027 cle="titres-repli" />
      <JsonLd graphe={d.jsonLd} />

      {/* 1. Premier écran (B1 + B3) : l'intitulé, le billet des faits clés, un seul bouton */}
      <section className="cof-hero" aria-labelledby="cof-h1">
        <div className="p27-in">
          <FilAriane items={fil} />
          {d.cloturee ? (
            <p className="cof-clos" role="status">
              {d.pourvue
                ? "Cette offre est pourvue. Merci de votre intérêt : d’autres postes vous attendent."
                : "Cette offre est clôturée."}
            </p>
          ) : null}
          <div className="cof-hero-g">
            <div className="cof-hero-t">
              <p className="cof-kick">
                <span className="cof-point" aria-hidden="true" />
                <span className="cof-kick-l">
                  <span>{d.etat}</span> <span>{insecable(d.lieu)}</span>
                </span>
              </p>
              <h1 id="cof-h1" className="p27-h p27-h--1">
                {typo(marqueComplete(d.titre))}
              </h1>
              <p className="cof-lead" data-speakable data-en-bref>
                {marqueComplete(d.resume)}
              </p>
              {d.paysEligibles.length > 1 ? (
                <p className="cof-pays" data-speakable>
                  Candidatures ouvertes depuis <strong>{d.paysEligibles.join(" · ")}</strong>
                </p>
              ) : null}
              {d.phraseVivier ? (
                <p className="cof-vivier" data-speakable>
                  {typo(d.phraseVivier)}
                </p>
              ) : null}
              {!d.cloturee ? (
                <div className="cof-actions">
                  <BoutonPostuler lien={d.lienPostuler} depuis="hero" />
                  <a className="cof-lien" href="#poste">
                    Lire le détail du poste
                  </a>
                </div>
              ) : null}
              <p className="cof-date">
                {d.mentionDate}
                {d.mentionReguliere ? (
                  <>
                    <br />
                    {d.mentionReguliere}
                  </>
                ) : null}
              </p>
            </div>

            <div className="cof-billet" role="group" aria-label="Le poste en bref">
              <div className="cof-billet-h">
                <VignetteMetier categorie={offre.category} />
                <p>
                  <span>{careerCategoryLabel(offre.category, true)}</span>
                  <b>Axion-IA.com</b>
                </p>
              </div>
              {premier ? (
                <p className="cof-vedette">
                  <span>{premier.label}</span>
                  <b>{insecable(premier.value)}</b>
                </p>
              ) : null}
              <dl className="cof-faits">
                {autres.map((f) => (
                  <div key={f.label}>
                    <dt>{f.label}</dt>
                    <dd>{insecable(f.value)}</dd>
                  </div>
                ))}
              </dl>
              <div className="cof-talon" aria-hidden="true">
                <span className="cof-barres" />
                <span className="cof-talon-m">Billet d’entrée</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 2. Le poste : texte de l'annonce et colonne de repères */}
      <Section id="poste">
        <div className="cof-poste">
          <article
            className="cof-corps"
            // Corps riche déjà assaini (liste blanche) par `page.tsx`, comme sur l'ancienne page.
            dangerouslySetInnerHTML={{ __html: niveauxDeTitres(marqueCompleteHtml(d.corpsHtml)) }}
          />
          <aside className="cof-cote">
            {!d.cloturee ? (
              <div className="cof-appel">
                <p>Prêt·e à nous rejoindre ? La candidature prend quelques minutes.</p>
                <BoutonPostuler
                  lien={d.lienPostuler}
                  depuis="aside"
                  libelle="Postuler maintenant"
                />
              </div>
            ) : null}
            {d.avantages.length > 0 ? (
              <div className="cof-bloc">
                <h2>Ce que nous proposons</h2>
                <ul className="cof-coches">
                  {d.avantages.map((a) => (
                    <li key={a}>
                      <Picto nom="coche" />
                      {a}
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
            {d.encadreIndependant ? (
              <div className="cof-bloc cof-bloc--peche">
                <h2>Vous êtes formateur indépendant ?</h2>
                <p>
                  Nous privilégions la collaboration avec des formateurs indépendants confirmés
                  {d.encadreIndependant.tarif ? ` : ${d.encadreIndependant.tarif}` : ""}, avec des
                  missions qui suivent la satisfaction de nos clients.
                </p>
                <Link
                  className="cof-lien"
                  href={`/fr${d.encadreIndependant.lien}`}
                  prefetch={false}
                >
                  Découvrir l’offre des indépendants
                </Link>
              </div>
            ) : null}
            <div className="cof-bloc">
              <h2>Nos expertises IA</h2>
              <ul className="cof-liens">
                {EXPERTISES.map((v) => (
                  <li key={v.href}>
                    <Link href={`/fr${v.href}`} prefetch={false}>
                      {v.fr}
                      <Picto nom="fleche" />
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
            <details className="cof-bloc cof-qui">
              <summary>
                <h2>Qui est Axion-IA.com ?</h2>
              </summary>
              <p>{EMPLOYER_BRAND.shortAboutFr}</p>
              <Link className="cof-lien" href="/fr/carrieres" prefetch={false}>
                Découvrir l’entreprise
              </Link>
            </details>
          </aside>
        </div>
      </Section>

      {/* 3. Où ce poste est ouvert (postes à plusieurs villes) */}
      {d.villes.length > 0 ? (
        <Section fond="peche" id="zone" etiquette="cof-t-zone">
          <div className="cof-zone">
            <div>
              <Titre
                niveau={2}
                id="cof-t-zone"
                texte={{ avant: "Où ce poste est ", accent: "ouvert" }}
              />
              <p className="cof-zone-n">
                <b>{d.villes.length}</b>
                <span>villes et leurs alentours</span>
              </p>
              <p className="cof-zone-l">
                Poste itinérant, organisé par secteurs : vous intervenez chez nos clients partout en
                France.
              </p>
            </div>
            <ul className="car-villes">
              {d.villes.map((v) => (
                <li key={v}>{v}</li>
              ))}
            </ul>
          </div>
        </Section>
      ) : null}

      {/* 4. Parcours (B4) : les vraies étapes d'un intervenant, ou l'accompagnement des autres postes */}
      {d.etapes ? (
        <Section fond="mocha" id="parcours" etiquette="cof-t-parcours">
          <Titre
            niveau={2}
            id="cof-t-parcours"
            texte={{ avant: "Avant votre première ", accent: "mission" }}
            large
          />
          <p className="cof-etapes-l">{d.titreEtapes}</p>
          <ol className="cof-etapes">
            {d.etapes.map((e, i) => (
              <li key={e}>
                <span className="cof-num" aria-hidden="true">
                  {i + 1}
                </span>
                {marqueComplete(e)}
              </li>
            ))}
          </ol>
        </Section>
      ) : (
        <Section fond="mocha" id="accompagnement" etiquette="cof-t-acc">
          <Titre
            niveau={2}
            id="cof-t-acc"
            texte={{ avant: "Comment nous vous ", accent: "accompagnons" }}
            large
          />
          <ul className="cof-acc">
            {ACCOMPAGNEMENT.map((a, i) => (
              <li key={a.titre}>
                <span className="cof-acc-n" aria-hidden="true">
                  0{i + 1}
                </span>
                <span className="cof-acc-p">
                  <Picto nom={a.picto} />
                </span>
                <h3>{a.titre}</h3>
                <p>{a.texte}</p>
              </li>
            ))}
          </ul>
        </Section>
      )}

      {/* 5. Questions (B12) : mêmes questions que le FAQPage */}
      <Section id="questions" etiquette="cof-t-faq">
        <div className="cof-faq">
          <Titre niveau={2} id="cof-t-faq" texte={{ accent: "Questions", apres: " fréquentes" }} />
          <Faq
            id="faq-offre"
            questions={d.faq.map((f) => ({
              q: typo(marqueComplete(f.question)),
              r: marqueComplete(f.answer),
            }))}
            premiereOuverte
          />
        </div>
      </Section>

      {/* 6. D'autres offres */}
      {d.suggerees.length >= 2 ? (
        <Section fond="sable" id="autres-offres" etiquette="cof-t-autres">
          <Titre
            niveau={2}
            id="cof-t-autres"
            texte={{ avant: "D’autres offres qui pourraient vous ", accent: "plaire" }}
            large
          />
          <ul className="car-cartes cof-autres">
            {d.suggerees.map((s) => (
              <li key={s.id}>
                <CarteOffre offre={s} niveau={3} resume={false} />
              </li>
            ))}
          </ul>
        </Section>
      ) : null}

      {/* 7. Appel final (B15) */}
      {!d.cloturee ? (
        <Section fond="encre" id="postuler" etiquette="cof-t-fin">
          <div className="cof-final">
            <Titre
              niveau={2}
              id="cof-t-fin"
              texte={{ avant: "Prêt·e à nous ", accent: "rejoindre", apres: " ?" }}
              large
            />
            <p>
              {d.etapes
                ? "La candidature prend quelques minutes. Elle ouvre un parcours en plusieurs étapes, détaillées plus haut."
                : "La candidature prend quelques minutes. Le CV est optionnel : ce qui compte, c’est votre motivation et ce que vous savez faire."}
            </p>
            <Link
              className="p27-btn cof-btn-clair"
              href={`/fr${d.lienPostuler}`}
              prefetch={false}
              data-cta="career-apply-footer"
            >
              Postuler maintenant
            </Link>
          </div>
        </Section>
      ) : null}

      <BlocAvisCollaborateurs />

      {/* Barre collante, téléphone seulement : CSS pur (sticky), aucun JavaScript */}
      {!d.cloturee ? (
        <div className="cof-barre">
          <BoutonPostuler lien={d.lienPostuler} depuis="sticky" />
        </div>
      ) : null}
    </CadrePage2027>
  );
}
