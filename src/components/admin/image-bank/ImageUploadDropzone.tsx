"use client";
// use-client: useFormStatus + useRef + drag-drop event handlers (interactive form)

// Template : src/components/admin/image-bank/ImageUploadDropzone.tsx
//
// Composant client : dropzone drag-and-drop + form metadata + soumission Server Action.
//
// Doctrine Axion-IA :
//   - "use client" en tête, file séparé du Server Component parent
//   - useFormState (React 19) pour wiring Server Action
//   - useFormStatus pour disable bouton pendant submit
//   - Pas de hex hardcodé (palette tokens v3 Design.md)
//   - WCAG 2.2 AA : focus visible, drop-target accessible clavier
//   - i18n via prop `labels` (parent passe `getTranslations()`)
//
// Server Action : `templates/actions/upload.action.ts`.

import { startTransition, useRef, useState, useTransition, type FormEvent } from "react";
import { CloudUpload } from "lucide-react";

import { useRefusSurChamp } from "@/components/admin/useRefusSurChamp";

import {
  uploadImageAction,
  type UploadActionResult,
} from "@/server/actions/image-bank/upload.action";

const SOURCE_FOLDERS = [
  "Audit",
  "Formations & Interventions",
  "Automatisations et implémentations",
  "Dirigeant 1 TO 1",
  "Membre d'équipe 1 TO 1",
  "Logos",
  "Graphiques et courbes",
  "Tous types de propositions",
  "Villes",
] as const;

interface ImageUploadDropzoneProps {
  labels: {
    dropzoneTitle: string;
    dropzoneSubtitle: string;
    submit: string;
    submitting: string;
    titleField: string;
    altField: string;
    captionField: string;
    descriptionField: string;
    sourceFolderField: string;
    targetCityField: string;
    successMessage: string;
    errorPrefix: string;
  };
}

export function ImageUploadDropzone({ labels }: ImageUploadDropzoneProps) {
  const fileRef = useRef<HTMLInputElement>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [result, setResult] = useState<UploadActionResult | null>(null);
  const [selectedFolder, setSelectedFolder] = useState<string>("");

  const [pending, demarrer] = useTransition();

  // Envoi par `onSubmit`, pas par `<form action>` : React remet un formulaire à action à zéro
  // dès la réponse, même un refus (saisie et fichier choisi perdus).
  function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const formData = new FormData(form);
    setResult(null);
    demarrer(async () => {
      const res = await uploadImageAction(formData);
      startTransition(() => {
        setResult(res);
        if (res.success) {
          form.reset();
          setPreviewUrl(null);
        }
      });
    });
  }

  const erreurs = result?.success === false ? (result.fieldErrors ?? {}) : {};
  useRefusSurChamp(formRef, result, Object.keys(erreurs).join(" "), "image-bank-{champ}-erreur");

  function onFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (file) {
      const url = URL.createObjectURL(file);
      setPreviewUrl(url);
    }
  }

  return (
    <form ref={formRef} onSubmit={handleSubmit} method="post" className="flex flex-col gap-6">
      {/* Dropzone */}
      <label
        htmlFor="image-bank-file"
        className="border-border-strong bg-paper hover:border-terracotta focus-within:border-terracotta focus-within:ring-terracotta flex min-h-[200px] cursor-pointer flex-col items-center justify-center gap-3 rounded-xl border-2 border-dashed p-8 text-center transition focus-within:ring-2 focus-within:ring-offset-2"
      >
        {previewUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={previewUrl} alt="Aperçu" className="max-h-64 rounded-lg object-contain" />
        ) : (
          <>
            <CloudUpload className="text-fg-muted h-10 w-10" aria-hidden="true" />
            <p className="text-fg text-base font-medium">{labels.dropzoneTitle}</p>
            <p className="text-fg-muted text-sm">{labels.dropzoneSubtitle}</p>
          </>
        )}
        <input
          ref={fileRef}
          id="image-bank-file"
          type="file"
          name="file"
          accept="image/jpeg,image/png,image/webp,image/tiff,image/avif"
          required
          className="sr-only"
          onChange={onFileChange}
        />
      </label>
      {erreurs.file ? (
        <p id="image-bank-file-erreur" className="text-error text-sm">
          {erreurs.file[0]}
        </p>
      ) : null}

      {/* Metadata fields */}
      <div className="grid gap-4 sm:grid-cols-2">
        {/* Dossier source — détermine automatiquement le module (Audit, Formation, etc.) */}
        <div>
          <label
            htmlFor="image-bank-source_folder"
            className="text-fg-soft mb-1 block text-sm font-medium"
          >
            {labels.sourceFolderField}{" "}
            <span aria-hidden="true" className="text-error ml-1">
              *
            </span>
          </label>
          <select
            id="image-bank-source_folder"
            name="source_folder"
            required
            value={selectedFolder}
            onChange={(e) => setSelectedFolder(e.target.value)}
            className="border-border-strong bg-paper text-fg focus:border-terracotta focus:ring-terracotta w-full rounded-lg border px-3 py-2 text-sm focus:ring-2 focus:ring-offset-2 focus:outline-none"
          >
            <option value="" disabled>
              — Choisir un dossier —
            </option>
            {SOURCE_FOLDERS.map((f) => (
              <option key={f} value={f}>
                {f}
              </option>
            ))}
          </select>
          {erreurs.source_folder && (
            <p id="image-bank-source_folder-erreur" className="text-error mt-1 text-sm">
              {erreurs.source_folder[0]}
            </p>
          )}
        </div>

        {/* Ville cible — obligatoire si dossier = Villes */}
        {selectedFolder === "Villes" && (
          <Field
            name="target_city"
            label={labels.targetCityField}
            erreur={erreurs.target_city?.[0]}
            required
            maxLength={80}
            placeholder="Ex: Lyon"
          />
        )}

        {/* Licence : CC BY 4.0 par défaut ; « tous droits réservés » pour les photos du fondateur. */}
        <div>
          <label
            htmlFor="image-bank-licenseType"
            className="text-fg mb-1 block text-sm font-medium"
          >
            Licence
          </label>
          <select
            id="image-bank-licenseType"
            name="licenseType"
            defaultValue="cc-by-4.0"
            className="border-border-strong bg-paper text-fg focus:border-terracotta focus:ring-terracotta w-full rounded-lg border px-3 py-2 text-sm focus:ring-2 focus:ring-offset-2 focus:outline-none"
          >
            <option value="cc-by-4.0">CC BY 4.0 (par défaut)</option>
            <option value="all-rights-reserved">Tous droits réservés</option>
          </select>
          {erreurs.licenseType && (
            <p id="image-bank-licenseType-erreur" className="text-error mt-1 text-sm">
              {erreurs.licenseType[0]}
            </p>
          )}
        </div>
        <Field
          name="photographerName"
          label="Crédit : auteur (facultatif)"
          maxLength={255}
          erreur={erreurs.photographerName?.[0]}
        />

        <Field
          name="title"
          label={labels.titleField}
          required
          maxLength={255}
          minLength={3}
          erreur={erreurs.title?.[0]}
        />
        <Field
          name="alt"
          label={labels.altField}
          required
          maxLength={125}
          minLength={30}
          aide="30 à 125 caractères : décrivez ce que montre l'image."
          erreur={erreurs.alt?.[0]}
        />
        <Field
          name="caption"
          label={labels.captionField}
          erreur={erreurs.caption?.[0]}
          maxLength={500}
          className="sm:col-span-2"
        />
        <Field
          name="description"
          label={labels.descriptionField}
          erreur={erreurs.description?.[0]}
          maxLength={2000}
          textarea
          className="sm:col-span-2"
        />
      </div>

      {/* Submit + feedback */}
      <div className="flex items-center gap-4">
        <SubmitButton pending={pending} submit={labels.submit} submitting={labels.submitting} />
        {result?.success === true && (
          <p className="text-success text-sm" role="status">
            {labels.successMessage}
          </p>
        )}
        {result?.success === false && (
          <p className="text-error text-sm" role="alert">
            {labels.errorPrefix} {result.error}
          </p>
        )}
      </div>
    </form>
  );
}

function Field({
  name,
  label,
  required,
  maxLength,
  minLength,
  textarea,
  className,
  placeholder,
  aide,
  erreur,
}: {
  name: string;
  label: string;
  required?: boolean;
  maxLength?: number;
  minLength?: number;
  textarea?: boolean;
  className?: string;
  placeholder?: string;
  aide?: string;
  erreur?: string | undefined;
}) {
  const decrit = [aide && `image-bank-${name}-aide`, erreur && `image-bank-${name}-erreur`]
    .filter(Boolean)
    .join(" ");
  const sharedProps = {
    id: `image-bank-${name}`,
    name,
    required,
    maxLength,
    minLength,
    placeholder,
    "aria-invalid": erreur ? true : undefined,
    "aria-describedby": decrit || undefined,
    className:
      "border-border-strong bg-paper text-fg focus:border-terracotta focus:ring-terracotta w-full rounded-lg border px-3 py-2 text-sm focus:ring-2 focus:ring-offset-2 focus:outline-none",
  };

  return (
    <div className={className}>
      <label htmlFor={sharedProps.id} className="text-fg-soft mb-1 block text-sm font-medium">
        {label}
        {required && (
          <span aria-hidden="true" className="text-error ml-1">
            *
          </span>
        )}
      </label>
      {textarea ? <textarea {...sharedProps} rows={4} /> : <input type="text" {...sharedProps} />}
      {aide && (
        <p id={`image-bank-${name}-aide`} className="text-fg-muted mt-1 text-xs">
          {aide}
        </p>
      )}
      {erreur && (
        <p id={`image-bank-${name}-erreur`} className="text-error mt-1 text-sm">
          {erreur}
        </p>
      )}
    </div>
  );
}

function SubmitButton({
  pending,
  submit,
  submitting,
}: {
  pending: boolean;
  submit: string;
  submitting: string;
}) {
  return (
    <button
      type="submit"
      disabled={pending}
      className="bg-terracotta text-paper hover:bg-terracotta-deep focus-visible:ring-terracotta inline-flex min-h-[44px] items-center justify-center rounded-full px-6 text-sm font-medium transition focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-none disabled:opacity-60"
    >
      {pending ? submitting : submit}
    </button>
  );
}
