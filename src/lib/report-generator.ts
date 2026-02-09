import { promises as fs } from 'fs';
import path from 'path';
import Anthropic from '@anthropic-ai/sdk';
import { getWallet, getBalance } from './solana';
import { loadHoldings } from './portfolio';
import { webSearch } from './web-search';

// Definition of Report Interface
export interface Report {
    id: string;
    name: string;
    symbol: string;
    industry: string;
    description: string;
    risks: string;
    performance: string;
    rating: 'BUY' | 'SELL';
    conviction: number;
    tradeAmount: string;
    fullContent: string;
    image: string;
    ca: string;
    timestamp: number;
}

// Pool of xStocks
export const STOCKS = [
    { name: "Tesla xStock", symbol: "TSLAx", ca: "XsDoVfqeBukxuZHWhdvWHBhgEHjGNst4MLodqsJHzoB", image: "https://image.solanatracker.io/proxy?url=https%3A%2F%2Fxstocks-metadata.backed.fi%2Flogos%2Ftokens%2FTSLAx.png" },
    { name: "NVIDIA xStock", symbol: "NVDAx", ca: "Xsc9qvGR1efVDFGLrVsmkzv3qi45LTBjeUKSPmx9qEh", image: "https://image.solanatracker.io/proxy?url=https%3A%2F%2Fxstocks-metadata.backed.fi%2Flogos%2Ftokens%2FNVDAx.png" },
    { name: "Circle xStock", symbol: "CRCLx", ca: "XsueG8BtpquVJX9LVLLEGuViXUungE6WmK5YZ3p3bd1", image: "https://image.solanatracker.io/proxy?url=https%3A%2F%2Fxstocks-metadata.backed.fi%2Flogos%2Ftokens%2FCRCLx.png" },
    { name: "Alphabet xStock", symbol: "GOOGLx", ca: "XsCPL9dNWBMvFtTmwcCA5v3xWPSMEBCszbQdiLLq6aN", image: "https://image.solanatracker.io/proxy?url=https%3A%2F%2Fxstocks-metadata.backed.fi%2Flogos%2Ftokens%2FGOOGLx.png" },
    { name: "SP500 xStock", symbol: "SPYx", ca: "XsoCS1TfEyfFhfvj8EtZ528L3CaKBDBRqRapnBbDF2W", image: "https://image.solanatracker.io/proxy?url=https%3A%2F%2Fxstocks-metadata.backed.fi%2Flogos%2Ftokens%2FSPYx.png" },
    { name: "Nasdaq xStock", symbol: "QQQx", ca: "Xs8S1uUs1zvS2p7iwtsG3b6fkhpvmwz4GYU3gWAmWHZ", image: "https://image.solanatracker.io/proxy?url=https%3A%2F%2Fxstocks-metadata.backed.fi%2Flogos%2Ftokens%2FQQQx.png" },
    { name: "MicroStrategy xStock", symbol: "MSTRx", ca: "XsP7xzNPvEHS1m6qfanPUGjNmdnmsLKEoNAnHjdxxyZ", image: "https://image.solanatracker.io/proxy?url=https%3A%2F%2Fxstocks-metadata.backed.fi%2Flogos%2Ftokens%2FMSTRx.png" },
    { name: "Gold xStock", symbol: "GLDx", ca: "Xsv9hRk1z5ystj9MhnA7Lq4vjSsLwzL2nxrwmwtD3re", image: "https://image.solanatracker.io/proxy?url=https%3A%2F%2Fxstocks-metadata.backed.fi%2Flogos%2Ftokens%2FGLDx.png" },
    { name: "Apple xStock", symbol: "AAPLx", ca: "XsbEhLAtcf6HdfpFZ5xEMdqW8nfAvcsP5bdudRLJzJp", image: "https://image.solanatracker.io/proxy?url=https%3A%2F%2Fxstocks-metadata.backed.fi%2Flogos%2Ftokens%2FAAPLx.png" },
    { name: "Coinbase xStock", symbol: "COINx", ca: "Xs7ZdzSHLU9ftNJsii5fCeJhoRWSC32SQGzGQtePxNu", image: "https://image.solanatracker.io/proxy?url=https%3A%2F%2Fxstocks-metadata.backed.fi%2Flogos%2Ftokens%2FCOINx.png" },
    { name: "Amazon.com xStock", symbol: "AMZNx", ca: "Xs3eBt7uRfJX8QUs4suhyU8p2M6DoUDrJyWBa8LLZsg", image: "https://image.solanatracker.io/proxy?url=https%3A%2F%2Fxstocks-metadata.backed.fi%2Flogos%2Ftokens%2FAMZNx.png" },
    { name: "Meta xStock", symbol: "METAx", ca: "Xsa62P5mvPszXL1krVUnU5ar38bBSVcWAB6fmPCo5Zu", image: "https://image.solanatracker.io/proxy?url=https%3A%2F%2Fxstocks-metadata.backed.fi%2Flogos%2Ftokens%2FMETAx.png" },
    { name: "Robinhood xStock", symbol: "HOODx", ca: "XsvNBAYkrDRNhA7wPHQfX3ZUXZyZLdnCQDfHZ56bzpg", image: "https://image.solanatracker.io/proxy?url=https%3A%2F%2Fxstocks-metadata.backed.fi%2Flogos%2Ftokens%2FHOODx.png" },
    { name: "Microsoft xStock", symbol: "MSFTx", ca: "XspzcW1PRtgf6Wj92HCiZdjzKCyFekVD8P5Ueh3dRMX", image: "https://image.solanatracker.io/proxy?url=https%3A%2F%2Fxstocks-metadata.backed.fi%2Flogos%2Ftokens%2FMSFTx.png" },
    { name: "TQQQ xStock", symbol: "TQQQx", ca: "XsjQP3iMAaQ3kQScQKthQpx9ALRbjKAjQtHg6TFomoc", image: "https://image.solanatracker.io/proxy?url=https%3A%2F%2Fxstocks-metadata.backed.fi%2Flogos%2Ftokens%2FTQQQx.png" },
    { name: "Intel xStock", symbol: "INTCx", ca: "XshPgPdXFRWB8tP1j82rebb2Q9rPgGX37RuqzohmArM", image: "https://image.solanatracker.io/proxy?url=https%3A%2F%2Fxstocks-metadata.backed.fi%2Flogos%2Ftokens%2FINTCx.png" },
    { name: "Chevron xStock", symbol: "CVXx", ca: "XsNNMt7WTNA2sV3jrb1NNfNgapxRF5i4i6GcnTRRHts", image: "https://image.solanatracker.io/proxy?url=https%3A%2F%2Fxstocks-metadata.backed.fi%2Flogos%2Ftokens%2FCVXx.png" },
    { name: "Vanguard xStock", symbol: "VTIx", ca: "XsssYEQjzxBCFgvYFFNuhJFBeHNdLWYeUSP8F45cDr9", image: "https://image.solanatracker.io/proxy?url=https%3A%2F%2Fxstocks-metadata.backed.fi%2Flogos%2Ftokens%2FVTIx.png" },
    { name: "Palantir xStock", symbol: "PLTRx", ca: "XsoBhf2ufR8fTyNSjqfU71DYGaE6Z3SUGAidpzriAA4", image: "https://image.solanatracker.io/proxy?url=https%3A%2F%2Fxstocks-metadata.backed.fi%2Flogos%2Ftokens%2FPLTRx.png" },
    { name: "Gamestop xStock", symbol: "GMEx", ca: "Xsf9mBktVB9BSU5kf4nHxPq5hCBJ2j2ui3ecFGxPRGc", image: "https://image.solanatracker.io/proxy?url=https%3A%2F%2Fxstocks-metadata.backed.fi%2Flogos%2Ftokens%2FGMEx.png" },
];

export function generateId(): string {
    return `report_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
}

export async function loadSystemPrompt(configDir: string): Promise<string> {
    try {
        const files = ['IDENTITY.md', 'SOUL.md'];
        let prompt = "";

        for (const file of files) {
            const content = await fs.readFile(path.join(configDir, file), 'utf-8');
            prompt += content + "\n\n";
        }
        return prompt;
    } catch (e) {
        console.error("Error loading system prompt:", e);
        return "You are a helpful financial assistant.";
    }
}

interface GenerateReportOptions {
    anthropicApiKey: string;
    configDir: string;
}

export async function generateReport(options: GenerateReportOptions): Promise<Report> {
    const { anthropicApiKey, configDir } = options;

    if (!anthropicApiKey) {
        throw new Error("Missing ANTHROPIC_API_KEY");
    }

    const anthropic = new Anthropic({
        apiKey: anthropicApiKey,
    });

    // Pick a random stock
    const stock = STOCKS[Math.floor(Math.random() * STOCKS.length)];
    const systemPrompt = await loadSystemPrompt(configDir);

    const wallet = getWallet();
    let solBalance = 0;
    let currentHolding = 0;

    if (wallet) {
        solBalance = await getBalance(wallet.publicKey);
        const holdings = loadHoldings();
        const token = holdings.tokens.find(t => t.mint === stock.ca);
        if (token) {
            currentHolding = Number(token.amount) / Math.pow(10, token.decimals);
        }
    }

    // Perform Web Search for Context
    let searchContext = "No recent news available.";
    try {
        const searchName = stock.name.replace(' xStock', '');
        console.log(`[Reports] Searching web for ${searchName}...`);
        const searchResults = await webSearch(`"${searchName}" stock news analysis price`);
        const parsedResults = JSON.parse(searchResults);
        if (parsedResults.length > 0) {
            searchContext = parsedResults.map((r: any) => `- [${r.title}](${r.url}): ${r.description}`).join('\n');
        }
    } catch (e) {
        console.warn("[Reports] Web search failed:", e);
    }

    const userPrompt = `Generate an equity research report for ${stock.name} (${stock.symbol}).
Current Portfolio Context:
- Available SOL: ${solBalance.toFixed(4)} SOL
- Current Position in ${stock.symbol}: ${currentHolding} tokens

Recent Market News & Context:
${searchContext}

Your response MUST be in valid JSON format with exactly these fields:
{
    "industry": "CATEGORY1 · CATEGORY2 · CATEGORY3",
    "description": "One sentence summary for the table view",
    "risks": "Risk1, Risk2",
    "performance": "Volatile" or "Stable" or "Outperforming",
    "rating": "BUY" or "SELL",
    "conviction": number between 0 and 100 indicating confidence in the rating,
    "fullContent": "Full markdown report with analysis, data points, and your verdict. Include sections like Overview, Key Metrics, Risk Analysis, and Investment Thesis. Keep your signature wit but stay professional. CITE sources from the Recent Market News if applicable."
}

IMPORTANT:
- Return ONLY the JSON object, no other text
- The rating must be exactly "BUY" or "SELL" (do not use "HOLD")
- The performance must be exactly "Volatile", "Stable", or "Outperforming"
- "conviction" must be a number (0-100)
- DO NOT use any emojis in the output - keep it clean and professional
- Use clean section headers like "## Key Metrics" not "## Key Metrics 📊"
- fullContent should be detailed markdown with data-driven analysis based on the provided news context`;

    console.log(`[Reports] Generating report for ${stock.symbol}...`);

    const response = await anthropic.messages.create({
        model: "claude-sonnet-4-20250514",
        max_tokens: 2048,
        system: systemPrompt,
        messages: [{ role: "user", content: userPrompt }]
    });

    const content = response.content[0].type === 'text' ? response.content[0].text : '';

    // Parse the JSON response
    let reportData;
    try {
        // Try to extract JSON from the response (in case there's extra text)
        const jsonMatch = content.match(/\{[\s\S]*\}/);
        if (!jsonMatch) throw new Error("No JSON found in response");
        reportData = JSON.parse(jsonMatch[0]);
    } catch (parseError) {
        console.error('[Reports] Failed to parse AI response:', content);
        throw new Error("Failed to parse AI response");
    }

    // Calculate Trade Amount
    let tradeAmount = "0";
    const conviction = reportData.conviction || 50;

    if (reportData.rating === 'BUY') {
        // Buy Logic: Max 90% of available SOL (minus 0.05 buffer), scaled by conviction
        const availableSol = Math.max(0, solBalance - 0.05);
        const allocation = availableSol * 0.90; // 90% max allocation
        const amount = allocation * (conviction / 100);
        tradeAmount = amount.toFixed(4);
    } else if (reportData.rating === 'SELL') {
        // Sell Logic: Percentage of holding scaled by conviction
        const amount = currentHolding * (conviction / 100);
        tradeAmount = amount.toFixed(4);
    }

    // Create the report object
    const report: Report = {
        id: generateId(),
        name: stock.name,
        symbol: stock.symbol,
        industry: reportData.industry || "TECHNOLOGY",
        description: reportData.description || "AI-generated report",
        risks: reportData.risks || "Market Risk",
        performance: reportData.performance || "Stable",
        rating: reportData.rating || "HOLD",
        conviction: conviction,
        tradeAmount: tradeAmount,
        fullContent: reportData.fullContent || "No detailed content available.",
        image: stock.image,
        ca: stock.ca,
        timestamp: Date.now()
    };

    console.log(`[Reports] Successfully generated report for ${stock.symbol}: ${report.rating}`);
    return report;
}
