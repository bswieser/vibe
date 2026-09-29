// history.js
import * as AppState from './state.js';
import * as DOM from './dom.js';

import {
    clearCanvasAndStateInternal as clearCanvasAndState,
    clearSelectionsInternal as clearSelections,
    toggleSelectionInternal as toggleSelection,
    updateInspector,
    updateTextControlsForSelected
} from './main-setup.js'; // These are exported by main-setup.js

import {recreateLineHandles, updateAllLineHandles} from './lines.js';
import {addConnectionPoints, addResizeHandles, updateResizeHandles, updateConnectionPoints, updateTextLabelPosition as updateShapeTextLabelPosition} from './shapes.js';

// Saves the current state of the SVG canvas and associated data for undo/redo.
export function saveState(actionDescription = "action") { // Added actionDescription for debugging history
    // console.log(`[History] Saving state for action: ${actionDescription}`);
    const handlesToRemoveTemporarily = [];
    if (DOM.svgCanvas) {
        // Temporarily remove handles that are direct children of svgCanvas (e.g., for un-grouped lines)
        // Handles within groups are part of the group's outerHTML and will be cloned.
        DOM.svgCanvas.querySelectorAll('.line-handle, .line-center-handle').forEach(h => {
            // Only remove if it's a direct child or not part of a selected group that would be cloned anyway
            if (h.parentNode === DOM.svgCanvas) {
                handlesToRemoveTemporarily.push({el: h, parent: h.parentNode, nextSibling: h.nextSibling});
                h.remove();
            }
        });
    }
    const svgString = DOM.svgCanvas ? DOM.svgCanvas.innerHTML : ''; // Get SVG content
    // Restore temporarily removed handles
    handlesToRemoveTemporarily.forEach(hInfo => {
        if (hInfo.parent) {
            if (hInfo.nextSibling && hInfo.nextSibling.parentNode === hInfo.parent) {
                hInfo.parent.insertBefore(hInfo.el, hInfo.nextSibling);
            } else {
                hInfo.parent.appendChild(hInfo.el);
            }
        }
    });

    // Deep clone shapes and lines data, nullifying direct DOM element references
    const shapesDataClone = AppState.shapes.map(s => ({
        ...s,
        element: null, // Don't store direct DOM references in history
        shapeEl: null,
        textEl: null,
        connections: [...s.connections], // Clone connections array
        ...(s.type === 'group' && {children: [...(s.children || [])]}) // Clone children for groups
    }));
    const linesDataClone = AppState.lines.map(l => ({
        ...l,
        element: null,
        textEl: null,
        centerHandleElement: null // This is a DOM element, don't store
    }));

    // Push the state to the history stack
    AppState.historyStack.push({
        svgString,
        shapesDataClone,
        linesDataClone,
        selectionIds: AppState.selectedElements.map(el => el.id) // Store IDs of selected elements
    });
    if (AppState.historyStack.length > AppState.HISTORY_LIMIT) AppState.historyStack.shift(); // Limit history size
    AppState.redoStack.length = 0; // Clear redo stack on new action
    updateUndoRedoButtons();
}

// Restores a given state to the canvas and application.
export function restoreState(stateToRestore) {
    if (!stateToRestore) return;
    // console.log("[History] Restoring state...");

    clearCanvasAndState(false); // Clear current canvas without saving to history
    if (DOM.svgCanvas) DOM.svgCanvas.innerHTML = stateToRestore.svgString; // Restore SVG content

    // Clear current AppState arrays
    AppState.shapes.length = 0;
    AppState.lines.length = 0;

    // Map all restored DOM elements by their ID for quick lookup
    const allRestoredElements = {};
    if (DOM.svgCanvas) DOM.svgCanvas.querySelectorAll('[id]').forEach(el => {
        allRestoredElements[el.id] = el;
    });

    // Re-populate AppState.shapes from cloned data
    stateToRestore.shapesDataClone.forEach(sData => {
        const gEl = allRestoredElements[sData.id]; // Get the group element from DOM
        if (gEl) {
            const sEl = (sData.type !== 'textShape' && sData.type !== 'group') ? gEl.querySelector('rect, circle, ellipse') : null;
            const tEl = gEl.querySelector('text.svg-text-label') || (sData.type === 'textShape' ? gEl : null);
            const newShapeData = {...sData, element: gEl, shapeEl: sEl, textEl: tEl};
            AppState.shapes.push(newShapeData);
            // Re-add handles and connection points for non-text, non-group shapes
            if (sData.type !== 'textShape' && sData.type !== 'group') {
                addConnectionPoints(newShapeData);
                addResizeHandles(newShapeData);
            } else if (sData.type === 'group') {
                addResizeHandles(newShapeData); // Groups only get resize handles
            }
            updateShapeTextLabelPosition(newShapeData);
        }
    });
    // Re-populate AppState.lines from cloned data
    stateToRestore.linesDataClone.forEach(lData => {
        const lEl = allRestoredElements[lData.id]; // Get the line element from DOM
        if (lEl) {
            const tEl = DOM.svgCanvas.querySelector(`text.svg-text-label[data-line-id="${lData.id}"]`);
            const newLineData = {...lData, element: lEl, textEl: tEl, centerHandleElement: null}; // centerHandleElement will be recreated
            AppState.lines.push(newLineData);
            recreateLineHandles(newLineData); // Recreate and position handles
            updateShapeTextLabelPosition(newLineData);
        }
    });

    // Restore connections for shapes (lines are already connected based on their data)
    // This ensures the shape's 'connections' array is accurate.
    AppState.shapes.forEach(s => {
        s.connections = []; // Clear existing (should be empty anyway)
        const originalShapeData = stateToRestore.shapesDataClone.find(sd => sd.id === s.id);
        if (originalShapeData?.connections) {
            originalShapeData.connections.forEach(conn => {
                s.connections.push({...conn}); // Add back connections
            });
        }
        // Update line positions if they are connected to this shape
        if (s.type !== 'textShape' && s.type !== 'group') {
            updateConnectionPoints(s); // Ensure connection points are positioned
            updateResizeHandles(s);    // Ensure resize handles are positioned
            // Lines connected to this shape need to be updated
            s.connections.forEach(conn => {
                const line = AppState.lines.find(l => l.id === conn.lineId);
                if (line) {
                    // This logic is complex as updateLineConnections expects a shapeId
                    // For now, rely on recreateLineHandles and initial line positioning
                    // A more robust solution might involve a dedicated function to update a single line based on its connected shapes.
                    updateAllLineHandles(line);
                }
            });
        } else if (s.type === 'group') {
            updateResizeHandles(s);
        }
    });


    // Restore selection state
    clearSelections(false); // Clear current selections without saving history
    if (stateToRestore.selectionIds) {
        AppState.setSelectedElementsState([]); // Reset internal selection array
        stateToRestore.selectionIds.forEach(id => {
            const elToSelect = allRestoredElements[id];
            if (elToSelect) toggleSelection(elToSelect); // Use internal toggle to update UI correctly
        });
    }
    updateInspector(); // Update inspector with current selection
    updateUndoRedoButtons();
    updateTextControlsForSelected(); // Update text controls based on new selection
}

// Undo the last action.
export function undo() {
    if (AppState.historyStack.length > 0) {
        const currentState = AppState.historyStack.pop(); // Remove current state
        AppState.redoStack.push(currentState); // Add it to redo stack

        if (AppState.historyStack.length > 0) {
            restoreState(AppState.historyStack[AppState.historyStack.length - 1]); // Restore previous state
        } else {
            clearCanvasAndState(false); // If no history left, clear canvas
            // Also reset AppState shapes and lines if history is empty
            AppState.shapes.length = 0;
            AppState.lines.length = 0;
            clearSelections(false);
        }
    }
    updateUndoRedoButtons();
}

// Redo the last undone action.
export function redo() {
    if (AppState.redoStack.length > 0) {
        const stateToRestore = AppState.redoStack.pop();
        AppState.historyStack.push(stateToRestore); // Add it back to history
        restoreState(stateToRestore);
    }
    updateUndoRedoButtons();
}

// Updates the enabled/disabled state of undo/redo buttons.
export function updateUndoRedoButtons() {
    if (DOM.undoBtn && DOM.redoBtn) {
        DOM.undoBtn.disabled = AppState.historyStack.length === 0;
        DOM.redoBtn.disabled = AppState.redoStack.length === 0;
    }
}
