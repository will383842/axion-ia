"use client"; // use-client: validation à la soumission, états d'envoi, Turnstile, lecture de ?depuis= / ?type= / ?formation= après le montage

import * as React from "react";
import { useSyncExternalStore } from "react";
import Link from "next/link";

import { submitUnifiedContactAction } from "@/features/unified-contact/actions";
import { HoneypotField } from "@/components/forms/HoneypotField";
import { useTurnstileToken } from "@/components/forms/TurnstileWidget";
import { isStaleServerActionError } from "@/lib/forms/form-errors";
import { SOURCE_CONTACT_DEFAUT, sourceContactDepuis } from "@/lib/equipe/source-contact";
import { telephoneEstLisible } from "@/lib/telephone";
import {
  TYPE_GROUPS,
  UNIFIED_CONTACT_TYPES,
  type UnifiedContactType,
} from "@/lib/schemas/unified-contact-schema";

/**
 * Formulaire de « Nous écrire » v2027 (maquette 30-contact-recherche) : TROIS champs (nom, e-mail, message), le
 * téléphone, l'entreprise et la case de rappel repliés et facultatifs.
 *
 * Même contrat serveur que le formulaire complet : la MÊME Server Action (`submitUnifiedContactAction`), la même
 * ligne en base (aucune migration), les mêmes garde-fous (leurre `website`, limite de fréquence, Turnstile en
 * soft-fail). Il se déclare par `forme=court` ; le serveur lit alors `nom` (un seul champ) et rend facultatifs
 * l'objet de la demande, la ville et le téléphone. Rien n'est perdu : `?depuis=` (rattachement à la page d'un
 * collaborateur), `?type=` et `?formation=` (message prérempli par les fiches formation) sont toujours lus.
 *
 * Objet de la demande (menu facultatif) : `?type=` en est la valeur de départ ; un choix fait à la main
 * l'emporte. Sans choix, ou tant que la personne n'a rien changé, l'adresse (`?type=`, `?subType=`) part telle quelle.
 * « Un projet » garde le type et le sous-type d'une adresse de projet ; revenir à l'option vide retire l'objet présélectionné.
 *
 * Le consentement n'a plus de case : une mention sous le bouton renvoie à la politique de confidentialité, et
 * l'envoi porte `consent=true` (le serveur l'exige toujours).
 */

type Etat = "repos" | "erreur" | "envoi" | "envoye";

const sansAbonnement = () => () => {};
function lireSource(): string {
  try {
    return sourceContactDepuis(new URLSearchParams(window.location.search).get("depuis"));
  } catch {
    return SOURCE_CONTACT_DEFAUT;
  }
}

const MIN_MESSAGE = 20;
const EMAIL_VALIDE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

const MSG = {
  nom: "Indiquez votre nom, au moins 2 lettres.",
  email: "Indiquez une adresse e-mail valide.",
  message: `Écrivez au moins ${MIN_MESSAGE} caractères pour que nous puissions répondre.`,
  telephone: "Indiquez un numéro lisible, par exemple 06 12 34 56 78.",
  telephoneRappel: "Indiquez votre téléphone pour être rappelé(e).",
  serveur: "Une erreur est survenue. Réessayez ou écrivez à contact@axion-ia.com.",
  expire:
    "Cette page a expiré suite à une mise à jour du site. Rechargez la page puis renvoyez votre message.",
} as const;

type Champ = "nom" | "email" | "message" | "telephone";
const IDENTIFIANTS: Record<Champ, string> = {
  nom: "f-nom",
  email: "f-mail",
  message: "f-msg",
  telephone: "f-tel",
};
const LIBELLES: Record<Champ, string> = {
  nom: "votre nom",
  email: "votre e-mail",
  message: "votre message",
  telephone: "votre téléphone",
};

/** Choix du menu « Votre demande concerne… » : uniquement des valeurs de `type` déjà connues du serveur. */
const OBJETS: ReadonlyArray<{
  valeur: string;
  libelle: string;
  type: UnifiedContactType;
  subType?: string;
}> = [
  {
    valeur: "projet",
    libelle: "Un projet pour mon organisation",
    type: "autre",
    subType: "client",
  },
  { valeur: "presse", libelle: "La presse", type: "presse" },
  { valeur: "emploi", libelle: "Un emploi ou une mission", type: "recrutement" },
  { valeur: "partenariat", libelle: "Un partenariat", type: "partenariat" },
  { valeur: "autre", libelle: "Autre chose", type: "autre" },
];

/** Choix du menu qui correspond à l'adresse ; « » quand `?type=` est absent ou hors menu. */
function objetDeLAdresse(sp: URLSearchParams): string {
  const type = sp.get("type");
  const subType = sp.get("subType");
  if (type === "autre" && subType === "client") return "projet";
  return OBJETS.find((o) => o.type === type && !o.subType)?.valeur ?? "";
}

function IconeErreur() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <circle cx="12" cy="12" r="9.5" fill="none" stroke="currentColor" strokeWidth="2" />
      <path
        d="M12 7v6M12 16.5h.01"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
        fill="none"
      />
    </svg>
  );
}

// Motif gardé dans une constante : SWC remplace `/\p{…}/u`, et même `new RegExp("\\p{…}")`,
// par la table Unicode complète (10 ko bruts dans la page). Verrou :
// tests/unit/perf/regexp-unicode-hors-client.spec.ts
const MOTIF_LETTRE = "\\p{L}";

function valider(fd: FormData): Partial<Record<Champ, string>> {
  const erreurs: Partial<Record<Champ, string>> = {};
  const nom = String(fd.get("nom") ?? "").trim();
  if (nom.length < 2 || !new RegExp(MOTIF_LETTRE, "u").test(nom)) erreurs.nom = MSG.nom;
  if (!EMAIL_VALIDE.test(String(fd.get("email") ?? "").trim())) erreurs.email = MSG.email;
  if (String(fd.get("message") ?? "").trim().length < MIN_MESSAGE) erreurs.message = MSG.message;
  const tel = String(fd.get("telephone") ?? "").trim();
  if (tel !== "" && !telephoneEstLisible(tel)) erreurs.telephone = MSG.telephone;
  else if (tel === "" && fd.get("rappel")) erreurs.telephone = MSG.telephoneRappel;
  return erreurs;
}

export function FormulaireContactCourt() {
  const source = useSyncExternalStore(sansAbonnement, lireSource, () => SOURCE_CONTACT_DEFAUT);
  const [etat, setEtat] = React.useState<Etat>("repos");
  const [erreurs, setErreurs] = React.useState<Partial<Record<Champ, string>>>({});
  const [erreurServeur, setErreurServeur] = React.useState<string | null>(null);
  const [reference, setReference] = React.useState<string | null>(null);
  const [detailsOuverts, setDetailsOuverts] = React.useState(false);
  const messageRef = React.useRef<HTMLTextAreaElement>(null);
  const objetRef = React.useRef<HTMLSelectElement>(null);
  const resumeRef = React.useRef<HTMLDivElement>(null);
  const [refus, setRefus] = React.useState(0);
  const recuRef = React.useRef<HTMLHeadingElement>(null);

  const {
    token: turnstileToken,
    widget: turnstileWidget,
    reset: resetTurnstile,
  } = useTurnstileToken("unified-contact");

  // Lien profond `?formation=` (fiches formation) : message prérempli APRÈS le montage (la page reste statique).
  React.useEffect(() => {
    const formation = new URLSearchParams(window.location.search).get("formation");
    if (formation && formation.length <= 120 && messageRef.current && !messageRef.current.value) {
      messageRef.current.value = `Bonjour, je souhaite des renseignements sur la formation « ${formation} ».`;
    }
  }, []);

  // Lien profond `?type=` : valeur de départ du menu, sans écraser un choix déjà fait.
  React.useEffect(() => {
    const depart = objetDeLAdresse(new URLSearchParams(window.location.search));
    if (depart && objetRef.current && !objetRef.current.value) objetRef.current.value = depart;
  }, []);

  React.useEffect(() => {
    if (etat === "erreur") resumeRef.current?.focus();
    if (etat === "envoye") recuRef.current?.focus();
    // `refus` : chaque envoi refusé redonne le focus au résumé, même quand l'état reste « erreur ».
  }, [etat, refus]);

  async function envoyer(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (etat === "envoi") return;
    const formulaire = e.currentTarget;
    // `new FormData(formulaire)` emporte aussi le leurre `website` (aucun report à la main nécessaire).
    const fd = new FormData(formulaire);
    const trouvees = valider(fd);
    setErreurs(trouvees);
    setErreurServeur(null);
    if (Object.keys(trouvees).length > 0) {
      // Le téléphone vit dans un bloc replié : on l'ouvre pour que son erreur soit visible.
      if (trouvees.telephone) setDetailsOuverts(true);
      setEtat("erreur");
      setRefus((n) => n + 1);
      return;
    }
    setEtat("envoi");
    try {
      fd.set("nom", String(fd.get("nom")).trim());
      fd.set("email", String(fd.get("email")).trim());
      fd.set("message", String(fd.get("message")).trim());
      fd.set("forme", "court");
      fd.set("locale", "fr");
      fd.set("source", source);
      fd.set("consent", "true");
      // Objet de la demande : liens profonds (`?type=`, `?subType=`) lus à l'envoi, puis le choix fait à la main.
      const sp = new URLSearchParams(window.location.search);
      const typeDemande = sp.get("type") ?? "";
      const sousTypeDemande = sp.get("subType") ?? "";
      let type = (UNIFIED_CONTACT_TYPES as readonly string[]).includes(typeDemande)
        ? typeDemande
        : "";
      let subType = sousTypeDemande.length <= 80 ? sousTypeDemande : "";
      // Un choix différent de la valeur de départ est un choix fait à la main.
      const choix = OBJETS.find((o) => o.valeur === objetRef.current?.value);
      const depart = objetDeLAdresse(sp);
      if (!choix && depart) {
        // Retour à l'option vide : envoi comme sans paramètre.
        type = "";
        subType = "";
      } else if (choix && choix.valeur !== depart) {
        const projet = choix.valeur === "projet";
        if (projet && (TYPE_GROUPS.projet as readonly string[]).includes(typeDemande)) {
          // L'adresse précise déjà le projet : type et sous-type sont gardés.
        } else if (projet && typeDemande && !type && subType) {
          type = choix.type; // type d'adresse inconnu : le sous-type est gardé
        } else {
          type = choix.type;
          subType = choix.subType ?? "";
        }
      }
      if (type) fd.set("type", type);
      if (subType) fd.set("subType", subType);
      // Zéro friction : on n'empêche pas l'envoi sans jeton Turnstile (le serveur soft-fail ; leurre et limite
      // de fréquence protègent).
      if (turnstileToken) fd.set("cf-turnstile-response", turnstileToken);
      const resultat = await submitUnifiedContactAction({ ok: false, error: "" }, fd);
      if (!resultat.ok) {
        resetTurnstile();
        const champ = resultat.champ;
        if (champ) {
          // Le refus désigne le champ fautif : message sur le champ, résumé avec lien vers lui.
          setErreurs({ [champ]: resultat.error || MSG[champ] });
          if (champ === "telephone") setDetailsOuverts(true);
        } else {
          setErreurServeur(resultat.error || MSG.serveur);
        }
        setEtat("erreur");
        setRefus((n) => n + 1);
        return;
      }
      setReference(resultat.submissionId || null);
      setEtat("envoye");
    } catch (err) {
      resetTurnstile();
      setErreurServeur(isStaleServerActionError(err) ? MSG.expire : MSG.serveur);
      setEtat("erreur");
    }
  }

  const champsEnFaute = (Object.keys(erreurs) as Champ[]).filter((c) => erreurs[c]);
  const enErreur = etat === "erreur";

  return (
    <div className="cr-form" data-etat={etat}>
      {etat !== "envoye" ? (
        <form
          onSubmit={envoyer}
          noValidate
          aria-label="Formulaire de contact Axion-IA.com"
          aria-busy={etat === "envoi"}
          data-forme="court"
        >
          <p className="cr-req">
            <span className="cr-ast" aria-hidden="true">
              *
            </span>{" "}
            obligatoire
          </p>
          <div ref={resumeRef} className="cr-errsum" id="errsum" tabIndex={-1} role="alert">
            {enErreur && champsEnFaute.length > 0 ? (
              <>
                {champsEnFaute.length} champ{champsEnFaute.length > 1 ? "s" : ""} à corriger :{" "}
                {champsEnFaute.map((c, i) => (
                  <React.Fragment key={c}>
                    {i > 0 ? <span aria-hidden="true">, </span> : null}
                    <a href={`#${IDENTIFIANTS[c]}`}>{LIBELLES[c]}</a>
                  </React.Fragment>
                ))}
                .
              </>
            ) : null}
            {enErreur && erreurServeur ? erreurServeur : null}
          </div>

          <div className="cr-champ">
            <label htmlFor="f-nom">
              Votre nom{" "}
              <span className="cr-ast" aria-hidden="true">
                *
              </span>
            </label>
            <input
              id="f-nom"
              name="nom"
              type="text"
              maxLength={80}
              autoComplete="name"
              required
              aria-required="true"
              placeholder="Prénom et nom"
              aria-invalid={erreurs.nom ? true : undefined}
              aria-describedby={erreurs.nom ? "e-nom" : undefined}
            />
            {erreurs.nom ? (
              <p className="cr-err" id="e-nom">
                <IconeErreur />
                {erreurs.nom}
              </p>
            ) : null}
          </div>
          <div className="cr-champ">
            <label htmlFor="f-mail">
              Votre e-mail{" "}
              <span className="cr-ast" aria-hidden="true">
                *
              </span>
            </label>
            <input
              id="f-mail"
              name="email"
              type="email"
              inputMode="email"
              autoComplete="email"
              required
              aria-required="true"
              placeholder="vous@entreprise.fr"
              aria-invalid={erreurs.email ? true : undefined}
              aria-describedby={erreurs.email ? "e-mail" : undefined}
            />
            {erreurs.email ? (
              <p className="cr-err" id="e-mail">
                <IconeErreur />
                {erreurs.email}
              </p>
            ) : null}
          </div>
          <div className="cr-champ">
            <label htmlFor="f-objet">Votre demande concerne… (facultatif)</label>
            <select id="f-objet" ref={objetRef} defaultValue="">
              <option value="">Choisissez si vous le souhaitez</option>
              {OBJETS.map((o) => (
                <option key={o.valeur} value={o.valeur}>
                  {o.libelle}
                </option>
              ))}
            </select>
          </div>
          <div className="cr-champ">
            <label htmlFor="f-msg">
              Votre message{" "}
              <span className="cr-ast" aria-hidden="true">
                *
              </span>
            </label>
            <textarea
              id="f-msg"
              ref={messageRef}
              name="message"
              rows={4}
              required
              aria-required="true"
              maxLength={2000}
              placeholder="Dites-nous ce qui vous occupe."
              aria-invalid={erreurs.message ? true : undefined}
              aria-describedby={erreurs.message ? "e-msg" : undefined}
            />
            {erreurs.message ? (
              <p className="cr-err" id="e-msg">
                <IconeErreur />
                {erreurs.message}
              </p>
            ) : null}
          </div>

          <details
            className="cr-opt"
            open={detailsOuverts}
            onToggle={(e) => setDetailsOuverts(e.currentTarget.open)}
          >
            <summary>
              Ajouter un téléphone ou une entreprise <span className="cr-sr-tel">(facultatif)</span>
            </summary>
            <div>
              <div className="cr-champ">
                <label htmlFor="f-tel">Téléphone</label>
                <input
                  id="f-tel"
                  name="telephone"
                  type="tel"
                  inputMode="tel"
                  autoComplete="tel"
                  placeholder="06 00 00 00 00"
                  aria-invalid={erreurs.telephone ? true : undefined}
                  aria-describedby={erreurs.telephone ? "e-tel" : undefined}
                />
                {erreurs.telephone ? (
                  <p className="cr-err" id="e-tel">
                    <IconeErreur />
                    {erreurs.telephone}
                  </p>
                ) : null}
              </div>
              <div className="cr-champ">
                <label htmlFor="f-ent">Entreprise ou organisation</label>
                <input id="f-ent" name="companyName" type="text" autoComplete="organization" />
              </div>
              <label className="cr-cb">
                <input type="checkbox" name="rappel" value="oui" /> Je préfère être rappelé(e)
              </label>
            </div>
          </details>

          <HoneypotField />
          <p className="cr-sr" role="status" id="etat-envoi">
            {etat === "envoi" ? "Envoi en cours…" : ""}
          </p>
          <button className="cr-envoi" type="submit" disabled={etat === "envoi"}>
            <span>{etat === "envoi" ? "Envoi en cours…" : "Envoyer ma demande"}</span>
            {etat === "envoi" ? (
              <span className="cr-spin" aria-hidden="true" />
            ) : (
              <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
                <path
                  d="M5 12h14M13 6l6 6-6 6"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.4"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            )}
          </button>
          {turnstileWidget}
          <p className="cr-note">
            Vos coordonnées servent uniquement à vous répondre. Rien à payer en ligne.{" "}
            <Link href="/fr/politique-confidentialite" prefetch={false}>
              Politique de confidentialité
            </Link>
          </p>
        </form>
      ) : (
        <div className="cr-fok" role="status">
          <span className="cr-coche" aria-hidden="true">
            <svg viewBox="0 0 24 24" focusable="false">
              <path
                d="M5 12.5l4.5 4.5L19 7.5"
                fill="none"
                stroke="currentColor"
                strokeWidth="3"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </span>
          <h2 className="cr-fok-t" tabIndex={-1} id="t-recu" ref={recuRef}>
            Merci, votre demande est bien arrivée.
          </h2>
          <p className="cr-fok-s">
            Un spécialiste de l’équipe Axion-IA.com vous répond par e-mail.
          </p>
          {reference ? (
            <p className="cr-fok-ref">
              Référence : <span>{reference}</span>
            </p>
          ) : null}
          <Link className="cr-lien-bas" href="/fr/appel" prefetch={false}>
            Envie d’en parler ? Réserver un appel
          </Link>
          <Link className="cr-lien-bas" href="/fr" prefetch={false}>
            Retour à l’accueil
          </Link>
        </div>
      )}
    </div>
  );
}
