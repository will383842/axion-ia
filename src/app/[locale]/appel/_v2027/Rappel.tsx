/**
 * « Aucun horaire ne vous convient ? On vous rappelle. » (texte de Williams, 29/12/2026). Composants SERVEUR, HTML
 * natif : aucun JavaScript, et RIEN de propre au visiteur sur `/appel` (la page peut être servie en copie) ; les
 * erreurs et la saisie reviennent sur `/appel/rappel`.
 */
import type { ReactNode } from "react";

import {
  CHAMPS_RAPPEL,
  ENTREPRISE_MAX,
  GENERAL_RAPPEL,
  LEURRE_RAPPEL,
  LOCALE_RAPPEL,
  MOMENTS,
  NOM_MAX,
  TELEPHONE_MAX,
  type Textes,
} from "@/lib/appel/rappel";
import { CadrePage2027 } from "@/components/pages-2027/socle/CadrePage2027";
import { FeuillePage2027 } from "@/components/pages-2027/socle/FeuillePages2027";

import { Ico, Sprite, TitreRdv } from "./composants";
import { FORMULAIRE, RAPPEL } from "./contenu-2027";
import { Champ, Erreur } from "./FormulaireRdv2027";

export type ActionRappel = (fd: FormData) => Promise<void>;

export function FormulaireRappel2027({
  action,
  locale,
  erreurs = {},
  valeurs = {},
}: {
  action: ActionRappel;
  locale: string;
  erreurs?: Textes;
  valeurs?: Textes;
}): ReactNode {
  const { nom, entreprise, telephone, moment } = CHAMPS_RAPPEL;
  const attributs = (n: string) => ({
    id: n,
    name: n,
    defaultValue: valeurs[n] ?? "",
    required: true,
    "aria-invalid": erreurs[n] ? true : undefined,
    "aria-describedby": erreurs[n] ? `${n}-erreur` : undefined,
  });
  const liste = Object.entries(erreurs);
  return (
    <form action={action} className="form">
      {liste.length > 0 ? (
        <div role="alert" className="recapitulatif" data-focus tabIndex={-1}>
          <h2>{RAPPEL.aCorriger}</h2>
          <ul>
            {liste.map(([champ, message]) => (
              <li key={champ}>
                {champ === GENERAL_RAPPEL ? message : <a href={`#${champ}`}>{message}</a>}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      <input type="hidden" name={LOCALE_RAPPEL} value={locale} />
      <div aria-hidden="true" className="rd-leurre">
        <label htmlFor={LEURRE_RAPPEL}>Ne remplissez pas ce champ</label>
        <input
          id={LEURRE_RAPPEL}
          name={LEURRE_RAPPEL}
          type="text"
          tabIndex={-1}
          autoComplete="off"
          defaultValue=""
          readOnly
          data-lpignore="true"
          data-1p-ignore
          data-bwignore="true"
          data-form-type="other"
        />
      </div>
      <div className="lg2">
        <Champ nom={nom} label={RAPPEL.nom} picto="i-pers" requis erreur={erreurs[nom]}>
          <input
            {...attributs(nom)}
            type="text"
            autoComplete="name"
            autoCapitalize="words"
            maxLength={NOM_MAX}
            placeholder=" "
          />
        </Champ>
        <Champ
          nom={entreprise}
          label={RAPPEL.entreprise}
          picto="i-entreprise"
          requis
          erreur={erreurs[entreprise]}
        >
          <input
            {...attributs(entreprise)}
            type="text"
            autoComplete="organization"
            maxLength={ENTREPRISE_MAX}
            placeholder=" "
          />
        </Champ>
      </div>
      <Champ
        nom={telephone}
        label={RAPPEL.telephone}
        picto="i-tel"
        requis
        aide={RAPPEL.telephoneAide}
        erreur={erreurs[telephone]}
      >
        <input
          {...attributs(telephone)}
          aria-describedby={
            erreurs[telephone] ? `${telephone}-erreur ${telephone}-aide` : `${telephone}-aide`
          }
          type="tel"
          inputMode="tel"
          autoComplete="tel"
          maxLength={TELEPHONE_MAX}
          placeholder="06 39 98 12 34"
        />
      </Champ>
      <fieldset
        className={erreurs[moment] ? "f err" : "f"}
        aria-describedby={erreurs[moment] ? `${moment}-erreur` : undefined}
      >
        <legend>
          {RAPPEL.moment}
          <span className="rd-requis" aria-hidden="true">
            {" "}
            *
          </span>
        </legend>
        <Erreur id={`${moment}-erreur`} message={erreurs[moment]} />
        <div className="choix c3">
          {MOMENTS.map((m, i) => (
            <label key={m.valeur} className="opt">
              <input
                // Le premier porte la cible du lien d'erreur : un <fieldset> ne reçoit pas le focus.
                id={i === 0 ? moment : `${moment}-${m.valeur}`}
                aria-describedby={erreurs[moment] ? `${moment}-erreur` : undefined}
                type="radio"
                name={moment}
                value={m.valeur}
                defaultChecked={valeurs[moment] === m.valeur}
                required
              />
              <span>{m.libelle}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <button type="submit" className="btn-p bloc">
        {RAPPEL.envoi} <Ico nom="i-fl" />
      </button>
      <p className="info">
        <Ico nom="i-cadenas" className="cad" />
        <span>
          {RAPPEL.information}{" "}
          <a href={FORMULAIRE.confidentialite.href}>{FORMULAIRE.confidentialite.libelle}</a>
        </span>
      </p>
    </form>
  );
}

/** Sous les créneaux : une ligne qui s'ouvre ; la réservation directe reste devant. */
export function RappelReplie({ action, locale }: { action: ActionRappel; locale: string }) {
  return (
    <details className="suivants rappel" id="rappel">
      <summary className="plus">
        {RAPPEL.invite} <Ico nom="i-fl" />
      </summary>
      <FormulaireRappel2027 action={action} locale={locale} />
    </details>
  );
}

/** Aucun créneau à montrer : le formulaire tout de suite, à la place de « Nous écrire ». */
export function RappelDirect({ action, locale }: { action: ActionRappel; locale: string }) {
  return (
    <div id="rappel">
      <p>{RAPPEL.sansCreneau}</p>
      <FormulaireRappel2027 action={action} locale={locale} />
    </div>
  );
}

/** `/appel/rappel` : le formulaire à corriger, ou la demande enregistrée. */
export function CorpsRappel2027({
  action,
  locale,
  envoye,
  erreurs,
  valeurs,
}: {
  action: ActionRappel;
  locale: string;
  envoye: boolean;
  erreurs: Textes;
  valeurs: Textes;
}): ReactNode {
  return (
    <CadrePage2027 cle="appel">
      <FeuillePage2027 cle="appel" />
      <div className="rdm fond2">
        <Sprite />
        <div className="etape2">
          <div className="tete2">
            <div>
              <a className="retour" href={`/${locale}/appel#creneaux`}>
                <Ico nom="i-gauche" taille={20} /> {RAPPEL.retour}
              </a>
              <TitreRdv texte={envoye ? RAPPEL.h1Envoye : RAPPEL.h1} id="hero-heading" court />
              {envoye ? <p role="status">{RAPPEL.envoye}</p> : null}
            </div>
          </div>
          {envoye ? null : (
            <div className="formcarte">
              <FormulaireRappel2027
                action={action}
                locale={locale}
                erreurs={erreurs}
                valeurs={valeurs}
              />
            </div>
          )}
        </div>
      </div>
    </CadrePage2027>
  );
}
