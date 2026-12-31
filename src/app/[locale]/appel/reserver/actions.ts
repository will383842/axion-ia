"use server";

/**
 * L'action qui réserve — le seul endroit du site qui écrive chez Calendly.
 *
 * ## Le motif POST-redirect-GET, et pourquoi il n'est pas négociable
 *
 * Cette page n'envoie aucun JavaScript. Un formulaire natif ne peut donc pas se
 * re-rendre tout seul avec ses erreurs : il faut un POST, une redirection, puis
 * un GET. La redirection a un second mérite, celui pour lequel le motif existe :
 * un rafraîchissement après un POST re-poste. Ici, cela voudrait dire réserver
 * deux fois le même créneau.
 *
 * La saisie voyage entre les deux dans un cookie éphémère, jamais dans l'URL —
 * voir `reprise-formulaire.ts` pour le raisonnement.
 *
 * ## 🔴 LA DÉCISION LA PLUS IMPORTANTE DU FICHIER : le silence
 *
 * Quand l'API ne répond pas, on NE SAIT PAS si la réservation existe. C'est le
 * seul cas où il ne faut surtout pas replier vers Calendly : le visiteur y
 * réserverait le même créneau, et on aurait deux rendez-vous, ou un rendez-vous
 * et un conflit. On l'envoie donc sur une page qui dit exactement cela, et on
 * alerte — parce qu'un humain doit trancher, et vite.
 *
 * C'est la différence entre `silence` et `refus`, et c'est pour la porter que
 * `reserverCreneau` rend une raison typée plutôt qu'un booléen.
 */

import { createHash } from "node:crypto";
import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import {
  provenanceAcceptee,
  provenanceDeLaReservation,
  suiviSelonAccord,
} from "@/lib/arrivee-accord";

import { prevenir, signalerRepliPermanent } from "@/server/calendly/alertes-reservation";
import { readArriveeCookie, readUtmCookie, UTM_COOKIE_NAME } from "@/lib/utm";
import { checkRateLimit, reserverTentative } from "@/lib/rate-limit";
import { getClientIp } from "@/lib/client-ip";
import { cleDeComptage } from "@/lib/client-ip-core";
import { signalerHoneypot } from "@/lib/security/honeypot-observable";
import {
  validerFormulaire,
  urlDuFormulaire,
  reservationDirecteActive,
  CHAMPS,
  PORTES,
  jugerProfil,
  lireProfil,
  CHAMP_LOCALE,
  CHAMP_LEURRE,
  CHAMP_DEPUIS,
  CHAMP_RDV,
  type Erreurs,
  type Valeurs,
} from "@/server/calendly/formulaire-reservation";
import { deposerLaReprise, effacerLaReprise } from "@/server/calendly/reprise-formulaire";
import { resoudreEventTypePourReservation } from "@/server/calendly/availability";
import { lireInterdiction } from "@/server/calendly/emails-bloques";
import { reserverCreneau } from "@/server/calendly/reservation";
import {
  lireChoixRendezVous,
  lireDepuis,
  lireSuiviArrivee,
  parametresDuChoix,
  resoudreChoix,
  utmSourceParDefaut,
  avecParametre,
  lienDuCalendrier,
} from "@/server/calendly/choix-rendez-vous";
import { estUnChoixPublic, formatsProposes } from "@/server/calendly/types-reservables";
import { enregistrerArrivee } from "@/server/calendly/arrivee-ecriture";
import { enregistrerDemande } from "@/server/calendly/demande-ecriture";
import { enregistrerPageOrigine } from "@/server/calendly/page-origine-ecriture";

/**
 * ## 🔴 DEUX QUOTAS, ET C'EST LA LEÇON D'UN DÉFAUT DÉJÀ PAYÉ
 *
 * Le 2026-08-24, un candidat a été bloqué par un compteur anti-spam consommé
 * AVANT le contrôle qui aurait pu échouer : ses tentatives honnêtes brûlaient
 * son quota. Il disait vrai, et on ne l'a pas cru tout de suite.
 *
 * Le même piège attend ici, en pire : ce formulaire a sept champs, dont un
 * numéro qui exige l'indicatif pays et une case à cocher facile à oublier. Se
 * tromper deux fois est NORMAL. Un quota unique de trois tentatives par heure
 * bloquerait donc des prospects sincères, en silence, à l'étape la plus proche
 * de la signature.
 *
 * D'où deux compteurs distincts :
 *
 * — **ANTI-INONDATION**, large, consommé à chaque envoi. Il n'existe que pour
 *   arrêter une machine, et 30 envois en dix minutes ne sont jamais humains.
 * — **QUOTA DE RÉSERVATION**, consommé UNIQUEMENT quand on s'apprête à
 *   écrire chez Calendly. Une saisie refusée ne l'entame pas : le visiteur peut
 *   se tromper autant qu'il lui faut sans perdre son droit de réserver.
 *
 * Ce quota est double : serré PAR ADRESSE E-MAIL, large PAR CONNEXION, car
 * plusieurs personnes d'une même entreprise partagent la même connexion.
 *
 * Un plafond commun, large, s'ajoute pour les connexions IPv6 : un même poste peut y disposer de
 * nombreux réseaux. Il ne compte pas les connexions IPv4.
 */
const ANTI_INONDATION = { limit: 30, windowSec: 600 } as const;
const QUOTA_PAR_ADRESSE = { limit: 3, windowSec: 3_600 } as const;
const QUOTA_PAR_CONNEXION = { limit: 20, windowSec: 3_600 } as const;
const QUOTA_COMMUN_IPV6 = { limit: 60, windowSec: 3_600 } as const;

/** L'adresse e-mail n'est jamais écrite en clair dans la clé du compteur. */
function cleDeLAdresse(email: string): string {
  return `reserv-adresse:${createHash("sha256").update(email.trim().toLowerCase()).digest("hex")}`;
}

/**
 * L'identifiant d'un `eventUri`, extrait d'UNE seule façon.
 *
 * ⚠️ Il y en avait deux, et elles ne rendaient pas la même chose : l'une
 * filtrait les segments vides, l'autre non. Sur un URI terminé par une barre
 * oblique, la seconde rendait une chaîne vide — et la page de confirmation,
 * qui refuse un identifiant absent, servait un 404 à quelqu'un dont le
 * rendez-vous venait d'être créé. Au moment précis où l'on a le plus besoin de
 * lui dire quelque chose.
 */
function identifiantDe(eventUri: string): string {
  return eventUri.split("/").filter(Boolean).pop() ?? "";
}

/** Où atterrit une réservation réussie. */
function urlDeConfirmation(locale: string, eventUri: string, choix: string): string {
  // 🔑 On ne transmet que l'IDENTIFIANT de l'événement, jamais le nom ni
  // l'e-mail : une adresse d'URL finit dans l'historique, dans les journaux du
  // serveur et dans l'en-tête `Referer`. La page de confirmation relira le reste
  // chez Calendly.
  const uuid = identifiantDe(eventUri);
  // Le choix (`diagnostic` | `projet`) n'est pas une donnée personnelle : il
  // sert de repli à la page quand la relecture Calendly n'aboutit pas.
  return `/${locale}/appel/confirme?e=${encodeURIComponent(uuid)}&rdv=${choix}`;
}

/**
 * La saisie telle quelle, avant toute validation.
 *
 * Sert aux refus qui surviennent AVANT `validerFormulaire` — la limite
 * d'inondation et le leurre. Sans elle, ces deux chemins rendraient au visiteur
 * un formulaire vide, ce qui est la seule chose qu'on s'est promis de ne jamais
 * faire.
 *
 * ⚠️ Le leurre est EXCLU du renvoi : le remettre dans le formulaire le ferait
 * se déclencher à nouveau à la tentative suivante, et enfermerait pour de bon la
 * personne dont le gestionnaire de mots de passe l'avait rempli.
 */
function saisieBrute(fd: FormData): Valeurs {
  const out: Record<string, string> = {};
  for (const [cle, v] of fd.entries()) {
    if (cle === CHAMP_LEURRE) continue;
    if (typeof v !== "string") continue;
    // La porte est une liste fermée : une valeur forgée n'entre jamais dans le cookie de reprise.
    if (cle === CHAMPS.porte && !PORTES.some((p) => p === v.trim())) continue;
    if (cle === CHAMPS.profil && !lireProfil(v)) continue;
    out[cle] = v;
  }
  return out;
}

async function replier(
  locale: string,
  debut: string,
  erreurs: Erreurs,
  valeurs: Valeurs,
  choix: string,
  params?: string,
): Promise<never> {
  await deposerLaReprise(debut, erreurs, valeurs, choix);
  redirect(urlDuFormulaire(locale, debut, params));
}

export async function soumettreLaReservation(fd: FormData): Promise<void> {
  const locale = String(fd.get(CHAMP_LOCALE) ?? "fr");
  const debutBrut = String(fd.get(CHAMPS.debut) ?? "");

  // Le TYPE réservé (chantier « Types de rendez-vous », L2), porté par deux
  // champs cachés. Sans eux (formulaire d'avant), le type appel, comme avant.
  const choixExplicite = lireChoixRendezVous(fd.get(CHAMP_RDV));
  const choix = choixExplicite ?? "projet";
  const depuis = lireDepuis(fd.get(CHAMP_DEPUIS));
  // Les UTM d'arrivée, recopiés par la page en champs cachés (L5a) : chaque
  // renvoi (erreur, drapeau éteint) les garde dans l'URL.
  // C7d : sans accord à la provenance, les `utm_*` recopiés par la page ne servent à rien, ni dans
  // les liens de renvoi ni dans le bloc envoyé à Calendly (le formulaire peut avoir été forgé).
  const jarAccord = await cookies();
  const provenanceOk = provenanceAcceptee((nom) => jarAccord.get(nom)?.value);
  const suiviBrut = lireSuiviArrivee(Object.fromEntries(fd.entries()));
  const suivi = suiviSelonAccord(suiviBrut, provenanceOk) ?? suiviBrut;
  const params = parametresDuChoix(choix, depuis, suivi);
  // Le calendrier DU BON TYPE (`lienDuCalendrier`) : l'adresse historique pour les
  // deux types publics, la leur pour l'échange apporteur et le salon.
  const retourNu = lienDuCalendrier(locale, choix, depuis, suivi);
  // Page publique : `#creneaux` rouvre le calendrier, fermé derrière « Vous êtes… » (après les paramètres).
  const ancre = estUnChoixPublic(choix) ? "#creneaux" : "";
  const calendrier = `${retourNu}${ancre}`;

  // Le drapeau peut s'éteindre entre l'affichage du formulaire et son envoi —
  // c'est même tout l'intérêt d'un drapeau : pouvoir couper en une minute.
  if (!reservationDirecteActive()) redirect(calendrier);

  const ip = await getClientIp();

  // 1. Anti-inondation. Large par construction : il arrête une machine, pas un
  //    humain qui se trompe.
  const flot = await checkRateLimit(`reserv-flot:${cleDeComptage(ip)}`, ANTI_INONDATION);
  if (!flot.allowed) {
    // ⚠️ ON REND LA SAISIE, même ici. Premier jet : un objet vide, ce qui
    // paraissait sans conséquence puisque « c'est un robot ». Ça ne l'est pas —
    // ce compteur porte sur une ADRESSE IP, et une adresse IP est partagée : un
    // bureau, un hôtel, un opérateur mobile. La personne qui l'atteint sans
    // l'avoir provoquée est justement celle qu'il ne faut pas punir, et elle
    // perdrait ses sept champs pour la faute de quelqu'un d'autre.
    await replier(
      locale,
      debutBrut,
      {
        [CHAMPS.debut]:
          "Trop de tentatives depuis cette connexion. Réessayez dans quelques minutes sans quitter cette page : votre saisie y reste affichée.",
      },
      saisieBrute(fd),
      choix,
      params,
    );
  }

  // 2. Leurre.
  //
  // 🔴 CE FORMULAIRE DIVERGE DES SEPT AUTRES, ET C'EST DÉLIBÉRÉ.
  //
  // Partout ailleurs dans ce dépôt, un leurre rempli rend un succès APPARENT :
  // dire non apprendrait au robot quoi corriger. C'est le bon arbitrage quand
  // le pire cas est un message perdu.
  //
  // Ici le pire cas n'est pas le même. `honeypot-observable.ts` le nomme dans
  // son propre en-tête : si le piège se referme sur un HUMAIN — gestionnaire de
  // mots de passe, extension de remplissage — cette personne lit « c'est
  // envoyé », ne reçoit rien, et personne ne le sait. Constaté le 2026-09-01 sur
  // le formulaire guide : quatre soumissions, aucun e-mail.
  //
  // Sur un formulaire de contact, cette personne perd un message. ICI, elle
  // croit avoir un RENDEZ-VOUS. Elle attendrait une confirmation qui ne
  // viendrait jamais, et se présenterait peut-être à un entretien qui n'existe
  // pas. L'asymétrie est trop forte pour recopier la convention.
  //
  // On rend donc un refus RÉCUPÉRABLE : le robot apprend seulement que sa
  // soumission n'a pas abouti — ce qu'il apprend de toute façon en ne recevant
  // rien — et l'humain, lui, a une porte de sortie qui marche.
  const leurre = fd.get(CHAMP_LEURRE);
  if (leurre) {
    await signalerHoneypot("reservation-directe", leurre);
    await replier(
      locale,
      debutBrut,
      {
        [CHAMPS.debut]:
          "Nous n'avons pas pu enregistrer ce rendez-vous. Réessayez, ou écrivez-nous depuis la page Contact.",
      },
      saisieBrute(fd),
      choix,
      params,
    );
  }

  const et = await resoudreEventTypePourReservation((await resoudreChoix(choix)).url, {
    sansMasquage: choix === "tour",
  });
  if (!et) {
    // Ni jeton, ni event-type lisible, ou une question qu'on ne sait pas poser.
    // Le contrat de repli du module : on renvoie vers le calendrier, qui saura
    // rouvrir la page Calendly.
    //
    // 🔴 MAIS ON ALERTE, et c'est le point. Le drapeau est ALLUMÉ : quelqu'un a
    // décidé que ce formulaire devait servir. S'il se replie, il se replie pour
    // TOUT LE MONDE — le formulaire est annoncé et n'apparaît jamais. Un repli
    // qui se déclenche à chaque fois n'est pas un repli, c'est une panne
    // déguisée en bon fonctionnement, et sans cette alerte elle durerait
    // jusqu'à ce que quelqu'un s'étonne du silence des réservations.
    await signalerRepliPermanent();
    redirect(calendrier);
  }

  const jar = await cookies();
  const utm = readUtmCookie(jar.get(UTM_COOKIE_NAME)?.value);

  const validation = validerFormulaire(fd, {
    questions: et.questions,
    eventTypeUri: et.uri,
    // La provenance en BLOC (L5a) : celle de l'arrivée recopiée par le
    // parcours si elle porte une UTM, sinon celle du cookie (réécrit à chaque
    // URL avec UTM, donc la DERNIÈRE vue). Jamais un mélange des deux.
    ...provenanceDeLaReservation(suivi, utm, provenanceOk),
    // Le Tour France IA se reconnaît à sa source même sans campagne.
    utmSourceParDefaut: utmSourceParDefaut(choix),
    // Les formats DE CE TYPE, jugés comme la page du formulaire les a annoncés.
    formats: formatsProposes(choix, et.lieux?.formats),
    adresseDuLieu: et.lieux?.adresse ?? null,
  });

  // 🔴 UN CRÉNEAU EXPIRÉ NE SE REPLIE PAS VERS LE FORMULAIRE.
  //
  // Le repli dépose un cookie et redirige vers `/appel/reserver?debut=…`. Mais
  // la page rejuge le créneau AVANT de lire ce cookie : sur un créneau devenu
  // trop proche pendant la saisie, elle redirige vers `/appel` et la reprise
  // n'est jamais lue. Le visiteur perdait ses sept champs et atterrissait sur
  // le calendrier sans un mot d'explication.
  //
  // On l'envoie donc directement au calendrier, en DISANT pourquoi. La saisie
  // est perdue — c'est assumé et ce n'est pas réparable ici : le créneau
  // n'existe plus, donc le formulaire n'aurait rien à confirmer. Ce qui se
  // répare, c'est le silence.
  if (!validation.ok && validation.erreurs[CHAMPS.debut] !== undefined) {
    redirect(`${avecParametre(retourNu, "creneau=indisponible")}${ancre}`);
  }

  if (!validation.ok) {
    // ⚠️ Inliné plutôt qu'appelé : `redirect()` est typé `never`, ce qui apprend
    // au compilateur que la suite ne s'exécute pas. Passer par la fonction
    // d'aide (qui rend `Promise<never>`) ne le lui apprend PAS — TypeScript ne
    // propage pas l'inatteignabilité à travers un `await`. Sans ça, tout le code
    // qui suit croit encore la validation possiblement en échec.
    await deposerLaReprise(debutBrut, validation.erreurs, validation.valeurs, choix);
    redirect(urlDuFormulaire(locale, debutBrut, params));
  }

  // 2 bis. Adresse interdite : rien chez Calendly, quota intact, message neutre.
  //        (`reserverCreneau` refuse aussi : filet pour les autres chemins.)
  if ((await lireInterdiction(validation.demande.email)).interdit) {
    await prevenir(
      "reservation_email_bloque",
      "info",
      "bloque",
      "Tentative de reservation par une adresse interdite (decision du 07/12/2026). " +
        "Rien n'a ete ecrit chez Calendly. Adresse non recopiee ici.",
    );
    await replier(
      locale,
      debutBrut,
      {
        [CHAMPS.debut]: "Ce créneau ne peut pas être réservé. Écrivez-nous depuis la page Contact.",
      },
      validation.valeurs,
      choix,
      params,
    );
  }

  // 2 ter. « Vous êtes… » (rendez-vous publics). Après l'adresse interdite, AVANT les quotas : un refus
  //        n'en consomme aucun. Le refus n'est pas sous `CHAMPS.debut` (« créneau indisponible ») : la
  //        saisie est rendue. Alerte sans nom ni e-mail, un seul discriminant (quota d'alertes partagé).
  const jugement = jugerProfil(choix, fd.get(CHAMPS.profil), new Date());
  if (jugement.verdict === "tolere") {
    await prevenir(
      "reservation_profil_absent",
      "info",
      "tolere",
      "Reservation publique sans reponse a « Vous etes… », acceptee pendant la transition.",
    );
  } else if (jugement.verdict !== "passe") {
    const refuse = jugement.verdict === "refus-autre";
    await prevenir(
      refuse ? "reservation_profil_refuse" : "reservation_profil_absent",
      "info",
      "refus",
      refuse
        ? `Reservation publique refusee : profil « ${jugement.profil} ». Rien n'a ete ecrit chez Calendly.`
        : "Reservation publique refusee : aucune reponse a « Vous etes… ». Rien n'a ete ecrit chez Calendly.",
    );
    await replier(
      locale,
      debutBrut,
      {
        [CHAMPS.profil]: refuse
          ? "Ce calendrier est réservé aux organisations qui veulent travailler avec nous."
          : "Dites-nous d’abord qui vous êtes pour ouvrir le calendrier.",
      },
      validation.valeurs,
      choix,
      params,
    );
  }

  // 3. Quotas de reservation, consommes SEULEMENT ici : la saisie est valide et
  //    on s'apprete a ecrire chez Calendly. Une tentative refusee plus haut ne
  //    les a pas entames. L'adresse d'abord : ses refus ne doivent pas user la
  //    limite partagee par toute la connexion.
  const parAdresse = await reserverTentative(
    cleDeLAdresse(validation.demande.email),
    QUOTA_PAR_ADRESSE,
  );
  if (!parAdresse.allowed) {
    await replier(
      locale,
      debutBrut,
      {
        [CHAMPS.debut]:
          "Cette adresse e-mail a déjà servi à plusieurs réservations dans la dernière heure. Pour un autre rendez-vous, écrivez-nous depuis la page Contact.",
      },
      validation.valeurs,
      choix,
      params,
    );
  }
  const connexion = cleDeComptage(ip);
  const parConnexion = await reserverTentative(`reserv:${connexion}`, QUOTA_PAR_CONNEXION);
  if (!parConnexion.allowed) {
    await parAdresse.rendre();
    await replier(
      locale,
      debutBrut,
      {
        [CHAMPS.debut]:
          "Beaucoup de réservations viennent de votre connexion depuis une heure. Réessayez un peu plus tard, ou écrivez-nous depuis la page Contact.",
      },
      validation.valeurs,
      choix,
      params,
    );
  }

  const commun = connexion.includes(":")
    ? await reserverTentative("reserv-commun:ipv6", QUOTA_COMMUN_IPV6)
    : null;
  if (commun && !commun.allowed) {
    await parAdresse.rendre();
    await parConnexion.rendre();
    await replier(
      locale,
      debutBrut,
      {
        [CHAMPS.debut]:
          "Nous recevons beaucoup de réservations en ce moment. Réessayez un peu plus tard, ou écrivez-nous depuis la page Contact.",
      },
      validation.valeurs,
      choix,
      params,
    );
  }

  const r = await reserverCreneau(validation.demande);

  // Seule une réservation faite, ou peut-être faite (« silence »), consomme une place.
  if (
    !r.ok &&
    ["creneau_pris", "non_configure", "portee_manquante", "refus", "email_bloque"].includes(
      r.raison,
    )
  ) {
    await parAdresse.rendre();
    await parConnexion.rendre();
    await commun?.rendre();
  }

  if (r.ok) {
    await effacerLaReprise();
    // C12 : l'article lu avant la réservation (attribution « au dernier article lu »). Éteint par
    // défaut, jamais bloquant : la réservation est faite, une mesure manquée se tait.
    await enregistrerPageOrigine({ eventUri: r.eventUri, po: suivi.po, choix });
    // C7a : page et canal d'arrivée (cookie posé après « Accepter » seulement). Éteint par défaut,
    // jamais bloquant, silencieux si la table n'est pas encore migrée.
    await enregistrerArrivee({
      eventUri: r.eventUri,
      arrivee: readArriveeCookie(jar.get(UTM_COOKIE_NAME)?.value),
    });
    // Ce que le visiteur a écrit (entreprise, « un mot », porte) : chiffré, jamais bloquant, silencieux
    // si la table n'est pas encore migrée. Rien n'est écrit quand l'ancien formulaire n'envoie rien.
    await enregistrerDemande({
      eventUri: r.eventUri,
      entreprise: validation.demande.entreprise,
      unMot: validation.demande.unMot,
      porte: validation.demande.porte,
    });
    if (!r.numeroTransmis) {
      // 🔴 LE CHAMP OBLIGATOIRE N'A SERVI À RIEN, ET C'EST LE GENRE DE PANNE
      // QUI NE SE VOIT PAS.
      //
      // Le formulaire exige un numéro dans les deux formats depuis le
      // 2026-09-03. Pour une visio, il ne voyage que par
      // `invitee.text_reminder_number` — dont l'acceptation dépend de la
      // configuration des rappels SMS de l'event-type. Si Calendly le refuse,
      // `reserverCreneau` rejoue SANS lui : le rendez-vous est pris, le
      // visiteur est confirmé, et le numéro qu'on vient de lui imposer n'existe
      // nulle part. Personne ne s'en apercevrait avant un rendez-vous manqué.
      //
      // La déduplication de `prevenir` (quinze minutes, même clé) fait qu'une
      // configuration fautive alerte une fois, pas une fois par visiteur.
      await prevenir(
        "numero_non_transmis",
        "warn",
        r.eventUri,
        `Reservation creee, mais le NUMERO n'a pas pu etre transmis a Calendly.

` +
          `Evenement : ${r.eventUri}
` +
          `Format : ${validation.demande.format}

` +
          `Calendly a refuse invitee.text_reminder_number et la reservation a ete ` +
          `rejouee sans lui. Le formulaire EXIGE pourtant ce numero : il est saisi, ` +
          `puis perdu. Le prospect n'est joignable que par e-mail.

` +
          `A FAIRE : activer les rappels SMS sur l'event-type Calendly (c'est ce ` +
          `qui autorise ce champ), ou revoir le champ obligatoire cote formulaire.`,
      );
    }
    if (!r.lieuVerifie) {
      // Le rendez-vous existe et le visiteur peut être confirmé. Mais nous
      // n'avons pas pu relire le format : si Calendly l'avait enregistré
      // autrement, personne ne le saurait avant le jour même.
      await prevenir(
        "reservation_non_relue",
        "warn",
        r.eventUri,
        `Reservation creee, mais le format n'a pas pu etre relu.

` +
          `Evenement : ${r.eventUri}
` +
          `Format demande : ${validation.demande.format}

` +
          `Le rendez-vous EXISTE et le visiteur a ete confirme. Si Calendly l'a ` +
          `enregistre dans un autre format, personne ne le saura avant le jour meme. ` +
          `Ouvrir l'evenement et verifier le lieu.`,
      );
    }
    redirect(urlDeConfirmation(locale, r.eventUri, choix));
  }

  switch (r.raison) {
    case "creneau_pris":
      // Le refus le PLUS FRÉQUENT, et il se traite sur place. Renvoyer vers
      // Calendly ferait lire le même refus, en moins bien, sur une page
      // étrangère — après avoir perdu toute la saisie.
      await replier(
        locale,
        debutBrut,
        {
          [CHAMPS.debut]:
            "Ce créneau vient d'être réservé par quelqu'un d'autre. Choisissez-en un autre dans les 5 minutes et vos coordonnées seront déjà remplies.",
        },
        validation.valeurs,
        choix,
        params,
      );
      break;

    case "lieu_non_pris_en_compte":
      // 🔴 Le rendez-vous EXISTE, mais au mauvais format. On ne peut ni le
      // confirmer (le visiteur attendrait une visio et recevrait un appel), ni
      // le taire. Un humain doit trancher, et il a de quoi : `cancelUrl`.
      await prevenir(
        "reservation_au_mauvais_format",
        "critical",
        r.eventUri,
        `Reservation creee AU MAUVAIS FORMAT.

` +
          `Demande : ${validation.demande.format}
` +
          `Enregistre par Calendly : ${r.lieuEnregistre ?? "(illisible)"}
` +
          `Evenement : ${r.eventUri}
` +
          `Annuler : ${r.cancelUrl ?? "(pas de lien d'annulation)"}

` +
          `Le rendez-vous existe. Le visiteur attend le format qu'il a choisi. ` +
          `Trancher : corriger le lieu chez Calendly, ou annuler et rappeler.`,
      );
      // Le rendez-vous est pris : la saisie ne doit pas reparaître sur un autre créneau.
      await effacerLaReprise();
      redirect(
        `/${locale}/appel/confirme?e=${encodeURIComponent(r.eventUri.split("/").pop() ?? "")}&v=1`,
      );
      break;

    case "silence":
      // ⚠️ ON NE SAIT PAS si la réservation existe. Replier vers Calendly ferait
      // peut-être réserver deux fois. On dit la vérité au visiteur et on alerte.
      await prevenir(
        "reservation_sans_reponse",
        "critical",
        debutBrut,
        `Reservation SANS REPONSE de Calendly - on ignore si elle existe.

` +
          `Creneau : ${debutBrut}
` +
          `Format : ${validation.demande.format}
` +
          `Invite : (voir Calendly, non recopie ici)

` +
          `Le visiteur a ete prevenu que nous verifions. VERIFIER MAINTENANT dans ` +
          `Calendly si le rendez-vous existe : s'il existe, confirmer au visiteur ; ` +
          `sinon, lui proposer de reprendre. Ne pas le laisser reserver a nouveau ` +
          `sans avoir verifie, sous peine de doublon.`,
      );
      redirect(`/${locale}/appel/confirme?incertain=1`);
      break;

    case "non_configure":
      redirect(calendrier);
      break;

    case "email_bloque":
      await replier(
        locale,
        debutBrut,
        {
          [CHAMPS.debut]:
            "Ce créneau ne peut pas être réservé. Écrivez-nous depuis la page Contact.",
        },
        validation.valeurs,
        choix,
        params,
      );
      break;

    case "portee_manquante":
      // 🔴 PANNE TOTALE ET PERMANENTE, déguisée en cas limite. Le jeton posé
      // dans Coolify n'a pas `scheduled_events:write` : AUCUNE réservation ne
      // passera, et le repli vers Calendly fera que personne ne s'en apercevra.
      // C'est le seul échec de cette liste qui appelle une action immédiate sur
      // la configuration, pas sur un rendez-vous.
      await prevenir(
        "portee_du_jeton_manquante",
        "critical",
        "portee",
        `Le jeton Calendly n'a pas le droit d'ECRIRE. Aucune reservation ne passe.

` +
          `Portees exigees par Calendly : ${r.porteesRequises ?? "(non precisees dans la reponse)"}

` +
          `A FAIRE : regenerer un jeton avec scheduled_events:write sur ` +
          `calendly.com/integrations/api_webhooks, puis le poser dans Coolify ` +
          `(CALENDLY_API_TOKEN, portee RUN) et redeployer.

` +
          `En attendant, chaque visiteur est invite a ecrire depuis la page Contact : ` +
          `aucun rendez-vous ne se prend en ligne.`,
      );
      await replier(
        locale,
        debutBrut,
        {
          [CHAMPS.debut]:
            "Nous n'avons pas pu enregistrer ce rendez-vous. Écrivez-nous depuis la page Contact.",
        },
        validation.valeurs,
        choix,
        params,
      );
      break;

    case "refus":
      await prevenir(
        "reservation_refusee",
        "warn",
        debutBrut,
        `Calendly a refuse la reservation.

` +
          `Creneau : ${debutBrut}
` +
          `Motif rendu par l'API : ${r.detail}

` +
          `Le visiteur est revenu au formulaire, sa saisie conservee, et invite a ` +
          `reessayer ou a ecrire depuis la page Contact. Si ce motif revient, le formulaire est casse.`,
      );
      await replier(
        locale,
        debutBrut,
        {
          [CHAMPS.debut]:
            "Nous n'avons pas pu enregistrer ce rendez-vous. Réessayez, ou écrivez-nous depuis la page Contact.",
        },
        validation.valeurs,
        choix,
        params,
      );
      break;

    default:
      // 🔑 CONTRÔLE D'EXHAUSTIVITÉ. Il ne sert à rien à l'exécution — il sert à
      // la COMPILATION : le jour où `reserverCreneau` gagne une raison de plus,
      // cette ligne refuse de compiler tant que le cas n'est pas traité ici.
      //
      // ⚠️ Ce garde-fou manquait il y a dix minutes, et le défaut s'est produit
      // aussitôt : `portee_manquante` a été ajoutée au type, le `switch` ne la
      // traitait pas, et le typage n'a rien dit. L'action se terminait alors
      // SANS redirection — le visiteur voyait la page se recharger, sans
      // explication et sans réservation.
      raisonNonTraitee(r);
  }
}

/**
 * Refuse à la compilation toute raison d'échec qu'on aurait oublié de traiter.
 *
 * Le paramètre est typé `never` : si une seule branche du `switch` manque,
 * TypeScript y voit passer une valeur réelle et rompt la compilation, avec le
 * nom de la raison oubliée dans son message.
 */
function raisonNonTraitee(r: never): never {
  throw new Error(`Raison de reservation non traitee : ${JSON.stringify(r)}`);
}
