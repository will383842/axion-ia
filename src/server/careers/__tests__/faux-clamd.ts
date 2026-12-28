/** Antivirus simulé : parle `zINSTREAM` sur un port local, selon l'état choisi par le test. */
import { createServer, type Server, type Socket } from "node:net";

export type EtatSimule = "sain" | "infecte" | "lent" | "absent" | "illisible" | "coupe";

const REPONSES: Record<Exclude<EtatSimule, "absent" | "coupe">, string | null> = {
  sain: "stream: OK",
  infecte: "stream: Signature.Essai FOUND",
  lent: null,
  illisible: "???",
};

export class FauxClamd {
  port = 0;
  /** Fichiers reçus en entier. */
  recus: Buffer[] = [];
  private etat: EtatSimule = "sain";
  private serveur: Server | null = null;
  private readonly sockets = new Set<Socket>();

  async demarrer(): Promise<void> {
    if (this.serveur) return;
    const serveur = createServer((s) => this.servir(s));
    await new Promise<void>((r) => serveur.listen(this.port, "127.0.0.1", r));
    this.serveur = serveur;
    this.port = (serveur.address() as { port: number }).port;
  }

  async arreter(): Promise<void> {
    const serveur = this.serveur;
    this.serveur = null;
    for (const s of this.sockets) s.destroy();
    if (serveur) await new Promise<void>((r) => serveur.close(() => r()));
  }

  /** « absent » ferme le port ; les autres états le rouvrent. */
  async passer(etat: EtatSimule): Promise<void> {
    this.etat = etat;
    if (etat === "absent") await this.arreter();
    else await this.demarrer();
  }

  private servir(socket: Socket): void {
    this.sockets.add(socket);
    socket.on("close", () => this.sockets.delete(socket));
    socket.on("error", () => undefined);
    let tampon = Buffer.alloc(0);
    socket.on("data", (d) => {
      // Coupure en plein envoi, comme clamd devant un fichier trop gros : la réponse se perd.
      if (this.etat === "coupe") return void socket.resetAndDestroy();
      tampon = Buffer.concat([tampon, d]);
      let pos = "zINSTREAM\0".length;
      const blocs: Buffer[] = [];
      while (pos + 4 <= tampon.length) {
        const n = tampon.readUInt32BE(pos);
        if (n === 0) {
          this.recus.push(Buffer.concat(blocs));
          const reponse = this.etat === "absent" ? null : REPONSES[this.etat];
          if (reponse !== null) socket.end(`${reponse}\0`);
          return;
        }
        if (pos + 4 + n > tampon.length) return;
        blocs.push(tampon.subarray(pos + 4, pos + 4 + n));
        pos += 4 + n;
      }
    });
  }
}
