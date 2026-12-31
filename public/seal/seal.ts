// The whole lock. Encrypting happens in this browser tab and needs no server.
import {
  timelockEncrypt, timelockDecrypt,
  roundAt, roundTime, Buffer,
  defaultChainInfo as drand,
} from "tlock-js";
import type { ChainClient } from "tlock-js";

// A page can't always reach drand, so the key for a round is handed in by the person opening the letter.
const withKey = (key?: string): ChainClient => ({
  options: { disableBeaconVerification: false, noCache: false },
  chain: () => ({ baseUrl: "", info: async () => drand }),
  latest: async () => { throw new Error("not needed"); },
  get: async (round: number) => {
    if (!key) throw new Error("no key yet");
    const bytes = Buffer.from(key, "hex");
    const hash = await crypto.subtle.digest("SHA-256", bytes);
    return { round, signature: key, randomness: Buffer.from(hash).toString("hex") };
  },
} as unknown as ChainClient);
const client = withKey();

export async function seal(
  letter: string,
  opens: number
) {
  const round = roundAt(opens, drand);
  return timelockEncrypt(
    round,
    Buffer.from(letter),
    client
  );
}

export async function open(
  sealed: string,
  key?: string
) {
  const letter = await timelockDecrypt(sealed, withKey(key));
  return letter.toString();
}

export const keyUrl = (round: number) => `https://api.drand.sh/${drand.hash}/public/${round}`;
export const opensAt = (round: number) => roundTime(drand, round);

// the round is written in the clear, on the first lines of the sealed text
export function roundOf(sealed: string): number {
  const body = sealed.replace(/-----[^-]+-----/g, "").replace(/\s/g, "");
  const m = /-> tlock (\d+) ([0-9a-f]+)/.exec(atob(body.slice(0, 400)));
  if (!m || m[2] !== drand.hash) throw new Error("not a sealed letter");
  return Number(m[1]);
}
