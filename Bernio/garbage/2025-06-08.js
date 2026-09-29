// main-setup.js
import * as AppState from './state.js';
import * as DOM from './dom.js';
import { generateId, getSvgCoordinates, getContainerCoordinates, rectsIntersect, formatSVG, showConfirmationModal, getGlobalBBox, rgbToHex, lineIntersectsRect } from './utils.js';
import { saveState, restoreState, undo, redo, updateUndoRedoButtons as updateHistoryButtons } from './history.js';
import { setTool } from './tools.js';
import {
    createShape, createTextShape, addShapeData,
    addConnectionPoints, updateConnectionPoints, addResizeHandles, updateResizeHandles,
    updateTextLabelPosition as updateShapeTextLabelPosition,
    groupSelectedElements, ungroupSelectedElements, alignElements, distributeElements,
    createTextLabel, getGlobalBBoxOfChildren, getPointsFromPath, updateCurvePath
} from './shapes.js';
import {
    addLineData, createLineElement, recreateLineHandles, updateAllLineHandles,
    applyLineStyle, applyArrowStyle, updateLineConnections,
    getClosestPointOnShape as getClosestPointOnShapeForLine
} from './lines.js';
import { diagramExamplesData } from './diagram-examples.js';
import * as importExport from './import_export.js';

// --- UI Update and Core Logic Functions ---

export function updateTextControlsForSelected() {
    if (!DOM.fontFamilyInput) {
        return;
    }
    let isDisabled = false;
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
            try {
                const computedStyle = getComputedStyle(textElementToInspect);
                if (textElementToInspect.style && computedStyle) {
                    currentStyles.fontFamily = textElementToInspect.style.fontFamily || computedStyle.fontFamily || AppState.nextFontFamily;
                    currentStyles.fontSize = parseInt(textElementToInspect.style.fontSize || computedStyle.fontSize) || AppState.nextFontSize;
                    currentStyles.fontWeightBold = (textElementToInspect.style.fontWeight || computedStyle.fontWeight) === 'bold';
                    currentStyles.fontStyleItalic = (textElementToInspect.style.fontStyle || computedStyle.fontStyle) === 'italic';
                    let computedFill = textElementToInspect.style.fill || computedStyle.fill || AppState.nextFontColor;
                    currentStyles.fill = rgbToHex(computedFill);
                }
            } catch (e) {
                // Keep defaults on error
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
        textControlsPanel.style.display = 'flex';
        if (AppState.selectedElements.length > 0 && AppState.selectedElements.some(el => el.querySelector('.svg-text-label') || el.classList.contains('text-shape') || el.classList.contains('line'))) {
            document.body.classList.add('text-selected');
        } else {
            document.body.classList.remove('text-selected');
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
            // Comments removed for cleaner SVG view
        } else if (elementToInspect.classList.contains('line')) {
            elementData = AppState.lines.find(l => l.id === elementToInspect.id);
        }

        // Clone the visual part for clean SVG representation
        let elementForDisplay;
        if (elementToInspect.classList.contains('line') && elementData && elementData.visualEl) {
            elementForDisplay = elementData.visualEl.cloneNode(true);
        } else {
            elementForDisplay = elementToInspect.cloneNode(true);
            elementForDisplay.querySelectorAll('.resize-handle, .connection-point, .line-handle, .line-center-handle, .control-handle, .line-hitbox').forEach(h => h.remove());
        }


        DOM.svgCodeEditor.value = formatSVG(elementForDisplay.outerHTML);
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
        if (lineData && lineData.element) {
            lineData.element.querySelectorAll('.line-handle, .line-center-handle, .control-handle').forEach(h => h.style.visibility = 'hidden');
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
    if (parentGroupElement && actualElementToSelect !== parentGroupElement && !actualElementToSelect.classList.contains('resize-handle') && !actualElementToSelect.classList.contains('connection-point') && !actualElementToSelect.classList.contains('line-handle') && !actualElementToSelect.classList.contains('line-center-handle')) {
        actualElementToSelect = parentGroupElement;
    }

    if (actualElementToSelect.classList.contains('line-center-handle') || actualElementToSelect.classList.contains('line-handle')) {
        actualElementToSelect = document.getElementById(actualElementToSelect.dataset.parentId);
    }

    // Check if the element is a hitbox and get its parent group
    if (actualElementToSelect.classList.contains('line-hitbox')) {
        actualElementToSelect = actualElementToSelect.closest('g.line');
    }

    if (!actualElementToSelect) return;

    const currentSelection = [...AppState.selectedElements];
    const indexInSelection = currentSelection.indexOf(actualElementToSelect);

    if (indexInSelection > -1) {
        currentSelection.splice(indexInSelection, 1);
        actualElementToSelect.classList.remove('selected');
        if (actualElementToSelect.classList.contains('line')) {
            actualElementToSelect.querySelectorAll('.line-handle, .line-center-handle, .control-handle').forEach(h => h.style.visibility = 'hidden');
        }
        if (actualElementToSelect.classList.contains('shape')) {
            actualElementToSelect.querySelectorAll('.resize-handle, .connection-point').forEach(h => h.style.visibility = 'hidden');
        }
    } else {
        currentSelection.push(actualElementToSelect);
        actualElementToSelect.classList.add('selected');

        const lineDataForHandles = AppState.lines.find(l => l.id === actualElementToSelect.id);
        if (lineDataForHandles) {
            actualElementToSelect.querySelectorAll('.line-handle, .line-center-handle, .control-handle').forEach(h => h.style.visibility = 'visible');
        }

        const shapeData = AppState.shapes.find(s => s.element === actualElementToSelect);
        if (shapeData) {
            if (shapeData.type !== 'textShape') {
                updateResizeHandles(shapeData);
                actualElementToSelect.querySelectorAll('.resize-handle').forEach(h => h.style.visibility = 'visible');
            }
            if (shapeData.type !== 'textShape' && shapeData.type !== 'group') {
                updateConnectionPoints(shapeData);
                actualElementToSelect.querySelectorAll('.connection-point').forEach(cp => cp.style.visibility = 'visible');
            }
        }

        // Update controls based on selected element's style
        if (actualElementToSelect.classList.contains('line') && lineDataForHandles) {
            const visual = lineDataForHandles.visualEl;
            if (DOM.lineColorCtrl) DOM.lineColorCtrl.value = rgbToHex(visual.getAttribute('stroke') || AppState.nextLineColor);
            if (DOM.lineTypeCtrl) DOM.lineTypeCtrl.value = lineDataForHandles.type;
            if (DOM.lineStyleCtrl) DOM.lineStyleCtrl.value = visual.getAttribute('stroke-dasharray') ? (visual.getAttribute('stroke-dasharray') === '5,5' ? 'dashed' : 'dotted') : 'solid';
            if (DOM.arrowStyleCtrl) DOM.arrowStyleCtrl.value = visual.hasAttribute('marker-end') ? 'end' : 'none';
        } else if (shapeData && shapeData.shapeEl) {
            if (DOM.lineColorCtrl) DOM.lineColorCtrl.value = rgbToHex(shapeData.shapeEl.getAttribute('stroke') || AppState.nextLineColor);
            if (DOM.fillColorCtrl) DOM.fillColorCtrl.value = rgbToHex(shapeData.shapeEl.getAttribute('fill') || AppState.nextFillColor);
        }
    }
    AppState.setSelectedElementsState(currentSelection);
    updateInspector();
    updateTextControlsForSelected();
}

export function clearCanvasAndStateInternal(saveHistory = true) {
    if (DOM.svgCanvas) {
        const elementsToRemove = Array.from(DOM.svgCanvas.children).filter(child =>
            child.tagName.toLowerCase() !== 'defs' && !child.id.startsWith('selectionRect')
        );
        elementsToRemove.forEach(el => el.remove());
    }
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
        let elementData = AppState.shapes.find(s => s.element === selectedEl) || AppState.lines.find(l => l.element === selectedEl);
        if (elementData && (elementData.textEl || elementData.type === 'textShape')) {
            const textElement = elementData.textEl || elementData.element;
            applyTextStylesToElement(textElement, stylesToApply);
        }
    });
    if (AppState.selectedElements.length > 0) saveState("apply text styles");
    if (AppState.selectedElements.length === 1) updateInspector();
}

function showTextEditor(elementData, boundingBoxElement) {
    AppState.setTextEditingElementData(elementData);
    const CTM = DOM.svgCanvas.getScreenCTM();
    if (!CTM) return;
    let overlayX, overlayY, overlayWidth = 150, overlayHeight = 80;
    try {
        const bboxEl = boundingBoxElement.classList.contains('line') ? boundingBoxElement.querySelector('.line-visual') : boundingBoxElement;
        const elementBBox = bboxEl.getBBox();
        const globalBBox = getGlobalBBox(bboxEl, DOM.svgCanvas);

        overlayWidth = Math.max(120, globalBBox.width * 0.8, 150);
        overlayHeight = Math.max(60, globalBBox.height * 0.5, 80);

        const screenPoint = DOM.svgCanvas.createSVGPoint();
        screenPoint.x = globalBBox.x + globalBBox.width / 2;
        screenPoint.y = globalBBox.y + globalBBox.height / 2;
        const screenCoords = screenPoint.matrixTransform(CTM);

        overlayX = screenCoords.x - overlayWidth / 2;
        overlayY = screenCoords.y - overlayHeight / 2;

    } catch (e) {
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
}

function saveTextEditInternal() {
    if (AppState.textEditingElementData) {
        const data = AppState.textEditingElementData;
        data.textContent = DOM.textEditorInput.value;
        let textEl = data.textEl || (data.type === 'textShape' ? data.element : null);

        if (!textEl && data.textContent) {
            textEl = createTextLabel(data.textContent, 0, 0, data.type === 'line' ? data.id : null);
            data.textEl = textEl;
            data.element.appendChild(textEl);
        }

        if (textEl) {
            while (textEl.firstChild) textEl.removeChild(textEl.firstChild);
            const lines = data.textContent.split('\n');
            const x = parseFloat(textEl.getAttribute('x') || 0);
            lines.forEach((line, index) => {
                const tspan = document.createElementNS(AppState.SVG_NAMESPACE, 'tspan');
                tspan.textContent = line;
                tspan.setAttribute('x', x);
                tspan.setAttribute('dy', index === 0 ? '0em' : '1.2em');
                textEl.appendChild(tspan);
            });
            updateShapeTextLabelPosition(data);
        }
        saveState("save text edit");
        updateInspector();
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
        if (shapeData.type === 'group') {
            shapeData.children.forEach(childId => {
                const childElement = document.getElementById(childId);
                if (childElement) {
                    removeElementDataInternal(childElement);
                    childElement.remove();
                }
            });
        }
        [...shapeData.connections].forEach(conn => {
            const lineDataIndex = AppState.lines.findIndex(l => l.id === conn.lineId);
            if (lineDataIndex > -1) {
                const lineDataToRemove = AppState.lines.splice(lineDataIndex, 1)[0];
                if (lineDataToRemove.element.parentNode) lineDataToRemove.element.remove();
            }
        });
    } else {
        const lineIndex = AppState.lines.findIndex(l => l.id === idToRemove);
        if (lineIndex > -1) {
            AppState.lines.splice(lineIndex, 1);
            AppState.shapes.forEach(s => {
                s.connections = s.connections.filter(conn => conn.lineId !== idToRemove);
            });
        }
    }
}


export function initializeElementsFromSVG(isImportOrRestore = false) {
    if (!isImportOrRestore) {
        clearCanvasAndStateInternal(false);
    }
    const elementsToInitialize = [];
    if (DOM.svgCanvas) {
        DOM.svgCanvas.childNodes.forEach(node => {
            if (node.nodeType === 1 && node.tagName.toLowerCase() !== 'defs') {
                elementsToInitialize.push(node);
            }
        });
    }

    elementsToInitialize.forEach(el => {
        try {
            if (AppState.shapes.some(s => s.id === el.id) || AppState.lines.some(l => l.id === el.id)) {
                return;
            }

            if (el.classList.contains('line')) {
                const textContent = el.querySelector(`text.svg-text-label`)?.textContent || "";
                addLineData(el, textContent);
            } else if (el.classList.contains('text-shape')) {
                addShapeData(el, null, 'textShape', el.textContent || "");
            } else if (el.classList.contains('shape')) {
                let visualEl = el.querySelector('rect, circle, ellipse, path');
                let type;
                if (el.classList.contains('group')) type = 'group';
                else if (el.classList.contains('path-shape')) type = 'path-shape';
                else type = visualEl?.tagName.toLowerCase() || 'rect';

                const textContent = el.querySelector('text.svg-text-label:not([data-line-id])')?.textContent || "";
                const shapeData = addShapeData(el, visualEl, type, textContent);
                if (type === 'group') {
                    shapeData.children = Array.from(el.children).map(c => c.id).filter(Boolean);
                }
            }
        } catch (error) {
            console.error(`Error processing element ${el.id || el.tagName} during initializeElementsFromSVG:`, error);
        }
    });

    AppState.shapes.forEach(s => {
        updateLineConnections(s.id);
        if (s.type === 'group') {
            s.children.forEach(childId => updateLineConnections(childId));
        }
    });
    AppState.lines.forEach(l => {
        recreateLineHandles(l);
        updateShapeTextLabelPosition(l);
    });

    if (!isImportOrRestore) {
        saveState("initial canvas load");
    }
}

const mainSetupExportsForImporter = {
    clearCanvasAndStateInternal, initializeElementsFromSVG, saveState,
    updateInspector, updateTextControlsForSelected, showConfirmationModal,
    generateId, createShape, createTextShape, addShapeData, addLineData
};

window.addEventListener('DOMContentLoaded', () => {
    DOM.initDomElements();

    document.querySelectorAll('.dropdown > button').forEach(button => {
        button.addEventListener('click', (e) => {
            e.stopPropagation();
            const content = button.nextElementSibling;
            const isVisible = content.style.display === 'block';
            document.querySelectorAll('.dropdown-content').forEach(c => c.style.display = 'none');
            content.style.display = isVisible ? 'none' : 'block';
        });
    });
    document.addEventListener('click', () => document.querySelectorAll('.dropdown-content').forEach(c => c.style.display = 'none'));

    DOM.svgCanvasContainer.addEventListener('pointerdown', (evt) => {
        const sPos = getSvgCoordinates(evt, DOM.svgCanvas);
        const cPos = getContainerCoordinates(evt, DOM.svgCanvasContainer);
        let target = evt.target.closest('.shape, .line, .text-shape, .resize-handle, .connection-point, .line-handle, .line-center-handle') || evt.target;

        AppState.setIsDragging(false); AppState.setIsResizing(false); AppState.setIsDraggingLineEnd(null); AppState.setIsDraggingLineCenter(null);

        if (AppState.currentTool === 'text') {
            const elementToEditData = AppState.shapes.find(s=>s.element===target.closest('.shape')) || AppState.lines.find(l=>l.element===target.closest('.line'));
            if(elementToEditData) showTextEditor(elementToEditData, elementToEditData.element);
            else if(target === DOM.svgCanvas || target === DOM.svgCanvasContainer) {
                const newText = createTextShape(sPos.x, sPos.y, "New Text");
                clearSelectionsInternal(false); toggleSelectionInternal(newText.element);
                showTextEditor(newText, newText.element); saveState("create text");
            }
            return;
        }
        else if (['rect', 'circle', 'ellipse'].includes(AppState.currentTool)) {
            AppState.setIsDrawingShape(true); AppState.setShapeDrawStartPos({ svgX: sPos.x, svgY: sPos.y, containerX: cPos.x, containerY: cPos.y });
            DOM.tempDrawShapeElement.style.left = cPos.x + 'px'; DOM.tempDrawShapeElement.style.top = cPos.y + 'px';
            DOM.tempDrawShapeElement.style.width = '0px'; DOM.tempDrawShapeElement.style.height = '0px';
            DOM.tempDrawShapeElement.style.display = 'block';
            return;
        }
        else if (AppState.currentTool === 'select') {
            if (target.classList.contains('resize-handle')) {
                const parentShape = target.closest('.shape');
                AppState.setActiveElementState(parentShape);
                if (AppState.selectedElements.includes(parentShape)) {
                    AppState.setIsResizing(true); AppState.setResizeHandleType(target.dataset.handleType);
                    AppState.setDragOffsetX(sPos.x); AppState.setDragOffsetY(sPos.y);
                    const shapeData = AppState.shapes.find(s => s.element === parentShape);
                    if (shapeData?.type === 'group') {
                        AppState.setInitialGroupGlobalBBox(getGlobalBBoxOfChildren(shapeData, DOM.svgCanvas));
                        AppState.setInitialGroupTransformMatrix(parentShape.transform.baseVal.consolidate()?.matrix || DOM.svgCanvas.createSVGMatrix());
                    }
                }
            } else if (target.classList.contains('line-handle')) {
                const lineEl = document.getElementById(target.dataset.parentId);
                AppState.setActiveElementState(lineEl);
                if (lineEl && AppState.selectedElements.includes(lineEl)) {
                    const lineData = AppState.lines.find(l => l.element === lineEl);
                    AppState.setIsDraggingLineEnd({ lineData: lineData, endType: target.dataset.handleType });
                    if (target.dataset.handleType !== 'control') document.body.classList.add('dragging-line-end');
                }
            } else if (target.classList.contains('line-center-handle')) {
                const lineEl = document.getElementById(target.dataset.parentId);
                AppState.setActiveElementState(lineEl);
                if (lineEl && AppState.selectedElements.includes(lineEl)) {
                    const lineData = AppState.lines.find(l => l.element === lineEl);
                    AppState.setIsDraggingLineCenter({ lineData: lineData });
                    AppState.setLineDragStartCoords(getPointsFromPath(lineData.visualEl));
                    AppState.setDragOffsetX(sPos.x); AppState.setDragOffsetY(sPos.y);
                }
            } else if (target === DOM.svgCanvas || target === DOM.svgCanvasContainer) {
                AppState.setIsMarqueeSelecting(true); AppState.setMarqueeStartPos(cPos);
                DOM.selectionRectElement.style.left = cPos.x + 'px'; DOM.selectionRectElement.style.top = cPos.y + 'px';
                DOM.selectionRectElement.style.width = '0px'; DOM.selectionRectElement.style.height = '0px';
                DOM.selectionRectElement.style.display = 'block';
                if (!evt.shiftKey) clearSelectionsInternal(false);
            } else if(target.closest('.shape, .line, .text-shape')) {
                const mainEl = target.closest('.shape, .line, .text-shape');
                if (!evt.shiftKey && !AppState.selectedElements.includes(mainEl)) {
                    clearSelectionsInternal(false);
                }
                toggleSelectionInternal(mainEl);
                AppState.setActiveElementState(mainEl);
                if (AppState.selectedElements.includes(mainEl)) {
                    AppState.setIsDragging(true);
                    if (AppState.selectedElements.length > 1) {
                        const initialPositions = AppState.selectedElements.map(el => ({
                            el,
                            transform: el.transform.baseVal.consolidate()?.matrix || DOM.svgCanvas.createSVGMatrix()
                        }));
                        AppState.setMultiDragInitialPositions(initialPositions);
                        AppState.setDragOffsetX(sPos.x); AppState.setDragOffsetY(sPos.y);
                    } else {
                        const t = mainEl.transform.baseVal.consolidate()?.matrix || { e: 0, f: 0 };
                        if (mainEl.classList.contains('text-shape')) {
                            AppState.setDragOffsetX(sPos.x - parseFloat(mainEl.getAttribute('x')));
                            AppState.setDragOffsetY(sPos.y - parseFloat(mainEl.getAttribute('y')));
                        } else {
                            AppState.setDragOffsetX(sPos.x - t.e); AppState.setDragOffsetY(sPos.y - t.f);
                        }
                    }
                }
            } else {
                if (!evt.shiftKey) clearSelectionsInternal(false);
            }
        } else if (AppState.currentTool === 'line') {
            let startInfo = { x: sPos.x, y: sPos.y, elementId: null, anchorType: null };
            const shapeTarget = target.closest('.shape:not(.text-shape):not(.group)');
            if (shapeTarget && target.classList.contains('connection-point')) {
                const shapeData = AppState.shapes.find(s => s.id === shapeTarget.id);
                if (shapeData) {
                    const pt = DOM.svgCanvas.createSVGPoint();
                    pt.x = parseFloat(target.getAttribute('cx')); pt.y = parseFloat(target.getAttribute('cy'));
                    const globalAnchor = pt.matrixTransform(shapeTarget.transform.baseVal.consolidate()?.matrix);
                    startInfo = { x: globalAnchor.x, y: globalAnchor.y, elementId: shapeData.id, anchorType: target.dataset.anchorType };
                }
            }
            const lineEl = createLineElement(startInfo.x, startInfo.y, sPos.x, sPos.y);
            AppState.setTempLine(addLineData(lineEl, "", startInfo));
        }
    });

    DOM.svgCanvasContainer.addEventListener('pointermove', (evt) => {
        const sPos = getSvgCoordinates(evt, DOM.svgCanvas);
        const cPos = getContainerCoordinates(evt, DOM.svgCanvasContainer);

        if(AppState.isMarqueeSelecting){
            const w = Math.abs(cPos.x - AppState.marqueeStartPos.x); const h = Math.abs(cPos.y - AppState.marqueeStartPos.y);
            const l = Math.min(cPos.x, AppState.marqueeStartPos.x); const t = Math.min(cPos.y, AppState.marqueeStartPos.y);
            DOM.selectionRectElement.style.left = l + 'px'; DOM.selectionRectElement.style.top = t + 'px';
            DOM.selectionRectElement.style.width = w + 'px'; DOM.selectionRectElement.style.height = h + 'px';
        }
        else if(AppState.isDragging){
            const dx = sPos.x - AppState.dragOffsetX;
            const dy = sPos.y - AppState.dragOffsetY;
            if (AppState.selectedElements.length > 1) {
                AppState.multiDragInitialPositions.forEach(item => {
                    const newMatrix = DOM.svgCanvas.createSVGMatrix().translate(dx, dy).multiply(item.transform);
                    item.el.setAttribute('transform', `matrix(${newMatrix.a} ${newMatrix.b} ${newMatrix.c} ${newMatrix.d} ${newMatrix.e} ${newMatrix.f})`);
                    if (item.el.classList.contains('shape')) updateLineConnections(item.el.id);
                });
            } else if (AppState.activeElement) {
                const el = AppState.activeElement;
                if (el.classList.contains('text-shape')) {
                    el.setAttribute('x', sPos.x - AppState.dragOffsetX); el.setAttribute('y', sPos.y - AppState.dragOffsetY);
                } else {
                    el.setAttribute('transform', `translate(${sPos.x - AppState.dragOffsetX}, ${sPos.y - AppState.dragOffsetY})`);
                    if (el.classList.contains('shape')) updateLineConnections(el.id);
                }
            }
            if(AppState.selectedElements.length>0) updateInspector();
        }
        else if (AppState.isDraggingLineEnd) {
            const { lineData, endType } = AppState.isDraggingLineEnd;
            let targetPoint = { x: sPos.x, y: sPos.y };
            let shapeToAttach = null;
            if (endType !== 'control') {
                const shapeTarget = evt.target.closest('.shape:not(.text-shape):not(.group)');
                if(shapeTarget) {
                    shapeToAttach = AppState.shapes.find(s => s.element === shapeTarget);
                    if (shapeToAttach) {
                        const closest = getClosestPointOnShapeForLine(shapeTarget, sPos.x, sPos.y);
                        targetPoint = {x: closest.x, y: closest.y};
                        if (endType === 'start') { lineData.startShapeId = shapeToAttach.id; lineData.startAnchor = closest.anchorType; }
                        else { lineData.endShapeId = shapeToAttach.id; lineData.endAnchor = closest.anchorType; }
                    }
                } else {
                    if (endType === 'start') { lineData.startShapeId = null; lineData.startAnchor = null; }
                    else { lineData.endShapeId = null; lineData.endAnchor = null; }
                }
            }

            const pts = getPointsFromPath(lineData.visualEl);
            if (endType === 'start') updateCurvePath(lineData, targetPoint, pts.end, lineData.type === 'curved' ? pts.control : targetPoint);
            else if (endType === 'end') updateCurvePath(lineData, pts.start, targetPoint, lineData.type === 'curved' ? pts.control : targetPoint);
            else if (endType === 'control') updateCurvePath(lineData, pts.start, pts.end, targetPoint);
            updateAllLineHandles(lineData); updateShapeTextLabelPosition(lineData); updateInspector();
        }
        else if (AppState.isDraggingLineCenter) {
            const { lineData } = AppState.isDraggingLineCenter;
            const dx = sPos.x - AppState.dragOffsetX;
            const dy = sPos.y - AppState.dragOffsetY;
            const startCoords = AppState.lineDragStartCoords;
            const newStart = { x: startCoords.start.x + dx, y: startCoords.start.y + dy };
            const newEnd = { x: startCoords.end.x + dx, y: startCoords.end.y + dy };
            const newCp = { x: startCoords.control.x + dx, y: startCoords.control.y + dy };
            updateCurvePath(lineData, newStart, newEnd, newCp);
            updateAllLineHandles(lineData); updateShapeTextLabelPosition(lineData); updateInspector();
        }
        else if (AppState.tempLine) {
            let endPoint = {x: sPos.x, y: sPos.y};
            const shapeTarget = evt.target.closest('.shape:not(.text-shape):not(.group)');
            if(shapeTarget) {
                const closest = getClosestPointOnShapeForLine(shapeTarget, sPos.x, sPos.y);
                endPoint = {x: closest.x, y: closest.y};
            }
            const startPoint = getPointsFromPath(AppState.tempLine.visualEl).start;
            updateCurvePath(AppState.tempLine, startPoint, endPoint, {x:(startPoint.x+endPoint.x)/2, y:(startPoint.y+endPoint.y)/2});
            updateAllLineHandles(AppState.tempLine);
        }
    });

    document.addEventListener('pointerup', (evt) => {
        let actionTakenForSaveState = null;

        if (AppState.isMarqueeSelecting) {
            const marqueeRect = DOM.selectionRectElement.getBoundingClientRect();
            const svgRect = DOM.svgCanvas.getBoundingClientRect();
            const marqueeSVGBox = {
                x: (marqueeRect.x - svgRect.x) / AppState.currentZoom,
                y: (marqueeRect.y - svgRect.y) / AppState.currentZoom,
                width: marqueeRect.width / AppState.currentZoom,
                height: marqueeRect.height / AppState.currentZoom
            };
            DOM.selectionRectElement.style.display = 'none';

            const intersected = new Set();
            DOM.svgCanvas.querySelectorAll('.shape, .line, .text-shape').forEach(el => {
                if (el.closest('defs')) return;
                let intersects = false;
                if (el.classList.contains('line')) {
                    const lineData = AppState.lines.find(l => l.id === el.id);
                    if (lineData && lineData.type === 'straight') {
                        const visual = lineData.visualEl;
                        const ctm = el.getCTM() || DOM.svgCanvas.createSVGMatrix();
                        let p1 = DOM.svgCanvas.createSVGPoint(); p1.x = parseFloat(visual.getAttribute('x1')); p1.y = parseFloat(visual.getAttribute('y1'));
                        let p2 = DOM.svgCanvas.createSVGPoint(); p2.x = parseFloat(visual.getAttribute('x2')); p2.y = parseFloat(visual.getAttribute('y2'));
                        const p1g = p1.matrixTransform(ctm);
                        const p2g = p2.matrixTransform(ctm);
                        intersects = lineIntersectsRect({ x1: p1g.x, y1: p1g.y, x2: p2g.x, y2: p2g.y }, marqueeSVGBox);
                    } else {
                        const elBBox = getGlobalBBox(el, DOM.svgCanvas);
                        if(elBBox) intersects = rectsIntersect(marqueeSVGBox, elBBox);
                    }
                } else {
                    const elBBox = getGlobalBBox(el, DOM.svgCanvas);
                    if (elBBox) intersects = rectsIntersect(marqueeSVGBox, elBBox);
                }

                if (intersects) {
                    const parentGroup = el.closest('g.shape.group');
                    intersected.add(parentGroup || el);
                }
            });
            if (!evt.shiftKey) clearSelectionsInternal(false);
            intersected.forEach(el => {
                if (!AppState.selectedElements.includes(el)) toggleSelectionInternal(el);
            });
            if (intersected.size > 0) actionTakenForSaveState = "marquee select";
            AppState.setIsMarqueeSelecting(false);
        }

        if (AppState.isDragging) { actionTakenForSaveState = "drag element(s)"; }
        if (AppState.isResizing) { actionTakenForSaveState = "resize element"; }
        if (AppState.isDraggingLineEnd) { actionTakenForSaveState = "edit line end"; }
        if (AppState.isDraggingLineCenter) { actionTakenForSaveState = "move line"; }
        if (AppState.isDrawingShape) {
            const sPosEnd = getSvgCoordinates(evt, DOM.svgCanvas);
            const { svgX, svgY } = AppState.shapeDrawStartPos;
            const width = Math.abs(sPosEnd.x - svgX); const height = Math.abs(sPosEnd.y - svgY);
            if (width > 5 || height > 5) {
                const newShape = createShape(AppState.currentTool, Math.min(sPosEnd.x, svgX), Math.min(sPosEnd.y, svgY), width, height, "");
                clearSelectionsInternal(false); toggleSelectionInternal(newShape.element);
                actionTakenForSaveState = `create ${AppState.currentTool}`;
            }
            setTool('select');
        }
        if (AppState.tempLine) {
            const lineData = AppState.tempLine;
            const pts = getPointsFromPath(lineData.visualEl);
            if (Math.hypot(pts.end.x-pts.start.x, pts.end.y-pts.start.y) > 5) {
                clearSelectionsInternal(false); toggleSelectionInternal(lineData.element);
                actionTakenForSaveState = "create line";
            } else {
                removeElementDataInternal(lineData.element);
                lineData.element.remove();
            }
        }

        document.body.classList.remove('dragging-line-end');
        DOM.tempDrawShapeElement.style.display = 'none';
        AppState.setIsDrawingShape(false); AppState.setIsDragging(false); AppState.setIsResizing(false);
        AppState.setIsDraggingLineEnd(null); AppState.setIsDraggingLineCenter(null); AppState.setTempLine(null);
        AppState.setActiveElementState(null);
        if (actionTakenForSaveState) saveState(actionTakenForSaveState);
    });

    DOM.svgCanvas.addEventListener('dblclick', (evt) => {
        const target = evt.target.closest('.shape, .line, .text-shape');
        if (target) {
            const elementData = AppState.shapes.find(s => s.element === target) || AppState.lines.find(l => l.element === target);
            if (elementData) showTextEditor(elementData, elementData.element);
        }
    });

    // Setup remaining event listeners
    const setupToolButton = (id, tool) => document.getElementById(id)?.addEventListener('click', () => setTool(tool));
    setupToolButton('selectTool', 'select');
    setupToolButton('textTool', 'text');
    setupToolButton('rectTool', 'rect');
    setupToolButton('circleTool', 'circle');
    setupToolButton('ovalTool', 'ellipse');
    setupToolButton('lineTool', 'line');

    DOM.deleteBtn.addEventListener('click', () => {
        if(AppState.selectedElements.length > 0) {
            [...AppState.selectedElements].forEach(el => {
                removeElementDataInternal(el);
                el.remove();
            });
            clearSelectionsInternal(true);
            saveState("delete elements");
        }
    });

    // Final setup calls
    initializeElementsFromSVG();
    setTool('select');
    updateHistoryButtons();
    console.log("Application setup complete.");
});
