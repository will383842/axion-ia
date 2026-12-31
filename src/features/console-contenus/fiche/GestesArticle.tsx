// Gestes d'un article publié ou retiré, sur sa fiche : corriger le texte, retirer de Google, retirer
// du site, remettre en ligne. Confirmations reprises de la liste des publications. SERVEUR.

import { FormulaireAvecRefus } from "@/components/admin/content-gen/FormulaireAvecRefus";
import { SubmitButton } from "@/components/admin/content-gen/SubmitButton";
import { ConfirmSubmitButton } from "@/components/admin/ui/ConfirmSubmitButton";
import type { ResultatAction } from "@/server/actions/content-gen/_roles";
import { CONFIRMATION_MODIFICATION } from "../confirmations";
import {
  corrigerTexteDepuisFiche,
  remettreEnLigneDepuisFiche,
  remplacerDepuisFiche,
  retirerDeGoogleDepuisFiche,
  retirerDuSiteDepuisFiche,
} from "./actions-article";
import type { GestesArticle as Donnees } from "./lire-gestes";

export const CONFIRMATIONS_ARTICLE = {
  google: "Retirer cet article de Google ? Il restera lisible sur le site.",
  site: "Archiver cet article ? Il ne sera plus visible sur le site.",
  remettre: "Remettre cet article en ligne ? Il sera de nouveau visible par tous.",
} as const;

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

function Geste({
  cible,
  action,
  confirmation,
  libelle,
}: {
  cible: Cible;
  action: (etat: ResultatAction | null, form: FormData) => Promise<ResultatAction | null>;
  confirmation: string;
  libelle: string;
}) {
  return (
    <FormulaireAvecRefus action={action}>
      <Caches {...cible} />
      <ConfirmSubmitButton className="cc-btn cc-btn-n" confirmMessage={confirmation}>
        {libelle}
      </ConfirmSubmitButton>
    </FormulaireAvecRefus>
  );
}

function Champ({
  nom,
  libelle,
  valeur,
  lignes,
  max,
  requis = false,
}: {
  nom: string;
  libelle: string;
  valeur: string;
  lignes?: number;
  max?: number;
  requis?: boolean;
}) {
  const id = `article-${nom}`;
  return (
    <>
      <label htmlFor={id}>{libelle}</label>
      {lignes ? (
        <textarea
          id={id}
          name={nom}
          rows={lignes}
          maxLength={max}
          required={requis}
          defaultValue={valeur}
        />
      ) : (
        <input
          id={id}
          name={nom}
          type="text"
          maxLength={max}
          required={requis}
          defaultValue={valeur}
        />
      )}
    </>
  );
}

export function GestesArticle({
  adminPrefix,
  cle,
  donnees,
  peutRemplacer,
}: Cible & {
  donnees: Donnees;
  /** « Remplacer un passage hors du texte » : refusé à l'éditeur par l'action. */
  peutRemplacer: boolean;
}) {
  const cible = { adminPrefix, cle };
  const enLigne = donnees.statut === "published";
  return (
    <div className="cc-fiche-barre">
      <details className="cc-fiche-geste">
        <summary className="cc-btn cc-btn-s">Corriger le texte</summary>
        {/* `key` : après un enregistrement, le formulaire repart des textes relus. */}
        <FormulaireAvecRefus
          key={donnees.majVue}
          action={corrigerTexteDepuisFiche}
          {...(enLigne ? { confirmation: CONFIRMATION_MODIFICATION } : {})}
        >
          <Caches {...cible} />
          <input type="hidden" name="majVue" value={donnees.majVue} />
          <Champ nom="title" libelle="Titre" valeur={donnees.titre} max={255} requis />
          <Champ nom="slug" libelle="Adresse de la page" valeur={donnees.slug} />
          <Champ
            nom="metaTitle"
            libelle="Titre pour Google (70 caractères au plus)"
            valeur={donnees.metaTitre}
            max={70}
          />
          <Champ
            nom="excerpt"
            libelle="Résumé (affiché dans les listes)"
            valeur={donnees.extrait}
            lignes={3}
          />
          <Champ
            nom="metaDescription"
            libelle="Description pour Google (160 au plus)"
            valeur={donnees.metaDescription}
            lignes={2}
            max={160}
          />
          <Champ
            nom="body"
            libelle="Texte de l'article (HTML)"
            valeur={donnees.corps}
            lignes={16}
            requis
          />
          <SubmitButton className="cc-btn cc-btn-p" pendingLabel="Enregistrement…">
            Enregistrer
          </SubmitButton>
        </FormulaireAvecRefus>
        {enLigne && peutRemplacer ? (
          <details className="cc-fiche-replie">
            <summary>Remplacer un passage hors du texte</summary>
            {donnees.horsCorps.map((h) => (
              <div key={h.nom}>
                <p className="cc-meta">{h.nom}</p>
                {h.textes.length === 0 ? <p className="cc-meta">Vide.</p> : null}
                {h.textes.map((t, i) => (
                  <p key={i} className="cc-fiche-extrait">
                    {t}
                  </p>
                ))}
              </div>
            ))}
            <FormulaireAvecRefus
              key={donnees.majVue}
              action={remplacerDepuisFiche}
              confirmation={CONFIRMATION_MODIFICATION}
            >
              <Caches {...cible} />
              <input type="hidden" name="majVue" value={donnees.majVue} />
              <label htmlFor="article-champ">Où</label>
              <select id="article-champ" name="champ">
                <option value="keyTakeaway">Point clé</option>
                <option value="faqJson">Questions-réponses</option>
                <option value="expertQuoteText">Citation d&apos;expert</option>
                <option value="directAnswer">Réponse directe</option>
                <option value="excerpt">Extrait</option>
              </select>
              <Champ nom="avant" libelle="Passage actuel" valeur="" lignes={3} requis />
              <Champ nom="apres" libelle="Nouveau passage" valeur="" lignes={3} requis />
              <SubmitButton className="cc-btn cc-btn-s" pendingLabel="Remplacement…">
                Remplacer
              </SubmitButton>
            </FormulaireAvecRefus>
          </details>
        ) : null}
      </details>
      {enLigne && donnees.surGoogle ? (
        <Geste
          cible={cible}
          action={retirerDeGoogleDepuisFiche}
          confirmation={CONFIRMATIONS_ARTICLE.google}
          libelle="Retirer de Google"
        />
      ) : null}
      {enLigne ? (
        <Geste
          cible={cible}
          action={retirerDuSiteDepuisFiche}
          confirmation={CONFIRMATIONS_ARTICLE.site}
          libelle="Retirer du site"
        />
      ) : null}
      {donnees.statut === "archived" ? (
        <Geste
          cible={cible}
          action={remettreEnLigneDepuisFiche}
          confirmation={CONFIRMATIONS_ARTICLE.remettre}
          libelle="Remettre en ligne"
        />
      ) : null}
    </div>
  );
}
