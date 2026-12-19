/**
 * La Journée IA, corps v2027 : composant SERVEUR, aucun JavaScript client (aucun « use client » ici ni en dessous).
 * Rendu seulement si `pageNouvelle("journee-ia", locale)` (aperçu admin, ou clé à « nouvelle »).
 *
 * La carte « Qui vient chez vous » est le composant existant du site (`CarteHub`), alimenté par la source unique
 * `lireCarteCollaborateurs()` : membres publiés seulement, jamais un prénom ni une ville écrits ici.
 * CSS : `public/refonte/pages/journee-ia.css` (fichier statique, sous `.p27`), lié par `FeuillePage2027`.
 */
import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";

import { HubShell } from "@/components/equipe/hub-maquette/HubShell";
import { CarteHub } from "@/components/equipe/hub-maquette/CarteHub";
import { CadrePage2027 } from "@/components/pages-2027/socle/CadrePage2027";
import { FeuillePage2027 } from "@/components/pages-2027/socle/FeuillePages2027";
import { BoutonAppel } from "@/components/pages-2027/socle/BoutonAppel";
import { FilAriane } from "@/components/pages-2027/socle/FilAriane";
import { JsonLd } from "@/components/pages-2027/socle/JsonLd";
import { Section } from "@/components/pages-2027/socle/Section";
import { Titre } from "@/components/pages-2027/socle/Titre";
import { lireCarteCollaborateurs } from "@/lib/equipe/carte-source";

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
  PILIERS,
  PRIX_HERO,
  PRIX_HT,
  QUI_VIENT,
  RECEVEZ,
  STRUCTURES,
  type QuestionJournee,
} from "./contenu-2027";
import { jsonLdJourneeIa2027 } from "./jsonld-2027";

const BASE = "/refonte/pages/journee-ia";

/** Pictogramme du sprite statique : traits en `currentColor`, aucune couleur écrite ici. */
function Pic({ id, className }: { id: string; className?: string }) {
  return (
    <svg className={className ?? "jia-ic"} aria-hidden="true" focusable="false">
      <use href={`${BASE}/sprite.svg#${id}`} />
    </svg>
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
    <a className="jia-ast" href="#conditions" aria-label={libelle}>
      {marque}
    </a>
  );
}

function Fleche() {
  return <Pic id="i-arrow" className="jia-fl" />;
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
      <div className="jia-rep" data-faq-a>
        <Reponse q={q} />
      </div>
    </details>
  );
}

export async function CorpsJourneeIA2027() {
  const { fiches } = await lireCarteCollaborateurs();
  const premieres = FAQ_VISIBLES.slice(0, FAQ_VISIBLES_D_EMBLEE);
  const autres = FAQ_VISIBLES.slice(FAQ_VISIBLES_D_EMBLEE);

  return (
    <CadrePage2027 cle={CLE_PAGE}>
      <FeuillePage2027 cle={CLE_PAGE} />
      <JsonLd graphe={jsonLdJourneeIa2027()} />

      {/* 1. Premier écran : titre, quatre piliers, prix, tampon, bouton, « En bref » */}
      <section className="jia-hero" id="journee-ia" aria-labelledby="hero-heading">
        <div className="p27-in jia-hero-in">
          <FilAriane items={FIL} />
          <div className="jia-hero-t">
            <Titre niveau={1} id="hero-heading" texte={H1} />
            <ul className="jia-piliers" aria-label="Ce que vous recevez avec la Journée IA">
              {PILIERS.map((p) => (
                <li key={p.id} className={`jia-pil jia-${p.id}`}>
                  <span className="jia-pic" aria-hidden="true">
                    <Pic id={p.icone} />
                  </span>
                  <p className="jia-pt">
                    <b>{p.gros}</b>
                    <span>
                      {p.court}
                      {p.conditions ? <Etoile /> : null}
                      {p.long ? <span className="jia-l">{p.long}</span> : null}
                    </span>
                  </p>
                </li>
              ))}
            </ul>
            <div className="jia-hero-prix">
              <p className="jia-prix" role="img" aria-label={PRIX_HERO.phrase}>
                <b aria-hidden="true">{PRIX_HT}</b>
                <small aria-hidden="true">{PRIX_HERO.petit}</small>
              </p>
              <a className="jia-tampon" href="#conditions" aria-label={PRIX_HERO.tamponAlt}>
                <Image src={`${BASE}/tampon.svg`} width={140} height={140} alt="" unoptimized />
              </a>
              <div className="jia-hero-act">
                <BoutonAppel depuis="journee-ia-heros" />
              </div>
            </div>
            <details className="jia-enbref-d" id="enbref">
              <summary>En bref</summary>
              <p className="jia-enbref" data-en-bref>
                {EN_BREF}
                <Etoile libelle="Voir les conditions" />
              </p>
            </details>
          </div>
        </div>
      </section>

      {/* 2. Tout ce que vous recevez */}
      <Section fond="safran" id="gains" etiquette="t-gains">
        <Titre niveau={2} id="t-gains" texte={RECEVEZ.titre} />
        <ul className="jia-g4">
          {RECEVEZ.cartes.map((c) => (
            <li key={c.image} className="jia-gain">
              <div className="jia-gv" aria-hidden="true">
                <Image src={`${BASE}/${c.image}.svg`} width={280} height={150} alt="" unoptimized />
              </div>
              <p className="jia-h3">
                <span className="jia-ck" aria-hidden="true" />
                <span className="jia-gt">
                  {c.texte}
                  {"conditions" in c && c.conditions ? <Etoile /> : null}
                </span>
              </p>
            </li>
          ))}
        </ul>
        <ul className="jia-g6">
          {RECEVEZ.lignes.map((l) => (
            <li key={l.fort} className="jia-ligne">
              <span className="jia-ck" aria-hidden="true" />
              <Pic id={l.icone} className="jia-ic jia-lp" />
              <p>
                <b>{l.fort}</b>
                {l.detail ? (
                  <span>
                    {l.detail}
                    {"conditions" in l && l.conditions ? (
                      <Etoile marque="**" libelle="Voir les conditions de la suite" />
                    ) : null}
                  </span>
                ) : null}
              </p>
            </li>
          ))}
        </ul>
        <div className="jia-toutcela">
          <p className="jia-tc-l">
            <span>{RECEVEZ.toutCela.debut}</span>
            <b>{RECEVEZ.toutCela.prix}</b>
          </p>
          <p className="jia-tc-s">{RECEVEZ.parPersonne}</p>
          <p className="jia-tc-s jia-tc-p">{RECEVEZ.perimetre}</p>
        </div>
        <div className="jia-rembourse">
          <p>
            <b>
              {RECEVEZ.rembourse.fort}
              <Etoile />
            </b>
            <span>{RECEVEZ.rembourse.detail}</span>
          </p>
        </div>
        <p className="jia-g-act">
          <BoutonAppel depuis="journee-ia-recevez" />
          <span className="jia-g-gr">{RECEVEZ.gratuit}</span>
        </p>
        <p className="jia-g-note">
          <a href="#conditions">{RECEVEZ.note.lien}</a>
          {RECEVEZ.note.suite}
        </p>
      </Section>

      {/* 3. Le déroulé : matin, après-midi, soir, rapport */}
      <Section fond="peche" id="deroule" etiquette="t-deroule">
        <Titre niveau={2} id="t-deroule" texte={DEROULE.titre} />
        <nav className="jia-cadran" aria-label="Les temps de la journée">
          <ol>
            {DEROULE.temps.map((t) => (
              <li key={t.id}>
                <a href={`#${t.id}`}>{t.libelle}</a>
              </li>
            ))}
          </ol>
        </nav>
        {DEROULE.chapitres.map((c) => (
          <article
            key={c.id}
            className={["jia-chap", c.inverse ? "jia-inv" : ""].join(" ").trim()}
            id={c.id}
          >
            <div className="jia-chap-s">
              <Image
                src={`${BASE}/${c.scene}.svg`}
                width={1200}
                height={420}
                alt={c.alt}
                unoptimized
                loading="lazy"
              />
            </div>
            <div className="jia-chap-t">
              <Titre niveau={3} texte={c.titre} />
              {"exemple" in c ? (
                <div className="jia-graphe">
                  <Image
                    src={`${BASE}/exemple-matin.svg`}
                    width={340}
                    height={150}
                    alt={c.exemple.alt}
                    unoptimized
                    loading="lazy"
                  />
                </div>
              ) : null}
              {"geant" in c ? (
                <p className="jia-geant">
                  {c.geant.avant ? <span>{c.geant.avant}</span> : null}
                  <b>{c.geant.nombre}</b> {c.geant.apres}
                </p>
              ) : null}
              {"texte" in c ? <p>{c.texte}</p> : null}
              {"lien" in c ? (
                <p className="jia-liens">
                  <Link className="jia-lien-fl" href={c.lien.href} prefetch={false}>
                    {c.lien.libelle} <Fleche />
                  </Link>
                </p>
              ) : null}
            </div>
          </article>
        ))}
      </Section>

      {/* 4. Avant de signer, rien à perdre */}
      <Section fond="sable" id="avant" etiquette="t-avant">
        <Titre niveau={2} id="t-avant" texte={AVANT.titre} />
        <div className="jia-avant-m">
          <Image
            src={`${BASE}/scene-avant.svg`}
            width={1200}
            height={420}
            alt={AVANT.sceneAlt}
            unoptimized
            loading="lazy"
          />
        </div>
        <div className="jia-chemin">
          <ol className="jia-etapes" aria-label="Avant la signature, puis le rapport">
            {AVANT.etapes.map((e) => (
              <li key={e.libelle} className="jia-pas">
                <span className={["jia-nd", e.icone ? "" : "jia-sg"].join(" ").trim()}>
                  {e.icone ? <Pic id={e.icone} /> : <i aria-hidden="true" />}
                </span>
                <p className="jia-h3">{e.libelle}</p>
              </li>
            ))}
          </ol>
          <div className="jia-fourche">
            <div className="jia-f-b jia-bas">
              <p className="jia-f-l">{AVANT.bas.etiquette}</p>
              <p>
                {AVANT.bas.texte}
                <Etoile libelle="Voir les conditions" />
              </p>
            </div>
            <details className="jia-f-b jia-haut jia-f-d">
              <summary className="jia-f-l">{AVANT.haut.etiquette}</summary>
              <p>
                {AVANT.haut.texte}
                <Etoile marque="**" libelle="Voir les conditions" />
              </p>
            </details>
          </div>
        </div>
        <details className="jia-repli">
          <summary>{CONDITIONS.resume}</summary>
          <div className="jia-cont" id="conditions">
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
      </Section>

      {/* 5. Du dirigeant seul au grand groupe */}
      <Section id="structures" etiquette="t-struct">
        <Titre niveau={2} id="t-struct" texte={STRUCTURES.titre} />
        <div className="jia-rue">
          <div className="jia-rue-img">
            <Image
              src={`${BASE}/scene-structures.svg`}
              width={1200}
              height={420}
              alt={STRUCTURES.alt}
              unoptimized
              loading="lazy"
            />
          </div>
          {[STRUCTURES.ligne1, STRUCTURES.ligne2].map((ligne, k) => (
            <ul key={k} className="jia-rue-l">
              {ligne.map((s) => (
                <li key={s.nom}>
                  <p className="jia-h3">{s.nom}</p>
                  <p>{s.exemple}</p>
                </li>
              ))}
            </ul>
          ))}
        </div>
      </Section>

      {/* 6. Le Bras droit IA : la phrase validée, aucune fonction, un outil qui s'enrichit */}
      <Section fond="mocha" id="bras-droit" etiquette="t-bras">
        <div className="jia-bras">
          <div className="jia-bras-t">
            <Titre niveau={2} id="t-bras" texte={BRAS_DROIT.titre} />
            <p className="jia-st">{BRAS_DROIT.appui}</p>
          </div>
          <div className="jia-bd-vis">
            <Image
              src={`${BASE}/bras-droit.svg`}
              width={420}
              height={300}
              alt=""
              unoptimized
              loading="lazy"
            />
          </div>
          <div className="jia-bras-p">
            <p className="jia-evol">{BRAS_DROIT.evolutif}</p>
            <p className="jia-evol-l">
              <Link className="jia-lien-fl" href={BRAS_DROIT.lien.href} prefetch={false}>
                {BRAS_DROIT.lien.libelle} <Fleche />
              </Link>
            </p>
          </div>
        </div>
      </Section>

      {/* 7. Qui vient chez vous : la carte du site (membres publiés), aucune personne écrite ici */}
      <Section id="qui-vient" etiquette="t-vient">
        <div className="jia-vient">
          <div className="jia-vient-t">
            <Titre niveau={2} id="t-vient" texte={QUI_VIENT.titre} />
            <p className="jia-fond">{QUI_VIENT.phrase}</p>
            <p className="jia-lien-eq">
              <Link className="jia-lien-fl" href={QUI_VIENT.lien.href} prefetch={false}>
                {QUI_VIENT.lien.libelle} <Fleche />
              </Link>
            </p>
          </div>
          {fiches.length > 0 ? (
            <div className="jia-carte">
              <HubShell>
                <CarteHub
                  fiches={fiches}
                  taille="moyenne"
                  avecListe={false}
                  jsonLd={false}
                  idListe="carte-journee-ia"
                  outreMer={false}
                  appelHref="/fr/appel?depuis=journee-ia-carte"
                />
              </HubShell>
            </div>
          ) : null}
        </div>
      </Section>

      {/* 8. Questions fréquentes */}
      <Section fond="sable" id="faq" etiquette="t-faq">
        <div className="jia-faq-g">
          <div className="jia-tete">
            <Titre niveau={2} id="t-faq" large texte={FAQ_TITRE} />
          </div>
          <div className="jia-qs">
            {premieres.map((q, i) => (
              <QuestionFaq key={q.q} q={q} ouverte={i === 0} />
            ))}
            <details className="jia-autres" id="autres-q">
              <summary>Autres questions</summary>
              {autres.map((q) => (
                <QuestionFaq key={q.q} q={q} />
              ))}
            </details>
          </div>
          <p className="jia-plus">
            <Link className="jia-lien-fl" href={FAQ_PLUS.href} prefetch={false}>
              {FAQ_PLUS.libelle} <Fleche />
            </Link>
          </p>
          <p className="jia-src">
            Page mise à jour le <time dateTime={DATE_MAJ_ISO}>{DATE_MAJ_LISIBLE}</time>.
          </p>
        </div>
      </Section>

      {/* 9. Appel final */}
      <Section fond="mocha" id="appel-final" etiquette="t-final">
        <div className="jia-final">
          <Titre niveau={2} id="t-final" texte={APPEL_FINAL.titre} />
          <p className="jia-st">{APPEL_FINAL.appui}</p>
          <div className="jia-actions">
            <BoutonAppel depuis="journee-ia-fin" />
            <Link className="jia-lien-f" href={APPEL_FINAL.decide.href} prefetch={false}>
              {APPEL_FINAL.decide.libelle}
            </Link>
          </div>
        </div>
      </Section>
    </CadrePage2027>
  );
}
