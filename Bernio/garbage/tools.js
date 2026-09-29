// refactor 1/tools.js
import * as AppState from './state.js';
import * as DOM from './dom.js';

export function setTool(newToolName) {
    AppState.setCurrentToolState(newToolName); // Update shared state

    // Ensure DOM elements are loaded before trying to access them
    if (!DOM.svgCanvas || !DOM.selectToolBtn) {
         console.warn("DOM elements not ready for setTool");
        // It's possible setTool is called before DOMContentLoaded fully initializes DOM from main-setup.js
        // This might happen if setTool is called directly when tools.js loads.
        // Ensure setTool is only called after DOM.initDomElements() in main-setup.js.
    }

    document.body.classList.toggle('line-tool-active', newToolName === 'line' || newToolName === 'join');
    document.body.classList.toggle('join-tool-active', newToolName === 'join');

    if (DOM.svgCanvas) { // Check if svgCanvas is available
        if (newToolName === 'text') {
            DOM.svgCanvas.style.cursor = 'text';
            // When text tool is active, make text labels interactive so they can be clicked for editing
            DOM.svgCanvas.querySelectorAll('.svg-text-label, .text-shape').forEach(l => l.style.pointerEvents = 'auto');
        } else if (newToolName === 'select') {
            DOM.svgCanvas.style.cursor = 'default';
            // FIX: In select mode, ALL shapes, including text, should be interactive.
            DOM.svgCanvas.querySelectorAll('.shape, .line, .text-shape').forEach(el => el.style.pointerEvents = 'auto');
        } else {
            // For drawing tools like rect, line, etc.
            DOM.svgCanvas.style.cursor = 'crosshair';
            // Prevent interaction with existing elements while drawing a new one
            DOM.svgCanvas.querySelectorAll('.svg-text-label, .text-shape').forEach(l => l.style.pointerEvents = 'none');
        }
    }


    const allToolButtons = [
        DOM.selectToolBtn, DOM.textToolBtn, DOM.rectToolBtn, DOM.circleToolBtn,
        DOM.ovalToolBtn, DOM.lineToolBtn, DOM.joinToolBtn, DOM.unjoinToolBtn
    ];
    allToolButtons.forEach(btn => {
        if (btn) btn.classList.remove('ring-2', 'ring-offset-2', 'ring-blue-500');
    });

    const toolButtonMap = {
        'select': DOM.selectToolBtn, 'text': DOM.textToolBtn, 'rect': DOM.rectToolBtn,
        'circle': DOM.circleToolBtn, 'ellipse': DOM.ovalToolBtn, 'line': DOM.lineToolBtn,
        'join': DOM.joinToolBtn, 'unjoin': DOM.unjoinToolBtn
    };

    if (toolButtonMap[newToolName] && toolButtonMap[newToolName]) {
        toolButtonMap[newToolName].classList.add('ring-2', 'ring-offset-2', 'ring-blue-500');
    }
}