import assert from 'node:assert/strict';
import { runBrowserSmoke } from './cdp-harness.mjs';

await runBrowserSmoke('/', async ({ cdp, saveScreenshot }) => {
    await cdp.waitForCondition(`document.querySelectorAll('.project-card').length >= 44`, 8000);

    // 1. Verify Launch-only (0 iframes), all 44 cards, launch links target="_blank", and 0 external CDN links
    const init = await cdp.eval(`(() => {
        const cards = Array.from(document.querySelectorAll('.project-card'));
        const links = Array.from(document.querySelectorAll('.launch-btn'));
        const iframes = document.querySelectorAll('iframe').length;
        const externalLinks = document.querySelectorAll('link[href^="http"], script[src^="http"]').length;
        const allNewTab = links.every(a => a.getAttribute('target') === '_blank' && a.getAttribute('href'));
        return { cardCount: cards.length, linkCount: links.length, iframes, externalLinks, allNewTab };
    })()`);

    assert.equal(init.iframes, 0, 'vibe.htm must be launch-only with 0 iframes');
    assert.ok(init.cardCount >= 44, `Expected >= 44 project cards, got ${init.cardCount}`);
    assert.equal(init.allNewTab, true, 'All launch buttons must open in a new tab');
    assert.equal(init.externalLinks, 0, 'vibe.htm must be 100% offline with 0 external CDNs');

    // 2. Verify every project card's first carousel screenshot loads cleanly (naturalWidth > 0)
    await cdp.waitForCondition(`(() => {
        const imgs = Array.from(document.querySelectorAll('.project-card .carousel-slide[data-slide="0"] img'));
        return imgs.length >= 44 && imgs.every(img => img.complete);
    })()`, 10000);

    const imgCheck = await cdp.eval(`(() => {
        const imgs = Array.from(document.querySelectorAll('.project-card .carousel-slide[data-slide="0"] img'));
        const broken = imgs.filter(img => img.naturalWidth === 0).map(img => img.getAttribute('src'));
        return { total: imgs.length, broken };
    })()`);
    assert.equal(imgCheck.broken.length, 0, `Broken preview screenshots: ${imgCheck.broken.join(', ')}`);

    // 3. Test carousel slide navigation, Lightbox preview, Category Filter & Search
    const uiCheck = await cdp.eval(`(() => {
        const firstCard = document.querySelector('.project-card');
        const capBefore = firstCard.querySelector('.slide-caption').textContent;
        firstCard.querySelector('.carousel-next').click();
        const capAfter = firstCard.querySelector('.slide-caption').textContent;

        // Open & close Lightbox
        firstCard.querySelector('.carousel-zoom').click();
        const lbOpen = document.getElementById('lightbox').classList.contains('open');
        document.getElementById('lbClose').click();
        const lbClosed = !document.getElementById('lightbox').classList.contains('open');

        // Filter by Strategy & 4X
        document.querySelector('.filter-pill[data-cat="strategy"]').click();
        const stratCount = document.querySelectorAll('.project-card').length;

        // Reset to All & Search "Spaceward"
        document.querySelector('.filter-pill[data-cat="all"]').click();
        const s = document.getElementById('searchInput');
        s.value = 'Spaceward';
        s.dispatchEvent(new Event('input'));
        const searchCount = document.querySelectorAll('.project-card').length;
        s.value = '';
        s.dispatchEvent(new Event('input'));

        return { capChanged: capBefore !== capAfter, lbOpen, lbClosed, stratCount, searchCount };
    })()`);

    assert.equal(uiCheck.capChanged, true, 'Carousel Next button must advance slide caption');
    assert.equal(uiCheck.lbOpen, true, 'Lightbox must open when clicking zoom button');
    assert.equal(uiCheck.lbClosed, true, 'Lightbox must close cleanly');
    assert.ok(uiCheck.stratCount >= 5 && uiCheck.stratCount < 38, 'Category filter must narrow visible cards');
    assert.equal(uiCheck.searchCount, 1, 'Search for "Spaceward" must filter to 1 card');

    await saveScreenshot('modern-grid');
    console.log(`PASS: Vibe Hub (vibe.htm) modern launch-only smoke test passed (${init.cardCount} cards, ${imgCheck.total} loaded screenshots, carousel + lightbox + filters verified, 0 errors).`);
});
