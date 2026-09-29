// tools.js
import * as AppState from './state.js';
import * as DOM from './dom.js';

export function setTool(newToolName) {
    AppState.setCurrentToolState(newToolName); // Update shared state

    // Ensure DOM elements are loaded before trying to access them
    if (!DOM.svgCanvas || !DOM.selectToolBtn) { // Check a couple of essential DOM elements
        console.warn("setTool: DOM elements not fully ready or svgCanvas is missing.");
        // It's possible setTool is called before DOMContentLoaded fully initializes DOM from main-setup.js
        // This might happen if setTool is called directly when tools.js loads.
        // Ensure setTool is only called after DOM.initDomElements() in main-setup.js.
        // Or, defer operations that require DOM.svgCanvas if it's not ready.
    }

    document.body.classList.toggle('line-tool-active', newToolName === 'line' || newToolName === 'join');
    document.body.classList.toggle('join-tool-active', newToolName === 'join');
    document.body.classList.toggle('text-tool-active', newToolName === 'text');


    if (DOM.svgCanvas) { // Check if svgCanvas is available
        if (newToolName === 'text') {
            DOM.svgCanvas.style.cursor = 'text';
            DOM.svgCanvas.querySelectorAll('.svg-text-label, .text-shape').forEach(l => {
                // Ensure 'l' and 'l.style' are valid before setting pointerEvents
                if (l && l.style) {
                    l.style.pointerEvents = 'auto';
                } else {
                    console.warn("setTool: Found an element with .svg-text-label or .text-shape class that doesn't have a .style property or is null:", l);
                }
            });
        } else {
            DOM.svgCanvas.style.cursor = (newToolName === 'select') ? 'default' :
                (newToolName === 'line' || newToolName === 'rect' || newToolName === 'circle' || newToolName === 'ellipse' ? 'crosshair' : 'default');
            DOM.svgCanvas.querySelectorAll('.svg-text-label, .text-shape').forEach(l => {
                if (l && l.style) {
                    l.style.pointerEvents = 'none';
                } else {
                     // console.warn("setTool: Found an element with .svg-text-label or .text-shape class that doesn't have a .style property or is null (when setting to none):", l);
                }
            });
        }
    }


    const allToolButtons = [
        DOM.selectToolBtn, DOM.textToolBtn, DOM.rectToolBtn, DOM.circleToolBtn,
        DOM.ovalToolBtn, DOM.lineToolBtn, DOM.joinToolBtn, DOM.unjoinToolBtn
    ];
    allToolButtons.forEach(btn => {
        if (btn) btn.classList.remove('ring-2', 'ring-offset-2', 'ring-blue-500'); // Tailwind focus ring style
    });

    const toolButtonMap = {
        'select': DOM.selectToolBtn, 'text': DOM.textToolBtn, 'rect': DOM.rectToolBtn,
        'circle': DOM.circleToolBtn, 'ellipse': DOM.ovalToolBtn, 'line': DOM.lineToolBtn,
        'join': DOM.joinToolBtn, // Assuming join and unjoin might have button highlights
        'unjoin': DOM.unjoinToolBtn
    };

    if (toolButtonMap[newToolName] && toolButtonMap[newToolName]) { // Check if button exists in map
        toolButtonMap[newToolName].classList.add('ring-2', 'ring-offset-2', 'ring-blue-500');
    }
    // Update text controls visibility based on tool and selection
    updateTextControlsForSelected();
}
