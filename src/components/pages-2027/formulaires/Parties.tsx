import Link from "next/link";
import type { ReactNode } from "react";

import { Icone, Pastille, type NomIcone } from "@/app/[locale]/contact/_v2027/icones";
import { Faq, type QuestionFaq } from "@/components/pages-2027/socle/Faq";
import { FilAriane } from "@/components/pages-2027/socle/FilAriane";
import { Section, type FondSection } from "@/components/pages-2027/socle/Section";
import { Titre } from "@/components/pages-2027/socle/Titre";
import type { TexteAccent } from "@/components/pages-2027/socle/texte";

/**
 * Pièces communes des pages « formulaires et pages isolées » v2027 (lot B2). Composants serveur, aucun JavaScript :
 * le formulaire (ou l'outil) est TOUJOURS le composant réel de l'ancienne page, passé en `carte`.
 * Classes `cr-*` : `contact-recherche.css` ; compléments `fo-*` : `formulaires.css`.
 */
export interface EtapeFrise {
  titre: string;
  icone: NomIcone;
}

export function Frise({
  etiquette,
  etapes,
}: {
  etiquette: string;
  etapes: ReadonlyArray<EtapeFrise>;
}) {
  return (
    <ol className="cr-frise" aria-label={etiquette}>
      {etapes.map((e) => (
        <li key={e.titre}>
          <Pastille nom={e.icone} />
          <b>{e.titre}</b>
        </li>
      ))}
    </ol>
  );
}

/** Héros « formulaire » : titre, appui, « En bref », frise à gauche ; carte (formulaire réel) à droite dès 1000 px. */
export function HeroFormulaire({
  fil,
  surtitre,
  h1,
  appui,
  enBref,
  apres,
  carte,
  titreCarte,
  idCarte = "formulaire",
}: {
  fil: ReadonlyArray<{ nom: string; href: string }>;
  surtitre?: string;
  h1: TexteAccent;
  appui: string;
  enBref: string;
  /** Sous « En bref » : frise ou liste de pictogrammes. */
  apres: ReactNode;
  carte: ReactNode;
  titreCarte: string;
  idCarte?: string;
}) {
  return (
    <Section fond="peche" etiquette="hero-heading">
      <FilAriane items={fil} />
      <div className="cr-grille">
        <div className="cr-titre">
          {surtitre ? <p className="cr-chip">{surtitre}</p> : null}
          <Titre niveau={1} texte={h1} id="hero-heading" />
          <p className="cr-appui">{appui}</p>
        </div>
        <div className="cr-carte" id={idCarte}>
          <h2 className="cr-sr">{titreCarte}</h2>
          {carte}
        </div>
        <div className="cr-suite">
          <p className="cr-bref" data-en-bref>
            {enBref}
          </p>
          {apres}
        </div>
      </div>
    </Section>
  );
}

export interface Tuile {
  href: string;
  titre: string;
  appui: string;
  icone: NomIcone;
}

export function TuilesSection({
  fond = "ivoire",
  etiquette,
  titre,
  tuiles,
  deux = false,
  pied,
}: {
  fond?: FondSection;
  etiquette: string;
  titre: TexteAccent;
  tuiles: ReadonlyArray<Tuile>;
  deux?: boolean;
  pied?: ReactNode;
}) {
  return (
    <Section fond={fond} etiquette={etiquette}>
      <Titre niveau={2} texte={titre} id={etiquette} />
      <ul className={deux ? "cr-tuiles cr-tuiles--2" : "cr-tuiles"}>
        {tuiles.map((t) => (
          <li key={t.href}>
            <Link className="cr-tuile" href={t.href} prefetch={false}>
              <Pastille nom={t.icone} />
              <span className="cr-autre-t">
                <b>{t.titre}</b>
                <span>{t.appui}</span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
      {pied}
    </Section>
  );
}

export function FaqSection({
  titre,
  id,
  questions,
  dateIso,
  dateLisible,
  liens,
}: {
  titre: TexteAccent;
  id: string;
  questions: ReadonlyArray<QuestionFaq>;
  dateIso: string;
  dateLisible: string;
  liens?: ReadonlyArray<{ href: string; nom: string }>;
}) {
  return (
    <Section etiquette="t-faq">
      <div className="cr-faq-g">
        <div>
          <Titre niveau={2} texte={titre} id="t-faq" large />
          <p className="p27-micro">
            Mis à jour le <time dateTime={dateIso}>{dateLisible}</time>
          </p>
        </div>
        <div>
          <Faq id={id} questions={questions} premiereOuverte />
          {liens && liens.length > 0 ? (
            <ul className="cr-liens">
              {liens.map((l) => (
                <li key={l.href}>
                  <Link href={l.href} prefetch={false}>
                    {l.nom}
                  </Link>
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      </div>
    </Section>
  );
}

/** Coche ronde + titre de succès (page de confirmation). */
export function CocheRonde() {
  return (
    <span className="cr-coche" aria-hidden="true">
      <Icone nom="coche" />
    </span>
  );
}

export { Icone, Pastille };
