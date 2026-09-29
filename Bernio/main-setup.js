// main-setup.js
import * as AppState from './state.js';
import * as DOM from './dom.js';
import { generateId, getSvgCoordinates, getContainerCoordinates, rectsIntersect, formatSVG, showConfirmationModal, getGlobalBBox, rgbToHex } from './utils.js';
import { saveState, restoreState, undo, redo, updateUndoRedoButtons as updateHistoryButtons } from './history.js';
import { setTool } from './tools.js';
import {
    createShape, createTextShape, addShapeData,
    addConnectionPoints, updateConnectionPoints, addResizeHandles, updateResizeHandles,
    updateTextLabelPosition as updateShapeTextLabelPosition,
    groupSelectedElements, ungroupSelectedElements, alignElements, distributeElements,
    createTextLabel, getGlobalBBoxOfChildren
} from './shapes.js';
import {
    addLineData, createLineElement, recreateLineHandles, updateAllLineHandles,
    applyLineStyle, applyArrowStyle, updateLineConnections,
    getClosestPointOnShape as getClosestPointOnShapeForLine,
    getAnchorCoords
} from './lines.js';
import { diagramExamplesData } from './diagram-examples.js';
import * as importExport from './import_export.js'; // Import the new module

// --- UI Update and Core Logic Functions ---

export function updateTextControlsForSelected() {
    if (!DOM.fontFamilyInput) {
        return;
    }
    let isDisabled = true;
    let currentStyles = {
        fontFamily: AppState.nextFontFamily,
        fontSize: AppState.nextFontSize,
        fontWeightBold: AppState.nextFontBold,
        fontStyleItalic: AppState.nextFontItalic,
        fill: AppState.nextFontColor
    };

    if (AppState.selectedElements.length === 1) {
        const selectedElement = AppState.selectedElements[0];
        let elementData;
        let textElementToInspect = null;

        if (selectedElement.classList.contains('text-shape')) {
            elementData = AppState.shapes.find(s => s.element === selectedElement && s.type === 'textShape');
            textElementToInspect = elementData ? elementData.element : null;
        } else if (selectedElement.classList.contains('shape')) {
            elementData = AppState.shapes.find(s => s.element === selectedElement);
            textElementToInspect = elementData ? elementData.textEl : null;
        } else if (selectedElement.classList.contains('line')) {
            elementData = AppState.lines.find(l => l.element === selectedElement);
            textElementToInspect = elementData ? elementData.textEl : null;
        }

        if (textElementToInspect) {
            isDisabled = false;
            try {
                const computedStyle = getComputedStyle(textElementToInspect);
                if (textElementToInspect.style && computedStyle) {
                    currentStyles.fontFamily = textElementToInspect.style.fontFamily || computedStyle.fontFamily || AppState.nextFontFamily;
                    currentStyles.fontSize = parseInt(textElementToInspect.style.fontSize || computedStyle.fontSize) || AppState.nextFontSize;
                    currentStyles.fontWeightBold = (textElementToInspect.style.fontWeight || computedStyle.fontWeight) === 'bold';
                    currentStyles.fontStyleItalic = (textElementToInspect.style.fontStyle || computedStyle.fontStyle) === 'italic';
                    let computedFill = textElementToInspect.style.fill || computedStyle.fill || AppState.nextFontColor;
                    currentStyles.fill = rgbToHex(computedFill);
                } else {
                    isDisabled = true;
                }
            } catch (e) {
                isDisabled = true;
            }
        }
    }

    if (DOM.fontFamilyInput) DOM.fontFamilyInput.value = currentStyles.fontFamily;
    if (DOM.fontSizeInput) DOM.fontSizeInput.value = currentStyles.fontSize;
    if (DOM.fontBoldBtn) DOM.fontBoldBtn.classList.toggle('bg-blue-200', !!currentStyles.fontWeightBold);
    if (DOM.fontItalicBtn) DOM.fontItalicBtn.classList.toggle('bg-blue-200', !!currentStyles.fontStyleItalic);
    if (DOM.fontColorInput) DOM.fontColorInput.value = currentStyles.fill;

    [DOM.fontFamilyInput, DOM.fontSizeInput, DOM.fontBoldBtn, DOM.fontItalicBtn, DOM.fontColorInput].forEach(control => {
        if (control) control.disabled = isDisabled;
    });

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
    DOM.svgInspectorPane.classList.remove('hidden');

    if (AppState.selectedElements.length === 1) {
        const elementToInspect = AppState.selectedElements[0];
        let connectionDataComment = "";
        let elementData;

        if (elementToInspect.classList.contains('shape') || elementToInspect.classList.contains('text-shape')) {
            elementData = AppState.shapes.find(s => s.id === elementToInspect.id);
            if (elementData && elementData.connections && elementData.connections.length > 0) {
                connectionDataComment = `\n`;
            } else if (elementData && elementData.type === 'group' && elementData.children && elementData.children.length > 0) {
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
        if (lineData) {
            if (lineData.centerHandleElement) lineData.centerHandleElement.style.visibility = 'hidden';
            const handleParent = lineData.element.parentNode || DOM.svgCanvas;
            handleParent.querySelectorAll(`.line-handle[data-parent-id="${lineData.id}"]`).forEach(h => h.style.visibility = 'hidden');
        }
        if (el.classList.contains('shape') && !el.classList.contains('text-shape')) {
            el.querySelectorAll('.resize-handle').forEach(h => h.style.visibility = 'hidden');
        }
        if (el.classList.contains('shape') && !el.classList.contains('group')) {
            if (!document.body.classList.contains('line-tool-active')) {
                el.querySelectorAll('.connection-point').forEach(cp => cp.style.visibility = 'hidden');
            }
        }
    });
    AppState.setSelectedElementsState([]);
    updateInspector();
    updateTextControlsForSelected();
}

export function toggleSelectionInternal(elementToSelect) {
    if (!elementToSelect || !elementToSelect.classList) {
        console.warn("toggleSelectionInternal: elementToSelect is null or invalid", elementToSelect);
        return;
    }

    let actualElementToSelect = elementToSelect;

    const parentGroupElement = actualElementToSelect.closest('g.shape.group');
    if (parentGroupElement && actualElementToSelect !== parentGroupElement &&
        !actualElementToSelect.classList.contains('resize-handle') &&
        !actualElementToSelect.classList.contains('connection-point') &&
        !actualElementToSelect.classList.contains('line-handle') &&
        !actualElementToSelect.classList.contains('line-center-handle')) {
        actualElementToSelect = parentGroupElement;
    }

    if (actualElementToSelect.classList.contains('line-center-handle') || actualElementToSelect.classList.contains('line-handle')) {
        const parentLineId = actualElementToSelect.dataset.parentId;
        const lineElement = document.getElementById(parentLineId);
        if (!lineElement) return;
        actualElementToSelect = lineElement;
    }

    const currentSelection = [...AppState.selectedElements];
    const indexInSelection = currentSelection.indexOf(actualElementToSelect);

    if (indexInSelection > -1) {
        currentSelection.splice(indexInSelection, 1);
        actualElementToSelect.classList.remove('selected');
        const lineDataForHandles = AppState.lines.find(l => l.id === actualElementToSelect.id);
        if (lineDataForHandles) {
            if (lineDataForHandles.centerHandleElement) lineDataForHandles.centerHandleElement.style.visibility = 'hidden';
            const handleParent = lineDataForHandles.element.parentNode || DOM.svgCanvas;
            handleParent.querySelectorAll(`.line-handle[data-parent-id="${lineDataForHandles.id}"]`).forEach(h => h.style.visibility = 'hidden');
        }
        if (actualElementToSelect.classList.contains('shape') && !actualElementToSelect.classList.contains('text-shape')) {
            actualElementToSelect.querySelectorAll('.resize-handle').forEach(h => h.style.visibility = 'hidden');
        }
        if (actualElementToSelect.classList.contains('shape') && !actualElementToSelect.classList.contains('group')) {
            if (!document.body.classList.contains('line-tool-active')) {
                actualElementToSelect.querySelectorAll('.connection-point').forEach(cp => cp.style.visibility = 'hidden');
            }
        }
    } else {
        currentSelection.push(actualElementToSelect);
        actualElementToSelect.classList.add('selected');
        const lineDataForHandles = AppState.lines.find(l => l.id === actualElementToSelect.id);
        if (lineDataForHandles) {
            if (lineDataForHandles.centerHandleElement) lineDataForHandles.centerHandleElement.style.visibility = 'visible';
            const handleParent = lineDataForHandles.element.parentNode || DOM.svgCanvas;
            handleParent.querySelectorAll(`.line-handle[data-parent-id="${lineDataForHandles.id}"]`).forEach(h => h.style.visibility = 'visible');
        }
        const shapeData = AppState.shapes.find(s => s.element === actualElementToSelect);
        if (shapeData) {
            if (shapeData.type !== 'textShape') {
                updateResizeHandles(shapeData);
                actualElementToSelect.querySelectorAll('.resize-handle').forEach(h => h.style.visibility = 'visible');
            }
            if (shapeData.type !== 'textShape' && shapeData.type !== 'group') {
                updateConnectionPoints(shapeData);
                if (!document.body.classList.contains('line-tool-active')) {
                    actualElementToSelect.querySelectorAll('.connection-point').forEach(cp => cp.style.visibility = 'visible');
                } else {
                    DOM.svgCanvas.querySelectorAll('g.shape:not(.group) .connection-point').forEach(cp => cp.style.visibility = 'visible');
                }
            }
        }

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
            const shapeVisualElement = actualElementToSelect.querySelector('rect,circle,ellipse,path'); // Added path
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
    clearSelectionsInternal(false);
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
        } else if (selectedEl.classList.contains('shape')) {
            elementData = AppState.shapes.find(s => s.element === selectedEl);
            textElement = elementData ? elementData.textEl : null;
        } else if (selectedEl.classList.contains('line')) {
            elementData = AppState.lines.find(l => l.element === selectedEl);
            textElement = elementData ? elementData.textEl : null;
        }
        if (textElement) {
            applyTextStylesToElement(textElement, stylesToApply);
            if (elementData && textElement.textContent !== elementData.textContent) {
                elementData.textContent = textElement.textContent;
            }
        }
    });
    if (AppState.selectedElements.length > 0) {
        saveState("apply text styles");
    }
    if (AppState.selectedElements.length === 1) {
        updateInspector();
    }
}

function showTextEditor(elementData, boundingBoxElement) {
    AppState.setTextEditingElementData(elementData);
    const CTM = DOM.svgCanvas.getScreenCTM();
    if (!CTM) { console.error("SVG Canvas CTM is not available."); return; }
    let overlayX, overlayY, overlayWidth = 150, overlayHeight = 80;
    try {
        const elementBBox = boundingBoxElement.getBBox();
        if (elementData.type === 'group') {
            const groupGlobalBBox = getGlobalBBox(elementData.element, DOM.svgCanvas);
            if (groupGlobalBBox) {
                overlayWidth = Math.max(120, groupGlobalBBox.width * 0.5, 150);
                overlayHeight = Math.max(60, groupGlobalBBox.height * 0.3, 80);
                overlayX = groupGlobalBBox.x + (groupGlobalBBox.width / 2) - (overlayWidth / 2);
                overlayY = groupGlobalBBox.y + (groupGlobalBBox.height / 2) - (overlayHeight / 2);
            } else { overlayX = 200; overlayY = 100; }
        } else if (elementData.type === 'textShape') {
            let textPoint = DOM.svgCanvas.createSVGPoint();
            textPoint.x = parseFloat(boundingBoxElement.getAttribute('x') || 0);
            textPoint.y = parseFloat(boundingBoxElement.getAttribute('y') || 0);
            let screenPoint = textPoint.matrixTransform(CTM);
            overlayWidth = Math.max(120, elementBBox.width * AppState.currentZoom + 30, 150);
            overlayHeight = Math.max(60, elementBBox.height * AppState.currentZoom + 40, 80);
            overlayX = screenPoint.x - overlayWidth / 2;
            overlayY = screenPoint.y - (elementBBox.height * AppState.currentZoom / 2) - overlayHeight / 2 - 10;
        } else if (elementData.element.classList.contains('shape')) {
            const groupTransform = elementData.element.transform.baseVal.consolidate();
            const groupMatrix = groupTransform ? groupTransform.matrix : DOM.svgCanvas.createSVGMatrix();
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
            let midSvgPoint = DOM.svgCanvas.createSVGPoint();
            midSvgPoint.x = (x1 + x2) / 2;
            midSvgPoint.y = (y1 + y2) / 2;
            let screenMidPoint = midSvgPoint.matrixTransform(CTM);
            overlayWidth = Math.max(120, Math.abs(x2 - x1) * AppState.currentZoom * 0.5, 100);
            overlayHeight = 60;
            overlayX = screenMidPoint.x - overlayWidth / 2;
            overlayY = screenMidPoint.y - overlayHeight / 2 - 20;
        }
    } catch (e) {
        console.error("Error calculating text editor position for element:", elementData.id, e);
        overlayX = 200; overlayY = 100;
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
    updateTextControlsForSelected();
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
        while (textElement.firstChild) {
            textElement.removeChild(textElement.firstChild);
        }
        const linesArray = newTextContent.split('\n');
        const baseTextX = (AppState.textEditingElementData.type === 'textShape' || AppState.textEditingElementData.element.classList.contains('line'))
            ? parseFloat(textElement.getAttribute('x') || 0)
            : 0;
        if (linesArray.length > 1) {
            linesArray.forEach((line, index) => {
                const tspan = document.createElementNS(AppState.SVG_NAMESPACE, "tspan");
                tspan.setAttribute("x", String(baseTextX));
                tspan.setAttribute("dy", index === 0 ? "0" : "1.2em");
                tspan.textContent = line;
                textElement.appendChild(tspan);
            });
        } else {
            textElement.textContent = newTextContent;
        }
        updateShapeTextLabelPosition(AppState.textEditingElementData);
        applyTextStylesToElement(textElement, {
            fontFamily: DOM.fontFamilyInput.value,
            fontSize: DOM.fontSizeInput.value + 'px',
            fontWeight: DOM.fontBoldBtn.classList.contains('bg-blue-200') ? 'bold' : 'normal',
            fontStyle: DOM.fontItalicBtn.classList.contains('bg-blue-200') ? 'italic' : 'normal',
            fill: DOM.fontColorInput.value
        });
        if (AppState.selectedElements.length === 1) {
            updateInspector();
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
    const shapeIndex = AppState.shapes.findIndex(s => s.id === idToRemove);
    if (shapeIndex > -1) {
        const shapeData = AppState.shapes.splice(shapeIndex, 1)[0];
        if (shapeData.type !== 'textShape' && shapeData.type !== 'group') {
            [...shapeData.connections].forEach(conn => {
                const lineDataIndex = AppState.lines.findIndex(l => l.id === conn.lineId);
                if (lineDataIndex > -1) {
                    const lineDataToRemove = AppState.lines.splice(lineDataIndex, 1)[0];
                    if (lineDataToRemove.element.parentNode) lineDataToRemove.element.remove();
                    if (lineDataToRemove.centerHandleElement?.parentNode) lineDataToRemove.centerHandleElement.remove();
                    const handleParent = lineDataToRemove.element.parentNode || DOM.svgCanvas;
                    handleParent.querySelectorAll(`.line-handle[data-parent-id="${lineDataToRemove.id}"]`).forEach(h => h.remove());
                    if (lineDataToRemove.textEl?.parentNode) lineDataToRemove.textEl.remove();
                }
            });
        } else if (shapeData.type === 'group') {
            shapeData.children.forEach(childId => {
                const childElement = document.getElementById(childId);
                if (childElement) {
                    removeElementDataInternal(childElement);
                    childElement.remove();
                }
            });
        }
        AppState.setShapesState([...AppState.shapes]);
    } else {
        const lineIndex = AppState.lines.findIndex(l => l.id === idToRemove);
        if (lineIndex > -1) {
            const lineDataToRemove = AppState.lines.splice(lineIndex, 1)[0];
            const handleParent = lineDataToRemove.element.parentNode || DOM.svgCanvas;
            handleParent.querySelectorAll(`.line-handle[data-parent-id="${idToRemove}"], .line-center-handle[data-parent-id="${idToRemove}"]`).forEach(h => h.remove());
            if (lineDataToRemove.textEl?.parentNode) lineDataToRemove.textEl.remove();
            AppState.shapes.forEach(s => {
                s.connections = s.connections.filter(conn => conn.lineId !== idToRemove);
            });
            AppState.setLinesState([...AppState.lines]);
        }
    }
}

// Function to initialize elements from existing SVG content (e.g., on load or import)
// Moved to top-level for correct scoping.
export function initializeElementsFromSVG(isImportOrRestore = false) {
    if (!isImportOrRestore) {
        clearCanvasAndStateInternal(false);
    }
    const elementsToInitialize = [];
    if (DOM.svgCanvas) {
        DOM.svgCanvas.childNodes.forEach(node => {
            if (node.nodeType === 1 && node.tagName.toLowerCase() !== 'defs') {
                // Check if the element is one that the editor should manage or adapt
                const tagName = node.tagName.toLowerCase();
                if (node.classList.contains('shape') || node.classList.contains('line') || node.classList.contains('text-shape') ||
                    ['rect', 'circle', 'ellipse', 'path', 'text', 'g'].includes(tagName)
                ) {
                    elementsToInitialize.push(node);
                }
            }
        });
    }

    elementsToInitialize.forEach(el => {
        try {
            // Skip if already processed and has data in AppState
            if (AppState.shapes.some(s => s.id === el.id) || AppState.lines.some(l => l.id === el.id)) {
                // If it was already processed by importSVG's adaptation and added to AppState,
                // we might still need to ensure its handles/connections are updated.
                // However, the main addShapeData/addLineData should only happen once.
                // For now, if it's in AppState, assume it's correctly initialized.
                return;
            }

            const tagName = el.tagName.toLowerCase();

            if (el.classList.contains('line') || (tagName === 'line')) { // Actual <line> or adapted path that became a line
                if (!el.classList.contains('line')) el.classList.add('line', 'connectable'); // Ensure classes
                if (!el.id) el.id = generateId('line');
                const textContent = el.querySelector(`text.svg-text-label[data-line-id="${el.id}"]`)?.textContent || "";
                addLineData(el, textContent);
            } else if (el.classList.contains('text-shape') || (tagName === 'text' && !el.closest('g.shape'))) { // Standalone text
                if (!el.classList.contains('text-shape')) el.classList.add('text-shape', 'draggable', 'svg-text-label');
                if (!el.id) el.id = generateId('textshape');
                addShapeData(el, null, 'textShape', el.textContent || el.querySelector('tspan')?.textContent || "");
            } else if (el.classList.contains('shape') || ['rect', 'circle', 'ellipse', 'g', 'path'].includes(tagName)) { // Shapes or groups
                if (!el.id) el.id = generateId(el.classList.contains('group') ? 'group' : tagName);
                if (!el.classList.contains('shape')) el.classList.add('shape', 'draggable');

                let visualEl = el.querySelector('rect, circle, ellipse, path'); // Path added here
                let type;

                if (el.classList.contains('group') || tagName === 'g') {
                    type = 'group';
                    if (!el.classList.contains('group')) el.classList.add('group');
                    visualEl = null; // Groups don't have a single visualEl for their primary geometry
                } else if (el.classList.contains('path-shape') || tagName === 'path') {
                    type = 'path-shape'; // Custom type for paths treated as shapes
                    if (!el.classList.contains('path-shape')) el.classList.add('path-shape');
                    visualEl = el.querySelector('path') || el; // Path itself is the visual
                } else { // rect, circle, ellipse
                    type = tagName;
                    if (!el.classList.contains(type)) el.classList.add(type);
                    visualEl = el.querySelector(type) || el; // el itself if it's the shape
                }

                const textContent = el.querySelector('text.svg-text-label:not([data-line-id])')?.textContent || "";
                const shapeData = addShapeData(el, visualEl, type, textContent);

                if (type === 'group' || type === 'path-shape' && tagName === 'g') { // path-shape might be a group wrapping a path
                    shapeData.children = Array.from(el.children)
                        .filter(childNode => childNode.nodeType === 1 && childNode.id &&
                            (childNode.classList.contains('shape') ||
                                childNode.classList.contains('line') ||
                                childNode.classList.contains('text-shape') ||
                                ['rect', 'circle', 'ellipse', 'path', 'text', 'g'].includes(childNode.tagName.toLowerCase())
                            )
                        )
                        .map(childNode => childNode.id);
                }
            }
        } catch (error) {
            console.error(`Error processing element ${el.id || el.tagName} during initializeElementsFromSVG:`, error, el);
        }
    });

    // Second pass to ensure connections and handles are correct after all data objects are created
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
            console.error(`Error updating connections/handles for shape ${s.id} in second pass:`, error);
        }
    });
    AppState.lines.forEach(l => {
        try {
            recreateLineHandles(l);
            updateShapeTextLabelPosition(l);
        } catch (error) {
            console.error(`Error recreating handles for line ${l.id} in second pass:`, error);
        }
    });

    if (!isImportOrRestore) {
        saveState("initial canvas load");
    }
}


// Object to hold functions that need to be passed to import_export.js
// Defined after all its constituent functions are defined at the module level.
const mainSetupExportsForImporter = {
    clearCanvasAndStateInternal,
    initializeElementsFromSVG,
    saveState,
    updateInspector,
    updateTextControlsForSelected,
    showConfirmationModal,
    generateId,
    createShape,
    createTextShape,
    addShapeData, // from shapes.js
    addLineData,  // from lines.js
    recreateLineHandles, // from lines.js
    createTextLabel, // from shapes.js
    applyLineStyle, // from lines.js
    applyArrowStyle, // from lines.js
    updateLineConnections, // from lines.js
    SVG_NAMESPACE: AppState.SVG_NAMESPACE,
    getGlobalBBox, // from utils.js
};


// DOMContentLoaded - Main application setup
window.addEventListener('DOMContentLoaded', () => {
    console.log("DOMContentLoaded: Initializing application...");
    DOM.initDomElements();

    const dropdowns = document.querySelectorAll('.dropdown');
    dropdowns.forEach(dropdownContainer => {
        const triggerButton = dropdownContainer.querySelector('button:first-child');
        const dropdownContent = dropdownContainer.querySelector('.dropdown-content');
        if (triggerButton && dropdownContent) {
            triggerButton.addEventListener('click', (event) => {
                event.stopPropagation();
                const isOpen = dropdownContent.style.display === 'block';
                document.querySelectorAll('.dropdown-content').forEach(otherContent => {
                    if (otherContent !== dropdownContent) otherContent.style.display = 'none';
                });
                dropdownContent.style.display = isOpen ? 'none' : 'block';
            });
        }
    });
    document.addEventListener('click', (event) => {
        if (!event.target.closest('.dropdown')) {
            document.querySelectorAll('.dropdown-content').forEach(content => content.style.display = 'none');
        }
    });

    DOM.svgCanvasContainer.addEventListener('pointerdown', (evt) => {
        const sPos = getSvgCoordinates(evt, DOM.svgCanvas);
        const cPos = getContainerCoordinates(evt, DOM.svgCanvasContainer);
        const target = evt.target;
        let closestIntEl = target.closest('.shape,.line,.text-shape,.resize-handle,.connection-point,.line-handle,.line-center-handle');

        if (closestIntEl && !closestIntEl.classList.contains('resize-handle') &&
            !closestIntEl.classList.contains('connection-point') &&
            !closestIntEl.classList.contains('line-handle') &&
            !closestIntEl.classList.contains('line-center-handle')) {
            const parentGroup = closestIntEl.closest('g.shape.group');
            if (parentGroup && closestIntEl !== parentGroup) {
                closestIntEl = parentGroup;
            }
        }

        AppState.setIsDragging(false); AppState.setIsResizing(false); AppState.setIsDrawingLine(false); AppState.setIsDraggingLineEnd(null); AppState.setIsDraggingLineCenter(null);

        if (AppState.currentTool === 'text') {
            evt.preventDefault();
            const textLabelTarget = target.closest('.svg-text-label, .text-shape');
            let elementToEdit = null; let svgElementForBBox = null;
            if (textLabelTarget) {
                const groupParent = textLabelTarget.closest('g.shape.group');
                if (groupParent) {
                    elementToEdit = AppState.shapes.find(s => s.element === groupParent);
                    if(elementToEdit) svgElementForBBox = elementToEdit.textEl || elementToEdit.element;
                } else if (textLabelTarget.classList.contains('text-shape')) {
                    elementToEdit = AppState.shapes.find(s => s.element === textLabelTarget && s.type === 'textShape');
                    if(elementToEdit) svgElementForBBox = elementToEdit.element;
                } else {
                    const parentShapeOrLine = textLabelTarget.closest('g.shape:not(.group), line.line');
                    if(parentShapeOrLine) {
                        elementToEdit = AppState.shapes.find(s => s.element === parentShapeOrLine) || AppState.lines.find(l => l.element === parentShapeOrLine);
                        if(elementToEdit) svgElementForBBox = (elementToEdit.type === 'line' || elementToEdit.element?.classList.contains('line')) ? elementToEdit.element : (elementToEdit.shapeEl || elementToEdit.element);
                    }
                }
            }
            if (elementToEdit && svgElementForBBox) { showTextEditor(elementToEdit, svgElementForBBox); }
            else if (target === DOM.svgCanvas || target === DOM.svgCanvasContainer) {
                if (AppState.selectedElements.length > 0) clearSelectionsInternal(false);
                const newTextData = createTextShape(sPos.x, sPos.y, "New Text");
                clearSelectionsInternal(false);
                toggleSelectionInternal(newTextData.element);
                showTextEditor(newTextData, newTextData.element);
                saveState("create text");
            }
            else { clearSelectionsInternal(false); }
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
                const pSG = closestIntEl.closest('.shape');
                AppState.setActiveElementState(pSG);
                if (AppState.activeElement && AppState.selectedElements.includes(AppState.activeElement)) {
                    AppState.setIsResizing(true);
                    AppState.setResizeHandleType(closestIntEl.dataset.handleType);
                    AppState.setDragOffsetX(sPos.x);
                    AppState.setDragOffsetY(sPos.y);
                    const sD = AppState.shapes.find(s => s.element === AppState.activeElement);
                    if (sD && sD.type === 'group') {
                        AppState.setInitialGroupGlobalBBox(getGlobalBBoxOfChildren(sD, DOM.svgCanvas));
                        AppState.setInitialGroupTransformMatrix(sD.element.transform.baseVal.consolidate()?.matrix || DOM.svgCanvas.createSVGMatrix());
                    }
                }
            } else if (closestIntEl?.classList.contains('line-handle')) {
                const pLEl = document.getElementById(closestIntEl.dataset.parentId); AppState.setActiveElementState(pLEl);
                if (AppState.activeElement && AppState.selectedElements.includes(AppState.activeElement)) {
                    AppState.setIsDraggingLineEnd({ lineData: AppState.lines.find(l => l.element === AppState.activeElement), endType: closestIntEl.dataset.handleType });
                    document.body.classList.add('dragging-line-end');
                }
            } else if (closestIntEl?.classList.contains('line-center-handle')) {
                const pLId = closestIntEl.dataset.parentId; AppState.setActiveElementState(document.getElementById(pLId));
                if (AppState.activeElement && AppState.selectedElements.includes(AppState.activeElement)) { AppState.setIsDraggingLineCenter({ lineData: AppState.lines.find(l => l.element === AppState.activeElement) }); AppState.setLineDragStartCoords({ x1: parseFloat(AppState.activeElement.getAttribute('x1')), y1: parseFloat(AppState.activeElement.getAttribute('y1')), x2: parseFloat(AppState.activeElement.getAttribute('x2')), y2: parseFloat(AppState.activeElement.getAttribute('y2')) }); AppState.setDragOffsetX(sPos.x); AppState.setDragOffsetY(sPos.y); document.body.style.cursor = 'grabbing'; }
            } else if (target === DOM.svgCanvas || target === DOM.svgCanvasContainer) {
                AppState.setIsMarqueeSelecting(true); AppState.setMarqueeStartPos(cPos); DOM.selectionRectElement.style.left = AppState.marqueeStartPos.x + 'px'; DOM.selectionRectElement.style.top = AppState.marqueeStartPos.y + 'px'; DOM.selectionRectElement.style.width = '0px'; DOM.selectionRectElement.style.height = '0px'; DOM.selectionRectElement.style.display = 'block';
                if (!evt.shiftKey) clearSelectionsInternal(false);
            } else if (closestIntEl) {
                const mainEl = closestIntEl;
                if (mainEl) {
                    if (!AppState.selectedElements.includes(mainEl) && !evt.shiftKey) { clearSelectionsInternal(false); toggleSelectionInternal(mainEl); }
                    else if (evt.shiftKey) { toggleSelectionInternal(mainEl); }
                    else if (AppState.selectedElements.includes(mainEl)) { /* Clicked on already selected item without shift, do nothing to selection, prepare for drag */ }

                    AppState.setActiveElementState(mainEl);
                    if (AppState.selectedElements.includes(AppState.activeElement)) {
                        AppState.setIsDragging(true);
                        AppState.setMultiDragInitialPositions([]);
                        if (AppState.selectedElements.length > 1) {
                            AppState.selectedElements.forEach(el => {
                                if (el.classList.contains('text-shape')) {
                                    AppState.multiDragInitialPositions.push({ el: el, x: parseFloat(el.getAttribute('x')), y: parseFloat(el.getAttribute('y')) });
                                } else if (el.classList.contains('shape')) {
                                    const t = el.transform.baseVal.consolidate();
                                    AppState.multiDragInitialPositions.push({ el: el, tx: t ? t.matrix.e : 0, ty: t ? t.matrix.f : 0 });
                                } else if (el.classList.contains('line')) {
                                    AppState.multiDragInitialPositions.push({
                                        el: el,
                                        x1: parseFloat(el.getAttribute('x1')), y1: parseFloat(el.getAttribute('y1')),
                                        x2: parseFloat(el.getAttribute('x2')), y2: parseFloat(el.getAttribute('y2'))
                                    });
                                }
                            });
                            AppState.setDragOffsetX(sPos.x); AppState.setDragOffsetY(sPos.y);
                        } else if (AppState.activeElement) {
                            if (AppState.activeElement.classList.contains('text-shape')) { AppState.setDragOffsetX(sPos.x - parseFloat(AppState.activeElement.getAttribute('x'))); AppState.setDragOffsetY(sPos.y - parseFloat(AppState.activeElement.getAttribute('y'))); }
                            else if (AppState.activeElement.classList.contains('shape')) {
                                const t = AppState.activeElement.transform.baseVal.consolidate(); const cT = t ? t.matrix : { e: 0, f: 0 }; AppState.setDragOffsetX(sPos.x - cT.e); AppState.setDragOffsetY(sPos.y - cT.f);
                            }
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
            AppState.setIsDrawingLine(true); // <<< FIX: Set the drawing flag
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
                    const childLineData = AppState.lines.find(ln => ln.id === childId);
                    if (childLineData) updateAllLineHandles(childLineData);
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
        else if(AppState.isDragging&&(AppState.activeElement||AppState.selectedElements.length>0)){
            evt.preventDefault();
            if(AppState.selectedElements.length>1&&AppState.multiDragInitialPositions.length>0){
                const dx=sPos.x-AppState.dragOffsetX; const dy=sPos.y-AppState.dragOffsetY;
                AppState.multiDragInitialPositions.forEach(item=>{
                    const el=item.el;
                    if(el.classList.contains('text-shape')){const nX=item.x+dx,nY=item.y+dy;el.setAttribute('x',String(nX));el.setAttribute('y',String(nY));Array.from(el.querySelectorAll('tspan')).forEach(ts=>ts.setAttribute('x',String(nX)));}
                    else if(el.classList.contains('shape')){
                        const nTX=item.tx+dx,nTY=item.ty+dy;el.setAttribute('transform',`translate(${nTX},${nTY})`);
                        const shapeData = AppState.shapes.find(sh => sh.element === el);
                        if(shapeData) {
                            updateLineConnections(shapeData.id);
                            if (shapeData.type === 'group') {
                                shapeData.children.forEach(childId => {
                                    const childShape = AppState.shapes.find(s => s.id === childId);
                                    if (childShape) updateLineConnections(childShape.id);
                                    const childLine = AppState.lines.find(l => l.id === childId);
                                    if (childLine) updateAllLineHandles(childLine);
                                });
                            }
                        }
                    } else if (el.classList.contains('line')) {
                        const lineData = AppState.lines.find(l => l.id === el.id);
                        if (lineData) {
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
            }else if(AppState.activeElement&&!AppState.activeElement.classList.contains('line')){
                if(AppState.activeElement.classList.contains('text-shape')){const nX=sPos.x-AppState.dragOffsetX,nY=sPos.y-AppState.dragOffsetY;AppState.activeElement.setAttribute('x',String(nX));AppState.activeElement.setAttribute('y',String(nY));Array.from(AppState.activeElement.querySelectorAll('tspan')).forEach(ts=>ts.setAttribute('x',String(nX)));}
                else if(AppState.activeElement.classList.contains('shape')){
                    const sD_drag=AppState.shapes.find(s=>s.element===AppState.activeElement);
                    if(sD_drag){const nX=sPos.x-AppState.dragOffsetX,nY=sPos.y-AppState.dragOffsetY;AppState.activeElement.setAttribute('transform',`translate(${nX},${nY})`);
                        updateLineConnections(sD_drag.id);
                        if (sD_drag.type === 'group') {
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
        else if(AppState.isDrawingLine && AppState.tempLine?.element){ // <<< FIX: Check the new flag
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
            if (!svgCTM) { AppState.setIsMarqueeSelecting(false); return; }
            const invSvgCTM = svgCTM.inverse();
            let svgPoint = DOM.svgCanvas.createSVGPoint();
            svgPoint.x = marqueeScreenX; svgPoint.y = marqueeScreenY;
            let marqueeSvgTopLeft = svgPoint.matrixTransform(invSvgCTM);
            const marqueeSVGBox = {
                x: marqueeSvgTopLeft.x, y: marqueeSvgTopLeft.y,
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
                    if(oldConnectedShapeId && oldConnectedShapeId !== sDToAttach.id){
                        const oS = AppState.shapes.find(s=>s.id===oldConnectedShapeId);
                        if(oS)oS.connections=oS.connections.filter(c=>!(c.lineId===lD.id && c.end === endType));
                    }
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
                if(oldConnectedShapeId){
                    const oS = AppState.shapes.find(s=>s.id===oldConnectedShapeId);
                    if(oS)oS.connections=oS.connections.filter(c=>!(c.lineId===lD.id && c.end === endType));
                }
                if(endType === 'start'){ lD.startShapeId=null; lD.startAnchor=null; lD.element.setAttribute('x1', String(sPos.x)); lD.element.setAttribute('y1', String(sPos.y));}
                else { lD.endShapeId=null; lD.endAnchor=null; lD.element.setAttribute('x2', String(sPos.x)); lD.element.setAttribute('y2', String(sPos.y));}
            }
            updateAllLineHandles(lD);
            AppState.setIsDraggingLineEnd(null);
            actionTakenForSaveState="drag line end (auto-join)";
        }
        if(AppState.isDrawingLine){ // <<< FIX: Check the new flag on pointerup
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
            AppState.setIsDrawingLine(false); // <<< FIX: Reset the flag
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
                const sVis = sel.querySelector('rect,circle,ellipse,path'); // Added path
                if(sVis) sVis.setAttribute('stroke', e.target.value);
                else if (sel.classList.contains('group')) {
                    const groupData = AppState.shapes.find(s => s.element === sel);
                    groupData?.children.forEach(childId => {
                        const childEl = document.getElementById(childId);
                        if(childEl?.classList.contains('shape') && !childEl?.classList.contains('text-shape')) {
                            const childVis = childEl.querySelector('rect,circle,ellipse,path'); // Added path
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
                const sVis = sel.querySelector('rect,circle,ellipse,path'); // Added path
                if(sVis) sVis.setAttribute('fill', e.target.value);
                else if (sel.classList.contains('group')) {
                    const groupData = AppState.shapes.find(s => s.element === sel);
                    groupData?.children.forEach(childId => {
                        const childEl = document.getElementById(childId);
                        if(childEl?.classList.contains('shape') && !childEl?.classList.contains('text-shape')) {
                            const childVis = childEl.querySelector('rect,circle,ellipse,path'); // Added path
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
        // FIX: Check if an input overlay is active to prevent shortcut conflicts.
        // The check for the text input overlay is now based on the presence of the 'hidden' class, which is more reliable.
        if (!DOM.textInputOverlay.classList.contains('hidden') || document.activeElement === DOM.svgCodeEditor) {
            return; // Exit if user is typing in the text editor overlay or the SVG code editor.
        }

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
                let newElementFromSVG = newDoc.documentElement;
                if (newDoc.getElementsByTagName("parsererror").length > 0 || !newElementFromSVG) {
                    throw new Error("Invalid SVG markup. Parser error: " + (newDoc.getElementsByTagName("parsererror")[0]?.textContent || "Unknown"));
                }
                if (newElementFromSVG.tagName.toLowerCase() === 'svg' && selectedOriginalElement.tagName.toLowerCase() !== 'svg') {
                    const firstChild = Array.from(newElementFromSVG.childNodes).find(n => n.nodeType === 1 && n.tagName.toLowerCase() !== 'defs' && n.tagName.toLowerCase() !== 'title' && n.tagName.toLowerCase() !== 'desc');
                    if (firstChild) {
                        newElementFromSVG = firstChild;
                    } else {
                        throw new Error("SVG content seems to be an empty SVG wrapper or only contains defs/metadata when an inner element was expected.");
                    }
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
                } else if (newElementFromSVG.classList.contains('text-shape')) {
                    newElementData = addShapeData(newElementFromSVG, null, 'textShape', newElementFromSVG.textContent);
                } else if (newElementFromSVG.classList.contains('shape')) {
                    const visualEl = newElementFromSVG.querySelector('rect, circle, ellipse, path'); // Added path
                    const type = newElementFromSVG.classList.contains('group') ? 'group' : visualEl?.tagName.toLowerCase() || 'rect';
                    newElementData = addShapeData(newElementFromSVG, visualEl, type, newElementFromSVG.querySelector('text.svg-text-label')?.textContent || "");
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

    // Import/Export Listeners using the new module
    if(DOM.importSVGFileBtn) DOM.importSVGFileBtn.addEventListener('change', function(evt) {
        const file = evt.target.files[0];
        if (file) {
            const reader = new FileReader();
            reader.onload = (e_reader) => {
                importExport.importSVG(e_reader.target.result, mainSetupExportsForImporter);
            };
            reader.onerror = () => { /* ... error handling ... */ };
            reader.readAsText(file);
            evt.target.value = '';
        }
    });

    if(DOM.importJSONFileBtn) DOM.importJSONFileBtn.addEventListener('change', function(evt) {
        const file = evt.target.files[0];
        if (file) {
            const reader = new FileReader();
            reader.onload = (e_reader) => {
                try {
                    const importedData = JSON.parse(e_reader.target.result);
                    importExport.importJSON(importedData, mainSetupExportsForImporter);
                } catch (err) { /* ... error handling ... */ }
            };
            reader.onerror = () => { /* ... error handling ... */ };
            reader.readAsText(file);
            evt.target.value = '';
        }
    });

    if(DOM.exportSVGBtn) DOM.exportSVGBtn.addEventListener('click', () => {
        importExport.exportSVG(DOM.svgCanvas, AppState.SVG_NAMESPACE, formatSVG);
    });

    if(DOM.exportJSONBtn) DOM.exportJSONBtn.addEventListener('click', () => {
        importExport.exportJSON(AppState, DOM.svgCanvas.getAttribute('width'), DOM.svgCanvas.getAttribute('height'));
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
        initializeElementsFromSVG(); // Call for initial load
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
