// Fiche apporteur : « Nom enregistré au registre ». Composant SERVEUR, même lecture du registre
// que NomEtEntreprise (cache `lireRegistreUneFois`, aucun appel réseau de plus). Données publiques,
// mais la fiche est derrière `voitPii` : le parent ne le rend qu'à ce droit. Rien n'est journalisé.

import { lireRegistreUneFois } from "@/features/apporteurs-reseau/registre-une-fois";

const jour = (iso: string | null | undefined): string | null => {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso ?? "");
  return m ? `${m[3]}/${m[2]}/${m[1]}` : null;
};

function Ligne({ valeur }: { valeur: React.ReactNode }) {
  return (
    <div className="flex flex-wrap justify-between gap-[var(--space-admin-2)] border-b border-[color:var(--color-admin-border)] py-[var(--space-admin-2)] last:border-b-0">
      <span className="text-[color:var(--color-admin-fg-muted)]">Nom enregistré au registre</span>
      <span className="text-right font-medium">{valeur}</span>
    </div>
  );
}

export async function NomRegistre({
  siren,
  siret,
}: {
  siren: string | null;
  siret: string | null;
}) {
  if (!siren && !siret) return <Ligne valeur="—" />;
  const r = await lireRegistreUneFois(siren, siret);
  if (!r.ok) return <Ligne valeur="Registre indisponible" />;
  const e = r.entreprise;
  const nom = e.nomRegistre ?? e.denomination;
  const cessee = jour(e.dateCessationRegistre);
  const etat = e.active ? "active" : cessee ? `cessée le ${cessee}` : "cessée";
  const creation = jour(e.dateCreationRegistre);
  return (
    <Ligne
      valeur={
        <>
          {nom ?? "—"}
          <span className="block font-normal text-[color:var(--color-admin-fg-muted)]">
            {etat}
            {creation ? `, créée le ${creation}` : ""}
          </span>
        </>
      }
    />
  );
}

export function NomRegistreEnCours() {
  return <Ligne valeur="Lecture du registre…" />;
}
