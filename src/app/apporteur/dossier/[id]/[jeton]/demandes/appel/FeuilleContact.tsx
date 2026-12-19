// Feuille « J'ai parlé au client ». Serveur, formulaire natif. L'action est reçue en prop. L'essentiel d'abord ;
// les champs facultatifs sont repliés dans « Ajouter un détail ».
import { Feuille } from "../../_v10/blocs/Feuille";
import { CHAMP, Cachés, Choix, Comment, Groupe, Quand } from "./champs-appel";
import { BoutonEnvoi } from "./IlotAppel";
import { TEXTES_APPEL } from "./textes-appel";

const T = TEXTES_APPEL.formulaires;
const K = T.contact;

export function FeuilleContact({
  action,
  demandeId,
  cleEnvoi,
  dossier,
  contactNom = null,
}: {
  action: (formData: FormData) => void | Promise<void>;
  demandeId: string;
  cleEnvoi: string;
  dossier?: { id: string; jeton: string } | undefined;
  /** Nom du contact connu, pour préremplir « Avec qui ? ». */
  contactNom?: string | null | undefined;
}) {
  return (
    <Feuille titre={K.titre} ouverture={K.titre} variante="large">
      <form action={action} className="grid gap-5">
        <Cachés demandeId={demandeId} cleEnvoi={cleEnvoi} dossier={dossier} />
        <Comment legende={K.comment} moyens={K.moyens} />
        <Quand />
        <Groupe legende={K.souhait}>
          {K.souhaits.map(([valeur, libelle]) => (
            <Choix
              key={valeur}
              type="radio"
              nom="souhait"
              valeur={valeur}
              libelle={libelle}
              requis
            />
          ))}
          <div role="group" aria-labelledby={`rien-${demandeId}`} className="grid gap-1">
            <p id={`rien-${demandeId}`} className="text-fg-soft mt-2 text-[18px] font-bold">
              {K.rien}
            </p>
            {K.riens.map(([valeur, libelle]) => (
              <Choix
                key={valeur}
                type="radio"
                nom="souhait"
                valeur={valeur}
                libelle={libelle}
                requis
              />
            ))}
          </div>
        </Groupe>
        <details className="border-border rounded-xl border">
          <summary
            className={`text-terracotta-deep flex min-h-[48px] cursor-pointer items-center px-3 text-[18px] font-bold ${"focus-visible:outline-mocha focus-visible:outline-2 focus-visible:outline-solid"}`}
          >
            {T.commun.detail}
          </summary>
          <div className="grid gap-4 px-3 pb-3">
            <label className="grid min-h-[48px] gap-1 text-[18px] font-bold">
              {K.avecQui}
              <input type="text" name="avecQui" defaultValue={contactNom ?? ""} className={CHAMP} />
            </label>
            <label className="grid min-h-[48px] gap-1 text-[18px] font-bold">
              {K.datePrevue}
              <input type="date" name="datePrevue" className={CHAMP} />
            </label>
            <label className="grid min-h-[48px] gap-1 text-[18px] font-bold">
              {K.note}
              <textarea
                name="note"
                maxLength={K.noteLimite}
                rows={4}
                className={`${CHAMP} py-2 font-normal`}
              />
            </label>
          </div>
        </details>
        <Choix type="checkbox" nom="certifie" valeur="oui" libelle={K.certifie} requis />
        <BoutonEnvoi libelle={K.envoyer} enCours={T.commun.enCours} />
      </form>
    </Feuille>
  );
}
