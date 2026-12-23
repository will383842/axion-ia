/**
 * `/fr/appel/annuler` v2027 : les écrans (confirmer, accompli, lien refusé, introuvable). Idée visuelle : une page
 * d'agenda dont le créneau se détache, puis se libère (`visuels-jeton.tsx`). Habillage SEULEMENT : la page
 * garde la lecture du jeton, les états et l'action `annulerDepuisLeLien` ; ce fichier ne décide rien. Composants SERVEUR.
 * Importé par `await import()` depuis la page, seulement si `pageNouvelle("appel-annuler")` est vrai.
 * Textes : maquette `maquette-appel-annuler.html` (phrases du code reprises à l'identique ou à peine resserrées).
 */
import type { ComponentProps } from "react";

import { Link } from "@/i18n/navigation";
import { CHAMP_JETON, CHAMP_LOCALE_ANNULATION } from "@/server/calendly/liens-rendez-vous";

import { annulerDepuisLeLien } from "../annuler/actions";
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
import { LienCoupe, PageAgenda } from "./visuels-jeton";

type Href = ComponentProps<typeof Link>["href"];

const CLE = "appel-annuler" as const;

export function MessageEchecAnnuler({ raison }: { raison: string }) {
  return (
    <>
      <AlerteJeton id="echec-precedent">
        {raison === "silence" ? (
          <>
            Nous n’avons pas reçu de réponse de notre agenda. Réessayez dans un instant, et si cela
            recommence, écrivez-nous : nous annulons à la main.
          </>
        ) : (
          <>
            Nous n’avons pas pu annuler ce rendez-vous. Réessayez, ou écrivez-nous à{" "}
            <LienCourriel /> : nous le ferons pour vous.
          </>
        )}
      </AlerteJeton>
    </>
  );
}

export function EcranAnnulerConfirmer({
  debut,
  format,
  libelleAutre,
  lieu,
  echec,
  jeton,
  locale,
  lienDeplacer,
  hrefReprise,
}: {
  debut: Date | null;
  format: Format;
  libelleAutre: string | undefined;
  /** Adresse du rendez-vous sur place (déjà nettoyée), sinon absent. */
  lieu?: string | undefined;
  echec: string;
  jeton: string;
  locale: string;
  /** Lien de report propre à un rendez-vous à lien privé ; sinon `hrefReprise`. */
  lienDeplacer: string | null;
  hrefReprise: Href;
}) {
  return (
    <CadreJeton
      cle={CLE}
      tete={
        <TeteJeton
          picto="calendrier-barre"
          ton="base"
          titre={<>Annuler ce rendez-vous&nbsp;?</>}
          sous="Rien n’est encore annulé. Vérifiez le rendez-vous, puis confirmez."
        />
      }
      // Le récapitulatif AVANT le bouton (c'est ce qui distingue une confirmation d'un piège) : c'est le créneau
      // posé sur la page d'agenda, en vrai texte.
      visuel={
        <PageAgenda etat="reserve">
          <RecapJeton
            debut={debut}
            format={format}
            {...(libelleAutre !== undefined ? { libelleAutre } : {})}
            {...(lieu ? { lieu } : {})}
          />
        </PageAgenda>
      }
    >
      {echec ? <MessageEchecAnnuler raison={echec} /> : null}
      {/* 🔑 LE GESTE PASSE PAR UN POST : un lien serait pré-chargé par les messageries. */}
      <form action={annulerDepuisLeLien} className="jt-act">
        <input type="hidden" name={CHAMP_JETON} value={jeton} />
        <input type="hidden" name={CHAMP_LOCALE_ANNULATION} value={locale} />
        <button
          type="submit"
          data-cta="appel_annuler_confirmer"
          className="p27-btn p27-btn--mocha btn-p"
        >
          Oui, annuler ce rendez-vous
        </button>
        <p className="jt-autre">
          Vous préférez le déplacer&nbsp;?{" "}
          {lienDeplacer ? (
            <a href={lienDeplacer}>Choisir un autre créneau</a>
          ) : (
            <Link href={hrefReprise} prefetch={false}>
              Choisir un autre créneau
            </Link>
          )}
        </p>
      </form>
    </CadreJeton>
  );
}

export function EcranAnnulerAccompli({ deja, hrefReprise }: { deja: boolean; hrefReprise: Href }) {
  return (
    <CadreJeton
      cle={CLE}
      // Deux phrases distinctes : « nous venons de l'annuler » dit à quelqu'un qui reclique qu'il vient d'annuler autre chose.
      tete={
        <TeteJeton
          picto="coche"
          ton="ok"
          titre={deja ? "Ce rendez-vous est déjà annulé." : "C’est annulé."}
          sous={
            deja
              ? "Il n’y a rien de plus à faire : le créneau est libéré."
              : "Le créneau est libéré. Vous ne recevrez plus de rappel."
          }
        />
      }
      visuel={<PageAgenda etat="libere" />}
    >
      <SortiesJeton
        principale={{ href: hrefReprise, libelle: "Reprendre un rendez-vous" }}
        secondaire={{ href: "/", libelle: "Retour à l’accueil" }}
      />
    </CadreJeton>
  );
}

const REFUS = {
  expire: {
    titre: "Ce lien a expiré.",
    sous: "Les liens d’annulation cessent d’être valables peu après l’heure du rendez-vous.",
  },
  mauvais_geste: {
    titre: "Ce lien ne sert pas à annuler.",
    sous: "Il correspond à un déplacement de rendez-vous, pas à une annulation.",
  },
  invalide: {
    titre: "Ce lien n’est pas lisible.",
    sous: "Il a peut-être été coupé par votre messagerie, ce qui arrive quand un lien passe à la ligne.",
  },
} as const;

export function EcranAnnulerRefuse({ raison }: { raison: keyof typeof REFUS }) {
  const t = REFUS[raison];
  return (
    <CadreJeton
      cle={CLE}
      tete={<TeteJeton picto="alerte" ton="att" titre={t.titre} sous={t.sous} />}
      visuel={
        <LienCoupe
          geste="annuler"
          motif={raison === "invalide" ? "coupe" : raison === "expire" ? "expire" : "autre"}
        />
      }
    >
      {/* Jamais de cul-de-sac : une sortie qui marche. */}
      <AideJeton titre="Ce que vous pouvez faire">
        Écrivez-nous à <LienCourriel />
        {raison === "mauvais_geste"
          ? " en indiquant la date du rendez-vous."
          : " en indiquant la date du rendez-vous : nous l’annulons à la main, tout de suite."}
      </AideJeton>
    </CadreJeton>
  );
}

export function EcranAnnulerIntrouvable() {
  return (
    <CadreJeton
      cle={CLE}
      // On ne dit PAS « lien invalide » : le lien est bon, c'est la ligne qui a disparu.
      tete={
        <TeteJeton
          picto="calendrier-barre"
          ton="att"
          titre="Ce rendez-vous n’existe plus."
          sous="Il a peut-être déjà été annulé, ou les données ont été effacées à votre demande. Vous n’avez rien à faire."
        />
      }
      visuel={<PageAgenda etat="vide" />}
    >
      <SortiesJeton principale={{ href: "/appel", libelle: "Prendre un nouveau rendez-vous" }} />
    </CadreJeton>
  );
}
