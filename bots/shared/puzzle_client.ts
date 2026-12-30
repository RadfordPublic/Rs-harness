// The headless game client, able to see and play a clue's puzzle box. Runs in place of runner.ts, from server/webclient and with HOME set
// (see client.ps1 in the repo above):   bun ../../bots/shared/puzzle_client.ts <bot>
// While the box is open its 25 item ids (-1 for the blank) are in `(sdk.getState() as any).puzzle`, else null; sdk.sendUseItem(slot, 5, 6980) slides a tile.
import '../../server/webclient/src/lite/dom-shim';   // must be first
import IfType from '../../server/webclient/src/config/IfType';
import { ClientProt } from '../../server/webclient/src/io/ClientProt';
import { ServerProt } from '../../server/webclient/src/io/ServerProt';
import { LiteClient } from '../../server/webclient/src/lite/LiteClient';
import { SceneLite } from '../../server/webclient/src/lite/world/SceneLite';

export const PUZZLE = 6976, BOARD = 6980;   // trail_puzzle and trail_puzzle:com_2 in server/content/pack/interface.pack
export const PANEL = 11126, PANEL_BOARD = 11130;   // reinitialisation_puzzle and its com_3, the control panel of Monkey Madness
const BOARDS = new Map([[PUZZLE, BOARD], [PANEL, PANEL_BOARD]]);
const client = LiteClient.prototype, use = client.useInventoryItem, collect = client.collectBotState;
/** Only right while this client's own interface table is active. */
const board = (com: number) => Array.from(IfType.list[com]?.linkObjType ?? [], v => v - 1);

// The stock client sends every window but the pack an INV_BUTTON, and the board only answers to OPHELD5.
client.useInventoryItem = function (slot, op, com) {
    if (com !== BOARD && com !== PANEL_BOARD || op !== 5) return use.call(this, slot, op, com);
    this.activate();
    const id = board(com)[slot] ?? -1;
    if (!this.isInGame() || id < 0) return false;
    this.writeOpcode(ClientProt.OPHELD5);
    this.out.p2(id); this.out.p2(slot); this.out.p2(com);
    return true;
};
/** The flashing arrow over a spot on the ground, which the stock client throws away: `arrow` in the state, null when there is none. */
const arrows = new WeakMap<LiteClient, { x: number; z: number } | null>(), read = new WeakMap<LiteClient, number>(), activate = client.activate;
client.activate = function () {
    activate.call(this);
    const c = this as any, d = c.conn?.in;   // dispatch() activates first, with the packet whole and unread
    if (c.ptype0 !== ServerProt.HINT_ARROW || c.ptype !== -1 || !d || d.pos !== 0 || read.get(this) === c.packetsReceived) return;
    read.set(this, c.packetsReceived);   // once per packet: afterwards the buffer already holds the next one
    arrows.set(this, d.data[0] >= 2 && d.data[0] <= 6 ? { x: d.data[1] << 8 | d.data[2], z: d.data[3] << 8 | d.data[4] } : null);
};
client.collectBotState = function (tick) {
    const state = collect.call(this, tick);
    return state && Object.assign(state, { puzzle: BOARDS.has(this.mainModalId) ? board(BOARDS.get(this.mainModalId)!) : null, arrow: arrows.get(this) ?? null });
};

// Over water (bridges, the fishing platform) the map keeps things one floor above the one the game talks about. The stock client forgets that
// for what it lists and for doors that open, so it goes on walking around a door that stands open.
const scene = SceneLite.prototype as any, { addLoc, delLoc, valueAt, clearZoneOverlay } = scene;
const raw = (s: any, level: number, x: number, z: number) => level < 3 && (s.index.mapFlags(1, x, z) & 2) ? level + 1 : level;
scene.addLoc = function (level: number, x: number, z: number, ...rest: number[]) { return addLoc.call(this, raw(this, level, x, z), x, z, ...rest); };
scene.delLoc = function (level: number, x: number, z: number, shape: number) { return delLoc.call(this, raw(this, level, x, z), x, z, shape); };
scene.valueAt = function (layer: number, level: number, x: number, z: number) { return valueAt.call(this, layer, raw(this, level, this.baseX + x, this.baseZ + z), x, z); };
scene.clearZoneOverlay = function (level: number, x: number, z: number) { clearZoneOverlay.call(this, level, x, z); if (level < 3) clearZoneOverlay.call(this, level + 1, x, z); };

if (import.meta.main) await import('../../server/webclient/src/lite/runner');   // takes the bot's name from the command line
