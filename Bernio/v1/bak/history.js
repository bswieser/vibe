// refactor 1/history.js
import * as AppState from './state.js';
import * as DOM from './dom.js';

import {
    clearCanvasAndStateInternal as clearCanvasAndState,
    clearSelectionsInternal as clearSelections,
    toggleSelectionInternal as toggleSelection,
    updateInspector,
    updateTextControlsForSelected
} from './main-setup.js'; // These are exported by main-setup.js

import {recreateLineHandles} from './lines.js';
import {addConnectionPoints, addResizeHandles} from './shapes.js';

export function saveState(actionDescription = "action") {
    const handlesToRemoveTemporarily = [];
    if (DOM.svgCanvas) {
        DOM.svgCanvas.querySelectorAll('.line-handle, .line-center-handle').forEach(h => {
            handlesToRemoveTemporarily.push({el: h, parent: h.parentNode, nextSibling: h.nextSibling});
            h.remove();
        });
    }
    const svgString = DOM.svgCanvas ? DOM.svgCanvas.innerHTML : '';
    handlesToRemoveTemporarily.forEach(hInfo => {
        if (hInfo.parent) {
            if (hInfo.nextSibling && hInfo.nextSibling.parentNode === hInfo.parent) {
                hInfo.parent.insertBefore(hInfo.el, hInfo.nextSibling);
            } else {
                hInfo.parent.appendChild(hInfo.el);
            }
        }
    });

    const shapesDataClone = AppState.shapes.map(s => ({
        ...s,
        element: null,
        shapeEl: null,
        textEl: null,
        connections: [...s.connections], ...(s.type === 'group' && {children: [...(s.children || [])]})
    }));
    const linesDataClone = AppState.lines.map(l => ({...l, element: null, textEl: null, centerHandleElement: null}));

    AppState.historyStack.push({
        svgString,
        shapesDataClone,
        linesDataClone,
        selectionIds: AppState.selectedElements.map(el => el.id)
    });
    if (AppState.historyStack.length > AppState.HISTORY_LIMIT) AppState.historyStack.shift();
    AppState.redoStack.length = 0;
    updateUndoRedoButtons();
}

export function restoreState(stateToRestore) {
    if (!stateToRestore) return;

    clearCanvasAndState(false);
    if (DOM.svgCanvas) DOM.svgCanvas.innerHTML = stateToRestore.svgString;

    AppState.shapes.length = 0;
    AppState.lines.length = 0;

    const allRestoredElements = {};
    if (DOM.svgCanvas) DOM.svgCanvas.querySelectorAll('[id]').forEach(el => {
        allRestoredElements[el.id] = el;
    });

    stateToRestore.shapesDataClone.forEach(sData => {
        const gEl = allRestoredElements[sData.id];
        if (gEl) {
            const sEl = (sData.type !== 'textShape' && sData.type !== 'group') ? gEl.querySelector('rect, circle, ellipse') : null;
            const tEl = gEl.querySelector('text.svg-text-label') || (sData.type === 'textShape' ? gEl : null);
            AppState.shapes.push({...sData, element: gEl, shapeEl: sEl, textEl: tEl});
        }
    });
    stateToRestore.linesDataClone.forEach(lData => {
        const lEl = allRestoredElements[lData.id];
        if (lEl) {
            const tEl = DOM.svgCanvas.querySelector(`text.svg-text-label[data-line-id="${lData.id}"]`);
            const nLD = {...lData, element: lEl, textEl: tEl, centerHandleElement: null};
            AppState.lines.push(nLD);
            recreateLineHandles(nLD);
        }
    });

    AppState.shapes.forEach(s => {
        s.connections = [];
        const oSD = stateToRestore.shapesDataClone.find(sd => sd.id === s.id);
        if (oSD?.connections) oSD.connections.forEach(conn => {
            s.connections.push({...conn});
        });
        if (s.type !== 'textShape' && s.type !== 'group') {
            addConnectionPoints(s);
            addResizeHandles(s);
        }
    });

    clearSelections(false);
    if (stateToRestore.selectionIds) {
        AppState.setSelectedElementsState([]);
        stateToRestore.selectionIds.forEach(id => {
            const elS = allRestoredElements[id];
            if (elS) toggleSelection(elS);
        });
    }
    updateInspector();
    updateUndoRedoButtons();
    updateTextControlsForSelected();
}

export function undo() {
    if (AppState.historyStack.length > 0) {
        const cS = AppState.historyStack.pop();
        AppState.redoStack.push(cS);
        if (AppState.historyStack.length > 0) restoreState(AppState.historyStack[AppState.historyStack.length - 1]);
        else clearCanvasAndState(false);
    }
    updateUndoRedoButtons();
}

export function redo() {
    if (AppState.redoStack.length > 0) {
        const nS = AppState.redoStack.pop();
        AppState.historyStack.push(nS);
        restoreState(nS);
    }
    updateUndoRedoButtons();
}

export function updateUndoRedoButtons() {
    if (DOM.undoBtn && DOM.redoBtn) {
        DOM.undoBtn.disabled = AppState.historyStack.length === 0;
        DOM.redoBtn.disabled = AppState.redoStack.length === 0;
    }
}