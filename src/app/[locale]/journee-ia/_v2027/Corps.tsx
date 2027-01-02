/**
 * La Journée IA, corps v2027 : composant SERVEUR, aucun JavaScript client (aucun « use client » ici ni en dessous).
 * Rendu seulement si `pageNouvelle("journee-ia", locale)` (aperçu admin, ou clé à « nouvelle »).
 *
 * Décision de Will (19/12/2026) : la MAQUETTE `17-journee-ia/fusion/maquette-journee-ia.html` fait référence, la page
 * codée la reproduit à l'identique, à 1 440 et à 390 px. Balisage et noms de classes = ceux de la maquette ; la feuille
 * `public/refonte/pages/journee-ia.css` est celle de la maquette, sous `.p27` (fichier statique, `FeuillePage2027`).
 * Ce qui diffère (liste commentée dans la PR) : chiffres et conditions lus dans `src/content`, JSON-LD inchangé,
 * carte « Qui vient dans votre entreprise » = composant du site (membres publiés), aucune personne écrite ici.
 * Sans JavaScript : « En bref », la fourche et la légende sont des `<details>` natifs. La fourche et la légende
 * sont ouvertes à l'ordinateur par `::details-content` (CSS) ; « En bref » est replié aussi sur ordinateur.
 */
import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import { preload } from "react-dom";

import { AffichesDeLaPage } from "@/components/affiches/AffichesDeLaPage";
import { CarteFranceUnique } from "@/components/carte-france/CarteFranceUnique";
import { CadrePage2027 } from "@/components/pages-2027/socle/CadrePage2027";
import { FaqRetrouvee } from "@/components/pages-2027/socle/FaqRetrouvee";
import { FeuillePage2027 } from "@/components/pages-2027/socle/FeuillePages2027";
import { BoutonAppel } from "@/components/pages-2027/socle/BoutonAppel";
import { FilAriane } from "@/components/pages-2027/socle/FilAriane";
import { JsonLd } from "@/components/pages-2027/socle/JsonLd";
import { lireCarteCollaborateurs } from "@/lib/equipe/carte-source";
import { lireMiniFichesCarte } from "@/lib/equipe/mini-fiche-carte";

import {
  APPEL_FINAL,
  AVANT,
  BRAS_DROIT,
  CLE_PAGE,
  CONDITIONS,
  DATE_MAJ_ISO,
  DATE_MAJ_LISIBLE,
  DEROULE,
  EN_BREF,
  FAQ_PLUS,
  FAQ_TITRE,
  FAQ_VISIBLES,
  FAQ_VISIBLES_D_EMBLEE,
  FIL,
  H1,
  ILLUSTRATION,
  PHRASE_HERO,
  PILIERS,
  POUR_QUI,
  PREMIER_ECHANGE_ET,
  PRIX_HERO,
  PRIX_HT,
  QUI_VIENT,
  RECEVEZ,
  REGARD,
  type QuestionJournee,
} from "./contenu-2027";
import { ImagesGalerieService } from "@/components/galerie/ImagesGalerieService";
import { fichesGaleriePourService } from "@/server/image-bank/liens-croises";
import { FAQ_RETROUVEE_JOURNEE, SUJET_FAQ_RETROUVEE_JOURNEE } from "./faq-retrouvee-2027";
import { jsonLdJourneeIa2027 } from "./jsonld-2027";

const BASE = "/refonte/pages/journee-ia";
const HERO_TELEPHONE = `${BASE}/hero-journee-m.svg`;
const HERO_ORDINATEUR = `${BASE}/hero-journee-d.svg`;
/** Le grand immeuble de l'accueil, le même fichier (jamais une copie). */
const IMMEUBLE = "/refonte/pages/accueil/visuels/dir-a/hero-d.svg";

/** Pictogramme du sprite statique : traits en `currentColor`, aucune couleur écrite ici. */
function Pic({ id, className }: { id: string; className?: string }) {
  return (
    <svg className={className} aria-hidden="true" focusable="false">
      <use href={`${BASE}/sprite.svg#${id}`} />
    </svg>
  );
}

/** Titre à mot d'accent : « avant <em class="acc">accent</em> après ». Le montant reste d'un seul tenant dans le HTML
 *  (la garde des prix publics, tests/e2e/prix-publics.spec.ts, lit « 10 000 € » en entier). */
function Accent({ t }: { t: { avant?: string; accent: string; apres?: string } }) {
  return (
    <>
      {t.avant}
      <em className="acc">{t.accent}</em>
      {t.apres}
    </>
  );
}

/** « Axion-IA.com » ne se coupe jamais en fin de ligne (maquette : `.nw`). */
function SansCoupure({ texte }: { texte: string }) {
  const [avant, ...reste] = texte.split("Axion-IA.com");
  if (reste.length === 0) return <>{texte}</>;
  return (
    <>
      {avant}
      <span className="nw">Axion-IA.com</span>
      {reste.join("Axion-IA.com")}
    </>
  );
}

/** Astérisque : renvoi vers les conditions (cible tactile de 24 px au moins, 44 px au téléphone). */
function Etoile({
  marque = "*",
  libelle = "Voir les conditions de remboursement",
}: {
  marque?: string;
  libelle?: string;
}) {
  return (
    <a className="ast" href="#conditions" aria-label={libelle}>
      {marque}
    </a>
  );
}

function Fleche() {
  return <Pic id="i-arrow" />;
}

/** Réponse de FAQ : le texte brut (JSON-LD) dont les fragments `liens` deviennent des liens. */
function Reponse({ q }: { q: QuestionJournee }) {
  let morceaux: ReactNode[] = [q.r];
  for (const l of q.liens ?? []) {
    morceaux = morceaux.flatMap((m, i): ReactNode[] => {
      if (typeof m !== "string" || !m.includes(l.texte)) return [m];
      const [avant, ...reste] = m.split(l.texte);
      const lien = l.externe ? (
        <a key={`${l.texte}-${i}`} href={l.href} target="_blank" rel="noopener noreferrer">
          {l.texte}
        </a>
      ) : (
        <Link key={`${l.texte}-${i}`} href={l.href} prefetch={false}>
          {l.texte}
        </Link>
      );
      return [avant, lien, reste.join(l.texte)];
    });
  }
  return <p>{morceaux}</p>;
}

function QuestionFaq({ q, ouverte = false }: { q: QuestionJournee; ouverte?: boolean }) {
  return (
    <details name="faq-journee-ia" open={ouverte || undefined}>
      <summary data-faq-q>{q.q}</summary>
      <div className="reponse" data-faq-a>
        <Reponse q={q} />
      </div>
    </details>
  );
}

export async function CorpsJourneeIA2027() {
  const fichesGalerie = await fichesGaleriePourService(["audits", "interventions"]);
  // « Manrope 2027 » (`@font-face` de la feuille de la page) n'est découverte qu'avec la feuille : sans ce préchargement
  // elle arrive après le premier affichage et le premier écran glisse au changement de police (titres en 800, piliers,
  // prix : CLS mesuré de 0,06 à 0,09 à l'ordinateur). Même fichier que celui du site : aucun octet de plus.
  preload("/refonte/polices/manrope-latin-var.woff2", {
    as: "font",
    type: "font/woff2",
    crossOrigin: "anonymous",
  });
  // Illustration du haut (LCP) : annoncée dans <head>, la bonne seulement selon la largeur.
  preload(HERO_TELEPHONE, { as: "image", fetchPriority: "high", media: "(max-width:767px)" });
  preload(HERO_ORDINATEUR, { as: "image", fetchPriority: "high", media: "(min-width:768px)" });
  const { fiches } = await lireCarteCollaborateurs();
  const miniFiches = await lireMiniFichesCarte();
  const premieres = FAQ_VISIBLES.slice(0, FAQ_VISIBLES_D_EMBLEE);
  const autres = FAQ_VISIBLES.slice(FAQ_VISIBLES_D_EMBLEE);

  return (
    <CadrePage2027 cle={CLE_PAGE}>
      {/* Avant le contenu : la feuille de page n'est plus remontée dans <head> (cf. feuille-en-ligne.tsx). */}
      <FeuillePage2027 cle={CLE_PAGE} />
      <JsonLd graphe={jsonLdJourneeIa2027()} />

      {/* 1. Premier écran : titre, grande illustration, prix, bouton ; puis les quatre cartes et « En bref » */}
      <section className="hero2 hj" id="journee-ia" aria-labelledby="hero-heading">
        <div className="in hero-in">
          <FilAriane items={FIL} classe="fil" iconeAccueil={<Pic id="j-maison" />} />
          <div className="hj-g">
            <div className="hj-t">
              <h1 className="h1" id="hero-heading">
                <span className="pre">{H1.pre}</span>{" "}
                <span className="l1">
                  {H1.avant}
                  <span className="soul">
                    <em className="acc">{H1.accent}</em>
                    <svg viewBox="0 0 200 14" preserveAspectRatio="none" aria-hidden="true">
                      <path
                        d="M3 9C30 3 60 12 100 6S170 4 197 8"
                        vectorEffect="non-scaling-stroke"
                      />
                    </svg>
                  </span>
                  {H1.apres}
                </span>
              </h1>
              <p className="hj-phrase">{PHRASE_HERO}</p>
              <div className="hj-act">
                <BoutonAppel depuis="journee-ia-heros" classe="btn-p p27-btn" fleche={<Fleche />} />
                <p className="hj-note">{PREMIER_ECHANGE_ET}</p>
              </div>
            </div>
            <div className="hj-vis">
              <picture>
                <source
                  media="(max-width:767px)"
                  srcSet={HERO_TELEPHONE}
                  width={900}
                  height={760}
                />
                {}
                <img
                  src={HERO_ORDINATEUR}
                  width={1200}
                  height={856}
                  alt={ILLUSTRATION.alt}
                  fetchPriority="high"
                />
              </picture>
              <span className="hj-e e1" aria-hidden="true">
                {ILLUSTRATION.matin}
              </span>
              <span className="hj-e e2" aria-hidden="true">
                {ILLUSTRATION.apresMidi}
              </span>
              <p className="hj-prix">
                <b>{PRIX_HT}</b> <small>{PRIX_HERO.petit}</small>
              </p>
            </div>
          </div>
          <ul className="piliers" aria-label="Ce que vous recevez avec la Journée IA">
            {PILIERS.map((p) => (
              <li key={p.id} className={`pil ${p.id}`}>
                <span className="pic" aria-hidden="true">
                  <Pic id={p.icone} />
                </span>
                <p className="pt">
                  <b>{p.gros}</b>{" "}
                  <span>
                    {p.court}
                    {p.conditions ? <Etoile /> : null}
                    {p.long ? <span className="l">{p.long}</span> : null}
                  </span>
                </p>
              </li>
            ))}
          </ul>
          <details className="enbref-d" id="enbref">
            <summary>En bref</summary>
            <p className="enbref" data-en-bref>
              {EN_BREF}
              <Etoile libelle="Voir les conditions" />
            </p>
          </details>
        </div>
      </section>

      {/* 2. La vue d’ensemble : la liste et le grand immeuble */}
      <section className="band regard" id="regard" aria-labelledby="t-regard">
        <div className="in hj-rg">
          <div>
            <h2 className="h2" id="t-regard">
              <Accent t={REGARD.titre} />
            </h2>
            <p className="hj-rg-p">{REGARD.chapeau}</p>
            <ul className="hj-l">
              {REGARD.lignes.map((l) => (
                <li key={l.fort} className="ligne">
                  <Pic id={l.icone} className="lp" />
                  <p>
                    <b>{l.fort}</b> <span>{l.detail}</span>
                  </p>
                </li>
              ))}
            </ul>
            <p className="hj-rg-p">{REGARD.plusieursSites}</p>
            <p className="note-v">{REGARD.note}</p>
          </div>
          <Image
            className="hj-bat"
            src={IMMEUBLE}
            width={960}
            height={640}
            alt={REGARD.alt}
            unoptimized
            loading="lazy"
          />
        </div>
      </section>

      {/* 3. Le Bras droit IA, la phrase validée, aucune fonction */}
      <section className="band encre bras" id="bras-droit" aria-labelledby="t-bras">
        <div className="in">
          <h2 className="h2" id="t-bras">
            <Accent t={BRAS_DROIT.titre} />
          </h2>
          <p className="st">{BRAS_DROIT.appui}</p>
          <div className="bd-vis" aria-hidden="true">
            <Image
              src={`${BASE}/bras-droit.svg`}
              width={420}
              height={300}
              alt=""
              unoptimized
              loading="lazy"
            />
          </div>
          <p className="evol">{BRAS_DROIT.evolutif}</p>
          <p className="evol-l">
            <Link className="lien-fl" href={BRAS_DROIT.lien.href} prefetch={false}>
              {BRAS_DROIT.lien.libelle} <Fleche />
            </Link>
          </p>
        </div>
      </section>

      {/* 4. Ce qui vous reste, puis le prix (la promesse n'est pas répétée) */}
      <section className="band safran gains" id="gains" aria-labelledby="t-gains">
        <div className="in">
          <h2 className="h2" id="t-gains">
            <Accent t={RECEVEZ.titre} />
          </h2>
          <ul className="g-4">
            {RECEVEZ.cartes.map((c) => (
              <li key={c.image} className="gain">
                <div className="gv" aria-hidden="true">
                  <Image
                    src={`${BASE}/${c.image}.svg`}
                    width={280}
                    height={150}
                    alt=""
                    unoptimized
                  />
                </div>
                <p className="h3">
                  <span className="ck" aria-hidden="true" />
                  <span className="gt">{c.texte}</span>
                </p>
              </li>
            ))}
          </ul>
          <ul className="g-6">
            {RECEVEZ.lignes.map((l) => (
              <li key={l.fort} className="ligne">
                <span className="ck" aria-hidden="true" />
                <Pic id={l.icone} className="lp" />
                <p>
                  <b>
                    <SansCoupure texte={l.fort} />
                  </b>
                  {l.detail ? (
                    <>
                      {" "}
                      <span>
                        {l.detail}
                        {"conditions" in l && l.conditions ? (
                          <Etoile marque="**" libelle="Voir les conditions de la suite" />
                        ) : null}
                      </span>
                    </>
                  ) : null}
                </p>
              </li>
            ))}
          </ul>
          <div className="tout-cela">
            <p className="tc-l">
              <span>{RECEVEZ.toutCela.debut}</span> <b>{RECEVEZ.toutCela.prix}</b>
            </p>
            <p className="tc-s">{RECEVEZ.parPersonne}</p>
            <p className="tc-s tc-p">{RECEVEZ.perimetre}</p>
          </div>
          <p className="g-act">
            <BoutonAppel depuis="journee-ia-recevez" classe="btn-p p27-btn" fleche={<Fleche />} />
            <span className="g-gr">{RECEVEZ.gratuit}</span>
          </p>
          <p className="g-note">
            <a href="#conditions">{RECEVEZ.note.lien}</a>
            <span className="gn-l">{RECEVEZ.note.suite}</span>
          </p>
        </div>
      </section>

      {/* 5. La journée : matin, après-midi, soir, rapport */}
      <section className="band peche deroule" id="deroule" aria-labelledby="t-deroule">
        <div className="in">
          <h2 className="h2" id="t-deroule">
            <Accent t={DEROULE.titre} />
          </h2>
          <nav className="cadran" aria-label="Les temps de la journée">
            <ol>
              {DEROULE.temps.map((t) => (
                <li key={t.id}>
                  <a href={`#${t.id}`} data-k={t.id}>
                    {t.libelle}
                  </a>
                </li>
              ))}
            </ol>
          </nav>
          {DEROULE.chapitres.map((c) => (
            <article key={c.id} className={c.inverse ? "chap inv" : "chap"} id={c.id}>
              <div className="chap-s">
                <Image
                  src={`${BASE}/${c.scene}.svg`}
                  width={1200}
                  height={420}
                  alt={c.alt}
                  unoptimized
                  loading="lazy"
                />
                {"accroche" in c ? <p className="chap-cit">«&nbsp;{c.accroche}&nbsp;»</p> : null}
              </div>
              <div className="chap-t">
                <h3 className="h3">{c.titre}</h3>
                {"geant" in c ? (
                  <p className="geant">
                    {c.geant.avant ? <span>{c.geant.avant}</span> : null} <b>{c.geant.nombre}</b>{" "}
                    {c.geant.apres}
                  </p>
                ) : null}
                <p>{c.texte}</p>
                {"reglement" in c ? <p>{c.reglement}</p> : null}
                {"exemple" in c ? (
                  <div className="graphe" role="img" aria-label={c.exemple.alt}>
                    <Image
                      src={`${BASE}/exemple-matin.svg`}
                      width={340}
                      height={150}
                      alt=""
                      unoptimized
                      loading="lazy"
                    />
                  </div>
                ) : null}
                {"lien" in c ? (
                  <p className="liens">
                    <Link className="lien-fl" href={c.lien.href} prefetch={false}>
                      {c.lien.libelle} <Fleche />
                    </Link>
                  </p>
                ) : null}
              </div>
            </article>
          ))}
        </div>
      </section>

      {/* 6. Avant de signer, rien à perdre */}
      <AffichesDeLaPage chemin="/journee-ia" />

      <section className="band sable avant" id="avant" aria-labelledby="t-avant">
        <div className="in avant-g">
          <div className="avant-t">
            <h2 className="h2" id="t-avant">
              <Accent t={AVANT.titre} />
            </h2>
            <div className="avant-m">
              <Image
                src={`${BASE}/scene-avant.svg`}
                width={1200}
                height={420}
                alt={AVANT.sceneAlt}
                unoptimized
                loading="lazy"
              />
            </div>
            <div className="chemin">
              <ol className="etapes" aria-label="Avant la signature, puis le rapport">
                {AVANT.etapes.map((e, i) => (
                  <li
                    key={e.libelle}
                    className={["pas", i === 2 ? "sign" : "", i === 3 ? "f-dep" : ""]
                      .join(" ")
                      .trim()}
                  >
                    <span className={e.icone ? "nd" : "nd sg"}>
                      {e.icone ? <Pic id={e.icone} /> : <i aria-hidden="true" />}
                    </span>
                    <p className="h3">{e.libelle}</p>
                  </li>
                ))}
              </ol>
              <div className="fourche">
                <div className="f-b bas">
                  <p className="f-l">{AVANT.bas.etiquette}</p>
                  <p>
                    {AVANT.bas.texte}
                    <Etoile libelle="Voir les conditions" />
                  </p>
                </div>
                <details className="f-b haut f-d">
                  <summary className="f-l">{AVANT.haut.etiquette}</summary>
                  <p>
                    {AVANT.haut.texte}
                    <Etoile marque="**" libelle="Voir les conditions" />
                  </p>
                </details>
              </div>
            </div>
          </div>
        </div>
        <div className="in">
          <details className="repli">
            <summary>{CONDITIONS.resume}</summary>
            <div className="cont" id="conditions">
              {CONDITIONS.paragraphes.map((p) => (
                <p key={p.slice(0, 40)}>{p}</p>
              ))}
              <p>
                <Link href={CONDITIONS.simulateur.href} prefetch={false}>
                  {CONDITIONS.simulateur.libelle}
                </Link>
              </p>
              <p>{CONDITIONS.regle}</p>
              <p>{CONDITIONS.condition}</p>
              <p>{CONDITIONS.etoile}</p>
              <p>{CONDITIONS.deduction}</p>
              <p>
                {CONDITIONS.liens.map((l, i) => (
                  <span key={l.href}>
                    {i > 0 ? " · " : null}
                    <Link href={l.href} prefetch={false}>
                      {l.libelle}
                    </Link>
                  </span>
                ))}
              </p>
            </div>
          </details>
        </div>
      </section>

      {/* 7. De l'artisan à la collectivité : la scène des structures, un titre, une phrase */}
      <section className="band struct" id="structures" aria-labelledby="t-struct">
        <div className="in">
          <h2 className="h2" id="t-struct">
            <Accent t={POUR_QUI.titre} />
          </h2>
          <div className="rue">
            <div className="rue-d">
              <Image
                src={`${BASE}/scene-structures.svg`}
                width={1200}
                height={420}
                alt={POUR_QUI.alt}
                unoptimized
                loading="lazy"
              />
            </div>
            <div className="crop crop-g" aria-hidden="true" />
            <div className="crop crop-d" aria-hidden="true" />
          </div>
          <p className="note-v">{POUR_QUI.suite}</p>
        </div>
      </section>

      {/* 8. Qui vient dans votre entreprise : la carte du site (membres publiés), aucune personne écrite ici */}
      <section className="band vient" id="qui-vient" aria-labelledby="t-vient">
        <div className="in">
          <div className="vient-c">
            <div className="vient-t">
              <h2 className="h2" id="t-vient">
                <Accent t={QUI_VIENT.titre} />
              </h2>
              <p className="fond">{QUI_VIENT.phrase}</p>
              <p className="lien-eq">
                <Link className="lien-fl" href={QUI_VIENT.lien.href} prefetch={false}>
                  {QUI_VIENT.lien.libelle} <Fleche />
                </Link>
              </p>
            </div>
            {/* Une carte s'affiche TOUJOURS, comme à l'accueil : sans fiche (base absente ou vide), la carte de référence. */}
            <div className="carte-j">
              {fiches.length > 0 ? (
                <CarteFranceUnique usage="collaborateurs" fiches={fiches} miniFiches={miniFiches} />
              ) : (
                <CarteFranceUnique usage="reference" />
              )}
            </div>
          </div>
        </div>
      </section>

      {/* 9. Questions fréquentes */}
      <section className="band faq" id="faq" aria-labelledby="t-faq">
        <div className="in faq-g">
          <div className="tete">
            <h2 className="h2 large" id="t-faq">
              <Accent t={FAQ_TITRE} />
            </h2>
            <span className="grand-q" aria-hidden="true">
              ?
            </span>
          </div>
          <div className="qs">
            {premieres.map((q, i) => (
              <QuestionFaq key={q.q} q={q} ouverte={i === 0} />
            ))}
            <details className="autres" id="autres-q">
              <summary>Autres questions</summary>
              {autres.map((q) => (
                <QuestionFaq key={q.q} q={q} />
              ))}
            </details>
          </div>
          <div className="plus">
            <p>
              <Link className="lien-fl" href={FAQ_PLUS.href} prefetch={false}>
                {FAQ_PLUS.libelle} <Fleche />
              </Link>
            </p>
          </div>
          <p className="src">
            Page mise à jour le <time dateTime={DATE_MAJ_ISO}>{DATE_MAJ_LISIBLE}</time>.
          </p>
        </div>
      </section>

      <FaqRetrouvee sujet={SUJET_FAQ_RETROUVEE_JOURNEE} questions={FAQ_RETROUVEE_JOURNEE} />

      <ImagesGalerieService
        fiches={fichesGalerie}
        titre={{ avant: "La Journée IA ", accent: "en images" }}
        fond="sable"
      />
      {/* 11. Appel final : la scène de nuit de la maquette 17 (lune et fenêtre) */}
      <section className="nuit" id="appel-final" aria-labelledby="t-final">
        <div className="in">
          <h2 className="h2" id="t-final">
            <Accent t={APPEL_FINAL.titre} />
          </h2>
          <p className="st">{APPEL_FINAL.appui}</p>
          <div className="actions">
            <BoutonAppel depuis="journee-ia-fin" classe="btn-p clair p27-btn" fleche={<Fleche />} />
            <Link className="l lien-f" href={APPEL_FINAL.decide.href} prefetch={false}>
              {APPEL_FINAL.decide.libelle}
            </Link>
          </div>
        </div>
        {/* eslint-disable @next/next/no-img-element -- scènes de nuit décoratives, deux largeurs */}
        <img
          className="fen fen-m"
          src={`${BASE}/nuit-m.svg`}
          alt=""
          width={390}
          height={120}
          loading="lazy"
        />
        <img
          className="fen fen-d"
          src={`${BASE}/nuit-d.svg`}
          alt=""
          width={1440}
          height={150}
          loading="lazy"
        />
        {/* eslint-enable @next/next/no-img-element */}
      </section>
    </CadrePage2027>
  );
}
