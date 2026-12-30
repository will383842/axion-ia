/**
 * Bouton d'action du châssis 2027 (lot E0) : aplat orange brique, 52 px de haut, blanc dessus ; aligné à gauche,
 * pleine largeur au téléphone (`css.ts`).
 *
 * Outlook Windows (moteur Word) ignore `border-radius` et le `padding` d'un lien : il reçoit un
 * `v:roundrect` (VML) dans un commentaire conditionnel `[if mso]`, et les autres clients le lien HTML
 * dans `[if !mso]`. Les commentaires passent par `dangerouslySetInnerHTML` (React n'en écrit pas) ;
 * les deux « !mso » sont emboîtés dans deux `<span>` frères, ce qui reste équilibré pour Outlook.
 *
 * Adresse absente de la charge (envoi ancien ou incomplet) : le libellé reste, sans lien ni version Outlook,
 * comme dans l'ancien châssis. Le rendu ne casse jamais : l'e-mail doit partir.
 *
 * Le libellé et l'adresse viennent du gabarit, déjà échappés ici : on n'injecte jamais de HTML venu de la charge.
 */
import type { ReactElement } from "react";
import { COULEURS, HAUTEUR_BOUTON, POLICE_TEXTE, TAILLES } from "./jetons";

function echapper(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function Bouton({
  href,
  libelle,
}: {
  href: string | undefined;
  libelle: string;
}): ReactElement {
  const vml = !href
    ? ""
    : `<!--[if mso]><v:roundrect xmlns:v="urn:schemas-microsoft-com:vml" xmlns:w="urn:schemas-microsoft-com:office:word" ` +
      `href="${echapper(href)}" style="height:${HAUTEUR_BOUTON}px;v-text-anchor:middle;width:268px;" arcsize="50%" ` +
      `strokecolor="${COULEURS.brique}" fillcolor="${COULEURS.brique}"><w:anchorlock/>` +
      `<center style="color:${COULEURS.surBrique};font-family:Arial,sans-serif;font-size:${TAILLES.bouton}px;font-weight:bold;">` +
      `${echapper(libelle)} →</center></v:roundrect><![endif]-->`;
  return (
    <table role="presentation" width="100%" cellPadding={0} cellSpacing={0} border={0}>
      <tbody>
        <tr>
          <td align="left">
            <span dangerouslySetInnerHTML={{ __html: vml }} />
            <span dangerouslySetInnerHTML={{ __html: "<!--[if !mso]><!-->" }} />
            <a
              className="ax-cta"
              href={href}
              target="_blank"
              style={{
                display: "inline-block",
                maxWidth: "100%",
                boxSizing: "border-box",
                minHeight: `${HAUTEUR_BOUTON}px`,
                backgroundColor: COULEURS.brique,
                color: COULEURS.surBrique,
                fontFamily: POLICE_TEXTE,
                fontSize: `${TAILLES.bouton}px`,
                lineHeight: "20px",
                fontWeight: 700,
                textAlign: "center",
                textDecoration: "none",
                padding: "16px 28px",
                borderRadius: "999px",
              }}
            >
              <span style={{ color: COULEURS.surBrique }}>{libelle} →</span>
            </a>
            <span dangerouslySetInnerHTML={{ __html: "<!--<![endif]-->" }} />
          </td>
        </tr>
      </tbody>
    </table>
  );
}
