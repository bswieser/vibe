/**
 * @file kanban/kanban-engine.js
 * @description Pure headless state engine for the Standalone Kanban Board.
 * Zero DOM dependencies — safe to import in Node.js tests and browser ES modules.
 */

export const STORAGE_KEY = 'kanban-v1';

export const DEFAULT_DATE_SETTINGS = Object.freeze({
    warningThreshold: 30,
    dangerThreshold: 0
});

export const PRESET_BACKGROUNDS = Object.freeze([
    Object.freeze({
        label: 'Yosemite Valley',
        url: 'https://images.unsplash.com/photo-1506744626753-1fa44df31c7f?auto=format&fit=crop&w=1920&q=80',
        fallbackGradient: 'linear-gradient(135deg, #1e3a5f 0%, #2d6a8e 45%, #4f8a6e 100%)'
    }),
    Object.freeze({
        label: 'Indigo Dusk',
        url: 'https://images.unsplash.com/photo-1557683316-973673baf926?auto=format&fit=crop&w=1920&q=80',
        fallbackGradient: 'linear-gradient(135deg, #1e1b4b 0%, #4338ca 50%, #7c3aed 100%)'
    }),
    Object.freeze({
        label: 'Minimal Desk',
        url: 'https://images.unsplash.com/photo-1518655048521-f130df041f66?auto=format&fit=crop&w=1920&q=80',
        fallbackGradient: 'linear-gradient(135deg, #334155 0%, #64748b 50%, #94a3b8 100%)'
    }),
    Object.freeze({
        label: 'Starry Night',
        url: 'https://images.unsplash.com/photo-1478760329108-5c3ed9d495a0?auto=format&fit=crop&w=1920&q=80',
        fallbackGradient: 'linear-gradient(135deg, #0f172a 0%, #1e293b 55%, #312e81 100%)'
    }),
    Object.freeze({
        label: 'Ocean Horizon',
        url: 'https://images.unsplash.com/photo-1507525428034-b723cf961d3e?auto=format&fit=crop&w=1920&q=80',
        fallbackGradient: 'linear-gradient(135deg, #0c4a6e 0%, #0284c7 50%, #38bdf8 100%)'
    })
]);

export const DEFAULT_BG = PRESET_BACKGROUNDS[0].url;
export const NEW_PROJECT_BG = PRESET_BACKGROUNDS[1].url;

/**
 * Generates a short random identifier.
 * @param {string} [prefix]
 * @param {() => number} [rng]
 */
export function generateId(prefix = '', rng = Math.random) {
    const raw = Math.floor(rng() * 1e12).toString(36).padStart(7, '0').slice(0, 9);
    return prefix ? `${prefix}-${raw}` : raw;
}

/**
 * Resolves a CSS fallback gradient for a background URL.
 * @param {string} bgUrl
 */
export function getFallbackGradient(bgUrl) {
    const match = PRESET_BACKGROUNDS.find(p => p.url === bgUrl);
    return match ? match.fallbackGradient : PRESET_BACKGROUNDS[0].fallbackGradient;
}

/**
 * Parses a YYYY-MM-DD string as local midnight (avoids UTC off-by-one timezone shifts).
 * @param {string} dateString
 * @returns {Date|null}
 */
export function parseLocalDate(dateString) {
    if (typeof dateString !== 'string') return null;
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateString.trim());
    if (!match) return null;
    const year = Number(match[1]);
    const month = Number(match[2]);
    const day = Number(match[3]);
    const dt = new Date(year, month - 1, day);
    if (dt.getFullYear() !== year || dt.getMonth() !== month - 1 || dt.getDate() !== day) {
        return null;
    }
    dt.setHours(0, 0, 0, 0);
    return dt;
}

/**
 * Formats a YYYY-MM-DD date string for display on a card badge.
 * @param {string} dateString
 * @param {string} [locale]
 */
export function formatDate(dateString, locale = undefined) {
    const dt = parseLocalDate(dateString);
    if (!dt) return '';
    return dt.toLocaleDateString(locale, { month: 'short', day: 'numeric' });
}

/**
 * Evaluates due-date urgency status ('danger' | 'warning' | 'normal' | 'none') and day delta.
 * @param {string} dateString
 * @param {{ warningThreshold?: number, dangerThreshold?: number }} [dateSettings]
 * @param {Date} [referenceDate]
 */
export function getDueDateStatus(dateString, dateSettings = DEFAULT_DATE_SETTINGS, referenceDate = new Date()) {
    const due = parseLocalDate(dateString);
    if (!due) return { status: 'none', diffDays: null };

    const today = new Date(referenceDate.getFullYear(), referenceDate.getMonth(), referenceDate.getDate());
    const diffDays = Math.round((due.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));

    const danger = Number.isFinite(dateSettings?.dangerThreshold)
        ? dateSettings.dangerThreshold
        : DEFAULT_DATE_SETTINGS.dangerThreshold;
    const warning = Number.isFinite(dateSettings?.warningThreshold)
        ? dateSettings.warningThreshold
        : DEFAULT_DATE_SETTINGS.warningThreshold;

    let status = 'normal';
    if (diffDays <= danger) status = 'danger';
    else if (diffDays <= warning) status = 'warning';

    return { status, diffDays };
}

/**
 * Formats a local Date as YYYY-MM-DD, optionally shifted by offsetDays.
 * @param {number} [offsetDays]
 * @param {Date} [referenceDate]
 * @returns {string}
 */
export function getRelativeDateISO(offsetDays = 0, referenceDate = new Date()) {
    const dt = new Date(
        referenceDate.getFullYear(),
        referenceDate.getMonth(),
        referenceDate.getDate() + Math.trunc(offsetDays)
    );
    const yyyy = String(dt.getFullYear()).padStart(4, '0');
    const mm = String(dt.getMonth() + 1).padStart(2, '0');
    const dd = String(dt.getDate()).padStart(2, '0');
    return `${yyyy}-${mm}-${dd}`;
}

/**
 * Returns a fresh deep copy of the starter projects.
 * @param {Date} [referenceDate]
 */
export function createDefaultProjects(referenceDate = new Date()) {
    return [
        {
            id: 'proj-1',
            title: 'Product Roadmap',
            bgUrl: DEFAULT_BG,
            dateSettings: { ...DEFAULT_DATE_SETTINGS },
            lanes: [
                {
                    id: 'lane-1',
                    title: 'Backlog',
                    cards: [
                        { id: 'card-1', title: 'User authentication', description: 'Implement JWT based auth.', dueDate: getRelativeDateISO(5, referenceDate) },
                        { id: 'card-2', title: 'Payment Gateway', description: 'Stripe integration for subscriptions.', dueDate: '' }
                    ]
                },
                {
                    id: 'lane-2',
                    title: 'In Progress',
                    cards: [
                        { id: 'card-3', title: 'Kanban Drag & Drop', description: 'Build native HTML5 DnD.', dueDate: '' }
                    ]
                },
                {
                    id: 'lane-3',
                    title: 'Done',
                    cards: [
                        { id: 'card-4', title: 'Project setup', description: 'Initial project and styling setup.', dueDate: '' }
                    ]
                }
            ]
        }
    ];
}

export function createInitialState(referenceDate = new Date()) {
    const projects = createDefaultProjects(referenceDate);
    return {
        projects,
        currentProjectId: projects[0].id
    };
}

function normalizeDateSettings(ds) {
    const warning = Number.isFinite(Number(ds?.warningThreshold))
        ? Math.trunc(Number(ds.warningThreshold))
        : DEFAULT_DATE_SETTINGS.warningThreshold;
    const danger = Number.isFinite(Number(ds?.dangerThreshold))
        ? Math.trunc(Number(ds.dangerThreshold))
        : DEFAULT_DATE_SETTINGS.dangerThreshold;
    return { warningThreshold: warning, dangerThreshold: danger };
}

function normalizeCard(card, index) {
    return {
        id: typeof card?.id === 'string' && card.id ? card.id : `card-${index + 1}`,
        title: typeof card?.title === 'string' && card.title.trim() ? card.title : 'Untitled Card',
        description: typeof card?.description === 'string' ? card.description : '',
        dueDate: typeof card?.dueDate === 'string' ? card.dueDate : ''
    };
}

function normalizeLane(lane, index) {
    return {
        id: typeof lane?.id === 'string' && lane.id ? lane.id : `lane-${index + 1}`,
        title: typeof lane?.title === 'string' && lane.title.trim() ? lane.title : `List ${index + 1}`,
        cards: Array.isArray(lane?.cards) ? lane.cards.map(normalizeCard) : []
    };
}

export function normalizeProject(project, index = 0) {
    return {
        id: typeof project?.id === 'string' && project.id ? project.id : `proj-${index + 1}`,
        title: typeof project?.title === 'string' && project.title.trim() ? project.title : `Project ${index + 1}`,
        bgUrl: typeof project?.bgUrl === 'string' ? project.bgUrl : DEFAULT_BG,
        dateSettings: normalizeDateSettings(project?.dateSettings),
        lanes: Array.isArray(project?.lanes) ? project.lanes.map(normalizeLane) : []
    };
}

/**
 * Validates and normalizes persisted state; falls back to defaults if invalid or empty.
 */
export function normalizeState(raw) {
    if (!raw || !Array.isArray(raw.projects) || raw.projects.length === 0) {
        return createInitialState();
    }
    const projects = raw.projects.map(normalizeProject);
    const hasCurrent = projects.some(p => p.id === raw.currentProjectId);
    return {
        projects,
        currentProjectId: hasCurrent ? raw.currentProjectId : projects[0].id
    };
}

export function serializeState(state) {
    return JSON.stringify({
        projects: state.projects,
        currentProjectId: state.currentProjectId
    });
}

/**
 * Produces a formatted JSON backup string suitable for file download.
 */
export function exportBackupJson(state) {
    return JSON.stringify({
        version: 1,
        exportedAt: new Date().toISOString(),
        currentProjectId: state.currentProjectId,
        projects: state.projects
    }, null, 2);
}

/**
 * Validates and normalizes an imported JSON backup string.
 * Rejects malformed JSON or payloads missing a non-empty projects array.
 * @param {string} jsonString
 * @returns {{ ok: true, state: object } | { ok: false, error: string }}
 */
export function parseBackupJson(jsonString) {
    if (typeof jsonString !== 'string' || !jsonString.trim()) {
        return { ok: false, error: 'Backup file is empty.' };
    }
    let parsed;
    try {
        parsed = JSON.parse(jsonString);
    } catch {
        return { ok: false, error: 'Invalid JSON syntax in backup file.' };
    }
    if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.projects) || parsed.projects.length === 0) {
        return { ok: false, error: 'Backup JSON must contain a non-empty "projects" array.' };
    }
    return { ok: true, state: normalizeState(parsed) };
}

export function deserializeState(jsonString) {
    if (typeof jsonString !== 'string' || !jsonString.trim()) {
        return createInitialState();
    }
    try {
        return normalizeState(JSON.parse(jsonString));
    } catch {
        return createInitialState();
    }
}

export function getCurrentProject(state) {
    return state.projects.find(p => p.id === state.currentProjectId) || state.projects[0];
}

export function selectProject(state, projectId) {
    if (!state.projects.some(p => p.id === projectId)) return state;
    return { ...state, currentProjectId: projectId };
}

export function createProject(state, options = {}) {
    const rng = options.rng || Math.random;
    const title = typeof options.title === 'string' && options.title.trim()
        ? options.title.trim()
        : 'New Project';
    const newProject = {
        id: options.id || generateId('proj', rng),
        title,
        bgUrl: typeof options.bgUrl === 'string' ? options.bgUrl : NEW_PROJECT_BG,
        dateSettings: normalizeDateSettings(options.dateSettings),
        lanes: [
            { id: generateId('lane', rng), title: 'To Do', cards: [] },
            { id: generateId('lane', rng), title: 'In Progress', cards: [] },
            { id: generateId('lane', rng), title: 'Done', cards: [] }
        ]
    };
    return {
        projects: [...state.projects, newProject],
        currentProjectId: newProject.id
    };
}

export function updateProject(state, projectId, updates) {
    if (!updates || typeof updates !== 'object') return state;
    let changed = false;
    const projects = state.projects.map(p => {
        if (p.id !== projectId) return p;
        changed = true;
        const nextTitle = typeof updates.title === 'string' && updates.title.trim()
            ? updates.title.trim()
            : p.title;
        const nextBg = typeof updates.bgUrl === 'string' ? updates.bgUrl : p.bgUrl;
        const nextDateSettings = updates.dateSettings
            ? normalizeDateSettings({ ...p.dateSettings, ...updates.dateSettings })
            : p.dateSettings;
        return {
            ...p,
            title: nextTitle,
            bgUrl: nextBg,
            dateSettings: nextDateSettings
        };
    });
    return changed ? { ...state, projects } : state;
}

export function deleteProject(state, projectId) {
    if (state.projects.length <= 1) return state;
    const remaining = state.projects.filter(p => p.id !== projectId);
    if (remaining.length === state.projects.length) return state;
    const nextId = state.currentProjectId === projectId ? remaining[0].id : state.currentProjectId;
    return {
        projects: remaining,
        currentProjectId: nextId
    };
}

function mapCurrentProject(state, fn) {
    const currentId = getCurrentProject(state).id;
    let changed = false;
    const projects = state.projects.map(p => {
        if (p.id !== currentId) return p;
        const next = fn(p);
        if (next !== p) changed = true;
        return next;
    });
    return changed ? { ...state, projects } : state;
}

export function addLane(state, title, options = {}) {
    const trimmed = typeof title === 'string' ? title.trim() : '';
    if (!trimmed) return state;
    const rng = options.rng || Math.random;
    const newLane = {
        id: options.id || generateId('lane', rng),
        title: trimmed,
        cards: []
    };
    return mapCurrentProject(state, proj => ({
        ...proj,
        lanes: [...proj.lanes, newLane]
    }));
}

export function updateLaneTitle(state, laneId, newTitle) {
    const trimmed = typeof newTitle === 'string' ? newTitle.trim() : '';
    if (!trimmed) return state;
    return mapCurrentProject(state, proj => {
        if (!proj.lanes.some(l => l.id === laneId)) return proj;
        return {
            ...proj,
            lanes: proj.lanes.map(l => l.id === laneId ? { ...l, title: trimmed } : l)
        };
    });
}

export function deleteLane(state, laneId) {
    return mapCurrentProject(state, proj => {
        const nextLanes = proj.lanes.filter(l => l.id !== laneId);
        if (nextLanes.length === proj.lanes.length) return proj;
        return { ...proj, lanes: nextLanes };
    });
}

/**
 * Reorders a lane within the current project to targetIndex (clamped to valid bounds).
 */
export function reorderLane(state, laneId, targetIndex) {
    if (!Number.isFinite(targetIndex)) return state;
    return mapCurrentProject(state, proj => {
        const fromIdx = proj.lanes.findIndex(l => l.id === laneId);
        if (fromIdx === -1) return proj;
        const toIdx = Math.max(0, Math.min(proj.lanes.length - 1, Math.trunc(targetIndex)));
        if (toIdx === fromIdx) return proj;
        const lanes = [...proj.lanes];
        const [moved] = lanes.splice(fromIdx, 1);
        lanes.splice(toIdx, 0, moved);
        return { ...proj, lanes };
    });
}

/**
 * Evaluates whether a card matches the active search query and due-soon/overdue filter.
 */
export function cardMatchesFilter(card, filter = {}, dateSettings = DEFAULT_DATE_SETTINGS, referenceDate = new Date()) {
    const query = typeof filter?.query === 'string' ? filter.query.trim().toLowerCase() : '';
    if (query) {
        const title = (card?.title || '').toLowerCase();
        const desc = (card?.description || '').toLowerCase();
        if (!title.includes(query) && !desc.includes(query)) {
            return false;
        }
    }
    if (filter?.dueSoonOnly) {
        const { status } = getDueDateStatus(card?.dueDate, dateSettings, referenceDate);
        if (status !== 'danger' && status !== 'warning') {
            return false;
        }
    }
    return true;
}

export function addCard(state, laneId, title, options = {}) {
    const trimmed = typeof title === 'string' ? title.trim() : '';
    if (!trimmed) return state;
    const rng = options.rng || Math.random;
    const newCard = {
        id: options.id || generateId('card', rng),
        title: trimmed,
        description: typeof options.description === 'string' ? options.description : '',
        dueDate: typeof options.dueDate === 'string' ? options.dueDate : ''
    };
    return mapCurrentProject(state, proj => {
        if (!proj.lanes.some(l => l.id === laneId)) return proj;
        return {
            ...proj,
            lanes: proj.lanes.map(l => l.id === laneId ? { ...l, cards: [...l.cards, newCard] } : l)
        };
    });
}

export function updateCard(state, laneId, cardId, updates) {
    if (!updates || typeof updates !== 'object') return state;
    return mapCurrentProject(state, proj => {
        let touched = false;
        const lanes = proj.lanes.map(l => {
            if (l.id !== laneId) return l;
            const cards = l.cards.map(c => {
                if (c.id !== cardId) return c;
                touched = true;
                return {
                    ...c,
                    title: typeof updates.title === 'string' && updates.title.trim() ? updates.title : c.title,
                    description: typeof updates.description === 'string' ? updates.description : c.description,
                    dueDate: typeof updates.dueDate === 'string' ? updates.dueDate : c.dueDate
                };
            });
            return touched ? { ...l, cards } : l;
        });
        return touched ? { ...proj, lanes } : proj;
    });
}

export function deleteCard(state, laneId, cardId) {
    return mapCurrentProject(state, proj => {
        let touched = false;
        const lanes = proj.lanes.map(l => {
            if (l.id !== laneId) return l;
            const cards = l.cards.filter(c => c.id !== cardId);
            if (cards.length !== l.cards.length) {
                touched = true;
                return { ...l, cards };
            }
            return l;
        });
        return touched ? { ...proj, lanes } : proj;
    });
}

/**
 * Moves a card from sourceLaneId to targetLaneId at targetIndex.
 * targetIndex = -1 / null / undefined appends to the end of targetLane.
 * When moving within the same lane to a specific targetIndex (e.g. dropping onto card at index `i`),
 * places the card before that target position consistently (even for the last card).
 */
export function moveCard(state, cardId, sourceLaneId, targetLaneId, targetIndex = -1) {
    return mapCurrentProject(state, proj => {
        const sLaneIdx = proj.lanes.findIndex(l => l.id === sourceLaneId);
        const tLaneIdx = proj.lanes.findIndex(l => l.id === targetLaneId);
        if (sLaneIdx === -1 || tLaneIdx === -1) return proj;

        const sourceCards = [...proj.lanes[sLaneIdx].cards];
        const cardIdx = sourceCards.findIndex(c => c.id === cardId);
        if (cardIdx === -1) return proj;

        const sameLane = sLaneIdx === tLaneIdx;
        const [card] = sourceCards.splice(cardIdx, 1);
        const targetCards = sameLane ? sourceCards : [...proj.lanes[tLaneIdx].cards];

        if (targetIndex === null || targetIndex === undefined || targetIndex < 0) {
            targetCards.push(card);
        } else {
            let insertAt = targetIndex;
            if (sameLane && cardIdx < targetIndex) {
                insertAt = targetIndex - 1;
            }
            insertAt = Math.max(0, Math.min(insertAt, targetCards.length));
            targetCards.splice(insertAt, 0, card);
        }

        const lanes = [...proj.lanes];
        lanes[sLaneIdx] = { ...proj.lanes[sLaneIdx], cards: sameLane ? targetCards : sourceCards };
        if (!sameLane) {
            lanes[tLaneIdx] = { ...proj.lanes[tLaneIdx], cards: targetCards };
        }
        return { ...proj, lanes };
    });
}

export function findCard(state, cardId) {
    const project = getCurrentProject(state);
    for (const lane of project.lanes) {
        const index = lane.cards.findIndex(c => c.id === cardId);
        if (index !== -1) {
            return { lane, card: lane.cards[index], index };
        }
    }
    return null;
}

/**
 * Headless state container with optional storage adapter (e.g. localStorage or in-memory mock).
 */
export class KanbanStore {
    constructor(storage = null, storageKey = STORAGE_KEY) {
        this.storage = storage;
        this.storageKey = storageKey;
        this.listeners = new Set();
        this.state = this._load();
    }

    _load() {
        if (!this.storage) return createInitialState();
        try {
            return deserializeState(this.storage.getItem(this.storageKey));
        } catch {
            return createInitialState();
        }
    }

    _save() {
        if (!this.storage) return;
        try {
            this.storage.setItem(this.storageKey, serializeState(this.state));
        } catch {
            // Ignore quota/storage errors
        }
    }

    subscribe(fn) {
        this.listeners.add(fn);
        return () => this.listeners.delete(fn);
    }

    dispatch(updater) {
        const next = updater(this.state);
        if (next && next !== this.state) {
            this.state = next;
            this._save();
            for (const fn of this.listeners) fn(this.state);
        }
        return this.state;
    }

    getCurrentProject() {
        return getCurrentProject(this.state);
    }
}
