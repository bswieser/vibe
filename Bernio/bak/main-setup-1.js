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
            // Keep defs, remove everything else that's not a modal or overlay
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
                    const handleParent = lineDataToRemove.element.parentNode || DOM.svgCanvas; // Handles might be in group or svgCanvas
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

                        if (AppState.selectedElements.length > 1) { // Multi-drag setup
                            AppState.selectedElements.forEach(el => {
                                if (el.classList.contains('text-shape')) {
                                    AppState.multiDragInitialPositions.push({ el: el, x: parseFloat(el.getAttribute('x')), y: parseFloat(el.getAttribute('y')) });
                                } else if (el.classList.contains('shape')) { // Includes groups
                                    const t = el.transform.baseVal.consolidate();
                                    AppState.multiDragInitialPositions.push({ el: el, tx: t ? t.matrix.e : 0, ty: t ? t.matrix.f : 0 });
                                } else if (el.classList.contains('line')) { // Add lines to multi-drag
                                     AppState.multiDragInitialPositions.push({
                                        el: el,
                                        x1: parseFloat(el.getAttribute('x1')), y1: parseFloat(el.getAttribute('y1')),
                                        x2: parseFloat(el.getAttribute('x2')), y2: parseFloat(el.getAttribute('y2'))
                                    });
                                }
                            });
                            AppState.setDragOffsetX(sPos.x); AppState.setDragOffsetY(sPos.y); // Offset for multi-drag is from initial mouse
                        } else if (AppState.activeElement) { // Single drag setup (activeElement must be set)
                            if (AppState.activeElement.classList.contains('text-shape')) { AppState.setDragOffsetX(sPos.x - parseFloat(AppState.activeElement.getAttribute('x'))); AppState.setDragOffsetY(sPos.y - parseFloat(AppState.activeElement.getAttribute('y'))); }
                            else if (AppState.activeElement.classList.contains('shape')) { // Includes groups
                                const t = AppState.activeElement.transform.baseVal.consolidate(); const cT = t ? t.matrix : { e: 0, f: 0 }; AppState.setDragOffsetX(sPos.x - cT.e); AppState.setDragOffsetY(sPos.y - cT.f);
                            }
                            // Note: Single lines are not dragged this way; they are moved by their center handle.
                        }
                    }
                }
            } else if (!evt.shiftKey) { // Clicked on something not interactive, not on canvas, and not shift-key
                clearSelectionsInternal(false);
            }
            return;
        }
        if (AppState.currentTool === 'line') {
            evt.preventDefault();
            const aTSG = target.closest('.shape:not(.text-shape)'); // Actual Target Shape Group <g>
            const aCP = target.classList.contains('connection-point') ? target : null; // Actual Connection Point
            if (aCP && aTSG) { // Started on a connection point of a shape
                const pSD = AppState.shapes.find(s => s.id === aTSG.id); // Parent Shape Data
                if (pSD && pSD.type !== 'group') { // Ensure it's not a group (groups don't have direct CPs)
                    const gT = pSD.element.transform.baseVal.consolidate(); // Group Transform of the shape
                    const gM = gT ? gT.matrix : DOM.svgCanvas.createSVGMatrix(); // Group Matrix
                    let pt = DOM.svgCanvas.createSVGPoint(); // Point in local coords of connection point
                    pt.x = parseFloat(aCP.getAttribute('cx')); pt.y = parseFloat(aCP.getAttribute('cy'));
                    const gAP = pt.matrixTransform(gM); // Global Anchor Point
                    AppState.setLineStartPoint({ x: gAP.x, y: gAP.y, elementId: pSD.id, anchorType: aCP.dataset.anchorType });
                    const lineEl = createLineElement(AppState.lineStartPoint.x, AppState.lineStartPoint.y, sPos.x, sPos.y); // End at current mouse
                    AppState.setTempLine(addLineData(lineEl, "", AppState.lineStartPoint)); // Add initial data
                } else { // Fallback if somehow aCP is on a group or pSD not found
                    AppState.setLineStartPoint({ x: sPos.x, y: sPos.y, elementId: null, anchorType: null });
                    const lineEl = createLineElement(sPos.x, sPos.y, sPos.x, sPos.y);
                    AppState.setTempLine(addLineData(lineEl, "", AppState.lineStartPoint));
                }
            } else { // Started on empty canvas or a non-connectable part of a shape
                AppState.setLineStartPoint({ x: sPos.x, y: sPos.y, elementId: null, anchorType: null });
                const lineEl = createLineElement(sPos.x, sPos.y, sPos.x, sPos.y); // Start and end at mouse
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
            if (AppState.currentTool === 'circle') { // Constrain to circle
                const r = Math.min(w,h);
                DOM.tempDrawShapeElement.style.width = r + 'px';
                DOM.tempDrawShapeElement.style.height = r + 'px';
                DOM.tempDrawShapeElement.style.borderRadius = '50%';
            } else { // Rect or Ellipse
                DOM.tempDrawShapeElement.style.borderRadius = (AppState.currentTool === 'rect') ? '0px' : '50%'; // Ellipse uses 50% for oval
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
                const initialPointerSVG = { x: AppState.dragOffsetX, y: AppState.dragOffsetY }; // Mouse down in SVG coords
                const currentPointerSVG = sPos; // Current mouse in SVG coords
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

                targetGlobalWidth = Math.max(10, targetGlobalWidth); // Min width
                targetGlobalHeight = Math.max(10, targetGlobalHeight); // Min height

                // Calculate scale factors based on the change from initial global bbox to target global bbox
                const scaleX = (initialGlobalChildrenBBox.width === 0 || targetGlobalWidth === 0) ? 1 : targetGlobalWidth / initialGlobalChildrenBBox.width;
                const scaleY = (initialGlobalChildrenBBox.height === 0 || targetGlobalHeight === 0) ? 1 : targetGlobalHeight / initialGlobalChildrenBBox.height;

                const M = DOM.svgCanvas.createSVGMatrix()
                    .translate(targetGlobalX, targetGlobalY)
                    .scaleNonUniform(scaleX, scaleY)
                    .translate(-initialGlobalChildrenBBox.x, -initialGlobalChildrenBBox.y);

                const newGroupMatrix = M.multiply(initialGroupMatrix);
                sD.element.setAttribute('transform', `matrix(${newGroupMatrix.a} ${newGroupMatrix.b} ${newGroupMatrix.c} ${newGroupMatrix.d} ${newGroupMatrix.e} ${newGroupMatrix.f})`);

                updateResizeHandles(sD); // Update group handles based on new children bbox
                // Update connections for all children (shapes and lines within the group)
                sD.children.forEach(childId => {
                    const childShapeData = AppState.shapes.find(sh => sh.id === childId);
                    if (childShapeData) updateLineConnections(childShapeData.id); // For shapes
                    const childLineData = AppState.lines.find(ln => ln.id === childId);
                    if (childLineData) updateAllLineHandles(childLineData); // For lines
                });
                updateLineConnections(sD.id); // Update lines connected TO the group itself (if any)


                if(AppState.selectedElements.length===1) updateInspector();

            } else { // Resizing individual shapes (rect, circle, ellipse)
                const vSEl=sD.shapeEl; // Visual Shape Element (<rect>, <circle>, <ellipse>)
                if (!vSEl) return;
                // Transform mouse coordinates from global SVG space to the local space of the shape's <g> element
                const gT=AppState.activeElement.transform.baseVal.consolidate(); // Group's transform
                const gM=gT?gT.matrix:DOM.svgCanvas.createSVGMatrix(); // Group's matrix
                const iGM=gM.inverse(); // Inverse of group's matrix
                let lMPt=DOM.svgCanvas.createSVGPoint();lMPt.x=sPos.x;lMPt.y=sPos.y;lMPt=lMPt.matrixTransform(iGM); // Mouse pos in group's local space
                let lDOPt=DOM.svgCanvas.createSVGPoint();lDOPt.x=AppState.dragOffsetX;lDOPt.y=AppState.dragOffsetY;lDOPt=lDOPt.matrixTransform(iGM); // Original mouse down in group's local space
                const lDX = lMPt.x - lDOPt.x; // Delta in group's local space
                const lDY = lMPt.y - lDOPt.y;

                if(sD.type==='rect'){
                    let x=parseFloat(vSEl.getAttribute('x')),y=parseFloat(vSEl.getAttribute('y')),w=parseFloat(vSEl.getAttribute('width')),h=parseFloat(vSEl.getAttribute('height'));
                    if(AppState.resizeHandleType.includes('e'))w+=lDX;
                    if(AppState.resizeHandleType.includes('w')){x+=lDX;w-=lDX;}
                    if(AppState.resizeHandleType.includes('s'))h+=lDY;
                    if(AppState.resizeHandleType.includes('n')){y+=lDY;h-=lDY;}
                    if(w>10){vSEl.setAttribute('x',String(x));vSEl.setAttribute('width',String(w));} else { /* store original w and prevent update */ }
                    if(h>10){vSEl.setAttribute('y',String(y));vSEl.setAttribute('height',String(h));} else { /* store original h and prevent update */ }
                }else if(sD.type==='circle'){
                    const cx=parseFloat(vSEl.getAttribute('cx')||0),cy=parseFloat(vSEl.getAttribute('cy')||0); // Circle's center (usually 0,0 in local)
                    // Calculate distance from circle center to current local mouse position
                    const dist=Math.hypot(lMPt.x-cx,lMPt.y-cy);
                    if(dist>5)vSEl.setAttribute('r',String(dist));
                }else if(sD.type==='ellipse'){
                    let rx=parseFloat(vSEl.getAttribute('rx')||0),ry=parseFloat(vSEl.getAttribute('ry')||0);
                    const shapeCx = parseFloat(vSEl.getAttribute('cx') || 0); // Ellipse center (usually 0,0 local)
                    const shapeCy = parseFloat(vSEl.getAttribute('cy') || 0);
                    if(AppState.resizeHandleType==='n'||AppState.resizeHandleType==='s') ry=Math.abs(lMPt.y-shapeCy);
                    if(AppState.resizeHandleType==='w'||AppState.resizeHandleType==='e') rx=Math.abs(lMPt.x-shapeCx);
                    if(rx>5)vSEl.setAttribute('rx',String(rx));
                    if(ry>5)vSEl.setAttribute('ry',String(ry));
                }
                // Update drag offset to current mouse position for next move calculation
                AppState.setDragOffsetX(sPos.x);
                AppState.setDragOffsetY(sPos.y);
                // Update visuals and connections
                updateConnectionPoints(sD);addResizeHandles(sD);updateLineConnections(sD.id);updateShapeTextLabelPosition(sD);if(AppState.selectedElements.length===1)updateInspector();
            }
        }
        else if(AppState.isDraggingLineEnd&&AppState.isDraggingLineEnd.lineData){
            evt.preventDefault();
            const lD = AppState.isDraggingLineEnd.lineData;
            const lEl = lD.element;
            let sToAttach = null; // Shape <g> element to attach to
            let cPt = {x: sPos.x, y: sPos.y, anchorType: null}; // Closest Point on shape, defaults to mouse pos

            // Find potential target shapes (non-group, non-text shapes)
            const potentialTargets = Array.from(DOM.svgCanvas.querySelectorAll('.shape:not(.text-shape):not(.group)'));
            for(const pT of potentialTargets){ // pT is the <g> element of the shape
                const pTSD = AppState.shapes.find(s => s.element === pT); // Shape data for potential target
                if(pTSD && pTSD.shapeEl) { // Ensure it has a visual shapeEl
                    const pTGlobalBBox = getGlobalBBox(pTSD.shapeEl, DOM.svgCanvas); // Use shapeEl's bbox for hit test
                    if(pTGlobalBBox && sPos.x >= pTGlobalBBox.x && sPos.x <= pTGlobalBBox.right && sPos.y >= pTGlobalBBox.y && sPos.y <= pTGlobalBBox.bottom){
                        sToAttach = pT; // Found a shape to attach to
                        break;
                    }
                }
            }

            if(sToAttach){
                cPt = getClosestPointOnShapeForLine(sToAttach, sPos.x, sPos.y); // Get snap point
                const sDToAttach = AppState.shapes.find(s => s.element === sToAttach);
                if(AppState.isDraggingLineEnd.endType === 'start'){ lD.startShapeId = sDToAttach.id; lD.startAnchor = cPt.anchorType; }
                else { lD.endShapeId = sDToAttach.id; lD.endAnchor = cPt.anchorType; }
            } else { // Not over a connectable shape, detach
                if(AppState.isDraggingLineEnd.endType === 'start'){ lD.startShapeId = null; lD.startAnchor = null; }
                else { lD.endShapeId = null; lD.endAnchor = null; }
            }

            // Update line endpoint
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
        else if(AppState.isDragging&&(AppState.activeElement||AppState.selectedElements.length>0)){ // Dragging selected elements
            evt.preventDefault();
            if(AppState.selectedElements.length>1&&AppState.multiDragInitialPositions.length>0){ // Multi-drag
                const dx=sPos.x-AppState.dragOffsetX; const dy=sPos.y-AppState.dragOffsetY; // Delta from initial multi-drag start
                AppState.multiDragInitialPositions.forEach(item=>{
                    const el=item.el;
                    if(el.classList.contains('text-shape')){const nX=item.x+dx,nY=item.y+dy;el.setAttribute('x',String(nX));el.setAttribute('y',String(nY));Array.from(el.querySelectorAll('tspan')).forEach(ts=>ts.setAttribute('x',String(nX)));}
                    else if(el.classList.contains('shape')){ // Includes groups
                        const nTX=item.tx+dx,nTY=item.ty+dy;el.setAttribute('transform',`translate(${nTX},${nTY})`);
                        const shapeData = AppState.shapes.find(sh => sh.element === el);
                        if(shapeData) {
                            updateLineConnections(shapeData.id); // Update lines connected to this shape
                            if (shapeData.type === 'group') { // If it's a group, update connections for its children too
                                shapeData.children.forEach(childId => {
                                    const childShape = AppState.shapes.find(s => s.id === childId);
                                    if (childShape) updateLineConnections(childShape.id);
                                    const childLine = AppState.lines.find(l => l.id === childId);
                                    if (childLine) updateAllLineHandles(childLine); // Lines inside group also move
                                });
                            }
                        }
                    } else if (el.classList.contains('line')) { // Handle lines in multi-drag
                        const lineData = AppState.lines.find(l => l.id === el.id);
                        if (lineData) { // Ensure lineData exists (it should if it's in multiDragInitialPositions)
                            const newX1 = item.x1 + dx; const newY1 = item.y1 + dy;
                            const newX2 = item.x2 + dx; const newY2 = item.y2 + dy;
                            el.setAttribute('x1', String(newX1)); el.setAttribute('y1', String(newY1));
                            el.setAttribute('x2', String(newX2)); el.setAttribute('y2', String(newY2));
                            updateAllLineHandles(lineData);
                            updateShapeTextLabelPosition(lineData);
                        }
                    }
                });
                if(AppState.selectedElements.length>1)updateInspector();
            }else if(AppState.activeElement&&!AppState.activeElement.classList.contains('line')){ // Single drag of a shape/text-shape
                if(AppState.activeElement.classList.contains('text-shape')){const nX=sPos.x-AppState.dragOffsetX,nY=sPos.y-AppState.dragOffsetY;AppState.activeElement.setAttribute('x',String(nX));AppState.activeElement.setAttribute('y',String(nY));Array.from(AppState.activeElement.querySelectorAll('tspan')).forEach(ts=>ts.setAttribute('x',String(nX)));}
                else if(AppState.activeElement.classList.contains('shape')){ // Includes groups
                    const sD_drag=AppState.shapes.find(s=>s.element===AppState.activeElement);
                    if(sD_drag){const nX=sPos.x-AppState.dragOffsetX,nY=sPos.y-AppState.dragOffsetY;AppState.activeElement.setAttribute('transform',`translate(${nX},${nY})`);
                        updateLineConnections(sD_drag.id); // Update lines connected to this shape
                        if (sD_drag.type === 'group') { // If it's a group, update connections for its children
                            sD_drag.children.forEach(childId => {
                                const childShape = AppState.shapes.find(s => s.id === childId);
                                if (childShape) updateLineConnections(childShape.id);
                                const childLine = AppState.lines.find(l => l.id === childId);
                                if (childLine) updateAllLineHandles(childLine);
                            });
                        }
                    }
                }
                if(AppState.selectedElements.length===1)updateInspector();
            }
        }
        else if(AppState.tempLine?.element){ // Drawing a new line
            evt.preventDefault();
            const lEl = AppState.tempLine.element;
            let sToAttach = null; // Shape <g> to attach to
            let cPt = {x: sPos.x, y: sPos.y, anchorType: null}; // Closest Point, defaults to mouse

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
            if(sToAttach){ // Snap to shape if hovering over one
                cPt = getClosestPointOnShapeForLine(sToAttach, sPos.x, sPos.y);
            }
            lEl.setAttribute('x2', String(cPt.x)); // Update line's end point
            lEl.setAttribute('y2', String(cPt.y));
            updateAllLineHandles(AppState.tempLine); // Update visual handles for the temp line
        }
    });

    document.addEventListener('pointerup',(evt)=>{
        let actionTakenForSaveState=null; // Description of action for history
        if(AppState.isDrawingShape){ // Finished drawing a new shape
            DOM.tempDrawShapeElement.style.display = 'none';
            const svgEndX = getSvgCoordinates(evt, DOM.svgCanvas).x;
            const svgEndY = getSvgCoordinates(evt, DOM.svgCanvas).y;
            const startX = Math.min(AppState.shapeDrawStartPos.svgX, svgEndX);
            const startY = Math.min(AppState.shapeDrawStartPos.svgY, svgEndY);
            const width = Math.abs(svgEndX - AppState.shapeDrawStartPos.svgX);
            const height = Math.abs(svgEndY - AppState.shapeDrawStartPos.svgY);

            if(width > 5 || height > 5){ // Only create if shape is reasonably sized
                const newShapeData = createShape(AppState.currentTool, startX, startY, width, height, AppState.currentTool); // Create the actual SVG element and data
                clearSelectionsInternal(false); // Deselect anything else
                toggleSelectionInternal(newShapeData.element); // Select the new shape
                actionTakenForSaveState = `create ${AppState.currentTool}`;
            }
            AppState.setIsDrawingShape(false); setTool('select'); // Reset tool
        }
        if(AppState.isMarqueeSelecting){ // Finished marquee selection
            const marqueeStyle = DOM.selectionRectElement.style;
            const marqueeContainerLeft = parseFloat(marqueeStyle.left || 0);
            const marqueeContainerTop = parseFloat(marqueeStyle.top || 0);
            const marqueeContainerWidth = parseFloat(marqueeStyle.width || 0);
            const marqueeContainerHeight = parseFloat(marqueeStyle.height || 0);

            const svgCanvasContainerRect = DOM.svgCanvasContainer.getBoundingClientRect();
            // Convert marquee screen coordinates to SVG coordinates
            const marqueeScreenX = svgCanvasContainerRect.left + marqueeContainerLeft;
            const marqueeScreenY = svgCanvasContainerRect.top + marqueeContainerTop;

            const svgCTM = DOM.svgCanvas.getScreenCTM();
            if (!svgCTM) { AppState.setIsMarqueeSelecting(false); return; } // Should not happen
            const invSvgCTM = svgCTM.inverse();

            let svgPoint = DOM.svgCanvas.createSVGPoint();
            svgPoint.x = marqueeScreenX; svgPoint.y = marqueeScreenY;
            let marqueeSvgTopLeft = svgPoint.matrixTransform(invSvgCTM);

            const marqueeSVGBox = {
                x: marqueeSvgTopLeft.x, y: marqueeSvgTopLeft.y,
                width: marqueeContainerWidth / AppState.currentZoom, // Adjust for zoom
                height: marqueeContainerHeight / AppState.currentZoom
            };
            DOM.selectionRectElement.style.display = 'none';

            const intersectedElements = new Set();
            DOM.svgCanvas.querySelectorAll('.shape, .line, .text-shape').forEach(el => {
                if(el.closest('defs')) return; // Ignore elements in defs
                const elBBox = getGlobalBBox(el, DOM.svgCanvas);
                if(elBBox) {
                    if (rectsIntersect(marqueeSVGBox, elBBox)) {
                        const parentGroup = el.closest('g.shape.group'); // If part of a group, select the group
                        const elementToAdd = parentGroup || el;
                        intersectedElements.add(elementToAdd);
                    }
                }
            });

            if (!evt.shiftKey) { // If not shift-selecting, clear previous selection
                clearSelectionsInternal(false);
                intersectedElements.forEach(el => toggleSelectionInternal(el));
            } else { // Shift-selecting: add to current selection
                intersectedElements.forEach(el => {
                    if (!AppState.selectedElements.includes(el)) { // Only toggle if not already selected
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
            if (sD && sD.type === 'group') { // Finalize group resize
                updateResizeHandles(sD); // Ensure handles are at the new global bbox corners
                AppState.setInitialGroupGlobalBBox(null); // Clear temporary state
                AppState.setInitialGroupTransformMatrix(null);
            }
            actionTakenForSaveState="resize element";AppState.setIsResizing(false);AppState.setResizeHandleType(null);
        }
        if(AppState.isDraggingLineCenter){
            document.body.style.cursor = 'default';
            AppState.setIsDraggingLineCenter(null);
            actionTakenForSaveState="move line";
        }
        if(AppState.isDraggingLineEnd?.lineData){ // Finished dragging a line end
            document.body.classList.remove('dragging-line-end'); // Hide all connection points
            const lD = AppState.isDraggingLineEnd.lineData;
            const sPos = getSvgCoordinates(evt, DOM.svgCanvas); // Final mouse position
            let sToAttach = null; // Shape <g> to attach to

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

            if(sToAttach){ // If dropped over a connectable shape
                const sDToAttach = AppState.shapes.find(s => s.element === sToAttach);
                if (sDToAttach) {
                    const closestPtOnShape = getClosestPointOnShapeForLine(sToAttach, sPos.x, sPos.y); // Get snap point
                    const endType = AppState.isDraggingLineEnd.endType;

                    // Remove old connection if it was connected to a different shape
                    const oldConnectedShapeId = (endType === 'start') ? lD.startShapeId : lD.endShapeId;
                    if(oldConnectedShapeId && oldConnectedShapeId !== sDToAttach.id){
                        const oS = AppState.shapes.find(s=>s.id===oldConnectedShapeId);
                        if(oS)oS.connections=oS.connections.filter(c=>!(c.lineId===lD.id && c.end === endType));
                    }

                    // Set new connection
                    if(endType === 'start'){
                        lD.startShapeId = sDToAttach.id; lD.startAnchor = closestPtOnShape.anchorType;
                        lD.element.setAttribute('x1', String(closestPtOnShape.x)); lD.element.setAttribute('y1', String(closestPtOnShape.y));
                    } else { // 'end'
                        lD.endShapeId = sDToAttach.id; lD.endAnchor = closestPtOnShape.anchorType;
                        lD.element.setAttribute('x2', String(closestPtOnShape.x)); lD.element.setAttribute('y2', String(closestPtOnShape.y));
                    }
                    // Add to new shape's connection list (ensure no duplicates)
                    sDToAttach.connections = sDToAttach.connections.filter(c=>!(c.lineId===lD.id && c.end===endType));
                    sDToAttach.connections.push({lineId:lD.id, end:endType});
                    updateLineConnections(sDToAttach.id); // Update all lines connected to this shape
                }
            } else { // Not dropped on a shape, detach the end
                 const endType = AppState.isDraggingLineEnd.endType;
                 const oldConnectedShapeId = (endType === 'start') ? lD.startShapeId : lD.endShapeId;
                 if(oldConnectedShapeId){ // If it was connected, remove from old shape's connections
                    const oS = AppState.shapes.find(s=>s.id===oldConnectedShapeId);
                    if(oS)oS.connections=oS.connections.filter(c=>!(c.lineId===lD.id && c.end === endType));
                 }
                if(endType === 'start'){ lD.startShapeId=null; lD.startAnchor=null; lD.element.setAttribute('x1', String(sPos.x)); lD.element.setAttribute('y1', String(sPos.y));}
                else { lD.endShapeId=null; lD.endAnchor=null; lD.element.setAttribute('x2', String(sPos.x)); lD.element.setAttribute('y2', String(sPos.y));}
            }
            updateAllLineHandles(lD); // Update visual handles
            AppState.setIsDraggingLineEnd(null);
            actionTakenForSaveState="drag line end (auto-join)";
        }
        if(AppState.tempLine){ // Finished drawing a new line
            const lEl = AppState.tempLine.element;
            const x1 = parseFloat(lEl.getAttribute('x1')), y1 = parseFloat(lEl.getAttribute('y1'));
            const x2 = parseFloat(lEl.getAttribute('x2')), y2 = parseFloat(lEl.getAttribute('y2'));

            if(Math.hypot(x2-x1, y2-y1) > 5){ // Only finalize if line is reasonably long
                const sPosUp = getSvgCoordinates(evt, DOM.svgCanvas); // Final mouse position
                let endShapeToAttach = null;
                let endPt = {x: sPosUp.x, y: sPosUp.y, anchorType: null}; // Default to mouse up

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

                if(endShapeToAttach){ // If dropped on a shape, connect end point
                    endPt = getClosestPointOnShapeForLine(endShapeToAttach, sPosUp.x, sPosUp.y);
                    const endShapeData = AppState.shapes.find(s => s.element === endShapeToAttach);
                    if (endShapeData) {
                        AppState.tempLine.endShapeId = endShapeData.id;
                        AppState.tempLine.endAnchor = endPt.anchorType;
                        // Add to shape's connection list
                        if(!endShapeData.connections.find(c=>c.lineId===AppState.tempLine.id && c.end==='end')) endShapeData.connections.push({lineId:AppState.tempLine.id,end:'end'});
                        lEl.setAttribute('x2', String(endPt.x)); lEl.setAttribute('y2', String(endPt.y));
                        updateLineConnections(endShapeData.id);
                    }
                }
                // If start point was connected, ensure that connection is also registered
                if(AppState.tempLine.startShapeId) {
                    const startShapeData = AppState.shapes.find(s => s.id === AppState.tempLine.startShapeId);
                    if(startShapeData && !startShapeData.connections.find(c=>c.lineId===AppState.tempLine.id && c.end==='start')) {
                        startShapeData.connections.push({lineId:AppState.tempLine.id,end:'start'});
                        updateLineConnections(startShapeData.id);
                    }
                }


                clearSelectionsInternal(false); toggleSelectionInternal(lEl); // Select the new line
                const labelText = prompt("Enter label for the line (optional):", "");
                if (labelText !== null && labelText.trim() !== "") {
                    AppState.tempLine.textContent = labelText;
                    if (!AppState.tempLine.textEl) { // Create text label if it doesn't exist
                        AppState.tempLine.textEl = createTextLabel(labelText, (x1+parseFloat(lEl.getAttribute('x2')))/2, (y1+parseFloat(lEl.getAttribute('y2')))/2 - 5, AppState.tempLine.id);
                        (lEl.parentNode || DOM.svgCanvas).appendChild(AppState.tempLine.textEl); // Add to DOM
                    } else { // Update existing text label
                        AppState.tempLine.textEl.textContent = labelText;
                    }
                    updateShapeTextLabelPosition(AppState.tempLine); // Position the label
                }
                updateAllLineHandles(AppState.tempLine);
                actionTakenForSaveState="create line (auto-join)";
            } else { // Line too short, remove it
                lEl.remove();
                if(AppState.tempLine.textEl) AppState.tempLine.textEl.remove();
                AppState.lines.splice(AppState.lines.indexOf(AppState.tempLine), 1); // Remove from state
            }
            AppState.setTempLine(null); setTool('select'); // Reset
        }

        // Reset inspector resizing state
        if(AppState.isResizingInspector){AppState.setIsResizingInspector(false);document.body.style.cursor='default';}
        // Save history if an action was taken
        if(actionTakenForSaveState)saveState(actionTakenForSaveState);AppState.setActiveElementState(null); // Clear active element after operation
    });

    // Double click listener for text editing
    DOM.svgCanvas.addEventListener('dblclick',(evt)=>{
        const target = evt.target;
        const sPos = getSvgCoordinates(evt, DOM.svgCanvas);
        let elementToEdit = null; // This will be the AppState data object (shape or line)
        let svgElementForBBox = null; // This is the SVG element used for positioning the text editor

        const shapeOrLineOrText = target.closest('.shape, .line, .text-shape, .svg-text-label');

        if (shapeOrLineOrText) {
            if (shapeOrLineOrText.classList.contains('text-shape')) { // Clicked on a standalone text shape
                elementToEdit = AppState.shapes.find(s => s.element === shapeOrLineOrText && s.type === 'textShape');
                if (elementToEdit) svgElementForBBox = elementToEdit.element;
            } else if (shapeOrLineOrText.classList.contains('svg-text-label')) { // Clicked on a text label of a shape/line
                const parentEl = shapeOrLineOrText.closest('.shape, .line'); // Find parent shape or line
                if (parentEl) {
                    elementToEdit = AppState.shapes.find(s => s.element === parentEl) || AppState.lines.find(l => l.element === parentEl);
                    if (elementToEdit) {
                        svgElementForBBox = (elementToEdit.type === 'line' || elementToEdit.element?.classList.contains('line')) ? elementToEdit.element : (elementToEdit.shapeEl || elementToEdit.element);
                        // If it's a group and has no textEl, create one for editing
                        if (elementToEdit.type === 'group' && !elementToEdit.textEl) {
                            elementToEdit.textEl = createTextLabel("", 0, 0); // Centered in group
                            elementToEdit.element.appendChild(elementToEdit.textEl);
                        }
                    }
                }
            } else if (shapeOrLineOrText.classList.contains('shape') || shapeOrLineOrText.classList.contains('line')) { // Clicked on the body of a shape or line
                elementToEdit = AppState.shapes.find(s => s.element === shapeOrLineOrText) || AppState.lines.find(l => l.element === shapeOrLineOrText);
                if (elementToEdit) {
                    svgElementForBBox = (elementToEdit.type === 'line' || elementToEdit.element?.classList.contains('line')) ? elementToEdit.element : (elementToEdit.shapeEl || elementToEdit.element);
                    // If no text label exists, create one
                    if (!elementToEdit.textEl) {
                        const newText = (elementToEdit.type === 'group') ? "Group Text" : "Label";
                        const textX = (elementToEdit.type === 'line') ? (parseFloat(elementToEdit.element.getAttribute('x1')) + parseFloat(elementToEdit.element.getAttribute('x2')))/2 : 0;
                        const textY = (elementToEdit.type === 'line') ? (parseFloat(elementToEdit.element.getAttribute('y1')) + parseFloat(elementToEdit.element.getAttribute('y2')))/2 - 5 : 0;

                        elementToEdit.textEl = createTextLabel(newText, textX, textY, elementToEdit.element.classList.contains('line') ? elementToEdit.id : null);

                        if (elementToEdit.type !== 'line') { // For shapes, append to the <g>
                            elementToEdit.element.appendChild(elementToEdit.textEl);
                        } else { // For lines, append to svgCanvas (or wherever line is)
                            (elementToEdit.element.parentNode || DOM.svgCanvas).appendChild(elementToEdit.textEl);
                        }
                        elementToEdit.textContent = newText; // Update data
                    }
                }
            }
        }

        if (elementToEdit && svgElementForBBox) {
            showTextEditor(elementToEdit, svgElementForBBox);
        } else if (AppState.currentTool !== 'text' && (target === DOM.svgCanvas || target === DOM.svgCanvasContainer)) { // Dblclick on empty canvas (not in text tool)
            const newTextData = createTextShape(sPos.x, sPos.y, "New Text");
            clearSelectionsInternal(false);
            toggleSelectionInternal(newTextData.element);
            showTextEditor(newTextData, newTextData.element);
            saveState("create text on dblclick");
        }
    });

    // Helper to close parent dropdown after action
    const closeParentDropdown = (buttonEl) => {
        if (buttonEl) {
            const parentDropdownContent = buttonEl.closest('.dropdown-content');
            if (parentDropdownContent) parentDropdownContent.style.display = 'none';
        }
    };

    // Toolbar button listeners
    if(DOM.selectToolBtn) DOM.selectToolBtn.addEventListener('click',()=>setTool('select'));
    if(DOM.textToolBtn) DOM.textToolBtn.addEventListener('click',()=>setTool('text'));
    if(DOM.rectToolBtn) DOM.rectToolBtn.addEventListener('click',()=>setTool('rect'));
    if(DOM.circleToolBtn) DOM.circleToolBtn.addEventListener('click',()=>setTool('circle'));
    if(DOM.ovalToolBtn) DOM.ovalToolBtn.addEventListener('click',()=>setTool('ellipse'));
    if(DOM.lineToolBtn) DOM.lineToolBtn.addEventListener('click',()=>setTool('line'));

    // Join/Unjoin listeners
    if(DOM.joinToolBtn) DOM.joinToolBtn.addEventListener('click', () => {
        const selectedLines = AppState.selectedElements.filter(el => el.classList.contains('line'));
        const selectedShapes = AppState.selectedElements.filter(el => el.classList.contains('shape') && !el.classList.contains('text-shape') && !el.classList.contains('group'));

        if (selectedLines.length === 1 && selectedShapes.length === 1) {
            const lineEl = selectedLines[0];
            const shapeEl = selectedShapes[0]; // This is the <g> element of the shape
            const lineData = AppState.lines.find(l => l.element === lineEl);
            const shapeData = AppState.shapes.find(s => s.element === shapeEl);

            if (!lineData || !shapeData || !shapeData.shapeEl) { // Ensure valid data and visual element for shape
                console.warn("Join: Invalid line or shape data.");
                return;
            }

            const x1 = parseFloat(lineEl.getAttribute('x1'));
            const y1 = parseFloat(lineEl.getAttribute('y1'));
            const x2 = parseFloat(lineEl.getAttribute('x2'));
            const y2 = parseFloat(lineEl.getAttribute('y2'));

            // Get shape's visual element's global center
            const shapeVisualBBox = getGlobalBBox(shapeData.shapeEl, DOM.svgCanvas);
            if (!shapeVisualBBox) { console.warn("Join: Could not get shape bbox."); return; }
            const shapeCenterX = shapeVisualBBox.x + shapeVisualBBox.width / 2;
            const shapeCenterY = shapeVisualBBox.y + shapeVisualBBox.height / 2;

            // Determine which end of the line is closer to the shape's center
            const distStartToShape = Math.hypot(x1 - shapeCenterX, y1 - shapeCenterY);
            const distEndToShape = Math.hypot(x2 - shapeCenterX, y2 - shapeCenterY);

            let endToConnect, existingConnectionShapeId, otherEndShapeId;
            // Prefer to connect the closer end if it's free, or if the other end is already connected to the target shape
            if (distStartToShape <= distEndToShape) { // Start is closer or equidistant
                if (!lineData.startShapeId || lineData.endShapeId === shapeData.id) endToConnect = 'start';
                else if (!lineData.endShapeId) endToConnect = 'end';
                else endToConnect = 'start'; // Both connected, default to closer (start)
            } else { // End is closer
                if (!lineData.endShapeId || lineData.startShapeId === shapeData.id) endToConnect = 'end';
                else if (!lineData.startShapeId) endToConnect = 'start';
                else endToConnect = 'end'; // Both connected, default to closer (end)
            }

            existingConnectionShapeId = (endToConnect === 'start') ? lineData.startShapeId : lineData.endShapeId;
            otherEndShapeId = (endToConnect === 'start') ? lineData.endShapeId : lineData.startShapeId;


            // Prevent connecting both ends of a line to the same shape via this simple join
            if (otherEndShapeId === shapeData.id) {
                showConfirmationModal(DOM.modalMessage, DOM.confirmationModal, AppState.currentModalActionObject, "Cannot connect both ends of a line to the same shape with this action.", () => { DOM.confirmationModal.classList.add('hidden');}); DOM.modalConfirmBtn.textContent = 'OK'; DOM.modalCancelBtn.classList.add('hidden');
                return;
            }


            // Disconnect the chosen end if it's already connected to a *different* shape
            if (existingConnectionShapeId && existingConnectionShapeId !== shapeData.id) {
                const oldShapeData = AppState.shapes.find(s => s.id === existingConnectionShapeId);
                if (oldShapeData) {
                    oldShapeData.connections = oldShapeData.connections.filter(c => !(c.lineId === lineData.id && c.end === endToConnect));
                }
            }

            // Point to use for finding closest point on shape (current position of the line end to be connected)
            const lineEndX = (endToConnect === 'start') ? x1 : x2;
            const lineEndY = (endToConnect === 'start') ? y1 : y2;
            const closestPoint = getClosestPointOnShapeForLine(shapeEl, lineEndX, lineEndY); // shapeEl is the <g>

            if (endToConnect === 'start') {
                lineEl.setAttribute('x1', String(closestPoint.x));
                lineEl.setAttribute('y1', String(closestPoint.y));
                lineData.startShapeId = shapeData.id;
                lineData.startAnchor = closestPoint.anchorType;
            } else { // 'end'
                lineEl.setAttribute('x2', String(closestPoint.x));
                lineEl.setAttribute('y2', String(closestPoint.y));
                lineData.endShapeId = shapeData.id;
                lineData.endAnchor = closestPoint.anchorType;
            }

            // Add to new shape's connections, ensuring no duplicates for this line end
            shapeData.connections = shapeData.connections.filter(c => !(c.lineId === lineData.id && c.end === endToConnect));
            shapeData.connections.push({ lineId: lineData.id, end: endToConnect });

            updateAllLineHandles(lineData); // Update visual handles
            updateShapeTextLabelPosition(lineData); // Update text label position
            saveState("join line to shape");
            console.log(`Line ${lineData.id} (${endToConnect}) joined to shape ${shapeData.id}`);
        } else {
            showConfirmationModal(DOM.modalMessage, DOM.confirmationModal, AppState.currentModalActionObject, "Please select one line and one shape (not a group or text shape) to join.", () => { DOM.confirmationModal.classList.add('hidden'); });
            DOM.modalConfirmBtn.textContent = 'OK'; DOM.modalCancelBtn.classList.add('hidden');
        }
        setTool('select'); // Revert to select tool
        closeParentDropdown(DOM.joinToolBtn);
    });

    if(DOM.unjoinToolBtn) DOM.unjoinToolBtn.addEventListener('click', () => {
        let unjoinedSomething = false;
        [...AppState.selectedElements].forEach(sel => { // Iterate over a copy as selection might change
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
                    if (unjoinedSomething) updateAllLineHandles(lineData); // Update handles if changed
                }
            } else if (sel.classList.contains('shape') && !sel.classList.contains('group') && !sel.classList.contains('text-shape')) {
                const shapeData = AppState.shapes.find(s => s.element === sel);
                if (shapeData && shapeData.connections.length > 0) {
                    [...shapeData.connections].forEach(conn => { // Iterate over a copy
                        const lineData = AppState.lines.find(l => l.id === conn.lineId);
                        if (lineData) {
                            if (conn.end === 'start' && lineData.startShapeId === shapeData.id) {
                                lineData.startShapeId = null; lineData.startAnchor = null; unjoinedSomething = true;
                            } else if (conn.end === 'end' && lineData.endShapeId === shapeData.id) {
                                lineData.endShapeId = null; lineData.endAnchor = null; unjoinedSomething = true;
                            }
                            if (unjoinedSomething) updateAllLineHandles(lineData); // Update handles
                        }
                    });
                    shapeData.connections = []; // Clear all connections from this shape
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
        setTool('select'); // Revert to select tool
        closeParentDropdown(DOM.unjoinToolBtn);
    });


    // Style controls listeners
    DOM.lineColorCtrl.addEventListener('input',(e)=>{
        AppState.setNextStyle('lineColor', e.target.value);
        AppState.selectedElements.forEach(sel => {
            if(sel.classList.contains('line')) sel.setAttribute('stroke', e.target.value);
            else if(sel.classList.contains('shape') && !sel.classList.contains('text-shape')){
                const sVis = sel.querySelector('rect,circle,ellipse'); // Visual element
                if(sVis) sVis.setAttribute('stroke', e.target.value);
                else if (sel.classList.contains('group')) { // For groups, apply to children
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
                        // Lines don't have fill, text shapes have their own fill control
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

    // Text editor listeners
    if(DOM.textEditorSave)DOM.textEditorSave.addEventListener('click',saveTextEditInternal);
    if(DOM.textInputOverlayCloseBtn)DOM.textInputOverlayCloseBtn.addEventListener('click',hideTextEditorInternal);
    if(DOM.textEditorInput){
        DOM.textEditorInput.addEventListener('keydown', (e) => { if(e.key === 'Escape') hideTextEditorInternal(); });
        DOM.textEditorInput.addEventListener('blur', (e) => { // Save on blur if not clicking inside overlay
            if(DOM.textInputOverlay.style.display === 'block' && !e.relatedTarget?.closest('#textInputOverlay')) {
                saveTextEditInternal();
            }
        });
    }
    // Text style controls listeners
    DOM.fontFamilyInput.addEventListener('change',(e)=>{ AppState.setNextStyle('fontFamily', e.target.value); applyTextStyles({fontFamily: e.target.value}); });
    DOM.fontSizeInput.addEventListener('change',(e)=>{ const val = parseInt(e.target.value); AppState.setNextStyle('fontSize', val); applyTextStyles({fontSize: val+'px'}); });
    DOM.fontBoldBtn.addEventListener('click',()=>{ const isBold = !DOM.fontBoldBtn.classList.contains('bg-blue-200'); DOM.fontBoldBtn.classList.toggle('bg-blue-200', isBold); AppState.setNextStyle('fontBold', isBold); applyTextStyles({fontWeight: isBold ? 'bold' : 'normal'}); });
    DOM.fontItalicBtn.addEventListener('click',()=>{ const isItalic = !DOM.fontItalicBtn.classList.contains('bg-blue-200'); DOM.fontItalicBtn.classList.toggle('bg-blue-200', isItalic); AppState.setNextStyle('fontItalic', isItalic); applyTextStyles({fontStyle: isItalic ? 'italic' : 'normal'}); });
    DOM.fontColorInput.addEventListener('input',(e)=>{ AppState.setNextStyle('fontColor', e.target.value); applyTextStyles({fill: e.target.value}); });

    // Zoom and text visibility listeners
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

    // Z-order and delete listeners
    if(DOM.bringForwardBtn)DOM.bringForwardBtn.addEventListener('click',()=>{
        AppState.selectedElements.forEach(el => { if(el.parentNode) el.parentNode.appendChild(el); }); // Moves to end of children list
        saveState("bring forward"); closeParentDropdown(DOM.bringForwardBtn);
    });
    if(DOM.sendBackwardBtn)DOM.sendBackwardBtn.addEventListener('click',()=>{
        AppState.selectedElements.slice().reverse().forEach(el => { // Process in reverse to maintain relative order
            if(el.parentNode){
                const defs = el.parentNode.querySelector('defs'); // Ensure it's inserted after defs if defs is first
                const firstChildNotDefs = defs ? defs.nextSibling : el.parentNode.firstChild;
                el.parentNode.insertBefore(el, firstChildNotDefs);
            }
        });
        saveState("send backward"); closeParentDropdown(DOM.sendBackwardBtn);
    });
    if(DOM.deleteBtn)DOM.deleteBtn.addEventListener('click',()=>{
        if(AppState.selectedElements.length > 0){
            showConfirmationModal(DOM.modalMessage, DOM.confirmationModal, AppState.currentModalActionObject,
                `Delete ${AppState.selectedElements.length} element(s)? This action also removes connected lines for shapes and children of groups.`, // Updated message
                () => {
                    [...AppState.selectedElements].forEach(el => { // Iterate over a copy
                        removeElementDataInternal(el); // Remove associated data (lines, children data)
                        el.remove(); // Remove element from DOM
                    });
                    AppState.setSelectedElementsState([]); // Clear selection
                    updateInspector();
                    saveState("delete elements");
                    DOM.confirmationModal.classList.add('hidden');
                    DOM.modalConfirmBtn.textContent = 'Confirm'; DOM.modalCancelBtn.classList.remove('hidden');
                }
            );
        }
    });

    // Keyboard shortcuts
    document.addEventListener('keydown',(e)=>{
        if(DOM.textInputOverlay.style.display === 'block' || document.activeElement === DOM.svgCodeEditor) return; // Don't interfere with text input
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
        else if(e.key === 'Escape'){ hideTextEditorInternal(); clearSelectionsInternal(false); } // General escape
    });

    // Undo/Redo listeners
    if(DOM.undoBtn)DOM.undoBtn.addEventListener('click',()=>{ undo(); closeParentDropdown(DOM.undoBtn);});
    if(DOM.redoBtn)DOM.redoBtn.addEventListener('click',()=>{ redo(); closeParentDropdown(DOM.redoBtn);});

    // Modal listeners
    if(DOM.modalConfirmBtn) DOM.modalConfirmBtn.addEventListener('click', () => {
        if(AppState.currentModalActionObject.action) AppState.currentModalActionObject.action(); // Execute stored action
        DOM.confirmationModal.classList.add('hidden');
        DOM.modalConfirmBtn.textContent = 'Confirm'; // Reset button text
        DOM.modalCancelBtn.classList.remove('hidden'); // Ensure cancel is visible for next time
        AppState.currentModalActionObject.action = null; // Clear action
    });
    if(DOM.modalCancelBtn) DOM.modalCancelBtn.addEventListener('click', () => {
        DOM.confirmationModal.classList.add('hidden');
        DOM.modalConfirmBtn.textContent = 'Confirm';
        DOM.modalCancelBtn.classList.remove('hidden');
        AppState.currentModalActionObject.action = null;
    });

    // SVG Inspector listeners
    if(DOM.applySvgChangesBtn)DOM.applySvgChangesBtn.addEventListener('click',()=>{
        if(AppState.selectedElements.length === 1){
            const selectedOriginalElement = AppState.selectedElements[0];
            const newSvgString = DOM.svgCodeEditor.value.replace(/\n?/g, ''); // Remove comments before parsing
            try {
                const parser = new DOMParser();
                const newDoc = parser.parseFromString(newSvgString, "image/svg+xml");
                let newElementFromSVG = newDoc.documentElement; // This should be the root element of the parsed string

                if (newDoc.getElementsByTagName("parsererror").length > 0 || !newElementFromSVG) {
                    throw new Error("Invalid SVG markup. Parser error: " + (newDoc.getElementsByTagName("parsererror")[0]?.textContent || "Unknown"));
                }
                 // Ensure the parsed element is of a suitable type (e.g. not an <svg> wrapper if we expect a <g> or <line>)
                if (newElementFromSVG.tagName.toLowerCase() === 'svg' && selectedOriginalElement.tagName.toLowerCase() !== 'svg') {
                    // If the user provided an SVG wrapper but we are replacing a <g> or <line>,
                    // try to use the first significant child of the parsed <svg>
                    const firstChild = Array.from(newElementFromSVG.childNodes).find(n => n.nodeType === 1 && n.tagName.toLowerCase() !== 'defs' && n.tagName.toLowerCase() !== 'title' && n.tagName.toLowerCase() !== 'desc');
                    if (firstChild) {
                         newElementFromSVG = firstChild; // Use the inner element
                    } else {
                         throw new Error("SVG content seems to be an empty SVG wrapper or only contains defs/metadata when an inner element was expected.");
                    }
                }


                // Preserve ID and essential classes
                newElementFromSVG.id = selectedOriginalElement.id;
                selectedOriginalElement.classList.forEach(cls => {
                    if(!newElementFromSVG.classList.contains(cls)) newElementFromSVG.classList.add(cls);
                });
                // Ensure draggable is present if it's a shape/text-shape
                if ((newElementFromSVG.classList.contains('shape') || newElementFromSVG.classList.contains('text-shape')) && !newElementFromSVG.classList.contains('draggable')) {
                    newElementFromSVG.classList.add('draggable');
                }

                // Replace in DOM
                selectedOriginalElement.parentNode.replaceChild(newElementFromSVG, selectedOriginalElement);

                // Remove old data from AppState
                removeElementDataInternal(selectedOriginalElement); // This needs to be careful not to remove children if it's a group being modified

                // Re-initialize data for the new element
                let newElementData;
                if (newElementFromSVG.classList.contains('line')) {
                    newElementData = addLineData(newElementFromSVG, newElementFromSVG.querySelector(`text.svg-text-label[data-line-id="${newElementFromSVG.id}"]`)?.textContent || "");
                    // recreateLineHandles(newElementData); // addLineData calls recreateLineHandles
                } else if (newElementFromSVG.classList.contains('text-shape')) {
                    newElementData = addShapeData(newElementFromSVG, null, 'textShape', newElementFromSVG.textContent);
                } else if (newElementFromSVG.classList.contains('shape')) { // Includes groups
                    const visualEl = newElementFromSVG.querySelector('rect, circle, ellipse');
                    const type = newElementFromSVG.classList.contains('group') ? 'group' : visualEl?.tagName.toLowerCase() || 'rect'; // Default to rect if no visualEl
                    newElementData = addShapeData(newElementFromSVG, visualEl, type, newElementFromSVG.querySelector('text.svg-text-label')?.textContent || "");
                    // addShapeData calls addConnectionPoints and addResizeHandles
                    if (type === 'group') { // If it's a group, re-populate children based on new DOM
                        newElementData.children = Array.from(newElementFromSVG.children)
                            .map(childNode => childNode.id)
                            .filter(id => id && (document.getElementById(id)?.classList.contains('shape') || document.getElementById(id)?.classList.contains('line') || document.getElementById(id)?.classList.contains('text-shape')));
                    }
                }

                AppState.setSelectedElementsState([newElementFromSVG]); // Select the new element
                updateInspector(); // Update inspector with the (potentially re-formatted) new SVG
                updateTextControlsForSelected(); // THIS IS THE CRITICAL CALL for Error 1
                saveState("apply SVG changes from editor");

            } catch (err) {
                console.error("Error applying SVG changes:", err);
                showConfirmationModal(DOM.modalMessage, DOM.confirmationModal, AppState.currentModalActionObject, `Error applying SVG: ${err.message}. Reverting editor.`, () => {
                    DOM.confirmationModal.classList.add('hidden');
                    DOM.modalConfirmBtn.textContent = 'Confirm'; DOM.modalCancelBtn.classList.remove('hidden');
                    // Re-populate inspector with original (before edit attempt)
                    updateInspector(); // This will re-run the logic to get clean outerHTML of original selected
                });
                DOM.modalConfirmBtn.textContent = 'OK'; DOM.modalCancelBtn.classList.add('hidden');
            }
        }
    });
    DOM.inspectorResizeHandle.addEventListener('pointerdown',(e)=>{
        AppState.setIsResizingInspector(true);
        AppState.setInspectorResizeStartY(e.clientY);
        AppState.setInspectorStartHeight(DOM.svgInspectorPane.offsetHeight);
        document.body.style.cursor = 'ns-resize'; // Vertical resize cursor
    });
    document.addEventListener('pointermove', (e) => {
        if (!AppState.isResizingInspector) return;
        const dy = e.clientY - AppState.inspectorResizeStartY;
        let newHeight = AppState.inspectorStartHeight - dy; // Inverted because dragging down decreases height from top
        newHeight = Math.max(80, Math.min(newHeight, window.innerHeight * 0.7)); // Min/max height
        DOM.svgInspectorPane.style.height = newHeight + 'px';
    });
    // Pointerup for inspector resize is handled by the global pointerup listener already

    // Function to initialize elements from existing SVG content (e.g., on load or import)
    function initializeElementsFromSVG(isImportOrRestore = false) {
        if (!isImportOrRestore) { // If not an import/restore, it's initial load, clear everything first
            clearCanvasAndStateInternal(false); // Don't save history for this initial clear
        }

        const allElementsInCanvas = DOM.svgCanvas.querySelectorAll('.shape, .line, .text-shape');

        allElementsInCanvas.forEach(el => {
            try {
                if(el.closest('defs')) return; // Skip elements within <defs>

                if (el.classList.contains('line')) {
                    if (!AppState.lines.find(l => l.id === el.id)) { // Add if not already in state
                        const textContent = el.querySelector(`text.svg-text-label[data-line-id="${el.id}"]`)?.textContent || "";
                        addLineData(el, textContent); // This adds to AppState.lines and creates handles
                    }
                } else if (el.classList.contains('text-shape')) {
                    if (!AppState.shapes.find(s => s.id === el.id && s.type === 'textShape')) {
                        addShapeData(el, null, 'textShape', el.textContent);
                    }
                } else if (el.classList.contains('shape')) { // Includes groups
                    if (!AppState.shapes.find(s => s.id === el.id)) {
                        const visualEl = el.querySelector('rect, circle, ellipse');
                        const type = el.classList.contains('group') ? 'group' : (visualEl?.tagName.toLowerCase() || 'rect');
                        const textContent = el.querySelector('text.svg-text-label')?.textContent || "";
                        const shapeData = addShapeData(el, visualEl, type, textContent); // Adds to AppState.shapes and creates handles/points

                        if (type === 'group') { // If it's a group, identify its children from DOM
                            shapeData.children = Array.from(el.children)
                                .map(childNode => childNode.id)
                                .filter(id => { // Ensure child is a valid diagram element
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

        // After all elements are in AppState, establish connections
        AppState.shapes.forEach(s => {
            try {
                if (s.type !== 'textShape' && s.type !== 'group') {
                    updateLineConnections(s.id); // Update lines connected TO this shape
                } else if (s.type === 'group') {
                    updateResizeHandles(s); // Ensure group handles are correct
                    // For groups, also update connections for shapes *within* them
                    s.children.forEach(childId => {
                        const childShape = AppState.shapes.find(cs => cs.id === childId);
                        if (childShape && childShape.type !== 'textShape' && childShape.type !== 'group') {
                            updateLineConnections(childShape.id);
                        }
                        // Lines within groups have their coordinates relative to the group, handles updated by recreateLineHandles
                    });
                }
            } catch (error) {
                console.error(`Error updating connections/handles for shape ${s.id}:`, error);
            }
        });
        // Ensure all line handles are correctly positioned (especially after group transforms or imports)
        AppState.lines.forEach(l => {
            try {
                recreateLineHandles(l); // This updates positions based on line x1,y1,x2,y2
            } catch (error) {
                console.error(`Error recreating handles for line ${l.id}:`, error);
            }
        });

        if (!isImportOrRestore) { // Only save initial state if not part of an import/restore action
            saveState("initial canvas load");
        }
    }


    // Load diagram example listener
    function loadDiagramExample(key){
        if(diagramExamplesData[key]){
            clearCanvasAndStateInternal(false); // Clear canvas without saving to history for example load

            const tempContainer = document.createElement('div');
            // Wrap with SVG tag to ensure parser works correctly
            tempContainer.innerHTML = `<svg xmlns="${AppState.SVG_NAMESPACE}">${diagramExamplesData[key]}</svg>`;

            const newElements = Array.from(tempContainer.firstChild.childNodes); // Get children of the parsed <svg>
            const defs = DOM.svgCanvas.querySelector('defs');
            const insertBeforeTarget = (defs && defs.nextSibling) ? defs.nextSibling : DOM.svgCanvas.firstChild;

            newElements.forEach(elNode => {
                if (elNode.nodeType === 1) { // Only element nodes
                    DOM.svgCanvas.insertBefore(elNode.cloneNode(true), insertBeforeTarget);
                }
            });

            initializeElementsFromSVG(true); // Initialize with isImportOrRestore = true
            saveState(`load example: ${key}`); // Save this action to history
            updateInspector();
            updateTextControlsForSelected();
        }
    }
    if(DOM.diagramExamplesSelect)DOM.diagramExamplesSelect.addEventListener('change',(e)=>{
        if(e.target.value) loadDiagramExample(e.target.value);
    });

    // Import/Export listeners
    if(DOM.exportSVGBtn)DOM.exportSVGBtn.addEventListener('click',()=>{
        if (!DOM.svgCanvas) { console.error("SVG Canvas element not found for export."); return; }
        const widthVal = DOM.svgCanvas.getAttribute('width');
        const heightVal = DOM.svgCanvas.getAttribute('height');
        const namespaceVal = AppState.SVG_NAMESPACE;

        const defsContent = DOM.svgCanvas.querySelector('defs').outerHTML;
        const elementsToExport = [];

        DOM.svgCanvas.childNodes.forEach(node => {
            if (node.nodeType === 1 && node.tagName.toLowerCase() !== 'defs') {
                // Skip top-level visual handles that are direct children of svgCanvas
                if (node.classList.contains('resize-handle') ||
                    node.classList.contains('connection-point') ||
                    node.classList.contains('line-handle') ||
                    node.classList.contains('line-center-handle')) {
                    return; // Skip this node
                }

                const clone = node.cloneNode(true);
                // Remove any handles that might be children of this cloned node (e.g., within groups)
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
                const shapeClone = {...s, element: null, shapeEl: null, textEl: null}; // Don't store DOM elements
                if (s.element && s.element.transform && s.element.transform.baseVal.length > 0) {
                    shapeClone.transform = s.element.getAttribute('transform'); // Store transform string
                }
                if (s.shapeEl) { // Store attributes of the visual shape element
                    shapeClone.shapeElAttributes = {};
                    Array.from(s.shapeEl.attributes).forEach(attr => {
                        shapeClone.shapeElAttributes[attr.name] = attr.value;
                    });
                }
                if (s.type === 'textShape' && s.element) { // Store attributes of textShape element
                    shapeClone.textAttributes = {};
                    Array.from(s.element.attributes).forEach(attr => {
                        shapeClone.textAttributes[attr.name] = attr.value;
                    });
                }
                return shapeClone;
            }),
            lines: AppState.lines.map(l => {
                const lineClone = {...l, element: null, textEl: null, centerHandleElement: null};
                if (l.element) { // Store attributes of the line element
                    lineClone.lineAttributes = {};
                    Array.from(l.element.attributes).forEach(attr => {
                        lineClone.lineAttributes[attr.name] = attr.value;
                    });
                }
                return lineClone;
            }),
            svgWidth: DOM.svgCanvas.getAttribute('width'),
            svgHeight: DOM.svgCanvas.getAttribute('height'),
            nextColorsAndStyles: { // Store current default styles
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
        const jsonString = JSON.stringify(dataToExport, null, 2); // Pretty print JSON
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
                clearCanvasAndStateInternal(false); // Clear current canvas, don't save to history
                const parser = new DOMParser();
                const doc = parser.parseFromString(e_reader.target.result, "image/svg+xml");
                const importedSvgRoot = doc.documentElement;

                if (doc.getElementsByTagName("parsererror").length > 0) {
                    console.error("Error parsing SVG file:", doc.getElementsByTagName("parsererror")[0].textContent);
                    showConfirmationModal(DOM.modalMessage, DOM.confirmationModal, AppState.currentModalActionObject, "Error parsing SVG file. Please check the file format.", ()=>{ DOM.confirmationModal.classList.add('hidden'); });
                    DOM.modalConfirmBtn.textContent = 'OK'; DOM.modalCancelBtn.classList.add('hidden');
                    return;
                }

                // Import defs
                const importedDefs = importedSvgRoot.querySelector('defs');
                if (importedDefs) {
                    let currentDefs = DOM.svgCanvas.querySelector('defs');
                    if (!currentDefs) { // Should exist, but defensive
                        currentDefs = document.createElementNS(AppState.SVG_NAMESPACE, 'defs');
                        DOM.svgCanvas.insertBefore(currentDefs, DOM.svgCanvas.firstChild);
                    }
                    currentDefs.innerHTML = importedDefs.innerHTML; // Replace defs content
                }

                // Add other elements from imported SVG to canvas (after defs)
                const defs = DOM.svgCanvas.querySelector('defs');
                const insertBeforeTarget = (defs && defs.nextSibling) ? defs.nextSibling : DOM.svgCanvas.firstChild;

                Array.from(importedSvgRoot.childNodes).forEach(node => {
                    if (node.nodeType === 1 && node.tagName.toLowerCase() !== 'defs') { // Only element nodes, not defs
                        DOM.svgCanvas.insertBefore(node.cloneNode(true), insertBeforeTarget);
                    }
                });

                initializeElementsFromSVG(true); // Initialize elements from the new SVG content
                saveState("import SVG"); // Save this action to history
                updateInspector(); updateTextControlsForSelected();
            };
            reader.onerror = () => {
                console.error("Error reading SVG file.");
                showConfirmationModal(DOM.modalMessage, DOM.confirmationModal, AppState.currentModalActionObject, "Error reading SVG file.", ()=>{ DOM.confirmationModal.classList.add('hidden'); });
                DOM.modalConfirmBtn.textContent = 'OK'; DOM.modalCancelBtn.classList.add('hidden');
            };
            reader.readAsText(file);
            evt.target.value = ''; // Reset file input
        }
    });
    if(DOM.importJSONFileBtn)DOM.importJSONFileBtn.addEventListener('change',function(evt){
        const file = evt.target.files[0];
        if(file){
            const reader = new FileReader();
            reader.onload = (e_reader) => {
                try {
                    const importedData = JSON.parse(e_reader.target.result);
                    clearCanvasAndStateInternal(false); // Clear current canvas

                    // Set canvas size
                    if(importedData.svgWidth) DOM.svgCanvas.setAttribute('width', importedData.svgWidth);
                    if(importedData.svgHeight) DOM.svgCanvas.setAttribute('height', importedData.svgHeight);

                    // Restore default styles
                    if (importedData.nextColorsAndStyles) {
                        for(const styleKey in importedData.nextColorsAndStyles) {
                            AppState.setNextStyle(styleKey, importedData.nextColorsAndStyles[styleKey]);
                        }
                        // Update UI controls to reflect these defaults
                        DOM.lineColorCtrl.value = AppState.nextLineColor;
                        DOM.fillColorCtrl.value = AppState.nextFillColor;
                        // ... update other style controls (font, line style, etc.)
                    }

                    const elementMap = {}; // To map old IDs to new elements if IDs change (though they shouldn't here)

                    // Create shapes from imported data
                    if(importedData.shapes) {
                        importedData.shapes.forEach(sData => {
                            let gEl; // The main <g> or <text> element
                            if (sData.type === 'textShape') {
                                gEl = createTextShape( // This function adds to DOM and AppState.shapes
                                    parseFloat(sData.textAttributes?.x || sData.x || 0), // Use attributes if present
                                    parseFloat(sData.textAttributes?.y || sData.y || 0),
                                    sData.textContent || ""
                                ).element;
                                if (sData.textAttributes) { // Apply other attributes
                                    for(const attr in sData.textAttributes) if(attr !== 'x' && attr !== 'y' && attr !== 'id' && attr !== 'class') gEl.setAttribute(attr, sData.textAttributes[attr]);
                                }
                            } else if (sData.type === 'group') { // Create group element first
                                gEl = document.createElementNS(AppState.SVG_NAMESPACE, 'g');
                                gEl.id = sData.id;
                                gEl.classList.add('shape', 'group', 'draggable');
                                if(sData.transform) gEl.setAttribute('transform', sData.transform);
                                DOM.svgCanvas.appendChild(gEl); // Add to DOM before children
                                // Data will be added after children are processed
                            } else { // Rect, Circle, Ellipse
                                // Create shape (adds to DOM and AppState.shapes, returns data object)
                                const newShapeDataObj = createShape(sData.type, 0,0, 50,50, sData.textContent || "");
                                gEl = newShapeDataObj.element;
                                if(sData.transform) gEl.setAttribute('transform', sData.transform); // Apply stored transform
                                const visualEl = gEl.querySelector('rect, circle, ellipse');
                                if(visualEl && sData.shapeElAttributes) { // Apply attributes to visual part
                                    for(const attr in sData.shapeElAttributes) visualEl.setAttribute(attr, sData.shapeElAttributes[attr]);
                                }
                            }
                            gEl.id = sData.id; // Ensure ID is consistent
                            elementMap[sData.id] = gEl;

                            // For groups, now that element exists, add its data and children info
                            if (sData.type === 'group') {
                                const groupData = addShapeData(gEl, null, 'group', sData.textContent || "");
                                groupData.children = sData.children || []; // Store child IDs
                                groupData.connections = sData.connections || []; // Restore connections TO the group
                            } else { // For other shapes, restore connections
                                const existingShapeData = AppState.shapes.find(sh => sh.id === sData.id);
                                if (existingShapeData) existingShapeData.connections = sData.connections || [];
                            }
                        });
                    }
                    // Second pass for groups: append children elements to their group parents
                    AppState.shapes.filter(s => s.type === 'group').forEach(groupShapeData => {
                        const groupElement = groupShapeData.element;
                        groupShapeData.children.forEach(childId => {
                            const childEl = elementMap[childId]; // Get child from map
                            if (childEl && childEl.parentNode !== groupElement) { // If exists and not already in group
                                groupElement.appendChild(childEl);
                            }
                        });
                    });


                    // Create lines from imported data
                    if(importedData.lines) {
                        importedData.lines.forEach(lData => {
                            const lineEl = createLineElement(0,0,10,10); // Create basic line, will be updated
                            lineEl.id = lData.id;
                            if (lData.lineAttributes) { // Apply stored attributes
                                for(const attr in lData.lineAttributes) if(attr !== 'id' && attr !== 'class') lineEl.setAttribute(attr, lData.lineAttributes[attr]);
                            }
                            elementMap[lData.id] = lineEl;

                            // Update the line data in AppState (createLineElement already added a basic version)
                            const newLineData = AppState.lines.find(ln => ln.id === lData.id);
                            if (newLineData) {
                                newLineData.textContent = lData.textContent || "";
                                newLineData.startShapeId = lData.startShapeId;
                                newLineData.endShapeId = lData.endShapeId;
                                newLineData.startAnchor = lData.startAnchor;
                                newLineData.endAnchor = lData.endAnchor;
                                // Recreate text label if needed
                                if (newLineData.textContent && !newLineData.textEl) {
                                    const x1 = parseFloat(lineEl.getAttribute('x1') || 0);
                                    const y1 = parseFloat(lineEl.getAttribute('y1') || 0);
                                    const x2 = parseFloat(lineEl.getAttribute('x2') || 0);
                                    const y2 = parseFloat(lineEl.getAttribute('y2') || 0);
                                    newLineData.textEl = createTextLabel(newLineData.textContent, (x1+x2)/2, (y1+y2)/2 - 5, newLineData.id);
                                    (lineEl.parentNode || DOM.svgCanvas).appendChild(newLineData.textEl);
                                } else if (newLineData.textEl) { // Update existing
                                    newLineData.textEl.textContent = newLineData.textContent;
                                }
                            }
                        });
                    }

                    initializeElementsFromSVG(true); // Final pass to update all connections and handles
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
            evt.target.value = ''; // Reset file input
        }
    });

    // Grouping and alignment listeners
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


    // Initial setup
    setTool('select'); // Default tool
    try {
        initializeElementsFromSVG(); // Initialize from any existing SVG content (e.g. examples in HTML)
    } catch (error) {
        console.error("FATAL: Error during initial diagram loading in DOMContentLoaded:", error);
        showConfirmationModal(
            DOM.modalMessage, DOM.confirmationModal, AppState.currentModalActionObject,
            "A critical error occurred while initializing the application. Please refresh the page or check the console for details.",
            () => { DOM.confirmationModal.classList.add('hidden'); }
        );
        DOM.modalConfirmBtn.textContent = 'OK'; DOM.modalCancelBtn.classList.add('hidden');
    }
    updateInspector();
    updateTextControlsForSelected();
    updateHistoryButtons();
    console.log("Application setup complete.");
});
