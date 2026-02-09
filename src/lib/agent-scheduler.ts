import fs from 'fs';
import path from 'path';
import { getWallet, getBalance, getSwapTransaction, sendTransaction, SOL_MINT } from './solana';
import { loadAgentState, saveAgentState, updateAgentState } from './agent-state';
import { loadHoldings, saveHoldings } from './portfolio';
import { generateReport, Report } from './report-generator';

const VOTES_FILE = path.join(process.cwd(), 'data', 'votes.json');

// Types
type VoteType = 'YES' | 'NO';

interface Vote {
    reportId: string;
    vote: VoteType;
    timestamp: number;
}

// Helpers
function loadVotes(): Vote[] {
    try {
        if (!fs.existsSync(VOTES_FILE)) return [];
        return JSON.parse(fs.readFileSync(VOTES_FILE, 'utf-8'));
    } catch { return []; }
}

// Core Logic

export async function startAgentLoop() {
    console.log("Starting Agent State Machine...");

    // Recover from crash which left state as "Generating Report"
    const state = loadAgentState();
    if (state.status === 'Generating Report') {
        console.warn("[Agent] Detected stuck 'Generating Report' state. Resetting to Idle.");
        updateAgentState({ status: 'Idle', activeReportId: null });
    } else {
        console.log(`[Agent] Current Status: ${state.status}`);
        if (state.activeReportId) {
            const label = (state.status === 'Voting Open' || state.status === 'Waiting for Votes')
                ? 'Active Report'
                : 'Last Processed Report';
            console.log(`[Agent] ${label}: ${state.activeReportId}`);
        }
    }

    // Poll every 5 seconds
    setInterval(checkState, 5000);

    // Run immediately
    checkState();
}

let isRunning = false;

let lastLogTime = 0;

async function checkState() {
    if (isRunning) return;
    isRunning = true;
    try {
        const state = loadAgentState();

        // 1. GENERATE REPORT (If Idle or time to start)
        // 1. GENERATE REPORT (If Idle)
        if (state.status === 'Idle') {
            await generateNewReport();
            return;
        }

        // 2. WAITING FOR FIRST VOTE
        // If votingEndTime is NULL and status is Waiting for Votes
        if (state.status === 'Waiting for Votes' && state.votingEndTime === null) {
            // Check if votes exist (Self-Correction for Deadlock)
            const votes = loadVotes().filter(v => v.reportId === state.activeReportId);
            if (votes.length > 0) {
                console.log("[Agent] Found existing votes. Starting timer from first vote...");
                const firstVoteTime = Math.min(...votes.map(v => v.timestamp));
                const endTime = firstVoteTime + (5 * 60 * 1000);
                updateAgentState({
                    votingEndTime: endTime,
                    status: "Voting Open"
                });
                return;
            }

            // Log every 30 seconds
            if (Date.now() - lastLogTime > 30000) {
                console.log(`[Agent] Waiting for first vote on report ${state.activeReportId}...`);
                lastLogTime = Date.now();
            }
            return;
        }

        // 3. VOTING ACTIVE (Timer Running)
        // If votingEndTime is SET, check if it expired.
        if (state.votingEndTime && Date.now() > state.votingEndTime) {
            // Timer expired! Execute.
            await closeVotingAndExecute(state.activeReportId);
            return;
        }

        // 4. COOLDOWN
        // If status is "Cooldown" (we need to detect this, maybe check nextReportTime)
        if (state.nextReportTime && Date.now() > state.nextReportTime) {
            console.log("[Agent] Cooldown finished. Preparing next report...");
            // Reset to Idle to trigger generation
            updateAgentState({
                status: 'Idle',
                activeReportId: null,
                votingEndTime: null,
                nextReportTime: null
            });
            return;
        }

    } catch (e) {
        console.error("[Agent] Loop Error:", e);
    } finally {
        isRunning = false;
    }
}

async function generateNewReport() {
    console.log(`[Agent] Generating new report...`);
    updateAgentState({ status: "Generating Report" });

    try {
        const configDir = path.join(process.cwd(), 'src', 'config');
        const report = await generateReport({
            anthropicApiKey: process.env.ANTHROPIC_API_KEY || '',
            configDir: configDir
        });

        // Save report
        const reportsFile = path.join(process.cwd(), 'data', 'reports.json');
        let reports: Report[] = [];
        try {
            if (fs.existsSync(reportsFile)) {
                reports = JSON.parse(fs.readFileSync(reportsFile, 'utf-8'));
            }
        } catch { }

        reports.unshift(report);
        if (reports.length > 50) reports.splice(50);

        const dataDir = path.dirname(reportsFile);
        if (!fs.existsSync(dataDir)) fs.mkdirSync(dataDir, { recursive: true });
        fs.writeFileSync(reportsFile, JSON.stringify(reports, null, 2));

        console.log(`[Agent] Published report: ${report.symbol}. Waiting for votes.`);

        // Set state to WAITING (votingEndTime = null)
        updateAgentState({
            activeReportId: report.id,
            votingEndTime: null, // Waits for first vote
            status: "Waiting for Votes",
            nextReportTime: null
        });

    } catch (e) {
        console.error("Generation failed:", e);
        updateAgentState({ status: "Error Generating" });
    }
}

async function closeVotingAndExecute(reportId: string) {
    console.log(`[Agent] Time is up for ${reportId}. Executing outcome...`);

    // Find the report object (simplification for this context, ideally we load it)
    const reportsFile = path.join(process.cwd(), 'data', 'reports.json');
    let report: Report | undefined;
    if (fs.existsSync(reportsFile)) {
        const reports = JSON.parse(fs.readFileSync(reportsFile, 'utf-8'));
        report = reports.find((r: any) => r.id === reportId);
    }

    if (!report) {
        console.error("Report not found for execution");
        return;
    }

    updateAgentState({ status: "Executing Trade..." });

    // Tally votes
    const votes = loadVotes().filter(v => v.reportId === reportId);
    const voteCounts = { YES: 0, NO: 0 };
    votes.forEach(v => {
        if (v.vote === 'YES') voteCounts.YES++;
        if (v.vote === 'NO') voteCounts.NO++;
    });

    console.log(`[Agent] Votes - YES: ${voteCounts.YES}, NO: ${voteCounts.NO}`);

    // Determine Outcome
    // Buy Logic: YES > NO
    // Sell Logic: YES > NO
    // If Tie: NO wins (safety)
    const isApproved = voteCounts.YES > voteCounts.NO;

    if (isApproved) {
        if (report.rating === 'BUY') {
            await executeBuy(report);
        } else if (report.rating === 'SELL') {
            await executeSell(report);
        }
    } else {
        console.log(`[Agent] Vote rejected. No action taken.`);
    }

    // Set Cooldown
    const nextTime = Date.now() + (10 * 60 * 1000); // 10 minutes
    updateAgentState({
        status: "Cooldown",
        votingEndTime: null, // Clear voting timer
        nextReportTime: nextTime
    });

    console.log(`[Agent] Cycle complete. Next report at ${new Date(nextTime).toLocaleTimeString()}`);
}

async function executeBuy(report: Report) {
    const wallet = getWallet();
    if (!wallet) return console.error("No wallet available for trading");

    try {
        const holdings = loadHoldings();
        // Update SOL balance (optional but good practice)
        try { holdings.solBalance = await getBalance(wallet.publicKey); } catch { }

        const amountInSol = parseFloat(report.tradeAmount);
        console.log(`[Agent] Executing BUY for ${report.symbol} (${report.ca}) - Amount: ${amountInSol} SOL`);

        const swapRes = await getSwapTransaction(SOL_MINT, report.ca, amountInSol, wallet.publicKey.toString());
        if (swapRes) {
            const txid = await sendTransaction(wallet, swapRes.txn);
            if (txid) {
                console.log(`[Agent] Swap successful: ${txid}`);

                const decimals = swapRes.rate.quoteCurrency.decimals;
                const rawAmountOut = BigInt(Math.floor(swapRes.rate.amountOut * Math.pow(10, decimals)));

                const existingToken = holdings.tokens.find(t => t.mint === report.ca);
                if (existingToken) {
                    existingToken.amount = (BigInt(existingToken.amount) + rawAmountOut).toString();
                } else {
                    holdings.tokens.push({
                        mint: report.ca,
                        symbol: report.symbol,
                        amount: rawAmountOut.toString(),
                        decimals: decimals
                    });
                }
                saveHoldings(holdings);
            }
        } else {
            console.warn("[Agent] Failed to get BUY transaction");
        }
    } catch (e) {
        console.error("Buy execution error:", e);
    }
}

async function executeSell(report: Report) {
    const wallet = getWallet();
    if (!wallet) return console.error("No wallet available for trading");

    try {
        const holdings = loadHoldings();
        const tokenIndex = holdings.tokens.findIndex(t => t.mint === report.ca);

        if (tokenIndex > -1) {
            // const token = holdings.tokens[tokenIndex];
            const amountToSellFloat = parseFloat(report.tradeAmount);

            console.log(`[Agent] Executing SELL for ${report.symbol} (${report.ca})`);

            const swapRes = await getSwapTransaction(report.ca, SOL_MINT, amountToSellFloat, wallet.publicKey.toString());
            if (swapRes) {
                const txid = await sendTransaction(wallet, swapRes.txn);
                if (txid) {
                    console.log(`[Agent] Sell successful: ${txid}`);
                    holdings.tokens.splice(tokenIndex, 1);
                    saveHoldings(holdings);
                }
            } else {
                console.warn("[Agent] Failed to get SELL transaction");
            }
        } else {
            console.warn(`[Agent] No holdings found for ${report.symbol}, cannot SELL.`);
        }
    } catch (e) {
        console.error("Sell execution error:", e);
    }
}

export function getAgentStatus() {
    const state = loadAgentState();
    return {
        ...state,
        timeRemaining: state.votingEndTime ? Math.max(0, state.votingEndTime - Date.now()) : 0
    };
}
