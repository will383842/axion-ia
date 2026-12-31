/**
 * `/fr/appel/reserver` — le formulaire de réservation, chez nous.
 *
 * ## Ce que cette route remplace
 *
 * L'écran 2 du parcours, jusqu'ici hébergé par Calendly : le visiteur cliquait
 * un créneau sur `/appel` et changeait de site pour donner son nom. Cette page
 * garde le parcours entier dans notre design, et n'envoie toujours aucun
 * JavaScript — voir `components/booking/FormulaireReservation.tsx` pour le
 * détail des sept décisions « mobile d'abord » qui en découlent.
 *
 * ## Le contrat de repli, hérité de `availability.ts`
 *
 * Cette page ne s'affiche QUE si tout est réuni : le drapeau est allumé, le
 * créneau est lisible, l'event-type répond, et toutes ses questions sont
 * rendables. Dès qu'un de ces points manque, le visiteur repart sur `/appel`,
 * d'où le lien Calendly reste accessible. Un formulaire absent se remarque ; un
 * formulaire amputé, non.
 *
 * ## 🔴 CETTE ROUTE NE DOIT PAS ÊTRE INDEXÉE
 *
 * Elle n'a aucun sens sans le paramètre `debut`, et une page de formulaire
 * indexée sans son créneau se présenterait à Google comme un doublon vide de
 * `/appel`. `robots: { index: false }` plus bas.
 */

import type { Metadata } from "next";
import { setRequestLocale } from "next-intl/server";
import { hasLocale } from "next-intl";
import { notFound, redirect } from "next/navigation";
import { randomUUID } from "node:crypto";
import { ArrowLeft, Check } from "lucide-react";

import { routing } from "@/i18n/routing";
import { Container } from "@/components/layout/Container";
import { FormulaireReservation } from "@/components/booking/FormulaireReservation";
import { FilEtapesTour } from "@/components/tour/FilEtapesTour";
import { RemonterAuMessage } from "@/components/booking/RemonterAuMessage";
import { resoudreEventTypePourReservation } from "@/server/calendly/availability";
import { lireLaRepriseDuCreneau } from "@/server/calendly/reprise-formulaire";
import {
  reservationDirecteActive,
  creneauExploitable,
  CHAMP_LOCALE,
  CHAMP_LEURRE,
  CHAMP_DEPUIS,
  CHAMP_RDV,
  CHAMPS,
  lireProfil,
} from "@/server/calendly/formulaire-reservation";
import { soumettreLaReservation } from "./actions";
import { provenanceAccepteeDuVisiteur, suiviSelonAccord } from "@/lib/arrivee-accord";
import { signalerRepliPermanent } from "@/server/calendly/alertes-reservation";
import {
  avecParametre,
  avecUtmContent,
  lireChoixRendezVous,
  lireDepuis,
  lireSuiviArrivee,
  lienDuCalendrier,
  resoudreChoix,
  PARAM_DEPUIS,
  PARAM_RDV,
} from "@/server/calendly/choix-rendez-vous";
import { formatsProposes } from "@/server/calendly/types-reservables";
import {
  identiteDuJetonVsl,
  PARAM_JETON_VSL,
} from "@/features/commercial-application/identite-reservation-vsl";
import { champVilleDuTour, identiteDuJetonTour } from "@/features/tour-de-france/identite-visio";
import { identiteDuJetonReservation } from "@/server/qualiopi/formateurs-independants/identite-reservation";
import { avecApercu, pageNouvelle } from "@/lib/refonte/choix";
import { ID_RECAP_RDV, ID_REFUS_RDV } from "@/components/booking/ids-refus";

/**
 * Rendu à chaque requête.
 *
 * Obligatoire, et pas seulement souhaitable : la page dépend d'un paramètre de
 * requête, d'un cookie, et de la disponibilité d'un créneau. Aucun de ces trois
 * ne se met en cache.
 */
export const dynamic = "force-dynamic";

const metadataAncienne: Metadata = {
  title: { absolute: "Confirmer votre rendez-vous · Axion-IA.com" },
  robots: { index: false, follow: false },
};

export async function generateMetadata({ params, searchParams }: Props): Promise<Metadata> {
  const { locale } = await params;
  const sp = await searchParams;
  // Mêmes conditions que le corps : rendez-vous public, sans jeton de préremplissage (apporteur, formateur, tour).
  const rdv = lireChoixRendezVous(sp[PARAM_RDV]);
  const publicSansJeton =
    sp[PARAM_JETON_VSL] === undefined && (!rdv || rdv === "projet" || rdv === "diagnostic");
  if (publicSansJeton && (await pageNouvelle("appel", locale))) {
    const { metaReserver2027 } = await import("../_v2027/meta-2027");
    return avecApercu("appel", metaReserver2027);
  }
  return metadataAncienne;
}

interface Props {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string | undefined>>;
}

/** Durée par défaut si l'event-type ne la donne pas — celle de l'appel découverte. */
const DUREE_DEFAUT = 45;

/**
 * « lundi 15 septembre à 14 h 30 », en heure de Paris.
 *
 * ⚠️ `timeZone` explicite. Le serveur tourne en UTC : sans elle, le libellé
 * afficherait une heure décalée de deux heures l'été, et le visiteur lirait un
 * créneau différent de celui qu'il a cliqué.
 */
function creneauLisible(debut: Date): string {
  const d = new Intl.DateTimeFormat("fr-FR", {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: "Europe/Paris",
  }).format(debut);
  const h = new Intl.DateTimeFormat("fr-FR", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Europe/Paris",
  }).format(debut);
  return `${d.charAt(0).toUpperCase()}${d.slice(1)} à ${h}`;
}

export default async function ReserverPage({ params, searchParams }: Props) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  setRequestLocale(locale);

  const sp = await searchParams;

  // Le TYPE réservé (chantier « Types de rendez-vous », L2) : `?rdv=` posé par le
  // sélecteur de créneaux. Sans lui (ancien lien), le type appel, comme avant.
  const choixExplicite = lireChoixRendezVous(sp[PARAM_RDV]);
  const choix = choixExplicite ?? "projet";
  const depuis = lireDepuis(sp[PARAM_DEPUIS]);
  // Les UTM d'arrivée (L5a) voyagent avec le choix : retour au calendrier ET
  // champs cachés, pour que les renvois de l'action les gardent aussi.
  const suivi = lireSuiviArrivee(sp);
  // Le calendrier DU BON TYPE : l'adresse historique pour les deux types publics,
  // la leur pour l'échange apporteur et le salon (`lienDuCalendrier`).
  // Le jeton d'un lien personnel suit le retour au calendrier : sans lui, le créneau suivant reprendrait
  // la saisie laissée par un autre lien.
  const lienAJeton =
    choix !== "projet" && choix !== "diagnostic" && sp[PARAM_JETON_VSL] !== undefined;
  const retourNu = lienDuCalendrier(locale, choix, depuis, suivi);
  const publique = choix === "projet" || choix === "diagnostic";
  const calendrier = lienAJeton
    ? `${retourNu}${retourNu.includes("?") ? "&" : "?"}${PARAM_JETON_VSL}=${encodeURIComponent(sp[PARAM_JETON_VSL] ?? "")}`
    : // Page publique : `#creneaux` rouvre le calendrier, fermé derrière « Vous êtes… ».
      `${retourNu}${publique ? "#creneaux" : ""}`;

  // Le drapeau d'abord : tant qu'il est éteint, cette route n'existe pas pour
  // le visiteur, et les créneaux continuent de pointer vers Calendly.
  if (!reservationDirecteActive()) redirect(calendrier);

  const debutBrut = typeof sp["debut"] === "string" ? sp["debut"] : "";
  const debut = new Date(debutBrut);

  // Sans créneau exploitable, il n'y a rien à confirmer. On renvoie au
  // calendrier plutôt que d'afficher un formulaire qui ne mène nulle part.
  //
  // 🔑 Le jugement vient d'une fonction partagée avec l'action : si la page
  // acceptait un créneau que l'action refuse, le visiteur remplirait un
  // formulaire condamné d'avance et ne l'apprendrait qu'après avoir tout saisi.
  if (!creneauExploitable(debutBrut, new Date())) {
    // Public, créneau fourni mais refusé : le calendrier le dit, au lieu de se rouvrir sans un mot.
    redirect(
      publique && debutBrut
        ? `${avecParametre(retourNu, "creneau=indisponible")}#creneaux`
        : calendrier,
    );
  }

  // Les questions et l'event_type DU BON TYPE ; diagnostic introuvable chez
  // Calendly → type appel, sans bruit (`choix-rendez-vous.ts`).
  const resolu = await resoudreChoix(choix);
  // Visio du Tour : la ville est demandée, donc jamais masquée (`questions.ts`).
  const et = await resoudreEventTypePourReservation(resolu.url, {
    sansMasquage: choix === "tour",
  });
  if (!et) {
    // Jeton absent, API muette, ou une question qu'on ne sait pas poser : le
    // contrat de repli s'applique, et il est écrit dans `questions.ts`.
    //
    // 🔴 MAIS ON ALERTE ICI, ET PAS SEULEMENT DANS L'ACTION.
    //
    // L'alerte vivait uniquement côté action, et elle était INATTEIGNABLE :
    // c'est cette page qui fait la résolution EN PREMIER. Quand elle échoue,
    // aucun visiteur n'atteint le formulaire, donc aucun envoi n'a lieu, donc
    // l'action n'est jamais appelée. La seule branche qui alertait ne se
    // déclenchait que si quelqu'un postait à la main.
    //
    // La déduplication (quinze minutes, même clé des deux côtés) évite qu'une
    // panne produise une alerte par visiteur.
    await signalerRepliPermanent();
    redirect(calendrier);
  }

  // Un lien à jeton (formateur, apporteur, tour) ne reçoit jamais la saisie laissée par un autre : son
  // préremplissage l'emporte. Après un refus, l'adresse ne porte plus le jeton : la reprise revient.
  const reprise = lienAJeton ? null : await lireLaRepriseDuCreneau(debutBrut, choix);
  // Un refus à montrer. Dessin 2027 : le message n'est pas en haut de page, on l'amène à l'écran ; la clé
  // neuve rejoue le geste à CHAQUE refus (sans elle, le second refus ne bougeait plus rien).
  const enErreur = reprise && Object.keys(reprise.erreurs).length > 0;
  // « Vous êtes… » (publics) : porté par le lien du créneau, sinon par la saisie reprise après un refus.
  const profil = publique ? lireProfil(sp[CHAMPS.profil] ?? reprise?.valeurs[CHAMPS.profil]) : null;
  const remonterAuRefus2027 = enErreur ? (
    <RemonterAuMessage
      key={randomUUID()}
      vers={reprise.erreurs[CHAMPS.debut] ? ID_REFUS_RDV : ID_RECAP_RDV}
      voir
    />
  ) : null;

  // Échange apporteur venu de la page vidéo (`?j=<jeton>`, 2026-10-07) : le prénom
  // et l'e-mail de l'étape 1 (et le téléphone de l'étape 2) sont proposés d'office. Le même e-mail rattache la
  // réservation à la fiche. Avec un jeton dans l'adresse, aucune reprise n'est lue (plus haut) ;
  // un jeton faux ou expiré ne change rien au formulaire.
  // Lot B (M25) : échange formateur ouvert depuis F1 ou F7, même règle (jeton signé,
  // candidature de formateur freelance seulement ; sinon formulaire vide).
  // Visio du Tour France IA : le jeton de la mini-demande (`?j=`, domaine `tour-demande-v1`) propose
  // le nom, l'e-mail et la ville (jamais le téléphone : il est saisi ici, à l'étape 2). Un jeton d'un autre parcours (page vidéo des
  // apporteurs) ne s'y lit pas, et réciproquement ; un jeton faux : formulaire vide, sans erreur.
  const identiteTour =
    !reprise && choix === "tour" ? await identiteDuJetonTour(sp[PARAM_JETON_VSL]) : null;
  const champVille = identiteTour ? champVilleDuTour(et.questions) : null;
  const prerempli =
    (!reprise && choix === "apporteur" ? await identiteDuJetonVsl(sp[PARAM_JETON_VSL]) : null) ??
    (!reprise && choix === "formateur"
      ? await identiteDuJetonReservation(sp[PARAM_JETON_VSL])
      : null);

  // Refonte 2027 : le nouveau formulaire remplace SEUL le rendu ci-dessous, pour les rendez-vous publics (même action,
  // mêmes champs). Interrupteur éteint : jamais atteint. Les rendez-vous privés (apporteur, salon, formateur, tour) :
  // juste après.
  if (
    (choix === "projet" || choix === "diagnostic") &&
    !identiteTour &&
    !prerempli &&
    (await pageNouvelle("appel", locale))
  ) {
    const { adresseDeLaPorte, porteDuFormulaire, rendreReserver2027 } =
      await import("../_v2027/rendre-reserver");
    const porte = porteDuFormulaire(sp["porte"], reprise?.valeurs[CHAMPS.porte]);
    const champsDuSuivi = suiviSelonAccord(suivi, await provenanceAccepteeDuVisiteur(suivi));
    return (
      <>
        {remonterAuRefus2027}
        {rendreReserver2027({
          debut,
          porte,
          questions: et.questions,
          formats: formatsProposes(choix, et.lieux?.formats),
          ...(reprise
            ? { erreurs: reprise.erreurs, valeurs: reprise.valeurs, abandonnes: reprise.abandonnes }
            : {}),
          action: soumettreLaReservation,
          locale,
          champLocale: CHAMP_LOCALE,
          champLeurre: CHAMP_LEURRE,
          profil,
          retourAuCalendrier: adresseDeLaPorte(locale, porte, depuis, suivi),
          champsCaches: {
            ...(choixExplicite ? { [CHAMP_RDV]: choixExplicite } : {}),
            ...(depuis ? { [CHAMP_DEPUIS]: depuis } : {}),
            ...champsDuSuivi,
          },
        })}
      </>
    );
  }

  // Ce que le jeton vérifié propose d'office (nul dès qu'une reprise est affichée).
  const valeursDuJeton: Record<string, string> | null = identiteTour
    ? {
        [CHAMPS.nom]: identiteTour.nom,
        [CHAMPS.email]: identiteTour.email,
        ...(champVille && identiteTour.ville ? { [champVille]: identiteTour.ville } : {}),
      }
    : prerempli
      ? {
          [CHAMPS.nom]: prerempli.nom,
          [CHAMPS.email]: prerempli.email,
          // Le téléphone de l'étape 2, s'il est sur la fiche ; modifiable.
          ...(prerempli.telephone ? { [CHAMPS.telephone]: prerempli.telephone } : {}),
        }
      : null;

  // Refonte 2027, rendez-vous PRIVÉS : même gabarit que le parcours public, mêmes champs et mêmes paramètres que
  // l'ancien formulaire ci-dessous.
  if (choix !== "projet" && choix !== "diagnostic" && (await pageNouvelle("appel", locale))) {
    const { rendreReserverPrive2027 } = await import("../_v2027/rendre-reserver");
    const champsDuSuivi = suiviSelonAccord(suivi, await provenanceAccepteeDuVisiteur(suivi));
    return (
      <>
        {remonterAuRefus2027}
        {await rendreReserverPrive2027({
          choix,
          debut,
          dureeMinutes: et.dureeMinutes ?? undefined,
          questions: et.questions,
          formats: formatsProposes(choix, et.lieux?.formats),
          ...(reprise
            ? { erreurs: reprise.erreurs, valeurs: reprise.valeurs, abandonnes: reprise.abandonnes }
            : valeursDuJeton
              ? { valeurs: valeursDuJeton }
              : {}),
          replidUrl: avecUtmContent(resolu.url, champsDuSuivi),
          action: soumettreLaReservation,
          locale,
          champLocale: CHAMP_LOCALE,
          champLeurre: CHAMP_LEURRE,
          retourAuCalendrier: calendrier,
          champsCaches: {
            ...(choixExplicite ? { [CHAMP_RDV]: choixExplicite } : {}),
            ...(depuis ? { [CHAMP_DEPUIS]: depuis } : {}),
            ...champsDuSuivi,
          },
        })}
      </>
    );
  }

  return (
    <div className="bg-canvas min-h-screen pt-6 pb-16 sm:pt-10">
      <Container>
        {/* Retour au calendrier — en TÊTE, et pas seulement en pied de page :
            un visiteur qui s'est trompé de créneau doit pouvoir revenir sans
            faire défiler tout le formulaire. */}
        <div className="mx-auto max-w-xl">
          <a
            href={calendrier}
            className="text-fg-soft hover:text-terracotta-deep focus-visible:ring-terracotta -ml-1 inline-flex min-h-11 items-center gap-1.5 rounded px-1 py-1 text-sm font-semibold focus-visible:ring-2 focus-visible:outline-none"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Choisir un autre créneau
          </a>

          {/* FIL D'ÉTAPES — deux traits et trois mots.

              🔑 Ce n'est pas de la décoration : le visiteur arrive ici après
              avoir cliqué un créneau sur une AUTRE page, sans savoir combien
              d'écrans le séparent encore de la fin. Un formulaire dont on
              ignore la longueur se lit comme un formulaire long. Dire « étape 2
              sur 2 » retire cette incertitude au moment exact où elle coûte.

              Rendu en `<ol>` : l'ordre est l'information, et un lecteur d'écran
              annonce « liste de 3 éléments » plutôt qu'une suite de mots. */}
          {choix === "tour" ? (
            <>
              <FilEtapesTour etapeCourante={2} />
              <h1
                className="text-fg mt-2.5 mb-1.5 text-[clamp(1.625rem,5.5vw,2.125rem)] leading-tight font-semibold tracking-tight"
                style={{ fontFamily: "var(--font-serif)" }}
              >
                Votre visio de {et.dureeMinutes ?? 30} minutes
              </h1>
              <p className="text-fg-soft mb-5 text-[15px] leading-relaxed">
                Plus qu&apos;une minute : vos coordonnées, dont un téléphone pour vous joindre.
              </p>
            </>
          ) : (
            <>
              <ol className="text-fg-muted mt-4 flex items-center gap-2 text-[11px] font-semibold tracking-wide uppercase">
                <li className="text-sage flex items-center gap-1.5">
                  <Check className="h-3.5 w-3.5" aria-hidden="true" />
                  Créneau
                </li>
                <li aria-hidden="true" className="bg-border-strong h-px w-4 shrink-0" />
                <li className="text-terracotta-deep">Vos coordonnées</li>
                <li aria-hidden="true" className="bg-border-strong h-px w-4 shrink-0" />
                <li>C&apos;est réservé</li>
              </ol>

              <h1
                className="text-fg mt-2.5 mb-1.5 text-[clamp(1.625rem,5.5vw,2.125rem)] leading-tight font-semibold tracking-tight"
                style={{ fontFamily: "var(--font-serif)" }}
              >
                Plus qu&apos;une minute et c&apos;est réservé
              </h1>
              {/* 🔑 Le sous-titre chiffre l'effort restant AVANT de rassurer sur
                l'engagement. « Dernière étape » ne disait pas combien de temps ;
                « une minute » se compare à l'envie d'abandonner. */}
              <p className="text-fg-soft mb-5 text-[15px] leading-relaxed">
                Une minute, pas de carte bancaire, aucun engagement — et vous pourrez annuler ou
                déplacer d&apos;un clic depuis l&apos;e-mail de confirmation.
              </p>
            </>
          )}

          {/* ⚠️ Quand la reprise n'a pas pu tout garder, on le DIT. Un champ vide
              sans explication ferait croire à une perte de données ; un champ
              vide annoncé se retape. Voir `reprise-formulaire.ts`. */}
          {reprise && reprise.abandonnes.length > 0 ? (
            <div className="border-border-strong bg-sand text-fg mb-5 rounded-xl border px-4 py-3 text-sm">
              Votre réponse la plus longue était trop volumineuse pour être conservée pendant
              l&apos;aller-retour. Elle est à ressaisir&nbsp;; le reste est intact.
            </div>
          ) : null}

          {/* Après un refus, le bandeau d'erreurs est en TÊTE du formulaire et le
              bouton d'envoi en bas : sans ce geste, la navigation client laissait
              le prospect devant le bouton, 990 px sous le message. */}
          {reprise && Object.keys(reprise.erreurs).length > 0 ? <RemonterAuMessage /> : null}
          <FormulaireReservation
            debutIso={debut.toISOString()}
            creneauLisible={creneauLisible(debut)}
            dureeMinutes={
              choix === "diagnostic" || choix === "projet"
                ? undefined
                : (et.dureeMinutes ?? DUREE_DEFAUT)
            }
            questions={et.questions}
            {...(reprise
              ? { erreurs: reprise.erreurs, valeurs: reprise.valeurs }
              : valeursDuJeton
                ? { valeurs: valeursDuJeton }
                : {})}
            replidUrl={avecUtmContent(
              resolu.url,
              suiviSelonAccord(suivi, await provenanceAccepteeDuVisiteur(suivi)),
            )}
            action={soumettreLaReservation}
            // Les formats DE CE TYPE — le même jugement que l'action
            // (`formatsProposes`), jamais une liste recopiée ici.
            formats={formatsProposes(choix, et.lieux?.formats)}
            {...(choix === "tour" ? { libelleEnvoi: "Confirmer ma visio" } : {})}
            locale={locale}
            champLocale={CHAMP_LOCALE}
            champLeurre={CHAMP_LEURRE}
            retourAuCalendrier={calendrier}
            champsCaches={{
              ...(profil ? { [CHAMPS.profil]: profil } : {}),
              ...(choixExplicite ? { [CHAMP_RDV]: choixExplicite } : {}),
              ...(depuis ? { [CHAMP_DEPUIS]: depuis } : {}),
              ...suiviSelonAccord(suivi, await provenanceAccepteeDuVisiteur(suivi)),
            }}
          />
        </div>
      </Container>
    </div>
  );
}
