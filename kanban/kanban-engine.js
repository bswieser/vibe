/**
 * @file kanban/kanban-engine.js
 * @description Pure headless state engine for the Standalone Kanban Board.
 * Zero DOM dependencies — safe to import in Node.js tests and browser ES modules.
 */

export const STORAGE_KEY = 'kanban-v1';

export const DAY_MS = 24 * 60 * 60 * 1000;
export const DEFAULT_OLD_CARD_THRESHOLD = 30;
export const DARK_SLATE_BG = 'theme:dark-slate';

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
    }),
    Object.freeze({
        label: 'Dark Slate (Trello)',
        url: DARK_SLATE_BG,
        fallbackGradient: 'linear-gradient(135deg, #0f172a 0%, #1e293b 55%, #0f172a 100%)',
        isDark: true
    })
]);

export const DEFAULT_BG = PRESET_BACKGROUNDS[0].url;
export const NEW_PROJECT_BG = PRESET_BACKGROUNDS[1].url;

/**
 * Returns true if the given background setting represents a dark-surface theme preset.
 * @param {string} bgUrl
 */
export function isDarkThemeBg(bgUrl) {
    if (bgUrl === DARK_SLATE_BG) return true;
    const match = PRESET_BACKGROUNDS.find(p => p.url === bgUrl);
    return Boolean(match?.isDark);
}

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
    const now = referenceDate.getTime();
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
                    hideOldCards: false,
                    oldCardThreshold: DEFAULT_OLD_CARD_THRESHOLD,
                    cards: [
                        { id: 'card-1', title: 'User authentication', description: 'Implement JWT based auth.', dueDate: getRelativeDateISO(5, referenceDate), createdAt: now - (10 * DAY_MS), updatedAt: now - (2 * DAY_MS) },
                        { id: 'card-2', title: 'Payment Gateway', description: 'Stripe integration for subscriptions.', dueDate: '', createdAt: now - (15 * DAY_MS), updatedAt: now - (15 * DAY_MS) }
                    ]
                },
                {
                    id: 'lane-2',
                    title: 'In Progress',
                    hideOldCards: false,
                    oldCardThreshold: DEFAULT_OLD_CARD_THRESHOLD,
                    cards: [
                        { id: 'card-3', title: 'Kanban Drag & Drop', description: 'Build native HTML5 DnD.', dueDate: '', createdAt: now - (5 * DAY_MS), updatedAt: now - (1 * DAY_MS) }
                    ]
                },
                {
                    id: 'lane-3',
                    title: 'Done',
                    hideOldCards: false,
                    oldCardThreshold: DEFAULT_OLD_CARD_THRESHOLD,
                    cards: [
                        { id: 'card-4', title: 'Project setup', description: 'Initial project and styling setup.', dueDate: '', createdAt: now - (45 * DAY_MS), updatedAt: now - (40 * DAY_MS) }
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

function normalizeTimestamp(val, fallback) {
    if (typeof val === 'number' && Number.isFinite(val) && val > 0) return val;
    if (typeof val === 'string' && val.trim()) {
        const parsed = Date.parse(val);
        if (Number.isFinite(parsed)) return parsed;
    }
    return fallback;
}

function normalizeCard(card, index, now = Date.now()) {
    const createdAt = normalizeTimestamp(card?.createdAt, now);
    const updatedAt = normalizeTimestamp(card?.updatedAt, createdAt);
    return {
        id: typeof card?.id === 'string' && card.id ? card.id : `card-${index + 1}`,
        title: typeof card?.title === 'string' && card.title.trim() ? card.title : 'Untitled Card',
        description: typeof card?.description === 'string' ? card.description : '',
        dueDate: typeof card?.dueDate === 'string' ? card.dueDate : '',
        createdAt,
        updatedAt
    };
}

function normalizeOldCardThreshold(val) {
    const n = Number(val);
    return Number.isFinite(n) && n >= 1 ? Math.trunc(n) : DEFAULT_OLD_CARD_THRESHOLD;
}

function normalizeLane(lane, index, now = Date.now()) {
    return {
        id: typeof lane?.id === 'string' && lane.id ? lane.id : `lane-${index + 1}`,
        title: typeof lane?.title === 'string' && lane.title.trim() ? lane.title : `List ${index + 1}`,
        hideOldCards: Boolean(lane?.hideOldCards),
        oldCardThreshold: normalizeOldCardThreshold(lane?.oldCardThreshold),
        cards: Array.isArray(lane?.cards) ? lane.cards.map((c, i) => normalizeCard(c, i, now)) : []
    };
}

export function normalizeProject(project, index = 0, now = Date.now()) {
    return {
        id: typeof project?.id === 'string' && project.id ? project.id : `proj-${index + 1}`,
        title: typeof project?.title === 'string' && project.title.trim() ? project.title : `Project ${index + 1}`,
        bgUrl: typeof project?.bgUrl === 'string' ? project.bgUrl : DEFAULT_BG,
        dateSettings: normalizeDateSettings(project?.dateSettings),
        lanes: Array.isArray(project?.lanes) ? project.lanes.map((l, i) => normalizeLane(l, i, now)) : []
    };
}

/**
 * Validates and normalizes persisted state; falls back to defaults if invalid or empty.
 */
export function normalizeState(raw, now = Date.now()) {
    if (!raw || !Array.isArray(raw.projects) || raw.projects.length === 0) {
        return createInitialState();
    }
    const projects = raw.projects.map((p, i) => normalizeProject(p, i, now));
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
/**
 * Escapes a single CSV field per RFC 4180 (always wraps in double quotes and doubles internal quotes).
 * @param {unknown} val
 */
function csvCell(val) {
    const str = val === null || val === undefined ? '' : String(val);
    return `"${str.replace(/"/g, '""')}"`;
}

/**
 * Exports all lanes and cards of a Kanban project into a CSV string.
 * @param {object} project
 * @returns {string}
 */
export function exportProjectCsv(project) {
    const headers = ['Project Name', 'List Name', 'Card ID', 'Title', 'Description', 'Due Date', 'Created At', 'Updated At'];
    const rows = [headers.map(csvCell).join(',')];
    if (!project || !Array.isArray(project.lanes)) return rows.join('\n');

    for (const lane of project.lanes) {
        const cards = Array.isArray(lane?.cards) ? lane.cards : [];
        for (const card of cards) {
            const createdIso = Number.isFinite(card?.createdAt) ? new Date(card.createdAt).toISOString() : '';
            const updatedIso = Number.isFinite(card?.updatedAt) ? new Date(card.updatedAt).toISOString() : '';
            rows.push([
                project.title || '',
                lane.title || '',
                card.id || '',
                card.title || '',
                card.description || '',
                card.dueDate || '',
                createdIso,
                updatedIso
            ].map(csvCell).join(','));
        }
    }
    return rows.join('\n');
}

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
            { id: generateId('lane', rng), title: 'To Do', hideOldCards: false, oldCardThreshold: DEFAULT_OLD_CARD_THRESHOLD, cards: [] },
            { id: generateId('lane', rng), title: 'In Progress', hideOldCards: false, oldCardThreshold: DEFAULT_OLD_CARD_THRESHOLD, cards: [] },
            { id: generateId('lane', rng), title: 'Done', hideOldCards: false, oldCardThreshold: DEFAULT_OLD_CARD_THRESHOLD, cards: [] }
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
        hideOldCards: Boolean(options.hideOldCards),
        oldCardThreshold: normalizeOldCardThreshold(options.oldCardThreshold),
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

/**
 * Updates per-lane auto-hide settings (`hideOldCards`, `oldCardThreshold`) immutably.
 */
export function updateLaneSettings(state, laneId, updates) {
    if (!updates || typeof updates !== 'object') return state;
    return mapCurrentProject(state, proj => {
        if (!proj.lanes.some(l => l.id === laneId)) return proj;
        return {
            ...proj,
            lanes: proj.lanes.map(l => {
                if (l.id !== laneId) return l;
                return {
                    ...l,
                    hideOldCards: typeof updates.hideOldCards === 'boolean' ? updates.hideOldCards : Boolean(l.hideOldCards),
                    oldCardThreshold: updates.oldCardThreshold !== undefined
                        ? normalizeOldCardThreshold(updates.oldCardThreshold)
                        : normalizeOldCardThreshold(l.oldCardThreshold)
                };
            })
        };
    });
}

/**
 * Returns true if a card should be hidden by its parent lane's auto-hide-old-cards rule.
 * Uses `card.updatedAt` (falling back to `card.createdAt`).
 * @param {object} card
 * @param {object} lane
 * @param {number} [now=Date.now()]
 */
export function isCardHiddenByAge(card, lane, now = Date.now()) {
    if (!lane?.hideOldCards) return false;
    const threshold = normalizeOldCardThreshold(lane.oldCardThreshold);
    const refTime = Number.isFinite(card?.updatedAt)
        ? card.updatedAt
        : (Number.isFinite(card?.createdAt) ? card.createdAt : now);
    const daysOld = Math.floor((now - refTime) / DAY_MS);
    return daysOld > threshold;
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
    const now = Number.isFinite(options.now) ? options.now : Date.now();
    const createdAt = Number.isFinite(options.createdAt) ? options.createdAt : now;
    const updatedAt = Number.isFinite(options.updatedAt) ? options.updatedAt : createdAt;
    const newCard = {
        id: options.id || generateId('card', rng),
        title: trimmed,
        description: typeof options.description === 'string' ? options.description : '',
        dueDate: typeof options.dueDate === 'string' ? options.dueDate : '',
        createdAt,
        updatedAt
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
    const now = Number.isFinite(updates.updatedAt) ? updates.updatedAt : Date.now();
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
                    dueDate: typeof updates.dueDate === 'string' ? updates.dueDate : c.dueDate,
                    createdAt: Number.isFinite(c.createdAt) ? c.createdAt : now,
                    updatedAt: now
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
export function moveCard(state, cardId, sourceLaneId, targetLaneId, targetIndex = -1, options = {}) {
    const now = Number.isFinite(options?.now) ? options.now : Date.now();
    return mapCurrentProject(state, proj => {
        const sLaneIdx = proj.lanes.findIndex(l => l.id === sourceLaneId);
        const tLaneIdx = proj.lanes.findIndex(l => l.id === targetLaneId);
        if (sLaneIdx === -1 || tLaneIdx === -1) return proj;

        const sourceCards = [...proj.lanes[sLaneIdx].cards];
        const cardIdx = sourceCards.findIndex(c => c.id === cardId);
        if (cardIdx === -1) return proj;

        const sameLane = sLaneIdx === tLaneIdx;
        const [rawCard] = sourceCards.splice(cardIdx, 1);
        const card = {
            ...rawCard,
            createdAt: Number.isFinite(rawCard.createdAt) ? rawCard.createdAt : now,
            updatedAt: now
        };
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
