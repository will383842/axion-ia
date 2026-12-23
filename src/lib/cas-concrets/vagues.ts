/**
 * Règles des vagues de publication (voir `vagues-config.ts`). Module PUR : il reçoit le catalogue et la
 * configuration, il ne les importe pas. Les tests l'appellent avec de fausses configurations.
 */
import type { CasConcret } from "./types";
import type { Vague } from "./vagues-config";

export interface ReglesVagues {
  derniereVague: ReadonlyArray<string>;
  enAttente: ReadonlyArray<string>;
  droitVerifie: ReadonlyArray<string>;
  /**
   * Cas dont le contenu enrichi existe et peut être publié. Si la règle est donnée, une vague `publiee: true` ne
   * peut contenir que ces cas : un cas sans contenu enrichi valide n'est jamais mis en ligne (modèle GEO).
   * Absente : règle non vérifiée (tests des autres règles).
   */
  pretsAPublier?: ReadonlyArray<string> | undefined;
}

/** Vrai si le cas porte une remarque de droit non vide. */
export function aRemarqueDeDroit(cas: Pick<CasConcret, "a_verifier_droit">): boolean {
  return (cas.a_verifier_droit ?? "").trim().length > 0;
}

/** Raison pour laquelle un cas ne peut entrer dans aucune vague, ou `null` s'il le peut. */
export function motifExclusion(
  cas: Pick<CasConcret, "id" | "a_verifier_droit">,
  regles: ReglesVagues,
): string | null {
  if (regles.enAttente.includes(cas.id)) return "vérification sur une source officielle en attente";
  if (aRemarqueDeDroit(cas) && !regles.droitVerifie.includes(cas.id))
    return "remarque de droit à vérifier (a_verifier_droit)";
  return null;
}

/** Tous les défauts d'une configuration de vagues. Tableau vide = configuration valide. */
export function verifierVagues(
  vagues: ReadonlyArray<Vague>,
  catalogue: ReadonlyArray<Pick<CasConcret, "id" | "a_verifier_droit">>,
  regles: ReglesVagues,
): string[] {
  const defauts: string[] = [];
  const parId = new Map(catalogue.map((c) => [c.id, c]));
  const vu = new Map<string, string>();
  const derniere = vagues.length - 1;
  let precedentePubliee = true;
  vagues.forEach((v, i) => {
    if (v.publiee && !precedentePubliee)
      defauts.push(`${v.nom} : publiée alors qu'une vague précédente ne l'est pas`);
    precedentePubliee = v.publiee;
    for (const id of v.cas) {
      const deja = vu.get(id);
      if (deja) defauts.push(`${id} : présent dans ${deja} et dans ${v.nom}`);
      vu.set(id, v.nom);
      const cas = parId.get(id);
      if (!cas) {
        defauts.push(`${id} (${v.nom}) : absent du catalogue`);
        continue;
      }
      const motif = motifExclusion(cas, regles);
      if (motif) defauts.push(`${id} (${v.nom}) : ${motif}`);
      if (regles.derniereVague.includes(id) && i !== derniere)
        defauts.push(`${id} (${v.nom}) : ce cas ne se publie que dans la dernière vague`);
      if (v.publiee && regles.pretsAPublier && !regles.pretsAPublier.includes(id))
        defauts.push(`${id} (${v.nom}) : vague publiée sans contenu enrichi publiable pour ce cas`);
    }
  });
  return defauts;
}

/** Identifiants des cas des vagues PUBLIÉES, dans l'ordre des vagues. */
export function idsPublies(vagues: ReadonlyArray<Vague>): string[] {
  return vagues.filter((v) => v.publiee).flatMap((v) => [...v.cas]);
}
