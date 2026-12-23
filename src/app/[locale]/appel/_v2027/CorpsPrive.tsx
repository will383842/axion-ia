/**
 * Écran 1 des rendez-vous PRIVÉS v2027 (`/fr/appel/apporteur`, `salon-gofab`, `formateur-independant`, `tour-france-ia`) :
 * composant SERVEUR, mêmes composants et mêmes feuilles que `Corps.tsx`. Ce qui parle d'un autre rendez-vous n'y est pas :
 * ni les deux portes, ni l'aiguillage, ni la mention d'accès, ni la FAQ. Page en noindex : aucune description structurée,
 * seul le fil d'Ariane, qui ne nomme que l'adresse publique `/appel` (la page courante y est affichée, pas structurée).
 */
import Link from "next/link";
import type { ReactNode } from "react";

import { CadrePage2027 } from "@/components/pages-2027/socle/CadrePage2027";
import { FeuillePage2027 } from "@/components/pages-2027/socle/FeuillePages2027";
import { FilAriane } from "@/components/pages-2027/socle/FilAriane";
import type { CalendlyAvailabilityDay } from "@/server/calendly/availability";
import type { ConfigRendezVous } from "@/server/calendly/types-reservables";

import {
  CarteCreneaux,
  CarteEquipe,
  FilEtapes,
  Ico,
  ListeEtapes,
  Mention,
  Sprite,
  TitreRdv,
} from "./composants";
import { CHEMIN_APPEL, INDISPONIBLE, NOM_FIL, PICTO_ETAPE_3, PRIVE } from "./contenu-2027";

/** Le H1 du type, tel quel : le mot d'accent est le premier après « Votre » (« Votre échange … »). */
export function titreEnParties(titre: string): { avant: string; accent: string; apres: string } {
  const m = /^(Votre\s+)?(\S+)([\s\S]*)$/.exec(titre);
  return { avant: m?.[1] ?? "", accent: m?.[2] ?? titre, apres: m?.[3] ?? "" };
}

/** « Ce qui va se passer » d'un rendez-vous privé : les étapes du type (écrans 1 et 2). */
export function EtapesPrivees({ config }: { config: ConfigRendezVous }): ReactNode {
  const surPlace = config.formats.includes("sur_place");
  return (
    <ListeEtapes
      texteAuTelephone
      etapes={[
        { ...PRIVE.etapeEmail, texte: config.deuxiemeEtape },
        {
          ...(surPlace ? PRIVE.etapeRencontre : PRIVE.etapeEchange),
          texte: config.troisiemeEtape,
          picto: PICTO_ETAPE_3,
        },
      ]}
    />
  );
}

export interface PropsCorpsPrive2027 {
  readonly config: ConfigRendezVous;
  /** Lue chez Calendly ; absente si la liste des types est illisible. */
  readonly dureeMinutes?: number | undefined;
  /** `null` = créneaux indisponibles (jeton absent, API muette, agenda plein). */
  readonly jours: readonly CalendlyAvailabilityDay[] | null;
  readonly parametresCreneau: string;
  readonly locale: string;
}

export function CorpsPrive2027({
  config,
  dureeMinutes,
  jours,
  parametresCreneau,
  locale,
}: PropsCorpsPrive2027): ReactNode {
  const duree = dureeMinutes ? `${dureeMinutes} min` : null;
  const lieux = config.formats.map((f) => PRIVE.lieux[f]);
  return (
    <CadrePage2027 cle="appel">
      {/* Pas de feuille `appel-premier-ecran` : elle borne le H1 à la largeur de « Réserver / un appel » pour loger le
          visuel au téléphone ; les titres des rendez-vous privés sont plus longs et passeraient dessous. */}
      <FeuillePage2027 cle="appel" />
      <div className="rdm">
        <Sprite />
        <section className="hero" aria-labelledby="hero-heading">
          <div className="in">
            <div className="hero-t">
              <FilAriane
                items={[
                  { nom: "Accueil", href: "/" },
                  { nom: NOM_FIL, href: CHEMIN_APPEL },
                ]}
                pageCourante={PRIVE.surtitre}
              />
              <FilEtapes courante={1} />
              <TitreRdv texte={titreEnParties(config.titre)} id="hero-heading" court />
              <p className="lede">{config.premiereEtape}</p>
              <Mention
                picto={lieux[0]?.picto ?? "i-agenda"}
                texte={[lieux.map((l) => l.texte).join(" ou "), duree].filter(Boolean).join(" · ")}
              />
            </div>
            <div className="hero-i">
              <Ico nom="scene-rdv" vue="0 0 480 340" />
            </div>
          </div>
        </section>

        <div className="in corps">
          <CarteCreneaux
            surtitre={PRIVE.surtitre}
            duree={duree}
            jours={jours}
            parametres={parametresCreneau}
            locale={locale}
          >
            {/* Sans créneau, la carte porte déjà le lien « Nous écrire ». */}
            {jours && jours.length > 0 ? (
              <p className="aide">
                {PRIVE.question}{" "}
                <Link href={INDISPONIBLE.href} prefetch={false}>
                  {INDISPONIBLE.lien}
                </Link>
              </p>
            ) : null}
          </CarteCreneaux>
          <aside className="cote" aria-label="Ce qu’il faut savoir">
            <div>
              <h2 className="how-t" id="t-passe">
                Ce qui va se passer
              </h2>
              <EtapesPrivees config={config} />
            </div>
            <ul className="gratuit">
              {[config.promesse, PRIVE.confirmation].map((t) => (
                <li key={t}>
                  <Ico nom="i-coche" />
                  {t}
                </li>
              ))}
            </ul>
            <CarteEquipe appui={PRIVE.equipe} />
          </aside>
        </div>
      </div>
    </CadrePage2027>
  );
}
