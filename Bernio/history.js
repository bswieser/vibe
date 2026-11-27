// history.js
import * as AppState from './state.js';
import * as DOM from './dom.js';
import { HistoryManager } from './bernio-engine.js';

import {
    clearCanvasAndStateInternal as clearCanvasAndState,
    clearSelectionsInternal as clearSelections,
    toggleSelectionInternal as toggleSelection,
    updateInspector,
    updateTextControlsForSelected
} from './main-setup.js';

import { recreateLineHandles, updateAllLineHandles, updateLineConnections } from './lines.js';
import {
    addConnectionPoints,
    addResizeHandles,
    updateResizeHandles,
    updateConnectionPoints,
    updateTextLabelPosition as updateShapeTextLabelPosition
} from './shapes.js';

export const historyManager = new HistoryManager(AppState.HISTORY_LIMIT);

let onStateSavedCallback = null;
export function registerOnSaveCallback(cb) {
    onStateSavedCallback = typeof cb === 'function' ? cb : null;
}

function syncAppStateStacks() {
    AppState.historyStack.length = 0;
    AppState.historyStack.push(...historyManager.undoStack);
    AppState.redoStack.length = 0;
    AppState.redoStack.push(...historyManager.redoStack);
}

export function saveState(actionDescription = 'action') {
    const handlesToRemoveTemporarily = [];
    if (DOM.svgCanvas) {
        DOM.svgCanvas.querySelectorAll('.line-handle, .line-center-handle').forEach((h) => {
            if (h.parentNode === DOM.svgCanvas) {
                handlesToRemoveTemporarily.push({ el: h, parent: h.parentNode, nextSibling: h.nextSibling });
                h.remove();
            }
        });
    }
    const svgString = DOM.svgCanvas ? DOM.svgCanvas.innerHTML : '';
    handlesToRemoveTemporarily.forEach((hInfo) => {
        if (hInfo.parent) {
            if (hInfo.nextSibling && hInfo.nextSibling.parentNode === hInfo.parent) {
                hInfo.parent.insertBefore(hInfo.el, hInfo.nextSibling);
            } else {
                hInfo.parent.appendChild(hInfo.el);
            }
        }
    });

    const shapesDataClone = AppState.shapes.map((s) => ({
        ...s,
        element: null,
        shapeEl: null,
        textEl: null,
        connections: s.connections.map((c) => ({ ...c })),
        ...(s.type === 'group' && { children: [...(s.children || [])] })
    }));
    const linesDataClone = AppState.lines.map((l) => ({
        ...l,
        element: null,
        textEl: null,
        centerHandleElement: null
    }));

    historyManager.push({
        label: actionDescription,
        svgString,
        shapesDataClone,
        linesDataClone,
        selectionIds: AppState.selectedElements.map((el) => el.id)
    });
    syncAppStateStacks();
    updateUndoRedoButtons();
    if (onStateSavedCallback) {
        onStateSavedCallback(actionDescription);
    }
}

export function restoreState(stateToRestore) {
    if (!stateToRestore) return;

    clearCanvasAndState(false);
    if (DOM.svgCanvas) DOM.svgCanvas.innerHTML = stateToRestore.svgString;

    AppState.shapes.length = 0;
    AppState.lines.length = 0;

    const allRestoredElements = {};
    if (DOM.svgCanvas) {
        DOM.svgCanvas.querySelectorAll('[id]').forEach((el) => {
            allRestoredElements[el.id] = el;
        });
    }

    stateToRestore.shapesDataClone.forEach((sData) => {
        const gEl = allRestoredElements[sData.id];
        if (gEl) {
            const sEl =
                sData.type !== 'textShape' && sData.type !== 'group'
                    ? gEl.querySelector('rect, circle, ellipse, path') || gEl
                    : null;
            const tEl = gEl.querySelector('text.svg-text-label') || (sData.type === 'textShape' ? gEl : null);
            const newShapeData = {
                ...sData,
                element: gEl,
                shapeEl: sEl,
                textEl: tEl,
                connections: (sData.connections || []).map((c) => ({ ...c })),
                ...(sData.type === 'group' ? { children: [...(sData.children || [])] } : {})
            };
            AppState.shapes.push(newShapeData);
            if (sData.type !== 'textShape' && sData.type !== 'group') {
                addConnectionPoints(newShapeData);
                addResizeHandles(newShapeData);
            } else if (sData.type === 'group') {
                addResizeHandles(newShapeData);
            }
            updateShapeTextLabelPosition(newShapeData);
        }
    });

    stateToRestore.linesDataClone.forEach((lData) => {
        const lEl = allRestoredElements[lData.id];
        if (lEl) {
            const tEl = DOM.svgCanvas.querySelector(`text.svg-text-label[data-line-id="${lData.id}"]`);
            const newLineData = { ...lData, element: lEl, textEl: tEl, centerHandleElement: null };
            AppState.lines.push(newLineData);
            recreateLineHandles(newLineData);
            updateShapeTextLabelPosition(newLineData);
        }
    });

    AppState.shapes.forEach((s) => {
        if (s.type !== 'textShape' && s.type !== 'group') {
            updateConnectionPoints(s);
            updateResizeHandles(s);
            s.connections.forEach((conn) => {
                const line = AppState.lines.find((l) => l.id === conn.lineId);
                if (line) updateAllLineHandles(line);
            });
        } else if (s.type === 'group') {
            updateResizeHandles(s);
            updateLineConnections(s.id);
        }
    });

    clearSelections(false);
    if (stateToRestore.selectionIds) {
        AppState.setSelectedElementsState([]);
        stateToRestore.selectionIds.forEach((id) => {
            const elToSelect = allRestoredElements[id];
            if (elToSelect) toggleSelection(elToSelect);
        });
    }
    updateInspector();
    updateUndoRedoButtons();
    updateTextControlsForSelected();
}

export function undo() {
    const prev = historyManager.undo();
    syncAppStateStacks();
    if (prev) {
        restoreState(prev);
    }
    updateUndoRedoButtons();
    return Boolean(prev);
}

export function redo() {
    const next = historyManager.redo();
    syncAppStateStacks();
    if (next) {
        restoreState(next);
    }
    updateUndoRedoButtons();
    return Boolean(next);
}

export function updateUndoRedoButtons() {
    if (DOM.undoBtn) DOM.undoBtn.disabled = !historyManager.canUndo();
    if (DOM.redoBtn) DOM.redoBtn.disabled = !historyManager.canRedo();
}
