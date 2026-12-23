import type { BotSDK } from '../../sdk';
import { loadProgress, saveProgress } from './progress';

/** [seconds, x, z, hp, food] and [seconds, kind, what the bot decided]. Replayed by tools/highlights. */
export type Trip = { title: string; at: string; path: [number, number, number, number, number][]; notes: [number, string, string][]; outcome: string };
const KEEP = 6;

/** Records where a bot goes and why, until stop(). `file` must end in progress.json so it stays out of git. */
export function recordTrip(sdk: BotSDK, file: string, food: RegExp) {
    const trip: Trip = { title: '', at: new Date().toISOString(), path: [], notes: [], outcome: '' };
    const t0 = Date.now(), now = () => Math.round((Date.now() - t0) / 100) / 10;
    const timer = setInterval(() => {
        const s = sdk.getState();
        if (!s?.player) return;
        const { worldX: x, worldZ: z, hp } = s.player, n = s.inventory.filter(i => food.test(i.name)).length, last = trip.path.at(-1);
        if (!last || last[1] !== x || last[2] !== z || last[3] !== hp || last[4] !== n) trip.path.push([now(), x, z, hp, n]);
    }, 1200);
    return {
        title: (t: string) => { trip.title = t; },
        note: (kind: string, text: string) => { trip.notes.push([now(), kind, text]); },
        stop(outcome: string) {
            clearInterval(timer);
            trip.outcome = outcome;
            const old = loadProgress(file, { trips: [] as Trip[] });
            saveProgress(file, { trips: [trip, ...old.trips].slice(0, KEEP) });
        },
    };
}
