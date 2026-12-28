/**
 * Le HTML que lisent tous les logiciels SAUF Outlook Windows : sans le commentaire conditionnel `[if mso]` du
 * bouton 2027, qui répète l'adresse et le libellé du bouton pour Outlook seul. À employer quand un test compte
 * combien de fois une adresse secrète est écrite : la répétition Outlook n'est jamais affichée ailleurs.
 */
export function horsOutlook(html: string): string {
  return html.replace(/<!--\[if mso\]>[\s\S]*?<!\[endif\]-->/g, "");
}
