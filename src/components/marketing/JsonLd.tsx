interface JsonLdProps {
  data: unknown;
  /** Nom du bloc, pour la lecture du code. N'est pas rendu dans la page. */
  scriptId?: string;
}

/**
 * Données structurées Schema.org : une seule balise
 * `<script type="application/ld+json">`, toujours dans le HTML servi, lisible par
 * tout robot, avec ou sans JavaScript.
 *
 * ⛔ Pas de `next/script` ici, même pour une branche jamais appelée : l'importer
 * embarquait environ 1,6 kB (brotli) de code client dans le morceau de 22 pages publiques,
 * et un JSON-LD injecté après hydratation est absent du HTML servi (audit SEO du
 * 2026-11-11, verrou `tests/unit/seo/jsonld-dans-le-html-servi.spec.ts`).
 */
export function JsonLd({ data }: JsonLdProps) {
  // « < » échappé : un texte libre (transcription, résumé…) contenant `</script>` ne peut
  // pas fermer la balise. `\u003c` est relu à l'identique par tout parseur JSON.
  const json = JSON.stringify(data).replace(/</g, "\\u003c");

  return (
    <script
      type="application/ld+json"
      // dangerouslySetInnerHTML is the recommended way to inject JSON-LD;
      // we stringify ourselves so React doesn't escape entities.
      dangerouslySetInnerHTML={{ __html: json }}
    />
  );
}
