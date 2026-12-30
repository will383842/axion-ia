/**
 * Écran 1 du parcours de rendez-vous v2027 (`/fr/appel` et `/fr/appel/demande-diagnostic`) : composant SERVEUR.
 * Les créneaux sont lus par la page (même source que l'ancienne : `fetchAvailableSlots`), jamais ici.
 * Structure et textes : maquette 18-parcours-rdv (héros illustré, aiguillage, deux portes, créneaux + « ce qui va se passer », FAQ).
 */
import Link from "next/link";
import type { ReactNode } from "react";

import { CadrePage2027 } from "@/components/pages-2027/socle/CadrePage2027";
import { FeuillePage2027 } from "@/components/pages-2027/socle/FeuillePages2027";
import { FilAriane } from "@/components/pages-2027/socle/FilAriane";
import { JsonLd } from "@/components/pages-2027/socle/JsonLd";
import { buildFaqJsonLd } from "@/lib/seo";
import type { CalendlyAvailabilityDay } from "@/server/calendly/availability";

import {
  Aiguillage,
  CarteCreneaux,
  CarteEquipe,
  CeQuiVaSePasser,
  FilEtapes,
  ListeEtapes,
  Ico,
  Mention,
  Portes,
  Sprite,
  TitreRdv,
} from "./composants";
import {
  DATE_MAJ_ISO,
  DATE_MAJ_LISIBLE,
  EN_BREF,
  EN_BREF_SANS_CRENEAU,
  ETAPES_RAPPEL,
  FAQ,
  NOM_FIL,
  PIED_FAQ,
  PORTES,
  type Porte,
} from "./contenu-2027";
import { jsonLdAppel2027 } from "./jsonld-2027";
import { RappelDirect, RappelReplie, type ActionRappel } from "./Rappel";

export const FEUILLE_APPEL = "appel";

export interface PropsCorpsAppel2027 {
  readonly porte: Porte;
  /** `null` = créneaux indisponibles (jeton absent, API muette, agenda plein). */
  readonly jours: readonly CalendlyAvailabilityDay[] | null;
  /** `rdv=diagnostic&depuis=…&porte=…` : recopié dans chaque lien de créneau. */
  readonly parametresCreneau: string;
  /** `?depuis=…` éventuel, recopié dans les liens des deux portes. */
  readonly suiteDesPortes: string;
  readonly locale: string;
  /** Action du formulaire « On vous rappelle » ; absente = interrupteur éteint, page inchangée. */
  readonly actionRappel?: ActionRappel | undefined;
}

export function CorpsAppel2027({
  porte,
  jours,
  parametresCreneau,
  suiteDesPortes,
  locale,
  actionRappel,
}: PropsCorpsAppel2027): ReactNode {
  const p = PORTES[porte];
  // Aucun créneau affiché : « On vous rappelle » prend toute la place, la page ne promet plus de réservation.
  const rappelSeul = Boolean(actionRappel) && !jours?.length;
  const fil = [
    { nom: "Accueil", href: "/" },
    { nom: NOM_FIL, href: "/appel" },
  ];
  return (
    <CadrePage2027 cle="appel">
      <FeuillePage2027 cle={FEUILLE_APPEL} />
      <FeuillePage2027 cle="appel-premier-ecran" />
      <div className="rdm">
        <Sprite />
        <section className="hero" aria-labelledby="hero-heading">
          <div className="in">
            <div className="hero-t">
              <FilAriane items={fil} />
              <FilEtapes courante={1} />
              <TitreRdv texte={p.h1} id="hero-heading" />
              <p className="lede" data-en-bref>
                {porte !== "rendez-vous" ? p.appui : rappelSeul ? EN_BREF_SANS_CRENEAU : EN_BREF}
              </p>
              <Mention />
            </div>
            <div className="hero-i">
              <Ico nom="scene-rdv" vue="0 0 480 340" />
            </div>
            <Aiguillage />
          </div>
        </section>

        <div className="in corps">
          <Portes courante={porte} suite={suiteDesPortes} />
          <CarteCreneaux
            surtitre={p.surtitreCoordonnees}
            jours={jours}
            parametres={parametresCreneau}
            locale={locale}
            sansCreneau={
              actionRappel ? <RappelDirect action={actionRappel} locale={locale} /> : undefined
            }
          >
            {actionRappel && jours && jours.length > 0 ? (
              <RappelReplie action={actionRappel} locale={locale} />
            ) : null}
          </CarteCreneaux>
          <aside className="cote" aria-label="Ce qu’il faut savoir">
            <div>
              <h2 className="how-t" id="t-passe">
                Ce qui va se passer
              </h2>
              {rappelSeul ? (
                <ListeEtapes etapes={ETAPES_RAPPEL} />
              ) : (
                <CeQuiVaSePasser porte={porte} />
              )}
            </div>
            <CarteEquipe />
          </aside>
        </div>

        <section className="faq" aria-labelledby="t-faq" id="questions">
          <div className="in faq-in">
            <h2 id="t-faq">Questions fréquentes</h2>
            <div className="qr" id="faq-appel">
              {FAQ.map((x, i) => (
                <details key={x.q} name="faq-appel" open={i === 0}>
                  <summary data-faq-q>{x.q}</summary>
                  <p data-faq-a>{x.r}</p>
                </details>
              ))}
            </div>
            <p className="juste">
              <span className="lien-pre">Envie d’en savoir plus avant de réserver ? </span>
              {PIED_FAQ.map((l, i) => (
                <span key={l.href}>
                  {i > 0 ? (
                    <span className="sep">{i === PIED_FAQ.length - 1 ? " ou " : ", "}</span>
                  ) : null}
                  <Link href={l.href} prefetch={false}>
                    {l.libelle}
                  </Link>
                </span>
              ))}
              <span className="sep">.</span>
            </p>
            <p className="maj">
              Page mise à jour le <time dateTime={DATE_MAJ_ISO}>{DATE_MAJ_LISIBLE}</time>.
            </p>
          </div>
        </section>
      </div>
      {/* La porte 2 est en noindex : aucun JSON-LD de contenu (FICHE-SEO), seul le fil d'Ariane. */}
      {porte === "rendez-vous" ? (
        <JsonLd
          graphe={[
            ...jsonLdAppel2027(),
            buildFaqJsonLd({ items: FAQ.map((x) => ({ question: x.q, answer: x.r })) }),
          ]}
        />
      ) : null}
    </CadrePage2027>
  );
}
