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
        if (AppState.selectedElements.length > 0 && AppState.selectedElements.some(el => el.querySelector('.svg-text-label') || el.classList.contains('text-shape') || el.classList.contains('line'))) {
            textControlsPanel.style.display = 'flex';
        } else {
            textControlsPanel.style.display = 'none';
        }
    }
}

export function updateInspector() {
    if (!DOM.svgInspectorPane || !DOM.svgCodeEditor || !DOM.applySvgChangesBtn) return;

    if (AppState.selectedElements.length === 1) {
        const elementToInspect = AppState.selectedElements[0];
        let elementData;

        if (elementToInspect.classList.contains('shape') || elementToInspect.classList.contains('text-shape')) {
            elementData = AppState.shapes.find(s => s.id === elementToInspect.id);
        } else if (elementToInspect.classList.contains('line')) {
            elementData = AppState.lines.find(l => l.id === elementToInspect.id);
        }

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
        el.querySelectorAll('.resize-handle, .connection-point, .line-handle, .line-center-handle, .control-handle').forEach(h => {
            h.style.visibility = 'hidden';
        });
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

    if (actualElementToSelect.classList.contains('line-hitbox')) {
        actualElementToSelect = actualElementToSelect.closest('g.line');
    }

    if (!actualElementToSelect) return;

    const currentSelection = [...AppState.selectedElements];
    const indexInSelection = currentSelection.indexOf(actualElementToSelect);

    if (indexInSelection > -1) {
        // Deselect
        currentSelection.splice(indexInSelection, 1);
        actualElementToSelect.classList.remove('selected');
        actualElementToSelect.querySelectorAll('.resize-handle, .connection-point, .line-handle, .line-center-handle, .control-handle').forEach(h => h.style.visibility = 'hidden');
    } else {
        // Select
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
            if(data.type === 'textShape') updateShapeTextLabelPosition(data);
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
        const globalBBox = getGlobalBBox(bboxEl, DOM.svgCanvas);

        overlayWidth = Math.max(120, globalBBox.width * 0.8, 150);
        overlayHeight = Math.max(60, 80);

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
    DOM.textInputOverlay.style.height = 'auto'; // Auto height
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
            textEl = createTextLabel(data.textContent, 0, 0, (data.type === 'line' || data.type === 'curved') ? data.id : null);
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
        if (shapeData.type === 'group' && shapeData.children) {
            shapeData.children.forEach(childId => {
                const childElement = document.getElementById(childId);
                if (childElement) {
                    removeElementDataInternal(childElement);
                    if(childElement.parentNode) childElement.remove();
                }
            });
        }
        if(shapeData.connections){
            [...shapeData.connections].forEach(conn => {
                const lineDataIndex = AppState.lines.findIndex(l => l.id === conn.lineId);
                if (lineDataIndex > -1) {
                    const lineDataToRemove = AppState.lines.splice(lineDataIndex, 1)[0];
                    if (lineDataToRemove.element.parentNode) lineDataToRemove.element.remove();
                }
            });
        }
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
    AppState.setShapesState([]);
    AppState.setLinesState([]);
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
            if (el.classList.contains('line')) {
                const textContent = el.querySelector(`text.svg-text-label`)?.textContent || "";
                addLineData(el, textContent);
            } else if (el.classList.contains('text-shape')) {
                addShapeData(el, null, 'textShape', el.textContent || "");
            } else if (el.classList.contains('shape')) {
                let visualEl = el.querySelector('rect, circle, ellipse, path');
                let type;
                if (el.classList.contains('group')) type = 'group';
                else type = visualEl?.tagName.toLowerCase() || 'rect';
                const textContent = el.querySelector('text.svg-text-label:not([data-line-id])')?.textContent || "";
                addShapeData(el, visualEl, type, textContent);
            }
        } catch (error) {
            console.error(`Error processing element ${el.id || el.tagName} during initializeElementsFromSVG:`, error);
        }
    });

    AppState.shapes.forEach(s => updateLineConnections(s.id));
    AppState.lines.forEach(l => recreateLineHandles(l));

    if (!isImportOrRestore) {
        saveState("initial canvas load");
    }
}

const mainSetupExportsForImporter = {
    clearCanvasAndStateInternal, initializeElementsFromSVG, saveState,
    updateInspector, updateTextControlsForSelected, showConfirmationModal,
    createShape, createTextShape, addShapeData, addLineData
};

function closeParentDropdown(element) {
    const dropdownContent = element.closest('.dropdown-content');
    if (dropdownContent) {
        dropdownContent.style.display = 'none';
    }
}

window.addEventListener('DOMContentLoaded', () => {
    DOM.initDomElements();

    // --- Main Event Listeners ---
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
        if (evt.button !== 0) return; // Only main mouse button
        const sPos = getSvgCoordinates(evt, DOM.svgCanvas);
        const cPos = getContainerCoordinates(evt, DOM.svgCanvasContainer);
        let target = evt.target.closest('.shape, .line, .text-shape, .resize-handle, .connection-point, .line-handle, .line-center-handle, .line-hitbox') || evt.target;

        AppState.setIsDragging(false); AppState.setIsResizing(false); AppState.setIsDrawingShape(false);
        AppState.setIsDraggingLineEnd(null); AppState.setIsDraggingLineCenter(null); AppState.setIsMarqueeSelecting(false);

        if (AppState.currentTool === 'text') {
            const elementToEditData = AppState.shapes.find(s=>s.element===target.closest('.shape')) || AppState.lines.find(l=>l.element===target.closest('.line'));
            if(elementToEditData) showTextEditor(elementToEditData, elementToEditData.element);
            else if(target === DOM.svgCanvas || target === DOM.svgCanvasContainer) {
                const newText = createTextShape(sPos.x, sPos.y, "New Text");
                clearSelectionsInternal(false); toggleSelectionInternal(newText.element);
                showTextEditor(newText, newText.element); saveState("create text");
            }
            return;
        } else if (['rect', 'circle', 'ellipse'].includes(AppState.currentTool)) {
            AppState.setIsDrawingShape(true); AppState.setShapeDrawStartPos({ svgX: sPos.x, svgY: sPos.y, containerX: cPos.x, containerY: cPos.y });
            DOM.tempDrawShapeElement.style.left = cPos.x + 'px'; DOM.tempDrawShapeElement.style.top = cPos.y + 'px';
            DOM.tempDrawShapeElement.style.width = '0px'; DOM.tempDrawShapeElement.style.height = '0px';
            DOM.tempDrawShapeElement.style.display = 'block';
            return;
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
            return;
        } else if (AppState.currentTool === 'select') {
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
                    } else {
                        const t = mainEl.transform.baseVal.consolidate()?.matrix || { e: 0, f: 0 };
                        if (mainEl.classList.contains('text-shape')) {
                            AppState.setDragOffsetX(sPos.x - parseFloat(mainEl.getAttribute('x')));
                            AppState.setDragOffsetY(sPos.y - parseFloat(mainEl.getAttribute('y')));
                        } else {
                            AppState.setDragOffsetX(sPos.x - t.e); AppState.setDragOffsetY(sPos.y - t.f);
                        }
                    }
                    AppState.setDragOffsetX(sPos.x); AppState.setDragOffsetY(sPos.y);
                }
            } else {
                if (!evt.shiftKey) clearSelectionsInternal(false);
            }
        }
    });

    document.addEventListener('pointermove', (evt) => {
        const sPos = getSvgCoordinates(evt, DOM.svgCanvas);
        const cPos = getContainerCoordinates(evt, DOM.svgCanvasContainer);

        if(AppState.isMarqueeSelecting){
            const w = Math.abs(cPos.x - AppState.marqueeStartPos.x); const h = Math.abs(cPos.y - AppState.marqueeStartPos.y);
            const l = Math.min(cPos.x, AppState.marqueeStartPos.x); const t = Math.min(cPos.y, AppState.marqueeStartPos.y);
            DOM.selectionRectElement.style.left = l + 'px'; DOM.selectionRectElement.style.top = t + 'px';
            DOM.selectionRectElement.style.width = w + 'px'; DOM.selectionRectElement.style.height = h + 'px';
        } else if (AppState.isDrawingShape) {
            const w = Math.abs(cPos.x - AppState.shapeDrawStartPos.containerX); const h = Math.abs(cPos.y - AppState.shapeDrawStartPos.containerY);
            const l = Math.min(cPos.x, AppState.shapeDrawStartPos.containerX); const t = Math.min(cPos.y, AppState.shapeDrawStartPos.containerY);
            DOM.tempDrawShapeElement.style.left = l + 'px'; DOM.tempDrawShapeElement.style.top = t + 'px';
            DOM.tempDrawShapeElement.style.width = w + 'px'; DOM.tempDrawShapeElement.style.height = h + 'px';
        } else if(AppState.isDragging){
            const dx = sPos.x - AppState.dragOffsetX; const dy = sPos.y - AppState.dragOffsetY;
            if (AppState.selectedElements.length > 1) {
                AppState.multiDragInitialPositions.forEach(item => {
                    const newMatrix = DOM.svgCanvas.createSVGMatrix().translate(dx, dy).multiply(item.transform);
                    item.el.setAttribute('transform', `matrix(${newMatrix.a} ${newMatrix.b} ${newMatrix.c} ${newMatrix.d} ${newMatrix.e} ${newMatrix.f})`);
                    if (item.el.classList.contains('shape')) updateLineConnections(item.el.id);
                });
            } else if (AppState.activeElement) {
                const el = AppState.activeElement;
                if (el.classList.contains('text-shape')) {
                    el.setAttribute('x', sPos.x); el.setAttribute('y', sPos.y);
                    updateShapeTextLabelPosition(AppState.shapes.find(s=>s.id===el.id));
                } else {
                    el.setAttribute('transform', `translate(${dx}, ${dy})`);
                    if (el.classList.contains('shape')) updateLineConnections(el.id);
                }
            }
            if(AppState.selectedElements.length > 0) updateInspector();
        } else if (AppState.isDraggingLineEnd) {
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
        } else if (AppState.isDraggingLineCenter) {
            const { lineData } = AppState.isDraggingLineCenter;
            const dx = sPos.x - AppState.dragOffsetX; const dy = sPos.y - AppState.dragOffsetY;
            const startCoords = AppState.lineDragStartCoords;
            const newStart = { x: startCoords.start.x + dx, y: startCoords.start.y + dy };
            const newEnd = { x: startCoords.end.x + dx, y: startCoords.end.y + dy };
            const newCp = { x: startCoords.control.x + dx, y: startCoords.control.y + dy };
            updateCurvePath(lineData, newStart, newEnd, newCp);
            updateAllLineHandles(lineData); updateShapeTextLabelPosition(lineData); updateInspector();
        } else if (AppState.tempLine) {
            let endPoint = {x: sPos.x, y: sPos.y};
            const shapeTarget = evt.target.closest('.shape:not(.text-shape):not(.group)');
            if(shapeTarget) {
                const closest = getClosestPointOnShapeForLine(shapeTarget, sPos.x, sPos.y);
                endPoint = {x: closest.x, y: closest.y};
            }
            const startPoint = getPointsFromPath(AppState.tempLine.visualEl).start;
            const controlPoint = {x: (startPoint.x + endPoint.x) / 2, y: (startPoint.y + endPoint.y) / 2};
            updateCurvePath(AppState.tempLine, startPoint, endPoint, controlPoint);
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
                const elementForBBox = el.classList.contains('line') ? el.querySelector('.line-visual') : el;
                if (el.classList.contains('line')) {
                    const lineData = AppState.lines.find(l => l.id === el.id);
                    if (lineData) {
                        const ctm = el.getCTM() || DOM.svgCanvas.createSVGMatrix();
                        const pts = getPointsFromPath(lineData.visualEl);
                        const p1g = DOM.svgCanvas.createSVGPoint(); p1g.x=pts.start.x; p1g.y=pts.start.y;
                        const p2g = DOM.svgCanvas.createSVGPoint(); p2g.x=pts.end.x; p2g.y=pts.end.y;
                        const p1t = p1g.matrixTransform(ctm);
                        const p2t = p2g.matrixTransform(ctm);
                        intersects = lineIntersectsRect({ x1: p1t.x, y1: p1t.y, x2: p2t.x, y2: p2t.y }, marqueeSVGBox);
                    }
                } else {
                    const elBBox = getGlobalBBox(elementForBBox, DOM.svgCanvas);
                    if (elBBox) intersects = rectsIntersect(marqueeSVGBox, elBBox);
                }
                if (intersects) {
                    const parentGroup = el.closest('g.shape.group');
                    intersected.add(parentGroup || el);
                }
            });
            if (!evt.shiftKey) clearSelectionsInternal(false);
            intersected.forEach(el => { if (!AppState.selectedElements.includes(el)) toggleSelectionInternal(el); });
            if (intersected.size > 0) actionTakenForSaveState = "marquee select";
            AppState.setIsMarqueeSelecting(false);
        }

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
        } else if (AppState.tempLine) {
            const lineData = AppState.tempLine;
            const pts = getPointsFromPath(lineData.visualEl);
            if (Math.hypot(pts.end.x-pts.start.x, pts.end.y-pts.start.y) > 5) {
                const shapeTarget = evt.target.closest('.shape:not(.text-shape):not(.group)');
                if(shapeTarget) {
                    const shapeData = AppState.shapes.find(s=>s.element === shapeTarget);
                    if(shapeData){
                        lineData.endShapeId = shapeData.id;
                        lineData.endAnchor = getClosestPointOnShapeForLine(shapeTarget, pts.end.x, pts.end.y).anchorType;
                        shapeData.connections.push({lineId: lineData.id, end: 'end'});
                    }
                }
                clearSelectionsInternal(false); toggleSelectionInternal(lineData.element);
                actionTakenForSaveState = "create line";
            } else {
                removeElementDataInternal(lineData.element);
                lineData.element.remove();
            }
        } else {
            if (AppState.isDragging) { actionTakenForSaveState = "drag element(s)"; }
            else if (AppState.isResizing) { actionTakenForSaveState = "resize element"; }
            else if (AppState.isDraggingLineEnd) { actionTakenForSaveState = "edit line end"; }
            else if (AppState.isDraggingLineCenter) { actionTakenForSaveState = "move line"; }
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

    // --- Control Panel Event Listeners ---
    const setupToolButton = (id, tool) => document.getElementById(id)?.addEventListener('click', () => setTool(tool));
    setupToolButton('selectTool', 'select');
    setupToolButton('textTool', 'text');
    setupToolButton('rectTool', 'rect');
    setupToolButton('circleTool', 'circle');
    setupToolButton('ovalTool', 'ellipse');
    setupToolButton('lineTool', 'line');

    DOM.deleteBtn?.addEventListener('click', () => {
        if(AppState.selectedElements.length > 0) {
            [...AppState.selectedElements].forEach(el => {
                removeElementDataInternal(el);
                if (el.parentNode) el.remove();
            });
            clearSelectionsInternal(true);
            saveState("delete elements");
        }
    });

    // Color and Style controls
    DOM.lineColorCtrl?.addEventListener('input', (e) => AppState.setNextStyle('lineColor', e.target.value));
    DOM.fillColorCtrl?.addEventListener('input', (e) => AppState.setNextStyle('fillColor', e.target.value));
    DOM.lineStyleCtrl?.addEventListener('change', (e) => AppState.setNextStyle('lineStyle', e.target.value));
    DOM.lineTypeCtrl?.addEventListener('change', (e) => AppState.setNextStyle('lineType', e.target.value));
    DOM.arrowStyleCtrl?.addEventListener('change', (e) => AppState.setNextStyle('arrowStyle', e.target.value));

    // Text controls
    DOM.fontFamilyInput?.addEventListener('change', (e) => { AppState.setNextStyle('fontFamily', e.target.value); applyTextStyles({ fontFamily: e.target.value }); });
    DOM.fontSizeInput?.addEventListener('change', (e) => { AppState.setNextStyle('fontSize', e.target.value + 'px'); applyTextStyles({ fontSize: e.target.value + 'px' }); });
    DOM.fontColorInput?.addEventListener('input', (e) => { AppState.setNextStyle('fontColor', e.target.value); applyTextStyles({ fill: e.target.value }); });
    DOM.fontBoldBtn?.addEventListener('click', () => { AppState.setNextStyle('fontBold', !AppState.nextFontBold); applyTextStyles({ fontWeight: AppState.nextFontBold ? 'bold' : 'normal' }); updateTextControlsForSelected(); });
    DOM.fontItalicBtn?.addEventListener('click', () => { AppState.setNextStyle('fontItalic', !AppState.nextFontItalic); applyTextStyles({ fontStyle: AppState.nextFontItalic ? 'italic' : 'normal' }); updateTextControlsForSelected(); });

    // History and Z-order controls
    DOM.undoBtn?.addEventListener('click', undo);
    DOM.redoBtn?.addEventListener('click', redo);

    // Import/Export and Examples
    DOM.exportSVGBtn?.addEventListener('click', () => importExport.exportSVG(DOM.svgCanvas, AppState.SVG_NAMESPACE, formatSVG));
    DOM.exportJSONBtn?.addEventListener('click', () => importExport.exportJSON({shapes: AppState.shapes, lines: AppState.lines, ...AppState}, DOM.svgCanvas.getAttribute('width'), DOM.svgCanvas.getAttribute('height')));
    DOM.importSVGFileBtn?.addEventListener('change', (e) => { if(e.target.files.length > 0) { const reader = new FileReader(); reader.onload = (re) => importExport.importSVG(re.target.result, mainSetupExportsForImporter); reader.readAsText(e.target.files[0]); } });
    DOM.importJSONFileBtn?.addEventListener('change', (e) => { if(e.target.files.length > 0) { const reader = new FileReader(); reader.onload = (re) => importExport.importJSON(JSON.parse(re.target.result), mainSetupExportsForImporter); reader.readAsText(e.target.files[0]); } });
    DOM.diagramExamplesSelect?.addEventListener('change', (e) => { if(e.target.value && diagramExamplesData[e.target.value]) { importExport.importSVG(diagramExamplesData[e.target.value], mainSetupExportsForImporter); } });

    // Modal controls
    DOM.modalCancelBtn?.addEventListener('click', () => DOM.confirmationModal.classList.add('hidden'));
    DOM.modalConfirmBtn?.addEventListener('click', () => { if (AppState.currentModalActionObject.action) { AppState.currentModalActionObject.action(); } DOM.confirmationModal.classList.add('hidden'); });

    // Grouping and Alignment controls
    DOM.groupElementsBtn?.addEventListener('click', () => { groupSelectedElements(); closeParentDropdown(DOM.groupElementsBtn); });
    DOM.ungroupElementsBtn?.addEventListener('click', () => { ungroupSelectedElements(); closeParentDropdown(DOM.ungroupElementsBtn); });
    if(DOM.alignLeftBtn) DOM.alignLeftBtn.addEventListener('click',()=>{ alignElements('left'); closeParentDropdown(DOM.alignLeftBtn);});
    if(DOM.alignCenterHorizontalBtn)DOM.alignCenterHorizontalBtn.addEventListener('click',()=>{ alignElements('center'); closeParentDropdown(DOM.alignCenterHorizontalBtn);});
    if(DOM.alignRightBtn)DOM.alignRightBtn.addEventListener('click',()=>{ alignElements('right'); closeParentDropdown(DOM.alignRightBtn);});
    if(DOM.alignTopBtn)DOM.alignTopBtn.addEventListener('click',()=>{ alignElements('top'); closeParentDropdown(DOM.alignTopBtn);});
    if(DOM.alignMiddleVerticalBtn)DOM.alignMiddleVerticalBtn.addEventListener('click',()=>{ alignElements('middle'); closeParentDropdown(DOM.alignMiddleVerticalBtn);});
    if(DOM.alignBottomBtn)DOM.alignBottomBtn.addEventListener('click',()=>{ alignElements('bottom'); closeParentDropdown(DOM.alignBottomBtn);});
    if(DOM.distributeHorizontalBtn)DOM.distributeHorizontalBtn.addEventListener('click',()=>{ distributeElements('horizontal'); closeParentDropdown(DOM.distributeHorizontalBtn);});
    if(DOM.distributeVerticalBtn)DOM.distributeVerticalBtn.addEventListener('click',()=>{ distributeElements('vertical'); closeParentDropdown(DOM.distributeVerticalBtn);});
    if(DOM.alignInCircleBtn)DOM.alignInCircleBtn.addEventListener('click',()=>{ alignElements('circle'); closeParentDropdown(DOM.alignInCircleBtn);});

    // Final setup calls
    initializeElementsFromSVG();
    setTool('select');
    updateHistoryButtons();
    console.log("Application setup complete.");
});
