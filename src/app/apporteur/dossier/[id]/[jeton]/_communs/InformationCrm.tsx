// L'information « votre contrat et notre logiciel de suivi » (CRM), sous chaque page ouverte de
// l'espace : un titre toujours visible, le détail dans un `<details>` natif fermé. Même contenu que la politique de confidentialité, en français très simple.
// Composant SERVEUR, aucun JavaScript, aucune donnée du dossier, rien à cocher.
//
// ⛔ Lien sans fuite du lien personnel, comme `LiensLegaux` : adresse fixe, aucun `Referer`, nouvel
// onglet.
//
// La marge basse laisse la ligne lisible au-dessus du menu fixé en bas sur téléphone. Sa place sous les
// liens légaux, à la largeur du contenu de chaque cadre, est réglée dans `espace-apporteur.css`.

const TITRE_INFORMATION_CRM =
  "Votre contrat est aussi suivi dans notre logiciel (CRM) : ce qu’il reçoit";

export const TEXTE_INFORMATION_CRM =
  "Quand nous vous envoyons un contrat d’apporteur, notre logiciel de suivi des clients (CRM) reçoit l’état et les dates du contrat, votre type d’activité (particulier ou société) et un code calculé à partir de votre adresse e-mail, jamais l’adresse elle-même. Cela sert à suivre votre contrat et à ne jamais vous démarcher.";

export function InformationCrm(): React.JSX.Element {
  return (
    <div
      data-information-crm=""
      className="text-fg-soft mx-auto w-full max-w-5xl px-4 pb-[calc(8rem+env(safe-area-inset-bottom))] text-[18px] leading-relaxed [overflow-wrap:anywhere] min-[900px]:px-10 min-[900px]:pb-8 print:hidden"
    >
      <details>
        <summary className="min-h-[48px] cursor-pointer py-3">{TITRE_INFORMATION_CRM}</summary>
        <p>{TEXTE_INFORMATION_CRM}</p>
        <a
          href="/fr/politique-confidentialite"
          target="_blank"
          rel="noreferrer noopener"
          referrerPolicy="no-referrer"
          className="inline-flex min-h-[48px] items-center underline underline-offset-4"
        >
          Politique de confidentialité (nouvel onglet)
        </a>
      </details>
    </div>
  );
}
