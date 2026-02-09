import fs from 'fs';
import path from 'path';

const STATE_FILE = path.join(process.cwd(), 'data', 'agent-state.json');

export interface AgentState {
    status: string;
    activeReportId: string | null;
    votingEndTime: number | null;
    nextReportTime: number | null;
    lastUpdated: number;
}

const DEFAULT_STATE: AgentState = {
    status: "Idle",
    activeReportId: null,
    votingEndTime: null,
    nextReportTime: null,
    lastUpdated: Date.now()
};

export function loadAgentState(): AgentState {
    try {
        if (!fs.existsSync(STATE_FILE)) {
            saveAgentState(DEFAULT_STATE);
            return DEFAULT_STATE;
        }
        return JSON.parse(fs.readFileSync(STATE_FILE, 'utf-8'));
    } catch {
        return DEFAULT_STATE;
    }
}

export function saveAgentState(state: AgentState) {
    fs.writeFileSync(STATE_FILE, JSON.stringify(state, null, 2));
}

export function updateAgentState(partial: Partial<AgentState>) {
    const current = loadAgentState();
    const newState = { ...current, ...partial, lastUpdated: Date.now() };
    saveAgentState(newState);
}
