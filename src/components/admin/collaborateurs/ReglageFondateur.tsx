// Écran « Page fondateur » : contenus fournis par Williams. Composant serveur, `<form>` natif.
// Tout administrateur LIT ; seul le `super_admin` ÉCRIT (revérifié dans l'action).
// Tout est vide par défaut : un bloc vide n'est pas affiché sur la page publique.

import { redirect } from "next/navigation";

import { contenuVersTextes } from "@/lib/equipe/fondateur/formulaire";
import { lireContenuFondateurServeur } from "@/server/equipe/fondateur-serveur";
import { enregistrerContenuFondateurAction } from "@/server/actions/equipe/fondateur";
import { formatJourIsoParis } from "@/lib/format-date-fr";

interface Props {
  peutEcrire: boolean;
  /** Adresse de cet écran, pour revenir après l'enregistrement. */
  retour?: string;
  erreur?: string | undefined;
  enregistre?: boolean;
}

const BLOCS: ReadonlyArray<{ nom: string; titre: string; aide: string; lignes: number }> = [
  {
    nom: "parcours",
    titre: "Parcours",
    aide: "Une ligne par étape : période | fonction | effectif maximum (facultatif) | international (oui ou non, facultatif)",
    lignes: 5,
  },
  { nom: "declic", titre: "Déclic", aide: "Un court paragraphe.", lignes: 3 },
  {
    nom: "citations",
    titre: "Citations",
    aide: "Une ligne par citation : texte | date (AAAA-MM-JJ) | contexte",
    lignes: 4,
  },
  {
    nom: "refus",
    titre: "Ce que Williams refuse",
    aide: "Une ligne par refus, trois au plus.",
    lignes: 3,
  },
  {
    nom: "cas",
    titre: "Cas",
    aide: "Une ligne par cas : titre | avant | après | date de l'accord écrit du client (AAAA-MM-JJ, obligatoire)",
    lignes: 4,
  },
  {
    nom: "medias",
    titre: "Médias",
    aide: "Une ligne par média : titre | adresse https://",
    lignes: 3,
  },
  {
    nom: "certifications",
    titre: "Certifications",
    aide: "Une ligne par certification : nom | statut",
    lignes: 3,
  },
  {
    nom: "sameAsPlus",
    titre: "Autres profils (sameAs)",
    aide: "Une adresse https:// par ligne.",
    lignes: 3,
  },
  {
    nom: "photoHeros",
    titre: "Photo d'en-tête",
    aide: "Une ligne : nom du fichier de public/images, sans extension | texte alternatif",
    lignes: 2,
  },
  {
    nom: "effectifs",
    titre: "Effectifs",
    aide: "Une ligne : collaborateurs | rôles | régions (nombres réels, sinon laisser vide)",
    lignes: 2,
  },
];

export async function ReglageFondateur({ peutEcrire, retour, erreur, enregistre }: Props) {
  // Lecture réservée au super administrateur : sans droit d'écriture, on ne lit même pas la base.
  const { contenu, updatedAt } = peutEcrire
    ? await lireContenuFondateurServeur()
    : { contenu: null, updatedAt: null };
  const textes = contenu ? contenuVersTextes(contenu) : {};
  const base = retour ?? "";

  async function enregistrer(fd: FormData) {
    "use server";
    const r = await enregistrerContenuFondateurAction(null, fd);
    redirect(r.ok ? `${base}?ok=1` : `${base}?erreur=${encodeURIComponent(r.erreur)}`);
  }

  return (
    <section data-bloc="page-fondateur" className="space-y-4">
      <p>
        Ces contenus alimentent la page de Williams. Un bloc laissé vide n&apos;apparaît pas sur le
        site. Rien n&apos;est affiché tant que vous ne l&apos;avez pas renseigné.
      </p>
      {updatedAt ? <p>Dernière modification : {formatJourIsoParis(updatedAt)}.</p> : null}
      {enregistre ? <p role="status">Contenu enregistré.</p> : null}
      {erreur ? <p role="alert">{erreur}</p> : null}
      {peutEcrire ? (
        <form action={enregistrer} className="space-y-4">
          {BLOCS.map((b) => (
            <label key={b.nom} className="block">
              <span className="font-medium">{b.titre}</span>
              <span className="block text-sm">{b.aide}</span>
              <textarea
                name={b.nom}
                rows={b.lignes}
                defaultValue={textes[b.nom] ?? ""}
                className="block w-full"
              />
            </label>
          ))}
          <button type="submit" className="underline">
            Enregistrer
          </button>
        </form>
      ) : (
        <p>Lecture seule : seul un super administrateur peut modifier ces contenus.</p>
      )}
    </section>
  );
}
