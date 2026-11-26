import assert from 'node:assert/strict';
import { runBrowserSmoke } from '../../tests/cdp-harness.mjs';

await runBrowserSmoke('/kanban/index.html', async ({ cdp }) => {
    // Verify starter board renders with 3 lanes and 4 cards
    const initial = await cdp.eval(`({
        projectTitle: document.getElementById('current-project-title')?.textContent,
        lanes: document.querySelectorAll('.lane').length,
        cards: document.querySelectorAll('.card').length
    })`);
    assert.equal(initial.projectTitle, 'Product Roadmap');
    assert.equal(initial.lanes, 3, 'Expected 3 starter lanes');
    assert.equal(initial.cards, 4, 'Expected 4 starter cards');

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

    console.log('PASS: Kanban browser smoke test passed with 0 errors.');
});
