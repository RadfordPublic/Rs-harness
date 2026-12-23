#!/usr/bin/env bun
// Copies bot folders between this repo's bots/ (tracked in git) and
// rs-sdk/bots/ (where the SDK, CLI and MCP server expect them).
//
//   bun tools/bots-sync.ts save      # rs-sdk/bots/*  -> bots/*
//   bun tools/bots-sync.ts restore   # bots/*         -> rs-sdk/bots/*
//
// rs-sdk/bots/ is the live copy, so restore never replaces a file that is newer there.
// Runtime files (logs, pids, progress, STOP/GREEN-style flags) stay where the bots run.
// bot.env (account password) is copied too, but .gitignore keeps it out of git.
import { copyFile, mkdir, readFile, readdir, stat } from 'fs/promises';
import { existsSync } from 'fs';
import { dirname, join } from 'path';

const root = join(import.meta.dir, '..');
const harnessBots = join(root, 'bots');
const sdkBots = join(root, 'rs-sdk', 'bots');

const mode = process.argv[2];
if (mode !== 'save' && mode !== 'restore') {
    console.error('Usage: bun tools/bots-sync.ts <save|restore>');
    process.exit(1);
}
if (!existsSync(sdkBots)) {
    console.error('rs-sdk/ is missing. Run the setup script first.');
    process.exit(1);
}

// Keep in step with the "Bot runtime files" section of .gitignore.
const isRuntime = (name: string) =>
    /\.(log|pid|out|tmp|bad)$/.test(name) || /progress\.json$/.test(name) || /^[A-Z][A-Z_]*$/.test(name) || name.startsWith('.done_');

async function* files(dir: string, rel = ''): AsyncGenerator<string> {
    for (const e of await readdir(join(dir, rel), { withFileTypes: true })) {
        if (e.name === 'node_modules') continue;
        const path = join(rel, e.name);
        if (e.isDirectory()) yield* files(dir, path);
        else if (!isRuntime(e.name)) yield path;
    }
}

const [from, to] = mode === 'save' ? [sdkBots, harnessBots] : [harnessBots, sdkBots];
const entries = existsSync(from) ? await readdir(from, { withFileTypes: true }) : [];
const bots = entries.filter(e => e.isDirectory() && !e.name.startsWith('_') && !e.name.startsWith('.'));

for (const bot of bots) {
    let copied = 0;
    for await (const file of files(join(from, bot.name))) {
        const src = join(from, bot.name, file);
        const dst = join(to, bot.name, file);
        if (existsSync(dst)) {
            if ((await readFile(src)).equals(await readFile(dst))) continue;
            if (mode === 'restore' && (await stat(dst)).mtimeMs > (await stat(src)).mtimeMs) {
                console.warn(`kept newer rs-sdk/bots/${bot.name}/${file.replaceAll('\\', '/')} (run "save" to keep it in git)`);
                continue;
            }
        }
        await mkdir(dirname(dst), { recursive: true });
        await copyFile(src, dst);
        copied++;
    }
    console.log(`${mode === 'save' ? 'saved' : 'restored'} ${bot.name} (${copied} changed)`);
}
if (bots.length === 0) console.log('No bots to copy.');
