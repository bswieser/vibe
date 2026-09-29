// main-setup.js
import * as AppState from './state.js';
import * as DOM from './dom.js';
import { generateId, getSvgCoordinates, getContainerCoordinates, rectsIntersect, formatSVG, showConfirmationModal, getGlobalBBox, rgbToHex } from './utils.js';
import { saveState, restoreState, undo, redo, updateUndoRedoButtons as updateHistoryButtons } from './history.js';
import { setTool } from './tools.js';
import {
    createShape, createTextShape, addShapeData,
    addConnectionPoints, updateConnectionPoints, addResizeHandles, updateResizeHandles,
    updateTextLabelPosition as updateShapeTextLabelPosition, // Alias for clarity
    groupSelectedElements, ungroupSelectedElements, alignElements, distributeElements,
    createTextLabel, getGlobalBBoxOfChildren
} from './shapes.js';
import {
    addLineData, createLineElement, recreateLineHandles, updateAllLineHandles,
    applyLineStyle, applyArrowStyle, updateLineConnections, // This is updateConnectedLinesToShape from shapes.js context
    getClosestPointOnShape as getClosestPointOnShapeForLine, // Alias for clarity
    getAnchorCoords // Imported for use in join logic
} from './lines.js';
import { diagramExamplesData } from './diagram-examples.js'; // Import example data

// --- UI Update and Core Logic Functions (Exported for history.js or direct use if needed) ---

export function updateTextControlsForSelected() {
    if (!DOM.fontFamilyInput) { // Initial guard for essential DOM elements
        // console.warn("updateTextControlsForSelected: Text control DOM elements not ready.");
        return;
    }

    let isDisabled = true;
    let currentStyles = { // Default styles
        fontFamily: AppState.nextFontFamily,
        fontSize: AppState.nextFontSize,
        fontWeightBold: AppState.nextFontBold,
        fontStyleItalic: AppState.nextFontItalic,
        fill: AppState.nextFontColor
    };

    if (AppState.selectedElements.length === 1) {
        const selectedElement = AppState.selectedElements[0];
        let elementData; // Data from AppState.shapes or AppState.lines
        let textElementToInspect = null; // The actual SVG <text> element or similar

        if (selectedElement.classList.contains('text-shape')) {
            elementData = AppState.shapes.find(s => s.element === selectedElement && s.type === 'textShape');
            textElementToInspect = elementData ? elementData.element : null;
        } else if (selectedElement.classList.contains('shape')) { // Includes groups
            elementData = AppState.shapes.find(s => s.element === selectedElement);
            textElementToInspect = elementData ? elementData.textEl : null;
        } else if (selectedElement.classList.contains('line')) {
            elementData = AppState.lines.find(l => l.element === selectedElement);
            textElementToInspect = elementData ? elementData.textEl : null;
        }

        if (textElementToInspect) { // If we have a text element to inspect styles from
            isDisabled = false; // Enable controls
            try {
                const computedStyle = getComputedStyle(textElementToInspect);
                // Guard against textElementToInspect not having .style or computedStyle being unexpectedly null
                if (textElementToInspect.style && computedStyle) {
                    currentStyles.fontFamily = textElementToInspect.style.fontFamily || computedStyle.fontFamily || AppState.nextFontFamily;
                    currentStyles.fontSize = parseInt(textElementToInspect.style.fontSize || computedStyle.fontSize) || AppState.nextFontSize;
                    currentStyles.fontWeightBold = (textElementToInspect.style.fontWeight || computedStyle.fontWeight) === 'bold';
                    currentStyles.fontStyleItalic = (textElementToInspect.style.fontStyle || computedStyle.fontStyle) === 'italic';
                    let computedFill = textElementToInspect.style.fill || computedStyle.fill || AppState.nextFontColor;
                    currentStyles.fill = rgbToHex(computedFill);
                } else {
                    console.warn("[updateTextControlsForSelected] textElementToInspect.style or computedStyle is not available for:", textElementToInspect);
                    isDisabled = true; // Re-disable if styles can't be read
                }
            } catch (e) {
                console.error("[updateTextControlsForSelected] Error getting styles:", e, textElementToInspect);
                isDisabled = true; // Disable on error
            }
        }
    }

    // Update DOM input fields, checking if they exist
    if (DOM.fontFamilyInput) DOM.fontFamilyInput.value = currentStyles.fontFamily;
    if (DOM.fontSizeInput) DOM.fontSizeInput.value = currentStyles.fontSize;
    if (DOM.fontBoldBtn) DOM.fontBoldBtn.classList.toggle('bg-blue-200', !!currentStyles.fontWeightBold);
    if (DOM.fontItalicBtn) DOM.fontItalicBtn.classList.toggle('bg-blue-200', !!currentStyles.fontStyleItalic);
    if (DOM.fontColorInput) DOM.fontColorInput.value = currentStyles.fill;

    // Enable/disable all text controls
    [DOM.fontFamilyInput, DOM.fontSizeInput, DOM.fontBoldBtn, DOM.fontItalicBtn, DOM.fontColorInput].forEach(control => {
        if (control) control.disabled = isDisabled;
    });

    // Toggle visibility of the entire text controls panel
    const textControlsPanel = document.getElementById('textControls');
    if (textControlsPanel) {
        if (isDisabled && AppState.currentTool !== 'text') {
            textControlsPanel.style.display = 'none';
            document.body.classList.remove('text-selected');
        } else {
            textControlsPanel.style.display = 'flex';
            if (!isDisabled) document.body.classList.add('text-selected');
            else document.body.classList.remove('text-selected');
        }
    }
}

export function updateInspector() {
    if (!DOM.svgInspectorPane || !DOM.svgCodeEditor || !DOM.applySvgChangesBtn) return;

    DOM.svgInspectorPane.classList.remove('hidden'); // Ensure it's visible

    if (AppState.selectedElements.length === 1) {
        const elementToInspect = AppState.selectedElements[0];
        let connectionDataComment = "";
        let elementData;

        // Prepare connection data comment
        if (elementToInspect.classList.contains('shape') || elementToInspect.classList.contains('text-shape')) {
            elementData = AppState.shapes.find(s => s.id === elementToInspect.id);
            if (elementData && elementData.connections && elementData.connections.length > 0) {
                connectionDataComment = `\n`;
            } else if (elementData && elementData.type === 'group' && elementData.children) {
                 connectionDataComment = `\n`;
            }
        } else if (elementToInspect.classList.contains('line')) {
            elementData = AppState.lines.find(l => l.id === elementToInspect.id);
            if (elementData) {
                const lineConnections = {
                    startShapeId: elementData.startShapeId,
                    startAnchor: elementData.startAnchor,
                    endShapeId: elementData.endShapeId,
                    endAnchor: elementData.endAnchor,
                    textContent: elementData.textContent
                };
                connectionDataComment = `\n`;
            }
        }

        // Clone the element and remove handles for display
        const clone = elementToInspect.cloneNode(true);
        clone.querySelectorAll('.resize-handle, .connection-point, .line-handle, .line-center-handle').forEach(h => h.remove());

        DOM.svgCodeEditor.value = connectionDataComment + formatSVG(clone.outerHTML);
        DOM.svgCodeEditor.disabled = false;
        DOM.applySvgChangesBtn.disabled = false;
    } else if (AppState.selectedElements.length > 1) {
        DOM.svgCodeEditor.value = "Multiple elements selected. Cannot edit SVG directly.";
        DOM.svgCodeEditor.disabled = true;
        DOM.applySvgChangesBtn.disabled = true;
    } else {
        DOM.svgCodeEditor.value = "Select an element to see its SVG code...";
        DOM.svgCodeEditor.disabled = true;
        DOM.applySvgChangesBtn.disabled = true;
    }
}


export function clearSelectionsInternal(saveHistory = true) {
    AppState.selectedElements.forEach(el => {
        el.classList.remove('selected');
        const lineData = AppState.lines.find(l => l.id === el.id);
        if (lineData) { // Line specific handle hiding
            if (lineData.centerHandleElement) lineData.centerHandleElement.style.visibility = 'hidden';
            // Query handles relative to the line's parent (could be svgCanvas or a group)
            const handleParent = lineData.element.parentNode || DOM.svgCanvas;
            handleParent.querySelectorAll(`.line-handle[data-parent-id="${lineData.id}"]`).forEach(h => h.style.visibility = 'hidden');
        }
        // Shape specific handle hiding
        if (el.classList.contains('shape') && !el.classList.contains('text-shape')) { // Includes groups
            el.querySelectorAll('.resize-handle').forEach(h => h.style.visibility = 'hidden');
        }
        if (el.classList.contains('shape') && !el.classList.contains('group')) { // Non-group shapes for CPs
             if (!document.body.classList.contains('line-tool-active')) { // Only hide if line tool isn't making them visible
                el.querySelectorAll('.connection-point').forEach(cp => cp.style.visibility = 'hidden');
             }
        }
    });
    AppState.setSelectedElementsState([]);
    updateInspector();
    updateTextControlsForSelected();
}

export function toggleSelectionInternal(elementToSelect) {
    if (!elementToSelect) return;

    let actualElementToSelect = elementToSelect;

    // If a child of a group is clicked (and it's not a handle), select the group.
    const parentGroupElement = actualElementToSelect.closest('g.shape.group');
    if (parentGroupElement && actualElementToSelect !== parentGroupElement &&
        !actualElementToSelect.classList.contains('resize-handle') &&
        !actualElementToSelect.classList.contains('connection-point') &&
        !actualElementToSelect.classList.contains('line-handle') &&
        !actualElementToSelect.classList.contains('line-center-handle')) {
        actualElementToSelect = parentGroupElement;
    }

    // If a line handle is clicked, select the line itself.
    if (actualElementToSelect.classList.contains('line-center-handle') || actualElementToSelect.classList.contains('line-handle')) {
        const parentLineId = actualElementToSelect.dataset.parentId;
        const lineElement = document.getElementById(parentLineId);
        if (!lineElement) return;
        actualElementToSelect = lineElement;
    }

    const currentSelection = [...AppState.selectedElements];
    const indexInSelection = currentSelection.indexOf(actualElementToSelect);

    if (indexInSelection > -1) { // Element is already selected, deselect it
        currentSelection.splice(indexInSelection, 1);
        actualElementToSelect.classList.remove('selected');

        const lineDataForHandles = AppState.lines.find(l => l.id === actualElementToSelect.id);
        if (lineDataForHandles) { // Line specific handle hiding
            if (lineDataForHandles.centerHandleElement) lineDataForHandles.centerHandleElement.style.visibility = 'hidden';
            const handleParent = lineDataForHandles.element.parentNode || DOM.svgCanvas;
            handleParent.querySelectorAll(`.line-handle[data-parent-id="${lineDataForHandles.id}"]`).forEach(h => h.style.visibility = 'hidden');
        }
        // Shape specific handle hiding
        if (actualElementToSelect.classList.contains('shape') && !actualElementToSelect.classList.contains('text-shape')) {
            actualElementToSelect.querySelectorAll('.resize-handle').forEach(h => h.style.visibility = 'hidden');
        }
        if (actualElementToSelect.classList.contains('shape') && !actualElementToSelect.classList.contains('group')) {
            if (!document.body.classList.contains('line-tool-active')) {
               actualElementToSelect.querySelectorAll('.connection-point').forEach(cp => cp.style.visibility = 'hidden');
            }
       }

    } else { // Element is not selected, select it
        currentSelection.push(actualElementToSelect);
        actualElementToSelect.classList.add('selected');

        const lineDataForHandles = AppState.lines.find(l => l.id === actualElementToSelect.id);
        if (lineDataForHandles) { // Line specific handle showing
            if (lineDataForHandles.centerHandleElement) lineDataForHandles.centerHandleElement.style.visibility = 'visible';
            const handleParent = lineDataForHandles.element.parentNode || DOM.svgCanvas;
            handleParent.querySelectorAll(`.line-handle[data-parent-id="${lineDataForHandles.id}"]`).forEach(h => h.style.visibility = 'visible');
        }
        const shapeData = AppState.shapes.find(s => s.element === actualElementToSelect);
        if (shapeData) { // Shape specific handle showing/updating
            if (shapeData.type !== 'textShape') {
                updateResizeHandles(shapeData); // Ensure handles are correctly positioned and visible via CSS
                actualElementToSelect.querySelectorAll('.resize-handle').forEach(h => h.style.visibility = 'visible'); // Explicit show
            }
            if (shapeData.type !== 'textShape' && shapeData.type !== 'group') {
                updateConnectionPoints(shapeData); // Ensure connection points are correctly positioned
                 // Visibility of CPs is largely CSS driven, but ensure they are visible if selected and line tool isn't overriding
                if (!document.body.classList.contains('line-tool-active')) {
                    actualElementToSelect.querySelectorAll('.connection-point').forEach(cp => cp.style.visibility = 'visible');
                } else { // If line tool is active, all CPs on non-group shapes should be visible
                    DOM.svgCanvas.querySelectorAll('g.shape:not(.group) .connection-point').forEach(cp => cp.style.visibility = 'visible');
                }
            }
        }

        // Update controls based on the newly selected element's properties
        if (actualElementToSelect.classList.contains('line')) {
            if(DOM.lineColorCtrl) DOM.lineColorCtrl.value = rgbToHex(actualElementToSelect.getAttribute('stroke') || AppState.nextLineColor);
            const dashArray = actualElementToSelect.getAttribute('stroke-dasharray');
            if(DOM.lineStyleCtrl) {
                if (dashArray === '5,5') DOM.lineStyleCtrl.value = 'dashed';
                else if (dashArray === '2,2') DOM.lineStyleCtrl.value = 'dotted';
                else DOM.lineStyleCtrl.value = 'solid';
            }
            if(DOM.arrowStyleCtrl) DOM.arrowStyleCtrl.value = actualElementToSelect.hasAttribute('marker-end') ? 'end' : 'none';
        } else if (actualElementToSelect.classList.contains('shape') && !actualElementToSelect.classList.contains('text-shape') && !actualElementToSelect.classList.contains('group')) {
            const shapeVisualElement = actualElementToSelect.querySelector('rect,circle,ellipse');
            if (shapeVisualElement) {
                if(DOM.lineColorCtrl) DOM.lineColorCtrl.value = rgbToHex(shapeVisualElement.getAttribute('stroke') || AppState.nextLineColor);
                if(DOM.fillColorCtrl) DOM.fillColorCtrl.value = rgbToHex(shapeVisualElement.getAttribute('fill') || AppState.nextFillColor);
            }
        }
    }
    AppState.setSelectedElementsState(currentSelection);
    updateInspector();
    updateTextControlsForSelected();
}


export function clearCanvasAndStateInternal(saveHistory = true) {
    const elementsToRemove = [];
    if (DOM.svgCanvas) {
        for (let i = 0; i < DOM.svgCanvas.children.length; i++) {
            const child = DOM.svgCanvas.children[i];
            if (child.tagName.toLowerCase() !== 'defs' &&
                child.id !== 'selectionRect' && child.id !== 'tempDrawShape' && child.id !== 'textInputOverlay') {
                elementsToRemove.push(child);
            }
        }
    }
    elementsToRemove.forEach(el => el.remove());

    AppState.setShapesState([]);
    AppState.setLinesState([]);
    clearSelectionsInternal(false); // Don't save history for this sub-action

    if (saveHistory) {
        saveState("clear canvas");
    }
    updateHistoryButtons();
}


function applyTextStylesToElement(textElement, styles) {
    if (!textElement) return;
    if (styles.fontFamily !== undefined) textElement.style.fontFamily = styles.fontFamily;
    if (styles.fontSize !== undefined) textElement.style.fontSize = styles.fontSize;
    if (styles.fontWeight !== undefined) textElement.style.fontWeight = styles.fontWeight;
    if (styles.fontStyle !== undefined) textElement.style.fontStyle = styles.fontStyle;
    if (styles.fill !== undefined) textElement.style.fill = styles.fill;
}

function applyTextStyles(stylesToApply) {
    AppState.selectedElements.forEach(selectedEl => {
        let elementData;
        let textElement = null;

        if (selectedEl.classList.contains('text-shape')) {
            elementData = AppState.shapes.find(s => s.element === selectedEl && s.type === 'textShape');
            textElement = elementData ? elementData.element : null;
        } else if (selectedEl.classList.contains('shape')) { // Includes groups
            elementData = AppState.shapes.find(s => s.element === selectedEl);
            textElement = elementData ? elementData.textEl : null;
        } else if (selectedEl.classList.contains('line')) {
            elementData = AppState.lines.find(l => l.element === selectedEl);
            textElement = elementData ? elementData.textEl : null;
        }

        if (textElement) {
            applyTextStylesToElement(textElement, stylesToApply);
            if (elementData && textElement.textContent !== elementData.textContent) {
                // This part might be redundant if textContent is managed by saveTextEditInternal
                elementData.textContent = textElement.textContent;
            }
        }
    });

    if (AppState.selectedElements.length > 0) {
        saveState("apply text styles");
    }
    if (AppState.selectedElements.length === 1) {
        updateInspector(); // Reflect style changes in inspector if one item is selected
    }
}

function showTextEditor(elementData, boundingBoxElement) {
    AppState.setTextEditingElementData(elementData);
    const CTM = DOM.svgCanvas.getScreenCTM();
    if (!CTM) { console.error("SVG Canvas CTM is not available."); return; }

    let overlayX, overlayY, overlayWidth = 150, overlayHeight = 80; // Defaults

    try {
        const elementBBox = boundingBoxElement.getBBox(); // BBox in element's local space

        if (elementData.type === 'group') {
            const groupGlobalBBox = getGlobalBBox(elementData.element, DOM.svgCanvas);
            if (groupGlobalBBox) {
                overlayWidth = Math.max(120, groupGlobalBBox.width * 0.5, 150);
                overlayHeight = Math.max(60, groupGlobalBBox.height * 0.3, 80);
                overlayX = groupGlobalBBox.x + (groupGlobalBBox.width / 2) - (overlayWidth / 2); // Centered on global bbox
                overlayY = groupGlobalBBox.y + (groupGlobalBBox.height / 2) - (overlayHeight / 2);
            } else { overlayX = 200; overlayY = 100; } // Fallback
        } else if (elementData.type === 'textShape') {
            // For textShape, boundingBoxElement is the <text> element itself. Its x,y are global.
            let textPoint = DOM.svgCanvas.createSVGPoint();
            textPoint.x = parseFloat(boundingBoxElement.getAttribute('x') || 0);
            textPoint.y = parseFloat(boundingBoxElement.getAttribute('y') || 0);
            let screenPoint = textPoint.matrixTransform(CTM); // Convert global SVG coords to screen coords

            overlayWidth = Math.max(120, elementBBox.width * AppState.currentZoom + 30, 150); // Use currentZoom for width/height
            overlayHeight = Math.max(60, elementBBox.height * AppState.currentZoom + 40, 80);
            // Position relative to the text's screen position
            overlayX = screenPoint.x - overlayWidth / 2;
            overlayY = screenPoint.y - (elementBBox.height * AppState.currentZoom / 2) - overlayHeight / 2 - 10; // Slightly above
        } else if (elementData.element.classList.contains('shape')) { // Rect, Circle, Ellipse (inside a <g>)
            const groupTransform = elementData.element.transform.baseVal.consolidate();
            const groupMatrix = groupTransform ? groupTransform.matrix : DOM.svgCanvas.createSVGMatrix();

            // The text label is usually at (0,0) within the group. Transform this (0,0) to global, then to screen.
            let textOriginInGroup = DOM.svgCanvas.createSVGPoint(); textOriginInGroup.x = 0; textOriginInGroup.y = 0;
            let globalTextOrigin = textOriginInGroup.matrixTransform(groupMatrix);
            let screenPoint = globalTextOrigin.matrixTransform(CTM);


            overlayWidth = Math.max(120, elementBBox.width * AppState.currentZoom * 0.8, 150);
            overlayHeight = Math.max(60, elementBBox.height * AppState.currentZoom * 0.5, 80);
            overlayX = screenPoint.x - overlayWidth / 2;
            overlayY = screenPoint.y - overlayHeight / 2;
        } else { // Line
            const lineElement = elementData.element;
            const x1 = parseFloat(lineElement.getAttribute("x1")), y1 = parseFloat(lineElement.getAttribute("y1"));
            const x2 = parseFloat(lineElement.getAttribute("x2")), y2 = parseFloat(lineElement.getAttribute("y2"));

            // Midpoint of the line in global SVG coords
            let midSvgPoint = DOM.svgCanvas.createSVGPoint();
            midSvgPoint.x = (x1 + x2) / 2;
            midSvgPoint.y = (y1 + y2) / 2;
            let screenMidPoint = midSvgPoint.matrixTransform(CTM); // Convert mid SVG to screen

            overlayWidth = Math.max(120, Math.abs(x2 - x1) * AppState.currentZoom * 0.5, 100);
            overlayHeight = 60;
            overlayX = screenMidPoint.x - overlayWidth / 2;
            overlayY = screenMidPoint.y - overlayHeight / 2 - 20; // Position above line's screen midpoint
        }
    } catch (e) {
        console.error("Error calculating text editor position for element:", elementData.id, e);
        overlayX = 200; overlayY = 100; // Fallback position
    }


    const containerRect = DOM.svgCanvasContainer.getBoundingClientRect();
    DOM.textInputOverlay.style.left = Math.max(0, overlayX - containerRect.left + DOM.svgCanvasContainer.scrollLeft) + 'px';
    DOM.textInputOverlay.style.top = Math.max(0, overlayY - containerRect.top + DOM.svgCanvasContainer.scrollTop) + 'px';
    DOM.textInputOverlay.style.width = overlayWidth + 'px';
    DOM.textInputOverlay.style.height = overlayHeight + 'px';

    DOM.textEditorInput.value = elementData.textContent || "";
    DOM.textInputOverlay.classList.remove('hidden');
    DOM.textEditorInput.focus();
    DOM.textEditorInput.select();
    updateTextControlsForSelected(); // Ensure text controls reflect the item being edited
}


function saveTextEditInternal() {
    if (AppState.textEditingElementData) {
        const newTextContent = DOM.textEditorInput.value;
        AppState.textEditingElementData.textContent = newTextContent;

        const textElement = AppState.textEditingElementData.textEl || (AppState.textEditingElementData.type === 'textShape' ? AppState.textEditingElementData.element : null);

        if (!textElement) {
            hideTextEditorInternal();
            return;
        }

        // Clear existing tspans/text content
        while (textElement.firstChild) {
            textElement.removeChild(textElement.firstChild);
        }

        const linesArray = newTextContent.split('\n');
        const baseTextX = (AppState.textEditingElementData.type === 'textShape' || AppState.textEditingElementData.element.classList.contains('line'))
            ? parseFloat(textElement.getAttribute('x') || 0) // Use existing X for lines/textshapes
            : 0; // For shapes in groups, tspan X is relative to group (0)

        if (linesArray.length > 1) {
            linesArray.forEach((line, index) => {
                const tspan = document.createElementNS(AppState.SVG_NAMESPACE, "tspan");
                tspan.setAttribute("x", String(baseTextX));
                tspan.setAttribute("dy", index === 0 ? "0" : "1.2em"); // Standard line height adjustment
                tspan.textContent = line;
                textElement.appendChild(tspan);
            });
        } else {
            textElement.textContent = newTextContent; // Single line of text
        }

        // Update position (especially important for lines or if text affects bbox)
        updateShapeTextLabelPosition(AppState.textEditingElementData); // This function handles different types

        // Apply current styles from the text toolbar
        applyTextStylesToElement(textElement, {
            fontFamily: DOM.fontFamilyInput.value,
            fontSize: DOM.fontSizeInput.value + 'px',
            fontWeight: DOM.fontBoldBtn.classList.contains('bg-blue-200') ? 'bold' : 'normal',
            fontStyle: DOM.fontItalicBtn.classList.contains('bg-blue-200') ? 'italic' : 'normal',
            fill: DOM.fontColorInput.value
        });

        if (AppState.selectedElements.length === 1) {
            updateInspector(); // Reflect changes in the SVG code inspector
        }
        saveState("save text edit");
    }
    hideTextEditorInternal();
}

function hideTextEditorInternal() {
    DOM.textInputOverlay.classList.add('hidden');
    AppState.setTextEditingElementData(null);
}

function removeElementDataInternal(elementToRemove) {
    const idToRemove = elementToRemove.id;

    // Remove from shapes array
    const shapeIndex = AppState.shapes.findIndex(s => s.id === idToRemove);
    if (shapeIndex > -1) {
        const shapeData = AppState.shapes.splice(shapeIndex, 1)[0]; // Get the removed shape data

        // If it's a shape (not textShape or group), remove its connected lines
        if (shapeData.type !== 'textShape' && shapeData.type !== 'group') {
            [...shapeData.connections].forEach(conn => { // Iterate over a copy
                const lineDataIndex = AppState.lines.findIndex(l => l.id === conn.lineId);
                if (lineDataIndex > -1) {
                    const lineDataToRemove = AppState.lines.splice(lineDataIndex, 1)[0];
                    if (lineDataToRemove.element.parentNode) lineDataToRemove.element.remove();
                    if (lineDataToRemove.centerHandleElement?.parentNode) lineDataToRemove.centerHandleElement.remove();
                    const handleParent = lineDataToRemove.element.parentNode || DOM.svgCanvas; // Handles might be grouped
                    handleParent.querySelectorAll(`.line-handle[data-parent-id="${lineDataToRemove.id}"]`).forEach(h => h.remove());
                    if (lineDataToRemove.textEl?.parentNode) lineDataToRemove.textEl.remove();
                }
            });
        } else if (shapeData.type === 'group') {
            // If it's a group, recursively remove its children's data and elements
            shapeData.children.forEach(childId => {
                const childElement = document.getElementById(childId);
                if (childElement) {
                    removeElementDataInternal(childElement); // Recursive call for data
                    childElement.remove(); // Remove child element from DOM
                }
            });
        }
        AppState.setShapesState([...AppState.shapes]); // Update state
    } else {
        // Remove from lines array
        const lineIndex = AppState.lines.findIndex(l => l.id === idToRemove);
        if (lineIndex > -1) {
            const lineDataToRemove = AppState.lines.splice(lineIndex, 1)[0];
            // Remove line handles and text label from DOM
            const handleParent = lineDataToRemove.element.parentNode || DOM.svgCanvas;
            handleParent.querySelectorAll(`.line-handle[data-parent-id="${idToRemove}"], .line-center-handle[data-parent-id="${idToRemove}"]`).forEach(h => h.remove());

            if (lineDataToRemove.textEl?.parentNode) lineDataToRemove.textEl.remove();

            // Remove this line from any shape's connection list
            AppState.shapes.forEach(s => {
                s.connections = s.connections.filter(conn => conn.lineId !== idToRemove);
            });
            AppState.setLinesState([...AppState.lines]); // Update state
        }
    }
}


// DOMContentLoaded - Main application setup
window.addEventListener('DOMContentLoaded', () => {
    console.log("DOMContentLoaded: Initializing application...");
    DOM.initDomElements(); // Initialize DOM element references

    // Setup for dropdown menus
    const dropdowns = document.querySelectorAll('.dropdown');
    dropdowns.forEach(dropdownContainer => {
        const triggerButton = dropdownContainer.querySelector('button:first-child'); // Assuming button is the first child
        const dropdownContent = dropdownContainer.querySelector('.dropdown-content');
        if (triggerButton && dropdownContent) {
            triggerButton.addEventListener('click', (event) => {
                event.stopPropagation(); // Prevent click from closing menu immediately
                const isOpen = dropdownContent.style.display === 'block';
                // Close all other open dropdowns
                document.querySelectorAll('.dropdown-content').forEach(otherContent => {
                    if (otherContent !== dropdownContent) otherContent.style.display = 'none';
                });
                // Toggle current dropdown
                dropdownContent.style.display = isOpen ? 'none' : 'block';
            });
        }
    });
    // Close dropdowns if clicked outside
    document.addEventListener('click', (event) => {
        if (!event.target.closest('.dropdown')) { // If click is not inside any dropdown
            document.querySelectorAll('.dropdown-content').forEach(content => content.style.display = 'none');
        }
    });

    const diagramExamplesData = {
        neuralNetwork: `<text id="text_nn_title_input" x="70" y="30" class="svg-text-label text-shape draggable" font-weight="bold">Input Layer</text><g id="group_nn_input1" class="shape draggable" transform="translate(70,80)"><circle cx="0" cy="0" r="15" fill="#fef3c7" stroke="#f59e0b"></circle><text x="0" y="0" class="svg-text-label">I1</text></g><g id="group_nn_input2" class="shape draggable" transform="translate(70,130)"><circle cx="0" cy="0" r="15" fill="#fef3c7" stroke="#f59e0b"></circle><text x="0" y="0" class="svg-text-label">I2</text></g><g id="group_nn_input3" class="shape draggable" transform="translate(70,180)"><circle cx="0" cy="0" r="15" fill="#fef3c7" stroke="#f59e0b"></circle><text x="0" y="0" class="svg-text-label">I3</text></g><text id="text_nn_title_hidden1" x="250" y="30" class="svg-text-label text-shape draggable" font-weight="bold">Hidden Layer 1</text><g id="group_nn_hiddenA" class="shape draggable" transform="translate(250,60)"><circle cx="0" cy="0" r="15" fill="#e0f2fe" stroke="#38bdf8"></circle><text x="0" y="0" class="svg-text-label">H1A</text></g><g id="group_nn_hiddenB" class="shape draggable" transform="translate(250,105)"><circle cx="0" cy="0" r="15" fill="#e0f2fe" stroke="#38bdf8"></circle><text x="0" y="0" class="svg-text-label">H1B</text></g><g id="group_nn_hiddenC" class="shape draggable" transform="translate(250,150)"><circle cx="0" cy="0" r="15" fill="#e0f2fe" stroke="#38bdf8"></circle><text x="0" y="0" class="svg-text-label">H1C</text></g><g id="group_nn_hiddenD" class="shape draggable" transform="translate(250,195)"><circle cx="0" cy="0" r="15" fill="#e0f2fe" stroke="#38bdf8"></circle><text x="0" y="0" class="svg-text-label">H1D</text></g><text id="text_nn_title_hidden2" x="400" y="30" class="svg-text-label text-shape draggable" font-weight="bold">Hidden Layer 2</text><g id="group_nn_hiddenE" class="shape draggable" transform="translate(400,80)"><circle cx="0" cy="0" r="15" fill="#e0f2fe" stroke="#38bdf8"></circle><text x="0" y="0" class="svg-text-label">H2E</text></g><g id="group_nn_hiddenF" class="shape draggable" transform="translate(400,130)"><circle cx="0" cy="0" r="15" fill="#e0f2fe" stroke="#38bdf8"></circle><text x="0" y="0" class="svg-text-label">H2F</text></g><g id="group_nn_hiddenG" class="shape draggable" transform="translate(400,180)"><circle cx="0" cy="0" r="15" fill="#e0f2fe" stroke="#38bdf8"></circle><text x="0" y="0" class="svg-text-label">H2G</text></g><text id="text_nn_title_output" x="530" y="30" class="svg-text-label text-shape draggable" font-weight="bold">Output Layer</text><g id="group_nn_outputX" class="shape draggable" transform="translate(530,105)"><circle cx="0" cy="0" r="15" fill="#fef3c7" stroke="#f59e0b"></circle><text x="0" y="0" class="svg-text-label">O1</text></g><g id="group_nn_outputY" class="shape draggable" transform="translate(530,155)"><circle cx="0" cy="0" r="15" fill="#fef3c7" stroke="#f59e0b"></circle><text x="0" y="0" class="svg-text-label">O2</text></g><line id="line_nn_i1h1a" x1="85" y1="80" x2="235" y2="60" stroke="#6b7280" class="svg-line line connectable" marker-end="url(#arrowEnd)"/><line id="line_nn_i2h1b" x1="85" y1="130" x2="235" y2="105" stroke="#6b7280" class="svg-line line connectable" marker-end="url(#arrowEnd)"/><line id="line_nn_i3h1c" x1="85" y1="180" x2="235" y2="150" stroke="#6b7280" class="svg-line line connectable" marker-end="url(#arrowEnd)"/><line id="line_nn_i2h1d" x1="85" y1="130" x2="235" y2="195" stroke="#6b7280" class="svg-line line connectable" marker-end="url(#arrowEnd)"/><line id="line_nn_h1ah2e" x1="265" y1="60" x2="385" y2="80" stroke="#6b7280" class="svg-line line connectable" marker-end="url(#arrowEnd)"/><line id="line_nn_h1bh2f" x1="265" y1="105" x2="385" y2="130" stroke="#6b7280" class="svg-line line connectable" marker-end="url(#arrowEnd)"/><line id="line_nn_h1ch2g" x1="265" y1="150" x2="385" y2="180" stroke="#6b7280" class="svg-line line connectable" marker-end="url(#arrowEnd)"/><line id="line_nn_h1dh2f" x1="265" y1="195" x2="385" y2="130" stroke="#6b7280" class="svg-line line connectable" marker-end="url(#arrowEnd)"/><line id="line_nn_h2eo1" x1="415" y1="80" x2="515" y2="105" stroke="#6b7280" class="svg-line line connectable" marker-end="url(#arrowEnd)"/><line id="line_nn_h2fo2" x1="415" y1="130" x2="515" y2="155" stroke="#6b7280" class="svg-line line connectable" marker-end="url(#arrowEnd)"/><line id="line_nn_h2go1" x1="415" y1="180" x2="515" y2="105" stroke="#6b7280" class="svg-line line connectable" marker-end="url(#arrowEnd)"/>`,
        mazeAnalogy: `<rect id="rect_maze_bg" x="50" y="50" width="300" height="200" fill="#f3f4f6" stroke="#d1d5db" stroke-width="2" rx="10" class="shape draggable"/><text id="text_maze_input" x="70" y="155" class="svg-text-label text-shape draggable" font-weight="bold">INPUT</text><line id="line_maze_in" x1="120" y1="150" x2="150" y2="150" class="svg-line line connectable" stroke="#6b7280" marker-end="url(#arrowEnd)"/><path id="path_maze_1" d="M 150 150 C 180 120, 200 180, 230 150 C 260 120, 280 180, 310 150" stroke="#9ca3af" stroke-width="2" fill="none" stroke-dasharray="5,5" class="line connectable"/><path id="path_maze_2" d="M 150 150 Q 190 190, 230 150 T 310 150" stroke="#9ca3af" stroke-width="2" fill="none" class="line connectable"/><text id="text_maze_hidden" x="200" y="40" class="svg-text-label text-shape draggable" font-weight="bold">Hidden Layers (The "Maze")</text><text id="text_maze_output" x="320" y="155" class="svg-text-label text-shape draggable" font-weight="bold">OUTPUT</text><line id="line_maze_out" x1="310" y1="150" x2="280" y2="150" class="svg-line line connectable" stroke="#6b7280" marker-start="url(#arrowEnd)"/><text id="text_maze_caption" x="200" y="270" text-anchor="middle" class="svg-text-label text-shape draggable" style="font-size:10px;">Information transforms through complex pathways.</text>`,
        ragFlow: `<g id="g_rag_user" class="shape draggable" transform="translate(80,180)"><rect x="-60" y="-30" width="120" height="60" fill="#e0f2fe" stroke="#38bdf8"></rect><text x="0" y="0" class="svg-text-label">User Prompt</text></g><g id="g_rag_retriever" class="shape draggable" transform="translate(270,100)"><rect x="-60" y="-30" width="120" height="60" fill="#a5f3fc" stroke="#0891b2"></rect><text x="0" y="0" class="svg-text-label">Retriever</text></g><g id="g_rag_knowledge" class="shape draggable" transform="translate(270,260)"><rect x="-75" y="-30" width="150" height="60" fill="#a7f3d0" stroke="#047857"></rect><text x="0" y="0" class="svg-text-label">External Knowledge</text></g><g id="g_rag_augmented" class="shape draggable" transform="translate(470,180)"><rect x="-75" y="-30" width="150" height="60" fill="#e0f2fe" stroke="#38bdf8"></rect><text x="0" y="-5" class="svg-text-label">Augmented Prompt</text><text x="0" y="10" class="svg-text-label" style="font-size:10px;">(Prompt + Retrieved Info)</text></g><g id="g_rag_llm" class="shape draggable" transform="translate(680,180)"><rect x="-40" y="-30" width="80" height="60" fill="#fef3c7" stroke="#f59e0b"></rect><text x="0" y="0" class="svg-text-label">LLM</text></g><line id="l_rag_1" x1="140" y1="180" x2="210" y2="100" stroke="#000" class="svg-line line connectable" marker-end="url(#arrowEnd)"/><line id="l_rag_2" x1="270" y1="130" x2="270" y2="230" stroke="#000" class="svg-line line connectable" marker-end="url(#arrowEnd)"/><line id="l_rag_3" x1="345" y1="260" x2="395" y2="180" stroke="#000" class="svg-line line connectable" marker-end="url(#arrowEnd)"/><line id="l_rag_4" x1="140" y1="180" x2="395" y2="180" stroke="#000" class="svg-line line connectable" marker-end="url(#arrowEnd)"/><line id="l_rag_5" x1="545" y1="180" x2="640" y2="180" stroke="#000" class="svg-line line connectable" marker-end="url(#arrowEnd)"/><text id="text_rag_response" x="730" y="180" text-anchor="start" class="svg-text-label text-shape draggable">Grounded Response</text>`,
        aiAgentFlow: `<g id="g_agent_goal" class="shape draggable" transform="translate(300,50)"><rect x="-50" y="-25" width="100" height="50" fill="#e0f2fe" stroke="#38bdf8"></rect><text x="0" y="0" class="svg-text-label">User Goal</text></g><g id="g_agent_agent" class="shape draggable" transform="translate(300,160)"><rect x="-75" y="-40" width="150" height="80" fill="#d8b4fe" stroke="#7e22ce"></rect><text x="0" y="-5" class="svg-text-label">Agent</text><text x="0" y="15" class="svg-text-label" style="font-size:12px;">(LLM Brain)</text></g><g id="g_agent_tools" class="shape draggable" transform="translate(100,280)"><rect x="-60" y="-25" width="120" height="50" fill="#a7f3d0" stroke="#047857"></rect><text x="0" y="-5" class="svg-text-label">Tools</text><text x="0" y="10" class="svg-text-label" style="font-size:10px;">(API, Search, DB)</text></g><g id="g_agent_action" class="shape draggable" transform="translate(300,280)"><rect x="-50" y="-25" width="100" height="50" fill="#e0f2fe" stroke="#38bdf8"></rect><text x="0" y="0" class="svg-text-label">Action</text></g><g id="g_agent_result" class="shape draggable" transform="translate(500,280)"><rect x="-50" y="-25" width="100" height="50" fill="#e0f2fe" stroke="#38bdf8"></rect><text x="0" y="0" class="svg-text-label">Result</text></g><line id="l_agent_1" x1="300" y1="75" x2="300" y2="120" stroke="#000" class="svg-line line connectable" marker-end="url(#arrowEnd)"/><line id="l_agent_2" x1="225" y1="160" x2="160" y2="255" stroke="#000" class="svg-line line connectable" marker-end="url(#arrowEnd)"/><line id="l_agent_3" x1="160" y1="280" x2="250" y2="280" stroke="#000" class="svg-line line connectable" marker-end="url(#arrowEnd)"/><line id="l_agent_4" x1="350" y1="280" x2="450" y2="280" stroke="#000" class="svg-line line connectable" marker-end="url(#arrowEnd)"/><path id="path_agent_loop" d="M 500 255 Q 550 160 375 160" class="svg-line line connectable" stroke="#6b7280" stroke-dasharray="5,5" fill="none" marker-end="url(#arrowEnd)"/> <text id="text_agent_process" x="450" y="140" class="svg-text-label text-shape draggable" style="font-size:10px;">Processes Result / Refines Plan</text>`,
        moeArchitecture: `<g id="g_moe_input" class="shape draggable" transform="translate(70,175)"><rect x="-50" y="-25" width="100" height="50" fill="#e0f2fe" stroke="#38bdf8"></rect><text x="0" y="0" class="svg-text-label">Input Token</text></g><g id="g_moe_router" class="shape draggable" transform="translate(200,175)"><rect x="-50" y="-25" width="100" height="50" fill="#c4b5fd" stroke="#6d28d9"></rect><text x="0" y="0" class="svg-text-label">Router</text></g><text id="text_moe_pool" x="320" y="15" class="svg-text-label text-shape draggable" font-weight="bold">Pool of Experts</text><g id="g_moe_exp1" class="shape draggable" transform="translate(320,50)"><rect x="-40" y="-20" width="80" height="40" fill="#a7f3d0" stroke="#047857"></rect><text x="0" y="0" class="svg-text-label" style="font-size:10px;">Expert 1</text></g><g id="g_moe_exp2" class="shape draggable" transform="translate(320,130)"><rect x="-40" y="-20" width="80" height="40" fill="#a7f3d0" stroke="#047857"></rect><text x="0" y="0" class="svg-text-label" style="font-size:10px;">Expert 2</text></g><text id="text_moe_more_experts" x="320" y="200" class="svg-text-label text-shape draggable" style="font-size:10px;">... (N Experts)</text><g id="g_moe_output" class="shape draggable" transform="translate(500,175)"><rect x="-60" y="-25" width="120" height="50" fill="#e0f2fe" stroke="#38bdf8"></rect><text x="0" y="0" class="svg-text-label">Combined Output</text></g><line id="l_moe_1" x1="120" y1="175" x2="150" y2="175" stroke="#000" class="svg-line line connectable" marker-end="url(#arrowEnd)"/><line id="l_moe_2" x1="250" y1="175" x2="280" y2="50" stroke="#000" class="svg-line line connectable" marker-end="url(#arrowEnd)" stroke-dasharray="4,4"/><line id="l_moe_3" x1="250" y1="175" x2="280" y2="130" stroke="#000" class="svg-line line connectable" marker-end="url(#arrowEnd)" stroke-dasharray="4,4"/><line id="l_moe_4" x1="360" y1="50" x2="440" y2="150" stroke="#000" class="svg-line line connectable" marker-end="url(#arrowEnd)"/><line id="l_moe_5" x1="360" y1="130" x2="440" y2="170" stroke="#000" class="svg-line line connectable" marker-end="url(#arrowEnd)"/><text id="text_moe_router_selects" x="265" y="100" class="svg-text-label text-shape draggable" style="font-size:10px; writing-mode: tb;" transform="rotate(90 260 100)">Router selects e.g. 2 experts</text>`,
        thinkingStep: `<g id="g_think_prompt" class="shape draggable" transform="translate(100,150)"><rect x="-65" y="-25" width="130" height="50" fill="#e0f2fe" stroke="#38bdf8"></rect><text x="0" y="0" class="svg-text-label">Complex Prompt</text></g><g id="g_think_llmplan" class="shape draggable" transform="translate(290,150)"><rect x="-65" y="-25" width="130" height="50" fill="#a5f3fc" stroke="#0891b2"></rect><text x="0" y="-5" class="svg-text-label">LLM</text><text x="0" y="10" class="svg-text-label" style="font-size:10px;">(Decomposition/Plan)</text></g><g id="g_think_sub1" class="shape draggable" transform="translate(460,50)"><rect x="-50" y="-25" width="100" height="50" fill="#fde68a" stroke="#f59e0b"></rect><text x="0" y="-5" class="svg-text-label" style="font-size:10px;">Sub-Task 1</text><text x="0" y="10" class="svg-text-label" style="font-size:9px;">(e.g., LLM call)</text></g><g id="g_think_sub2" class="shape draggable" transform="translate(460,150)"><rect x="-50" y="-25" width="100" height="50" fill="#fde68a" stroke="#f59e0b"></rect><text x="0" y="-5" class="svg-text-label" style="font-size:10px;">Sub-Task 2</text><text x="0" y="10" class="svg-text-label" style="font-size:9px;">(e.g., Tool Use)</text></g><g id="g_think_subN" class="shape draggable" transform="translate(460,250)"><rect x="-50" y="-25" width="100" height="50" fill="#fde68a" stroke="#f59e0b"></rect><text x="0" y="-5" class="svg-text-label" style="font-size:10px;">Sub-Task N</text><text x="0" y="10" class="svg-text-label" style="font-size:9px;">(e.g., LLM call)</text></g><g id="g_think_llmsynth" class="shape draggable" transform="translate(630,150)"><rect x="-65" y="-25" width="130" height="50" fill="#a5f3fc" stroke="#0891b2"></rect><text x="0" y="-5" class="svg-text-label">LLM</text><text x="0" y="10" class="svg-text-label" style="font-size:10px;">(Synthesis)</text></g><g id="g_think_answer" class="shape draggable" transform="translate(830,150)"><rect x="-75" y="-25" width="150" height="50" fill="#e0f2fe" stroke="#38bdf8"></rect><text x="0" y="0" class="svg-text-label">Coherent Answer</text></g><line id="l_think_1" x1="165" y1="150" x2="225" y2="150" class="svg-line line connectable" marker-end="url(#arrowEnd)"/><line id="l_think_2" x1="355" y1="140" x2="410" y2="65" class="svg-line line connectable" marker-end="url(#arrowEnd)"/><line id="l_think_3" x1="355" y1="150" x2="410" y2="150" class="svg-line line connectable" marker-end="url(#arrowEnd)"/><line id="l_think_4" x1="355" y1="160" x2="410" y2="235" class="svg-line line connectable" marker-end="url(#arrowEnd)"/><line id="l_think_5" x1="510" y1="65" x2="565" y2="135" class="svg-line line connectable" marker-end="url(#arrowEnd)"/><line id="l_think_6" x1="510" y1="150" x2="565" y2="150" class="svg-line line connectable" marker-end="url(#arrowEnd)"/><line id="l_think_7" x1="510" y1="235" x2="565" y2="165" class="svg-line line connectable" marker-end="url(#arrowEnd)"/><line id="l_think_8" x1="695" y1="150" x2="755" y2="150" class="svg-line line connectable" marker-end="url(#arrowEnd)"/>`
    };


    // Event Listeners for Canvas interactions
    DOM.svgCanvasContainer.addEventListener('pointerdown', (evt) => {
        const sPos = getSvgCoordinates(evt, DOM.svgCanvas); // SVG coordinates
        const cPos = getContainerCoordinates(evt, DOM.svgCanvasContainer); // Container coordinates for overlays
        const target = evt.target;
        let closestIntEl = target.closest('.shape,.line,.text-shape,.resize-handle,.connection-point,.line-handle,.line-center-handle');

        // If a child of a group is clicked (and it's not a handle), target the group.
        if (closestIntEl && !closestIntEl.classList.contains('resize-handle') &&
            !closestIntEl.classList.contains('connection-point') &&
            !closestIntEl.classList.contains('line-handle') &&
            !closestIntEl.classList.contains('line-center-handle')) {
            const parentGroup = closestIntEl.closest('g.shape.group');
            if (parentGroup && closestIntEl !== parentGroup) {
                closestIntEl = parentGroup;
            }
        }

        // Reset interaction flags
        AppState.setIsDragging(false); AppState.setIsResizing(false); AppState.setIsDraggingLineEnd(null); AppState.setIsDraggingLineCenter(null);

        if (AppState.currentTool === 'text') {
            evt.preventDefault();
            const textLabelTarget = target.closest('.svg-text-label, .text-shape');
            let elementToEdit = null; let svgElementForBBox = null;
            if (textLabelTarget) {
                const groupParent = textLabelTarget.closest('g.shape.group');
                if (groupParent) { // Text is inside a group
                    elementToEdit = AppState.shapes.find(s => s.element === groupParent);
                    if(elementToEdit) svgElementForBBox = elementToEdit.textEl || elementToEdit.element; // Use textEl if available, else group
                } else if (textLabelTarget.classList.contains('text-shape')) { // Standalone text shape
                    elementToEdit = AppState.shapes.find(s => s.element === textLabelTarget && s.type === 'textShape');
                    if(elementToEdit) svgElementForBBox = elementToEdit.element;
                } else { // Text is a label for a non-group shape or a line
                    const parentShapeOrLine = textLabelTarget.closest('g.shape:not(.group), line.line');
                    if(parentShapeOrLine) {
                        elementToEdit = AppState.shapes.find(s => s.element === parentShapeOrLine) || AppState.lines.find(l => l.element === parentShapeOrLine);
                        if(elementToEdit) svgElementForBBox = (elementToEdit.type === 'line' || elementToEdit.element?.classList.contains('line')) ? elementToEdit.element : (elementToEdit.shapeEl || elementToEdit.element);
                    }
                }
            }
            if (elementToEdit && svgElementForBBox) { showTextEditor(elementToEdit, svgElementForBBox); }
            // net new 2025-05-31
            else if (target === DOM.svgCanvas || target === DOM.svgCanvasContainer) { // Click on empty canvas with text tool
                if (AppState.selectedElements.length > 0) clearSelectionsInternal(false); // Deselect anything else
                const newTextData = createTextShape(sPos.x, sPos.y, "New Text");
                clearSelectionsInternal(false); // Deselect again to ensure only new text is selected
                toggleSelectionInternal(newTextData.element);
                showTextEditor(newTextData, newTextData.element);
                saveState("create text");
            }
            else { clearSelectionsInternal(false); } // Clicked on something non-editable with text tool
            return;
        }
        if (AppState.currentTool === 'rect' || AppState.currentTool === 'circle' || AppState.currentTool === 'ellipse') {
            evt.preventDefault(); AppState.setIsDrawingShape(true); AppState.setShapeDrawStartPos({ svgX: sPos.x, svgY: sPos.y, containerX: cPos.x, containerY: cPos.y });
            DOM.tempDrawShapeElement.style.left = cPos.x + 'px'; DOM.tempDrawShapeElement.style.top = cPos.y + 'px'; DOM.tempDrawShapeElement.style.width = '0px'; DOM.tempDrawShapeElement.style.height = '0px'; DOM.tempDrawShapeElement.style.display = 'block';
            return;
        }
        if (AppState.currentTool === 'select') {
            evt.preventDefault();
            if (closestIntEl?.classList.contains('resize-handle')) {
                const pSG = closestIntEl.closest('.shape'); // Parent Shape Group <g>
                AppState.setActiveElementState(pSG);
                if (AppState.activeElement && AppState.selectedElements.includes(AppState.activeElement)) {
                    AppState.setIsResizing(true);
                    AppState.setResizeHandleType(closestIntEl.dataset.handleType);
                    AppState.setDragOffsetX(sPos.x); // Store initial mouse down in SVG coords
                    AppState.setDragOffsetY(sPos.y);
                    const sD = AppState.shapes.find(s => s.element === AppState.activeElement);
                    if (sD && sD.type === 'group') { // Special setup for group resizing
                        AppState.setInitialGroupGlobalBBox(getGlobalBBoxOfChildren(sD, DOM.svgCanvas));
                        AppState.setInitialGroupTransformMatrix(sD.element.transform.baseVal.consolidate()?.matrix || DOM.svgCanvas.createSVGMatrix());
                    }
                }
            } else if (closestIntEl?.classList.contains('line-handle')) {
                const pLEl = document.getElementById(closestIntEl.dataset.parentId); AppState.setActiveElementState(pLEl);
                if (AppState.activeElement && AppState.selectedElements.includes(AppState.activeElement)) {
                    AppState.setIsDraggingLineEnd({ lineData: AppState.lines.find(l => l.element === AppState.activeElement), endType: closestIntEl.dataset.handleType });
                    document.body.classList.add('dragging-line-end'); // Show all connection points
                }
            } else if (closestIntEl?.classList.contains('line-center-handle')) {
                const pLId = closestIntEl.dataset.parentId; AppState.setActiveElementState(document.getElementById(pLId));
                if (AppState.activeElement && AppState.selectedElements.includes(AppState.activeElement)) { AppState.setIsDraggingLineCenter({ lineData: AppState.lines.find(l => l.element === AppState.activeElement) }); AppState.setLineDragStartCoords({ x1: parseFloat(AppState.activeElement.getAttribute('x1')), y1: parseFloat(AppState.activeElement.getAttribute('y1')), x2: parseFloat(AppState.activeElement.getAttribute('x2')), y2: parseFloat(AppState.activeElement.getAttribute('y2')) }); AppState.setDragOffsetX(sPos.x); AppState.setDragOffsetY(sPos.y); document.body.style.cursor = 'grabbing'; }
            } else if (target === DOM.svgCanvas || target === DOM.svgCanvasContainer) { // Click on empty canvas for marquee
                AppState.setIsMarqueeSelecting(true); AppState.setMarqueeStartPos(cPos); DOM.selectionRectElement.style.left = AppState.marqueeStartPos.x + 'px'; DOM.selectionRectElement.style.top = AppState.marqueeStartPos.y + 'px'; DOM.selectionRectElement.style.width = '0px'; DOM.selectionRectElement.style.height = '0px'; DOM.selectionRectElement.style.display = 'block';
                if (!evt.shiftKey) clearSelectionsInternal(false); // Clear existing selection if not shift-clicking
            } else if (closestIntEl) { // Clicked on a shape, line, or text-shape
                const mainEl = closestIntEl; // This is the actual element to select (could be a group)
                if (mainEl) {
                    if (!AppState.selectedElements.includes(mainEl) && !evt.shiftKey) { clearSelectionsInternal(false); toggleSelectionInternal(mainEl); } // Not selected, not shift: clear others, select this
                    else if (evt.shiftKey) { toggleSelectionInternal(mainEl); } // Shift: toggle this one
                    else if (AppState.selectedElements.includes(mainEl)) { /* Clicked on already selected item without shift, do nothing to selection, prepare for drag */ }


                    AppState.setActiveElementState(mainEl); // Set as active for potential drag
                    // Prepare for dragging if a shape/text-shape/group is selected (lines are handled by their handles or multi-drag)
                    if (AppState.selectedElements.includes(AppState.activeElement)) { // Check if the element (or group) is actually selected
                        AppState.setIsDragging(true);
                        AppState.setMultiDragInitialPositions([]); // Clear previous multi-drag data

                        AppState.selectedElements.forEach(selEl => {
                            if (selEl.classList.contains('text-shape')) {
                                AppState.multiDragInitialPositions.push({ el: selEl, x: parseFloat(selEl.getAttribute('x')), y: parseFloat(selEl.getAttribute('y')) });
                            } else if (selEl.classList.contains('shape')) { // Includes groups
                                const t = selEl.transform.baseVal.consolidate();
                                AppState.multiDragInitialPositions.push({ el: selEl, tx: t ? t.matrix.e : 0, ty: t ? t.matrix.f : 0 });
                            } else if (selEl.classList.contains('line')) {
                                AppState.multiDragInitialPositions.push({
                                    el: selEl,
                                    x1: parseFloat(selEl.getAttribute('x1')), y1: parseFloat(selEl.getAttribute('y1')),
                                    x2: parseFloat(selEl.getAttribute('x2')), y2: parseFloat(selEl.getAttribute('y2'))
                                });
                            }
                        });
                        // For multi-drag, dragOffsetX/Y is the initial mouse position.
                        // For single drag, it's mouse relative to element's origin.
                        if (AppState.selectedElements.length > 1) {
                            AppState.setDragOffsetX(dx); AppState.setDragOffsetY(dy);
                        } else if (AppState.activeElement) { // Single selected element
                            if (AppState.activeElement.classList.contains('text-shape')) { AppState.setDragOffsetX(dx - parseFloat(AppState.activeElement.getAttribute('x'))); AppState.setDragOffsetY(dy - parseFloat(AppState.activeElement.getAttribute('y'))); }
                            else if (AppState.activeElement.classList.contains('shape')) {
                                const t = AppState.activeElement.transform.baseVal.consolidate(); const cT = t ? t.matrix : { e: 0, f: 0 }; AppState.setDragOffsetX(dx - cT.e); AppState.setDragOffsetY(dy - cT.f);
                            }
                            // Lines are not dragged this way (handled by line handles or line center handle)
                        }
                    }
                }
            } else if (!evt.shiftKey) {
                clearSelectionsInternal(false);
            }
            return;
        }
        if (AppState.currentTool === 'line') {
            evt.preventDefault();
            const aTSG = target.closest('.shape:not(.text-shape)');
            const aCP = target.classList.contains('connection-point') ? target : null;
            if (aCP && aTSG) {
                const pSD = AppState.shapes.find(s => s.id === aTSG.id);
                if (pSD && pSD.type !== 'group') {
                    const gT = pSD.element.transform.baseVal.consolidate();
                    const gM = gT ? gT.matrix : DOM.svgCanvas.createSVGMatrix();
                    let pt = DOM.svgCanvas.createSVGPoint();
                    pt.x = parseFloat(aCP.getAttribute('cx')); pt.y = parseFloat(aCP.getAttribute('cy'));
                    const gAP = pt.matrixTransform(gM);
                    AppState.setLineStartPoint({ x: gAP.x, y: gAP.y, elementId: pSD.id, anchorType: aCP.dataset.anchorType });
                    const lineEl = createLineElement(AppState.lineStartPoint.x, AppState.lineStartPoint.y, sPos.x, sPos.y);
                    AppState.setTempLine(addLineData(lineEl, "", AppState.lineStartPoint));
                } else {
                    AppState.setLineStartPoint({ x: sPos.x, y: sPos.y, elementId: null, anchorType: null });
                    const lineEl = createLineElement(sPos.x, sPos.y, sPos.x, sPos.y);
                    AppState.setTempLine(addLineData(lineEl, "", AppState.lineStartPoint));
                }
            } else {
                AppState.setLineStartPoint({ x: sPos.x, y: sPos.y, elementId: null, anchorType: null });
                const lineEl = createLineElement(sPos.x, sPos.y, sPos.x, sPos.y);
                AppState.setTempLine(addLineData(lineEl, "", AppState.lineStartPoint));
            }
            return;
        }
    });

    DOM.svgCanvasContainer.addEventListener('pointermove',(evt)=>{
        const sPos=getSvgCoordinates(evt, DOM.svgCanvas);
        const cPos=getContainerCoordinates(evt, DOM.svgCanvasContainer);
        if(AppState.isDrawingShape){
            evt.preventDefault();
            const w = Math.abs(cPos.x - AppState.shapeDrawStartPos.containerX);
            const h = Math.abs(cPos.y - AppState.shapeDrawStartPos.containerY);
            const l = Math.min(cPos.x, AppState.shapeDrawStartPos.containerX);
            const t = Math.min(cPos.y, AppState.shapeDrawStartPos.containerY);
            DOM.tempDrawShapeElement.style.left = l + 'px';
            DOM.tempDrawShapeElement.style.top = t + 'px';
            DOM.tempDrawShapeElement.style.width = w + 'px';
            DOM.tempDrawShapeElement.style.height = h + 'px';
            if (AppState.currentTool === 'circle') {
                const r = Math.min(w,h);
                DOM.tempDrawShapeElement.style.width = r + 'px';
                DOM.tempDrawShapeElement.style.height = r + 'px';
                DOM.tempDrawShapeElement.style.borderRadius = '50%';
            } else {
                DOM.tempDrawShapeElement.style.borderRadius = (AppState.currentTool === 'rect') ? '0px' : '50%';
            }
            return;
        }
        if(AppState.isMarqueeSelecting){
            evt.preventDefault();
            const w = Math.abs(cPos.x - AppState.marqueeStartPos.x);
            const h = Math.abs(cPos.y - AppState.marqueeStartPos.y);
            const l = Math.min(cPos.x, AppState.marqueeStartPos.x);
            const t = Math.min(cPos.y, AppState.marqueeStartPos.y);
            DOM.selectionRectElement.style.left = l + 'px';
            DOM.selectionRectElement.style.top = t + 'px';
            DOM.selectionRectElement.style.width = w + 'px';
            DOM.selectionRectElement.style.height = h + 'px';
            return;
        }

        if(AppState.isResizing && AppState.activeElement){
            evt.preventDefault();
            const sD = AppState.shapes.find(s=>s.element===AppState.activeElement);
            if (!sD) return;

            if (sD.type === 'group') {
                const initialPointerSVG = { x: AppState.dragOffsetX, y: AppState.dragOffsetY };
                const currentPointerSVG = sPos;
                const handleTypeLocal = AppState.resizeHandleType;

                const initialGlobalChildrenBBox = AppState.initialGroupGlobalBBox;
                const initialGroupMatrix = AppState.initialGroupTransformMatrix;

                if (!initialGlobalChildrenBBox || !initialGroupMatrix || initialGlobalChildrenBBox.width === undefined) {
                    return;
                }

                let targetGlobalX = initialGlobalChildrenBBox.x;
                let targetGlobalY = initialGlobalChildrenBBox.y;
                let targetGlobalWidth = initialGlobalChildrenBBox.width;
                let targetGlobalHeight = initialGlobalChildrenBBox.height;

                const deltaX = currentPointerSVG.x - initialPointerSVG.x;
                const deltaY = currentPointerSVG.y - initialPointerSVG.y;

                if (handleTypeLocal.includes('e')) targetGlobalWidth += deltaX;
                if (handleTypeLocal.includes('w')) { targetGlobalWidth -= deltaX; targetGlobalX += deltaX; }
                if (handleTypeLocal.includes('s')) targetGlobalHeight += deltaY;
                if (handleTypeLocal.includes('n')) { targetGlobalHeight -= deltaY; targetGlobalY += deltaY; }

                targetGlobalWidth = Math.max(10, targetGlobalWidth);
                targetGlobalHeight = Math.max(10, targetGlobalHeight);

                const scaleX = (initialGlobalChildrenBBox.width === 0 || targetGlobalWidth === 0) ? 1 : targetGlobalWidth / initialGlobalChildrenBBox.width;
                const scaleY = (initialGlobalChildrenBBox.height === 0 || targetGlobalHeight === 0) ? 1 : targetGlobalHeight / initialGlobalChildrenBBox.height;

                const M = DOM.svgCanvas.createSVGMatrix()
                    .translate(targetGlobalX, targetGlobalY)
                    .scaleNonUniform(scaleX, scaleY)
                    .translate(-initialGlobalChildrenBBox.x, -initialGlobalChildrenBBox.y);

                const newGroupMatrix = M.multiply(initialGroupMatrix);
                sD.element.setAttribute('transform', `matrix(${newGroupMatrix.a} ${newGroupMatrix.b} ${newGroupMatrix.c} ${newGroupMatrix.d} ${newGroupMatrix.e} ${newGroupMatrix.f})`);

                updateResizeHandles(sD);
                sD.children.forEach(childId => {
                    const childShapeData = AppState.shapes.find(sh => sh.id === childId);
                    if (childShapeData) updateLineConnections(childShapeData.id);
                    const childLineData = AppState.lines.find(ln => ln.id === childId); // This will fail as lines are not in AppState.lines
                    // If a line is a child of a group, its handles are moved with the group.
                    // Their local positions relative to the line's local x1,y1,x2,y2 don't change.
                    // We might need to find the line DOM element and call updateAllLineHandles if its data is accessible.
                    // For now, assuming the transform handles it.
                    const lineEl = document.getElementById(childId);
                    if (lineEl && lineEl.classList.contains('line')) {
                        const actualLineData = AppState.lines.find(l => l.id === childId); // Try to find it, though it was removed
                        if (actualLineData) { // Should not be found if grouped correctly
                            updateAllLineHandles(actualLineData);
                        } else { // If not in AppState.lines, it's truly grouped. Handles move with group.
                            // To update handles based on local line coords (if they changed, which they don't on group drag)
                            // we would need to reconstruct a temporary lineData or have updateAllLineHandles take an element.
                        }
                    }
                });
                updateLineConnections(sD.id);


                if(AppState.selectedElements.length===1) updateInspector();

            } else {
                const vSEl=sD.shapeEl;
                if (!vSEl) return;
                const gT=AppState.activeElement.transform.baseVal.consolidate();
                const gM=gT?gT.matrix:DOM.svgCanvas.createSVGMatrix();
                const iGM=gM.inverse();
                let lMPt=DOM.svgCanvas.createSVGPoint();lMPt.x=sPos.x;lMPt.y=sPos.y;lMPt=lMPt.matrixTransform(iGM);
                let lDOPt=DOM.svgCanvas.createSVGPoint();lDOPt.x=AppState.dragOffsetX;lDOPt.y=AppState.dragOffsetY;lDOPt=lDOPt.matrixTransform(iGM);
                const lDX = lMPt.x - lDOPt.x;
                const lDY = lMPt.y - lDOPt.y;

                if(sD.type==='rect'){
                    let x=parseFloat(vSEl.getAttribute('x')),y=parseFloat(vSEl.getAttribute('y')),w=parseFloat(vSEl.getAttribute('width')),h=parseFloat(vSEl.getAttribute('height'));
                    if(AppState.resizeHandleType.includes('e'))w+=lDX;
                    if(AppState.resizeHandleType.includes('w')){x+=lDX;w-=lDX;}
                    if(AppState.resizeHandleType.includes('s'))h+=lDY;
                    if(AppState.resizeHandleType.includes('n')){y+=lDY;h-=lDY;}
                    if(w>10){vSEl.setAttribute('x',String(x));vSEl.setAttribute('width',String(w));}
                    if(h>10){vSEl.setAttribute('y',String(y));vSEl.setAttribute('height',String(h));}
                }else if(sD.type==='circle'){
                    const cx=parseFloat(vSEl.getAttribute('cx')||0),cy=parseFloat(vSEl.getAttribute('cy')||0);
                    const dist=Math.hypot(lMPt.x-cx,lMPt.y-cy);
                    if(dist>5)vSEl.setAttribute('r',String(dist));
                }else if(sD.type==='ellipse'){
                    let rx=parseFloat(vSEl.getAttribute('rx')||0),ry=parseFloat(vSEl.getAttribute('ry')||0);
                    const shapeCx = parseFloat(vSEl.getAttribute('cx') || 0);
                    const shapeCy = parseFloat(vSEl.getAttribute('cy') || 0);
                    if(AppState.resizeHandleType==='n'||AppState.resizeHandleType==='s') ry=Math.abs(lMPt.y-shapeCy);
                    if(AppState.resizeHandleType==='w'||AppState.resizeHandleType==='e') rx=Math.abs(lMPt.x-shapeCx);
                    if(rx>5)vSEl.setAttribute('rx',String(rx));
                    if(ry>5)vSEl.setAttribute('ry',String(ry));
                }
                AppState.setDragOffsetX(sPos.x);
                AppState.setDragOffsetY(sPos.y);
                updateConnectionPoints(sD);addResizeHandles(sD);updateLineConnections(sD.id);updateShapeTextLabelPosition(sD);if(AppState.selectedElements.length===1)updateInspector();
            }
        }
        else if(AppState.isDraggingLineEnd&&AppState.isDraggingLineEnd.lineData){
            evt.preventDefault();
            const lD = AppState.isDraggingLineEnd.lineData;
            const lEl = lD.element;
            let sToAttach = null;
            let cPt = {x: sPos.x, y: sPos.y, anchorType: null};

            const potentialTargets = Array.from(DOM.svgCanvas.querySelectorAll('.shape:not(.text-shape):not(.group)'));
            for(const pT of potentialTargets){
                const pTSD = AppState.shapes.find(s => s.element === pT);
                if(pTSD && pTSD.shapeEl) {
                    const pTGlobalBBox = getGlobalBBox(pTSD.shapeEl, DOM.svgCanvas);
                    if(pTGlobalBBox && sPos.x >= pTGlobalBBox.x && sPos.x <= pTGlobalBBox.right && sPos.y >= pTGlobalBBox.y && sPos.y <= pTGlobalBBox.bottom){
                        sToAttach = pT;
                        break;
                    }
                }
            }

            if(sToAttach){
                cPt = getClosestPointOnShapeForLine(sToAttach, sPos.x, sPos.y);
                const sDToAttach = AppState.shapes.find(s => s.element === sToAttach);
                if(AppState.isDraggingLineEnd.endType === 'start'){ lD.startShapeId = sDToAttach.id; lD.startAnchor = cPt.anchorType; }
                else { lD.endShapeId = sDToAttach.id; lD.endAnchor = cPt.anchorType; }
            } else {
                if(AppState.isDraggingLineEnd.endType === 'start'){ lD.startShapeId = null; lD.startAnchor = null; }
                else { lD.endShapeId = null; lD.endAnchor = null; }
            }

            if(AppState.isDraggingLineEnd.endType === 'start') { lEl.setAttribute('x1', String(cPt.x)); lEl.setAttribute('y1', String(cPt.y)); }
            else { lEl.setAttribute('x2', String(cPt.x)); lEl.setAttribute('y2', String(cPt.y)); }
            updateAllLineHandles(lD); updateShapeTextLabelPosition(lD); if(AppState.selectedElements.length===1)updateInspector();
        }
        else if(AppState.isDraggingLineCenter&&AppState.isDraggingLineCenter.lineData){
            evt.preventDefault();
            const lD = AppState.isDraggingLineCenter.lineData;
            const lEl = lD.element;
            const dx = sPos.x - AppState.dragOffsetX; const dy = sPos.y - AppState.dragOffsetY;
            lEl.setAttribute('x1', String(AppState.lineDragStartCoords.x1 + dx)); lEl.setAttribute('y1', String(AppState.lineDragStartCoords.y1 + dy));
            lEl.setAttribute('x2', String(AppState.lineDragStartCoords.x2 + dx)); lEl.setAttribute('y2', String(AppState.lineDragStartCoords.y2 + dy));
            updateAllLineHandles(lD); updateShapeTextLabelPosition(lD); if(AppState.selectedElements.length===1)updateInspector();
        }
        else if(AppState.isDragging && AppState.selectedElements.length > 0){ // Modified to check selectedElements
            evt.preventDefault();
            const mainDraggingElement = AppState.activeElement || AppState.selectedElements[0]; // Prefer active, fallback to first selected

            if(AppState.selectedElements.length > 1 && AppState.multiDragInitialPositions.length > 0){
                const dx = sPos.x - AppState.dragOffsetX; // Delta from the initial multi-drag mouse down
                const dy = sPos.y - AppState.dragOffsetY;

                AppState.multiDragInitialPositions.forEach(item => {
                    const el = item.el;
                    if (el.classList.contains('text-shape')) {
                        const nX = item.x + dx; const nY = item.y + dy;
                        el.setAttribute('x', String(nX)); el.setAttribute('y', String(nY));
                        Array.from(el.querySelectorAll('tspan')).forEach(ts => ts.setAttribute('x', String(nX)));
                    } else if (el.classList.contains('shape')) { // Includes groups
                        const nTX = item.tx + dx; const nTY = item.ty + dy;
                        el.setAttribute('transform', `translate(${nTX},${nTY})`);
                        const shapeData = AppState.shapes.find(sh => sh.element === el);
                        if (shapeData) {
                            updateLineConnections(shapeData.id);
                            if (shapeData.type === 'group') {
                                shapeData.children.forEach(childId => {
                                    const childShape = AppState.shapes.find(s => s.id === childId);
                                    if (childShape) updateLineConnections(childShape.id);
                                    // For lines within groups, their visual update is handled by group transform.
                                    // Handles update based on local coords, which don't change on parent drag.
                                });
                            }
                        }
                    } else if (el.classList.contains('line')) {
                        const lineData = AppState.lines.find(l => l.id === el.id); // Ensure we get full lineData
                        if (lineData) { // Check if lineData exists (it should if it's in multiDragInitialPositions)
                            const newX1 = item.x1 + dx; const newY1 = item.y1 + dy;
                            const newX2 = item.x2 + dx; const newY2 = item.y2 + dy;
                            el.setAttribute('x1', String(newX1)); el.setAttribute('y1', String(newY1));
                            el.setAttribute('x2', String(newX2)); el.setAttribute('y2', String(newY2));
                            updateAllLineHandles(lineData); // Pass full lineData
                            updateShapeTextLabelPosition(lineData);
                        }
                    }
                });
                if(AppState.selectedElements.length > 1) updateInspector(); // Update inspector for multi-selection (summary)
            } else if (mainDraggingElement && !mainDraggingElement.classList.contains('line')) { // Single element drag (shape or text-shape)
                if(mainDraggingElement.classList.contains('text-shape')){
                    const nX=sPos.x-AppState.dragOffsetX; const nY=sPos.y-AppState.dragOffsetY;
                    mainDraggingElement.setAttribute('x',String(nX)); mainDraggingElement.setAttribute('y',String(nY));
                    Array.from(mainDraggingElement.querySelectorAll('tspan')).forEach(ts=>ts.setAttribute('x',String(nX)));
                } else if(mainDraggingElement.classList.contains('shape')){ // Includes groups
                    const sD_drag=AppState.shapes.find(s=>s.element===mainDraggingElement);
                    if(sD_drag){
                        const nX=sPos.x-AppState.dragOffsetX; const nY=sPos.y-AppState.dragOffsetY;
                        mainDraggingElement.setAttribute('transform',`translate(${nX},${nY})`);
                        updateLineConnections(sD_drag.id);
                        if (sD_drag.type === 'group') {
                            sD_drag.children.forEach(childId => {
                                const childShape = AppState.shapes.find(s => s.id === childId);
                                if (childShape) updateLineConnections(childShape.id);
                                // Lines within groups are handled by group transform.
                            });
                        }
                    }
                }
                if(AppState.selectedElements.length===1) updateInspector();
            }
        }
        else if(AppState.tempLine?.element){
            evt.preventDefault();
            const lEl = AppState.tempLine.element;
            let sToAttach = null;
            let cPt = {x: sPos.x, y: sPos.y, anchorType: null};
            const potentialTargets = Array.from(DOM.svgCanvas.querySelectorAll('.shape:not(.text-shape):not(.group)'));
            for(const pT of potentialTargets){
                const pTSD = AppState.shapes.find(s => s.element === pT);
                if(pTSD && pTSD.shapeEl) {
                    const pTGlobalBBox = getGlobalBBox(pTSD.shapeEl, DOM.svgCanvas);
                    if(pTGlobalBBox && sPos.x >= pTGlobalBBox.x && sPos.x <= pTGlobalBBox.right && sPos.y >= pTGlobalBBox.y && sPos.y <= pTGlobalBBox.bottom){
                        sToAttach = pT; break;
                    }
                }
            }
            if(sToAttach){
                cPt = getClosestPointOnShapeForLine(sToAttach, sPos.x, sPos.y);
            }
            lEl.setAttribute('x2', String(cPt.x));
            lEl.setAttribute('y2', String(cPt.y));
            updateAllLineHandles(AppState.tempLine);
        }
    });

    document.addEventListener('pointerup',(evt)=>{
        let actionTakenForSaveState=null;
        if(AppState.isDrawingShape){
            DOM.tempDrawShapeElement.style.display = 'none';
            const svgEndX = getSvgCoordinates(evt, DOM.svgCanvas).x;
            const svgEndY = getSvgCoordinates(evt, DOM.svgCanvas).y;
            const startX = Math.min(AppState.shapeDrawStartPos.svgX, svgEndX);
            const startY = Math.min(AppState.shapeDrawStartPos.svgY, svgEndY);
            const width = Math.abs(svgEndX - AppState.shapeDrawStartPos.svgX);
            const height = Math.abs(svgEndY - AppState.shapeDrawStartPos.svgY);

            if(width > 5 || height > 5){
                const newShapeData = createShape(AppState.currentTool, startX, startY, width, height, AppState.currentTool);
                clearSelectionsInternal(false);
                toggleSelectionInternal(newShapeData.element);
                actionTakenForSaveState = `create ${AppState.currentTool}`;
            }
            AppState.setIsDrawingShape(false); setTool('select');
        }
        if(AppState.isMarqueeSelecting){

            const marqueeStyle = DOM.selectionRectElement.style;
            const marqueeContainerLeft = parseFloat(marqueeStyle.left || 0);
            const marqueeContainerTop = parseFloat(marqueeStyle.top || 0);
            const marqueeContainerWidth = parseFloat(marqueeStyle.width || 0);
            const marqueeContainerHeight = parseFloat(marqueeStyle.height || 0);


            const svgCanvasContainerRect = DOM.svgCanvasContainer.getBoundingClientRect();

            const marqueeScreenX = svgCanvasContainerRect.left + marqueeContainerLeft;
            const marqueeScreenY = svgCanvasContainerRect.top + marqueeContainerTop;


            const svgCTM = DOM.svgCanvas.getScreenCTM();
            if (!svgCTM) {
                AppState.setIsMarqueeSelecting(false); DOM.selectionRectElement.style.display = 'none'; return;
            }
            const invSvgCTM = svgCTM.inverse();

            let svgPoint = DOM.svgCanvas.createSVGPoint();
            svgPoint.x = marqueeScreenX;
            svgPoint.y = marqueeScreenY;
            let marqueeSvgTopLeft = svgPoint.matrixTransform(invSvgCTM);

            const marqueeSVGBox = {
                x: marqueeSvgTopLeft.x,
                y: marqueeSvgTopLeft.y,
                width: marqueeContainerWidth / AppState.currentZoom,
                height: marqueeContainerHeight / AppState.currentZoom
            };
            DOM.selectionRectElement.style.display = 'none';

            const intersectedElements = new Set();
            DOM.svgCanvas.querySelectorAll('.shape, .line, .text-shape').forEach(el => {
                if(el.closest('defs')) return;
                const elBBox = getGlobalBBox(el, DOM.svgCanvas);
                if(elBBox) {
                    if (rectsIntersect(marqueeSVGBox, elBBox)) {
                        const parentGroup = el.closest('g.shape.group');
                        const elementToAdd = parentGroup || el;
                        intersectedElements.add(elementToAdd);
                    }
                }
            });


            if (!evt.shiftKey) {
                clearSelectionsInternal(false);
                intersectedElements.forEach(el => toggleSelectionInternal(el));
            } else {
                intersectedElements.forEach(el => {
                    if (!AppState.selectedElements.includes(el)) {
                        toggleSelectionInternal(el);
                    }
                });
            }
            AppState.setIsMarqueeSelecting(false);
            if (intersectedElements.size > 0) {
                actionTakenForSaveState = "marquee select";
            }
        }
        if(AppState.isDragging){actionTakenForSaveState="drag element(s)";AppState.setIsDragging(false);AppState.setMultiDragInitialPositions([]);}
        if(AppState.isResizing){
            const sD = AppState.shapes.find(s=>s.element===AppState.activeElement);
            if (sD && sD.type === 'group') {
                updateResizeHandles(sD);
                AppState.setInitialGroupGlobalBBox(null);
                AppState.setInitialGroupTransformMatrix(null);
            }
            actionTakenForSaveState="resize element";AppState.setIsResizing(false);AppState.setResizeHandleType(null);
        }
        if(AppState.isDraggingLineCenter){
            document.body.style.cursor = 'default';
            AppState.setIsDraggingLineCenter(null);
            actionTakenForSaveState="move line";
        }
        if(AppState.isDraggingLineEnd?.lineData){
            document.body.classList.remove('dragging-line-end');
            const lD = AppState.isDraggingLineEnd.lineData;
            const sPos = getSvgCoordinates(evt, DOM.svgCanvas);
            let sToAttach = null;

            const potentialTargets = Array.from(DOM.svgCanvas.querySelectorAll('.shape:not(.text-shape):not(.group)'));
            for(const pT of potentialTargets){
                const pTSD = AppState.shapes.find(s => s.element === pT);
                if(pTSD && pTSD.shapeEl) {
                    const pTGlobalBBox = getGlobalBBox(pTSD.shapeEl, DOM.svgCanvas);
                    if(pTGlobalBBox && sPos.x >= pTGlobalBBox.x && sPos.x <= pTGlobalBBox.right && sPos.y >= pTGlobalBBox.y && sPos.y <= pTGlobalBBox.bottom){
                        sToAttach = pT; break;
                    }
                }
            }

            if(sToAttach){
                const sDToAttach = AppState.shapes.find(s => s.element === sToAttach);
                if (sDToAttach) {
                    const closestPtOnShape = getClosestPointOnShapeForLine(sToAttach, sPos.x, sPos.y);
                    const endType = AppState.isDraggingLineEnd.endType;

                    const oldConnectedShapeId = (endType === 'start') ? lD.startShapeId : lD.endShapeId;
                    if(oldConnectedShapeId && oldConnectedShapeId !== sDToAttach.id){ const oS = AppState.shapes.find(s=>s.id===oldConnectedShapeId); if(oS)oS.connections=oS.connections.filter(c=>!(c.lineId===lD.id && c.end === endType));}

                    if(endType === 'start'){
                        lD.startShapeId = sDToAttach.id; lD.startAnchor = closestPtOnShape.anchorType;
                        lD.element.setAttribute('x1', String(closestPtOnShape.x)); lD.element.setAttribute('y1', String(closestPtOnShape.y));
                    } else {
                        lD.endShapeId = sDToAttach.id; lD.endAnchor = closestPtOnShape.anchorType;
                        lD.element.setAttribute('x2', String(closestPtOnShape.x)); lD.element.setAttribute('y2', String(closestPtOnShape.y));
                    }
                    sDToAttach.connections = sDToAttach.connections.filter(c=>!(c.lineId===lD.id && c.end===endType));
                    sDToAttach.connections.push({lineId:lD.id, end:endType});
                    updateLineConnections(sDToAttach.id);
                }
            } else {
                const endType = AppState.isDraggingLineEnd.endType;
                const oldConnectedShapeId = (endType === 'start') ? lD.startShapeId : lD.endShapeId;
                if(oldConnectedShapeId){ const oS = AppState.shapes.find(s=>s.id===oldConnectedShapeId); if(oS)oS.connections=oS.connections.filter(c=>!(c.lineId===lD.id && c.end === endType)); }
                if(endType === 'start'){ lD.startShapeId=null; lD.startAnchor=null; lD.element.setAttribute('x1', String(sPos.x)); lD.element.setAttribute('y1', String(sPos.y));}
                else { lD.endShapeId=null; lD.endAnchor=null; lD.element.setAttribute('x2', String(sPos.x)); lD.element.setAttribute('y2', String(sPos.y));}

            }
            updateAllLineHandles(lD);
            AppState.setIsDraggingLineEnd(null);
            actionTakenForSaveState="drag line end (auto-join)";
        }
        if(AppState.tempLine){
            const lEl = AppState.tempLine.element;
            const x1 = parseFloat(lEl.getAttribute('x1')), y1 = parseFloat(lEl.getAttribute('y1'));
            const x2 = parseFloat(lEl.getAttribute('x2')), y2 = parseFloat(lEl.getAttribute('y2'));

            if(Math.hypot(x2-x1, y2-y1) > 5){
                const sPosUp = getSvgCoordinates(evt, DOM.svgCanvas);
                let endShapeToAttach = null;
                let endPt = {x: sPosUp.x, y: sPosUp.y, anchorType: null};

                const potentialTargets = Array.from(DOM.svgCanvas.querySelectorAll('.shape:not(.text-shape):not(.group)'));
                for(const pT of potentialTargets){
                    const pTSD = AppState.shapes.find(s => s.element === pT);
                    if(pTSD && pTSD.shapeEl) {
                        const pTGlobalBBox = getGlobalBBox(pTSD.shapeEl, DOM.svgCanvas);
                        if(pTGlobalBBox && sPosUp.x >= pTGlobalBBox.x && sPosUp.x <= pTGlobalBBox.right && sPosUp.y >= pTGlobalBBox.y && sPosUp.y <= pTGlobalBBox.bottom){
                            endShapeToAttach = pT; break;
                        }
                    }
                }

                if(endShapeToAttach){
                    endPt = getClosestPointOnShapeForLine(endShapeToAttach, sPosUp.x, sPosUp.y);
                    const endShapeData = AppState.shapes.find(s => s.element === endShapeToAttach);
                    if (endShapeData) {
                        AppState.tempLine.endShapeId = endShapeData.id;
                        AppState.tempLine.endAnchor = endPt.anchorType;
                        if(!endShapeData.connections.find(c=>c.lineId===AppState.tempLine.id && c.end==='end')) endShapeData.connections.push({lineId:AppState.tempLine.id,end:'end'});
                        lEl.setAttribute('x2', String(endPt.x)); lEl.setAttribute('y2', String(endPt.y));
                        updateLineConnections(endShapeData.id);
                    }
                }
                if(AppState.tempLine.startShapeId) {
                    const startShapeData = AppState.shapes.find(s => s.id === AppState.tempLine.startShapeId);
                    if(startShapeData && !startShapeData.connections.find(c=>c.lineId===AppState.tempLine.id && c.end==='start')) {
                        startShapeData.connections.push({lineId:AppState.tempLine.id,end:'start'});
                        updateLineConnections(startShapeData.id);
                    }
                }


                clearSelectionsInternal(false); toggleSelectionInternal(lEl);
                const labelText = prompt("Enter label for the line (optional):", "");
                if (labelText !== null && labelText.trim() !== "") {
                    AppState.tempLine.textContent = labelText;
                    if (!AppState.tempLine.textEl) {
                        AppState.tempLine.textEl = createTextLabel(labelText, (x1+parseFloat(lEl.getAttribute('x2')))/2, (y1+parseFloat(lEl.getAttribute('y2')))/2 - 5, AppState.tempLine.id);
                        (lEl.parentNode || DOM.svgCanvas).appendChild(AppState.tempLine.textEl);
                    } else {
                        AppState.tempLine.textEl.textContent = labelText;
                    }
                    updateShapeTextLabelPosition(AppState.tempLine);
                }
                updateAllLineHandles(AppState.tempLine);
                actionTakenForSaveState="create line (auto-join)";
            } else {
                lEl.remove();
                if(AppState.tempLine.textEl) AppState.tempLine.textEl.remove();
                AppState.lines.splice(AppState.lines.indexOf(AppState.tempLine), 1);
            }
            AppState.setTempLine(null); setTool('select');
        }

        if(AppState.isResizingInspector){AppState.setIsResizingInspector(false);document.body.style.cursor='default';}
        if(actionTakenForSaveState)saveState(actionTakenForSaveState);AppState.setActiveElementState(null);
    });

    DOM.svgCanvas.addEventListener('dblclick',(evt)=>{
        const target = evt.target;
        const sPos = getSvgCoordinates(evt, DOM.svgCanvas);
        let elementToEdit = null;
        let svgElementForBBox = null;

        const shapeOrLineOrText = target.closest('.shape, .line, .text-shape, .svg-text-label');

        if (shapeOrLineOrText) {
            if (shapeOrLineOrText.classList.contains('text-shape')) {
                elementToEdit = AppState.shapes.find(s => s.element === shapeOrLineOrText && s.type === 'textShape');
                if (elementToEdit) svgElementForBBox = elementToEdit.element;
            } else if (shapeOrLineOrText.classList.contains('svg-text-label')) {
                const parentEl = shapeOrLineOrText.closest('.shape, .line');
                if (parentEl) {
                    elementToEdit = AppState.shapes.find(s => s.element === parentEl) || AppState.lines.find(l => l.element === parentEl);
                    if (elementToEdit) {
                        svgElementForBBox = (elementToEdit.type === 'line' || elementToEdit.element?.classList.contains('line')) ? elementToEdit.element : (elementToEdit.shapeEl || elementToEdit.element);
                        if (elementToEdit.type === 'group' && !elementToEdit.textEl) {
                            elementToEdit.textEl = createTextLabel("", 0, 0);
                            elementToEdit.element.appendChild(elementToEdit.textEl);
                        }
                    }
                }
            } else if (shapeOrLineOrText.classList.contains('shape') || shapeOrLineOrText.classList.contains('line')) {
                elementToEdit = AppState.shapes.find(s => s.element === shapeOrLineOrText) || AppState.lines.find(l => l.element === shapeOrLineOrText);
                if (elementToEdit) {
                    svgElementForBBox = (elementToEdit.type === 'line' || elementToEdit.element?.classList.contains('line')) ? elementToEdit.element : (elementToEdit.shapeEl || elementToEdit.element);
                    if (!elementToEdit.textEl) {
                        const newText = (elementToEdit.type === 'group') ? "Group Text" : "Label";
                        const textX = (elementToEdit.type === 'line') ? (parseFloat(elementToEdit.element.getAttribute('x1')) + parseFloat(elementToEdit.element.getAttribute('x2')))/2 : 0;
                        const textY = (elementToEdit.type === 'line') ? (parseFloat(elementToEdit.element.getAttribute('y1')) + parseFloat(elementToEdit.element.getAttribute('y2')))/2 - 5 : 0;

                        elementToEdit.textEl = createTextLabel(newText, textX, textY, elementToEdit.element.classList.contains('line') ? elementToEdit.id : null);

                        if (elementToEdit.type !== 'line') {
                            elementToEdit.element.appendChild(elementToEdit.textEl);
                        } else {
                            (elementToEdit.element.parentNode || DOM.svgCanvas).appendChild(elementToEdit.textEl);
                        }
                        elementToEdit.textContent = newText;
                    }
                }
            }
        }

        if (elementToEdit && svgElementForBBox) {
            showTextEditor(elementToEdit, svgElementForBBox);
        } else if (AppState.currentTool !== 'text' && (target === DOM.svgCanvas || target === DOM.svgCanvasContainer)) {
            const newTextData = createTextShape(sPos.x, sPos.y, "New Text");
            clearSelectionsInternal(false);
            toggleSelectionInternal(newTextData.element);
            showTextEditor(newTextData, newTextData.element);
            saveState("create text on dblclick");
        }
    });

    const closeParentDropdown = (buttonEl) => {
        if (buttonEl) {
            const parentDropdownContent = buttonEl.closest('.dropdown-content');
            if (parentDropdownContent) parentDropdownContent.style.display = 'none';
        }
    };

    if(DOM.selectToolBtn) DOM.selectToolBtn.addEventListener('click',()=>setTool('select'));
    if(DOM.textToolBtn) DOM.textToolBtn.addEventListener('click',()=>setTool('text'));
    if(DOM.rectToolBtn) DOM.rectToolBtn.addEventListener('click',()=>setTool('rect'));
    if(DOM.circleToolBtn) DOM.circleToolBtn.addEventListener('click',()=>setTool('circle'));
    if(DOM.ovalToolBtn) DOM.ovalToolBtn.addEventListener('click',()=>setTool('ellipse'));
    if(DOM.lineToolBtn) DOM.lineToolBtn.addEventListener('click',()=>setTool('line'));

    if(DOM.joinToolBtn) DOM.joinToolBtn.addEventListener('click', () => {
        const selectedLines = AppState.selectedElements.filter(el => el.classList.contains('line'));
        const selectedShapes = AppState.selectedElements.filter(el => el.classList.contains('shape') && !el.classList.contains('text-shape') && !el.classList.contains('group'));

        if (selectedLines.length === 1 && selectedShapes.length === 1) {
            const lineEl = selectedLines[0];
            const shapeEl = selectedShapes[0];
            const lineData = AppState.lines.find(l => l.element === lineEl);
            const shapeData = AppState.shapes.find(s => s.element === shapeEl);

            if (!lineData || !shapeData || !shapeData.shapeEl) {
                console.warn("Join: Invalid line or shape data.");
                return;
            }

            const x1 = parseFloat(lineEl.getAttribute('x1'));
            const y1 = parseFloat(lineEl.getAttribute('y1'));
            const x2 = parseFloat(lineEl.getAttribute('x2'));
            const y2 = parseFloat(lineEl.getAttribute('y2'));

            const shapeVisualBBox = getGlobalBBox(shapeData.shapeEl, DOM.svgCanvas);
            if (!shapeVisualBBox) { console.warn("Join: Could not get shape bbox."); return; }
            const shapeCenterX = shapeVisualBBox.x + shapeVisualBBox.width / 2;
            const shapeCenterY = shapeVisualBBox.y + shapeVisualBBox.height / 2;

            const distStartToShape = Math.hypot(x1 - shapeCenterX, y1 - shapeCenterY);
            const distEndToShape = Math.hypot(x2 - shapeCenterX, y2 - shapeCenterY);

            let endToConnect, existingConnectionShapeId, otherEndShapeId;
            if (distStartToShape <= distEndToShape) {
                if (!lineData.startShapeId || lineData.endShapeId === shapeData.id) endToConnect = 'start';
                else if (!lineData.endShapeId) endToConnect = 'end';
                else endToConnect = 'start';
            } else {
                if (!lineData.endShapeId || lineData.startShapeId === shapeData.id) endToConnect = 'end';
                else if (!lineData.startShapeId) endToConnect = 'start';
                else endToConnect = 'end';
            }

            existingConnectionShapeId = (endToConnect === 'start') ? lineData.startShapeId : lineData.endShapeId;
            otherEndShapeId = (endToConnect === 'start') ? lineData.endShapeId : lineData.startShapeId;

            if (otherEndShapeId === shapeData.id) {
                showConfirmationModal(DOM.modalMessage, DOM.confirmationModal, AppState.currentModalActionObject, "Cannot connect both ends of a line to the same shape with this action.", () => { DOM.confirmationModal.classList.add('hidden');}); DOM.modalConfirmBtn.textContent = 'OK'; DOM.modalCancelBtn.classList.add('hidden');
                return;
            }

            if (existingConnectionShapeId && existingConnectionShapeId !== shapeData.id) {
                const oldShapeData = AppState.shapes.find(s => s.id === existingConnectionShapeId);
                if (oldShapeData) {
                    oldShapeData.connections = oldShapeData.connections.filter(c => !(c.lineId === lineData.id && c.end === endToConnect));
                }
            }

            const lineEndX = (endToConnect === 'start') ? x1 : x2;
            const lineEndY = (endToConnect === 'start') ? y1 : y2;
            const closestPoint = getClosestPointOnShapeForLine(shapeEl, lineEndX, lineEndY);

            if (endToConnect === 'start') {
                lineEl.setAttribute('x1', String(closestPoint.x));
                lineEl.setAttribute('y1', String(closestPoint.y));
                lineData.startShapeId = shapeData.id;
                lineData.startAnchor = closestPoint.anchorType;
            } else {
                lineEl.setAttribute('x2', String(closestPoint.x));
                lineEl.setAttribute('y2', String(closestPoint.y));
                lineData.endShapeId = shapeData.id;
                lineData.endAnchor = closestPoint.anchorType;
            }

            shapeData.connections = shapeData.connections.filter(c => !(c.lineId === lineData.id && c.end === endToConnect));
            shapeData.connections.push({ lineId: lineData.id, end: endToConnect });

            updateAllLineHandles(lineData);
            updateShapeTextLabelPosition(lineData);
            saveState("join line to shape");
            console.log(`Line ${lineData.id} (${endToConnect}) joined to shape ${shapeData.id}`);
        } else {
            showConfirmationModal(DOM.modalMessage, DOM.confirmationModal, AppState.currentModalActionObject, "Please select one line and one shape (not a group or text shape) to join.", () => { DOM.confirmationModal.classList.add('hidden'); });
            DOM.modalConfirmBtn.textContent = 'OK'; DOM.modalCancelBtn.classList.add('hidden');
        }
        setTool('select');
        closeParentDropdown(DOM.joinToolBtn);
    });

    if(DOM.unjoinToolBtn) DOM.unjoinToolBtn.addEventListener('click', () => {
        let unjoinedSomething = false;
        [...AppState.selectedElements].forEach(sel => {
            if (sel.classList.contains('line')) {
                const lineData = AppState.lines.find(l => l.element === sel);
                if (lineData) {
                    if (lineData.startShapeId) {
                        const shape = AppState.shapes.find(s => s.id === lineData.startShapeId);
                        if (shape) shape.connections = shape.connections.filter(c => !(c.lineId === lineData.id && c.end === 'start'));
                        lineData.startShapeId = null; lineData.startAnchor = null; unjoinedSomething = true;
                    }
                    if (lineData.endShapeId) {
                        const shape = AppState.shapes.find(s => s.id === lineData.endShapeId);
                        if (shape) shape.connections = shape.connections.filter(c => !(c.lineId === lineData.id && c.end === 'end'));
                        lineData.endShapeId = null; lineData.endAnchor = null; unjoinedSomething = true;
                    }
                    if (unjoinedSomething) updateAllLineHandles(lineData);
                }
            } else if (sel.classList.contains('shape') && !sel.classList.contains('group') && !sel.classList.contains('text-shape')) {
                const shapeData = AppState.shapes.find(s => s.element === sel);
                if (shapeData && shapeData.connections.length > 0) {
                    [...shapeData.connections].forEach(conn => {
                        const lineData = AppState.lines.find(l => l.id === conn.lineId);
                        if (lineData) {
                            if (conn.end === 'start' && lineData.startShapeId === shapeData.id) {
                                lineData.startShapeId = null; lineData.startAnchor = null; unjoinedSomething = true;
                            } else if (conn.end === 'end' && lineData.endShapeId === shapeData.id) {
                                lineData.endShapeId = null; lineData.endAnchor = null; unjoinedSomething = true;
                            }
                            if (unjoinedSomething) updateAllLineHandles(lineData);
                        }
                    });
                    shapeData.connections = [];
                }
            }
        });
        if (unjoinedSomething) {
            saveState("unjoin elements");
            console.log("Elements unjoined.");
        } else {
            showConfirmationModal(DOM.modalMessage, DOM.confirmationModal, AppState.currentModalActionObject, "Select a connected line or shape to unjoin.", () => { DOM.confirmationModal.classList.add('hidden');});
            DOM.modalConfirmBtn.textContent = 'OK'; DOM.modalCancelBtn.classList.add('hidden');
        }
        setTool('select');
        closeParentDropdown(DOM.unjoinToolBtn);
    });


    DOM.lineColorCtrl.addEventListener('input',(e)=>{
        AppState.setNextStyle('lineColor', e.target.value);
        AppState.selectedElements.forEach(sel => {
            if(sel.classList.contains('line')) sel.setAttribute('stroke', e.target.value);
            else if(sel.classList.contains('shape') && !sel.classList.contains('text-shape')){
                const sVis = sel.querySelector('rect,circle,ellipse');
                if(sVis) sVis.setAttribute('stroke', e.target.value);
                else if (sel.classList.contains('group')) {
                    const groupData = AppState.shapes.find(s => s.element === sel);
                    groupData?.children.forEach(childId => {
                        const childEl = document.getElementById(childId);
                        if(childEl?.classList.contains('shape') && !childEl?.classList.contains('text-shape')) {
                            const childVis = childEl.querySelector('rect,circle,ellipse');
                            if(childVis) childVis.setAttribute('stroke', e.target.value);
                        } else if (childEl?.classList.contains('line')) {
                            childEl.setAttribute('stroke', e.target.value);
                        }
                    });
                }
            }
        });
        if(AppState.selectedElements.length > 0) saveState("change line color");
    });
    DOM.fillColorCtrl.addEventListener('input',(e)=>{
        AppState.setNextStyle('fillColor', e.target.value);
        AppState.selectedElements.forEach(sel => {
            if(sel.classList.contains('shape') && !sel.classList.contains('text-shape')){
                const sVis = sel.querySelector('rect,circle,ellipse');
                if(sVis) sVis.setAttribute('fill', e.target.value);
                else if (sel.classList.contains('group')) {
                    const groupData = AppState.shapes.find(s => s.element === sel);
                    groupData?.children.forEach(childId => {
                        const childEl = document.getElementById(childId);
                        if(childEl?.classList.contains('shape') && !childEl?.classList.contains('text-shape')) {
                            const childVis = childEl.querySelector('rect,circle,ellipse');
                            if(childVis) childVis.setAttribute('fill', e.target.value);
                        }
                    });
                }
            }
        });
        if(AppState.selectedElements.length > 0) saveState("change fill color");
    });
    DOM.lineStyleCtrl.addEventListener('change',(e)=>{
        AppState.setNextStyle('lineStyle', e.target.value);
        AppState.selectedElements.forEach(sel => {
            if(sel.classList.contains('line')) applyLineStyle(sel, e.target.value);
        });
        if(AppState.selectedElements.length > 0) saveState("change line style");
    });
    DOM.arrowStyleCtrl.addEventListener('change',(e)=>{
        AppState.setNextStyle('arrowStyle', e.target.value);
        AppState.selectedElements.forEach(sel => {
            if(sel.classList.contains('line')) applyArrowStyle(sel, e.target.value);
        });
        if(AppState.selectedElements.length > 0) saveState("change arrow style");
    });

    if(DOM.textEditorSave)DOM.textEditorSave.addEventListener('click',saveTextEditInternal);
    if(DOM.textInputOverlayCloseBtn)DOM.textInputOverlayCloseBtn.addEventListener('click',hideTextEditorInternal);
    if(DOM.textEditorInput){
        DOM.textEditorInput.addEventListener('keydown', (e) => { if(e.key === 'Escape') hideTextEditorInternal(); });
        DOM.textEditorInput.addEventListener('blur', (e) => {
            if(DOM.textInputOverlay.style.display === 'block' && !e.relatedTarget?.closest('#textInputOverlay')) {
                saveTextEditInternal();
            }
        });
    }
    DOM.fontFamilyInput.addEventListener('change',(e)=>{ AppState.setNextStyle('fontFamily', e.target.value); applyTextStyles({fontFamily: e.target.value}); });
    DOM.fontSizeInput.addEventListener('change',(e)=>{ const val = parseInt(e.target.value); AppState.setNextStyle('fontSize', val); applyTextStyles({fontSize: val+'px'}); });
    DOM.fontBoldBtn.addEventListener('click',()=>{ const isBold = !DOM.fontBoldBtn.classList.contains('bg-blue-200'); DOM.fontBoldBtn.classList.toggle('bg-blue-200', isBold); AppState.setNextStyle('fontBold', isBold); applyTextStyles({fontWeight: isBold ? 'bold' : 'normal'}); });
    DOM.fontItalicBtn.addEventListener('click',()=>{ const isItalic = !DOM.fontItalicBtn.classList.contains('bg-blue-200'); DOM.fontItalicBtn.classList.toggle('bg-blue-200', isItalic); AppState.setNextStyle('fontItalic', isItalic); applyTextStyles({fontStyle: isItalic ? 'italic' : 'normal'}); });
    DOM.fontColorInput.addEventListener('input',(e)=>{ AppState.setNextStyle('fontColor', e.target.value); applyTextStyles({fill: e.target.value}); });

    DOM.zoomSlider.addEventListener('input',(e)=>{
        const newZoom = parseFloat(e.target.value);
        AppState.setCurrentZoom(newZoom);
        DOM.svgCanvas.style.transform = `scale(${newZoom})`;
        DOM.zoomValueDisplay.textContent = `${Math.round(newZoom * 100)}%`;
    });
    DOM.toggleTextVisibilityCheckbox.addEventListener('change',(e)=>{
        const hide = e.target.checked;
        DOM.svgCanvas.querySelectorAll('.svg-text-label').forEach(txtEl => {
            txtEl.classList.toggle('hidden-text', hide);
        });
    });

    if(DOM.bringForwardBtn)DOM.bringForwardBtn.addEventListener('click',()=>{
        AppState.selectedElements.forEach(el => { if(el.parentNode) el.parentNode.appendChild(el); });
        saveState("bring forward"); closeParentDropdown(DOM.bringForwardBtn);
    });
    if(DOM.sendBackwardBtn)DOM.sendBackwardBtn.addEventListener('click',()=>{
        AppState.selectedElements.slice().reverse().forEach(el => {
            if(el.parentNode){
                const defs = el.parentNode.querySelector('defs');
                const firstChildNotDefs = defs ? defs.nextSibling : el.parentNode.firstChild;
                el.parentNode.insertBefore(el, firstChildNotDefs);
            }
        });
        saveState("send backward"); closeParentDropdown(DOM.sendBackwardBtn);
    });
    if(DOM.deleteBtn)DOM.deleteBtn.addEventListener('click',()=>{
        if(AppState.selectedElements.length > 0){
            showConfirmationModal(DOM.modalMessage, DOM.confirmationModal, AppState.currentModalActionObject,
                `Delete ${AppState.selectedElements.length} element(s)? This action also removes connected lines for shapes and children of groups.`,
                () => {
                    [...AppState.selectedElements].forEach(el => {
                        removeElementDataInternal(el);
                        el.remove();
                    });
                    AppState.setSelectedElementsState([]);
                    updateInspector();
                    saveState("delete elements");
                    DOM.confirmationModal.classList.add('hidden');
                    DOM.modalConfirmBtn.textContent = 'Confirm'; DOM.modalCancelBtn.classList.remove('hidden');
                }
            );
        }
    });

    document.addEventListener('keydown',(e)=>{
        if(DOM.textInputOverlay.style.display === 'block' || document.activeElement === DOM.svgCodeEditor) return;
        if(e.key === 'Delete' || e.key === 'Backspace'){ e.preventDefault(); if(DOM.deleteBtn && !DOM.deleteBtn.disabled) DOM.deleteBtn.click(); }
        else if((e.ctrlKey||e.metaKey) && e.key.toLowerCase() === 'z'){ e.preventDefault(); if(DOM.undoBtn && !DOM.undoBtn.disabled) DOM.undoBtn.click(); }
        else if((e.ctrlKey||e.metaKey) && e.key.toLowerCase() === 'y'){ e.preventDefault(); if(DOM.redoBtn && !DOM.redoBtn.disabled) DOM.redoBtn.click(); }
        else if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='g'&&!e.shiftKey){e.preventDefault();if(DOM.groupElementsBtn)DOM.groupElementsBtn.click();}
        else if((e.ctrlKey||e.metaKey)&&e.shiftKey&&e.key.toLowerCase()==='g'){e.preventDefault();if(DOM.ungroupElementsBtn)DOM.ungroupElementsBtn.click();}
        else if(e.key.toLowerCase() === 'v'){ e.preventDefault(); if(DOM.selectToolBtn) DOM.selectToolBtn.click(); }
        else if(e.key.toLowerCase() === 't'){ e.preventDefault(); if(DOM.textToolBtn) DOM.textToolBtn.click(); }
        else if(e.key.toLowerCase() === 'r'){ e.preventDefault(); if(DOM.rectToolBtn) DOM.rectToolBtn.click(); }
        else if(e.key.toLowerCase() === 'c'){ e.preventDefault(); if(DOM.circleToolBtn) DOM.circleToolBtn.click(); }
        else if(e.key.toLowerCase() === 'e'){ e.preventDefault(); if(DOM.ovalToolBtn) DOM.ovalToolBtn.click(); }
        else if(e.key.toLowerCase() === 'l'){ e.preventDefault(); if(DOM.lineToolBtn) DOM.lineToolBtn.click(); }
        else if(e.key === 'Escape'){ hideTextEditorInternal(); clearSelectionsInternal(false); }
    });

    if(DOM.undoBtn)DOM.undoBtn.addEventListener('click',()=>{ undo(); closeParentDropdown(DOM.undoBtn);});
    if(DOM.redoBtn)DOM.redoBtn.addEventListener('click',()=>{ redo(); closeParentDropdown(DOM.redoBtn);});

    if(DOM.modalConfirmBtn) DOM.modalConfirmBtn.addEventListener('click', () => {
        if(AppState.currentModalActionObject.action) AppState.currentModalActionObject.action();
        DOM.confirmationModal.classList.add('hidden');
        DOM.modalConfirmBtn.textContent = 'Confirm';
        DOM.modalCancelBtn.classList.remove('hidden');
        AppState.currentModalActionObject.action = null;
    });
    if(DOM.modalCancelBtn) DOM.modalCancelBtn.addEventListener('click', () => {
        DOM.confirmationModal.classList.add('hidden');
        DOM.modalConfirmBtn.textContent = 'Confirm';
        DOM.modalCancelBtn.classList.remove('hidden');
        AppState.currentModalActionObject.action = null;
    });

    if(DOM.applySvgChangesBtn)DOM.applySvgChangesBtn.addEventListener('click',()=>{
        if(AppState.selectedElements.length === 1){
            const selectedOriginalElement = AppState.selectedElements[0];
            const newSvgString = DOM.svgCodeEditor.value.replace(/\n?/g, '');
            try {
                const parser = new DOMParser();
                const newDoc = parser.parseFromString(newSvgString, "image/svg+xml");
                const newElementFromSVG = newDoc.documentElement;

                if (newDoc.getElementsByTagName("parsererror").length > 0 || !newElementFromSVG) {
                    throw new Error("Invalid SVG markup.");
                }

                newElementFromSVG.id = selectedOriginalElement.id;
                selectedOriginalElement.classList.forEach(cls => {
                    if(!newElementFromSVG.classList.contains(cls)) newElementFromSVG.classList.add(cls);
                });
                if ((newElementFromSVG.classList.contains('shape') || newElementFromSVG.classList.contains('text-shape')) && !newElementFromSVG.classList.contains('draggable')) {
                    newElementFromSVG.classList.add('draggable');
                }

                selectedOriginalElement.parentNode.replaceChild(newElementFromSVG, selectedOriginalElement);

                removeElementDataInternal(selectedOriginalElement);

                let newElementData;
                if (newElementFromSVG.classList.contains('line')) {
                    newElementData = addLineData(newElementFromSVG, newElementFromSVG.querySelector(`text.svg-text-label[data-line-id="${newElementFromSVG.id}"]`)?.textContent || "");
                    recreateLineHandles(newElementData);
                } else if (newElementFromSVG.classList.contains('text-shape')) {
                    newElementData = addShapeData(newElementFromSVG, null, 'textShape', newElementFromSVG.textContent);
                } else if (newElementFromSVG.classList.contains('shape')) {
                    const visualEl = newElementFromSVG.querySelector('rect, circle, ellipse');
                    const type = newElementFromSVG.classList.contains('group') ? 'group' : visualEl?.tagName.toLowerCase() || 'rect';
                    newElementData = addShapeData(newElementFromSVG, visualEl, type, newElementFromSVG.querySelector('text.svg-text-label')?.textContent || "");
                    if (type !== 'textShape') {
                        addConnectionPoints(newElementData);
                        addResizeHandles(newElementData);
                    }
                    if (type === 'group') {
                        newElementData.children = Array.from(newElementFromSVG.children)
                            .map(childNode => childNode.id)
                            .filter(id => id && (document.getElementById(id)?.classList.contains('shape') || document.getElementById(id)?.classList.contains('line') || document.getElementById(id)?.classList.contains('text-shape')));
                    }
                }

                AppState.setSelectedElementsState([newElementFromSVG]);
                updateInspector();
                updateTextControlsForSelected();
                saveState("apply SVG changes from editor");

            } catch (err) {
                console.error("Error applying SVG changes:", err);
                showConfirmationModal(DOM.modalMessage, DOM.confirmationModal, AppState.currentModalActionObject, `Error applying SVG: ${err.message}. Reverting editor.`, () => {
                    DOM.confirmationModal.classList.add('hidden');
                    DOM.modalConfirmBtn.textContent = 'Confirm'; DOM.modalCancelBtn.classList.remove('hidden');
                    updateInspector();
                });
                DOM.modalConfirmBtn.textContent = 'OK'; DOM.modalCancelBtn.classList.add('hidden');
            }
        }
    });
    DOM.inspectorResizeHandle.addEventListener('pointerdown',(e)=>{
        AppState.setIsResizingInspector(true);
        AppState.setInspectorResizeStartY(e.clientY);
        AppState.setInspectorStartHeight(DOM.svgInspectorPane.offsetHeight);
        document.body.style.cursor = 'ns-resize';
    });
    document.addEventListener('pointermove', (e) => {
        if (!AppState.isResizingInspector) return;
        const dy = e.clientY - AppState.inspectorResizeStartY;
        let newHeight = AppState.inspectorStartHeight - dy;
        newHeight = Math.max(80, Math.min(newHeight, window.innerHeight * 0.7));
        DOM.svgInspectorPane.style.height = newHeight + 'px';
    });
    // Global pointerup for inspector resize and other drag operations
    document.addEventListener('pointerup', (evt) => { // Changed from specific pointerup to global for inspector
        if (AppState.isResizingInspector) {
            AppState.setIsResizingInspector(false);
            document.body.style.cursor = 'default';
        }
        // Other pointerup logic for canvas interactions is handled by the one attached to 'document' later.
    });

    function initializeElementsFromSVG(isImportOrRestore = false) {
        if (!isImportOrRestore) {
            clearCanvasAndStateInternal(false);
        }

        const allElementsInCanvas = DOM.svgCanvas.querySelectorAll('.shape, .line, .text-shape');

        allElementsInCanvas.forEach(el => {
            try {
                if(el.closest('defs')) {
                    return;
                }

                if (el.classList.contains('line')) {
                    if (!AppState.lines.find(l => l.id === el.id)) {
                        const textContent = el.querySelector(`text.svg-text-label[data-line-id="${el.id}"]`)?.textContent || "";
                        addLineData(el, textContent);
                    }
                } else if (el.classList.contains('text-shape')) {
                    if (!AppState.shapes.find(s => s.id === el.id && s.type === 'textShape')) {
                        addShapeData(el, null, 'textShape', el.textContent);
                    }
                } else if (el.classList.contains('shape')) {
                    if (!AppState.shapes.find(s => s.id === el.id)) {
                        const visualEl = el.querySelector('rect, circle, ellipse');
                        const type = el.classList.contains('group') ? 'group' : (visualEl?.tagName.toLowerCase() || 'rect');
                        const textContent = el.querySelector('text.svg-text-label')?.textContent || "";
                        const shapeData = addShapeData(el, visualEl, type, textContent);

                        if (type === 'group') {
                            shapeData.children = Array.from(el.children)
                                .map(childNode => childNode.id)
                                .filter(id => {
                                    const childExists = document.getElementById(id);
                                    const isShapeOrLine = childExists && (childExists.classList.contains('shape') || childExists.classList.contains('line') || childExists.classList.contains('text-shape'));
                                    return id && isShapeOrLine;
                                });
                        }
                    }
                }
            } catch (error) {
                console.error(`Error processing element ${el.id} during initializeElementsFromSVG:`, error, el);
            }
        });

        AppState.shapes.forEach(s => {
            try {
                if (s.type !== 'textShape' && s.type !== 'group') {
                    updateLineConnections(s.id);
                } else if (s.type === 'group') {
                    updateResizeHandles(s);
                    s.children.forEach(childId => {
                        const childShape = AppState.shapes.find(cs => cs.id === childId);
                        if (childShape && childShape.type !== 'textShape' && childShape.type !== 'group') {
                            updateLineConnections(childShape.id);
                        }
                    });
                }
            } catch (error) {
                console.error(`Error updating connections/handles for shape ${s.id}:`, error);
            }
        });
        AppState.lines.forEach(l => {
            try {
                recreateLineHandles(l);
            } catch (error) {
                console.error(`Error recreating handles for line ${l.id}:`, error);
            }
        });

        if (!isImportOrRestore) {
            saveState("initial canvas load");
        }
    }


    function loadDiagramExample(key){
        if(diagramExamplesData[key]){
            clearCanvasAndStateInternal(false);

            const tempContainer = document.createElement('div');
            tempContainer.innerHTML = `<svg xmlns="${AppState.SVG_NAMESPACE}">${diagramExamplesData[key]}</svg>`;

            const newElements = Array.from(tempContainer.firstChild.childNodes);
            const defs = DOM.svgCanvas.querySelector('defs');
            const insertBeforeTarget = (defs && defs.nextSibling) ? defs.nextSibling : DOM.svgCanvas.firstChild;

            newElements.forEach(elNode => {
                if (elNode.nodeType === 1) {
                    DOM.svgCanvas.insertBefore(elNode.cloneNode(true), insertBeforeTarget);
                }
            });

            initializeElementsFromSVG(true);
            saveState(`load example: ${key}`);
            updateInspector();
            updateTextControlsForSelected();
        }
    }
    if(DOM.diagramExamplesSelect)DOM.diagramExamplesSelect.addEventListener('change',(e)=>{
        if(e.target.value) loadDiagramExample(e.target.value);
    });

    if(DOM.exportSVGBtn)DOM.exportSVGBtn.addEventListener('click',()=>{
        if (!DOM.svgCanvas) { console.error("SVG Canvas element not found for export."); return; }
        const widthVal = DOM.svgCanvas.getAttribute('width');
        const heightVal = DOM.svgCanvas.getAttribute('height');
        const namespaceVal = AppState.SVG_NAMESPACE;

        const defsContent = DOM.svgCanvas.querySelector('defs').outerHTML;
        const elementsToExport = [];

        DOM.svgCanvas.childNodes.forEach(node => {
            if (node.nodeType === 1 && node.tagName.toLowerCase() !== 'defs') {
                if (node.classList.contains('resize-handle') ||
                    node.classList.contains('connection-point') ||
                    node.classList.contains('line-handle') ||
                    node.classList.contains('line-center-handle')) {
                    return;
                }

                const clone = node.cloneNode(true);
                clone.querySelectorAll('.resize-handle, .connection-point, .line-handle, .line-center-handle').forEach(h => h.remove());
                elementsToExport.push(clone.outerHTML);
            }
        });
        const svgContent = `<svg width="${widthVal}" height="${heightVal}" xmlns="${namespaceVal}">${defsContent}${elementsToExport.join('')}</svg>`;

        const formattedSvg = formatSVG(svgContent);
        const blob = new Blob([formattedSvg], {type: 'image/svg+xml;charset=utf-8'});
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url; a.download = 'diagram.svg'; document.body.appendChild(a); a.click();
        document.body.removeChild(a); URL.revokeObjectURL(url);
    });
    if(DOM.exportJSONBtn)DOM.exportJSONBtn.addEventListener('click',()=>{
        const dataToExport = {
            shapes: AppState.shapes.map(s => {
                const shapeClone = {...s, element: null, shapeEl: null, textEl: null};
                if (s.element && s.element.transform && s.element.transform.baseVal.length > 0) {
                    shapeClone.transform = s.element.getAttribute('transform');
                }
                if (s.shapeEl) {
                    shapeClone.shapeElAttributes = {};
                    Array.from(s.shapeEl.attributes).forEach(attr => {
                        shapeClone.shapeElAttributes[attr.name] = attr.value;
                    });
                }
                if (s.type === 'textShape' && s.element) {
                    shapeClone.textAttributes = {};
                    Array.from(s.element.attributes).forEach(attr => {
                        shapeClone.textAttributes[attr.name] = attr.value;
                    });
                }
                return shapeClone;
            }),
            lines: AppState.lines.map(l => {
                const lineClone = {...l, element: null, textEl: null, centerHandleElement: null};
                if (l.element) {
                    lineClone.lineAttributes = {};
                    Array.from(l.element.attributes).forEach(attr => {
                        lineClone.lineAttributes[attr.name] = attr.value;
                    });
                }
                return lineClone;
            }),
            svgWidth: DOM.svgCanvas.getAttribute('width'),
            svgHeight: DOM.svgCanvas.getAttribute('height'),
            nextColorsAndStyles: {
                nextLineColor: AppState.nextLineColor,
                nextFillColor: AppState.nextFillColor,
                nextLineStyle: AppState.nextLineStyle,
                nextArrowStyle: AppState.nextArrowStyle,
                nextFontFamily: AppState.nextFontFamily,
                nextFontSize: AppState.nextFontSize,
                nextFontColor: AppState.nextFontColor,
                nextFontBold: AppState.nextFontBold,
                nextFontItalic: AppState.nextFontItalic,
            }
        };
        const jsonString = JSON.stringify(dataToExport, null, 2);
        const blob = new Blob([jsonString], {type: 'application/json;charset=utf-8'});
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url; a.download = 'diagram_data.json'; document.body.appendChild(a); a.click();
        document.body.removeChild(a); URL.revokeObjectURL(url);
    });

    if(DOM.importSVGFileBtn)DOM.importSVGFileBtn.addEventListener('change',function(evt){
        const file = evt.target.files[0];
        if(file){
            const reader = new FileReader();
            reader.onload = (e_reader) => {
                clearCanvasAndStateInternal(false);
                const parser = new DOMParser();
                const doc = parser.parseFromString(e_reader.target.result, "image/svg+xml");
                const importedSvgRoot = doc.documentElement;

                if (doc.getElementsByTagName("parsererror").length > 0) {
                    console.error("Error parsing SVG file:", doc.getElementsByTagName("parsererror")[0].textContent);
                    showConfirmationModal(DOM.modalMessage, DOM.confirmationModal, AppState.currentModalActionObject, "Error parsing SVG file. Please check the file format.", ()=>{ DOM.confirmationModal.classList.add('hidden'); });
                    DOM.modalConfirmBtn.textContent = 'OK'; DOM.modalCancelBtn.classList.add('hidden');
                    return;
                }

                const importedDefs = importedSvgRoot.querySelector('defs');
                if (importedDefs) {
                    let currentDefs = DOM.svgCanvas.querySelector('defs');
                    if (!currentDefs) {
                        currentDefs = document.createElementNS(AppState.SVG_NAMESPACE, 'defs');
                        DOM.svgCanvas.insertBefore(currentDefs, DOM.svgCanvas.firstChild);
                    }
                    currentDefs.innerHTML = importedDefs.innerHTML;
                }

                const defs = DOM.svgCanvas.querySelector('defs');
                const insertBeforeTarget = (defs && defs.nextSibling) ? defs.nextSibling : DOM.svgCanvas.firstChild;

                Array.from(importedSvgRoot.childNodes).forEach(node => {
                    if (node.nodeType === 1 && node.tagName.toLowerCase() !== 'defs') {
                        DOM.svgCanvas.insertBefore(node.cloneNode(true), insertBeforeTarget);
                    }
                });

                initializeElementsFromSVG(true);
                saveState("import SVG");
                updateInspector(); updateTextControlsForSelected();
            };
            reader.onerror = () => {
                console.error("Error reading SVG file.");
                showConfirmationModal(DOM.modalMessage, DOM.confirmationModal, AppState.currentModalActionObject, "Error reading SVG file.", ()=>{ DOM.confirmationModal.classList.add('hidden'); });
                DOM.modalConfirmBtn.textContent = 'OK'; DOM.modalCancelBtn.classList.add('hidden');
            };
            reader.readAsText(file);
            evt.target.value = '';
        }
    });
    if(DOM.importJSONFileBtn)DOM.importJSONFileBtn.addEventListener('change',function(evt){
        const file = evt.target.files[0];
        if(file){
            const reader = new FileReader();
            reader.onload = (e_reader) => {
                try {
                    const importedData = JSON.parse(e_reader.target.result);
                    clearCanvasAndStateInternal(false);

                    if(importedData.svgWidth) DOM.svgCanvas.setAttribute('width', importedData.svgWidth);
                    if(importedData.svgHeight) DOM.svgCanvas.setAttribute('height', importedData.svgHeight);

                    if (importedData.nextColorsAndStyles) {
                        for(const styleKey in importedData.nextColorsAndStyles) {
                            AppState.setNextStyle(styleKey, importedData.nextColorsAndStyles[styleKey]);
                        }
                        DOM.lineColorCtrl.value = AppState.nextLineColor;
                        DOM.fillColorCtrl.value = AppState.nextFillColor;
                    }

                    const elementMap = {};

                    if(importedData.shapes) {
                        importedData.shapes.forEach(sData => {
                            let gEl;
                            if (sData.type === 'textShape') {
                                gEl = createTextShape(
                                    parseFloat(sData.textAttributes?.x || sData.x || 0),
                                    parseFloat(sData.textAttributes?.y || sData.y || 0),
                                    sData.textContent || ""
                                ).element;
                                if (sData.textAttributes) {
                                    for(const attr in sData.textAttributes) if(attr !== 'x' && attr !== 'y' && attr !== 'id' && attr !== 'class') gEl.setAttribute(attr, sData.textAttributes[attr]);
                                }
                            } else if (sData.type === 'group') {
                                gEl = document.createElementNS(AppState.SVG_NAMESPACE, 'g');
                                gEl.id = sData.id;
                                gEl.classList.add('shape', 'group', 'draggable');
                                if(sData.transform) gEl.setAttribute('transform', sData.transform);
                                DOM.svgCanvas.appendChild(gEl);
                            } else {
                                const newShapeDataObj = createShape(sData.type, 0,0, 50,50, sData.textContent || "");
                                gEl = newShapeDataObj.element;
                                if(sData.transform) gEl.setAttribute('transform', sData.transform);
                                const visualEl = gEl.querySelector('rect, circle, ellipse');
                                if(visualEl && sData.shapeElAttributes) {
                                    for(const attr in sData.shapeElAttributes) visualEl.setAttribute(attr, sData.shapeElAttributes[attr]);
                                }
                            }
                            gEl.id = sData.id;
                            elementMap[sData.id] = gEl;

                            if (sData.type === 'group') {
                                const groupData = addShapeData(gEl, null, 'group', sData.textContent || "");
                                groupData.children = sData.children || [];
                                groupData.connections = sData.connections || [];
                            } else {
                                const existingShapeData = AppState.shapes.find(sh => sh.id === sData.id);
                                if (existingShapeData) existingShapeData.connections = sData.connections || [];
                            }
                        });
                    }
                    AppState.shapes.filter(s => s.type === 'group').forEach(groupShapeData => {
                        const groupElement = groupShapeData.element;
                        groupShapeData.children.forEach(childId => {
                            const childEl = elementMap[childId];
                            if (childEl && childEl.parentNode !== groupElement) {
                                groupElement.appendChild(childEl);
                            }
                        });
                    });


                    if(importedData.lines) {
                        importedData.lines.forEach(lData => {
                            const lineEl = createLineElement(0,0,10,10);
                            lineEl.id = lData.id;
                            if (lData.lineAttributes) {
                                for(const attr in lData.lineAttributes) if(attr !== 'id' && attr !== 'class') lineEl.setAttribute(attr, lData.lineAttributes[attr]);
                            }
                            elementMap[lData.id] = lineEl;

                            const newLineData = AppState.lines.find(ln => ln.id === lData.id);
                            if (newLineData) {
                                newLineData.textContent = lData.textContent || "";
                                newLineData.startShapeId = lData.startShapeId;
                                newLineData.endShapeId = lData.endShapeId;
                                newLineData.startAnchor = lData.startAnchor;
                                newLineData.endAnchor = lData.endAnchor;
                                if (newLineData.textContent && !newLineData.textEl) {
                                    const x1 = parseFloat(lineEl.getAttribute('x1') || 0);
                                    const y1 = parseFloat(lineEl.getAttribute('y1') || 0);
                                    const x2 = parseFloat(lineEl.getAttribute('x2') || 0);
                                    const y2 = parseFloat(lineEl.getAttribute('y2') || 0);
                                    newLineData.textEl = createTextLabel(newLineData.textContent, (x1+x2)/2, (y1+y2)/2 - 5, newLineData.id);
                                    (lineEl.parentNode || DOM.svgCanvas).appendChild(newLineData.textEl);
                                } else if (newLineData.textEl) {
                                    newLineData.textEl.textContent = newLineData.textContent;
                                }
                            }
                        });
                    }

                    initializeElementsFromSVG(true);
                    saveState("import JSON");
                    updateInspector(); updateTextControlsForSelected();

                } catch (err) {
                    console.error("Error importing JSON:", err);
                    showConfirmationModal(DOM.modalMessage, DOM.confirmationModal, AppState.currentModalActionObject, `Error importing JSON: ${err.message}`, () => { DOM.confirmationModal.classList.add('hidden'); });
                    DOM.modalConfirmBtn.textContent = 'OK'; DOM.modalCancelBtn.classList.add('hidden');
                }
            };
            reader.onerror = () => {
                console.error("Error reading JSON file.");
                showConfirmationModal(DOM.modalMessage, DOM.confirmationModal, AppState.currentModalActionObject, "Error reading JSON file.", ()=>{ DOM.confirmationModal.classList.add('hidden'); });
                DOM.modalConfirmBtn.textContent = 'OK'; DOM.modalCancelBtn.classList.add('hidden');
            };
            reader.readAsText(file);
            evt.target.value = '';
        }
    });

    if(DOM.groupElementsBtn)DOM.groupElementsBtn.addEventListener('click',()=>{ groupSelectedElements(); closeParentDropdown(DOM.groupElementsBtn); });
    if(DOM.ungroupElementsBtn)DOM.ungroupElementsBtn.addEventListener('click',()=>{ ungroupSelectedElements(); closeParentDropdown(DOM.ungroupElementsBtn); });
    if(DOM.alignLeftBtn)DOM.alignLeftBtn.addEventListener('click',()=>{ alignElements('left'); closeParentDropdown(DOM.alignLeftBtn);});
    if(DOM.alignCenterHorizontalBtn)DOM.alignCenterHorizontalBtn.addEventListener('click',()=>{ alignElements('center'); closeParentDropdown(DOM.alignCenterHorizontalBtn);});
    if(DOM.alignRightBtn)DOM.alignRightBtn.addEventListener('click',()=>{ alignElements('right'); closeParentDropdown(DOM.alignRightBtn);});
    if(DOM.alignTopBtn)DOM.alignTopBtn.addEventListener('click',()=>{ alignElements('top'); closeParentDropdown(DOM.alignTopBtn);});
    if(DOM.alignMiddleVerticalBtn)DOM.alignMiddleVerticalBtn.addEventListener('click',()=>{ alignElements('middle'); closeParentDropdown(DOM.alignMiddleVerticalBtn);});
    if(DOM.alignBottomBtn)DOM.alignBottomBtn.addEventListener('click',()=>{ alignElements('bottom'); closeParentDropdown(DOM.alignBottomBtn);});
    if(DOM.distributeHorizontalBtn)DOM.distributeHorizontalBtn.addEventListener('click',()=>{ distributeElements('horizontal'); closeParentDropdown(DOM.distributeHorizontalBtn);});
    if(DOM.distributeVerticalBtn)DOM.distributeVerticalBtn.addEventListener('click',()=>{ distributeElements('vertical'); closeParentDropdown(DOM.distributeVerticalBtn);});


    setTool('select');
    try {
        initializeElementsFromSVG();
    } catch (error) {
        console.error("FATAL: Error during initial diagram loading in DOMContentLoaded:", error);
        showConfirmationModal(
            DOM.modalMessage, DOM.confirmationModal, AppState.currentModalActionObject,
            "A critical error occurred while initializing the application. Please refresh the page or check the console for details.",
            () => { DOM.confirmationModal.classList.add('hidden'); }
        );
        DOM.modalConfirmBtn.textContent = 'OK';
        DOM.modalCancelBtn.classList.add('hidden');
    }
    updateInspector();
    updateTextControlsForSelected();
    updateHistoryButtons();
    console.log("Application setup complete.");
});
