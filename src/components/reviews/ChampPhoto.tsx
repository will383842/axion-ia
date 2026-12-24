// Champ photo FACULTATIF des formulaires d'avis (C2) — sans JavaScript, bien visible.
// Le contrôle fichier natif ne rétrécit pas sur un petit téléphone (~312 px) : il est masqué
// (`sr-only`) dans un `<label>` stylé qui sert de bouton ; le focus clavier s'affiche sur le label.
// Photo publiée seulement après relecture ; stockage privé d'ici là.

import { Camera } from "lucide-react";

const LABEL = "text-fg mb-1.5 block text-sm font-medium";
const SECTION = "font-serif text-xl font-semibold border-l-4 border-terracotta pl-3 leading-tight";
const CHAMP =
  "border-border-strong bg-paper focus:border-terracotta focus:ring-terracotta/25 w-full rounded-lg border px-3.5 py-2.5 text-[16px] sm:text-sm outline-none transition-colors focus:ring-4";

interface Props {
  desactive?: boolean;
  /** Clients : portrait ou logo. Collaborateurs : portrait seulement (pas de choix). */
  avecType?: boolean;
  /** Type déjà choisi, rendu après un refus du serveur. */
  type?: string | undefined;
}

export function ChampPhoto({ desactive = false, avecType = false, type }: Props) {
  return (
    <fieldset className="min-w-0 space-y-4">
      <legend className={SECTION}>
        <span className="flex items-center gap-2">
          <Camera aria-hidden="true" strokeWidth={2} className="text-terracotta size-5 shrink-0" />
          Photo (facultative)
        </span>
      </legend>
      <div className={avecType ? "grid gap-4 md:grid-cols-2" : ""}>
        <div>
          <span className={LABEL}>
            {avecType ? "Votre portrait ou le logo de votre entreprise" : "Votre portrait"}
          </span>
          <label
            htmlFor="photo"
            className="border-terracotta/45 bg-terracotta-soft/40 text-terracotta-deep hover:bg-terracotta-soft hover:border-terracotta focus-within:ring-terracotta/30 flex cursor-pointer items-center justify-center gap-2 rounded-xl border-2 border-dashed px-4 py-3.5 text-sm font-semibold shadow-sm transition-colors focus-within:ring-4"
          >
            Choisir une photo
            <input
              id="photo"
              name="photo"
              type="file"
              accept="image/*"
              className="sr-only"
              disabled={desactive}
            />
          </label>
          <p className="text-fg-muted mt-1 text-xs">
            JPG, PNG, WebP ou HEIC, 5 Mo au plus. Elle n&apos;est publiée qu&apos;après relecture.
            Sans photo, un avatar Axion-IA.com est créé automatiquement.
          </p>
        </div>
        {avecType ? (
          <div>
            <label htmlFor="photoKind" className={LABEL}>
              Type de photo
            </label>
            <select
              id="photoKind"
              name="photoKind"
              defaultValue={type ?? "portrait"}
              className={CHAMP}
              disabled={desactive}
            >
              <option value="portrait">Portrait</option>
              <option value="logo">Logo d&apos;entreprise</option>
            </select>
          </div>
        ) : null}
      </div>
    </fieldset>
  );
}
