/**
 * @file ProjectVelocity/velocity-engine.js
 * @description Pure headless prompt-template and watchlist state engine for Project Velocity.
 * Zero DOM dependencies — runnable in browsers (ES modules) and Node.js tests.
 */

export const STORAGE_KEY = 'project_velocity_v1';

export const PROMPT_TEMPLATES = Object.freeze({
    'morning-scan': `Act as a senior quantitative analyst specializing in short-term momentum and velocity trading.
Review the raw market overview and top movers below. Identify the top 3 high-conviction setups with:
1. Catalyst & relative volume check
2. Key support / entry zone
3. Profit target & hard stop-loss level

--- RAW DATA ---
{{DATA}}`,
    'deep-dive': `Act as a trade strategist. I am considering a short-term velocity trade on [Ticker Symbol].
Using the fundamentals and technical data below, evaluate:
1. Bull case vs Bear case
2. Liquidity, float, and event risk (earnings/macro)
3. Suggested position sizing and staged exit plan

--- RAW DATA ---
{{DATA}}`,
    'risk-analysis': `Act as a risk analyst. I am currently holding [Ticker Symbol].
Audit my exposure using the data below and provide:
1. Downside invalidation trigger
2. Trailing stop adjustment levels
3. Correlation / sector concentration warnings

--- RAW DATA ---
{{DATA}}`
});

export const DEFAULT_WATCHLIST = Object.freeze([
    { id: 'w1', ticker: 'XYZ', status: 'ACTIVE', entry: '$151.10', target: '$165.00' },
    { id: 'w2', ticker: 'ABC', status: 'WATCHING', entry: '--', target: '$95.50' }
]);

export function buildPrompt(templateKey, rawData = '') {
    const tpl = PROMPT_TEMPLATES[templateKey] || PROMPT_TEMPLATES['morning-scan'];
    const trimmed = (rawData || '').trim();
    return tpl.replace('{{DATA}}', trimmed || '[Paste raw data into Data Dropzone]');
}

export class VelocityState {
    constructor() {
        this.rawData = '';
        this.selectedPrompt = 'morning-scan';
        this.aiOutput = '';
        this.watchlist = DEFAULT_WATCHLIST.map(item => ({ ...item }));
    }

    addTicker({ ticker, status = 'WATCHING', entry = '--', target = '--' }) {
        const sym = (ticker || '').trim().toUpperCase();
        if (!sym) return { ok: false, error: 'Ticker symbol is required.' };
        const cleanStatus = status === 'ACTIVE' ? 'ACTIVE' : 'WATCHING';
        const item = {
            id: `w_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
            ticker: sym,
            status: cleanStatus,
            entry: (entry || '--').trim() || '--',
            target: (target || '--').trim() || '--'
        };
        this.watchlist.push(item);
        return { ok: true, item };
    }

    togglePosition(id) {
        const item = this.watchlist.find(w => w.id === id);
        if (!item) return null;
        item.status = item.status === 'ACTIVE' ? 'WATCHING' : 'ACTIVE';
        return item;
    }

    removeTicker(id) {
        const before = this.watchlist.length;
        this.watchlist = this.watchlist.filter(w => w.id !== id);
        return this.watchlist.length < before;
    }

    getPrompt() {
        return buildPrompt(this.selectedPrompt, this.rawData);
    }

    serialize() {
        return JSON.stringify({
            rawData: this.rawData,
            selectedPrompt: this.selectedPrompt,
            aiOutput: this.aiOutput,
            watchlist: this.watchlist
        });
    }

    hydrate(jsonOrObj) {
        const data = typeof jsonOrObj === 'string' ? JSON.parse(jsonOrObj) : jsonOrObj;
        if (!data || typeof data !== 'object') return;
        if (typeof data.rawData === 'string') this.rawData = data.rawData;
        if (typeof data.selectedPrompt === 'string' && PROMPT_TEMPLATES[data.selectedPrompt]) {
            this.selectedPrompt = data.selectedPrompt;
        }
        if (typeof data.aiOutput === 'string') this.aiOutput = data.aiOutput;
        if (Array.isArray(data.watchlist)) this.watchlist = data.watchlist;
    }
}
