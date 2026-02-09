import fs from 'fs';
import path from 'path';

const HOLDINGS_FILE = path.join(process.cwd(), 'data', 'holdings.json');

export interface Holding {
    mint: string; // Token mint address
    symbol: string;
    amount: string; // Raw amount as string (lamports/smallest unit)
    decimals: number;
}

export interface HoldingsData {
    solBalance: number;
    tokens: Holding[];
}

export function loadHoldings(): HoldingsData {
    try {
        if (!fs.existsSync(HOLDINGS_FILE)) return { solBalance: 0, tokens: [] };
        return JSON.parse(fs.readFileSync(HOLDINGS_FILE, 'utf-8'));
    } catch { return { solBalance: 0, tokens: [] }; }
}

export function saveHoldings(data: HoldingsData) {
    try {
        // Ensure data directory exists
        const dataDir = path.dirname(HOLDINGS_FILE);
        if (!fs.existsSync(dataDir)) {
            fs.mkdirSync(dataDir, { recursive: true });
        }
        fs.writeFileSync(HOLDINGS_FILE, JSON.stringify(data, null, 4));
    } catch (e) {
        console.error("Failed to save holdings:", e);
    }
}
