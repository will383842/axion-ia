"use client";
// use-client: éditeur Tiptap (état de l'éditeur, barre d'outils). Chargé par `next/dynamic`
// depuis ReplyComposer : il n'entre pas dans le premier chargement de la console.

import { useCallback, useState } from "react";
import { EditorContent, useEditor, type JSONContent } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { hrefEstSur } from "@/lib/email/markdown-leger";

interface Props {
  /** Identifiant du champ éditable (étiquette `htmlFor` du composeur). */
  readonly id: string;
  /** Contenu au montage. Pour le remplacer, remonter le composant avec une autre `key`. */
  readonly contenuInitial: JSONContent | null;
  readonly onChange: (doc: JSONContent) => void;
  readonly disabled?: boolean;
}

/**
 * Ce que l'éditeur sait faire = ce que `corps-reponse.ts` accepte : paragraphes, gras, italique,
 * lien, liste à puces. Tout le reste est désactivé, et les raccourcis « markdown » (taper `**`)
 * aussi : ce qui est tapé reste du texte.
 */
const EXTENSIONS = [
  StarterKit.configure({
    heading: false,
    blockquote: false,
    codeBlock: false,
    code: false,
    strike: false,
    underline: false,
    horizontalRule: false,
    orderedList: false,
    dropcursor: false,
    gapcursor: false,
    link: {
      openOnClick: false,
      autolink: false,
      linkOnPaste: false,
      HTMLAttributes: { rel: "noopener noreferrer" },
    },
  }),
];

/** Classes d'un bouton de la barre : la classe de base reste, l'état actif s'y ajoute. */
export function classeBouton(actif: boolean): string {
  return `admin-button-ghost${actif ? " font-semibold underline" : ""}`;
}

export default function EditeurReponse({
  id,
  contenuInitial,
  onChange,
  disabled = false,
}: Props): React.ReactElement {
  const editor = useEditor({
    extensions: EXTENSIONS,
    content: contenuInitial ?? "",
    editable: !disabled,
    immediatelyRender: false,
    enableInputRules: false,
    enablePasteRules: false,
    onUpdate: ({ editor: e }) => onChange(e.getJSON()),
    editorProps: {
      attributes: {
        id,
        role: "textbox",
        "aria-multiline": "true",
        "aria-label": "Message",
        class: "tiptap-content min-h-[16rem] p-3 text-sm focus:outline-none",
      },
    },
  });

  const [erreurLien, setErreurLien] = useState<string | null>(null);

  const poserLien = useCallback(() => {
    if (!editor) return;
    const actuel = (editor.getAttributes("link").href as string | undefined) ?? "https://";
    const saisi = window.prompt("Adresse du lien (https://…)", actuel);
    if (saisi === null) return;
    const adresse = saisi.trim();
    if (adresse === "") {
      setErreurLien(null);
      editor.chain().focus().extendMarkRange("link").unsetLink().run();
      return;
    }
    // Même règle que l'envoi : sans `https://` (ou `mailto:`, `tel:`), le message serait refusé.
    if (!hrefEstSur(adresse)) {
      setErreurLien(
        "L'adresse du lien doit commencer par https:// (exemple : https://axion-ia.com).",
      );
      return;
    }
    setErreurLien(null);
    editor.chain().focus().extendMarkRange("link").setLink({ href: adresse }).run();
  }, [editor]);

  const bouton = (
    nom: string,
    actif: boolean,
    action: () => void,
    inactif = false,
  ): React.ReactElement => (
    <button
      type="button"
      onClick={action}
      disabled={disabled || !editor || inactif}
      aria-pressed={actif}
      className={`admin-button-ghost${actif ? "font-semibold underline" : ""}`}
    >
      {nom}
    </button>
  );

  return (
    <div className="rounded-lg border border-[color:var(--color-admin-border-default)]">
      <div
        role="toolbar"
        aria-label="Mise en forme"
        className="flex flex-wrap gap-1 border-b border-[color:var(--color-admin-border-default)] p-1"
      >
        {bouton("Gras", !!editor?.isActive("bold"), () =>
          editor?.chain().focus().toggleBold().run(),
        )}
        {bouton("Italique", !!editor?.isActive("italic"), () =>
          editor?.chain().focus().toggleItalic().run(),
        )}
        {bouton("Lien", !!editor?.isActive("link"), poserLien)}
        {bouton("Liste à puces", !!editor?.isActive("bulletList"), () =>
          editor?.chain().focus().toggleBulletList().run(),
        )}
        {bouton(
          "Annuler",
          false,
          () => editor?.chain().focus().undo().run(),
          !editor?.can().undo(),
        )}
      </div>
      {erreurLien !== null && (
        <p role="alert" className="admin-alert admin-alert-error m-1 text-sm">
          {erreurLien}
        </p>
      )}
      <EditorContent editor={editor} />
    </div>
  );
}
