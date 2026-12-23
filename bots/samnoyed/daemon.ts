// One long-lived controller: runs each cmd.ts dropped in this folder, logs to stdout.
import { runScript } from '../../sdk/runner';
import { existsSync, readFileSync, unlinkSync } from 'fs';
const dir = import.meta.dir, cmd = dir + '/cmd.ts';
const AsyncFn = Object.getPrototypeOf(async () => {}).constructor;

await runScript(async ({ bot, sdk, log }) => {
    console.log('READY');
    while (!existsSync(dir + '/stop')) {
        if (existsSync(cmd)) {
            const code = readFileSync(cmd, 'utf8'); unlinkSync(cmd);
            try { await new AsyncFn('bot', 'sdk', code)(bot, sdk); } catch (e) { console.log('ERR', String(e)); }
            console.log('DONE', new Date().toLocaleTimeString());
        }
        await Bun.sleep(1000);
    }
}, { timeout: 45 * 60_000 });
process.exit(0);
