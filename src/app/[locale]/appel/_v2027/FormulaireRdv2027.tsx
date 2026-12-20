/**
 * Écran 2 v2027 : le formulaire de coordonnées. Composant SERVEUR, aucun JavaScript, HTML natif.
 *
 * ⚠️ MÊME CONTRAT SERVEUR que l'ancien formulaire (`reserver/actions.ts` inchangée) : mêmes noms de champs (`CHAMPS`),
 * même leurre (`CHAMP_LEURRE`), même POST-redirect-GET. Les trois champs du contrat de la PR 3893 (`entreprise`, `un_mot`,
 * `porte`) sont FACULTATIFS côté serveur : le formulaire rend `entreprise` obligatoire (décision de Williams, 16/12) et
 * `un_mot` facultatif ; le serveur les valide et les STOCKE après la réservation (`server/calendly/demande-ecriture.ts`,
 * table `rendez_vous_demandes`, texte chiffré), puis la console les montre sur la fiche de l'appel.
 *
 * 🔒 Données personnelles : aucune valeur saisie n'est écrite dans l'URL ; le « mot » est refusé au-delà de 500
 * caractères, jamais tronqué ; une aide dit de n'y mettre aucune information sensible ; le lien vers la politique de
 * confidentialité est visible au moment de l'envoi.
 */
import type { ReactNode } from "react";

import { CHAMPS } from "@/server/calendly/formulaire-reservation";
import type { Erreurs, Valeurs } from "@/server/calendly/formulaire-reservation";
import { UN_MOT_MAX } from "@/server/calendly/formulaire-reservation";
import type { QuestionEventType } from "@/server/calendly/questions";
import type { FormatDemande } from "@/server/calendly/reservation";

import { FORMULAIRE, type Porte } from "./contenu-2027";

const FORMATS: Readonly<Record<FormatDemande, { titre: string; detail: string }>> = {
  visio: { titre: "Visio", detail: "Lien envoyé avec la confirmation" },
  telephone: { titre: "Téléphone", detail: "Nous vous appelons" },
  sur_place: { titre: "Sur place", detail: "L’adresse figure dans la confirmation" },
};

export interface PropsFormulaireRdv2027 {
  readonly debutIso: string;
  readonly porte: Porte;
  readonly questions: readonly QuestionEventType[];
  readonly formats: readonly FormatDemande[];
  readonly erreurs?: Erreurs;
  /** Champs trop volumineux pour le cookie de reprise : à ressaisir (dit au visiteur). */
  readonly abandonnes?: readonly string[];
  readonly valeurs?: Valeurs;
  readonly action: (fd: FormData) => Promise<void>;
  readonly locale: string;
  readonly champLocale: string;
  readonly champLeurre: string;
  readonly champsCaches?: Readonly<Record<string, string>>;
  readonly retourAuCalendrier: string;
}

function Erreur({ id, message }: { id: string; message: string | undefined }): ReactNode {
  if (!message) return null;
  return (
    <p id={id} role="alert" className="rd-erreur">
      {message}
    </p>
  );
}

function Champ({
  nom,
  label,
  requis,
  erreur,
  aide,
  children,
}: {
  nom: string;
  label: string;
  requis: boolean;
  erreur?: string | undefined;
  aide?: string | undefined;
  children: ReactNode;
}): ReactNode {
  return (
    <div className="rd-champ">
      <label htmlFor={nom}>
        {label}
        {requis ? (
          <span className="rd-requis" aria-hidden="true">
            {" "}
            *
          </span>
        ) : null}
      </label>
      <Erreur id={`${nom}-erreur`} message={erreur} />
      {children}
      {aide ? (
        <p id={`${nom}-aide`} className="rd-aide">
          {aide}
        </p>
      ) : null}
    </div>
  );
}

export function FormulaireRdv2027({
  debutIso,
  porte,
  questions,
  formats,
  erreurs = {},
  abandonnes = [],
  valeurs = {},
  action,
  locale,
  champLocale,
  champLeurre,
  champsCaches = {},
  retourAuCalendrier,
}: PropsFormulaireRdv2027): ReactNode {
  const v = (n: string): string => valeurs[n] ?? "";
  const e = (n: string): string | undefined => erreurs[n];
  const decrit = (n: string, aide = false): string | undefined => {
    const ids = [e(n) ? `${n}-erreur` : null, aide ? `${n}-aide` : null].filter(Boolean);
    return ids.length > 0 ? ids.join(" ") : undefined;
  };
  const nbErreurs = Object.keys(erreurs).length;
  const formatsOffres = formats.length > 0 ? formats : (["visio", "telephone"] as const);
  // Seules les questions OBLIGATOIRES de l'événement sont posées : une question facultative vide ne part pas
  // (le serveur l'ignore), et la maquette n'en montre aucune. Une question obligatoire est toujours rendue.
  const questionsPosees = questions.filter((q) => q.requise);

  // Pas de `noValidate`, et c'est voulu : le serveur ne rend `entreprise` obligatoire nulle part (contrat de la PR 3893 : champ
  // FACULTATIF pendant la transition), donc seul l'attribut `required` du navigateur applique la décision de Williams du
  // 16/12 (« entreprise obligatoire »). Tous les champs `required` sont visibles : aucune impasse.
  return (
    <form action={action} className="rd-form">
      <input type="hidden" name={CHAMPS.debut} value={debutIso} />
      <input type="hidden" name={champLocale} value={locale} />
      <input type="hidden" name={CHAMPS.porte} value={porte} />
      {Object.entries(champsCaches).map(([nom, valeur]) => (
        <input key={nom} type="hidden" name={nom} value={valeur} />
      ))}
      {/* Le serveur exige encore le champ `consent` (contrat inchangé). Le visiteur n'a plus de case : la phrase
          d'information ci-dessous la remplace (décision de Williams du 16/12, relecture du juriste avant bascule).
          Ce champ n'est ni mémorisé ni transmis : voir la PR. */}
      <input type="hidden" name={CHAMPS.consent} value="on" />

      <div aria-hidden="true" className="rd-leurre">
        <label htmlFor={champLeurre}>Ne remplissez pas ce champ</label>
        <input
          id={champLeurre}
          name={champLeurre}
          type="text"
          tabIndex={-1}
          autoComplete="off"
          defaultValue=""
        />
      </div>

      {e(CHAMPS.debut) ? (
        <div role="alert" className="rd-alerte">
          <p>
            <strong>{e(CHAMPS.debut)}</strong>
          </p>
          <a href={retourAuCalendrier}>Choisir un autre créneau</a>
        </div>
      ) : null}

      {nbErreurs > 0 ? (
        <div role="alert" className="rd-alerte" data-focus tabIndex={-1}>
          <p>
            <strong>
              {nbErreurs === 1
                ? "Un point à corriger avant d’envoyer."
                : `${nbErreurs} points à corriger avant d’envoyer.`}
            </strong>
          </p>
          <p>
            {abandonnes.length > 0
              ? "Une de vos réponses était trop volumineuse pour être conservée : elle est à ressaisir, le reste est intact."
              : "Ce que vous avez déjà saisi est conservé : rien n’est à retaper."}
          </p>
        </div>
      ) : null}

      {formatsOffres.length === 1 ? (
        <input type="hidden" name={CHAMPS.format} value={formatsOffres[0]} />
      ) : (
        <fieldset className="rd-format">
          <legend>
            {FORMULAIRE.format}
            <span className="rd-requis" aria-hidden="true">
              {" "}
              *
            </span>
          </legend>
          <Erreur id={`${CHAMPS.format}-erreur`} message={e(CHAMPS.format)} />
          <div className="rd-format-choix">
            {formatsOffres.map((f) => (
              <label key={f} className="rd-radio">
                <input
                  type="radio"
                  name={CHAMPS.format}
                  value={f}
                  defaultChecked={v(CHAMPS.format) === f}
                  required
                  aria-describedby={e(CHAMPS.format) ? `${CHAMPS.format}-erreur` : undefined}
                />
                <span>
                  <strong>{FORMATS[f].titre}</strong>
                  <small>{FORMATS[f].detail}</small>
                </span>
              </label>
            ))}
          </div>
        </fieldset>
      )}

      {questionsPosees.map((q) => (
        <Champ key={q.champ} nom={q.champ} label={q.libelle} requis erreur={e(q.champ)}>
          {q.type === "single_select" ? (
            <select
              id={q.champ}
              name={q.champ}
              defaultValue={v(q.champ)}
              required
              aria-invalid={e(q.champ) ? true : undefined}
              aria-describedby={decrit(q.champ)}
            >
              <option value="">Choisissez</option>
              {q.choix.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          ) : q.type === "text" ? (
            <textarea
              id={q.champ}
              name={q.champ}
              defaultValue={v(q.champ)}
              rows={3}
              maxLength={10_000}
              required
              aria-invalid={e(q.champ) ? true : undefined}
              aria-describedby={decrit(q.champ)}
            />
          ) : (
            <input
              id={q.champ}
              name={q.champ}
              type={q.type === "phone_number" ? "tel" : "text"}
              inputMode={q.type === "phone_number" ? "tel" : undefined}
              defaultValue={v(q.champ)}
              maxLength={2_000}
              required
              aria-invalid={e(q.champ) ? true : undefined}
              aria-describedby={decrit(q.champ)}
            />
          )}
        </Champ>
      ))}

      <div className="rd-grille">
        <Champ nom={CHAMPS.nom} label={FORMULAIRE.nom} requis erreur={e(CHAMPS.nom)}>
          <input
            id={CHAMPS.nom}
            name={CHAMPS.nom}
            type="text"
            defaultValue={v(CHAMPS.nom)}
            autoComplete="name"
            autoCapitalize="words"
            enterKeyHint="next"
            maxLength={80}
            required
            aria-invalid={e(CHAMPS.nom) ? true : undefined}
            aria-describedby={decrit(CHAMPS.nom)}
          />
        </Champ>
        <Champ
          nom={CHAMPS.entreprise}
          label={FORMULAIRE.entreprise}
          requis
          erreur={e(CHAMPS.entreprise)}
        >
          <input
            id={CHAMPS.entreprise}
            name={CHAMPS.entreprise}
            type="text"
            defaultValue={v(CHAMPS.entreprise)}
            autoComplete="organization"
            autoCapitalize="sentences"
            enterKeyHint="next"
            maxLength={120}
            required
            aria-invalid={e(CHAMPS.entreprise) ? true : undefined}
            aria-describedby={decrit(CHAMPS.entreprise)}
          />
        </Champ>
        <Champ nom={CHAMPS.email} label={FORMULAIRE.email} requis erreur={e(CHAMPS.email)}>
          <input
            id={CHAMPS.email}
            name={CHAMPS.email}
            type="email"
            inputMode="email"
            defaultValue={v(CHAMPS.email)}
            autoComplete="email"
            autoCapitalize="none"
            enterKeyHint="next"
            maxLength={254}
            required
            aria-invalid={e(CHAMPS.email) ? true : undefined}
            aria-describedby={decrit(CHAMPS.email)}
          />
        </Champ>
        <Champ
          nom={CHAMPS.telephone}
          label={FORMULAIRE.telephone}
          requis
          erreur={e(CHAMPS.telephone)}
          aide={FORMULAIRE.telephoneAide}
        >
          <input
            id={CHAMPS.telephone}
            name={CHAMPS.telephone}
            type="tel"
            inputMode="tel"
            defaultValue={v(CHAMPS.telephone)}
            autoComplete="tel"
            enterKeyHint="next"
            maxLength={33}
            required
            aria-invalid={e(CHAMPS.telephone) ? true : undefined}
            aria-describedby={decrit(CHAMPS.telephone, true)}
          />
        </Champ>
      </div>

      <Champ
        nom={CHAMPS.unMot}
        label={FORMULAIRE.unMot}
        requis={false}
        erreur={e(CHAMPS.unMot)}
        aide={FORMULAIRE.unMotAide}
      >
        <textarea
          id={CHAMPS.unMot}
          name={CHAMPS.unMot}
          defaultValue={v(CHAMPS.unMot)}
          rows={3}
          // Au-delà de 500 le SERVEUR refuse (jamais de coupe silencieuse) ; l'attribut n'est qu'un confort de saisie.
          maxLength={UN_MOT_MAX}
          placeholder={FORMULAIRE.unMotPlaceholder}
          autoComplete="off"
          aria-invalid={e(CHAMPS.unMot) ? true : undefined}
          aria-describedby={decrit(CHAMPS.unMot, true)}
        />
      </Champ>

      <button type="submit" className="rd-bouton rd-bouton--plein">
        {FORMULAIRE.envoi}
      </button>
      <p className="rd-information">
        {FORMULAIRE.information}{" "}
        <a href={FORMULAIRE.confidentialite.href}>{FORMULAIRE.confidentialite.libelle}</a>
      </p>
    </form>
  );
}
