import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
    STORAGE_KEY,
    DAY_MS,
    DARK_SLATE_BG,
    PRESET_BACKGROUNDS,
    isDarkThemeBg,
    createInitialState,
    getCurrentProject,
    selectProject,
    createProject,
    updateProject,
    deleteProject,
    addLane,
    updateLaneTitle,
    updateLaneSettings,
    deleteLane,
    reorderLane,
    addCard,
    updateCard,
    deleteCard,
    moveCard,
    findCard,
    cardMatchesFilter,
    isCardHiddenByAge,
    parseLocalDate,
    getRelativeDateISO,
    formatDate,
    getDueDateStatus,
    serializeState,
    deserializeState,
    exportProjectCsv,
    exportBackupJson,
    parseBackupJson,
    KanbanStore
} from '../kanban-engine.js';

describe('Kanban Engine - Projects', () => {
    it('initializes with default Product Roadmap project and 3 lanes', () => {
        const state = createInitialState();
        assert.equal(state.projects.length, 1);
        assert.equal(state.currentProjectId, 'proj-1');
        const proj = getCurrentProject(state);
        assert.equal(proj.title, 'Product Roadmap');
        assert.equal(proj.lanes.length, 3);
        assert.deepEqual(proj.dateSettings, { warningThreshold: 30, dangerThreshold: 0 });
    });

    it('creates, switches, updates, and deletes projects while preventing deleting the last one', () => {
        let state = createInitialState();
        // Cannot delete last project
        const unchanged = deleteProject(state, 'proj-1');
        assert.equal(unchanged.projects.length, 1);

        state = createProject(state, { id: 'proj-2', title: 'Sprint Alpha' });
        assert.equal(state.projects.length, 2);
        assert.equal(state.currentProjectId, 'proj-2');
        assert.deepEqual(getCurrentProject(state).dateSettings, { warningThreshold: 30, dangerThreshold: 0 });
        assert.equal(getCurrentProject(state).lanes.length, 3);

        state = updateProject(state, 'proj-2', {
            title: 'Sprint Beta',
            dateSettings: { warningThreshold: 14, dangerThreshold: 2 }
        });
        assert.equal(getCurrentProject(state).title, 'Sprint Beta');
        assert.deepEqual(getCurrentProject(state).dateSettings, { warningThreshold: 14, dangerThreshold: 2 });

        state = selectProject(state, 'proj-1');
        assert.equal(state.currentProjectId, 'proj-1');

        state = deleteProject(state, 'proj-2');
        assert.equal(state.projects.length, 1);
        assert.equal(state.currentProjectId, 'proj-1');
    });
});

describe('Kanban Engine - Lanes & Cards', () => {
    it('adds, renames, and deletes lanes without mutating prior state', () => {
        const s0 = createInitialState();
        const s1 = addLane(s0, 'QA Review', { id: 'lane-qa' });
        assert.equal(getCurrentProject(s0).lanes.length, 3);
        assert.equal(getCurrentProject(s1).lanes.length, 4);

        const s2 = updateLaneTitle(s1, 'lane-qa', 'Ready for QA');
        assert.equal(getCurrentProject(s2).lanes[3].title, 'Ready for QA');

        const s3 = deleteLane(s2, 'lane-qa');
        assert.equal(getCurrentProject(s3).lanes.length, 3);
    });

    it('adds, updates, finds, and deletes cards', () => {
        let state = createInitialState();
        state = addCard(state, 'lane-1', 'Write unit tests', { id: 'card-test' });
        const found = findCard(state, 'card-test');
        assert.ok(found);
        assert.equal(found.lane.id, 'lane-1');
        assert.equal(found.card.title, 'Write unit tests');

        state = updateCard(state, 'lane-1', 'card-test', {
            title: 'Write comprehensive unit tests',
            description: 'Cover drag-and-drop and dates.',
            dueDate: '2026-06-01'
        });
        const updated = findCard(state, 'card-test').card;
        assert.equal(updated.title, 'Write comprehensive unit tests');
        assert.equal(updated.description, 'Cover drag-and-drop and dates.');
        assert.equal(updated.dueDate, '2026-06-01');

        state = deleteCard(state, 'lane-1', 'card-test');
        assert.equal(findCard(state, 'card-test'), null);
    });

    it('moves cards across lanes and reorders within the same lane accurately', () => {
        let state = createInitialState();
        state = addCard(state, 'lane-1', 'Card C', { id: 'card-c' });
        state = addCard(state, 'lane-1', 'Card D', { id: 'card-d' });
        // lane-1 cards: [card-1, card-2, card-c, card-d]

        // Move first card onto the last card (index 3) -> should sit before card-d at index 2
        state = moveCard(state, 'card-1', 'lane-1', 'lane-1', 3);
        assert.deepEqual(
            getCurrentProject(state).lanes[0].cards.map(c => c.id),
            ['card-2', 'card-c', 'card-1', 'card-d']
        );

        // Move card-d to top (index 0)
        state = moveCard(state, 'card-d', 'lane-1', 'lane-1', 0);
        assert.deepEqual(
            getCurrentProject(state).lanes[0].cards.map(c => c.id),
            ['card-d', 'card-2', 'card-c', 'card-1']
        );

        // Move across lanes to lane-2 at index 0
        state = moveCard(state, 'card-d', 'lane-1', 'lane-2', 0);
        assert.deepEqual(
            getCurrentProject(state).lanes[1].cards.map(c => c.id),
            ['card-d', 'card-3']
        );

        // Append to end with targetIndex = -1
        state = moveCard(state, 'card-d', 'lane-2', 'lane-3', -1);
        assert.deepEqual(
            getCurrentProject(state).lanes[2].cards.map(c => c.id),
            ['card-4', 'card-d']
        );

        // Invalid lane IDs return unchanged state safely
        const safe = moveCard(state, 'card-4', 'lane-missing', 'lane-3', 0);
        assert.strictEqual(safe, state);
    });
});

describe('Kanban Engine - Due Dates & Persistence', () => {
    it('parses local calendar dates without UTC shift and computes urgency statuses', () => {
        const dt = parseLocalDate('2026-05-15');
        assert.ok(dt);
        assert.equal(dt.getFullYear(), 2026);
        assert.equal(dt.getMonth(), 4);
        assert.equal(dt.getDate(), 15);
        assert.equal(parseLocalDate('not-a-date'), null);
        assert.equal(parseLocalDate('2026-02-30'), null);

        assert.ok(formatDate('2026-05-15', 'en-US').includes('15'));

        const ref = new Date(2026, 4, 15); // May 15, 2026 local
        const settings = { warningThreshold: 10, dangerThreshold: 0 };

        assert.deepEqual(getDueDateStatus('2026-05-15', settings, ref), { status: 'danger', diffDays: 0 });
        assert.deepEqual(getDueDateStatus('2026-05-10', settings, ref), { status: 'danger', diffDays: -5 });
        assert.deepEqual(getDueDateStatus('2026-05-20', settings, ref), { status: 'warning', diffDays: 5 });
        assert.deepEqual(getDueDateStatus('2026-06-05', settings, ref), { status: 'normal', diffDays: 21 });
        assert.deepEqual(getDueDateStatus('', settings, ref), { status: 'none', diffDays: null });
    });

    it('serializes/deserializes safely and persists via KanbanStore', () => {
        const mem = new Map();
        const mockStorage = {
            getItem: (k) => (mem.has(k) ? mem.get(k) : null),
            setItem: (k, v) => mem.set(k, String(v))
        };

        // Corrupted JSON falls back cleanly
        assert.equal(deserializeState('{bad json').projects.length, 1);
        assert.equal(deserializeState(JSON.stringify({ projects: [] })).projects.length, 1);

        const store = new KanbanStore(mockStorage, STORAGE_KEY);
        let notifications = 0;
        store.subscribe(() => { notifications++; });

        store.dispatch(s => addCard(s, 'lane-1', 'Persisted card', { id: 'card-p1' }));
        assert.equal(notifications, 1);
        assert.ok(mem.has(STORAGE_KEY));

        const reloaded = new KanbanStore(mockStorage, STORAGE_KEY);
        assert.equal(findCard(reloaded.state, 'card-p1')?.card.title, 'Persisted card');
        assert.equal(typeof serializeState(reloaded.state), 'string');
    });

    it('reorders lanes immutably with bounds clamping and ignores unknown lane IDs', () => {
        const s0 = createInitialState();
        assert.deepEqual(getCurrentProject(s0).lanes.map(l => l.id), ['lane-1', 'lane-2', 'lane-3']);

        const s1 = reorderLane(s0, 'lane-1', 2);
        assert.deepEqual(getCurrentProject(s1).lanes.map(l => l.id), ['lane-2', 'lane-3', 'lane-1']);
        // Original state unchanged
        assert.deepEqual(getCurrentProject(s0).lanes.map(l => l.id), ['lane-1', 'lane-2', 'lane-3']);

        // Clamps out-of-range indices
        const s2 = reorderLane(s1, 'lane-1', -5);
        assert.deepEqual(getCurrentProject(s2).lanes.map(l => l.id), ['lane-1', 'lane-2', 'lane-3']);

        const s3 = reorderLane(s2, 'lane-1', 99);
        assert.deepEqual(getCurrentProject(s3).lanes.map(l => l.id), ['lane-2', 'lane-3', 'lane-1']);

        // No-op when moving to current index or missing lane
        assert.strictEqual(reorderLane(s3, 'lane-2', 0), s3);
        assert.strictEqual(reorderLane(s3, 'lane-missing', 1), s3);
    });

    it('assigns a dynamic future relative due date (+5 days) to the starter card', () => {
        const ref = new Date(2027, 2, 10); // March 10, 2027
        assert.equal(getRelativeDateISO(5, ref), '2027-03-15');
        assert.equal(getRelativeDateISO(-2, ref), '2027-03-08');

        const state = createInitialState(ref);
        const starterCard = getCurrentProject(state).lanes[0].cards[0];
        assert.equal(starterCard.dueDate, '2027-03-15');
        const status = getDueDateStatus(starterCard.dueDate, getCurrentProject(state).dateSettings, ref);
        assert.equal(status.diffDays, 5);
        assert.equal(status.status, 'warning');
    });

    it('exports and validates/normalizes imported JSON backups safely', () => {
        let state = createInitialState();
        state = createProject(state, { id: 'proj-2', title: 'Mobile App' });
        state = addCard(state, getCurrentProject(state).lanes[0].id, 'Offline sync', { id: 'card-sync' });

        const exported = exportBackupJson(state);
        const parsed = parseBackupJson(exported);
        assert.equal(parsed.ok, true);
        assert.equal(parsed.state.projects.length, 2);
        assert.equal(parsed.state.currentProjectId, 'proj-2');
        assert.equal(findCard(parsed.state, 'card-sync')?.card.title, 'Offline sync');

        // Normalizes partial/messy backup structures
        const partial = parseBackupJson(JSON.stringify({
            currentProjectId: 'missing-id',
            projects: [{ title: 'Recovered', lanes: [{ title: 'Tasks', cards: [{ title: 'Fix bug' }] }] }]
        }));
        assert.equal(partial.ok, true);
        assert.equal(partial.state.projects[0].title, 'Recovered');
        assert.equal(partial.state.currentProjectId, partial.state.projects[0].id);
        assert.equal(partial.state.projects[0].lanes[0].cards[0].title, 'Fix bug');

        // Rejects empty, malformed, or non-kanban JSON
        assert.equal(parseBackupJson('').ok, false);
        assert.equal(parseBackupJson('{bad').ok, false);
        assert.equal(parseBackupJson(JSON.stringify({ projects: [] })).ok, false);
        assert.equal(parseBackupJson(JSON.stringify({ hello: 'world' })).ok, false);
    });

    it('filters cards by search text and due-soon/overdue urgency', () => {
        const ref = new Date(2027, 2, 10);
        const settings = { warningThreshold: 7, dangerThreshold: 0 };
        const overdueCard = { title: 'Auth API', description: 'Fix JWT token', dueDate: '2027-03-09' };
        const soonCard = { title: 'UI Polish', description: 'Add badges', dueDate: '2027-03-14' };
        const farCard = { title: 'Docs', description: 'Write guide', dueDate: '2027-05-01' };

        assert.equal(cardMatchesFilter(overdueCard, { query: 'jwt' }, settings, ref), true);
        assert.equal(cardMatchesFilter(soonCard, { query: 'jwt' }, settings, ref), false);
        assert.equal(cardMatchesFilter(overdueCard, { dueSoonOnly: true }, settings, ref), true);
        assert.equal(cardMatchesFilter(soonCard, { dueSoonOnly: true }, settings, ref), true);
        assert.equal(cardMatchesFilter(farCard, { dueSoonOnly: true }, settings, ref), false);
    });
});

describe('Kanban Engine - Timestamps, Auto-Hide Old Cards, CSV Export & Dark Slate Theme', () => {
    it('tracks createdAt/updatedAt on cards and auto-migrates legacy kanban-v1 cards', () => {
        const t0 = 1_700_000_000_000;
        const t1 = t0 + 5000;
        const t2 = t0 + 10000;

        let state = createInitialState(new Date(t0));
        state = addCard(state, 'lane-1', 'Timestamped task', { id: 'card-ts', now: t0 });
        const added = findCard(state, 'card-ts').card;
        assert.equal(added.createdAt, t0);
        assert.equal(added.updatedAt, t0);

        state = updateCard(state, 'lane-1', 'card-ts', { description: 'Edited', updatedAt: t1 });
        const edited = findCard(state, 'card-ts').card;
        assert.equal(edited.createdAt, t0, 'createdAt should be preserved on edit');
        assert.equal(edited.updatedAt, t1, 'updatedAt should advance on edit');

        state = moveCard(state, 'card-ts', 'lane-1', 'lane-2', 0, { now: t2 });
        const moved = findCard(state, 'card-ts').card;
        assert.equal(moved.createdAt, t0, 'createdAt should be preserved on move');
        assert.equal(moved.updatedAt, t2, 'updatedAt should update when moved');

        // Legacy kanban-v1 JSON without timestamps or lane hideOldCards auto-migrates cleanly
        const legacyJson = JSON.stringify({
            currentProjectId: 'legacy-1',
            projects: [{
                id: 'legacy-1',
                title: 'Legacy Board',
                lanes: [{ id: 'l1', title: 'Old List', cards: [{ id: 'c1', title: 'Old Card' }] }]
            }]
        });
        const migrated = deserializeState(legacyJson);
        const migratedLane = migrated.projects[0].lanes[0];
        const migratedCard = migratedLane.cards[0];
        assert.equal(migratedLane.hideOldCards, false);
        assert.equal(migratedLane.oldCardThreshold, 30);
        assert.equal(typeof migratedCard.createdAt, 'number');
        assert.equal(typeof migratedCard.updatedAt, 'number');
    });

    it('evaluates per-lane auto-hide old cards via updateLaneSettings and isCardHiddenByAge', () => {
        const now = 1_750_000_000_000;
        let state = createInitialState(new Date(now));
        // Starter lane-3 ("Done") card-4 is 40 days old
        const lane3Before = getCurrentProject(state).lanes[2];
        assert.equal(lane3Before.hideOldCards, false);
        assert.equal(lane3Before.oldCardThreshold, 30);
        assert.equal(isCardHiddenByAge(lane3Before.cards[0], lane3Before, now), false);

        // Enable hideOldCards on lane-3 with threshold 30 days
        state = updateLaneSettings(state, 'lane-3', { hideOldCards: true, oldCardThreshold: 30 });
        const lane3After = getCurrentProject(state).lanes[2];
        assert.equal(lane3After.hideOldCards, true);
        assert.equal(isCardHiddenByAge(lane3After.cards[0], lane3After, now), true, '40-day-old card should be hidden at 30-day threshold');

        // Raising threshold to 45 days reveals the 40-day-old card
        state = updateLaneSettings(state, 'lane-3', { oldCardThreshold: 45 });
        const lane3Relaxed = getCurrentProject(state).lanes[2];
        assert.equal(isCardHiddenByAge(lane3Relaxed.cards[0], lane3Relaxed, now), false);

        // Recent card (5 days old) is not hidden at 30 days
        const recentCard = { id: 'c-new', title: 'Fresh', createdAt: now - 5 * DAY_MS, updatedAt: now - 5 * DAY_MS };
        assert.equal(isCardHiddenByAge(recentCard, { hideOldCards: true, oldCardThreshold: 30 }, now), false);
    });

    it('exports a project to RFC 4180 CSV with escaped quotes, commas, and timestamps', () => {
        const ts = Date.UTC(2026, 4, 15, 12, 0, 0);
        const project = {
            id: 'p1',
            title: 'Q3 "Launch", Core',
            lanes: [
                {
                    id: 'l1',
                    title: 'In Progress',
                    cards: [
                        {
                            id: 'c1',
                            title: 'Ship "CSV", now',
                            description: 'Line 1\nLine 2',
                            dueDate: '2026-06-01',
                            createdAt: ts,
                            updatedAt: ts
                        }
                    ]
                }
            ]
        };
        const csv = exportProjectCsv(project);
        const lines = csv.split('\n');
        assert.equal(lines[0], '"Project Name","List Name","Card ID","Title","Description","Due Date","Created At","Updated At"');
        assert.ok(csv.includes('"Q3 ""Launch"", Core"'), 'Project title quotes should be doubled');
        assert.ok(csv.includes('"Ship ""CSV"", now"'), 'Card title quotes should be doubled');
        assert.ok(csv.includes('"2026-05-15T12:00:00.000Z"'), 'ISO timestamps should be exported');
    });

    it('includes Dark Slate (Trello) theme preset and identifies dark backgrounds', () => {
        const darkPreset = PRESET_BACKGROUNDS.find(p => p.label === 'Dark Slate (Trello)');
        assert.ok(darkPreset, 'Expected Dark Slate (Trello) preset in PRESET_BACKGROUNDS');
        assert.equal(darkPreset.url, DARK_SLATE_BG);
        assert.equal(isDarkThemeBg(DARK_SLATE_BG), true);
        assert.equal(isDarkThemeBg(PRESET_BACKGROUNDS[0].url), false);
    });
});
