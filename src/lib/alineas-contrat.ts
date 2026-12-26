// Découpage d'un bloc de texte contractuel en alinéas et en puces (contrat 2.13), partagé par l'écran
// (`ContratLisible`) et le PDF de l'avenant : ce que l'apporteur lit est ce qu'il accepte. Mise en page seulement,
// le texte et son empreinte ne bougent pas. Module pur.

export interface Alinea {
  texte: string;
  /** Vrai : une puce (« - » retiré du texte). */
  puce: boolean;
}

/** Début d'un nouvel alinéa sans ligne vide : une puce, « 1. » ou « (a) ». */
const NOUVEL_ALINEA = /^(- |\d{1,2}\. |\([a-z]\) )/;

/**
 * Les alinéas d'un bloc. Une ligne qui ne commence rien continue l'alinéa en cours ; dans une citation (`>`), la
 * ligne vide sépare les alinéas. Les accents graves qui entourent une empreinte sont retirés.
 */
export function alineasDuBloc(bloc: string): Alinea[] {
  const citation = bloc.startsWith(">");
  const sortie: Alinea[] = [];
  let courant: Alinea | null = null;
  for (const brute of bloc.split("\n")) {
    const ligne = (citation ? brute.replace(/^>\s?/, "") : brute).replace(/`/g, "").trim();
    if (!ligne) {
      courant = null;
      continue;
    }
    if (courant === null || NOUVEL_ALINEA.test(ligne)) {
      const puce = ligne.startsWith("- ");
      courant = { texte: puce ? ligne.slice(2) : ligne, puce };
      sortie.push(courant);
    } else {
      courant.texte = `${courant.texte} ${ligne}`;
    }
  }
  return sortie;
}
