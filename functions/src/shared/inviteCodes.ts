import { randomInt } from "node:crypto";
import { db } from "./firebase";
import { asString } from "./guards";
import { paths } from "./paths";

/** Alphabet et longueur des codes de l'app (invite_code_generator.dart). */
const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const LENGTH = 6;
const MAX_TRIES = 5;

const newInviteCode = (): string =>
  Array.from({ length: LENGTH }, () => ALPHABET[randomInt(ALPHABET.length)]).join("");

/** Le code est-il le code **actuel** du groupe ? Un document `invite_codes`
 *  peut survivre à une régénération, ou avoir été créé en cachette par un
 *  membre avant son exclusion : il ne doit plus ouvrir le groupe. */
export const isCurrentInviteCode = (group: FirebaseFirestore.DocumentData | undefined, code: string): boolean =>
  asString(group?.inviteCode) === code;

/** Remplace le code d'invitation du groupe (l'ancien cesse de fonctionner).
 *  Ne fait rien si le groupe n'existe plus. */
export async function rotateInviteCode(groupId: string): Promise<void> {
  const groupRef = db().doc(paths.group(groupId));
  for (let i = 0; i < MAX_TRIES; i++) {
    const code = newInviteCode();
    const codeRef = db().doc(paths.inviteCode(code));
    const done = await db().runTransaction(async (tx) => {
      const group = (await tx.get(groupRef)).data();
      if (!group) return true;
      if ((await tx.get(codeRef)).exists) return false; // collision : autre code
      const oldCode = asString(group.inviteCode);
      const oldRef = oldCode ? db().doc(paths.inviteCode(oldCode)) : undefined;
      const oldBelongsHere = oldRef && (await tx.get(oldRef)).data()?.groupId === groupId;
      if (oldRef && oldBelongsHere) tx.delete(oldRef);
      tx.update(groupRef, { inviteCode: code });
      tx.set(codeRef, {
        groupId,
        groupName: asString(group.name) ?? null,
        groupEmoji: asString(group.emoji) ?? null,
      });
      return true;
    });
    if (done) return;
  }
  throw new Error("Aucun code d'invitation libre");
}
