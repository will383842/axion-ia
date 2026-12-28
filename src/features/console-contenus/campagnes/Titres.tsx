// Liste de titres d'une campagne « Journée IA » : composants serveur, aucun JavaScript propre hors
// `SubmitButton`. Rien n'est lancé ni payé par ces formulaires.

import { randomUUID } from "node:crypto";
import { SubmitButton } from "@/components/admin/content-gen/SubmitButton";
import type { VueTitres } from "./lancer-pure";
import { empreinteTitres } from "./titres-pure";
import type { EntreesNouvelle } from "./nouvelle-pure";
import { SUJETS_JOURNEE_IA } from "./sujets-journee-ia";
import { creerBrouillonTitres, enregistrerTitres } from "./titres-actions";
import "./titres.css";

const usd = (v: number): string => `${Number.isInteger(v) ? v : v.toFixed(2).replace(".", ",")} $`;

function Zone({ id, defaut }: { id: string; defaut: ReadonlyArray<string> }) {
  return (
    <div className="cc-nv-champ">
      <label htmlFor={id}>Sujets des articles, un titre par ligne</label>
      <textarea
        id={id}
        name="titres"
        rows={14}
        maxLength={20000}
        required
        className="cc-titres-zone"
        aria-describedby={`${id}-aide`}
        // Nouvelle zone à chaque nouveau contenu : la saisie rendue après un refus s'affiche.
        key={defaut.join("\n")}
        defaultValue={defaut.join("\n")}
      />
      <p id={`${id}-aide`} className="cc-camp-note">
        Ajoutez, retirez ou réécrivez les lignes. De 45 à 70 caractères par titre, 50 titres au
        plus. Le nombre de titres fixe le nombre d&apos;articles. Un titre déjà traité sur le site
        sera annulé sans dépense.
      </p>
    </div>
  );
}

/** Après « Voir le récapitulatif » : la liste proposée, à retoucher, puis un brouillon. */
export function TitresNouvelle({
  entrees,
  peutLancer,
  saisie,
}: {
  entrees: EntreesNouvelle;
  peutLancer: boolean;
  /** Titres tapés avant un refus. */
  saisie?: string | undefined;
}) {
  const proposes = SUJETS_JOURNEE_IA.slice(0, entrees.nombre);
  return (
    <section className="cc-nv-recap" aria-labelledby="titres-titre">
      <h2 id="titres-titre">Vos sujets</h2>
      <p>Rien n&apos;est payé à cette étape. Le coût s&apos;affiche avant le lancement.</p>
      {peutLancer ? (
        <form action={creerBrouillonTitres} className="cc-nv-form">
          <input type="hidden" name="theme" value={entrees.theme} />
          {entrees.familles.map((f) => (
            <input key={f} type="hidden" name="famille" value={f} />
          ))}
          <input type="hidden" name="nombre" value={entrees.nombre} />
          <input type="hidden" name="rythme" value={entrees.rythme} />
          <input type="hidden" name="debut" value={entrees.debut} />
          <input type="hidden" name="jeton" value={randomUUID()} />
          <Zone id="titres-nouveaux" defaut={saisie?.split("\n") ?? proposes} />
          {proposes.length < entrees.nombre ? (
            <p className="cc-camp-note">
              Vous avez demandé {entrees.nombre} articles et {proposes.length} sujets sont proposés
              : ajoutez des lignes, sinon la campagne aura {proposes.length} articles.
            </p>
          ) : null}
          <SubmitButton className="cc-btn cc-btn-p" pendingLabel="Enregistrement…">
            Enregistrer en brouillon
          </SubmitButton>
        </form>
      ) : (
        <p className="cc-camp-note">Votre rôle permet de lire, pas de préparer une campagne.</p>
      )}
    </section>
  );
}

/** Dans le bloc « Lancer » : la liste, ses problèmes ligne par ligne, le coût, la correction. */
export function TitresCampagne({
  vue,
  peutLancer,
  saisie,
  dansFormulaire = false,
}: {
  vue: VueTitres;
  peutLancer: boolean;
  saisie?: string | undefined;
  /** Le bloc est déjà dans le formulaire « Confirmer et lancer », qui porte `id` et l'empreinte. */
  dansFormulaire?: boolean;
}) {
  const n = vue.titres.length;
  const zone = saisie?.split("\n") ?? vue.titres;
  return (
    <div className="cc-titres">
      <h3>Sujets des articles</h3>
      <ol className="cc-titres-liste">
        {vue.titres.map((t, i) => (
          <li key={i}>{t}</li>
        ))}
      </ol>
      {vue.problemes.length > 0 ? (
        <div role="alert" className="cc-camp-erreur">
          <strong>À corriger avant de lancer.</strong>
          <ul>
            {vue.problemes.map((p, i) => (
              <li key={i}>
                {p.ligne > 0 ? `Ligne ${p.ligne} : ` : ""}
                {p.message}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      {vue.ressemblances?.length ? (
        <div role="status" className="cc-camp-note">
          <strong>À vérifier.</strong>
          <ul>
            {vue.ressemblances.map((r) => (
              <li key={r.ligne}>
                Ligne {r.ligne} : ce titre ressemble beaucoup à celui de la ligne {r.avec}. Il
                risque d&apos;être annulé sans dépense.
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      <p>
        Coût estimé : {usd(vue.coutEstimeUsd)} pour {n} article{n > 1 ? "s" : ""}.
      </p>
      {vue.modifiable && peutLancer ? (
        dansFormulaire ? (
          <div className="cc-nv-form">
            <Zone id="titres-campagne" defaut={zone} />
            <SubmitButton
              className="cc-btn cc-btn-s"
              pendingLabel="Envoi…"
              formAction={enregistrerTitres}
              formNoValidate
            >
              Enregistrer les titres
            </SubmitButton>
          </div>
        ) : (
          <form action={enregistrerTitres} className="cc-nv-form">
            <input type="hidden" name="id" value={vue.id} />
            <input type="hidden" name="titresEmpreinte" value={empreinteTitres(vue.titres)} />
            <Zone id="titres-campagne" defaut={zone} />
            <SubmitButton className="cc-btn cc-btn-s" pendingLabel="Enregistrement…">
              Enregistrer les titres
            </SubmitButton>
          </form>
        )
      ) : null}
    </div>
  );
}
