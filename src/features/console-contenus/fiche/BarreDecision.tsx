// Barre de décision d'une fiche à relire : Approuver, Demander des modifications, Corriger un
// passage, Écarter ; puis « Version d'avant » et « Historique », repliés. Composant SERVEUR.
// Toutes les actions sont les enveloppes de `actions.ts` ; aucune règle n'est réécrite ici.

import { FormulaireAvecRefus } from "@/components/admin/content-gen/FormulaireAvecRefus";
import { SubmitButton } from "@/components/admin/content-gen/SubmitButton";
import { ConfirmSubmitButton } from "@/components/admin/ui/ConfirmSubmitButton";
import { ENDROITS } from "@/server/content-gen/publication/corriger-passage";
import { CONFIRMATION_APPROBATION } from "../confirmations";
import {
  approuverDepuisFiche,
  corrigerDepuisFiche,
  demanderModificationsDepuisFiche,
  ecarterDepuisFiche,
  restaurerDepuisFiche,
} from "./actions";
import type { Historique, VersionAffichee } from "./lire-fiche";

interface Cible {
  readonly adminPrefix: string;
  readonly cle: string;
}

function Caches({ adminPrefix, cle }: Cible) {
  return (
    <>
      <input type="hidden" name="adminPrefix" value={adminPrefix} />
      <input type="hidden" name="cle" value={cle} />
    </>
  );
}

function Empreinte({ valeur }: { valeur: string | null }) {
  return valeur ? <input type="hidden" name="empreinteTexte" value={valeur} /> : null;
}

export function BarreDecision({
  adminPrefix,
  cle,
  empreinte,
  adresse,
  aRelire,
  enAttente,
  corrigeable = aRelire,
}: Cible & {
  empreinte: string | null;
  adresse?: string | null | undefined;
  /** « Approuver » et « Demander des modifications » (même règle que la liste). */
  aRelire: boolean;
  /** La relecture est en attente : on peut écarter. */
  enAttente: boolean;
  /** Le contenu peut encore être approuvé : « Corriger un passage » a un sens. */
  corrigeable?: boolean;
}) {
  return (
    <div className="cc-fiche-barre">
      {aRelire ? (
        <>
          <form action={approuverDepuisFiche} className="cc-fiche-approuver">
            <Caches adminPrefix={adminPrefix} cle={cle} />
            <Empreinte valeur={empreinte} />
            <ConfirmSubmitButton
              className="cc-btn cc-btn-p"
              confirmMessage={CONFIRMATION_APPROBATION}
            >
              Approuver
            </ConfirmSubmitButton>
            <span className="cc-meta">Publie tout de suite sur le site.</span>
          </form>
          <details className="cc-fiche-geste">
            <summary className="cc-btn cc-btn-s">Demander des modifications</summary>
            <form action={demanderModificationsDepuisFiche}>
              <Caches adminPrefix={adminPrefix} cle={cle} />
              <label htmlFor="consigne">Ce qu&apos;il faut changer (10 caractères au moins)</label>
              <textarea id="consigne" name="consigne" required minLength={10} maxLength={5000} />
              <SubmitButton className="cc-btn cc-btn-s" pendingLabel="Envoi…">
                Envoyer la demande
              </SubmitButton>
            </form>
          </details>
        </>
      ) : null}
      {enAttente ? (
        <>
          {corrigeable ? (
            <details className="cc-fiche-geste">
              <summary className="cc-btn cc-btn-s">Corriger un passage</summary>
              <FormulaireAvecRefus action={corrigerDepuisFiche}>
                <Caches adminPrefix={adminPrefix} cle={cle} />
                <Empreinte valeur={empreinte} />
                <p className="cc-meta">
                  Recopiez le passage exactement, puis écrivez le nouveau texte (vide = retirer).
                  Rien n&apos;est publié : vous approuvez ensuite.
                </p>
                {adresse ? <p className="cc-meta">Adresse de la page : {adresse}</p> : null}
                <label htmlFor="corriger-ancien">Passage à corriger</label>
                <textarea id="corriger-ancien" name="ancien" maxLength={5000} rows={3} />
                <label htmlFor="corriger-nouveau">Nouveau texte</label>
                <textarea id="corriger-nouveau" name="nouveau" maxLength={5000} rows={3} />
                <label htmlFor="corriger-endroit">Endroit, si le passage est écrit deux fois</label>
                <select id="corriger-endroit" name="endroit" defaultValue="">
                  <option value="">Trouver tout seul</option>
                  {Object.entries(ENDROITS).map(([valeur, nom]) => (
                    <option key={valeur} value={valeur}>
                      {nom}
                    </option>
                  ))}
                </select>
                <label className="cc-fiche-case">
                  <input type="checkbox" name="toutes" value="oui" /> Corriger partout
                </label>
                <label className="cc-fiche-case">
                  <input type="checkbox" name="retirerCaches" value="oui" /> Retirer les éléments
                  cachés (aucun passage à recopier)
                </label>
                <SubmitButton className="cc-btn cc-btn-s" pendingLabel="Correction…">
                  Corriger
                </SubmitButton>
              </FormulaireAvecRefus>
            </details>
          ) : null}
          <details className="cc-fiche-geste">
            <summary className="cc-btn cc-btn-n">Écarter</summary>
            <FormulaireAvecRefus action={ecarterDepuisFiche}>
              <Caches adminPrefix={adminPrefix} cle={cle} />
              <label htmlFor="motif">Motif (5 caractères au moins)</label>
              <input id="motif" name="motif" type="text" required minLength={5} maxLength={500} />
              <ConfirmSubmitButton
                className="cc-btn cc-btn-n"
                confirmMessage="Écarter cette fiche ? Elle ne sera pas publiée."
              >
                Écarter cette fiche
              </ConfirmSubmitButton>
            </FormulaireAvecRefus>
          </details>
        </>
      ) : null}
    </div>
  );
}

const date = (d: Date | string): string =>
  new Date(d).toLocaleString("fr-FR", {
    timeZone: "Europe/Paris",
    dateStyle: "medium",
    timeStyle: "short",
  });

export function VersionsEtHistorique({
  adminPrefix,
  cle,
  versions,
  historique,
  peutRemettre,
}: Cible & {
  versions: ReadonlyArray<VersionAffichee>;
  historique?: Historique | undefined;
  peutRemettre: boolean;
}) {
  const aHistorique =
    historique !== undefined &&
    Boolean(historique.reviseLe || historique.visibleGoogleLe || historique.notes);
  return (
    <>
      {versions.length > 0 ? (
        <details className="cc-fiche-replie">
          <summary>Version d&apos;avant</summary>
          <p className="cc-meta">
            La remettre échange les deux textes. Rien n&apos;est publié, la fiche reste à relire.
          </p>
          {versions.map((v) => (
            <div key={v.index} className="cc-carte">
              <h2>
                Version du {date(v.enregistreeLe)} · note {v.note ?? "—"}/100
              </h2>
              {v.titre ? <p>{v.titre}</p> : null}
              <p className="cc-fiche-extrait">{v.extrait}</p>
              {peutRemettre ? (
                <FormulaireAvecRefus action={restaurerDepuisFiche}>
                  <Caches adminPrefix={adminPrefix} cle={cle} />
                  <input type="hidden" name="index" value={v.index} />
                  <input type="hidden" name="versionDu" value={v.enregistreeLe} />
                  <SubmitButton className="cc-btn cc-btn-s" pendingLabel="Remise en cours…">
                    Remettre cette version
                  </SubmitButton>
                </FormulaireAvecRefus>
              ) : null}
            </div>
          ))}
        </details>
      ) : null}
      {aHistorique ? (
        <details className="cc-fiche-replie">
          <summary>Historique</summary>
          {historique.reviseLe ? <p>Décision du {date(historique.reviseLe)}</p> : null}
          {historique.visibleGoogleLe ? (
            <p>Visible sur Google depuis le {date(historique.visibleGoogleLe)}</p>
          ) : null}
          {historique.notes ? <p className="cc-fiche-extrait">{historique.notes}</p> : null}
        </details>
      ) : null}
    </>
  );
}
