// Les gestes des outils de communication, partagés par les deux écrans (actuel et nouvel espace) :
// enregistrer un fichier, copier un texte, rassembler « Tout télécharger ». Navigateur seulement.

import {
  type Accord,
  bioInstagram,
  MENTION_VISUEL,
  mention,
  signatureTexte,
  textesPublication,
  TITRE_BANNIERE,
  titreLinkedin,
  VISUELS,
} from "@/features/apporteurs-reseau/outils-communication";

import {
  dessinerFacebook,
  dessinerLinkedin,
  dessinerLogo,
  dessinerVisuel,
  enPng,
  type Ressources,
} from "./dessin";
import { creerZip, type FichierZip } from "./zip";

export const ECHEC_TELECHARGEMENT =
  "Le téléchargement n'a pas abouti. Vérifiez votre connexion, puis réessayez.";

export function telecharger(blob: Blob, nom: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = nom;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

/** Copie le texte ; avec `html`, la mise en forme est gardée quand le navigateur le permet. */
export async function copier(texte: string, html?: string): Promise<void> {
  if (html && "ClipboardItem" in window) {
    await navigator.clipboard.write([
      new ClipboardItem({
        "text/html": new Blob([html], { type: "text/html" }),
        "text/plain": new Blob([texte], { type: "text/plain" }),
      }),
    ]);
  } else {
    await navigator.clipboard.writeText(texte);
  }
}

/** « Tout télécharger » : les images, le logo et les textes, dans une archive. */
export async function telechargerArchive(
  ressources: Ressources,
  nomComplet: string,
  accord: Accord,
): Promise<void> {
  const c = document.createElement("canvas");
  const png = async (
    nom: string,
    dessiner: (x: HTMLCanvasElement) => void,
  ): Promise<FichierZip> => {
    dessiner(c);
    return { nom, octets: new Uint8Array(await (await enPng(c)).arrayBuffer()) };
  };
  const fichiers: FichierZip[] = [
    await png("banniere-linkedin.png", (x) =>
      dessinerLinkedin(x, ressources, nomComplet, TITRE_BANNIERE, mention(accord)),
    ),
    await png("couverture-facebook.png", (x) =>
      dessinerFacebook(x, ressources, nomComplet, TITRE_BANNIERE, mention(accord)),
    ),
  ];
  for (const v of VISUELS) {
    fichiers.push(
      await png(`visuels/${v.cle}.png`, (x) =>
        dessinerVisuel(x, ressources, v, "carre", MENTION_VISUEL),
      ),
    );
  }
  fichiers.push(
    await png("story.png", (x) =>
      dessinerVisuel(x, ressources, VISUELS[0]!, "story", MENTION_VISUEL),
    ),
  );
  fichiers.push(await png("logo/axion-ia-logo-1024.png", (x) => dessinerLogo(x, ressources, 1024)));
  const svg = await fetch("/images/axion-ia-logo-vectoriel-couleur.svg").then((r) => {
    // Une page d'erreur ne doit jamais entrer dans l'archive à la place du logo.
    if (!r.ok) throw new Error("logo");
    return r.arrayBuffer();
  });
  fichiers.push({ nom: "logo/axion-ia-logo.svg", octets: new Uint8Array(svg) });
  const textes = [
    `BIO INSTAGRAM\n${bioInstagram(accord)}`,
    `TITRE LINKEDIN\n${titreLinkedin(accord)}`,
    `SIGNATURE D'E-MAIL\n${signatureTexte(nomComplet, accord)}`,
    ...textesPublication(accord).map((t) => `PUBLICATION — ${t.libelle.toUpperCase()}\n${t.texte}`),
  ].join("\n\n────────\n\n");
  fichiers.push({ nom: "textes.txt", octets: new TextEncoder().encode(textes) });
  const zip = creerZip(fichiers);
  telecharger(new Blob([zip], { type: "application/zip" }), "axion-ia-outils-de-communication.zip");
}
