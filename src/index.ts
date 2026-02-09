import dotenv from 'dotenv';
// Load environment variables before anything else
dotenv.config();

import { startAgentLoop } from './lib/agent-scheduler';

console.log("OCSE Trader Agent Starting...");

// Error handling for uncaught exceptions
process.on('uncaughtException', (error) => {
    console.error('Uncaught Exception:', error);
});

process.on('unhandledRejection', (reason, promise) => {
    console.error('Unhandled Rejection at:', promise, 'reason:', reason);
});

// Start the agent loop
startAgentLoop().catch(console.error);
