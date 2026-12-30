/**
 * Backlinks : la peau du nouveau dessin, posée SANS `consoleDessinActif()`.
 *
 * Exception voulue à la consigne écrite dans `PeauConsole` : cette page passe au nouveau dessin
 * sans aucun réglage. La feuille `console-dessin.css` ne vise que `.console-dessin` et
 * `.console-tiroir` : aucune autre page ne change, et les pages apporteurs restent sous leur
 * propre interrupteur.
 */
import { PeauConsole } from "@/components/admin/ui/console";

export default function BacklinksLayout({ children }: { children: React.ReactNode }) {
  return <PeauConsole className="admin-ton-dossier">{children}</PeauConsole>;
}
