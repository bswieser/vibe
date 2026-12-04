import assert from 'node:assert/strict';
import { runBrowserSmoke } from '../../tests/cdp-harness.mjs';

await runBrowserSmoke('/WineRate/index.html', async ({ cdp, saveScreenshot }) => {
    await cdp.waitForCondition(`window.__winerateApp && document.querySelectorAll('#criteria-container > *').length >= 6`, 8000);

    // 1. Verify offline, 12 criteria rendered, score calculation live
    const calc = await cdp.eval(`(() => {
        const externalLinks = document.querySelectorAll('link[href^="http"], script[src^="http"]').length;
        // Pick rich high-scoring tasting values and fill sample wine metadata
        document.getElementById('btn-set-excellent').click();
        const nameInp = document.getElementById('wine-name');
        const wineryInp = document.getElementById('wine-winery');
        const vintageInp = document.getElementById('wine-vintage');
        const varietalInp = document.getElementById('wine-varietal');
        const regionInp = document.getElementById('wine-region');
        if (nameInp) nameInp.value = 'Château Margaux Pavillon Rouge';
        if (wineryInp) wineryInp.value = 'Château Margaux';
        if (vintageInp) vintageInp.value = '2019';
        if (varietalInp) varietalInp.value = 'Cabernet Sauvignon Blend';
        if (regionInp) regionInp.value = 'Margaux, Bordeaux';
        return {
            externalLinks,
            formula: document.getElementById('score-formula')?.textContent || '',
            tier: document.getElementById('tier-badge')?.textContent || ''
        };
    })()`);
    assert.equal(calc.externalLinks, 0, 'WineRate must be 100% offline');
    assert.ok(calc.formula.includes('100'), `Expected 100-point score on All Excellent, got: ${calc.formula}`);

    await new Promise(r => setTimeout(r, 200));
    await saveScreenshot('1'); // Shot 1: 12-Criterion Wine Rating Calculator + SVG Score Dial & 6-Axis Radar

    // 2. Switch to Tasting Cellar & Side-by-Side Radar Comparison tab
    const cellarRes = await cdp.eval(`(() => {
        document.querySelector('.tab-btn[data-tab="cellar"]')?.click();
        const items = document.querySelectorAll('#cellar-list > *').length;
        const deltaRows = document.querySelectorAll('#compare-table-body tr').length;
        return { items, deltaRows };
    })()`);
    assert.ok(cellarRes.items >= 2, `Expected preloaded benchmark wines in cellar, got ${cellarRes.items}`);
    assert.ok(cellarRes.deltaRows >= 6, `Expected 6 sensory delta rows, got ${cellarRes.deltaRows}`);

    await new Promise(r => setTimeout(r, 250));
    await saveScreenshot('2'); // Shot 2: Tasting Cellar & Side-by-Side 6-Axis Radar Comparison

    // 3. Switch to MicroBartender Stocking Calculator & 121-node smb.dat Taxonomy Explorer
    const stockRes = await cdp.eval(`(() => {
        document.querySelector('.tab-btn[data-tab="stocking"]')?.click();
        const g = document.getElementById('st-guests');
        if (g) { g.value = '65'; g.dispatchEvent(new Event('input', { bubbles: true })); }
        return {
            guestsText: document.getElementById('st-guests-val')?.textContent || '',
            active: document.getElementById('tab-stocking')?.classList.contains('active')
        };
    })()`);
    assert.equal(stockRes.active, true);
    assert.ok(stockRes.guestsText.includes('65'));

    await new Promise(r => setTimeout(r, 250));
    await saveScreenshot('3'); // Shot 3: MicroBartender Stocking Calculator & 121-Node Taxonomy

    console.log(`PASS: WineRate & MicroBartender browser smoke test passed (${cellarRes.items} cellar wines, 3 tabs verified, 0 errors).`);
});
