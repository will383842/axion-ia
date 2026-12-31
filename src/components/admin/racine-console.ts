/**
 * Racine de la console, porteuse des jetons `--*-admin-*`. Tout ce qui s'affiche par portail
 * (fenêtre, menu) doit y être rendu : sur <body>, ces jetons sont indéfinis et la boîte n'a ni fond
 * ni bordure. <body> seulement si la racine est introuvable.
 */
export function racineConsole(): HTMLElement {
  return (
    document.querySelector<HTMLElement>(".admin-layout-v2, .admin-v2, .admin-layout") ??
    document.body
  );
}
