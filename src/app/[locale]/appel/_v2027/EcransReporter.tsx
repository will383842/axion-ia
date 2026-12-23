/**
 * `/fr/appel/reporter` v2027 : les écrans (choisir, confirmer, déplacé, annulé, lien refusé, introuvable, sur place).
 * Idée visuelle : deux feuillets de date reliés par une flèche tracée à la main (`visuels-jeton.tsx`).
 * Habillage SEULEMENT : la page garde la lecture du jeton, les états, le sélecteur de créneaux (`CalendlySlotPicker`,
 * serveur, sans JavaScript) et l'action `reporterDepuisLeLien`. Composants SERVEUR, importés à la demande par la page.
 * Textes : maquette `maquette-appel-reporter.html`.
 */
import type { ComponentProps, ReactNode } from "react";

import { Link } from "@/i18n/navigation";
import {
  CHAMP_JETON,
  CHAMP_LOCALE_ANNULATION,
  CHAMP_NOUVEAU_DEBUT,
} from "@/server/calendly/liens-rendez-vous";

import { reporterDepuisLeLien } from "../reporter/actions";
import {
  AideJeton,
  AlerteJeton,
  CadreJeton,
  LienCourriel,
  RecapJeton,
  SortiesJeton,
  TeteJeton,
  type Format,
} from "./jeton";
import { DeuxDates, LienCoupe, PageAgenda } from "./visuels-jeton";

type Href = ComponentProps<typeof Link>["href"];

const CLE = "appel-reporter" as const;

export function MessageEchecReporter({
  raison,
  lienCalendly,
}: {
  raison: string;
  lienCalendly: string | null;
}) {
  let corps: ReactNode;
  if (raison === "questions") {
    corps = (
      <>
        Pour ce rendez-vous, une ou deux questions doivent être complétées avant de le déplacer.
        Votre créneau actuel est intact.{" "}
        {lienCalendly ? (
          <a href={lienCalendly} data-cta="appel_reporter_lien_calendly">
            Déplacer depuis notre agenda en ligne
          </a>
        ) : (
          <>
            Écrivez-nous à <LienCourriel /> en indiquant le créneau souhaité : nous le déplaçons à
            la main.
          </>
        )}
      </>
    );
  } else if (raison === "creneau_pris") {
    corps =
      "Ce créneau vient d’être pris par quelqu’un d’autre. Votre rendez-vous actuel est toujours valable : choisissez-en un autre.";
  } else if (raison === "silence") {
    // Ce qu'il ne faut PAS faire : réessayer pourrait créer un second rendez-vous.
    corps =
      "Nous n’avons pas reçu de réponse de notre agenda. Votre rendez-vous actuel tient toujours. Ne réessayez pas tout de suite : nous vérifions et nous vous écrivons dans les prochaines minutes.";
  } else {
    corps = (
      <>
        Nous n’avons pas pu déplacer ce rendez-vous. Votre créneau actuel est intact. Réessayez, ou
        écrivez-nous à <LienCourriel />.
      </>
    );
  }
  return (
    <>
      <AlerteJeton id="echec-precedent">{corps}</AlerteJeton>
    </>
  );
}

export function EcranReporterChoisir({
  debut,
  format,
  libelleAutre,
  echec,
  lienCalendly,
  children,
}: {
  debut: Date | null;
  format: Format;
  libelleAutre: string | undefined;
  echec: string;
  lienCalendly: string | null;
  /** Le sélecteur de créneaux (ou le repli « calendrier indisponible ») calculé par la page. */
  children: ReactNode;
}) {
  return (
    <CadreJeton
      cle={CLE}
      large
      tete={
        <TeteJeton
          picto="calendrier-horloge"
          ton="base"
          titre="Déplacer votre rendez-vous"
          sous="Choisissez un nouveau créneau. Rien d’autre à saisir."
        />
      }
      visuel={
        <DeuxDates
          ancien={
            <RecapJeton
              debut={debut}
              format={format}
              variante="barre"
              titreJour="Actuellement"
              {...(libelleAutre !== undefined ? { libelleAutre } : {})}
            />
          }
        />
      }
    >
      {echec ? <MessageEchecReporter raison={echec} lienCalendly={lienCalendly} /> : null}
      <div className="jt-creneaux">{children}</div>
    </CadreJeton>
  );
}

export function RepliCalendrierIndisponible() {
  return (
    <AideJeton titre="Le calendrier est momentanément indisponible.">
      Écrivez-nous à <LienCourriel /> en indiquant le créneau souhaité : nous le déplaçons à la
      main.
    </AideJeton>
  );
}

export function EcranReporterConfirmer({
  actuel,
  nouveau,
  format,
  libelleAutre,
  libelleFormat,
  echec,
  lienCalendly,
  jeton,
  locale,
  nouveauDebut,
  hrefAutreCreneau,
}: {
  actuel: Date | null;
  nouveau: Date;
  format: Format;
  libelleAutre: string | undefined;
  /** « en visioconférence », « par téléphone »… ou `null`. */
  libelleFormat: string | null;
  echec: string;
  lienCalendly: string | null;
  jeton: string;
  locale: string;
  nouveauDebut: string;
  hrefAutreCreneau: string;
}) {
  const autre = libelleAutre !== undefined ? { libelleAutre } : {};
  return (
    <CadreJeton
      cle={CLE}
      tete={
        <TeteJeton
          picto="calendrier-horloge"
          ton="base"
          titre={<>Confirmer le déplacement&nbsp;?</>}
          sous="Rien n’est encore déplacé. Vérifiez les deux horaires, puis confirmez."
        />
      }
      // Les DEUX horaires côte à côte, reliés par la flèche : montrer seulement le nouveau laisserait douter de ce qu'on remplace.
      visuel={
        <DeuxDates
          ancien={
            <RecapJeton
              debut={actuel}
              format={format}
              variante="barre"
              titreJour="Actuellement"
              {...autre}
            />
          }
          nouveau={
            <RecapJeton
              debut={nouveau}
              format={format}
              variante="nouveau"
              titreJour="Nouveau"
              {...autre}
            />
          }
        />
      }
    >
      {echec ? <MessageEchecReporter raison={echec} lienCalendly={lienCalendly} /> : null}
      {/* 🔑 UN FORMULAIRE, PAS UN LIEN : un lien serait pré-chargeable. */}
      <form action={reporterDepuisLeLien} className="jt-act">
        <input type="hidden" name={CHAMP_JETON} value={jeton} />
        <input type="hidden" name={CHAMP_LOCALE_ANNULATION} value={locale} />
        <input type="hidden" name={CHAMP_NOUVEAU_DEBUT} value={nouveauDebut} />
        <button type="submit" data-cta="appel_reporter_confirmer" className="p27-btn btn-p">
          Confirmer ce nouvel horaire
        </button>
        <p className="jt-autre">
          <a href={hrefAutreCreneau}>Choisir un autre créneau</a>
        </p>
      </form>
      {/* Sous le geste : le bouton reste collé aux deux horaires, au téléphone comme à l'ordinateur. */}
      {libelleFormat ? (
        <p className="jt-reste">
          Le rendez-vous reste {libelleFormat}. Pour en changer, annulez et reprenez un créneau.
        </p>
      ) : null}
    </CadreJeton>
  );
}

export function EcranReporterFait() {
  return (
    <CadreJeton
      cle={CLE}
      tete={
        <TeteJeton
          picto="coche"
          ton="ok"
          titre="C’est déplacé."
          sous="Vous allez recevoir une nouvelle confirmation, avec l’invitation d’agenda mise à jour. L’ancien créneau est libéré."
        />
      }
      visuel={<DeuxDates attente="coche" />}
    >
      <SortiesJeton principale={{ href: "/", libelle: "Retour à l’accueil" }} />
    </CadreJeton>
  );
}

export function EcranReporterDejaAnnule({ hrefReprise }: { hrefReprise: Href }) {
  return (
    <CadreJeton
      cle={CLE}
      // On ne propose PAS de le déplacer : il n'y a rien à déplacer.
      tete={
        <TeteJeton
          picto="calendrier-barre"
          ton="att"
          titre="Ce rendez-vous est annulé."
          sous="Il n’y a donc rien à déplacer, mais vous pouvez en reprendre un quand vous voulez."
        />
      }
      visuel={<PageAgenda etat="libere" />}
    >
      <SortiesJeton principale={{ href: hrefReprise, libelle: "Prendre un nouveau rendez-vous" }} />
    </CadreJeton>
  );
}

const REFUS = {
  expire: {
    titre: "Ce lien a expiré.",
    sous: "Les liens de déplacement cessent d’être valables peu après l’heure du rendez-vous.",
  },
  mauvais_geste: {
    titre: "Ce lien ne sert pas à déplacer un rendez-vous.",
    sous: "Il correspond à une annulation, pas à un déplacement.",
  },
  invalide: {
    titre: "Ce lien n’est pas lisible.",
    sous: "Il a peut-être été coupé par votre messagerie, ce qui arrive quand un lien passe à la ligne.",
  },
} as const;

export function EcranReporterRefuse({ raison }: { raison: keyof typeof REFUS }) {
  const t = REFUS[raison];
  return (
    <CadreJeton
      cle={CLE}
      tete={<TeteJeton picto="alerte" ton="att" titre={t.titre} sous={t.sous} />}
      visuel={
        <LienCoupe
          geste="reporter"
          motif={raison === "invalide" ? "coupe" : raison === "expire" ? "expire" : "autre"}
        />
      }
    >
      <AideJeton titre="Ce que vous pouvez faire">
        Écrivez-nous à <LienCourriel />
        {raison === "mauvais_geste"
          ? " en indiquant la date du rendez-vous."
          : " en indiquant la date du rendez-vous : nous le déplaçons à la main."}
      </AideJeton>
    </CadreJeton>
  );
}

export function EcranReporterIntrouvable() {
  return (
    <CadreJeton
      cle={CLE}
      tete={
        <TeteJeton
          picto="calendrier-barre"
          ton="att"
          titre="Ce rendez-vous n’existe plus."
          sous="Il a peut-être été annulé, ou les données ont été effacées à votre demande. Vous n’avez rien à faire."
        />
      }
      visuel={<PageAgenda etat="vide" />}
    >
      <SortiesJeton principale={{ href: "/appel", libelle: "Prendre un nouveau rendez-vous" }} />
    </CadreJeton>
  );
}

/** Report d'un rendez-vous « sur place » : le composant existant garde son texte, seul le cadre change. */
export function EcranReporterSurPlace({ children }: { children: ReactNode }) {
  return (
    <CadreJeton cle={CLE} titre={false} visuel={<DeuxDates />}>
      <div className="jt-ancien">{children}</div>
    </CadreJeton>
  );
}
