export interface QuestionFaq {
  q: string;
  r: string;
}

/**
 * Liste VISIBLE d'une FAQ v2027, sans données structurées : `<details name>` natif, accordéon exclusif, 0 JavaScript.
 * `Faq` l'entoure du JSON-LD FAQPage. Une page qui n'émet PAS de FAQPage l'importe directement : ce fichier n'atteint
 * ni `JsonLd` ni `next/script` (module client), qui entreraient sinon dans les lots JavaScript de sa route.
 * `premiereOuverte` : la 1re question ouverte à toutes les largeurs (grille 9,5, A3).
 */
export function FaqListe({
  id,
  questions,
  premiereOuverte = false,
  autresApres,
  rendu,
}: {
  id: string;
  questions: ReadonlyArray<QuestionFaq>;
  premiereOuverte?: boolean;
  /**
   * Au téléphone, seules les `autresApres` premières questions sont dépliables d'emblée ; les suivantes sont rangées
   * dans « Plus de questions » (maquette). À partir de 768 px le groupe est ouvert et son titre caché : toutes les
   * questions sont visibles, dans le HTML à toutes les largeurs (le FAQPage les porte toutes).
   */
  autresApres?: number | undefined;
  /** Mise en forme du texte affiché (ex. nom de marque insécable). */
  rendu?: ((texte: string) => React.ReactNode) | undefined;
}) {
  const coupe =
    autresApres !== undefined && autresApres < questions.length ? autresApres : questions.length;
  const premieres = questions.slice(0, coupe);
  const autres = questions.slice(coupe);
  const ligne = (x: QuestionFaq, i: number) => (
    <details key={x.q} name={id} open={premiereOuverte && i === 0 ? true : undefined}>
      {/* `summary` est en `flex` : une question mise en forme (texte et `<span>` de la marque) y ferait une colonne par
          morceau. Elle tient donc dans UN seul élément. Sans `rendu`, un seul texte : rien ne change. */}
      <summary data-faq-q>{rendu ? <span>{rendu(x.q)}</span> : x.q}</summary>
      <p className="p27-rep" data-faq-a>
        {rendu ? rendu(x.r) : x.r}
      </p>
    </details>
  );
  return (
    <div className="p27-faq" id={id}>
      {premieres.map(ligne)}
      {autres.length > 0 ? (
        <details className="p27-faq-autres">
          <summary>Plus de questions</summary>
          {autres.map((x, i) => ligne(x, i + coupe))}
        </details>
      ) : null}
    </div>
  );
}
