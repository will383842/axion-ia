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
import type { CSSProperties, ReactNode } from "react";

import { CHAMPS, ENTREPRISE_MAX, SITE_WEB_MAX } from "@/server/calendly/formulaire-reservation";
import type { Erreurs, ProfilReservation, Valeurs } from "@/server/calendly/formulaire-reservation";
import { UN_MOT_MAX } from "@/server/calendly/formulaire-reservation";
import {
  estQuestionSiteWeb,
  remplaceeParLeChampEntreprise,
  type QuestionEventType,
} from "@/server/calendly/questions";
import { MAX_INVITES, type FormatDemande } from "@/server/calendly/reservation";

import { Ico } from "./composants";
import { AIGUILLE, FORMULAIRE, PORTES, PRIVE, PROFILS, type Porte } from "./contenu-2027";
import { ID_RECAP_RDV, ID_REFUS_RDV } from "@/components/booking/ids-refus";

const FORMATS: Readonly<Record<FormatDemande, { titre: string; picto: string }>> = {
  visio: { titre: "Visio", picto: "i-visio" },
  telephone: { titre: "Téléphone", picto: "i-tel" },
  sur_place: { titre: "Sur place", picto: "i-bat" },
};

/** Picto d'un choix de réponse (maquette : « Votre besoin » en quatre choix cliquables). */
function pictoDuChoix(choix: string): string {
  const c = choix.toLowerCase();
  if (c.includes("former") || c.includes("équipe")) return "i-equipe";
  if (c.includes("temps")) return "i-sablier";
  if (c.includes("outil")) return "i-outil";
  if (c.includes("sais pas")) return "i-question";
  return "i-bulle";
}

/** Liste déroulante d'une question facultative (on peut la laisser vide, un bouton radio ne se décoche pas) : habillage des autres champs. */
const STYLE_LISTE: CSSProperties = {
  width: "100%",
  padding: "14px 16px 14px 52px",
  border: "2px solid var(--line)",
  borderRadius: "18px",
  background: "var(--paper)",
  color: "var(--fg)",
  font: "500 1rem/1.4 var(--font)",
};

export interface PropsFormulaireRdv2027 {
  readonly debutIso: string;
  /** Rendez-vous public seulement ; un rendez-vous privé n'a pas de porte et n'en envoie pas. */
  readonly porte?: Porte;
  /** Rendez-vous public seulement : la réponse à « Vous êtes… ». `client` = champ caché, sinon la question. */
  readonly profil?: ProfilReservation | null | undefined;
  /**
   * Rendez-vous PRIVÉ : les champs de l'ancien formulaire, ni plus ni moins (questions facultatives, invités, case
   * d'accord ; ni entreprise, ni « un mot », ni porte), et le lien de secours que citent les messages de l'action.
   */
  readonly prive?: { readonly replidUrl: string };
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

export function Erreur({ id, message }: { id: string; message: string | undefined }): ReactNode {
  if (!message) return null;
  return (
    <p id={id} role="alert" className="msg">
      <Ico nom="i-alerte" />
      <span>{message}</span>
    </p>
  );
}

/** Un champ de la maquette : picto à gauche, coche verte quand la valeur est valable (CSS seul), erreur au-dessus. */
export function Champ({
  nom,
  label,
  picto,
  requis,
  erreur,
  aide,
  facultatif = false,
  large = false,
  children,
}: {
  nom: string;
  label: string;
  picto: string;
  requis: boolean;
  erreur?: string | undefined;
  aide?: string | undefined;
  facultatif?: boolean;
  large?: boolean;
  children: ReactNode;
}): ReactNode {
  return (
    <div className={["f", large ? "f-mot" : "", erreur ? "err" : ""].filter(Boolean).join(" ")}>
      <label htmlFor={nom}>
        {label}
        {facultatif ? <span className="fac"> (facultatif)</span> : null}
        {requis ? (
          <span className="rd-requis" aria-hidden="true">
            {" "}
            *
          </span>
        ) : null}
      </label>
      <Erreur id={`${nom}-erreur`} message={erreur} />
      <div className="ch">
        <Ico nom={picto} className="ic" />
        {children}
        {large ? null : (
          <span className="vi">
            <Ico nom="i-coche" />
          </span>
        )}
      </div>
      {aide ? (
        <p id={`${nom}-aide`} className={large ? "compteur compteur--aide" : "aide-t"}>
          {aide}
        </p>
      ) : null}
    </div>
  );
}

export function FormulaireRdv2027({
  debutIso,
  porte,
  profil,
  prive,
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
  // Après un refus, les pages de la réponse donnée ; sans réponse, la page de réservation.
  const repondu = PROFILS.find((p) => p.profil === profil);
  const liensDuRefus =
    repondu && repondu.profil !== "client"
      ? repondu.liens
      : [{ libelle: PORTES["rendez-vous"].h1Texte, href: `/${locale}/appel` }];
  const formatsOffres = formats.length > 0 ? formats : (["visio", "telephone"] as const);
  // Parcours public : les questions OBLIGATOIRES de l'événement sont posées, plus le site web facultatif. Le nom
  // de l'entreprise n'est jamais redemandé : le champ fixe le remplace, et le serveur le transmet à Calendly.
  // Rendez-vous privé : toutes sont posées, comme avant (la ville du Tour peut être facultative et préremplie).
  const questionsPosees = prive
    ? questions
    : questions.filter((q) => q.requise && !remplaceeParLeChampEntreprise(q));
  const siteWeb = prive
    ? undefined
    : questions.find((q) => !q.requise && q.type === "string" && estQuestionSiteWeb(q.libelle));

  // Un message sur ces adresses, ou une saisie conservée, ne reste jamais replié.
  const invitesOuverts = v(CHAMPS.invites).trim() !== "" || e(CHAMPS.invites) !== undefined;

  // Communs aux deux formulaires, à des places différentes.
  const champEmail = (
    <Champ
      nom={CHAMPS.email}
      label={FORMULAIRE.email}
      picto="i-mail"
      requis
      erreur={e(CHAMPS.email)}
    >
      <input
        id={CHAMPS.email}
        name={CHAMPS.email}
        type="email"
        inputMode="email"
        defaultValue={v(CHAMPS.email)}
        autoComplete="email"
        autoCapitalize="none"
        spellCheck={false}
        enterKeyHint="next"
        maxLength={254}
        placeholder="vous@entreprise.fr"
        required
        aria-invalid={e(CHAMPS.email) ? true : undefined}
        aria-describedby={decrit(CHAMPS.email)}
      />
    </Champ>
  );
  const champTelephone = (
    <Champ
      nom={CHAMPS.telephone}
      label={FORMULAIRE.telephone}
      picto="i-tel"
      requis
      erreur={e(CHAMPS.telephone)}
      aide={prive ? `${PRIVE.telephoneAide} ${FORMULAIRE.telephoneAide}` : FORMULAIRE.telephoneAide}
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
        placeholder="06 12 34 56 78"
        required
        aria-invalid={e(CHAMPS.telephone) ? true : undefined}
        aria-describedby={decrit(CHAMPS.telephone, true)}
      />
    </Champ>
  );

  // Pas de `noValidate`, et c'est voulu : le serveur ne rend `entreprise` obligatoire nulle part (contrat de la PR 3893 : champ
  // FACULTATIF pendant la transition), donc seul l'attribut `required` du navigateur applique la décision de Williams du
  // 16/12 (« entreprise obligatoire »). Tous les champs `required` sont visibles : aucune impasse.
  return (
    <form action={action} className="form">
      <input type="hidden" name={CHAMPS.debut} value={debutIso} />
      <input type="hidden" name={champLocale} value={locale} />
      {porte ? <input type="hidden" name={CHAMPS.porte} value={porte} /> : null}
      {Object.entries(champsCaches).map(([nom, valeur]) => (
        <input key={nom} type="hidden" name={nom} value={valeur} />
      ))}
      {/* Le serveur exige encore le champ `consent` (contrat inchangé). Le visiteur n'a plus de case : la phrase
          d'information ci-dessous la remplace (décision de Williams du 16/12, relecture du juriste avant bascule).
          Ce champ n'est ni mémorisé ni transmis : voir la PR. Un rendez-vous privé garde sa case, plus bas. */}
      {prive ? null : <input type="hidden" name={CHAMPS.consent} value="on" />}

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
        <div role="alert" className="bandeau e" id={ID_REFUS_RDV} tabIndex={-1}>
          <Ico nom="i-alerte" />
          <div>
            <p>
              <strong>{e(CHAMPS.debut)}</strong>
            </p>
            <div className="alt">
              <a href={retourAuCalendrier}>Choisir un autre créneau</a>
              <a href={`/${locale}/contact`}>Page Contact</a>
            </div>
          </div>
        </div>
      ) : null}

      {nbErreurs > 0 ? (
        <div role="alert" className="recapitulatif" id={ID_RECAP_RDV} data-focus tabIndex={-1}>
          <h2>
            {nbErreurs === 1
              ? "Un point à corriger avant d’envoyer."
              : `${nbErreurs} points à corriger avant d’envoyer.`}
          </h2>
          {abandonnes.length > 0 ? (
            <p>
              Une de vos réponses était trop volumineuse pour être conservée : elle est à ressaisir,
              le reste est intact.
            </p>
          ) : null}
        </div>
      ) : null}

      {prive ? null : profil === "client" ? (
        <input type="hidden" name={CHAMPS.profil} value={profil} />
      ) : (
        <fieldset className={e(CHAMPS.profil) ? "f err" : "f"} id={CHAMPS.profil}>
          <legend>
            {AIGUILLE.question}
            <span className="rd-requis" aria-hidden="true">
              {" "}
              *
            </span>
          </legend>
          {e(CHAMPS.profil) ? (
            <div role="alert" className="bandeau e">
              <Ico nom="i-alerte" />
              <div>
                <p id={`${CHAMPS.profil}-erreur`}>
                  <strong>{e(CHAMPS.profil)}</strong> {AIGUILLE.changer}
                </p>
                <div className="alt">
                  {liensDuRefus.map((l) => (
                    <a key={l.href} href={l.href}>
                      {l.libelle}
                    </a>
                  ))}
                </div>
              </div>
            </div>
          ) : null}
          <div className="choix c1">
            {PROFILS.map((p) => (
              <label key={p.profil} className="opt">
                <input
                  type="radio"
                  name={CHAMPS.profil}
                  value={p.profil}
                  defaultChecked={profil === p.profil}
                  required
                  aria-describedby={decrit(CHAMPS.profil)}
                />
                <span>
                  <Ico nom={p.picto} /> {p.libelle}
                </span>
              </label>
            ))}
          </div>
        </fieldset>
      )}

      {formatsOffres.length === 1 ? (
        <input type="hidden" name={CHAMPS.format} value={formatsOffres[0]} />
      ) : (
        <fieldset className={e(CHAMPS.format) ? "f err" : "f"} id="format">
          <legend>
            {FORMULAIRE.format}
            <span className="rd-requis" aria-hidden="true">
              {" "}
              *
            </span>
          </legend>
          <Erreur id={`${CHAMPS.format}-erreur`} message={e(CHAMPS.format)} />
          <div className="choix">
            {formatsOffres.map((f) => (
              <label key={f} className="opt">
                <input
                  type="radio"
                  name={CHAMPS.format}
                  value={f}
                  defaultChecked={v(CHAMPS.format) === f}
                  required
                  aria-describedby={e(CHAMPS.format) ? `${CHAMPS.format}-erreur` : undefined}
                />
                <span>
                  <Ico nom={FORMATS[f].picto} className="big" /> {FORMATS[f].titre}
                </span>
              </label>
            ))}
          </div>
        </fieldset>
      )}

      {questionsPosees.map((q) =>
        q.type === "single_select" && q.requise ? (
          <fieldset key={q.champ} className={e(q.champ) ? "f err" : "f"} id={q.champ}>
            <legend>
              {q.libelle}
              <span className="rd-requis" aria-hidden="true">
                {" "}
                *
              </span>
            </legend>
            <Erreur id={`${q.champ}-erreur`} message={e(q.champ)} />
            <div className="choix q4">
              {q.choix.map((c) => (
                <label key={c} className="opt">
                  <input
                    type="radio"
                    name={q.champ}
                    value={c}
                    defaultChecked={v(q.champ) === c}
                    required
                    aria-describedby={decrit(q.champ)}
                  />
                  <span>
                    <Ico nom={pictoDuChoix(c)} /> {c}
                  </span>
                </label>
              ))}
            </div>
          </fieldset>
        ) : (
          <Champ
            key={q.champ}
            nom={q.champ}
            label={q.libelle}
            picto={q.type === "phone_number" ? "i-tel" : "i-note"}
            requis={q.requise}
            facultatif={!q.requise}
            erreur={e(q.champ)}
            large={q.type === "text" || q.type === "single_select"}
          >
            {q.type === "single_select" ? (
              <select
                id={q.champ}
                name={q.champ}
                defaultValue={v(q.champ)}
                aria-invalid={e(q.champ) ? true : undefined}
                aria-describedby={decrit(q.champ)}
                style={STYLE_LISTE}
              >
                <option value="">{PRIVE.choisir}</option>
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
                required={q.requise}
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
                maxLength={estQuestionSiteWeb(q.libelle) ? SITE_WEB_MAX : 2_000}
                placeholder=" "
                required={q.requise}
                aria-invalid={e(q.champ) ? true : undefined}
                aria-describedby={decrit(q.champ)}
              />
            )}
          </Champ>
        ),
      )}

      <div className="lg2">
        <Champ nom={CHAMPS.nom} label={FORMULAIRE.nom} picto="i-pers" requis erreur={e(CHAMPS.nom)}>
          <input
            id={CHAMPS.nom}
            name={CHAMPS.nom}
            type="text"
            defaultValue={v(CHAMPS.nom)}
            autoComplete="name"
            autoCapitalize="words"
            enterKeyHint="next"
            maxLength={80}
            placeholder=" "
            required
            aria-invalid={e(CHAMPS.nom) ? true : undefined}
            aria-describedby={decrit(CHAMPS.nom)}
          />
        </Champ>
        {prive ? (
          champEmail
        ) : (
          <Champ
            nom={CHAMPS.entreprise}
            label={FORMULAIRE.entreprise}
            picto="i-entreprise"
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
              maxLength={ENTREPRISE_MAX}
              placeholder=" "
              required
              aria-invalid={e(CHAMPS.entreprise) ? true : undefined}
              aria-describedby={decrit(CHAMPS.entreprise)}
            />
          </Champ>
        )}
      </div>
      {siteWeb ? (
        <Champ
          nom={siteWeb.champ}
          label={siteWeb.libelle.replace(/\s*\(facultatif\)/i, "")}
          picto="i-note"
          requis={false}
          facultatif
          erreur={e(siteWeb.champ)}
        >
          <input
            id={siteWeb.champ}
            name={siteWeb.champ}
            type="text"
            inputMode="url"
            defaultValue={v(siteWeb.champ)}
            autoComplete="url"
            autoCapitalize="none"
            spellCheck={false}
            maxLength={SITE_WEB_MAX}
            placeholder=" "
            aria-invalid={e(siteWeb.champ) ? true : undefined}
            aria-describedby={decrit(siteWeb.champ)}
          />
        </Champ>
      ) : null}
      <div className="lg2">
        {prive ? null : champEmail}
        {champTelephone}
      </div>

      {prive ? (
        <>
          <details className="suivants" open={invitesOuverts} style={{ marginTop: 0 }}>
            <summary className="plus">
              {PRIVE.invites} <Ico nom="i-fl" />
            </summary>
            <Champ
              nom={CHAMPS.invites}
              label="Adresses e-mail"
              picto="i-mail"
              requis={false}
              facultatif
              large
              erreur={e(CHAMPS.invites)}
              aide={`Une adresse par ligne, ou séparées par des virgules. ${MAX_INVITES} au maximum. Ils recevront la même invitation que vous.`}
            >
              <textarea
                id={CHAMPS.invites}
                name={CHAMPS.invites}
                defaultValue={v(CHAMPS.invites)}
                rows={2}
                inputMode="email"
                autoComplete="off"
                aria-invalid={e(CHAMPS.invites) ? true : undefined}
                aria-describedby={decrit(CHAMPS.invites, true)}
              />
            </Champ>
          </details>
          <div className={e(CHAMPS.consent) ? "f err" : "f"}>
            <Erreur id={`${CHAMPS.consent}-erreur`} message={e(CHAMPS.consent)} />
            <label
              htmlFor={CHAMPS.consent}
              style={{ display: "flex", gap: "12px", alignItems: "flex-start", fontWeight: 500 }}
            >
              <input
                type="checkbox"
                id={CHAMPS.consent}
                name={CHAMPS.consent}
                defaultChecked={v(CHAMPS.consent) === "on"}
                required
                aria-invalid={e(CHAMPS.consent) ? true : undefined}
                aria-describedby={decrit(CHAMPS.consent)}
                style={{
                  flex: "none",
                  width: "24px",
                  height: "24px",
                  margin: 0,
                  accentColor: "var(--color-terracotta)",
                }}
              />
              <span>{PRIVE.accord}</span>
            </label>
          </div>
        </>
      ) : (
        <Champ
          nom={CHAMPS.unMot}
          label={FORMULAIRE.unMot.replace(" (facultatif)", "")}
          picto="i-note"
          requis={false}
          facultatif
          large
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
      )}

      <button type="submit" className="btn-p bloc">
        {FORMULAIRE.envoi} <Ico nom="i-fl" />
      </button>
      <p className="info">
        <Ico nom="i-cadenas" className="cad" />
        <span>
          {prive ? null : <span className="i-l">{FORMULAIRE.information} </span>}
          <a href={FORMULAIRE.confidentialite.href}>{FORMULAIRE.confidentialite.libelle}</a>
        </span>
      </p>
      {prive ? (
        <p className="info sec">
          <span>
            {PRIVE.secours.question}{" "}
            <a href={prive.replidUrl} target="_blank" rel="noopener noreferrer">
              {PRIVE.secours.lien}
            </a>
          </span>
        </p>
      ) : null}
    </form>
  );
}
