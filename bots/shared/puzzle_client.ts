// The headless game client, able to see and play a clue's puzzle box. Runs in place of runner.ts, from server/webclient and with HOME set
// (see client.ps1 in the repo above):   bun ../../bots/shared/puzzle_client.ts <bot>
// While the box is open its 25 item ids (-1 for the blank) are in `(sdk.getState() as any).puzzle`, else null; sdk.sendUseItem(slot, 5, 6980) slides a tile.
import '../../server/webclient/src/lite/dom-shim';   // must be first
import IfType from '../../server/webclient/src/config/IfType';
import { ClientProt } from '../../server/webclient/src/io/ClientProt';
import { LiteClient } from '../../server/webclient/src/lite/LiteClient';

export const PUZZLE = 6976, BOARD = 6980;   // trail_puzzle and trail_puzzle:com_2 in server/content/pack/interface.pack
const client = LiteClient.prototype, use = client.useInventoryItem, collect = client.collectBotState;
/** Only right while this client's own interface table is active. */
const board = () => Array.from(IfType.list[BOARD]?.linkObjType ?? [], v => v - 1);

// The stock client sends every window but the pack an INV_BUTTON, and the board only answers to OPHELD5.
client.useInventoryItem = function (slot, op, com) {
    if (com !== BOARD || op !== 5) return use.call(this, slot, op, com);
    this.activate();
    const id = board()[slot] ?? -1;
    if (!this.isInGame() || id < 0) return false;
    this.writeOpcode(ClientProt.OPHELD5);
    this.out.p2(id); this.out.p2(slot); this.out.p2(BOARD);
    return true;
};
client.collectBotState = function (tick) {
    const state = collect.call(this, tick);
    return state && Object.assign(state, { puzzle: this.mainModalId === PUZZLE ? board() : null });
};

if (import.meta.main) await import('../../server/webclient/src/lite/runner');   // takes the bot's name from the command line
