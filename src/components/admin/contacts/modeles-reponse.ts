// Modèles de réponse du composeur. Textes qui partent chez la personne : vouvoiement,
// « Axion-IA.com », aucun mot interdit par la charte. Le sujet n'est jamais touché.

import type { JSONContent } from "@tiptap/react";

export type ValeurModele = "default" | "audit_followup" | "intervention_followup";

const p = (texte: string): JSONContent => ({
  type: "paragraph",
  content: [{ type: "text", text: texte }],
});

export const MODELES_REPONSE: ReadonlyArray<{
  value: ValeurModele;
  label: string;
  corps: JSONContent | null;
}> = [
  { value: "default", label: "Message vide", corps: null },
  {
    value: "audit_followup",
    label: "Suivi audit",
    corps: {
      type: "doc",
      content: [
        p("Bonjour,"),
        p(
          "Merci pour votre demande d'audit IA. Je reviens vers vous pour planifier un premier échange et cadrer le périmètre.",
        ),
        p("Quelles sont vos disponibilités cette semaine pour un appel de 45 minutes ?"),
        p("Cordialement,"),
      ],
    },
  },
  {
    value: "intervention_followup",
    label: "Suivi intervention",
    corps: {
      type: "doc",
      content: [
        p("Bonjour,"),
        p("Merci pour votre demande d'intervention. Je vous propose les créneaux suivants :"),
        {
          type: "bulletList",
          content: [1, 2, 3].map(() => ({
            type: "listItem",
            content: [{ type: "paragraph" }],
          })),
        },
        p("Dites-moi celui qui vous convient le mieux."),
        p("Cordialement,"),
      ],
    },
  },
];
