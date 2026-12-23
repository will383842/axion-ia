/**
 * Sprite du hub fidèle à la maquette validée (gabarit/final/maquette-hub.html, décision de Will du 08/12/2026) :
 * formes de rôle (carré, triangle, losange, hexagone, rond), silhouettes des mosaïques sans nom ni visage,
 * pictogrammes. Rendu UNE fois par page, identifiants préfixés « hm- ». Aucun hex : les traits lisent les jetons.
 * Composant serveur, aucun JavaScript.
 */
const SYMBOLES = `<symbol id="hm-fleche" viewBox="0 0 20 20"><path d="M4 10h11m-4-4 4 4-4 4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></symbol>
<symbol id="hm-m-spec" viewBox="0 0 24 24"><rect x="3" y="3" width="18" height="18" rx="3" stroke="var(--color-mocha-fg)" stroke-width="2"/></symbol>
<symbol id="hm-m-dev" viewBox="0 0 24 24"><path d="M12 2.6 22 20.6H2Z" stroke="var(--color-mocha-fg)" stroke-width="2" stroke-linejoin="round"/></symbol>
<symbol id="hm-m-rel" viewBox="0 0 24 24"><path d="M12 1.6 22.4 12 12 22.4 1.6 12Z" stroke="var(--color-mocha-fg)" stroke-width="2" stroke-linejoin="round"/></symbol>
<symbol id="hm-m-part" viewBox="0 0 24 24"><path d="M12 1.8 21 6.9v10.2L12 22.2 3 17.1V6.9Z" stroke="var(--color-mocha-fg)" stroke-width="2" stroke-linejoin="round"/></symbol>
<symbol id="hm-f1" viewBox="0 0 200 250"><circle cx="70" cy="50" r="22"/><ellipse cx="102" cy="96" rx="38" ry="46"/><path d="M84 130h34v46H84z"/><path d="M6 250C10 204 48 176 100 170c52 6 90 34 94 80Z"/></symbol>
<symbol id="hm-f2" viewBox="0 0 200 250"><path d="M56 100C50 50 76 38 100 38c26 0 50 14 44 62-2 30 6 56 14 80H42c8-24 16-50 14-80Z"/><ellipse cx="100" cy="98" rx="38" ry="46"/><path d="M6 250C10 204 48 176 100 170c52 6 90 34 94 80Z"/></symbol>
<symbol id="hm-f3" viewBox="0 0 200 250"><path d="M54 112C46 54 76 40 100 40c26 0 54 14 46 72l-6 20H60Z"/><ellipse cx="100" cy="98" rx="38" ry="46"/><path d="M84 130h34v46H84z"/><path d="M6 250C10 204 48 176 100 170c52 6 90 34 94 80Z"/></symbol>
<symbol id="hm-m1" viewBox="0 0 200 250"><path d="M60 88C60 54 78 44 100 44c24 0 42 10 42 44-14-14-68-14-82 0Z"/><ellipse cx="100" cy="100" rx="38" ry="46"/><path d="M82 130h38v46H82z"/><path d="M4 250C8 204 46 176 100 170c54 6 92 34 96 80Z"/></symbol>
<symbol id="hm-m2" viewBox="0 0 200 250"><path d="M62 98c0 42 16 58 38 60 24-2 38-18 38-60Z"/><path d="M60 88C60 54 78 44 100 44c24 0 42 10 42 44-14-14-68-14-82 0Z"/><ellipse cx="100" cy="98" rx="38" ry="44"/><path d="M82 140h38v36H82z"/><path d="M4 250C8 204 46 176 100 170c54 6 92 34 96 80Z"/></symbol>
<symbol id="hm-m3" viewBox="0 0 200 250"><path d="M60 80C56 42 96 28 124 42c24 10 18 30 18 40-20-18-56-18-82-2Z"/><ellipse cx="100" cy="100" rx="38" ry="46"/><path d="M82 130h38v46H82z"/><path d="M4 250C8 204 46 176 100 170c54 6 92 34 96 80Z"/></symbol>
<symbol id="hm-ico-pin" viewBox="0 0 24 24"><path d="M12 21s-6.5-5.4-6.5-10.2a6.5 6.5 0 0 1 13 0C18.5 15.6 12 21 12 21Z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><circle cx="12" cy="10.8" r="2.2" fill="none" stroke="currentColor" stroke-width="2"/></symbol>
<symbol id="hm-ico-person" viewBox="0 0 24 24"><circle cx="12" cy="8" r="4" fill="none" stroke="currentColor" stroke-width="2"/><path d="M4 21c0-4.6 3.6-7 8-7s8 2.4 8 7" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></symbol>
<symbol id="hm-ico-in" viewBox="0 0 24 24"><rect x="2.5" y="2.5" width="19" height="19" rx="5.5" fill="none" stroke="currentColor" stroke-width="2"/><path d="M8 10.5V17M12 17v-6.5m0 3c0-1.7 1.1-2.8 2.7-2.8s2.3 1.1 2.3 2.9V17" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><circle cx="8" cy="7.4" r="1.1" fill="currentColor"/></symbol>
<symbol id="hm-ico-jour" viewBox="0 0 24 24"><circle cx="12" cy="12" r="4.2" fill="none" stroke="currentColor" stroke-width="2"/><path d="M12 2.5v2.6M12 18.9v2.6M2.5 12h2.6M18.9 12h2.6M5.3 5.3l1.9 1.9M16.8 16.8l1.9 1.9M18.7 5.3l-1.9 1.9M7.2 16.8l-1.9 1.9" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></symbol>
<symbol id="hm-ico-form" viewBox="0 0 24 24"><path d="M2 9.5 12 4.5l10 5-10 5Z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><path d="M6 12.2v4.3c0 1.5 2.7 3 6 3s6-1.5 6-3v-4.3M22 9.5v5.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></symbol>
<symbol id="hm-ico-integ" viewBox="0 0 24 24"><rect x="2.5" y="8" width="9" height="8" rx="4" fill="none" stroke="currentColor" stroke-width="2"/><rect x="12.5" y="8" width="9" height="8" rx="4" fill="none" stroke="currentColor" stroke-width="2"/><path d="M9 12h6" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></symbol>
<symbol id="hm-ico-coach" viewBox="0 0 24 24"><circle cx="8" cy="8" r="3" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="17.2" cy="9.2" r="2.4" fill="none" stroke="currentColor" stroke-width="2"/><path d="M2.5 20c0-3.6 2.4-6 5.5-6s5.5 2.4 5.5 6M15 14.4c3.3-.6 6.4 1.2 6.9 5.6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></symbol>
<symbol id="hm-m-dir" viewBox="0 0 24 24"><circle cx="12" cy="12" r="10" stroke="var(--color-mocha-fg)" stroke-width="2"/></symbol>`;

/** Contenu d'un symbole du sprite (sans l'enveloppe) : pour dessiner une marque ou une silhouette SANS dépendre du sprite de la page. */
export function contenuSymbole(id: string): string {
  const m = new RegExp(`<symbol id="hm-${id}"[^>]*>(.*?)</symbol>`).exec(SYMBOLES);
  return m?.[1] ?? "";
}

export function SpriteHub() {
  return (
    <svg
      width="0"
      height="0"
      style={{ position: "absolute" }}
      aria-hidden="true"
      focusable="false"
      dangerouslySetInnerHTML={{ __html: `<defs>${SYMBOLES}</defs>` }}
    />
  );
}
