// Carte « Qui est dans votre région ? » (Server Component, zéro JavaScript client).
// Contour = fond de France existant ; un repère par région au chef-lieu ; plein = déjà présent,
// anneau = place libre. Les comptes viennent des fiches réelles (voir `presence-par-region.ts`).
// Le rendu est celui de la carte commune `CarteStyleApporteurs` (aussi utilisée par la refonte 2027).
import { CarteStyleApporteurs } from "@/components/carte-france/CarteStyleApporteurs";
import type { PresenceRegion } from "@/lib/equipe/presence-par-region";
import { regionsPresentes } from "@/lib/equipe/presence-par-region";

function libelleRegion(r: PresenceRegion): string {
  return r.presents > 0 ? `${r.nom} : déjà présent` : `${r.nom} : place libre`;
}

export function CarteRegions({ presence }: { presence: ReadonlyArray<PresenceRegion> }) {
  const presentes = regionsPresentes(presence);
  return (
    <CarteStyleApporteurs
      ariaLabel={`Carte de France : ${presentes} région${presentes > 1 ? "s" : ""} avec un collaborateur déjà présent`}
      reperes={presence.flatMap((r) =>
        r.x === null || r.y === null
          ? []
          : [{ slug: r.slug, x: r.x, y: r.y, present: r.presents > 0, libelle: libelleRegion(r) }],
      )}
      pastilles={presence.map((r) => ({
        slug: r.slug,
        nom: r.nom,
        etat: r.presents > 0 ? "present" : "libre",
        precision: r.presents > 0 ? " : déjà présent" : " : place libre",
      }))}
      personnes={presence.flatMap((r) =>
        r.personnes.map((p) => ({
          slug: p.slug,
          texte: `${p.prenom}${p.ville ? ` · ${p.ville}` : ""}`,
          href: `/fr/equipe/${p.slug}`,
        })),
      )}
      legende
      texteVide="Aucun collaborateur n’est encore présenté dans cette zone : toutes les régions sont ouvertes."
    />
  );
}
