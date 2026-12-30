/**
 * `/fr/apporteur-affaires/video` v2027 : page d'arrivée de la publicité, PRÉSENTATION seule. Idée visuelle : « le
 * film » (héros sombre à halos, permis pour une page d'atterrissage de campagne : charte § 8 bis, B1 ; écran de
 * projection ; la commission sur un clap ; les trois étapes en pellicule). Les îles client sont celles de l'ancienne
 * page, avec les mêmes props, les mêmes ancres et les mêmes `data-cta` : `VslVue`, `VslVideoDiffere`, `VslCta`,
 * `VslFormulaire`, `StickyMobileCta`. Aucun texte de fond nouveau : contenus de `vsl-apporteur.ts` ; le seul
 * montant entre par `commission` et `faq`, calculés par `page.tsx` comme avant. Page noindex : aucun JSON-LD.
 * CSS : `public/refonte/pages/apporteur-video.css`.
 */
import type { ReactNode } from "react";

import { VslCta } from "@/components/lp/VslCta";
import { VslVideoDiffere } from "@/components/lp/VslVideoDiffere";
import { StickyMobileCta } from "@/components/marketing/StickyMobileCta";
import { Faq } from "@/components/pages-2027/socle/Faq";
import { Section } from "@/components/pages-2027/socle/Section";
import { Titre } from "@/components/pages-2027/socle/Titre";
import { VslFormulaire } from "@/components/recrutement/VslFormulaire";
import { VslVue } from "@/components/recrutement/VslVue";
import {
  AFFICHER_BLOC_COMMISSION,
  VSL_ANCRE,
  VSL_ETAPES,
  VSL_FORMULAIRE,
  VSL_HERO,
  VSL_PAS_CA,
  VSL_PAS_POUR_QUI,
  VSL_PATH,
  VSL_POUR_QUI,
  VSL_PREUVES,
  VSL_SLUG,
  VSL_VIDEO_FICHIERS,
  type commissionVsl,
  type faqVsl,
} from "@/content/recrutement/vsl-apporteur";
import type {
  capturerLeadVsl,
  completerLeadVsl,
} from "@/features/commercial-application/lead-vsl-actions";

import { CoquilleTunnel2027, nomComplet } from "../../_v2027/Coquille";
import { COCHE, CROIX, PICTOS_PREUVES, ScenePresentation, VUES_ETAPES } from "./visuels";

const CLE = "apporteur-video" as const;
const ANCRE = `${VSL_PATH}#${VSL_ANCRE}`;

export interface PropsCorpsVideo2027 {
  /** Vrai seulement si le MP4 et l'affiche existent (`videoDisponible`). */
  film: boolean;
  sousTitres: { src: string } | undefined;
  transcription: readonly string[];
  commission: ReturnType<typeof commissionVsl>;
  faq: ReturnType<typeof faqVsl>;
  capturer: typeof capturerLeadVsl;
  completer: typeof completerLeadVsl;
}

/** Le bouton de la page, toujours le même, avec sa ligne de durée. */
function Appel({ placement, micro }: { placement: string; micro?: ReactNode }) {
  return (
    <div className="avd-appel">
      <VslCta href={ANCRE} label={VSL_HERO.cta} placement={placement} landing={VSL_SLUG} />
      <p className="avd-duree">{VSL_HERO.ctaDuree}</p>
      {micro}
    </div>
  );
}

export function CorpsVideo2027({
  film,
  sousTitres,
  transcription,
  commission,
  faq,
  capturer,
  completer,
}: PropsCorpsVideo2027) {
  const avecMontant = commission.indicatif !== "";
  return (
    <CoquilleTunnel2027 cle={CLE} sousTitre="Apporteurs d'affaires">
      <VslVue landing={VSL_SLUG} />

      {/* 1. Bloc B1, variante sombre des pages d'atterrissage de campagne : promesse, écran, UN bouton. */}
      <section className={`avd-hero ${film ? "avd-hero--film" : ""}`} aria-labelledby="avd-h1">
        <div className="p27-in avd-hero-g">
          <p className="avd-badge">
            <i aria-hidden="true" />
            {VSL_HERO.badge}
          </p>
          <h1 id="avd-h1" className="p27-h p27-h--1 avd-h1">
            {VSL_HERO.h1} <em className="p27-acc">{VSL_HERO.h1Em}</em>
          </h1>
          <div className="avd-ecran">
            <span className="avd-plaque" aria-hidden="true" />
            {film ? (
              <div className="avd-toile avd-toile--film">
                <VslVideoDiffere
                  src={VSL_VIDEO_FICHIERS.src}
                  poster={VSL_VIDEO_FICHIERS.poster}
                  durationLabel={VSL_VIDEO_FICHIERS.durationLabel}
                  label={VSL_HERO.videoLabel}
                  landing={VSL_SLUG}
                  ratio="4:5-mobile"
                  tone="dark"
                  suiviProgression
                  {...(sousTitres ? { sousTitres } : {})}
                  {...(transcription.length > 0 ? { transcription } : {})}
                />
              </div>
            ) : (
              <div className="avd-toile" aria-hidden="true">
                <span className="avd-perfos" />
                <ScenePresentation />
                <span className="avd-perfos" />
              </div>
            )}
          </div>
          <p className="avd-lead">{nomComplet(VSL_HERO.sousTitre)}</p>
          <Appel
            placement={film ? "sous-video" : "hero"}
            micro={<p className="avd-micro">{VSL_HERO.micro}</p>}
          />
        </div>
      </section>

      {/* 1 bis. Votre commission, sur un clap (bloc B3 à un seul chiffre). Un interrupteur du contenu le retire. */}
      {AFFICHER_BLOC_COMMISSION ? (
        <section className="avd-com" aria-labelledby="vsl-commission">
          <div className="p27-in">
            <div className={`avd-clap ${avecMontant ? "" : "avd-clap--texte"}`}>
              <span className="avd-clap-bras" aria-hidden="true" />
              <h2 id="vsl-commission" className="avd-clap-t">
                {commission.titre}
              </h2>
              <p className="avd-clap-n">
                {commission.indicatif ? (
                  <span className="avd-clap-ind">{commission.indicatif}</span>
                ) : null}
                <b>{commission.montant}</b>
                <span className="avd-clap-ap">{commission.apres}</span>
              </p>
              <p className="avd-clap-s">{commission.sousLigne}</p>
            </div>
          </div>
        </section>
      ) : null}

      {/* 2. Bloc B18 (« pour qui ») en grille inégale : la cible idéale en grand. */}
      <Section fond="sable" etiquette="avd-t-qui">
        <Titre
          niveau={2}
          id="avd-t-qui"
          texte={{ avant: "C'est pour ", accent: "vous", apres: " si" }}
        />
        <ul className="avd-qui">
          {VSL_POUR_QUI.map((t) => (
            <li key={t}>
              <span className="avd-rond">{COCHE}</span>
              <span>{t}</span>
            </li>
          ))}
        </ul>
        <p className="avd-pas-qui">{VSL_PAS_POUR_QUI}</p>
      </Section>

      {/* 3. Bloc B4 (étapes numérotées), en pellicule de trois vues. */}
      <Section fond="mocha" etiquette="avd-t-etapes">
        <Titre niveau={2} id="avd-t-etapes" texte={{ avant: "Trois ", accent: "étapes" }} />
        <ol className="avd-pellicule">
          {VSL_ETAPES.map((e, i) => (
            <li key={e.titre}>
              <span className="avd-vue" aria-hidden="true">
                {VUES_ETAPES[i]}
                <b>{i + 1}</b>
              </span>
              <h3>{e.titre}</h3>
              <p>{nomComplet(e.texte)}</p>
            </li>
          ))}
        </ol>
      </Section>

      {/* 4. Bloc B16 (liste à coches illustrée) : ce que ce n'est pas, en cartes décalées. */}
      <Section etiquette="avd-t-pas">
        <Titre niveau={2} id="avd-t-pas" texte={{ avant: "Ce que ce ", accent: "n'est pas" }} />
        <ul className="avd-pas">
          {VSL_PAS_CA.map((t) => {
            const refus = /^Pas\b/.test(t);
            return (
              <li key={t} className={refus ? "avd-pas--non" : "avd-pas--oui"}>
                <span className="avd-rond">{refus ? CROIX : COCHE}</span>
                <span>{t}</span>
              </li>
            );
          })}
        </ul>
        <Appel placement="milieu" />
      </Section>

      {/* 5. Bloc B10 (tuiles à pictogramme) : ce qui existe réellement, aucune statistique. */}
      <section className="p27-sec p27-sec--peche avd-preuves" aria-labelledby="avd-t-preuves">
        <div className="p27-in">
          <Titre
            niveau={2}
            id="avd-t-preuves"
            texte={{ avant: "Ce qui ", accent: "existe", apres: " déjà" }}
          />
          <ul className="avd-tuiles">
            <li className="avd-tuile avd-tuile--vedette">
              {PICTOS_PREUVES.catalogue}
              <h3>{VSL_PREUVES.catalogue.titre}</h3>
              <a href="/fr/formations" target="_blank" rel="noopener noreferrer">
                {VSL_PREUVES.catalogue.lien}
              </a>
            </li>
            <li className="avd-tuile">
              {PICTOS_PREUVES.commission}
              <h3>{VSL_PREUVES.commission.titre}</h3>
              <p>{VSL_PREUVES.commission.texte}</p>
            </li>
            <li className="avd-tuile">
              {PICTOS_PREUVES.echange}
              <h3>{VSL_PREUVES.echange.titre}</h3>
            </li>
            <li className="avd-tuile">
              {PICTOS_PREUVES.espace}
              <h3>{VSL_PREUVES.espace.titre}</h3>
              <p>{VSL_PREUVES.espace.texte}</p>
            </li>
          </ul>
        </div>
      </section>

      {/* 6. Le formulaire, dans une carte qui chevauche la bande précédente. Même ancre qu'avant. */}
      <section id={VSL_ANCRE} className="avd-form" aria-labelledby="avd-t-form">
        <div className="p27-in">
          <div className="avd-form-c">
            <span className="avd-form-plaque" aria-hidden="true" />
            <div className="avd-form-carte">
              <h2 id="avd-t-form" className="p27-h p27-h--2">
                {VSL_FORMULAIRE.titre}
              </h2>
              <VslFormulaire capturer={capturer} completer={completer} />
            </div>
          </div>
        </div>
      </section>

      {/* 7. Bloc B12 : questions repliables. Page noindex : pas de JSON-LD, comme avant. */}
      <Section fond="sable" etiquette="avd-t-faq">
        <Titre niveau={2} id="avd-t-faq" texte={{ avant: "Questions ", accent: "légitimes" }} />
        <div className="avd-faq">
          <Faq
            id="faq-vsl"
            questions={faq.map((f) => ({ q: f.question, r: f.answer }))}
            jsonLd={false}
          />
        </div>
      </Section>

      {/* Libellé SANS « → » : le bouton dessine déjà sa flèche. */}
      <StickyMobileCta
        href={ANCRE}
        label={VSL_HERO.cta}
        track="vsl-sticky-cta"
        couleur="terracotta"
        masquerQuandVisible="vsl-formulaire"
      />
    </CoquilleTunnel2027>
  );
}
