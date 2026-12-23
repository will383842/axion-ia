/**
 * Les liens d'appel d'un HTML rendu, avec leur mesure (H10) : l'adresse complète, et l'emplacement lu dans la classe de
 * l'événement Plausible « Appel clic » DU MÊME lien (`null` si le lien n'est pas mesuré). Ordre du document.
 */
export interface LienAppel {
  readonly href: string;
  readonly depuis: string | null;
}

export function liensAppel(html: string): LienAppel[] {
  return [...html.matchAll(/<a\s[^>]*>/g)].flatMap(([balise]) => {
    const href = /\shref="(\/fr\/appel(?:[/?#][^"]*)?)"/.exec(balise)?.[1];
    if (!href) return [];
    const classes = (/\sclass="([^"]*)"/.exec(balise)?.[1] ?? "").split(/\s+/);
    const depuis = classes.find((c) => c.startsWith("plausible-event-depuis="));
    const mesure = classes.includes("plausible-event-name=Appel+clic") && depuis;
    return [{ href, depuis: mesure ? depuis.slice("plausible-event-depuis=".length) : null }];
  });
}

/** Les liens attendus : l'adresse nue `/fr/appel`, une fois par emplacement, dans l'ordre. */
export function appelsAttendus(...depuis: string[]): LienAppel[] {
  return depuis.map((d) => ({ href: "/fr/appel", depuis: d }));
}
