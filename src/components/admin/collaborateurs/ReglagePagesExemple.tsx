// Réglage « Pages d'exemple » (EXEMPLE-1) — composant serveur, `<form>` natif.
// Tout administrateur LIT ; seul le `super_admin` ÉCRIT (revérifié dans l'action).
// Ce n'est pas un écran d'interrupteurs : aucun bouton d'allumage.

import { redirect } from "next/navigation";

import {
  PAGE_EXEMPLE_PAR_DEFAUT,
  lienPageExemple,
  lireSlugsExemple,
} from "@/lib/equipe/page-exemple";
import { lecteurPagesExemple } from "@/server/equipe/page-exemple-serveur";
import { enregistrerPagesExempleAction } from "@/server/actions/equipe/pages-exemple";

interface Props {
  peutEcrire: boolean;
  /** Adresse de la page Collaborateurs, pour revenir après l'enregistrement. */
  retour?: string;
  erreur?: string | undefined;
  enregistre?: boolean;
}

export async function ReglagePagesExemple({ peutEcrire, retour, erreur, enregistre }: Props) {
  const lecteur = lecteurPagesExemple();
  let slugs: string[] = [];
  try {
    slugs = lireSlugsExemple(await lecteur.slugs());
  } catch {
    slugs = [];
  }
  const cible = await lienPageExemple(lecteur);
  const base = retour ?? "";

  async function enregistrer(fd: FormData) {
    "use server";
    const r = await enregistrerPagesExempleAction(null, fd);
    redirect(
      r.ok ? `${base}?exemple=ok` : `${base}?exemple_erreur=${encodeURIComponent(r.erreur)}`,
    );
  }

  return (
    <section data-bloc="pages-exemple" className="mb-4">
      <h2 className="font-medium">Pages d&apos;exemple</h2>
      <p>Liste actuelle : {slugs.length > 0 ? slugs.join(", ") : "vide"}.</p>
      <p>
        Le lien « Voir un exemple de page » mène en ce moment à : <strong>{cible}</strong>
        {cible === PAGE_EXEMPLE_PAR_DEFAUT ? " (page de Williams)" : ""}.
      </p>
      {enregistre ? <p role="status">Réglage enregistré.</p> : null}
      {erreur ? <p role="alert">{erreur}</p> : null}
      {peutEcrire ? (
        <form action={enregistrer} className="mt-2 space-y-2">
          <label className="block">
            Adresses des pages d&apos;exemple, une par ligne (trois au plus)
            <textarea
              name="adresses"
              rows={3}
              defaultValue={slugs.join("\n")}
              className="block w-full"
            />
          </label>
          <p className="text-sm">
            Vide : le lien mène à la page de Williams. Une page non publiée est sautée.
          </p>
          <button type="submit" className="underline">
            Enregistrer
          </button>
        </form>
      ) : null}
    </section>
  );
}
