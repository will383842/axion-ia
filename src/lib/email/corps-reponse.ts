/**
 * Corps d'une réponse écrite à la main : le document de l'éditeur, validé strictement.
 *
 * Module PUR (zod seulement) : l'action serveur, le gabarit d'e-mail et le composeur peuvent
 * tous le lire. Ce que l'éditeur sait faire est exactement ce que ce schéma accepte :
 * paragraphes, gras, italique, lien, liste à puces (un seul niveau). Tout le reste est refusé,
 * jamais « nettoyé en silence ».
 */

import { z } from "zod";
import { hrefEstSur } from "./markdown-leger";

/** Borne sur le texte cumulé du document (même plafond que l'ancien champ de saisie). */
export const LIMITE_CARACTERES_CORPS = 50_000;
/** Borne sur le nombre de blocs : un document de 50 000 paragraphes vides n'est pas une réponse. */
const LIMITE_BLOCS = 500;

const marqueGras = z.object({ type: z.literal("bold") }).strict();
const marqueItalique = z.object({ type: z.literal("italic") }).strict();
const marqueLien = z
  .object({
    type: z.literal("link"),
    attrs: z
      .object({
        // `target`, `rel`, `class`, `title` posés par l'éditeur sont acceptés mais ignorés au rendu.
        href: z.string().max(2000).refine(hrefEstSur, "lien non autorisé"),
        target: z.string().nullish(),
        rel: z.string().nullish(),
        class: z.string().nullish(),
        // `title: null` est sérialisé par l'extension Link de Tiptap (relecture PR 3580, B1) ; ignoré au rendu.
        title: z.string().nullish(),
      })
      .strict(),
  })
  .strict();
const marque = z.discriminatedUnion("type", [marqueGras, marqueItalique, marqueLien]);

const texte = z
  .object({
    type: z.literal("text"),
    text: z.string().max(LIMITE_CARACTERES_CORPS),
    marks: z.array(marque).max(3).optional(),
  })
  .strict();
const saut = z.object({ type: z.literal("hardBreak") }).strict();
const enLigne = z.union([texte, saut]);

const paragraphe = z
  .object({ type: z.literal("paragraph"), content: z.array(enLigne).max(LIMITE_BLOCS).optional() })
  .strict();
const element = z
  .object({ type: z.literal("listItem"), content: z.array(paragraphe).min(1).max(20) })
  .strict();
const liste = z
  .object({ type: z.literal("bulletList"), content: z.array(element).min(1).max(LIMITE_BLOCS) })
  .strict();

const bloc = z.union([paragraphe, liste]);

const schemaCorps = z
  .object({ type: z.literal("doc"), content: z.array(bloc).max(LIMITE_BLOCS).optional() })
  .strict();

export type CorpsReponse = z.infer<typeof schemaCorps>;
export type BlocCorps = z.infer<typeof bloc>;
export type EnLigneCorps = z.infer<typeof enLigne>;
export type MarqueCorps = z.infer<typeof marque>;

export type ResultatCorps = { ok: true; corps: CorpsReponse } | { ok: false; raison: string };

/** Valide un document reçu du navigateur. Ne lève jamais. */
export function analyserCorps(entree: unknown): ResultatCorps {
  const r = schemaCorps.safeParse(entree);
  if (!r.success) return { ok: false, raison: r.error.issues[0]?.message ?? "corps invalide" };
  if (longueurTexte(r.data) > LIMITE_CARACTERES_CORPS) {
    return { ok: false, raison: "corps trop long" };
  }
  return { ok: true, corps: sansPuceVide(r.data) };
}

/**
 * Retire les puces sans aucun texte (ex. le modèle « Suivi intervention » laissé tel quel) :
 * ni `<li>` vide dans l'e-mail, ni « - » seul dans la partie texte. Une liste qui n'a plus
 * aucune puce disparaît. L'aperçu passe par la même fonction : ce qu'il montre est ce qui part.
 */
function sansPuceVide(corps: CorpsReponse): CorpsReponse {
  const aDuTexte = (p: z.infer<typeof paragraphe>): boolean =>
    (p.content ?? []).some((n) => n.type === "text" && n.text.trim() !== "");
  const content = (corps.content ?? []).flatMap((b): BlocCorps[] => {
    if (b.type === "paragraph") return [b];
    const puces = b.content.filter((e) => e.content.some(aDuTexte));
    return puces.length > 0 ? [{ ...b, content: puces }] : [];
  });
  return { ...corps, content };
}

function enLigneEnTexte(n: EnLigneCorps): string {
  if (n.type === "hardBreak") return "\n";
  const lien = n.marks?.find((m) => m.type === "link");
  if (lien && lien.type === "link" && lien.attrs.href !== n.text) {
    return `${n.text} (${lien.attrs.href})`;
  }
  return n.text;
}

const paragrapheEnTexte = (p: z.infer<typeof paragraphe>): string =>
  (p.content ?? []).map(enLigneEnTexte).join("");

function longueurTexte(corps: CorpsReponse): number {
  let total = 0;
  for (const b of corps.content ?? []) {
    const paragraphes = b.type === "paragraph" ? [b] : b.content.flatMap((e) => e.content);
    for (const p of paragraphes) {
      for (const n of p.content ?? []) total += n.type === "text" ? n.text.length : 1;
    }
  }
  return total;
}

/** Version « texte brut » du corps (partie texte de l'e-mail). Les `**` tapés restent littéraux. */
export function corpsEnTexte(corps: CorpsReponse): string {
  return (corps.content ?? [])
    .map((b) =>
      b.type === "paragraph"
        ? paragrapheEnTexte(b)
        : b.content.map((e) => `- ${e.content.map(paragrapheEnTexte).join("\n  ")}`).join("\n"),
    )
    .filter((s) => s.trim().length > 0)
    .join("\n\n");
}

/** Vrai si le document ne contient aucun texte visible. */
export function corpsEstVide(corps: CorpsReponse): boolean {
  return corpsEnTexte(corps).trim().length === 0;
}
