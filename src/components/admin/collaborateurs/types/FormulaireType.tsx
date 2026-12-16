/**
 * F2 (lot L4) : formulaire d'un type de collaborateur (création ou modification). Server Component :
 * formulaire HTML natif posté à une action serveur, aucun JavaScript client.
 */
import {
  FAQ_HUB_MAX,
  FORMES_TYPE,
  JETONS_TYPE,
  type TypeCollaborateur,
} from "@/lib/equipe/types-collaborateur";

const CHAMP = "flex flex-col gap-1";
const SAISIE = "border-border rounded-md border px-3 py-2";

export function FormulaireType({
  action,
  retour,
  type,
  adresseFigee = false,
}: {
  action: (fd: FormData) => Promise<void>;
  /** Chemin de la console des types (`/fr/<prefixe>/collaborateurs/types`). */
  retour: string;
  /** Absent : création. */
  type?: TypeCollaborateur;
  /** Le hub a déjà une fiche publiée : changer l'adresse exige « forcer ». */
  adresseFigee?: boolean;
}) {
  const creation = !type;
  const faq = type?.faq ?? [];
  return (
    <form action={action} className="grid max-w-3xl gap-4" data-formulaire-type>
      <input type="hidden" name="retour" value={retour} />
      {type ? <input type="hidden" name="typeSlug" value={type.slug} /> : null}
      {creation ? (
        <label className={CHAMP}>
          Identifiant du type (interne, minuscules et tirets bas, non modifiable)
          <input name="slug" required pattern="[a-z][a-z0-9_]{1,39}" className={SAISIE} />
        </label>
      ) : null}
      <label className={CHAMP}>
        Adresse du hub : /fr/equipe/…
        <input
          name="hubSlug"
          required
          defaultValue={type?.hubSlug ?? ""}
          pattern="[a-z0-9]+(-[a-z0-9]+)*"
          className={SAISIE}
        />
      </label>
      {adresseFigee ? (
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" name="forcer" /> Forcer le changement d’adresse (le hub est en
          ligne : l’ancienne adresse sera redirigée)
        </label>
      ) : null}
      <label className={CHAMP}>
        Libellé interne (console seulement)
        <input
          name="libelleInterne"
          required
          maxLength={80}
          defaultValue={type?.libelleInterne ?? ""}
          className={SAISIE}
        />
      </label>
      <label className={CHAMP}>
        Libellé public (fil d’Ariane du hub)
        <input
          name="libellePublic"
          required
          maxLength={80}
          defaultValue={type?.libellePublic ?? ""}
          className={SAISIE}
        />
      </label>
      <label className={CHAMP}>
        Titre du hub (H1)
        <input
          name="titreHub"
          required
          maxLength={160}
          defaultValue={type?.titreHub ?? ""}
          className={SAISIE}
        />
      </label>
      <label className={CHAMP}>
        Phrase de tête du hub (facultative)
        <input
          name="phraseHub"
          maxLength={240}
          defaultValue={type?.phraseHub ?? ""}
          className={SAISIE}
        />
      </label>
      <fieldset className="grid gap-3">
        <legend className="font-medium">
          Questions du hub ({FAQ_HUB_MAX} au plus ; une paire vide est ignorée)
        </legend>
        {Array.from({ length: FAQ_HUB_MAX }, (_, i) => (
          <div key={i} className="grid gap-2 sm:grid-cols-2">
            <input
              name={`faq_q_${i}`}
              aria-label={`Question ${i + 1}`}
              placeholder={`Question ${i + 1}`}
              maxLength={200}
              defaultValue={faq[i]?.question ?? ""}
              className={SAISIE}
            />
            <input
              name={`faq_r_${i}`}
              aria-label={`Réponse ${i + 1}`}
              placeholder={`Réponse ${i + 1}`}
              maxLength={600}
              defaultValue={faq[i]?.reponse ?? ""}
              className={SAISIE}
            />
          </div>
        ))}
      </fieldset>
      <div className="grid gap-4 sm:grid-cols-3">
        <label className={CHAMP}>
          Couleur (jeton de la charte)
          <select
            name="jetonCouleur"
            defaultValue={type?.jetonCouleur ?? "mocha"}
            className={SAISIE}
          >
            {JETONS_TYPE.map((j) => (
              <option key={j} value={j}>
                {j}
              </option>
            ))}
          </select>
        </label>
        <label className={CHAMP}>
          Forme du point
          <select name="forme" defaultValue={type?.forme ?? "rond"} className={SAISIE}>
            {FORMES_TYPE.map((f) => (
              <option key={f} value={f}>
                {f}
              </option>
            ))}
          </select>
        </label>
        <label className={CHAMP}>
          Ordre
          <input
            name="ordre"
            type="number"
            min={0}
            max={10000}
            defaultValue={type?.ordre ?? 100}
            className={SAISIE}
          />
        </label>
      </div>
      <label className="flex items-center gap-2">
        <input type="checkbox" name="actif" defaultChecked={type?.actif ?? true} /> Actif (décoché :
        le hub répond 404, les fiches restent en ligne)
      </label>
      <p>
        <button
          type="submit"
          className="bg-terracotta text-paper inline-flex min-h-11 items-center rounded-full px-5 font-semibold"
        >
          {creation ? "Créer le type" : "Enregistrer"}
        </button>
      </p>
    </form>
  );
}
