// main-setup.js
import * as AppState from './state.js';
import * as DOM from './dom.js';
import {
    generateId,
    getSvgCoordinates,
    getContainerCoordinates,
    rectsIntersect,
    lineIntersectsRect,
    formatSVG,
    showConfirmationModal,
    getGlobalBBox,
    rgbToHex,
    formatTransformWithTranslation
} from './utils.js';
import {
    saveState,
    undo,
    redo,
    updateUndoRedoButtons as updateHistoryButtons,
    registerOnSaveCallback,
    historyManager
} from './history.js';
import { setTool } from './tools.js';
import {
    createShape,
    createTextShape,
    addShapeData,
    updateConnectionPoints,
    addResizeHandles,
    updateResizeHandles,
    updateTextLabelPosition as updateShapeTextLabelPosition,
    groupSelectedElements,
    ungroupSelectedElements,
    alignElements,
    distributeElements,
    createTextLabel,
    getGlobalBBoxOfChildren
} from './shapes.js';
import {
    addLineData,
    createLineElement,
    recreateLineHandles,
    updateAllLineHandles,
    applyLineStyle,
    applyArrowStyle,
    updateLineConnections,
    getLineGeometryPoints,
    getClosestPointOnShape as getClosestPointOnShapeForLine
} from './lines.js';
import { diagramExamplesData } from './diagram-examples.js';
import * as importExport from './import_export.js';

export function updateTextControlsForSelected() {
    if (!DOM.fontFamilyInput) return;

    let isDisabled = true;
    const currentStyles = {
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
            elementData = AppState.shapes.find((s) => s.element === selectedElement && s.type === 'textShape');
            textElementToInspect = elementData ? elementData.element : null;
        } else if (selectedElement.classList.contains('shape')) {
            elementData = AppState.shapes.find((s) => s.element === selectedElement);
            textElementToInspect = elementData ? elementData.textEl : null;
        } else if (selectedElement.classList.contains('line')) {
            elementData = AppState.lines.find((l) => l.element === selectedElement);
            textElementToInspect = elementData ? elementData.textEl : null;
        }

        if (textElementToInspect) {
            isDisabled = false;
            try {
                const computedStyle = getComputedStyle(textElementToInspect);
                if (textElementToInspect.style && computedStyle) {
                    currentStyles.fontFamily =
                        textElementToInspect.style.fontFamily || computedStyle.fontFamily || AppState.nextFontFamily;
                    currentStyles.fontSize =
                        parseInt(textElementToInspect.style.fontSize || computedStyle.fontSize, 10) ||
                        AppState.nextFontSize;
                    const weight = textElementToInspect.style.fontWeight || computedStyle.fontWeight;
                    currentStyles.fontWeightBold = weight === 'bold' || Number(weight) >= 600;
                    currentStyles.fontStyleItalic =
                        (textElementToInspect.style.fontStyle || computedStyle.fontStyle) === 'italic';
                    const computedFill = textElementToInspect.style.fill || computedStyle.fill || AppState.nextFontColor;
                    const hexFill = rgbToHex(computedFill);
                    if (hexFill && hexFill.startsWith('#')) currentStyles.fill = hexFill;
                }
            } catch {
                isDisabled = true;
            }
        }
    }

    if (DOM.fontFamilyInput) DOM.fontFamilyInput.value = currentStyles.fontFamily;
    if (DOM.fontSizeInput) DOM.fontSizeInput.value = currentStyles.fontSize;
    if (DOM.fontBoldBtn) DOM.fontBoldBtn.classList.toggle('bg-blue-200', !!currentStyles.fontWeightBold);
    if (DOM.fontItalicBtn) DOM.fontItalicBtn.classList.toggle('bg-blue-200', !!currentStyles.fontStyleItalic);
    if (DOM.fontColorInput) DOM.fontColorInput.value = currentStyles.fill;

    [DOM.fontFamilyInput, DOM.fontSizeInput, DOM.fontBoldBtn, DOM.fontItalicBtn, DOM.fontColorInput].forEach(
        (control) => {
            if (control) control.disabled = isDisabled && AppState.currentTool !== 'text';
        }
    );

    const textControlsPanel = document.getElementById('textControls');
    if (textControlsPanel) {
        if (isDisabled && AppState.currentTool !== 'text') {
            textControlsPanel.style.display = 'none';
            document.body.classList.remove('text-selected');
        } else {
            textControlsPanel.style.display = 'flex';
            document.body.classList.toggle('text-selected', !isDisabled);
        }
    }
}

export function updateInspector() {
    if (!DOM.svgInspectorPane || !DOM.svgCodeEditor || !DOM.applySvgChangesBtn) return;
    DOM.svgInspectorPane.classList.remove('hidden');

    if (AppState.selectedElements.length === 1) {
        const elementToInspect = AppState.selectedElements[0];
        const clone = elementToInspect.cloneNode(true);
        clone.classList.remove('selected');
        clone
            .querySelectorAll('.resize-handle, .connection-point, .line-handle, .line-center-handle')
            .forEach((h) => h.remove());
        DOM.svgCodeEditor.value = formatSVG(clone.outerHTML);
        DOM.svgCodeEditor.disabled = false;
        DOM.applySvgChangesBtn.disabled = false;
    } else if (AppState.selectedElements.length > 1) {
        DOM.svgCodeEditor.value = 'Multiple elements selected. Cannot edit SVG directly.';
        DOM.svgCodeEditor.disabled = true;
        DOM.applySvgChangesBtn.disabled = true;
    } else {
        DOM.svgCodeEditor.value = 'Select an element to see its SVG code...';
        DOM.svgCodeEditor.disabled = true;
        DOM.applySvgChangesBtn.disabled = true;
    }
}

export function clearSelectionsInternal() {
    AppState.selectedElements.forEach((el) => {
        el.classList.remove('selected');
        const lineData = AppState.lines.find((l) => l.id === el.id);
        if (lineData) {
            if (lineData.centerHandleElement) lineData.centerHandleElement.style.visibility = 'hidden';
            const handleParent = lineData.element.parentNode || DOM.svgCanvas;
            handleParent
                ?.querySelectorAll(`.line-handle[data-parent-id="${lineData.id}"]`)
                .forEach((h) => (h.style.visibility = 'hidden'));
        }
        if (el.classList.contains('shape') && !el.classList.contains('text-shape')) {
            el.querySelectorAll('.resize-handle').forEach((h) => (h.style.visibility = 'hidden'));
        }
        if (el.classList.contains('shape') && !el.classList.contains('group')) {
            if (!document.body.classList.contains('line-tool-active')) {
                el.querySelectorAll('.connection-point').forEach((cp) => (cp.style.visibility = 'hidden'));
            }
        }
    });
    AppState.setSelectedElementsState([]);
    updateInspector();
    updateTextControlsForSelected();
}

export function toggleSelectionInternal(elementToSelect) {
    if (!elementToSelect || !elementToSelect.classList) return;

    let actualElementToSelect = elementToSelect;

    const parentGroupElement = actualElementToSelect.closest('g.shape.group');
    if (
        parentGroupElement &&
        actualElementToSelect !== parentGroupElement &&
        !actualElementToSelect.classList.contains('resize-handle') &&
        !actualElementToSelect.classList.contains('connection-point') &&
        !actualElementToSelect.classList.contains('line-handle') &&
        !actualElementToSelect.classList.contains('line-center-handle')
    ) {
        actualElementToSelect = parentGroupElement;
    }

    if (
        actualElementToSelect.classList.contains('line-center-handle') ||
        actualElementToSelect.classList.contains('line-handle')
    ) {
        const lineElement = document.getElementById(actualElementToSelect.dataset.parentId);
        if (!lineElement) return;
        actualElementToSelect = lineElement;
    }

    const currentSelection = [...AppState.selectedElements];
    const indexInSelection = currentSelection.indexOf(actualElementToSelect);

    if (indexInSelection > -1) {
        currentSelection.splice(indexInSelection, 1);
        actualElementToSelect.classList.remove('selected');
        const lineDataForHandles = AppState.lines.find((l) => l.id === actualElementToSelect.id);
        if (lineDataForHandles) {
            if (lineDataForHandles.centerHandleElement) {
                lineDataForHandles.centerHandleElement.style.visibility = 'hidden';
            }
            const handleParent = lineDataForHandles.element.parentNode || DOM.svgCanvas;
            handleParent
                ?.querySelectorAll(`.line-handle[data-parent-id="${lineDataForHandles.id}"]`)
                .forEach((h) => (h.style.visibility = 'hidden'));
        }
        if (actualElementToSelect.classList.contains('shape') && !actualElementToSelect.classList.contains('text-shape')) {
            actualElementToSelect.querySelectorAll('.resize-handle').forEach((h) => (h.style.visibility = 'hidden'));
        }
        if (actualElementToSelect.classList.contains('shape') && !actualElementToSelect.classList.contains('group')) {
            if (!document.body.classList.contains('line-tool-active')) {
                actualElementToSelect.querySelectorAll('.connection-point').forEach((cp) => (cp.style.visibility = 'hidden'));
            }
        }
    } else {
        currentSelection.push(actualElementToSelect);
        actualElementToSelect.classList.add('selected');
        const lineDataForHandles = AppState.lines.find((l) => l.id === actualElementToSelect.id);
        if (lineDataForHandles) {
            if (lineDataForHandles.centerHandleElement) {
                lineDataForHandles.centerHandleElement.style.visibility = 'visible';
            }
            const handleParent = lineDataForHandles.element.parentNode || DOM.svgCanvas;
            handleParent
                ?.querySelectorAll(`.line-handle[data-parent-id="${lineDataForHandles.id}"]`)
                .forEach((h) => (h.style.visibility = 'visible'));
        }
        const shapeData = AppState.shapes.find((s) => s.element === actualElementToSelect);
        if (shapeData) {
            if (shapeData.type !== 'textShape') {
                updateResizeHandles(shapeData);
                actualElementToSelect.querySelectorAll('.resize-handle').forEach((h) => (h.style.visibility = 'visible'));
            }
            if (shapeData.type !== 'textShape' && shapeData.type !== 'group') {
                updateConnectionPoints(shapeData);
                actualElementToSelect.querySelectorAll('.connection-point').forEach((cp) => (cp.style.visibility = 'visible'));
            }
        }

        if (actualElementToSelect.classList.contains('line')) {
            const strokeHex = rgbToHex(actualElementToSelect.getAttribute('stroke') || AppState.nextLineColor);
            if (DOM.lineColorCtrl && strokeHex?.startsWith('#')) DOM.lineColorCtrl.value = strokeHex;
            const dashArray = actualElementToSelect.getAttribute('stroke-dasharray');
            if (DOM.lineStyleCtrl) {
                if (dashArray === '5,5') DOM.lineStyleCtrl.value = 'dashed';
                else if (dashArray === '2,2') DOM.lineStyleCtrl.value = 'dotted';
                else DOM.lineStyleCtrl.value = 'solid';
            }
            if (DOM.arrowStyleCtrl) {
                const hasStart = actualElementToSelect.hasAttribute('marker-start');
                const hasEnd = actualElementToSelect.hasAttribute('marker-end');
                if (hasStart && hasEnd) DOM.arrowStyleCtrl.value = 'both';
                else if (hasStart) DOM.arrowStyleCtrl.value = 'start';
                else if (hasEnd) DOM.arrowStyleCtrl.value = 'end';
                else DOM.arrowStyleCtrl.value = 'none';
            }
        } else if (
            actualElementToSelect.classList.contains('shape') &&
            !actualElementToSelect.classList.contains('text-shape') &&
            !actualElementToSelect.classList.contains('group')
        ) {
            const shapeVisualElement = actualElementToSelect.querySelector('rect,circle,ellipse,path') || actualElementToSelect;
            if (shapeVisualElement) {
                const sHex = rgbToHex(shapeVisualElement.getAttribute('stroke') || AppState.nextLineColor);
                const fHex = rgbToHex(shapeVisualElement.getAttribute('fill') || AppState.nextFillColor);
                if (DOM.lineColorCtrl && sHex?.startsWith('#')) DOM.lineColorCtrl.value = sHex;
                if (DOM.fillColorCtrl && fHex?.startsWith('#')) DOM.fillColorCtrl.value = fHex;
            }
        }
    }
    AppState.setSelectedElementsState(currentSelection);
    updateInspector();
    updateTextControlsForSelected();
}

const AUTOSAVE_KEY = 'bernio_autosave_v1';

function setAutosaveIndicator(text) {
    if (DOM.autosaveStatus) {
        DOM.autosaveStatus.textContent = text || '';
    }
}

function clearAutosaveDraft() {
    try {
        window.localStorage.removeItem(AUTOSAVE_KEY);
    } catch {
        // Ignore storage errors (private mode / quota / disabled)
    }
    setAutosaveIndicator('');
}

function saveAutosaveDraft() {
    if (!DOM.svgCanvas) return;
    if (AppState.shapes.length === 0 && AppState.lines.length === 0) {
        clearAutosaveDraft();
        return;
    }
    try {
        const data = importExport.buildExportJSONData(
            AppState,
            DOM.svgCanvas.getAttribute('width'),
            DOM.svgCanvas.getAttribute('height')
        );
        data.savedAt = Date.now();
        window.localStorage.setItem(AUTOSAVE_KEY, JSON.stringify(data));
        const now = new Date();
        const hh = String(now.getHours()).padStart(2, '0');
        const mm = String(now.getMinutes()).padStart(2, '0');
        setAutosaveIndicator(`Saved ${hh}:${mm}`);
    } catch {
        // Ignore storage quota / access errors
    }
}

export function clearCanvasAndStateInternal(saveHistory = true) {
    const elementsToRemove = [];
    if (DOM.svgCanvas) {
        for (let i = 0; i < DOM.svgCanvas.children.length; i++) {
            const child = DOM.svgCanvas.children[i];
            if (
                child.tagName.toLowerCase() !== 'defs' &&
                child.id !== 'selectionRect' &&
                child.id !== 'tempDrawShape' &&
                child.id !== 'textInputOverlay'
            ) {
                elementsToRemove.push(child);
            }
        }
    }
    elementsToRemove.forEach((el) => el.remove());
    AppState.setShapesState([]);
    AppState.setLinesState([]);
    clearSelectionsInternal();
    if (saveHistory) {
        clearAutosaveDraft();
        saveState('clear canvas');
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
    AppState.selectedElements.forEach((selectedEl) => {
        let elementData;
        let textElement = null;
        if (selectedEl.classList.contains('text-shape')) {
            elementData = AppState.shapes.find((s) => s.element === selectedEl && s.type === 'textShape');
            textElement = elementData ? elementData.element : null;
        } else if (selectedEl.classList.contains('shape')) {
            elementData = AppState.shapes.find((s) => s.element === selectedEl);
            textElement = elementData ? elementData.textEl : null;
        } else if (selectedEl.classList.contains('line')) {
            elementData = AppState.lines.find((l) => l.element === selectedEl);
            textElement = elementData ? elementData.textEl : null;
        }
        if (textElement) {
            applyTextStylesToElement(textElement, stylesToApply);
            if (elementData && textElement.textContent !== elementData.textContent) {
                elementData.textContent = textElement.textContent;
            }
        }
    });
    if (AppState.selectedElements.length > 0) saveState('apply text styles');
    if (AppState.selectedElements.length === 1) updateInspector();
}

function showTextEditor(elementData, boundingBoxElement) {
    AppState.setTextEditingElementData(elementData);
    const CTM = DOM.svgCanvas.getScreenCTM();
    if (!CTM) return;

    let overlayX = 200, overlayY = 100, overlayWidth = 160, overlayHeight = 84;
    try {
        const elementBBox = boundingBoxElement.getBBox();
        if (elementData.type === 'group') {
            const groupGlobalBBox = getGlobalBBox(elementData.element, DOM.svgCanvas);
            if (groupGlobalBBox) {
                const pt = DOM.svgCanvas.createSVGPoint();
                pt.x = groupGlobalBBox.x + groupGlobalBBox.width / 2;
                pt.y = groupGlobalBBox.y + groupGlobalBBox.height / 2;
                const sp = pt.matrixTransform(CTM);
                overlayWidth = Math.max(150, groupGlobalBBox.width * 0.5);
                overlayHeight = Math.max(80, groupGlobalBBox.height * 0.3);
                overlayX = sp.x - overlayWidth / 2;
                overlayY = sp.y - overlayHeight / 2;
            }
        } else if (elementData.type === 'textShape') {
            const textPoint = DOM.svgCanvas.createSVGPoint();
            textPoint.x = parseFloat(boundingBoxElement.getAttribute('x') || 0);
            textPoint.y = parseFloat(boundingBoxElement.getAttribute('y') || 0);
            const screenPoint = textPoint.matrixTransform(CTM);
            overlayWidth = Math.max(150, elementBBox.width * AppState.currentZoom + 30);
            overlayHeight = Math.max(80, elementBBox.height * AppState.currentZoom + 40);
            overlayX = screenPoint.x - overlayWidth / 2;
            overlayY = screenPoint.y - overlayHeight / 2 - 10;
        } else if (elementData.element.classList.contains('shape')) {
            const groupTransform = elementData.element.transform?.baseVal?.consolidate();
            const groupMatrix = groupTransform ? groupTransform.matrix : DOM.svgCanvas.createSVGMatrix();
            const textOriginInGroup = DOM.svgCanvas.createSVGPoint();
            textOriginInGroup.x = 0;
            textOriginInGroup.y = 0;
            const screenPoint = textOriginInGroup.matrixTransform(groupMatrix).matrixTransform(CTM);
            overlayWidth = Math.max(150, elementBBox.width * AppState.currentZoom * 0.8);
            overlayHeight = Math.max(80, elementBBox.height * AppState.currentZoom * 0.5);
            overlayX = screenPoint.x - overlayWidth / 2;
            overlayY = screenPoint.y - overlayHeight / 2;
        } else {
            const lineElement = elementData.element;
            const { start, end, mid } = getLineGeometryPoints(lineElement);
            const midSvgPoint = DOM.svgCanvas.createSVGPoint();
            midSvgPoint.x = mid.x;
            midSvgPoint.y = mid.y;
            const screenMidPoint = midSvgPoint.matrixTransform(CTM);
            overlayWidth = Math.max(120, Math.abs(end.x - start.x) * AppState.currentZoom * 0.5);
            overlayHeight = 72;
            overlayX = screenMidPoint.x - overlayWidth / 2;
            overlayY = screenMidPoint.y - overlayHeight / 2 - 20;
        }
    } catch {
        overlayX = 200;
        overlayY = 100;
    }

    const containerRect = DOM.svgCanvasContainer.getBoundingClientRect();
    DOM.textInputOverlay.style.left =
        Math.max(0, overlayX - containerRect.left + DOM.svgCanvasContainer.scrollLeft) + 'px';
    DOM.textInputOverlay.style.top =
        Math.max(0, overlayY - containerRect.top + DOM.svgCanvasContainer.scrollTop) + 'px';
    DOM.textInputOverlay.style.width = overlayWidth + 'px';
    DOM.textInputOverlay.style.minHeight = overlayHeight + 'px';
    DOM.textEditorInput.value = elementData.textContent || '';
    DOM.textInputOverlay.classList.remove('hidden');
    DOM.textEditorInput.focus();
    DOM.textEditorInput.select();
    updateTextControlsForSelected();
}

function saveTextEditInternal() {
    if (AppState.textEditingElementData) {
        const newTextContent = DOM.textEditorInput.value;
        AppState.textEditingElementData.textContent = newTextContent;
        const textElement =
            AppState.textEditingElementData.textEl ||
            (AppState.textEditingElementData.type === 'textShape' ? AppState.textEditingElementData.element : null);
        if (!textElement) {
            hideTextEditorInternal();
            return;
        }
        while (textElement.firstChild) textElement.removeChild(textElement.firstChild);

        const linesArray = newTextContent.split('\n');
        const baseTextX =
            AppState.textEditingElementData.type === 'textShape' ||
            AppState.textEditingElementData.element.classList.contains('line')
                ? parseFloat(textElement.getAttribute('x') || 0)
                : 0;
        if (linesArray.length > 1) {
            linesArray.forEach((line, index) => {
                const tspan = document.createElementNS(AppState.SVG_NAMESPACE, 'tspan');
                tspan.setAttribute('x', String(baseTextX));
                tspan.setAttribute('dy', index === 0 ? '0' : '1.2em');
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
        if (AppState.selectedElements.length === 1) updateInspector();
        saveState('save text edit');
    }
    hideTextEditorInternal();
}

function hideTextEditorInternal() {
    if (DOM.textInputOverlay) DOM.textInputOverlay.classList.add('hidden');
    AppState.setTextEditingElementData(null);
}

function removeElementDataInternal(elementToRemove) {
    const idToRemove = elementToRemove.id;
    const shapeIndex = AppState.shapes.findIndex((s) => s.id === idToRemove);
    if (shapeIndex > -1) {
        const shapeData = AppState.shapes.splice(shapeIndex, 1)[0];
        if (shapeData.type !== 'textShape' && shapeData.type !== 'group') {
            [...shapeData.connections].forEach((conn) => {
                const lineDataIndex = AppState.lines.findIndex((l) => l.id === conn.lineId);
                if (lineDataIndex > -1) {
                    const lineDataToRemove = AppState.lines.splice(lineDataIndex, 1)[0];
                    const handleParent = lineDataToRemove.element.parentNode || DOM.svgCanvas;
                    if (lineDataToRemove.element.parentNode) lineDataToRemove.element.remove();
                    if (lineDataToRemove.centerHandleElement?.parentNode) {
                        lineDataToRemove.centerHandleElement.remove();
                    }
                    handleParent
                        ?.querySelectorAll(`.line-handle[data-parent-id="${lineDataToRemove.id}"]`)
                        .forEach((h) => h.remove());
                    if (lineDataToRemove.textEl?.parentNode) lineDataToRemove.textEl.remove();
                    AppState.shapes.forEach((other) => {
                        other.connections = other.connections.filter((c) => c.lineId !== lineDataToRemove.id);
                    });
                }
            });
        } else if (shapeData.type === 'group') {
            shapeData.children.forEach((childId) => {
                // Remove external connector lines attached to this grouped child
                const attachedLines = AppState.lines.filter(
                    (l) => l.startShapeId === childId || l.endShapeId === childId
                );
                attachedLines.forEach((lineDataToRemove) => {
                    const idx = AppState.lines.indexOf(lineDataToRemove);
                    if (idx > -1) AppState.lines.splice(idx, 1);
                    const handleParent = lineDataToRemove.element?.parentNode || DOM.svgCanvas;
                    if (lineDataToRemove.element?.parentNode) lineDataToRemove.element.remove();
                    if (lineDataToRemove.centerHandleElement?.parentNode) {
                        lineDataToRemove.centerHandleElement.remove();
                    }
                    handleParent
                        ?.querySelectorAll(`.line-handle[data-parent-id="${lineDataToRemove.id}"]`)
                        .forEach((h) => h.remove());
                    if (lineDataToRemove.textEl?.parentNode) lineDataToRemove.textEl.remove();
                    AppState.shapes.forEach((other) => {
                        other.connections = other.connections.filter((c) => c.lineId !== lineDataToRemove.id);
                    });
                });
                const childElement = document.getElementById(childId);
                if (childElement) {
                    removeElementDataInternal(childElement);
                    childElement.remove();
                }
            });
        }
        AppState.setShapesState([...AppState.shapes]);
    } else {
        const lineIndex = AppState.lines.findIndex((l) => l.id === idToRemove);
        if (lineIndex > -1) {
            const lineDataToRemove = AppState.lines.splice(lineIndex, 1)[0];
            const handleParent = lineDataToRemove.element.parentNode || DOM.svgCanvas;
            handleParent
                ?.querySelectorAll(
                    `.line-handle[data-parent-id="${idToRemove}"], .line-center-handle[data-parent-id="${idToRemove}"]`
                )
                .forEach((h) => h.remove());
            if (lineDataToRemove.textEl?.parentNode) lineDataToRemove.textEl.remove();
            AppState.shapes.forEach((s) => {
                s.connections = s.connections.filter((conn) => conn.lineId !== idToRemove);
            });
            AppState.setLinesState([...AppState.lines]);
        }
    }
}

/**
 * Classifies and registers SVG elements present on #svgCanvas into AppState.
 * Fixes the legacy bug where <g class="shape"> single-shape wrappers were misclassified as multi-element groups.
 */
export function initializeElementsFromSVG(isImportOrRestore = false) {
    if (!isImportOrRestore) {
        clearCanvasAndStateInternal(false);
    }
    const elementsToInitialize = [];
    if (DOM.svgCanvas) {
        DOM.svgCanvas.childNodes.forEach((node) => {
            if (node.nodeType === 1 && node.tagName.toLowerCase() !== 'defs') {
                if (
                    node.classList.contains('line-handle') ||
                    node.classList.contains('line-center-handle') ||
                    node.classList.contains('resize-handle') ||
                    node.classList.contains('connection-point')
                ) {
                    return;
                }
                const tagName = node.tagName.toLowerCase();
                if (
                    node.classList.contains('shape') ||
                    node.classList.contains('line') ||
                    node.classList.contains('text-shape') ||
                    ['rect', 'circle', 'ellipse', 'path', 'text', 'g'].includes(tagName)
                ) {
                    elementsToInitialize.push(node);
                }
            }
        });
    }

    elementsToInitialize.forEach((el) => {
        try {
            if (AppState.shapes.some((s) => s.id === el.id) || AppState.lines.some((l) => l.id === el.id)) {
                return;
            }

            const tagName = el.tagName.toLowerCase();

            // Skip line text labels (associated via data-line-id) so they aren't double-registered as textShape
            if (tagName === 'text' && el.dataset.lineId) {
                return;
            }

            if (el.classList.contains('line') || tagName === 'line') {
                if (!el.classList.contains('line')) el.classList.add('line', 'connectable');
                if (!el.id) el.id = generateId('line');
                const labelEl = DOM.svgCanvas.querySelector(`text.svg-text-label[data-line-id="${el.id}"]`);
                addLineData(el, labelEl ? labelEl.textContent : '');
            } else if (el.classList.contains('text-shape') || (tagName === 'text' && !el.closest('g.shape'))) {
                if (!el.classList.contains('text-shape')) el.classList.add('text-shape', 'draggable', 'svg-text-label');
                if (!el.id) el.id = generateId('textshape');
                addShapeData(el, null, 'textShape', el.textContent || el.querySelector('tspan')?.textContent || '');
            } else if (el.classList.contains('shape') || ['rect', 'circle', 'ellipse', 'g', 'path'].includes(tagName)) {
                if (!el.id) el.id = generateId(el.classList.contains('group') ? 'group' : tagName);
                if (!el.classList.contains('shape')) el.classList.add('shape', 'draggable');

                const directVisualChildren = Array.from(el.children).filter((c) =>
                    ['rect', 'circle', 'ellipse', 'path'].includes(c.tagName.toLowerCase())
                );
                const directSubItems = Array.from(el.children).filter(
                    (c) => c.classList.contains('shape') || c.classList.contains('line') || c.classList.contains('text-shape')
                );

                let visualEl = null;
                let type = 'rect';

                if (el.classList.contains('group') || (tagName === 'g' && (directSubItems.length > 0 || directVisualChildren.length !== 1))) {
                    type = 'group';
                    if (!el.classList.contains('group')) el.classList.add('group');
                    visualEl = null;
                } else if (tagName === 'g' && directVisualChildren.length === 1) {
                    // Single-shape <g class="shape"> wrapper (standard Bernio shape structure)
                    visualEl = directVisualChildren[0];
                    const vTag = visualEl.tagName.toLowerCase();
                    type = vTag === 'path' ? 'path-shape' : vTag;
                    if (!el.classList.contains(type)) el.classList.add(type);
                } else if (el.classList.contains('path-shape') || tagName === 'path') {
                    type = 'path-shape';
                    if (!el.classList.contains('path-shape')) el.classList.add('path-shape');
                    visualEl = el.querySelector('path') || el;
                } else {
                    // Bare <rect>/<circle>/<ellipse> (e.g. mazeAnalogy background rect) — wrap in a <g> so handles work!
                    const vTag = tagName;
                    const origId = el.id;
                    const gEl = document.createElementNS(AppState.SVG_NAMESPACE, 'g');
                    gEl.id = origId;
                    gEl.classList.add('shape', 'draggable', vTag);
                    el.removeAttribute('id');
                    el.classList.remove('shape', 'draggable');

                    if (vTag === 'rect') {
                        const rx = parseFloat(el.getAttribute('x') || 0);
                        const ry = parseFloat(el.getAttribute('y') || 0);
                        const rw = parseFloat(el.getAttribute('width') || 0);
                        const rh = parseFloat(el.getAttribute('height') || 0);
                        gEl.setAttribute('transform', `translate(${rx + rw / 2}, ${ry + rh / 2})`);
                        el.setAttribute('x', String(-rw / 2));
                        el.setAttribute('y', String(-rh / 2));
                    } else {
                        const cx = parseFloat(el.getAttribute('cx') || 0);
                        const cy = parseFloat(el.getAttribute('cy') || 0);
                        gEl.setAttribute('transform', `translate(${cx}, ${cy})`);
                        el.setAttribute('cx', '0');
                        el.setAttribute('cy', '0');
                    }
                    el.parentNode.insertBefore(gEl, el);
                    gEl.appendChild(el);
                    el = gEl;
                    visualEl = el.firstElementChild;
                    type = vTag;
                }

                const textContent = el.querySelector('text.svg-text-label:not([data-line-id])')?.textContent || '';
                const shapeData = addShapeData(el, visualEl, type, textContent);

                if (type === 'group') {
                    shapeData.children = Array.from(el.children)
                        .filter(
                            (childNode) =>
                                childNode.nodeType === 1 &&
                                childNode.id &&
                                (childNode.classList.contains('shape') ||
                                    childNode.classList.contains('line') ||
                                    childNode.classList.contains('text-shape') ||
                                    ['rect', 'circle', 'ellipse', 'path', 'text', 'g'].includes(
                                        childNode.tagName.toLowerCase()
                                    ))
                        )
                        .map((childNode) => childNode.id);
                }
            }
        } catch (error) {
            console.error(`Error processing element ${el.id || el.tagName} during initializeElementsFromSVG:`, error);
        }
    });

    AppState.shapes.forEach((s) => {
        try {
            if (s.type !== 'textShape' && s.type !== 'group') {
                updateLineConnections(s.id);
            } else if (s.type === 'group') {
                updateResizeHandles(s);
                updateLineConnections(s.id);
            }
        } catch (error) {
            console.error(`Error updating connections/handles for shape ${s.id}:`, error);
        }
    });
    AppState.lines.forEach((l) => {
        try {
            recreateLineHandles(l);
            updateShapeTextLabelPosition(l);
        } catch (error) {
            console.error(`Error recreating handles for line ${l.id}:`, error);
        }
    });

    if (!isImportOrRestore) {
        saveState('initial canvas load');
    }
}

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
    createLineElement,
    addShapeData,
    addLineData,
    recreateLineHandles,
    createTextLabel,
    applyLineStyle,
    applyArrowStyle,
    updateLineConnections,
    SVG_NAMESPACE: AppState.SVG_NAMESPACE,
    getGlobalBBox
};

function extractMatrixTuple(el) {
    const t = el?.transform?.baseVal?.consolidate();
    if (t?.matrix) {
        return {
            a: t.matrix.a,
            b: t.matrix.b,
            c: t.matrix.c,
            d: t.matrix.d,
            e: t.matrix.e,
            f: t.matrix.f
        };
    }
    return { a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 };
}

let clipboardSnapshot = null;
let clipboardPasteCount = 0;

function serializeElementsForClone(elements) {
    const items = [];
    elements.forEach((el) => {
        if (!el || !el.id) return;
        const clone = el.cloneNode(true);
        clone.classList.remove('selected');
        clone
            .querySelectorAll('.resize-handle, .connection-point, .line-handle, .line-center-handle')
            .forEach((h) => h.remove());
        const shapeData = AppState.shapes.find((s) => s.element === el);
        const lineData = AppState.lines.find((l) => l.element === el);
        items.push({
            origId: el.id,
            node: clone,
            isLine: Boolean(lineData || el.classList.contains('line')),
            shapeType: shapeData?.type || null,
            textContent: shapeData?.textContent ?? lineData?.textContent ?? '',
            startShapeId: lineData?.startShapeId ?? null,
            startAnchor: lineData?.startAnchor ?? null,
            endShapeId: lineData?.endShapeId ?? null,
            endAnchor: lineData?.endAnchor ?? null
        });
    });
    return items;
}

function offsetClonedElement(el, dx, dy) {
    if (el.classList.contains('text-shape')) {
        const nx = parseFloat(el.getAttribute('x') || 0) + dx;
        const ny = parseFloat(el.getAttribute('y') || 0) + dy;
        el.setAttribute('x', String(nx));
        el.setAttribute('y', String(ny));
        el.querySelectorAll('tspan').forEach((ts) => ts.setAttribute('x', String(nx)));
    } else if (el.classList.contains('line') && el.tagName.toLowerCase() === 'line') {
        el.setAttribute('x1', String(parseFloat(el.getAttribute('x1') || 0) + dx));
        el.setAttribute('y1', String(parseFloat(el.getAttribute('y1') || 0) + dy));
        el.setAttribute('x2', String(parseFloat(el.getAttribute('x2') || 0) + dx));
        el.setAttribute('y2', String(parseFloat(el.getAttribute('y2') || 0) + dy));
    } else {
        // Shapes, groups, and <path class="line"> — preserve affine scale/rotation while translating (e, f)
        const m = extractMatrixTuple(el);
        el.setAttribute('transform', formatTransformWithTranslation(m, m.e + dx, m.f + dy));
    }
}

function insertClonedItems(serializedItems, dx, dy, actionLabel) {
    if (!serializedItems || serializedItems.length === 0 || !DOM.svgCanvas) return [];

    const idMap = new Map();
    const prepared = serializedItems.map((item) => {
        const node = item.node.cloneNode(true);
        const prefix = item.isLine
            ? node.tagName.toLowerCase() === 'path'
                ? 'path'
                : 'line'
            : item.shapeType === 'group'
                ? 'group_master'
                : item.shapeType === 'textShape'
                    ? 'textshape'
                    : `group_${item.shapeType || 'shape'}`;
        const newId = generateId(prefix);
        idMap.set(item.origId, newId);
        node.id = newId;

        // Reassign unique IDs for any descendants (e.g., grouped children)
        node.querySelectorAll('[id]').forEach((desc) => {
            const oldChildId = desc.id;
            const childPrefix = desc.classList.contains('line')
                ? 'line'
                : desc.classList.contains('text-shape')
                    ? 'textshape'
                    : 'shape';
            const newChildId = generateId(childPrefix);
            idMap.set(oldChildId, newChildId);
            desc.id = newChildId;
        });
        node.querySelectorAll('text[data-line-id]').forEach((lbl) => {
            const mapped = idMap.get(lbl.dataset.lineId);
            if (mapped) lbl.dataset.lineId = mapped;
        });

        return { item, node, newId };
    });

    const newlyCreatedEls = [];

    // Insert non-line shapes first so remapped connector lines can bind to them
    prepared
        .filter((p) => !p.item.isLine)
        .forEach(({ item, node }) => {
            DOM.svgCanvas.appendChild(node);
            offsetClonedElement(node, dx, dy);

            if (node.classList.contains('text-shape')) {
                addShapeData(node, null, 'textShape', item.textContent || node.textContent || '');
            } else if (node.classList.contains('group')) {
                addShapeData(node, null, 'group', item.textContent || '');
            } else {
                const visEl = node.querySelector('rect, circle, ellipse, path');
                const inferredType = item.shapeType || visEl?.tagName.toLowerCase() || 'rect';
                addShapeData(node, visEl, inferredType, item.textContent || '');
            }
            newlyCreatedEls.push(node);
        });

    prepared
        .filter((p) => p.item.isLine)
        .forEach(({ item, node }) => {
            DOM.svgCanvas.appendChild(node);
            offsetClonedElement(node, dx, dy);

            const remappedStart =
                item.startShapeId && idMap.has(item.startShapeId)
                    ? { elementId: idMap.get(item.startShapeId), anchorType: item.startAnchor }
                    : null;
            const remappedEnd =
                item.endShapeId && idMap.has(item.endShapeId)
                    ? { elementId: idMap.get(item.endShapeId), anchorType: item.endAnchor }
                    : null;

            const newLineData = addLineData(node, item.textContent || '', remappedStart, remappedEnd);
            if (remappedStart) updateLineConnections(remappedStart.elementId);
            if (remappedEnd) updateLineConnections(remappedEnd.elementId);
            updateAllLineHandles(newLineData);
            newlyCreatedEls.push(node);
        });

    clearSelectionsInternal();
    newlyCreatedEls.forEach((el) => toggleSelectionInternal(el));
    saveState(actionLabel);
    updateInspector();
    updateTextControlsForSelected();
    return newlyCreatedEls.map((el) => el.id);
}

export function copySelectedElements() {
    if (AppState.selectedElements.length === 0) return false;
    clipboardSnapshot = serializeElementsForClone(AppState.selectedElements);
    clipboardPasteCount = 0;
    return clipboardSnapshot.length > 0;
}

export function pasteClipboardElements() {
    if (!clipboardSnapshot || clipboardSnapshot.length === 0) return [];
    clipboardPasteCount += 1;
    const offset = 20 * clipboardPasteCount;
    return insertClonedItems(clipboardSnapshot, offset, offset, 'paste elements');
}

export function duplicateSelectedElements() {
    if (AppState.selectedElements.length === 0) return [];
    const items = serializeElementsForClone(AppState.selectedElements);
    return insertClonedItems(items, 20, 20, 'duplicate elements');
}

export function loadDiagramExample(key) {
    if (!diagramExamplesData[key]) return false;
    clearCanvasAndStateInternal(false);
    const tempContainer = document.createElement('div');
    tempContainer.innerHTML = `<svg xmlns="${AppState.SVG_NAMESPACE}">${diagramExamplesData[key]}</svg>`;
    const newElements = Array.from(tempContainer.firstChild.childNodes);
    const defs = DOM.svgCanvas.querySelector('defs');
    const insertBeforeTarget = defs && defs.nextSibling ? defs.nextSibling : DOM.svgCanvas.firstChild;
    newElements.forEach((elNode) => {
        if (elNode.nodeType === 1) {
            DOM.svgCanvas.insertBefore(elNode.cloneNode(true), insertBeforeTarget);
        }
    });
    initializeElementsFromSVG(true);
    saveState(`load example: ${key}`);
    updateInspector();
    updateTextControlsForSelected();
    return true;
}

window.addEventListener('DOMContentLoaded', () => {
    DOM.initDomElements();

    const dropdowns = document.querySelectorAll('.dropdown');
    dropdowns.forEach((dropdownContainer) => {
        const triggerButton = dropdownContainer.querySelector('button:first-child');
        const dropdownContent = dropdownContainer.querySelector('.dropdown-content');
        if (triggerButton && dropdownContent) {
            triggerButton.addEventListener('click', (event) => {
                event.stopPropagation();
                const isOpen = dropdownContent.style.display === 'block';
                document.querySelectorAll('.dropdown-content').forEach((otherContent) => {
                    if (otherContent !== dropdownContent) otherContent.style.display = 'none';
                });
                dropdownContent.style.display = isOpen ? 'none' : 'block';
            });
        }
    });
    document.addEventListener('click', (event) => {
        if (!event.target.closest('.dropdown')) {
            document.querySelectorAll('.dropdown-content').forEach((content) => (content.style.display = 'none'));
        }
    });

    DOM.svgCanvasContainer.addEventListener('pointerdown', (evt) => {
        const sPos = getSvgCoordinates(evt, DOM.svgCanvas);
        const cPos = getContainerCoordinates(evt, DOM.svgCanvasContainer);
        const target = evt.target;
        let closestIntEl = target.closest(
            '.shape,.line,.text-shape,.resize-handle,.connection-point,.line-handle,.line-center-handle'
        );

        if (
            closestIntEl &&
            !closestIntEl.classList.contains('resize-handle') &&
            !closestIntEl.classList.contains('connection-point') &&
            !closestIntEl.classList.contains('line-handle') &&
            !closestIntEl.classList.contains('line-center-handle')
        ) {
            const parentGroup = closestIntEl.closest('g.shape.group');
            if (parentGroup && closestIntEl !== parentGroup) {
                closestIntEl = parentGroup;
            }
        }

        AppState.setIsDragging(false);
        AppState.setIsResizing(false);
        AppState.setIsDrawingLine(false);
        AppState.setIsDraggingLineEnd(null);
        AppState.setIsDraggingLineCenter(null);

        if (AppState.currentTool === 'text') {
            evt.preventDefault();
            const textLabelTarget = target.closest('.svg-text-label, .text-shape');
            let elementToEdit = null;
            let svgElementForBBox = null;
            if (textLabelTarget) {
                const groupParent = textLabelTarget.closest('g.shape.group');
                if (groupParent) {
                    elementToEdit = AppState.shapes.find((s) => s.element === groupParent);
                    if (elementToEdit) svgElementForBBox = elementToEdit.textEl || elementToEdit.element;
                } else if (textLabelTarget.classList.contains('text-shape')) {
                    elementToEdit = AppState.shapes.find((s) => s.element === textLabelTarget && s.type === 'textShape');
                    if (elementToEdit) svgElementForBBox = elementToEdit.element;
                } else {
                    const parentShapeOrLine = textLabelTarget.closest('g.shape:not(.group), line.line');
                    if (parentShapeOrLine) {
                        elementToEdit =
                            AppState.shapes.find((s) => s.element === parentShapeOrLine) ||
                            AppState.lines.find((l) => l.element === parentShapeOrLine);
                        if (elementToEdit) {
                            svgElementForBBox =
                                elementToEdit.type === 'line' || elementToEdit.element?.classList.contains('line')
                                    ? elementToEdit.element
                                    : elementToEdit.shapeEl || elementToEdit.element;
                        }
                    }
                }
            }
            if (elementToEdit && svgElementForBBox) {
                showTextEditor(elementToEdit, svgElementForBBox);
            } else if (target === DOM.svgCanvas || target === DOM.svgCanvasContainer) {
                if (AppState.selectedElements.length > 0) clearSelectionsInternal();
                const newTextData = createTextShape(sPos.x, sPos.y, 'New Text');
                clearSelectionsInternal();
                toggleSelectionInternal(newTextData.element);
                showTextEditor(newTextData, newTextData.element);
                saveState('create text');
            } else {
                clearSelectionsInternal();
            }
            return;
        }

        if (AppState.currentTool === 'rect' || AppState.currentTool === 'circle' || AppState.currentTool === 'ellipse') {
            evt.preventDefault();
            AppState.setIsDrawingShape(true);
            AppState.setShapeDrawStartPos({ svgX: sPos.x, svgY: sPos.y, containerX: cPos.x, containerY: cPos.y });
            DOM.tempDrawShapeElement.style.left = cPos.x + 'px';
            DOM.tempDrawShapeElement.style.top = cPos.y + 'px';
            DOM.tempDrawShapeElement.style.width = '0px';
            DOM.tempDrawShapeElement.style.height = '0px';
            DOM.tempDrawShapeElement.style.display = 'block';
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
                    const sD = AppState.shapes.find((s) => s.element === AppState.activeElement);
                    if (sD && sD.type === 'group') {
                        AppState.setInitialGroupGlobalBBox(getGlobalBBoxOfChildren(sD, DOM.svgCanvas));
                        AppState.setInitialGroupTransformMatrix(
                            sD.element.transform.baseVal.consolidate()?.matrix || DOM.svgCanvas.createSVGMatrix()
                        );
                    }
                }
            } else if (closestIntEl?.classList.contains('line-handle')) {
                const pLEl = document.getElementById(closestIntEl.dataset.parentId);
                AppState.setActiveElementState(pLEl);
                if (AppState.activeElement && AppState.selectedElements.includes(AppState.activeElement)) {
                    AppState.setIsDraggingLineEnd({
                        lineData: AppState.lines.find((l) => l.element === AppState.activeElement),
                        endType: closestIntEl.dataset.handleType
                    });
                    document.body.classList.add('dragging-line-end');
                }
            } else if (closestIntEl?.classList.contains('line-center-handle')) {
                const pLId = closestIntEl.dataset.parentId;
                AppState.setActiveElementState(document.getElementById(pLId));
                if (AppState.activeElement && AppState.selectedElements.includes(AppState.activeElement)) {
                    const lineData = AppState.lines.find((l) => l.element === AppState.activeElement);
                    AppState.setIsDraggingLineCenter({ lineData });
                    if (AppState.activeElement.tagName.toLowerCase() === 'path') {
                        AppState.setSingleDragInitialMatrix(extractMatrixTuple(AppState.activeElement));
                    } else {
                        AppState.setSingleDragInitialMatrix(null);
                        AppState.setLineDragStartCoords({
                            x1: parseFloat(AppState.activeElement.getAttribute('x1') || 0),
                            y1: parseFloat(AppState.activeElement.getAttribute('y1') || 0),
                            x2: parseFloat(AppState.activeElement.getAttribute('x2') || 0),
                            y2: parseFloat(AppState.activeElement.getAttribute('y2') || 0)
                        });
                    }
                    AppState.setDragOffsetX(sPos.x);
                    AppState.setDragOffsetY(sPos.y);
                    document.body.style.cursor = 'grabbing';
                }
            } else if (target === DOM.svgCanvas || target === DOM.svgCanvasContainer) {
                AppState.setIsMarqueeSelecting(true);
                AppState.setMarqueeStartPos(cPos);
                DOM.selectionRectElement.style.left = cPos.x + 'px';
                DOM.selectionRectElement.style.top = cPos.y + 'px';
                DOM.selectionRectElement.style.width = '0px';
                DOM.selectionRectElement.style.height = '0px';
                DOM.selectionRectElement.style.display = 'block';
                if (!evt.shiftKey) clearSelectionsInternal();
            } else if (closestIntEl) {
                const mainEl = closestIntEl;
                if (!AppState.selectedElements.includes(mainEl) && !evt.shiftKey) {
                    clearSelectionsInternal();
                    toggleSelectionInternal(mainEl);
                } else if (evt.shiftKey) {
                    toggleSelectionInternal(mainEl);
                }

                AppState.setActiveElementState(mainEl);
                if (AppState.selectedElements.includes(AppState.activeElement)) {
                    AppState.setIsDragging(true);
                    AppState.setMultiDragInitialPositions([]);
                    if (AppState.selectedElements.length > 1) {
                        AppState.selectedElements.forEach((el) => {
                            if (el.classList.contains('text-shape')) {
                                AppState.multiDragInitialPositions.push({
                                    el,
                                    x: parseFloat(el.getAttribute('x') || 0),
                                    y: parseFloat(el.getAttribute('y') || 0)
                                });
                            } else if (el.classList.contains('shape')) {
                                const matrix = extractMatrixTuple(el);
                                AppState.multiDragInitialPositions.push({
                                    el,
                                    matrix,
                                    tx: matrix.e,
                                    ty: matrix.f
                                });
                            } else if (el.classList.contains('line')) {
                                if (el.tagName.toLowerCase() === 'path') {
                                    const matrix = extractMatrixTuple(el);
                                    AppState.multiDragInitialPositions.push({
                                        el,
                                        isPathLine: true,
                                        matrix,
                                        tx: matrix.e,
                                        ty: matrix.f
                                    });
                                } else {
                                    AppState.multiDragInitialPositions.push({
                                        el,
                                        x1: parseFloat(el.getAttribute('x1') || 0),
                                        y1: parseFloat(el.getAttribute('y1') || 0),
                                        x2: parseFloat(el.getAttribute('x2') || 0),
                                        y2: parseFloat(el.getAttribute('y2') || 0)
                                    });
                                }
                            }
                        });
                        AppState.setDragOffsetX(sPos.x);
                        AppState.setDragOffsetY(sPos.y);
                    } else if (AppState.activeElement) {
                        if (AppState.activeElement.classList.contains('text-shape')) {
                            AppState.setSingleDragInitialMatrix(null);
                            AppState.setDragOffsetX(sPos.x - parseFloat(AppState.activeElement.getAttribute('x') || 0));
                            AppState.setDragOffsetY(sPos.y - parseFloat(AppState.activeElement.getAttribute('y') || 0));
                        } else if (
                            AppState.activeElement.classList.contains('shape') ||
                            (AppState.activeElement.classList.contains('line') &&
                                AppState.activeElement.tagName.toLowerCase() === 'path')
                        ) {
                            const matrix = extractMatrixTuple(AppState.activeElement);
                            AppState.setSingleDragInitialMatrix(matrix);
                            AppState.setDragOffsetX(sPos.x - matrix.e);
                            AppState.setDragOffsetY(sPos.y - matrix.f);
                        }
                    }
                }
            } else if (!evt.shiftKey) {
                clearSelectionsInternal();
            }
            return;
        }

        if (AppState.currentTool === 'line') {
            evt.preventDefault();
            AppState.setIsDrawingLine(true);
            const aTSG = target.closest('.shape:not(.text-shape)');
            const aCP = target.classList.contains('connection-point') ? target : null;
            if (aCP && aTSG) {
                const pSD = AppState.shapes.find((s) => s.id === aTSG.id);
                if (pSD && pSD.type !== 'group') {
                    const gT = pSD.element.transform.baseVal.consolidate();
                    const gM = gT ? gT.matrix : DOM.svgCanvas.createSVGMatrix();
                    const pt = DOM.svgCanvas.createSVGPoint();
                    pt.x = parseFloat(aCP.getAttribute('cx') || 0);
                    pt.y = parseFloat(aCP.getAttribute('cy') || 0);
                    const gAP = pt.matrixTransform(gM);
                    AppState.setLineStartPoint({
                        x: gAP.x,
                        y: gAP.y,
                        elementId: pSD.id,
                        anchorType: aCP.dataset.anchorType
                    });
                    const lineEl = createLineElement(gAP.x, gAP.y, sPos.x, sPos.y);
                    AppState.setTempLine(addLineData(lineEl, '', AppState.lineStartPoint));
                    return;
                }
            }
            // Auto-snap start point if pointerdown inside a shape
            let startInfo = { x: sPos.x, y: sPos.y, elementId: null, anchorType: null };
            if (aTSG && !aTSG.classList.contains('group')) {
                const pSD = AppState.shapes.find((s) => s.element === aTSG);
                if (pSD) {
                    const snap = getClosestPointOnShapeForLine(aTSG, sPos.x, sPos.y);
                    startInfo = { x: snap.x, y: snap.y, elementId: pSD.id, anchorType: snap.anchorType };
                }
            }
            AppState.setLineStartPoint(startInfo);
            const lineEl = createLineElement(startInfo.x, startInfo.y, sPos.x, sPos.y);
            AppState.setTempLine(addLineData(lineEl, '', startInfo.elementId ? startInfo : null));
        }
    });

    DOM.svgCanvasContainer.addEventListener('pointermove', (evt) => {
        const sPos = getSvgCoordinates(evt, DOM.svgCanvas);
        const cPos = getContainerCoordinates(evt, DOM.svgCanvasContainer);

        if (AppState.isDrawingShape) {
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
                const r = Math.min(w, h);
                DOM.tempDrawShapeElement.style.width = r + 'px';
                DOM.tempDrawShapeElement.style.height = r + 'px';
                DOM.tempDrawShapeElement.style.borderRadius = '50%';
            } else {
                DOM.tempDrawShapeElement.style.borderRadius = AppState.currentTool === 'rect' ? '0px' : '50%';
            }
            return;
        }

        if (AppState.isMarqueeSelecting) {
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

        if (AppState.isResizing && AppState.activeElement) {
            evt.preventDefault();
            const sD = AppState.shapes.find((s) => s.element === AppState.activeElement);
            if (!sD) return;

            if (sD.type === 'group') {
                const initialGlobalChildrenBBox = AppState.initialGroupGlobalBBox;
                const initialGroupMatrix = AppState.initialGroupTransformMatrix;
                if (!initialGlobalChildrenBBox || !initialGroupMatrix || initialGlobalChildrenBBox.width === undefined) {
                    return;
                }
                let targetGlobalX = initialGlobalChildrenBBox.x;
                let targetGlobalY = initialGlobalChildrenBBox.y;
                let targetGlobalWidth = initialGlobalChildrenBBox.width;
                let targetGlobalHeight = initialGlobalChildrenBBox.height;
                const deltaX = sPos.x - AppState.dragOffsetX;
                const deltaY = sPos.y - AppState.dragOffsetY;
                const handleTypeLocal = AppState.resizeHandleType;
                if (handleTypeLocal.includes('e')) targetGlobalWidth += deltaX;
                if (handleTypeLocal.includes('w')) { targetGlobalWidth -= deltaX; targetGlobalX += deltaX; }
                if (handleTypeLocal.includes('s')) targetGlobalHeight += deltaY;
                if (handleTypeLocal.includes('n')) { targetGlobalHeight -= deltaY; targetGlobalY += deltaY; }
                targetGlobalWidth = Math.max(10, targetGlobalWidth);
                targetGlobalHeight = Math.max(10, targetGlobalHeight);
                const scaleX = initialGlobalChildrenBBox.width === 0 ? 1 : targetGlobalWidth / initialGlobalChildrenBBox.width;
                const scaleY = initialGlobalChildrenBBox.height === 0 ? 1 : targetGlobalHeight / initialGlobalChildrenBBox.height;
                const M = DOM.svgCanvas
                    .createSVGMatrix()
                    .translate(targetGlobalX, targetGlobalY)
                    .scaleNonUniform(scaleX, scaleY)
                    .translate(-initialGlobalChildrenBBox.x, -initialGlobalChildrenBBox.y);
                const newGroupMatrix = M.multiply(initialGroupMatrix);
                sD.element.setAttribute(
                    'transform',
                    `matrix(${newGroupMatrix.a} ${newGroupMatrix.b} ${newGroupMatrix.c} ${newGroupMatrix.d} ${newGroupMatrix.e} ${newGroupMatrix.f})`
                );
                updateResizeHandles(sD);
                updateLineConnections(sD.id);
                if (AppState.selectedElements.length === 1) updateInspector();
            } else {
                const vSEl = sD.shapeEl;
                if (!vSEl) return;
                const gT = AppState.activeElement.transform.baseVal.consolidate();
                const gM = gT ? gT.matrix : DOM.svgCanvas.createSVGMatrix();
                const iGM = gM.inverse();
                let lMPt = DOM.svgCanvas.createSVGPoint();
                lMPt.x = sPos.x;
                lMPt.y = sPos.y;
                lMPt = lMPt.matrixTransform(iGM);
                let lDOPt = DOM.svgCanvas.createSVGPoint();
                lDOPt.x = AppState.dragOffsetX;
                lDOPt.y = AppState.dragOffsetY;
                lDOPt = lDOPt.matrixTransform(iGM);
                const lDX = lMPt.x - lDOPt.x;
                const lDY = lMPt.y - lDOPt.y;

                if (sD.type === 'rect') {
                    let x = parseFloat(vSEl.getAttribute('x'));
                    let y = parseFloat(vSEl.getAttribute('y'));
                    let w = parseFloat(vSEl.getAttribute('width'));
                    let h = parseFloat(vSEl.getAttribute('height'));
                    if (AppState.resizeHandleType.includes('e')) w += lDX;
                    if (AppState.resizeHandleType.includes('w')) { x += lDX; w -= lDX; }
                    if (AppState.resizeHandleType.includes('s')) h += lDY;
                    if (AppState.resizeHandleType.includes('n')) { y += lDY; h -= lDY; }
                    if (w > 10) { vSEl.setAttribute('x', String(x)); vSEl.setAttribute('width', String(w)); }
                    if (h > 10) { vSEl.setAttribute('y', String(y)); vSEl.setAttribute('height', String(h)); }
                } else if (sD.type === 'circle') {
                    const cx = parseFloat(vSEl.getAttribute('cx') || 0);
                    const cy = parseFloat(vSEl.getAttribute('cy') || 0);
                    const dist = Math.hypot(lMPt.x - cx, lMPt.y - cy);
                    if (dist > 5) vSEl.setAttribute('r', String(dist));
                } else if (sD.type === 'ellipse') {
                    let rx = parseFloat(vSEl.getAttribute('rx') || 0);
                    let ry = parseFloat(vSEl.getAttribute('ry') || 0);
                    const shapeCx = parseFloat(vSEl.getAttribute('cx') || 0);
                    const shapeCy = parseFloat(vSEl.getAttribute('cy') || 0);
                    if (AppState.resizeHandleType === 'n' || AppState.resizeHandleType === 's') {
                        ry = Math.abs(lMPt.y - shapeCy);
                    }
                    if (AppState.resizeHandleType === 'w' || AppState.resizeHandleType === 'e') {
                        rx = Math.abs(lMPt.x - shapeCx);
                    }
                    if (rx > 5) vSEl.setAttribute('rx', String(rx));
                    if (ry > 5) vSEl.setAttribute('ry', String(ry));
                }
                AppState.setDragOffsetX(sPos.x);
                AppState.setDragOffsetY(sPos.y);
                updateConnectionPoints(sD);
                addResizeHandles(sD);
                updateLineConnections(sD.id);
                updateShapeTextLabelPosition(sD);
                if (AppState.selectedElements.length === 1) updateInspector();
            }
        } else if (AppState.isDraggingLineEnd && AppState.isDraggingLineEnd.lineData) {
            evt.preventDefault();
            const lD = AppState.isDraggingLineEnd.lineData;
            const lEl = lD.element;
            let sToAttach = null;
            let cPt = { x: sPos.x, y: sPos.y, anchorType: null };
            const potentialTargets = Array.from(DOM.svgCanvas.querySelectorAll('.shape:not(.text-shape):not(.group)'));
            for (const pT of potentialTargets) {
                const pTSD = AppState.shapes.find((s) => s.element === pT);
                if (pTSD && pTSD.shapeEl) {
                    const pTGlobalBBox = getGlobalBBox(pTSD.shapeEl, DOM.svgCanvas);
                    if (
                        pTGlobalBBox &&
                        sPos.x >= pTGlobalBBox.x &&
                        sPos.x <= pTGlobalBBox.right &&
                        sPos.y >= pTGlobalBBox.y &&
                        sPos.y <= pTGlobalBBox.bottom
                    ) {
                        sToAttach = pT;
                        break;
                    }
                }
            }
            if (sToAttach) {
                cPt = getClosestPointOnShapeForLine(sToAttach, sPos.x, sPos.y);
                const sDToAttach = AppState.shapes.find((s) => s.element === sToAttach);
                if (AppState.isDraggingLineEnd.endType === 'start') {
                    lD.startShapeId = sDToAttach.id;
                    lD.startAnchor = cPt.anchorType;
                } else {
                    lD.endShapeId = sDToAttach.id;
                    lD.endAnchor = cPt.anchorType;
                }
            } else {
                if (AppState.isDraggingLineEnd.endType === 'start') {
                    lD.startShapeId = null;
                    lD.startAnchor = null;
                } else {
                    lD.endShapeId = null;
                    lD.endAnchor = null;
                }
            }
            if (AppState.isDraggingLineEnd.endType === 'start') {
                lEl.setAttribute('x1', String(cPt.x));
                lEl.setAttribute('y1', String(cPt.y));
            } else {
                lEl.setAttribute('x2', String(cPt.x));
                lEl.setAttribute('y2', String(cPt.y));
            }
            updateAllLineHandles(lD);
            updateShapeTextLabelPosition(lD);
            if (AppState.selectedElements.length === 1) updateInspector();
        } else if (AppState.isDraggingLineCenter && AppState.isDraggingLineCenter.lineData) {
            evt.preventDefault();
            const lD = AppState.isDraggingLineCenter.lineData;
            const lEl = lD.element;
            const dx = sPos.x - AppState.dragOffsetX;
            const dy = sPos.y - AppState.dragOffsetY;
            if (lEl.tagName.toLowerCase() === 'path') {
                const m = AppState.singleDragInitialMatrix || extractMatrixTuple(lEl);
                lEl.setAttribute('transform', formatTransformWithTranslation(m, m.e + dx, m.f + dy));
            } else {
                lEl.setAttribute('x1', String(AppState.lineDragStartCoords.x1 + dx));
                lEl.setAttribute('y1', String(AppState.lineDragStartCoords.y1 + dy));
                lEl.setAttribute('x2', String(AppState.lineDragStartCoords.x2 + dx));
                lEl.setAttribute('y2', String(AppState.lineDragStartCoords.y2 + dy));
            }
            updateAllLineHandles(lD);
            updateShapeTextLabelPosition(lD);
            if (AppState.selectedElements.length === 1) updateInspector();
        } else if (AppState.isDragging && (AppState.activeElement || AppState.selectedElements.length > 0)) {
            evt.preventDefault();
            if (AppState.selectedElements.length > 1 && AppState.multiDragInitialPositions.length > 0) {
                const dx = sPos.x - AppState.dragOffsetX;
                const dy = sPos.y - AppState.dragOffsetY;
                AppState.multiDragInitialPositions.forEach((item) => {
                    const el = item.el;
                    if (el.classList.contains('text-shape')) {
                        const nX = item.x + dx;
                        const nY = item.y + dy;
                        el.setAttribute('x', String(nX));
                        el.setAttribute('y', String(nY));
                        Array.from(el.querySelectorAll('tspan')).forEach((ts) => ts.setAttribute('x', String(nX)));
                    } else if (el.classList.contains('shape')) {
                        el.setAttribute(
                            'transform',
                            formatTransformWithTranslation(item.matrix, item.tx + dx, item.ty + dy)
                        );
                        const shapeData = AppState.shapes.find((sh) => sh.element === el);
                        if (shapeData) {
                            updateLineConnections(shapeData.id);
                        }
                    } else if (el.classList.contains('line')) {
                        const lineData = AppState.lines.find((l) => l.id === el.id);
                        if (lineData) {
                            if (item.isPathLine || el.tagName.toLowerCase() === 'path') {
                                el.setAttribute(
                                    'transform',
                                    formatTransformWithTranslation(item.matrix, item.tx + dx, item.ty + dy)
                                );
                            } else {
                                el.setAttribute('x1', String(item.x1 + dx));
                                el.setAttribute('y1', String(item.y1 + dy));
                                el.setAttribute('x2', String(item.x2 + dx));
                                el.setAttribute('y2', String(item.y2 + dy));
                            }
                            updateAllLineHandles(lineData);
                            updateShapeTextLabelPosition(lineData);
                        }
                    }
                });
                updateInspector();
            } else if (AppState.activeElement) {
                if (AppState.activeElement.classList.contains('text-shape')) {
                    const nX = sPos.x - AppState.dragOffsetX;
                    const nY = sPos.y - AppState.dragOffsetY;
                    AppState.activeElement.setAttribute('x', String(nX));
                    AppState.activeElement.setAttribute('y', String(nY));
                    Array.from(AppState.activeElement.querySelectorAll('tspan')).forEach((ts) =>
                        ts.setAttribute('x', String(nX))
                    );
                } else if (AppState.activeElement.classList.contains('shape')) {
                    const sD_drag = AppState.shapes.find((s) => s.element === AppState.activeElement);
                    if (sD_drag) {
                        const nX = sPos.x - AppState.dragOffsetX;
                        const nY = sPos.y - AppState.dragOffsetY;
                        AppState.activeElement.setAttribute(
                            'transform',
                            formatTransformWithTranslation(AppState.singleDragInitialMatrix, nX, nY)
                        );
                        updateLineConnections(sD_drag.id);
                    }
                } else if (
                    AppState.activeElement.classList.contains('line') &&
                    AppState.activeElement.tagName.toLowerCase() === 'path'
                ) {
                    const lineData = AppState.lines.find((l) => l.element === AppState.activeElement);
                    if (lineData) {
                        const nX = sPos.x - AppState.dragOffsetX;
                        const nY = sPos.y - AppState.dragOffsetY;
                        AppState.activeElement.setAttribute(
                            'transform',
                            formatTransformWithTranslation(AppState.singleDragInitialMatrix, nX, nY)
                        );
                        updateAllLineHandles(lineData);
                        updateShapeTextLabelPosition(lineData);
                    }
                }
                if (AppState.selectedElements.length === 1) updateInspector();
            }
        } else if (AppState.isDrawingLine && AppState.tempLine?.element) {
            evt.preventDefault();
            const lEl = AppState.tempLine.element;
            let sToAttach = null;
            let cPt = { x: sPos.x, y: sPos.y, anchorType: null };
            const potentialTargets = Array.from(DOM.svgCanvas.querySelectorAll('.shape:not(.text-shape):not(.group)'));
            for (const pT of potentialTargets) {
                const pTSD = AppState.shapes.find((s) => s.element === pT);
                if (pTSD && pTSD.shapeEl) {
                    const pTGlobalBBox = getGlobalBBox(pTSD.shapeEl, DOM.svgCanvas);
                    if (
                        pTGlobalBBox &&
                        sPos.x >= pTGlobalBBox.x &&
                        sPos.x <= pTGlobalBBox.right &&
                        sPos.y >= pTGlobalBBox.y &&
                        sPos.y <= pTGlobalBBox.bottom
                    ) {
                        sToAttach = pT;
                        break;
                    }
                }
            }
            if (sToAttach) {
                cPt = getClosestPointOnShapeForLine(sToAttach, sPos.x, sPos.y);
            }
            lEl.setAttribute('x2', String(cPt.x));
            lEl.setAttribute('y2', String(cPt.y));
            updateAllLineHandles(AppState.tempLine);
        }
    });

    document.addEventListener('pointerup', (evt) => {
        let actionTakenForSaveState = null;

        if (AppState.isDrawingShape) {
            DOM.tempDrawShapeElement.style.display = 'none';
            const endPos = getSvgCoordinates(evt, DOM.svgCanvas);
            const startX = Math.min(AppState.shapeDrawStartPos.svgX, endPos.x);
            const startY = Math.min(AppState.shapeDrawStartPos.svgY, endPos.y);
            const width = Math.abs(endPos.x - AppState.shapeDrawStartPos.svgX);
            const height = Math.abs(endPos.y - AppState.shapeDrawStartPos.svgY);

            if (width > 5 || height > 5) {
                const newShapeData = createShape(AppState.currentTool, startX, startY, width, height, AppState.currentTool);
                clearSelectionsInternal();
                toggleSelectionInternal(newShapeData.element);
                actionTakenForSaveState = `create ${AppState.currentTool}`;
            }
            AppState.setIsDrawingShape(false);
            setTool('select');
        }

        if (AppState.isMarqueeSelecting) {
            const marqueeStyle = DOM.selectionRectElement.style;
            const marqueeContainerLeft = parseFloat(marqueeStyle.left || 0);
            const marqueeContainerTop = parseFloat(marqueeStyle.top || 0);
            const marqueeContainerWidth = parseFloat(marqueeStyle.width || 0);
            const marqueeContainerHeight = parseFloat(marqueeStyle.height || 0);
            const svgCanvasContainerRect = DOM.svgCanvasContainer.getBoundingClientRect();
            const marqueeScreenX = svgCanvasContainerRect.left + marqueeContainerLeft - DOM.svgCanvasContainer.scrollLeft;
            const marqueeScreenY = svgCanvasContainerRect.top + marqueeContainerTop - DOM.svgCanvasContainer.scrollTop;
            const svgCTM = DOM.svgCanvas.getScreenCTM();
            if (!svgCTM) {
                AppState.setIsMarqueeSelecting(false);
                DOM.selectionRectElement.style.display = 'none';
                return;
            }
            const invSvgCTM = svgCTM.inverse();
            const svgPoint = DOM.svgCanvas.createSVGPoint();
            svgPoint.x = marqueeScreenX;
            svgPoint.y = marqueeScreenY;
            const marqueeSvgTopLeft = svgPoint.matrixTransform(invSvgCTM);
            const marqueeSVGBox = {
                x: marqueeSvgTopLeft.x,
                y: marqueeSvgTopLeft.y,
                width: marqueeContainerWidth / AppState.currentZoom,
                height: marqueeContainerHeight / AppState.currentZoom
            };
            DOM.selectionRectElement.style.display = 'none';
            const intersectedElements = new Set();
            DOM.svgCanvas.querySelectorAll('.shape, .line, .text-shape').forEach((el) => {
                if (el.closest('defs')) return;
                let hits = false;
                if (el.tagName.toLowerCase() === 'line') {
                    hits = lineIntersectsRect(
                        {
                            x1: parseFloat(el.getAttribute('x1') || 0),
                            y1: parseFloat(el.getAttribute('y1') || 0),
                            x2: parseFloat(el.getAttribute('x2') || 0),
                            y2: parseFloat(el.getAttribute('y2') || 0)
                        },
                        marqueeSVGBox
                    );
                } else {
                    const elBBox = getGlobalBBox(el, DOM.svgCanvas);
                    if (elBBox) hits = rectsIntersect(marqueeSVGBox, elBBox);
                }
                if (hits) {
                    const parentGroup = el.closest('g.shape.group');
                    intersectedElements.add(parentGroup || el);
                }
            });
            if (!evt.shiftKey) {
                clearSelectionsInternal();
                intersectedElements.forEach((el) => toggleSelectionInternal(el));
            } else {
                intersectedElements.forEach((el) => {
                    if (!AppState.selectedElements.includes(el)) toggleSelectionInternal(el);
                });
            }
            AppState.setIsMarqueeSelecting(false);
        }

        if (AppState.isDragging) {
            actionTakenForSaveState = 'drag element(s)';
            AppState.setIsDragging(false);
            AppState.setMultiDragInitialPositions([]);
            AppState.setSingleDragInitialMatrix(null);
        }
        if (AppState.isResizing) {
            const sD = AppState.shapes.find((s) => s.element === AppState.activeElement);
            if (sD && sD.type === 'group') {
                updateResizeHandles(sD);
                AppState.setInitialGroupGlobalBBox(null);
                AppState.setInitialGroupTransformMatrix(null);
            }
            actionTakenForSaveState = 'resize element';
            AppState.setIsResizing(false);
            AppState.setResizeHandleType(null);
        }
        if (AppState.isDraggingLineCenter) {
            document.body.style.cursor = 'default';
            AppState.setIsDraggingLineCenter(null);
            AppState.setSingleDragInitialMatrix(null);
            actionTakenForSaveState = 'move line';
        }
        if (AppState.isDraggingLineEnd?.lineData) {
            document.body.classList.remove('dragging-line-end');
            const lD = AppState.isDraggingLineEnd.lineData;
            const sPos = getSvgCoordinates(evt, DOM.svgCanvas);
            let sToAttach = null;
            const potentialTargets = Array.from(DOM.svgCanvas.querySelectorAll('.shape:not(.text-shape):not(.group)'));
            for (const pT of potentialTargets) {
                const pTSD = AppState.shapes.find((s) => s.element === pT);
                if (pTSD && pTSD.shapeEl) {
                    const pTGlobalBBox = getGlobalBBox(pTSD.shapeEl, DOM.svgCanvas);
                    if (
                        pTGlobalBBox &&
                        sPos.x >= pTGlobalBBox.x &&
                        sPos.x <= pTGlobalBBox.right &&
                        sPos.y >= pTGlobalBBox.y &&
                        sPos.y <= pTGlobalBBox.bottom
                    ) {
                        sToAttach = pT;
                        break;
                    }
                }
            }
            const endType = AppState.isDraggingLineEnd.endType;
            const oldConnectedShapeId = endType === 'start' ? lD.startShapeId : lD.endShapeId;
            if (sToAttach) {
                const sDToAttach = AppState.shapes.find((s) => s.element === sToAttach);
                if (sDToAttach) {
                    const closestPtOnShape = getClosestPointOnShapeForLine(sToAttach, sPos.x, sPos.y);
                    if (oldConnectedShapeId && oldConnectedShapeId !== sDToAttach.id) {
                        const oS = AppState.shapes.find((s) => s.id === oldConnectedShapeId);
                        if (oS) oS.connections = oS.connections.filter((c) => !(c.lineId === lD.id && c.end === endType));
                    }
                    if (endType === 'start') {
                        lD.startShapeId = sDToAttach.id;
                        lD.startAnchor = closestPtOnShape.anchorType;
                        lD.element.setAttribute('x1', String(closestPtOnShape.x));
                        lD.element.setAttribute('y1', String(closestPtOnShape.y));
                    } else {
                        lD.endShapeId = sDToAttach.id;
                        lD.endAnchor = closestPtOnShape.anchorType;
                        lD.element.setAttribute('x2', String(closestPtOnShape.x));
                        lD.element.setAttribute('y2', String(closestPtOnShape.y));
                    }
                    sDToAttach.connections = sDToAttach.connections.filter(
                        (c) => !(c.lineId === lD.id && c.end === endType)
                    );
                    sDToAttach.connections.push({ lineId: lD.id, end: endType });
                    updateLineConnections(sDToAttach.id);
                }
            } else {
                if (oldConnectedShapeId) {
                    const oS = AppState.shapes.find((s) => s.id === oldConnectedShapeId);
                    if (oS) oS.connections = oS.connections.filter((c) => !(c.lineId === lD.id && c.end === endType));
                }
                if (endType === 'start') {
                    lD.startShapeId = null;
                    lD.startAnchor = null;
                    lD.element.setAttribute('x1', String(sPos.x));
                    lD.element.setAttribute('y1', String(sPos.y));
                } else {
                    lD.endShapeId = null;
                    lD.endAnchor = null;
                    lD.element.setAttribute('x2', String(sPos.x));
                    lD.element.setAttribute('y2', String(sPos.y));
                }
            }
            updateAllLineHandles(lD);
            AppState.setIsDraggingLineEnd(null);
            actionTakenForSaveState = 'drag line end';
        }

        if (AppState.isDrawingLine && AppState.tempLine?.element) {
            const lEl = AppState.tempLine.element;
            const x1 = parseFloat(lEl.getAttribute('x1') || 0);
            const y1 = parseFloat(lEl.getAttribute('y1') || 0);
            const x2 = parseFloat(lEl.getAttribute('x2') || 0);
            const y2 = parseFloat(lEl.getAttribute('y2') || 0);
            if (Math.hypot(x2 - x1, y2 - y1) > 5) {
                const sPosUp = getSvgCoordinates(evt, DOM.svgCanvas);
                let endShapeToAttach = null;
                const potentialTargets = Array.from(DOM.svgCanvas.querySelectorAll('.shape:not(.text-shape):not(.group)'));
                for (const pT of potentialTargets) {
                    const pTSD = AppState.shapes.find((s) => s.element === pT);
                    if (pTSD && pTSD.shapeEl) {
                        const pTGlobalBBox = getGlobalBBox(pTSD.shapeEl, DOM.svgCanvas);
                        if (
                            pTGlobalBBox &&
                            sPosUp.x >= pTGlobalBBox.x &&
                            sPosUp.x <= pTGlobalBBox.right &&
                            sPosUp.y >= pTGlobalBBox.y &&
                            sPosUp.y <= pTGlobalBBox.bottom
                        ) {
                            endShapeToAttach = pT;
                            break;
                        }
                    }
                }
                if (endShapeToAttach) {
                    const endPt = getClosestPointOnShapeForLine(endShapeToAttach, sPosUp.x, sPosUp.y);
                    const endShapeData = AppState.shapes.find((s) => s.element === endShapeToAttach);
                    if (endShapeData) {
                        AppState.tempLine.endShapeId = endShapeData.id;
                        AppState.tempLine.endAnchor = endPt.anchorType;
                        if (!endShapeData.connections.find((c) => c.lineId === AppState.tempLine.id && c.end === 'end')) {
                            endShapeData.connections.push({ lineId: AppState.tempLine.id, end: 'end' });
                        }
                        lEl.setAttribute('x2', String(endPt.x));
                        lEl.setAttribute('y2', String(endPt.y));
                        updateLineConnections(endShapeData.id);
                    }
                }
                if (AppState.tempLine.startShapeId) {
                    const startShapeData = AppState.shapes.find((s) => s.id === AppState.tempLine.startShapeId);
                    if (
                        startShapeData &&
                        !startShapeData.connections.find((c) => c.lineId === AppState.tempLine.id && c.end === 'start')
                    ) {
                        startShapeData.connections.push({ lineId: AppState.tempLine.id, end: 'start' });
                        updateLineConnections(startShapeData.id);
                    }
                }
                clearSelectionsInternal();
                toggleSelectionInternal(lEl);
                updateAllLineHandles(AppState.tempLine);
                actionTakenForSaveState = 'create line';
            } else {
                const handleParent = lEl.parentNode || DOM.svgCanvas;
                handleParent
                    ?.querySelectorAll(
                        `.line-handle[data-parent-id="${AppState.tempLine.id}"], .line-center-handle[data-parent-id="${AppState.tempLine.id}"]`
                    )
                    .forEach((h) => h.remove());
                lEl.remove();
                if (AppState.tempLine.textEl) AppState.tempLine.textEl.remove();
                const idx = AppState.lines.indexOf(AppState.tempLine);
                if (idx > -1) AppState.lines.splice(idx, 1);
            }
            AppState.setIsDrawingLine(false);
            AppState.setTempLine(null);
            setTool('select');
        }

        if (AppState.isResizingInspector) {
            AppState.setIsResizingInspector(false);
            document.body.style.cursor = 'default';
        }
        if (actionTakenForSaveState) saveState(actionTakenForSaveState);
        AppState.setActiveElementState(null);
    });

    DOM.svgCanvas.addEventListener('dblclick', (evt) => {
        const target = evt.target;
        const sPos = getSvgCoordinates(evt, DOM.svgCanvas);
        let elementToEdit = null;
        let svgElementForBBox = null;
        const shapeOrLineOrText = target.closest('.shape, .line, .text-shape, .svg-text-label');

        if (shapeOrLineOrText) {
            if (shapeOrLineOrText.classList.contains('text-shape')) {
                elementToEdit = AppState.shapes.find((s) => s.element === shapeOrLineOrText && s.type === 'textShape');
                if (elementToEdit) svgElementForBBox = elementToEdit.element;
            } else if (shapeOrLineOrText.classList.contains('svg-text-label')) {
                const parentEl = shapeOrLineOrText.closest('.shape, .line');
                if (parentEl) {
                    elementToEdit =
                        AppState.shapes.find((s) => s.element === parentEl) ||
                        AppState.lines.find((l) => l.element === parentEl);
                    if (elementToEdit) {
                        svgElementForBBox =
                            elementToEdit.type === 'line' || elementToEdit.element?.classList.contains('line')
                                ? elementToEdit.element
                                : elementToEdit.shapeEl || elementToEdit.element;
                        if (elementToEdit.type === 'group' && !elementToEdit.textEl) {
                            elementToEdit.textEl = createTextLabel('', 0, 0);
                            elementToEdit.element.appendChild(elementToEdit.textEl);
                        }
                    }
                }
            } else if (shapeOrLineOrText.classList.contains('shape') || shapeOrLineOrText.classList.contains('line')) {
                elementToEdit =
                    AppState.shapes.find((s) => s.element === shapeOrLineOrText) ||
                    AppState.lines.find((l) => l.element === shapeOrLineOrText);
                if (elementToEdit) {
                    const isLine = elementToEdit.type === 'line' || elementToEdit.element?.classList.contains('line');
                    svgElementForBBox = isLine ? elementToEdit.element : elementToEdit.shapeEl || elementToEdit.element;
                    if (!elementToEdit.textEl) {
                        const newText = elementToEdit.type === 'group' ? 'Group Text' : 'Label';
                        const geom = isLine ? getLineGeometryPoints(elementToEdit.element) : null;
                        const textX = geom ? geom.mid.x : 0;
                        const textY = geom ? geom.mid.y - 5 : 0;
                        elementToEdit.textEl = createTextLabel(newText, textX, textY, isLine ? elementToEdit.id : null);
                        if (!isLine) elementToEdit.element.appendChild(elementToEdit.textEl);
                        else (elementToEdit.element.parentNode || DOM.svgCanvas).appendChild(elementToEdit.textEl);
                        elementToEdit.textContent = newText;
                    }
                }
            }
        }
        if (elementToEdit && svgElementForBBox) {
            showTextEditor(elementToEdit, svgElementForBBox);
        } else if (AppState.currentTool !== 'text' && (target === DOM.svgCanvas || target === DOM.svgCanvasContainer)) {
            const newTextData = createTextShape(sPos.x, sPos.y, 'New Text');
            clearSelectionsInternal();
            toggleSelectionInternal(newTextData.element);
            showTextEditor(newTextData, newTextData.element);
            saveState('create text on dblclick');
        }
    });

    const closeParentDropdown = (buttonEl) => {
        const parentDropdownContent = buttonEl?.closest('.dropdown-content');
        if (parentDropdownContent) parentDropdownContent.style.display = 'none';
    };

    const activateTool = (name) => {
        setTool(name);
        updateTextControlsForSelected();
    };

    DOM.selectToolBtn?.addEventListener('click', () => activateTool('select'));
    DOM.textToolBtn?.addEventListener('click', () => activateTool('text'));
    DOM.rectToolBtn?.addEventListener('click', () => activateTool('rect'));
    DOM.circleToolBtn?.addEventListener('click', () => activateTool('circle'));
    DOM.ovalToolBtn?.addEventListener('click', () => activateTool('ellipse'));
    DOM.lineToolBtn?.addEventListener('click', () => activateTool('line'));

    DOM.joinToolBtn?.addEventListener('click', () => {
        const selectedLines = AppState.selectedElements.filter((el) => el.classList.contains('line'));
        const selectedShapes = AppState.selectedElements.filter(
            (el) => el.classList.contains('shape') && !el.classList.contains('text-shape') && !el.classList.contains('group')
        );
        if (selectedLines.length === 1 && selectedShapes.length === 1) {
            const lineEl = selectedLines[0];
            const shapeEl = selectedShapes[0];
            const lineData = AppState.lines.find((l) => l.element === lineEl);
            const shapeData = AppState.shapes.find((s) => s.element === shapeEl);
            if (lineData && shapeData && shapeData.shapeEl) {
                const x1 = parseFloat(lineEl.getAttribute('x1') || 0);
                const y1 = parseFloat(lineEl.getAttribute('y1') || 0);
                const x2 = parseFloat(lineEl.getAttribute('x2') || 0);
                const y2 = parseFloat(lineEl.getAttribute('y2') || 0);
                const shapeVisualBBox = getGlobalBBox(shapeData.shapeEl, DOM.svgCanvas);
                if (shapeVisualBBox) {
                    const shapeCenterX = shapeVisualBBox.x + shapeVisualBBox.width / 2;
                    const shapeCenterY = shapeVisualBBox.y + shapeVisualBBox.height / 2;
                    const distStart = Math.hypot(x1 - shapeCenterX, y1 - shapeCenterY);
                    const distEnd = Math.hypot(x2 - shapeCenterX, y2 - shapeCenterY);
                    let endToConnect;
                    if (distStart <= distEnd) {
                        if (!lineData.startShapeId || lineData.endShapeId === shapeData.id) endToConnect = 'start';
                        else if (!lineData.endShapeId) endToConnect = 'end';
                        else endToConnect = 'start';
                    } else {
                        if (!lineData.endShapeId || lineData.startShapeId === shapeData.id) endToConnect = 'end';
                        else if (!lineData.startShapeId) endToConnect = 'start';
                        else endToConnect = 'end';
                    }
                    const existingConnectionShapeId =
                        endToConnect === 'start' ? lineData.startShapeId : lineData.endShapeId;
                    const otherEndShapeId = endToConnect === 'start' ? lineData.endShapeId : lineData.startShapeId;
                    if (otherEndShapeId === shapeData.id) {
                        showConfirmationModal(
                            DOM.modalMessage,
                            DOM.confirmationModal,
                            AppState.currentModalActionObject,
                            'Cannot connect both ends of a line to the same shape.',
                            () => DOM.confirmationModal.classList.add('hidden')
                        );
                        DOM.modalConfirmBtn.textContent = 'OK';
                        DOM.modalCancelBtn.classList.add('hidden');
                        return;
                    }
                    if (existingConnectionShapeId && existingConnectionShapeId !== shapeData.id) {
                        const oldShapeData = AppState.shapes.find((s) => s.id === existingConnectionShapeId);
                        if (oldShapeData) {
                            oldShapeData.connections = oldShapeData.connections.filter(
                                (c) => !(c.lineId === lineData.id && c.end === endToConnect)
                            );
                        }
                    }
                    const lineEndX = endToConnect === 'start' ? x1 : x2;
                    const lineEndY = endToConnect === 'start' ? y1 : y2;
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
                    shapeData.connections = shapeData.connections.filter(
                        (c) => !(c.lineId === lineData.id && c.end === endToConnect)
                    );
                    shapeData.connections.push({ lineId: lineData.id, end: endToConnect });
                    updateAllLineHandles(lineData);
                    updateShapeTextLabelPosition(lineData);
                    saveState('join line to shape');
                }
            }
        } else {
            showConfirmationModal(
                DOM.modalMessage,
                DOM.confirmationModal,
                AppState.currentModalActionObject,
                'Please select one line and one shape (not a group or text shape) to join.',
                () => DOM.confirmationModal.classList.add('hidden')
            );
            DOM.modalConfirmBtn.textContent = 'OK';
            DOM.modalCancelBtn.classList.add('hidden');
        }
        activateTool('select');
        closeParentDropdown(DOM.joinToolBtn);
    });

    DOM.unjoinToolBtn?.addEventListener('click', () => {
        let unjoinedSomething = false;
        [...AppState.selectedElements].forEach((sel) => {
            if (sel.classList.contains('line')) {
                const lineData = AppState.lines.find((l) => l.element === sel);
                if (lineData) {
                    if (lineData.startShapeId) {
                        const shape = AppState.shapes.find((s) => s.id === lineData.startShapeId);
                        if (shape) shape.connections = shape.connections.filter((c) => !(c.lineId === lineData.id && c.end === 'start'));
                        lineData.startShapeId = null;
                        lineData.startAnchor = null;
                        unjoinedSomething = true;
                    }
                    if (lineData.endShapeId) {
                        const shape = AppState.shapes.find((s) => s.id === lineData.endShapeId);
                        if (shape) shape.connections = shape.connections.filter((c) => !(c.lineId === lineData.id && c.end === 'end'));
                        lineData.endShapeId = null;
                        lineData.endAnchor = null;
                        unjoinedSomething = true;
                    }
                    if (unjoinedSomething) updateAllLineHandles(lineData);
                }
            } else if (sel.classList.contains('shape') && !sel.classList.contains('group') && !sel.classList.contains('text-shape')) {
                const shapeData = AppState.shapes.find((s) => s.element === sel);
                if (shapeData && shapeData.connections.length > 0) {
                    [...shapeData.connections].forEach((conn) => {
                        const lineData = AppState.lines.find((l) => l.id === conn.lineId);
                        if (lineData) {
                            if (conn.end === 'start' && lineData.startShapeId === shapeData.id) {
                                lineData.startShapeId = null;
                                lineData.startAnchor = null;
                                unjoinedSomething = true;
                            } else if (conn.end === 'end' && lineData.endShapeId === shapeData.id) {
                                lineData.endShapeId = null;
                                lineData.endAnchor = null;
                                unjoinedSomething = true;
                            }
                            updateAllLineHandles(lineData);
                        }
                    });
                    shapeData.connections = [];
                }
            }
        });
        if (unjoinedSomething) {
            saveState('unjoin elements');
        } else {
            showConfirmationModal(
                DOM.modalMessage,
                DOM.confirmationModal,
                AppState.currentModalActionObject,
                'Select a connected line or shape to unjoin.',
                () => DOM.confirmationModal.classList.add('hidden')
            );
            DOM.modalConfirmBtn.textContent = 'OK';
            DOM.modalCancelBtn.classList.add('hidden');
        }
        activateTool('select');
        closeParentDropdown(DOM.unjoinToolBtn);
    });

    DOM.lineColorCtrl?.addEventListener('input', (e) => {
        AppState.setNextStyle('lineColor', e.target.value);
        AppState.selectedElements.forEach((sel) => {
            if (sel.classList.contains('line')) {
                sel.setAttribute('stroke', e.target.value);
            } else if (sel.classList.contains('shape') && !sel.classList.contains('text-shape')) {
                const sVis = sel.querySelector('rect,circle,ellipse,path');
                if (sVis) sVis.setAttribute('stroke', e.target.value);
                else if (sel.classList.contains('group')) {
                    const groupData = AppState.shapes.find((s) => s.element === sel);
                    groupData?.children.forEach((childId) => {
                        const childEl = document.getElementById(childId);
                        if (childEl?.classList.contains('shape') && !childEl.classList.contains('text-shape')) {
                            const childVis = childEl.querySelector('rect,circle,ellipse,path');
                            if (childVis) childVis.setAttribute('stroke', e.target.value);
                        } else if (childEl?.classList.contains('line')) {
                            childEl.setAttribute('stroke', e.target.value);
                        }
                    });
                }
            }
        });
        if (AppState.selectedElements.length > 0) saveState('change line color');
    });

    DOM.fillColorCtrl?.addEventListener('input', (e) => {
        AppState.setNextStyle('fillColor', e.target.value);
        AppState.selectedElements.forEach((sel) => {
            if (sel.classList.contains('shape') && !sel.classList.contains('text-shape')) {
                const sVis = sel.querySelector('rect,circle,ellipse,path');
                if (sVis) sVis.setAttribute('fill', e.target.value);
                else if (sel.classList.contains('group')) {
                    const groupData = AppState.shapes.find((s) => s.element === sel);
                    groupData?.children.forEach((childId) => {
                        const childEl = document.getElementById(childId);
                        if (childEl?.classList.contains('shape') && !childEl.classList.contains('text-shape')) {
                            const childVis = childEl.querySelector('rect,circle,ellipse,path');
                            if (childVis) childVis.setAttribute('fill', e.target.value);
                        }
                    });
                }
            }
        });
        if (AppState.selectedElements.length > 0) saveState('change fill color');
    });

    DOM.lineStyleCtrl?.addEventListener('change', (e) => {
        AppState.setNextStyle('lineStyle', e.target.value);
        AppState.selectedElements.forEach((sel) => {
            if (sel.classList.contains('line')) applyLineStyle(sel, e.target.value);
        });
        if (AppState.selectedElements.length > 0) saveState('change line style');
    });

    DOM.arrowStyleCtrl?.addEventListener('change', (e) => {
        AppState.setNextStyle('arrowStyle', e.target.value);
        AppState.selectedElements.forEach((sel) => {
            if (sel.classList.contains('line')) applyArrowStyle(sel, e.target.value);
        });
        if (AppState.selectedElements.length > 0) saveState('change arrow style');
    });

    DOM.textEditorSave?.addEventListener('click', saveTextEditInternal);
    DOM.textInputOverlayCloseBtn?.addEventListener('click', hideTextEditorInternal);
    if (DOM.textEditorInput) {
        DOM.textEditorInput.addEventListener('keydown', (e) => {
            if (e.key === 'Escape') hideTextEditorInternal();
        });
        DOM.textEditorInput.addEventListener('blur', (e) => {
            if (
                !DOM.textInputOverlay.classList.contains('hidden') &&
                !e.relatedTarget?.closest('#textInputOverlay')
            ) {
                saveTextEditInternal();
            }
        });
    }

    DOM.fontFamilyInput?.addEventListener('change', (e) => {
        AppState.setNextStyle('fontFamily', e.target.value);
        applyTextStyles({ fontFamily: e.target.value });
    });
    DOM.fontSizeInput?.addEventListener('change', (e) => {
        const val = parseInt(e.target.value, 10) || 12;
        AppState.setNextStyle('fontSize', val);
        applyTextStyles({ fontSize: val + 'px' });
    });
    DOM.fontBoldBtn?.addEventListener('click', () => {
        const isBold = !DOM.fontBoldBtn.classList.contains('bg-blue-200');
        DOM.fontBoldBtn.classList.toggle('bg-blue-200', isBold);
        AppState.setNextStyle('fontBold', isBold);
        applyTextStyles({ fontWeight: isBold ? 'bold' : 'normal' });
    });
    DOM.fontItalicBtn?.addEventListener('click', () => {
        const isItalic = !DOM.fontItalicBtn.classList.contains('bg-blue-200');
        DOM.fontItalicBtn.classList.toggle('bg-blue-200', isItalic);
        AppState.setNextStyle('fontItalic', isItalic);
        applyTextStyles({ fontStyle: isItalic ? 'italic' : 'normal' });
    });
    DOM.fontColorInput?.addEventListener('input', (e) => {
        AppState.setNextStyle('fontColor', e.target.value);
        applyTextStyles({ fill: e.target.value });
    });

    DOM.zoomSlider?.addEventListener('input', (e) => {
        const newZoom = parseFloat(e.target.value);
        AppState.setCurrentZoom(newZoom);
        DOM.svgCanvas.style.transform = `scale(${newZoom})`;
        DOM.zoomValueDisplay.textContent = `${Math.round(newZoom * 100)}%`;
    });

    DOM.toggleTextVisibilityCheckbox?.addEventListener('change', (e) => {
        const hide = e.target.checked;
        DOM.svgCanvas.querySelectorAll('.svg-text-label').forEach((txtEl) => {
            txtEl.classList.toggle('hidden-text', hide);
        });
    });

    DOM.bringForwardBtn?.addEventListener('click', () => {
        AppState.selectedElements.forEach((el) => {
            if (el.parentNode) el.parentNode.appendChild(el);
        });
        saveState('bring forward');
        closeParentDropdown(DOM.bringForwardBtn);
    });

    DOM.sendBackwardBtn?.addEventListener('click', () => {
        AppState.selectedElements
            .slice()
            .reverse()
            .forEach((el) => {
                if (el.parentNode) {
                    const defs = el.parentNode.querySelector('defs');
                    const firstChildNotDefs = defs ? defs.nextSibling : el.parentNode.firstChild;
                    el.parentNode.insertBefore(el, firstChildNotDefs);
                }
            });
        saveState('send backward');
        closeParentDropdown(DOM.sendBackwardBtn);
    });

    DOM.clearCanvasBtn?.addEventListener('click', () => {
        showConfirmationModal(
            DOM.modalMessage,
            DOM.confirmationModal,
            AppState.currentModalActionObject,
            'Clear the entire canvas? This removes all shapes and lines.',
            () => {
                clearCanvasAndStateInternal(true);
                DOM.confirmationModal.classList.add('hidden');
                DOM.modalConfirmBtn.textContent = 'Confirm';
                DOM.modalCancelBtn.classList.remove('hidden');
            }
        );
    });

    DOM.duplicateBtn?.addEventListener('click', () => {
        duplicateSelectedElements();
        closeParentDropdown(DOM.duplicateBtn);
    });
    DOM.copyBtn?.addEventListener('click', () => {
        copySelectedElements();
        closeParentDropdown(DOM.copyBtn);
    });
    DOM.pasteBtn?.addEventListener('click', () => {
        pasteClipboardElements();
        closeParentDropdown(DOM.pasteBtn);
    });

    DOM.deleteBtn?.addEventListener('click', () => {
        if (AppState.selectedElements.length > 0) {
            showConfirmationModal(
                DOM.modalMessage,
                DOM.confirmationModal,
                AppState.currentModalActionObject,
                `Delete ${AppState.selectedElements.length} element(s)? This action also removes connected lines for shapes and children of groups.`,
                () => {
                    [...AppState.selectedElements].forEach((el) => {
                        removeElementDataInternal(el);
                        el.remove();
                    });
                    AppState.setSelectedElementsState([]);
                    updateInspector();
                    saveState('delete elements');
                    DOM.confirmationModal.classList.add('hidden');
                    DOM.modalConfirmBtn.textContent = 'Confirm';
                    DOM.modalCancelBtn.classList.remove('hidden');
                }
            );
        }
    });

    document.addEventListener('keydown', (e) => {
        const activeTag = document.activeElement?.tagName?.toLowerCase();
        if (
            !DOM.textInputOverlay.classList.contains('hidden') ||
            document.activeElement === DOM.svgCodeEditor ||
            activeTag === 'input' ||
            activeTag === 'textarea' ||
            activeTag === 'select'
        ) {
            return;
        }

        const key = e.key.toLowerCase();
        const mod = e.ctrlKey || e.metaKey;

        if (e.key === 'Delete' || e.key === 'Backspace') {
            e.preventDefault();
            if (DOM.deleteBtn && !DOM.deleteBtn.disabled) DOM.deleteBtn.click();
        } else if (mod && key === 'z' && !e.shiftKey) {
            e.preventDefault();
            if (DOM.undoBtn && !DOM.undoBtn.disabled) DOM.undoBtn.click();
        } else if ((mod && key === 'y') || (mod && e.shiftKey && key === 'z')) {
            e.preventDefault();
            if (DOM.redoBtn && !DOM.redoBtn.disabled) DOM.redoBtn.click();
        } else if (mod && key === 'g' && !e.shiftKey) {
            e.preventDefault();
            DOM.groupElementsBtn?.click();
        } else if (mod && e.shiftKey && key === 'g') {
            e.preventDefault();
            DOM.ungroupElementsBtn?.click();
        } else if (mod && key === 'd') {
            e.preventDefault();
            duplicateSelectedElements();
        } else if (mod && key === 'c') {
            if (AppState.selectedElements.length > 0) {
                e.preventDefault();
                copySelectedElements();
            }
        } else if (mod && key === 'v') {
            if (clipboardSnapshot && clipboardSnapshot.length > 0) {
                e.preventDefault();
                pasteClipboardElements();
            }
        } else if (!mod && !e.altKey) {
            if (key === 'v') { e.preventDefault(); DOM.selectToolBtn?.click(); }
            else if (key === 't') { e.preventDefault(); DOM.textToolBtn?.click(); }
            else if (key === 'r') { e.preventDefault(); DOM.rectToolBtn?.click(); }
            else if (key === 'c') { e.preventDefault(); DOM.circleToolBtn?.click(); }
            else if (key === 'e') { e.preventDefault(); DOM.ovalToolBtn?.click(); }
            else if (key === 'l') { e.preventDefault(); DOM.lineToolBtn?.click(); }
            else if (key === 'j') { e.preventDefault(); DOM.joinToolBtn?.click(); }
            else if (key === 'u') { e.preventDefault(); DOM.unjoinToolBtn?.click(); }
            else if (e.key === 'Escape') {
                hideTextEditorInternal();
                clearSelectionsInternal();
            }
        }
    });

    DOM.undoBtn?.addEventListener('click', () => {
        undo();
        closeParentDropdown(DOM.undoBtn);
    });
    DOM.redoBtn?.addEventListener('click', () => {
        redo();
        closeParentDropdown(DOM.redoBtn);
    });

    DOM.modalConfirmBtn?.addEventListener('click', () => {
        if (AppState.currentModalActionObject.action) AppState.currentModalActionObject.action();
        DOM.confirmationModal.classList.add('hidden');
        DOM.modalConfirmBtn.textContent = 'Confirm';
        DOM.modalCancelBtn.classList.remove('hidden');
        AppState.currentModalActionObject.action = null;
    });

    DOM.modalCancelBtn?.addEventListener('click', () => {
        DOM.confirmationModal.classList.add('hidden');
        DOM.modalConfirmBtn.textContent = 'Confirm';
        DOM.modalCancelBtn.classList.remove('hidden');
        AppState.currentModalActionObject.action = null;
    });

    DOM.applySvgChangesBtn?.addEventListener('click', () => {
        if (AppState.selectedElements.length !== 1) return;
        const selectedOriginalElement = AppState.selectedElements[0];
        const newSvgString = DOM.svgCodeEditor.value.trim();
        try {
            const parser = new DOMParser();
            const newDoc = parser.parseFromString(newSvgString, 'image/svg+xml');
            let newElementFromSVG = newDoc.documentElement;
            if (newDoc.getElementsByTagName('parsererror').length > 0 || !newElementFromSVG) {
                throw new Error(
                    'Invalid SVG markup: ' + (newDoc.getElementsByTagName('parsererror')[0]?.textContent || 'Unknown')
                );
            }
            if (
                newElementFromSVG.tagName.toLowerCase() === 'svg' &&
                selectedOriginalElement.tagName.toLowerCase() !== 'svg'
            ) {
                const firstChild = Array.from(newElementFromSVG.childNodes).find(
                    (n) => n.nodeType === 1 && !['defs', 'title', 'desc'].includes(n.tagName.toLowerCase())
                );
                if (!firstChild) throw new Error('SVG wrapper contained no inner element.');
                newElementFromSVG = firstChild;
            }
            newElementFromSVG.id = selectedOriginalElement.id;
            selectedOriginalElement.classList.forEach((cls) => {
                if (!newElementFromSVG.classList.contains(cls)) newElementFromSVG.classList.add(cls);
            });
            if (
                (newElementFromSVG.classList.contains('shape') || newElementFromSVG.classList.contains('text-shape')) &&
                !newElementFromSVG.classList.contains('draggable')
            ) {
                newElementFromSVG.classList.add('draggable');
            }
            selectedOriginalElement.parentNode.replaceChild(newElementFromSVG, selectedOriginalElement);
            removeElementDataInternal(selectedOriginalElement);

            if (newElementFromSVG.classList.contains('line')) {
                const lineLabel = DOM.svgCanvas.querySelector(
                    `text.svg-text-label[data-line-id="${newElementFromSVG.id}"]`
                );
                addLineData(newElementFromSVG, lineLabel ? lineLabel.textContent : '');
            } else if (newElementFromSVG.classList.contains('text-shape')) {
                addShapeData(newElementFromSVG, null, 'textShape', newElementFromSVG.textContent);
            } else if (newElementFromSVG.classList.contains('shape')) {
                const visualEl = newElementFromSVG.querySelector('rect, circle, ellipse, path');
                const type = newElementFromSVG.classList.contains('group')
                    ? 'group'
                    : visualEl?.tagName.toLowerCase() || 'rect';
                const newElementData = addShapeData(
                    newElementFromSVG,
                    visualEl,
                    type,
                    newElementFromSVG.querySelector('text.svg-text-label')?.textContent || ''
                );
                if (type === 'group') {
                    newElementData.children = Array.from(newElementFromSVG.children)
                        .map((childNode) => childNode.id)
                        .filter((id) => {
                            const child = id ? document.getElementById(id) : null;
                            return (
                                child &&
                                (child.classList.contains('shape') ||
                                    child.classList.contains('line') ||
                                    child.classList.contains('text-shape'))
                            );
                        });
                }
            }
            AppState.setSelectedElementsState([newElementFromSVG]);
            updateInspector();
            updateTextControlsForSelected();
            saveState('apply SVG changes from editor');
        } catch (err) {
            console.error('Error applying SVG changes:', err);
            showConfirmationModal(
                DOM.modalMessage,
                DOM.confirmationModal,
                AppState.currentModalActionObject,
                `Error applying SVG: ${err.message}. Reverting editor.`,
                () => {
                    DOM.confirmationModal.classList.add('hidden');
                    DOM.modalConfirmBtn.textContent = 'Confirm';
                    DOM.modalCancelBtn.classList.remove('hidden');
                    updateInspector();
                }
            );
            DOM.modalConfirmBtn.textContent = 'OK';
            DOM.modalCancelBtn.classList.add('hidden');
        }
    });

    DOM.inspectorResizeHandle?.addEventListener('pointerdown', (e) => {
        AppState.setIsResizingInspector(true);
        AppState.setInspectorResizeStartY(e.clientY);
        AppState.setInspectorStartHeight(DOM.svgInspectorPane.offsetHeight);
        document.body.style.cursor = 'ns-resize';
    });
    document.addEventListener('pointermove', (e) => {
        if (!AppState.isResizingInspector) return;
        const dy = e.clientY - AppState.inspectorResizeStartY;
        const newHeight = Math.max(80, Math.min(AppState.inspectorStartHeight - dy, window.innerHeight * 0.7));
        DOM.svgInspectorPane.style.height = newHeight + 'px';
    });

    DOM.diagramExamplesSelect?.addEventListener('change', (e) => {
        if (e.target.value) loadDiagramExample(e.target.value);
    });

    DOM.importSVGFileBtn?.addEventListener('change', function (evt) {
        const file = evt.target.files[0];
        if (file) {
            const reader = new FileReader();
            reader.onload = (e_reader) => {
                importExport.importSVG(e_reader.target.result, mainSetupExportsForImporter);
            };
            reader.readAsText(file);
            evt.target.value = '';
        }
    });

    DOM.importJSONFileBtn?.addEventListener('change', function (evt) {
        const file = evt.target.files[0];
        if (file) {
            const reader = new FileReader();
            reader.onload = (e_reader) => {
                try {
                    const importedData = JSON.parse(e_reader.target.result);
                    importExport.importJSON(importedData, mainSetupExportsForImporter);
                } catch (err) {
                    console.error('Error parsing JSON file:', err);
                }
            };
            reader.readAsText(file);
            evt.target.value = '';
        }
    });

    DOM.exportSVGBtn?.addEventListener('click', () => {
        importExport.exportSVG(DOM.svgCanvas, AppState.SVG_NAMESPACE, formatSVG);
    });

    DOM.exportPNGBtn?.addEventListener('click', () => {
        importExport.exportPNG(DOM.svgCanvas, AppState.SVG_NAMESPACE, formatSVG);
    });

    DOM.exportJSONBtn?.addEventListener('click', () => {
        importExport.exportJSON(AppState, DOM.svgCanvas.getAttribute('width'), DOM.svgCanvas.getAttribute('height'));
    });

    DOM.groupElementsBtn?.addEventListener('click', () => {
        groupSelectedElements();
        closeParentDropdown(DOM.groupElementsBtn);
    });
    DOM.ungroupElementsBtn?.addEventListener('click', () => {
        ungroupSelectedElements();
        closeParentDropdown(DOM.ungroupElementsBtn);
    });
    DOM.alignLeftBtn?.addEventListener('click', () => { alignElements('left'); closeParentDropdown(DOM.alignLeftBtn); });
    DOM.alignCenterHorizontalBtn?.addEventListener('click', () => { alignElements('center'); closeParentDropdown(DOM.alignCenterHorizontalBtn); });
    DOM.alignRightBtn?.addEventListener('click', () => { alignElements('right'); closeParentDropdown(DOM.alignRightBtn); });
    DOM.alignTopBtn?.addEventListener('click', () => { alignElements('top'); closeParentDropdown(DOM.alignTopBtn); });
    DOM.alignMiddleVerticalBtn?.addEventListener('click', () => { alignElements('middle'); closeParentDropdown(DOM.alignMiddleVerticalBtn); });
    DOM.alignBottomBtn?.addEventListener('click', () => { alignElements('bottom'); closeParentDropdown(DOM.alignBottomBtn); });
    DOM.distributeHorizontalBtn?.addEventListener('click', () => { distributeElements('horizontal'); closeParentDropdown(DOM.distributeHorizontalBtn); });
    DOM.distributeVerticalBtn?.addEventListener('click', () => { distributeElements('vertical'); closeParentDropdown(DOM.distributeVerticalBtn); });
    DOM.alignInCircleBtn?.addEventListener('click', () => { alignElements('circle'); closeParentDropdown(DOM.alignInCircleBtn); });

    activateTool('select');
    let restoredFromAutosave = false;
    try {
        const rawDraft = window.localStorage.getItem(AUTOSAVE_KEY);
        if (rawDraft) {
            const parsedDraft = JSON.parse(rawDraft);
            if (
                parsedDraft &&
                ((Array.isArray(parsedDraft.shapes) && parsedDraft.shapes.length > 0) ||
                    (Array.isArray(parsedDraft.lines) && parsedDraft.lines.length > 0))
            ) {
                historyManager.clear();
                restoredFromAutosave = importExport.importJSON(parsedDraft, mainSetupExportsForImporter);
                if (restoredFromAutosave) {
                    setAutosaveIndicator('Draft restored');
                }
            }
        }
    } catch {
        // Ignore corrupt or inaccessible localStorage
        restoredFromAutosave = false;
    }

    if (!restoredFromAutosave) {
        try {
            initializeElementsFromSVG();
        } catch (error) {
            console.error('FATAL: Error during initial diagram loading in DOMContentLoaded:', error);
        }
    }

    registerOnSaveCallback((actionDescription) => {
        if (actionDescription === 'initial canvas load') return;
        saveAutosaveDraft();
    });

    updateInspector();
    updateTextControlsForSelected();
    updateHistoryButtons();

    // Expose a clean runtime API for diagnostics and automated testing
    window.bernioApp = {
        getState: () => ({
            tool: AppState.currentTool,
            zoom: AppState.currentZoom,
            shapeCount: AppState.shapes.length,
            lineCount: AppState.lines.length,
            selectedIds: AppState.selectedElements.map((el) => el.id),
            historyLength: AppState.historyStack.length,
            redoLength: AppState.redoStack.length,
            shapes: AppState.shapes.map((s) => ({
                id: s.id,
                type: s.type,
                textContent: s.textContent,
                connectionCount: s.connections.length,
                children: s.children ? [...s.children] : undefined
            })),
            lines: AppState.lines.map((l) => ({
                id: l.id,
                startShapeId: l.startShapeId,
                endShapeId: l.endShapeId,
                startAnchor: l.startAnchor,
                endAnchor: l.endAnchor,
                textContent: l.textContent
            }))
        }),
        setTool: activateTool,
        createShape: (type, x, y, w, h, text) => {
            const s = createShape(type, x, y, w, h, text);
            saveState(`create ${type}`);
            return s?.id || null;
        },
        createTextShape: (x, y, text) => {
            const t = createTextShape(x, y, text);
            saveState('create text');
            return t?.id || null;
        },
        selectById: (id, additive = false) => {
            if (!additive) clearSelectionsInternal();
            const el = document.getElementById(id);
            if (el) toggleSelectionInternal(el);
            return Boolean(el);
        },
        clearSelections: clearSelectionsInternal,
        loadExample: loadDiagramExample,
        undo,
        redo,
        alignElements,
        distributeElements,
        groupSelectedElements,
        ungroupSelectedElements,
        duplicateSelected: duplicateSelectedElements,
        copySelected: copySelectedElements,
        pasteClipboard: pasteClipboardElements,
        clearCanvas: () => clearCanvasAndStateInternal(true),
        exportPNG: () => importExport.exportPNG(DOM.svgCanvas, AppState.SVG_NAMESPACE, formatSVG),
        exportJSONData: () =>
            importExport.buildExportJSONData(
                AppState,
                DOM.svgCanvas.getAttribute('width'),
                DOM.svgCanvas.getAttribute('height')
            ),
        importJSONData: (data) => importExport.importJSON(data, mainSetupExportsForImporter),
        exportSVGString: () => importExport.buildExportSVG(DOM.svgCanvas, AppState.SVG_NAMESPACE, formatSVG),
        importSVGString: (svg) => importExport.importSVG(svg, mainSetupExportsForImporter)
    };
});
