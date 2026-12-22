/**
 * « Dossier apporteur d'affaires » v2027, corps SERVEUR. Rendu seulement si `pageNouvelle(CLE_DOSSIER_APPORTEUR, locale)`.
 * Le formulaire est le `CommercialApplicationWizard` de l'ancienne page (une question par écran, brouillon, reprise par
 * e-mail), reçu en enfant, inchangé. Aucun montant tapé : prix et commission viennent de `chiffresApporteurs()`
 * (`pricing.ts`), la commission ne s'affiche que si l'interrupteur R7 le permet. FAQ et JSON-LD : ceux de l'ancienne
 * page (`faqDossier`, `webPageApporteurs`, `faqApporteurs`).
 * Idée visuelle : le chronomètre arrêté sur trois minutes, « 3 min » en très grand, tampon « Sans CV ».
 * Vocabulaire : « apporteur d'affaires » est permis ici (côté recrutement). CSS : `apporteur-dossier.css`.
 */
import type { ReactNode } from "react";

import type { Chiffres, QuestionReponse } from "@/components/recrutement/landings/chiffres";
import { CadrePage2027 } from "@/components/pages-2027/socle/CadrePage2027";
import { Faq } from "@/components/pages-2027/socle/Faq";
import { FeuillePage2027 } from "@/components/pages-2027/socle/FeuillePages2027";
import { FilAriane } from "@/components/pages-2027/socle/FilAriane";
import { JsonLd } from "@/components/pages-2027/socle/JsonLd";
import { Section } from "@/components/pages-2027/socle/Section";
import { Titre } from "@/components/pages-2027/socle/Titre";

import { CLE_DOSSIER_APPORTEUR, FEUILLE_FORMULAIRE } from "../../../carrieres/_v2027/cles";
import { Picto, type NomPicto } from "../../../carrieres/_v2027/pictos";

const FIL = [
  { nom: "Accueil", href: "/" },
  { nom: "Devenir apporteur d’affaires", href: "/devenir-commercial-ia" },
  { nom: "Dossier", href: "/devenir-commercial-ia/candidature" },
];

const REPERES: ReadonlyArray<{ picto: NomPicto; texte: string }> = [
  { picto: "horloge", texte: "3 minutes" },
  { picto: "contrat", texte: "Aucun CV" },
  { picto: "carnet", texte: "8 questions" },
  { picto: "lien", texte: "Reprise à tout moment" },
];

const ENSUITE = [
  {
    titre: "Un e-mail de confirmation",
    texte:
      "Avec le bouton pour réserver votre échange de 15 minutes, et nos formations et prestations.",
    qui: "Tout de suite",
    picto: "courrier",
  },
  {
    titre: "Un échange de 15 minutes",
    texte: "En visio, à réserver depuis l’e-mail de confirmation, pour répondre à vos questions.",
    qui: "Axion-IA.com",
    picto: "camera",
  },
  {
    titre: "Votre lien personnel",
    texte:
      "Pour présenter vos premières entreprises et suivre chacune d’elles. Un contrat écrit, lu avant de signer.",
    qui: "Vous",
    picto: "lien",
  },
] as const satisfies ReadonlyArray<{ titre: string; texte: string; qui: string; picto: NomPicto }>;

/** Le chronomètre : cadran, aiguille arrêtée sur trois minutes. */
function Chrono() {
  return (
    <svg
      className="ado-chrono"
      viewBox="0 0 260 300"
      width="260"
      height="300"
      role="img"
      aria-label="Illustration : un chronomètre arrêté sur trois minutes"
      xmlns="http://www.w3.org/2000/svg"
    >
      <rect x="112" y="8" width="36" height="30" rx="8" className="cfo-s-mocha" />
      <rect
        x="196"
        y="52"
        width="30"
        height="20"
        rx="7"
        className="cfo-s-mocha"
        transform="rotate(42 211 62)"
      />
      <circle cx="130" cy="164" r="122" className="cfo-s-brique" />
      <circle cx="130" cy="164" r="100" className="cfo-s-ivoire" />
      <path d="M130 164V64A100 100 0 0 1 216.6 114z" className="cfo-s-safran" />
      {[0, 30, 60, 90, 120, 150, 180, 210, 240, 270, 300, 330].map((a) => (
        <rect
          key={a}
          x="127"
          y="72"
          width="6"
          height={a % 90 === 0 ? 18 : 10}
          rx="3"
          className="cfo-s-mocha"
          transform={`rotate(${a} 130 164)`}
        />
      ))}
      <g className="ado-aiguille">
        <rect x="125" y="84" width="10" height="92" rx="5" className="cfo-s-mocha" />
      </g>
      <circle cx="130" cy="164" r="13" className="cfo-s-brique-fonce" />
    </svg>
  );
}

export function CorpsDossierApporteur2027({
  p,
  faq,
  jsonLd,
  children,
}: {
  p: Chiffres;
  faq: QuestionReponse[];
  jsonLd: ReadonlyArray<Record<string, unknown>>;
  /** Le formulaire en étapes de l'ancienne page, inchangé. */
  children: ReactNode;
}) {
  return (
    <CadrePage2027 cle={CLE_DOSSIER_APPORTEUR}>
      <FeuillePage2027 cle={FEUILLE_FORMULAIRE} />
      <FeuillePage2027 cle="apporteur-dossier" />
      <JsonLd graphe={jsonLd} />

      {/* 1. Premier écran (B1 + B3) : « 3 min » en grand, le chronomètre, le dossier tout de suite */}
      <section className="cfo-zone ado" aria-labelledby="ado-h1">
        <div className="p27-in">
          <FilAriane items={FIL} />
          <div className="cfo-g">
            <div className="ado-t">
              <p className="cfo-kick">Dossier apporteur d’affaires</p>
              <Titre
                niveau={1}
                id="ado-h1"
                texte={{ avant: "Trois minutes, ", accent: "sans CV." }}
              />
              <div className="ado-scene">
                <p className="ado-gros" aria-hidden="true">
                  <b>3</b>
                  <span>min</span>
                </p>
                <figure className="ado-fig">
                  <Chrono />
                  <span className="ado-tampon" aria-hidden="true">
                    Sans CV
                  </span>
                </figure>
              </div>
              <p className="ado-appui" data-en-bref>
                Une question par écran. Vous pouvez vous arrêter et reprendre plus tard : nous vous
                envoyons un lien.
              </p>
              <ul className="cfo-reperes" aria-label="Ce que demande le dossier">
                {REPERES.map((r) => (
                  <li key={r.texte}>
                    <Picto nom={r.picto} />
                    {r.texte}
                  </li>
                ))}
              </ul>
              <p className="ado-rassure">Sans exclusivité · Aucun frais d’entrée</p>
            </div>
            <div className="cfo-feuille" id="dossier" role="region" aria-label="Votre dossier">
              {children}
            </div>
          </div>
        </div>
      </section>

      {/* 2. Ce qui se passe ensuite (B4, étapes numérotées reliées) */}
      <Section fond="mocha" id="ensuite" etiquette="ado-t-ensuite">
        <Titre
          niveau={2}
          id="ado-t-ensuite"
          texte={{ avant: "Ce qui se passe ", accent: "ensuite" }}
          large
        />
        <ol className="ado-etapes">
          {ENSUITE.map((e, i) => (
            <li key={e.titre}>
              <span className="ado-num" aria-hidden="true">
                {i + 1}
              </span>
              <span className="ado-qui">
                <Picto nom={e.picto} />
                {e.qui}
              </span>
              <h3>{e.titre}</h3>
              <p>{e.texte}</p>
            </li>
          ))}
        </ol>
      </Section>

      {/* 3. Rappel : une offre, une commission (B3, chiffres clés ; montants lus de pricing.ts) */}
      <Section fond="peche" id="rappel" etiquette="ado-t-rappel">
        <Titre
          niveau={2}
          id="ado-t-rappel"
          texte={{ avant: "Une offre, une ", accent: "commission" }}
          large
        />
        <ul className="ado-chiffres" aria-label="L’essentiel en chiffres">
          <li className="ado-c--prix">
            <b>{p.prix} HT</b>
            <span>la Journée IA, le même prix pour tous</span>
          </li>
          <li className="ado-c--com">
            {p.commissionPublique ? (
              <>
                <b>{p.commission} HT</b>
                <span>pour vous, par journée réglée · indicatif</span>
              </>
            ) : (
              <>
                <b>1 commission</b>
                <span>pour vous, sur chaque journée payée</span>
              </>
            )}
          </li>
          <li>
            <b>1 phrase</b>
            <span>à dire, rien à négocier</span>
          </li>
          <li>
            <b>Zéro</b>
            <span>frais à avancer, jamais</span>
          </li>
        </ul>
        <p className="ado-statut">
          <Picto nom="bulle" />
          Statut indépendant (micro-entreprise ou société) avec un SIREN actif. Sans SIREN, nous
          vous expliquons comment créer une micro-entreprise.
        </p>
      </Section>

      {/* 4. Questions (B12) : mêmes questions que le FAQPage (émis plus haut avec le WebPage) */}
      <Section id="questions" etiquette="ado-t-faq">
        <div className="ado-faq">
          <Titre niveau={2} id="ado-t-faq" texte={{ avant: "Avant de vous ", accent: "lancer" }} />
          <Faq
            id="faq-dossier"
            questions={faq.map((f) => ({ q: f.question, r: f.reponse }))}
            jsonLd={false}
            premiereOuverte
          />
        </div>
      </Section>

      {/* Barre collante, téléphone seulement : retour au dossier (CSS pur) */}
      <div className="ado-barre">
        <a className="p27-btn" href="#dossier">
          Remplir mon dossier
        </a>
      </div>
    </CadrePage2027>
  );
}
