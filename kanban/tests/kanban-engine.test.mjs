import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
    STORAGE_KEY,
    createInitialState,
    getCurrentProject,
    selectProject,
    createProject,
    updateProject,
    deleteProject,
    addLane,
    updateLaneTitle,
    deleteLane,
    addCard,
    updateCard,
    deleteCard,
    moveCard,
    findCard,
    parseLocalDate,
    formatDate,
    getDueDateStatus,
    serializeState,
    deserializeState,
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
});
