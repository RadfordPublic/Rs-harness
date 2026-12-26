// Asks Claude Code for one JSON answer on the user's plan. No tools, settings, MCP or saved session: it can only return text.
// Callers must check what comes back; the model may have read chat.
export async function askClaude(model: string, system: string, prompt: string, schema: object, timeout = 120_000): Promise<any> {
    const p = Bun.spawn(['claude', '-p', '--model', model, '--tools', '', '--strict-mcp-config', '--setting-sources', '', '--disable-slash-commands', '--no-session-persistence',
        '--output-format', 'json', '--json-schema', JSON.stringify(schema), '--system-prompt', system],
        { cwd: import.meta.dir, env: { ...process.env, PASSWORD: undefined }, stdin: new Blob([prompt]), stdout: 'pipe', stderr: 'ignore' });
    const timer = setTimeout(() => p.kill(), timeout);
    const r = JSON.parse(await new Response(p.stdout).text().finally(() => clearTimeout(timer)));
    if (r.is_error) throw new Error(r.result);
    return r.structured_output;
}
