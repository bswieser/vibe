// tools.js
import * as AppState from './state.js';
import * as DOM from './dom.js';

export function setTool(newToolName) {
    AppState.setCurrentToolState(newToolName);

    document.body.classList.toggle('line-tool-active', newToolName === 'line' || newToolName === 'join');
    document.body.classList.toggle('join-tool-active', newToolName === 'join');
    document.body.classList.toggle('text-tool-active', newToolName === 'text');

    if (DOM.svgCanvas) {
        if (newToolName === 'text') {
            DOM.svgCanvas.style.cursor = 'text';
            DOM.svgCanvas.querySelectorAll('.svg-text-label, .text-shape').forEach((l) => {
                if (l?.style) l.style.pointerEvents = 'auto';
            });
        } else if (newToolName === 'select') {
            DOM.svgCanvas.style.cursor = 'default';
            // Standalone text shapes remain selectable/draggable in select mode; inner shape labels pass clicks to parent shape
            DOM.svgCanvas.querySelectorAll('.svg-text-label:not(.text-shape)').forEach((l) => {
                if (l?.style) l.style.pointerEvents = 'none';
            });
            DOM.svgCanvas.querySelectorAll('.text-shape').forEach((l) => {
                if (l?.style) l.style.pointerEvents = 'auto';
            });
        } else {
            DOM.svgCanvas.style.cursor =
                newToolName === 'line' || newToolName === 'rect' || newToolName === 'circle' || newToolName === 'ellipse'
                    ? 'crosshair'
                    : 'default';
            DOM.svgCanvas.querySelectorAll('.svg-text-label, .text-shape').forEach((l) => {
                if (l?.style) l.style.pointerEvents = 'none';
            });
        }
    }

    const allToolButtons = [
        DOM.selectToolBtn, DOM.textToolBtn, DOM.rectToolBtn, DOM.circleToolBtn,
        DOM.ovalToolBtn, DOM.lineToolBtn, DOM.joinToolBtn, DOM.unjoinToolBtn
    ];
    allToolButtons.forEach((btn) => {
        if (btn) btn.classList.remove('tool-active', 'ring-2');
    });

    const toolButtonMap = {
        select: DOM.selectToolBtn,
        text: DOM.textToolBtn,
        rect: DOM.rectToolBtn,
        circle: DOM.circleToolBtn,
        ellipse: DOM.ovalToolBtn,
        line: DOM.lineToolBtn,
        join: DOM.joinToolBtn,
        unjoin: DOM.unjoinToolBtn
    };

    if (toolButtonMap[newToolName]) {
        toolButtonMap[newToolName].classList.add('tool-active');
    }
}
