// Liste partagée des textes interdits (plan § 2.7, décision D13).
//
// La logique vit dans deux fichiers COPIÉS À L'IDENTIQUE du Studio (dépôt public
// will383842/studio-axion-ia-public) : `mots-interdits-envoi.ts` (motsInterditsSite) et `prix.ts`
// (contientPrix). Ne jamais les modifier ici seuls : tout ajout se fait dans les deux dépôts à la fois,
// avec le fichier d'exemples `docs/epingles/contrat/textes-interdits.exemples.json` (octet pour octet).
// Ce module n'est que l'adaptateur vers le contrat du site (message en français pour le 422).
//
// S'applique à l'alt, la légende, le titre et le texte de l'infographie.
import { motsInterditsSite } from "./mots-interdits-envoi";
import { contientPrix } from "./prix";
import { premierInterditDerive, raisonInterdit } from "@/lib/contenu/interdits-publication";

export { contientPrix, motsInterditsSite };

export type TexteInterdit = { motif: string; message: string };

/** Premier texte interdit trouvé dans `texte` (mots du Studio, puis prix), ou `null`. */
export function premierTexteInterdit(texte: string, chemin: string): TexteInterdit | null {
  const mots = motsInterditsSite(texte, chemin);
  if (mots.length > 0)
    return { motif: mots[0] as string, message: `« ${mots[0]} » : texte interdit sur le site` };
  if (contientPrix(texte)) return { motif: "prix", message: "prix : aucun prix dans les images" };
  // Liste commune du site (AUD-L2). Grenoble reste jugé ci-dessus, selon la page.
  const commun = premierInterditDerive(texte, ["grenoble"]);
  if (commun) return { motif: commun.code, message: raisonInterdit(commun.code) };
  return null;
}
