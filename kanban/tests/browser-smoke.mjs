import assert from 'node:assert/strict';
import { runBrowserSmoke } from '../../tests/cdp-harness.mjs';

await runBrowserSmoke('/kanban/index.html', async ({ cdp }) => {
    // Verify starter board renders with 3 lanes, count badges, and 4 cards
    const initial = await cdp.eval(`({
        projectTitle: document.getElementById('current-project-title')?.textContent,
        lanes: document.querySelectorAll('.lane').length,
        cards: document.querySelectorAll('.card').length,
        firstBadge: document.querySelector('.lane .lane-count-badge')?.textContent
    })`);
    assert.equal(initial.projectTitle, 'Product Roadmap');
    assert.equal(initial.lanes, 3, 'Expected 3 starter lanes');
    assert.equal(initial.cards, 4, 'Expected 4 starter cards');
    assert.equal(initial.firstBadge, '(2)', 'First lane should display count badge (2)');

    // Reorder first lane right and back left via header controls
    await cdp.eval(`document.querySelector('.lane .lane-move-right-btn').click()`);
    const reorderedFirst = await cdp.eval(`document.querySelector('.lane .lane-title')?.textContent`);
    assert.equal(reorderedFirst, 'In Progress', 'Moving Backlog right should bring In Progress to index 0');
    await cdp.eval(`document.querySelectorAll('.lane')[1].querySelector('.lane-move-left-btn').click()`);
    const restoredFirst = await cdp.eval(`document.querySelector('.lane .lane-title')?.textContent`);
    assert.equal(restoredFirst, 'Backlog', 'Moving Backlog left should restore Backlog to index 0');

    // Verify search filter & Overdue/Due Soon filter chip
    await cdp.eval(`(() => {
        const input = document.getElementById('board-search-input');
        input.value = 'Stripe';
        input.dispatchEvent(new Event('input', { bubbles: true }));
    })()`);
    const filteredCards = await cdp.eval(`document.querySelectorAll('.card').length`);
    assert.equal(filteredCards, 1, 'Search query "Stripe" should filter down to 1 matching card');
    await cdp.eval(`document.getElementById('board-search-clear').click()`);
    assert.equal(await cdp.eval(`document.querySelectorAll('.card').length`), 4, 'Clearing search should restore all 4 cards');

    await cdp.eval(`document.getElementById('filter-due-btn').click()`);
    const dueSoonCount = await cdp.eval(`document.querySelectorAll('.card').length`);
    assert.equal(dueSoonCount, 1, 'Starter card due in +5 days should match Overdue / Due Soon filter');
    await cdp.eval(`document.getElementById('filter-due-btn').click()`);

    // Verify CSV Export button triggers cleanly and produces valid CSV
    const csvCheck = await cdp.eval(`(() => {
        const btn = document.getElementById('export-csv-btn');
        btn.click();
        const csv = window.__kanban.exportCurrentProjectCsv();
        return { hasBtn: Boolean(btn), csv };
    })()`);
    assert.equal(csvCheck.hasBtn, true, 'Expected Export CSV button in top nav');
    assert.ok(csvCheck.csv.startsWith('"Project Name","List Name","Card ID"'), 'CSV should start with canonical header');
    assert.ok(csvCheck.csv.includes('User authentication'), 'CSV should include starter cards');

    // Verify Per-Lane Auto-Hide Old Cards toggle hides the 40-day-old Done card and shows "1 old hidden"
    await cdp.eval(`(() => {
        const doneLane = document.querySelector('.lane[data-lane-id="lane-3"]');
        doneLane.querySelector('.lane-settings-btn').click();
    })()`);
    await cdp.eval(`(() => {
        const doneLane = document.querySelector('.lane[data-lane-id="lane-3"]');
        const cb = doneLane.querySelector('.lane-hide-old-checkbox');
        cb.checked = true;
        cb.dispatchEvent(new Event('change', { bubbles: true }));
    })()`);
    const hiddenCheck = await cdp.eval(`(() => {
        const doneLane = document.querySelector('.lane[data-lane-id="lane-3"]');
        return {
            banner: doneLane.querySelector('.lane-hidden-count-text')?.textContent,
            cardsInDone: doneLane.querySelectorAll('.card').length
        };
    })()`);
    assert.equal(hiddenCheck.banner, '1 old hidden', 'Done lane should show "1 old hidden" banner');
    assert.equal(hiddenCheck.cardsInDone, 0, '40-day-old card in Done should be hidden');
    // Click "Show all" to restore visibility for subsequent assertions
    await cdp.eval(`document.querySelector('.lane[data-lane-id="lane-3"] .lane-unhide-btn').click()`);
    assert.equal(await cdp.eval(`document.querySelectorAll('.lane[data-lane-id="lane-3"] .card').length`), 1, 'Show all should reveal hidden card');

    // Verify Dark Slate (Trello) theme preset in Project Settings applies pure-CSS dark surface
    await cdp.eval(`(() => {
        document.getElementById('project-settings-btn').click();
        document.querySelector('.preset-btn[data-preset-label="Dark Slate (Trello)"]').click();
        document.getElementById('settings-save-btn').click();
    })()`);
    const isDarkActive = await cdp.eval(`document.getElementById('app').classList.contains('theme-dark-slate')`);
    assert.equal(isDarkActive, true, 'Selecting Dark Slate (Trello) preset should activate dark-slate theme class');

    // Add a new list inline
    await cdp.eval(`(() => {
        document.getElementById('add-lane-btn').click();
        const input = document.getElementById('new-lane-input');
        input.value = 'Testing';
        document.getElementById('confirm-add-lane-btn').click();
    })()`);
    const laneCountAfterAdd = await cdp.eval(`document.querySelectorAll('.lane').length`);
    assert.equal(laneCountAfterAdd, 4, 'Adding a list should render 4 lanes');

    // Add a new card to the first lane
    await cdp.eval(`(() => {
        document.querySelector('.lane .add-card-trigger').click();
        const ta = document.querySelector('.lane .add-card-textarea');
        ta.value = 'Smoke Test Card';
        document.querySelector('.lane .btn-primary').click();
    })()`);
    const cardCountAfterAdd = await cdp.eval(`document.querySelectorAll('.card').length`);
    assert.equal(cardCountAfterAdd, 5, 'Adding a card should render 5 cards');

    // Open Card Modal, edit description & due date, and close
    await cdp.eval(`(() => {
        const cards = Array.from(document.querySelectorAll('.card'));
        const target = cards.find(c => c.textContent.includes('Smoke Test Card'));
        target.click();
    })()`);
    const modalSubtitle = await cdp.eval(`document.querySelector('.modal-card-subtitle')?.textContent`);
    assert.ok(modalSubtitle?.includes('Backlog'), 'Card modal should display its parent list name');

    await cdp.eval(`(() => {
        const desc = document.getElementById('card-modal-desc');
        desc.value = 'Verified by CDP smoke test';
        const date = document.getElementById('card-modal-date');
        date.value = '2026-12-01';
        date.dispatchEvent(new Event('change', { bubbles: true }));
        document.getElementById('card-modal-close').click();
    })()`);

    // Verify Escape saves edits in Card Modal, Move-to-Lane works, and Delete Card prompts confirmation
    await cdp.eval(`(() => {
        const cards = Array.from(document.querySelectorAll('.card'));
        const target = cards.find(c => c.textContent.includes('Smoke Test Card'));
        target.click();
    })()`);
    await cdp.eval(`(() => {
        const title = document.getElementById('card-modal-title');
        title.value = 'Smoke Test Card Edited';
        const laneSel = document.getElementById('card-modal-lane');
        laneSel.value = 'lane-2';
        laneSel.dispatchEvent(new Event('change', { bubbles: true }));
        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    })()`);
    const afterEscape = await cdp.eval(`(() => {
        const lane2 = document.querySelector('.lane[data-lane-id="lane-2"]');
        return {
            modalClosed: !document.getElementById('card-modal-overlay'),
            inLane2: lane2?.textContent.includes('Smoke Test Card Edited')
        };
    })()`);
    assert.equal(afterEscape.modalClosed, true, 'Escape should close card modal');
    assert.equal(afterEscape.inLane2, true, 'Escape should save card edits and persist Move-to-Lane');

    // Clicking Delete Card must open confirmation dialog (not delete immediately)
    await cdp.eval(`(() => {
        const cards = Array.from(document.querySelectorAll('.card'));
        const target = cards.find(c => c.textContent.includes('Smoke Test Card Edited'));
        target.click();
        document.getElementById('card-modal-delete').click();
    })()`);
    const cardDeleteConfirm = await cdp.eval(`Boolean(document.getElementById('confirm-modal-overlay'))`);
    assert.equal(cardDeleteConfirm, true, 'Deleting a card must open confirm dialog');
    await cdp.eval(`document.getElementById('confirm-cancel-btn').click()`);
    assert.equal(await cdp.eval(`document.querySelectorAll('.card').length`), 5, 'Cancelling card delete should keep card');
    await cdp.eval(`document.getElementById('card-modal-close').click()`);

    // Clicking Quick Hover Delete icon on a card must open confirmation dialog directly without opening Card Modal
    await cdp.eval(`(() => {
        const cards = Array.from(document.querySelectorAll('.card'));
        const target = cards.find(c => c.textContent.includes('Smoke Test Card Edited'));
        target.querySelector('.card-delete-btn').click();
    })()`);
    const quickDeleteState = await cdp.eval(`({
        confirmOpen: Boolean(document.getElementById('confirm-modal-overlay')),
        cardModalOpen: Boolean(document.getElementById('card-modal-overlay'))
    })`);
    assert.equal(quickDeleteState.confirmOpen, true, 'Quick hover Delete button must open confirmation dialog');
    assert.equal(quickDeleteState.cardModalOpen, false, 'Quick hover Delete should not open Card Details modal');
    await cdp.eval(`document.getElementById('confirm-cancel-btn').click()`);
    assert.equal(await cdp.eval(`document.querySelectorAll('.card').length`), 5, 'Cancelling quick delete should keep card');

    // Clicking Quick Hover Edit icon opens Card Modal
    await cdp.eval(`(() => {
        const cards = Array.from(document.querySelectorAll('.card'));
        const target = cards.find(c => c.textContent.includes('Smoke Test Card Edited'));
        target.querySelector('.card-edit-btn').click();
    })()`);
    assert.equal(await cdp.eval(`Boolean(document.getElementById('card-modal-overlay'))`), true, 'Quick hover Edit button should open Card Modal');
    await cdp.eval(`document.getElementById('card-modal-close').click()`);

    // Create a second project via project menu and verify switch
    await cdp.eval(`(() => {
        document.getElementById('project-menu-btn').click();
        document.getElementById('create-project-btn').click();
    })()`);
    const newProjectTitle = await cdp.eval(`document.getElementById('current-project-title')?.textContent`);
    assert.equal(newProjectTitle, 'New Project', 'Should switch to newly created project');

    // Open Project Settings, rename project, save, and confirm localStorage persisted
    await cdp.eval(`(() => {
        document.getElementById('project-settings-btn').click();
        const input = document.getElementById('settings-title-input');
        input.value = 'Q4 Launch';
        document.getElementById('settings-save-btn').click();
    })()`);
    const savedState = await cdp.eval(`JSON.parse(localStorage.getItem('kanban-v1'))`);
    assert.equal(savedState.projects.length, 2, 'Two projects should be persisted in localStorage');
    assert.ok(savedState.projects.some(p => p.title === 'Q4 Launch'), 'Renamed project should persist');

    // Verify Project Delete opens confirmation dialog and only deletes on Confirm
    await cdp.eval(`(() => {
        document.getElementById('project-settings-btn').click();
        document.getElementById('settings-delete-btn').click();
    })()`);
    assert.equal(await cdp.eval(`Boolean(document.getElementById('confirm-modal-overlay'))`), true, 'Deleting a project must open confirm dialog');
    await cdp.eval(`document.getElementById('confirm-ok-btn').click()`);
    const afterProjDelete = await cdp.eval(`JSON.parse(localStorage.getItem('kanban-v1')).projects.length`);
    assert.equal(afterProjDelete, 1, 'Confirming project delete should remove project');

    // Verify JSON Import validation + confirmation overwrite flow
    await cdp.eval(`(() => {
        const sample = JSON.stringify({
            currentProjectId: 'imp-1',
            projects: [{ id: 'imp-1', title: 'Imported Board', lanes: [{ id: 'l1', title: 'Inbox', cards: [{ id: 'c1', title: 'Restored Task' }] }] }]
        });
        window.__kanban.handleImportText(sample);
        document.getElementById('confirm-ok-btn').click();
    })()`);
    const importedTitle = await cdp.eval(`document.getElementById('current-project-title')?.textContent`);
    assert.equal(importedTitle, 'Imported Board', 'Confirmed JSON import should replace current board');

    console.log('PASS: Kanban browser smoke test passed with 0 errors.');
});
