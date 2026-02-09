/**
 * Test script for massive.com MCP server
 * Spawns the MCP server via uvx and sends a JSON-RPC request
 */
require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });
const { spawn } = require('child_process');
const path = require('path');

const API_KEY = process.env.MASSIVE_API_KEY;
if (!API_KEY) {
    console.error('MASSIVE_API_KEY not found in .env');
    process.exit(1);
}

// Ensure local bin is in PATH for uvx
const localBin = path.join(process.env.USERPROFILE, '.local', 'bin');
process.env.PATH = `${localBin}${path.delimiter}${process.env.PATH}`;

console.log('Spawning MCP server...');
const mcp = spawn('uvx', [
    '--from', 'git+https://github.com/massive-com/mcp_massive@v0.6.0',
    'mcp_massive'
], {
    env: { ...process.env, MASSIVE_API_KEY: API_KEY },
    stdio: ['pipe', 'pipe', 'inherit']
});

let buffer = '';

mcp.stdout.on('data', (data) => {
    buffer += data.toString();

    // Simple JSON-RPC response parsing usually delimited by newlines
    const lines = buffer.split('\n');
    buffer = lines.pop(); // Keep incomplete line

    for (const line of lines) {
        if (!line.trim()) continue;
        try {
            const msg = JSON.parse(line);
            console.log('\nReceived Message:', JSON.stringify(msg, null, 2));

            if (msg.result) {
                console.log('\n✅ Success! MCP server returned data.');
                process.exit(0);
            }
            if (msg.error) {
                console.error('\n❌ MCP Error:', msg.error);
                process.exit(1);
            }
        } catch (e) {
            // Ignore non-JSON lines (though MCP stdio should be strict)
        }
    }
});

// Initialize MCP
const initRequest = {
    jsonrpc: '2.0',
    id: 1,
    method: 'initialize',
    params: {
        protocolVersion: '2024-04-01',
        capabilities: {},
        clientInfo: { name: 'test-client', version: '1.0' }
    }
};

// Send request
setTimeout(() => {
    console.log('Sending initialize request...');
    mcp.stdin.write(JSON.stringify(initRequest) + '\n');
}, 2000);

// If initialize succeeds, we would typically look for tool execution,
// but just initializing proves key validation in many MCP servers.
// Let's also try to list tools if init succeeds.

mcp.on('error', (err) => {
    console.error('Failed to spawn:', err);
});

mcp.on('close', (code) => {
    console.log(`MCP server exited with code ${code}`);
});
