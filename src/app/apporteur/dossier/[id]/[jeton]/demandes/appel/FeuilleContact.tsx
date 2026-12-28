// Feuille « J'ai parlé au client » (le contact peut être oral ou écrit : titre et case le disent). Serveur, formulaire natif. L'action est reçue en prop. L'essentiel d'abord ;
// les champs facultatifs sont repliés dans « Ajouter un détail ».
import { Feuille } from "../../_communs/Feuille";
import { CHAMP, Cachés, CaseObligatoire, Choix, Comment, Groupe, Quand } from "./champs-appel";
import { BoutonEnvoi } from "./IlotAppel";
import { PiegeFeuille } from "./PiegeFeuille";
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
    <Feuille titre={K.titreFeuille} ouverture={K.titre} variante="large" piege={<PiegeFeuille />}>
      <form action={action} className="group/s grid gap-5">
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
          <Choix type="radio" nom="souhait" valeur="rien" libelle={K.rien} requis />
        </Groupe>
        {/* Les motifs n'apparaissent qu'une fois « Rien pour l'instant » choisi (CSS seul ; toujours visibles sans `:has`) ; l'îlot les rend obligatoires alors. */}
        <div className="hidden not-supports-[selector(:has(a))]:grid group-has-[input[name=souhait][value=rien]:checked]/s:grid">
          <Groupe legende={K.pourquoi}>
            {K.riens.map(([valeur, libelle]) => (
              <Choix key={valeur} type="radio" nom="motif" valeur={valeur} libelle={libelle} />
            ))}
          </Groupe>
        </div>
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
        <CaseObligatoire nom="certifie" valeur="oui" libelle={K.certifie} />
        {/* Collé en bas de la feuille : « Enregistrer » reste à portée du pouce, quelle que soit la longueur du formulaire. */}
        <div className="bg-paper border-border sticky bottom-[calc(-1.25rem-env(safe-area-inset-bottom))] z-10 -mx-5 -mb-5 border-t px-5 pt-3 pb-[calc(1.25rem+env(safe-area-inset-bottom))] md:bottom-[-1.25rem]">
          <BoutonEnvoi libelle={K.envoyer} enCours={T.commun.enCours} />
        </div>
      </form>
    </Feuille>
  );
}
