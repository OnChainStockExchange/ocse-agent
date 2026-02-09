/**
 * OCSE Trader - Stock Lookup Script (MCP Wrapper)
 * 
 * Uses massive.com MCP (via uvx) to fetch stock data
 * 
 * Usage: node check-stock.js AAPL
 */

require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });
const { spawn } = require('child_process');
const path = require('path');

// Ensure local bin is in PATH for uvx
const localBin = path.join(process.env.USERPROFILE, '.local', 'bin');
process.env.PATH = `${localBin}${path.delimiter}${process.env.PATH}`;

const API_KEY = process.env.MASSIVE_API_KEY;
if (!API_KEY) {
    console.error('❌ Error: MASSIVE_API_KEY not set in .env file');
    process.exit(1);
}

const args = process.argv.slice(2);
const ticker = args[0] || 'AAPL';

console.log(`\n📈 Fetching data for ${ticker.toUpperCase()} via massive.com MCP...\n`);

const mcp = spawn('uvx', [
    '--from', 'git+https://github.com/massive-com/mcp_massive@v0.6.0',
    'mcp_massive'
], {
    env: { ...process.env, MASSIVE_API_KEY: API_KEY },
    stdio: ['pipe', 'pipe', 'inherit']
});

let buffer = '';
let initialized = false;

// Format yesterday's date YYYY-MM-DD
const yesterday = new Date();
yesterday.setDate(yesterday.getDate() - 1); // Use yesterday to ensure closed candle data
const dateStr = yesterday.toISOString().split('T')[0];

mcp.stdout.on('data', (data) => {
    buffer += data.toString();
    const lines = buffer.split('\n');
    buffer = lines.pop();

    for (const line of lines) {
        if (!line.trim()) continue;
        try {
            const msg = JSON.parse(line);

            if (msg.id === 1 && msg.result) {
                initialized = true;
                const toolCall = {
                    jsonrpc: '2.0',
                    id: 2,
                    method: 'tools/call',
                    params: {
                        name: 'get_aggs',
                        arguments: {
                            ticker: ticker.toUpperCase(),
                            multiplier: 1,
                            timespan: 'day',
                            from_: dateStr,
                            to: dateStr
                        }
                    }
                };
                mcp.stdin.write(JSON.stringify(toolCall) + '\n');
            }
            else if (msg.id === 2) {
                if (msg.error) {
                    console.error('❌ MCP Error:', msg.error.message);
                } else {
                    const content = msg.result.content[0];
                    if (content.type === 'text') {
                        try {
                            const rawText = content.text.trim();
                            // Attempt to parse CSV response from massive.com MCP
                            // Format: v,vw,o,c,h,l,t,n\n<values>

                            const rows = rawText.split('\n');
                            let dataRow = rows.find(r => r.match(/^\d/)); // Find row starting with number

                            if (dataRow) {
                                // v,vw,o,c,h,l,t,n
                                const parts = dataRow.split(',');

                                console.log('═══════════════════════════════════════');
                                console.log(`  ${ticker.toUpperCase()} - Historical Data (${dateStr})`);
                                console.log('═══════════════════════════════════════');
                                console.log(`  Open:   $${parts[2]}`); // o
                                console.log(`  High:   $${parts[4]}`); // h
                                console.log(`  Low:    $${parts[5]}`); // l
                                console.log(`  Close:  $${parts[3]}`); // c
                                console.log(`  Volume: ${parseFloat(parts[0]).toLocaleString()}`); // v
                                console.log(`  VWAP:   $${parseFloat(parts[1]).toFixed(2)}`); // vw
                                console.log('═══════════════════════════════════════\n');
                            } else if (rawText.startsWith('v,vw')) {
                                console.log('  No data returned for this date.');
                            } else {
                                // Fallback to printing raw text if it's not the expected CSV
                                console.log('  Data:', rawText);
                            }
                        } catch (e) {
                            console.log('  Error parsing data:', content.text);
                        }
                    }
                }
                process.exit(0);
            }
        } catch (e) { }
    }
});

const initRequest = {
    jsonrpc: '2.0',
    id: 1,
    method: 'initialize',
    params: {
        protocolVersion: '2024-04-01',
        capabilities: {},
        clientInfo: { name: 'ocse-trader', version: '1.0' }
    }
};

setTimeout(() => {
    mcp.stdin.write(JSON.stringify(initRequest) + '\n');
}, 1000);

setTimeout(() => {
    if (!initialized) {
        console.error('❌ Timeout waiting for MCP');
        process.exit(1);
    }
}, 15000);
