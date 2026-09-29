// refactor 1/main-setup.js

import * as AppState from './state.js';
import * as DOM from './dom.js';
import {
    generateId,
    getSvgCoordinates,
    getContainerCoordinates,
    rectsIntersect,
    formatSVG,
    showConfirmationModal,
    getGlobalBBox,
    rgbToHex
} from './utils.js';
import {saveState, restoreState, undo, redo, updateUndoRedoButtons as updateHistoryButtons} from './history.js'; // Renamed to avoid conflict
import {setTool} from './tools.js';
import {
    createShape, createTextShape, addShapeData,
    addConnectionPoints, updateConnectionPoints, addResizeHandles, updateResizeHandles,
    updateTextLabelPosition as updateShapeTextLabelPosition, // Alias if needed
    groupSelectedElements, ungroupSelectedElements, alignElements, distributeElements,
    createTextLabel // Assuming createTextLabel is exported from shapes.js if not utils.js
} from './shapes.js';
import {
    addLineData, createLineElement, recreateLineHandles, updateAllLineHandles,
    applyLineStyle, applyArrowStyle, updateLineConnections,
    getClosestPointOnShape as getClosestPointOnShapeForLine // Alias if needed
} from './lines.js';

// --- UI Update and Core Logic Functions (to be exported if needed by other modules like history.js) ---

export function updateTextControlsForSelected() {
    if (!DOM.fontFamilyInput) return; // Ensure DOM is ready

    let dis = true;
    let cur = {
        fontFamily: AppState.nextFontFamily,
        fontSize: AppState.nextFontSize,
        fontWeightBold: AppState.nextFontBold,
        fontStyleItalic: AppState.nextFontItalic,
        fill: AppState.nextFontColor
    };
    if (AppState.selectedElements.length === 1) {
        const sel = AppState.selectedElements[0];
        let elD;
        let txtElToInsp = null;
        if (sel.classList.contains('text-shape')) {
            elD = AppState.shapes.find(s => s.element === sel && s.type === 'textShape');
            txtElToInsp = elD ? elD.element : null;
        } else if (sel.classList.contains('shape')) {
            elD = AppState.shapes.find(s => s.element === sel);
            txtElToInsp = elD ? elD.textEl : null;
        } else if (sel.classList.contains('line')) {
            elD = AppState.lines.find(l => l.element === sel);
            txtElToInsp = elD ? elD.textEl : null;
        }
        if (txtElToInsp) {
            dis = false;
            const comp = getComputedStyle(txtElToInsp);
            cur.fontFamily = txtElToInsp.style.fontFamily || comp.fontFamily || AppState.nextFontFamily;
            cur.fontSize = parseInt(txtElToInsp.style.fontSize || comp.fontSize) || AppState.nextFontSize;
            cur.fontWeightBold = (txtElToInsp.style.fontWeight || comp.fontWeight) === 'bold';
            cur.fontStyleItalic = (txtElToInsp.style.fontStyle || comp.fontStyle) === 'italic';
            let computedFill = txtElToInsp.style.fill || comp.fill || AppState.nextFontColor;
            cur.fill = rgbToHex(computedFill); // Use utility to convert to hex
        }
    }
    DOM.fontFamilyInput.value = cur.fontFamily;
    DOM.fontSizeInput.value = cur.fontSize;
    DOM.fontBoldBtn.classList.toggle('bg-blue-200', cur.fontWeightBold);
    DOM.fontItalicBtn.classList.toggle('bg-blue-200', cur.fontStyleItalic);
    DOM.fontColorInput.value = cur.fill;
    [DOM.fontFamilyInput, DOM.fontSizeInput, DOM.fontBoldBtn, DOM.fontItalicBtn, DOM.fontColorInput].forEach(el => {
        if (el) el.disabled = dis;
    });
}

export function updateInspector() {
    if (!DOM.svgInspectorPane || !DOM.svgCodeEditor || !DOM.applySvgChangesBtn) return;
    DOM.svgInspectorPane.classList.remove('hidden');
    if (AppState.selectedElements.length === 1) {
        let elToInsp = AppState.selectedElements[0];
        DOM.svgCodeEditor.value = formatSVG(elToInsp.outerHTML);
        DOM.svgCodeEditor.disabled = false;
        DOM.applySvgChangesBtn.disabled = false;
    } else if (AppState.selectedElements.length > 1) {
        DOM.svgCodeEditor.value = "Multiple elements selected.";
        DOM.svgCodeEditor.disabled = true;
        DOM.applySvgChangesBtn.disabled = true;
    } else {
        DOM.svgCodeEditor.value = "Select an element...";
        DOM.svgCodeEditor.disabled = true;
        DOM.applySvgChangesBtn.disabled = true;
    }
}

export function clearSelectionsInternal(saveHistory = true) {
    AppState.selectedElements.forEach(el => {
        el.classList.remove('selected');
        const lD = AppState.lines.find(l => l.id === el.id);
        if (lD) {
            if (lD.centerHandleElement) lD.centerHandleElement.style.visibility = 'hidden';
            if (DOM.svgCanvas) DOM.svgCanvas.querySelectorAll(`.line-handle[data-parent-id="${lD.id}"]`).forEach(h => h.style.visibility = 'hidden');
        }
    });
    AppState.setSelectedElementsState([]);
    updateInspector();
    updateTextControlsForSelected();
}

export function toggleSelectionInternal(el) {
    if (!el) return;
    let actualElToSel = el;
    let lDForHandles = null;
    if (el.classList.contains('line-center-handle') || el.classList.contains('line-handle')) {
        const pId = el.dataset.parentId;
        actualElToSel = document.getElementById(pId);
        if (!actualElToSel) return;
    }
    lDForHandles = AppState.lines.find(l => l.id === actualElToSel.id);
    const currentSelection = [...AppState.selectedElements];
    const idx = currentSelection.indexOf(actualElToSel);

    if (idx > -1) {
        currentSelection.splice(idx, 1);
        actualElToSel.classList.remove('selected');
        if (lDForHandles) {
            if (lDForHandles.centerHandleElement) lDForHandles.centerHandleElement.style.visibility = 'hidden';
            if (DOM.svgCanvas) DOM.svgCanvas.querySelectorAll(`.line-handle[data-parent-id="${lDForHandles.id}"]`).forEach(h => h.style.visibility = 'hidden');
        }
    } else {
        currentSelection.push(actualElToSel);
        actualElToSel.classList.add('selected');
        if (lDForHandles) {
            if (lDForHandles.centerHandleElement) lDForHandles.centerHandleElement.style.visibility = 'visible';
            if (DOM.svgCanvas) DOM.svgCanvas.querySelectorAll(`.line-handle[data-parent-id="${lDForHandles.id}"]`).forEach(h => h.style.visibility = 'visible');
        }
        if (actualElToSel.classList.contains('line')) {
            if (DOM.lineColorCtrl) DOM.lineColorCtrl.value = actualElToSel.getAttribute('stroke') || AppState.nextLineColor;
            const dA = actualElToSel.getAttribute('stroke-dasharray');
            if (DOM.lineStyleCtrl) {
                if (dA === '5,5') DOM.lineStyleCtrl.value = 'dashed';
                else if (dA === '2,2') DOM.lineStyleCtrl.value = 'dotted';
                else DOM.lineStyleCtrl.value = 'solid';
            }
            if (DOM.arrowStyleCtrl) DOM.arrowStyleCtrl.value = actualElToSel.hasAttribute('marker-end') ? 'end' : 'none';
        } else if (actualElToSel.classList.contains('shape') && !actualElToSel.classList.contains('text-shape') && !actualElToSel.classList.contains('group')) {
            const sV = actualElToSel.querySelector('rect,circle,ellipse');
            if (sV) {
                if (DOM.lineColorCtrl) DOM.lineColorCtrl.value = sV.getAttribute('stroke') || AppState.nextLineColor;
                if (DOM.fillColorCtrl) DOM.fillColorCtrl.value = sV.getAttribute('fill') || AppState.nextFillColor;
            }
        }
    }
    AppState.setSelectedElementsState(currentSelection);
    updateInspector();
    updateTextControlsForSelected();
}

export function clearCanvasAndStateInternal(saveHistory = true) {
    const elsToRemove = [];
    if (DOM.svgCanvas) {
        for (let i = 0; i < DOM.svgCanvas.children.length; i++) {
            const child = DOM.svgCanvas.children[i];
            if (child.tagName !== 'defs') elsToRemove.push(child);
        }
    }
    elsToRemove.forEach(el => el.remove());
    AppState.setShapesState([]);
    AppState.setLinesState([]);
    clearSelectionsInternal(false);
    if (saveHistory) saveState("clear canvas");
    updateHistoryButtons();
}

// Moved from shapes.js, as it's more of a UI/main orchestration logic
function applyTextStylesToElement(tEl, styles) {
    if (!tEl) return;
    if (styles.fontFamily !== undefined) tEl.style.fontFamily = styles.fontFamily;
    if (styles.fontSize !== undefined) tEl.style.fontSize = styles.fontSize;
    if (styles.fontWeight !== undefined) tEl.style.fontWeight = styles.fontWeight;
    if (styles.fontStyle !== undefined) tEl.style.fontStyle = styles.fontStyle;
    if (styles.fill !== undefined) tEl.style.fill = styles.fill;
}

function applyTextStyles(styles) {
    AppState.selectedElements.forEach(sel => {
        let elD;
        let tEl = null;
        if (sel.classList.contains('text-shape')) {
            elD = AppState.shapes.find(s => s.element === sel && s.type === 'textShape');
            tEl = elD ? elD.element : null;
        } else if (sel.classList.contains('shape')) {
            elD = AppState.shapes.find(s => s.element === sel);
            tEl = elD ? elD.textEl : null;
        } else if (sel.classList.contains('line')) {
            elD = AppState.lines.find(l => l.element === sel);
            tEl = elD ? elD.textEl : null;
        }
        if (tEl) {
            applyTextStylesToElement(tEl, styles);
            if (elD && tEl.textContent !== elD.textContent) elD.textContent = tEl.textContent;
        }
    });
    if (AppState.selectedElements.length > 0) saveState("apply text styles");
    if (AppState.selectedElements.length === 1) updateInspector();
}

function showTextEditor(elD, bboxEl) {
    AppState.setTextEditingElementData(elD);
    const bbox = bboxEl.getBBox();
    const CTM = DOM.svgCanvas.getScreenCTM();
    if (!CTM) return;
    let oX, oY, oW = 150, oH = 80;
    if (elD.type === 'textShape') {
        let pt = DOM.svgCanvas.createSVGPoint();
        pt.x = parseFloat(bboxEl.getAttribute('x'));
        pt.y = parseFloat(bboxEl.getAttribute('y'));
        let sPt = pt.matrixTransform(CTM);
        oW = Math.max(120, bbox.width * CTM.a + 30);
        oH = Math.max(60, bbox.height * CTM.d + 40);
        oX = sPt.x - oW / 2;
        oY = sPt.y - oH / 2 - (bbox.height / 2 * CTM.d);
    } else if (elD.element.classList.contains('shape')) {
        const gT = elD.element.transform.baseVal.consolidate();
        const m = gT ? gT.matrix : DOM.svgCanvas.createSVGMatrix();
        let pt = DOM.svgCanvas.createSVGPoint();
        pt.x = bbox.x + bbox.width / 2;
        pt.y = bbox.y + bbox.height / 2;
        let sPt = pt.matrixTransform(CTM.multiply(m));
        oW = Math.max(120, bbox.width * CTM.a * .8);
        oH = Math.max(60, bbox.height * CTM.d * .5, 60);
        oX = sPt.x - oW / 2;
        oY = sPt.y - oH / 2;
    } else {
        const vEl = elD.element;
        const x1 = parseFloat(vEl.getAttribute("x1")), y1 = parseFloat(vEl.getAttribute("y1"));
        const x2 = parseFloat(vEl.getAttribute("x2")), y2 = parseFloat(vEl.getAttribute("y2"));
        let pS = DOM.svgCanvas.createSVGPoint();
        pS.x = x1;
        pS.y = y1;
        let sPS = pS.matrixTransform(CTM);
        let pE = DOM.svgCanvas.createSVGPoint();
        pE.x = x2;
        pE.y = y2;
        let sPE = pE.matrixTransform(CTM);
        let sPM = DOM.svgCanvas.createSVGPoint();
        sPM.x = (sPS.x + sPE.x) / 2;
        sPM.y = (sPS.y + sPE.y) / 2;
        oW = Math.max(120, Math.abs(sPE.x - sPS.x) * .5, 100);
        oH = 60;
        oX = sPM.x - oW / 2;
        oY = sPM.y - oH / 2 - 10;
    }
    const cR = DOM.svgCanvasContainer.getBoundingClientRect();
    DOM.textInputOverlay.style.left = Math.max(0, oX - cR.left + DOM.svgCanvasContainer.scrollLeft) + 'px';
    DOM.textInputOverlay.style.top = Math.max(0, oY - cR.top + DOM.svgCanvasContainer.scrollTop) + 'px';
    DOM.textInputOverlay.style.width = oW + 'px';
    DOM.textInputOverlay.style.height = oH + 'px';
    DOM.textEditorInput.value = elD.textContent || "";
    DOM.textInputOverlay.classList.remove('hidden');
    DOM.textEditorInput.focus();
    DOM.textEditorInput.select();
    updateTextControlsForSelected();
}

function saveTextEditInternal() {
    if (AppState.textEditingElementData) {
        const nT = DOM.textEditorInput.value;
        AppState.textEditingElementData.textContent = nT;
        const tEl = AppState.textEditingElementData.textEl || (AppState.textEditingElementData.type === 'textShape' ? AppState.textEditingElementData.element : null);
        if (!tEl) {
            hideTextEditorInternal();
            return;
        }
        while (tEl.firstChild) tEl.removeChild(tEl.firstChild);
        const lArr = nT.split('\n');
        const bX = (AppState.textEditingElementData.type === 'textShape' || AppState.textEditingElementData.element.classList.contains('line')) ? parseFloat(tEl.getAttribute('x')) : 0;
        if (lArr.length > 1) {
            lArr.forEach((l, i) => {
                const ts = document.createElementNS(AppState.SVG_NAMESPACE, "tspan");
                ts.setAttribute("x", String(bX));
                ts.setAttribute("dy", i === 0 ? "0" : "1.2em");
                ts.textContent = l;
                tEl.appendChild(ts);
            });
        } else {
            tEl.textContent = nT;
        }
        updateShapeTextLabelPosition(AppState.textEditingElementData);
        applyTextStylesToElement(tEl, {
            fontFamily: DOM.fontFamilyInput.value,
            fontSize: DOM.fontSizeInput.value + 'px',
            fontWeight: DOM.fontBoldBtn.classList.contains('bg-blue-200') ? 'bold' : 'normal',
            fontStyle: DOM.fontItalicBtn.classList.contains('bg-blue-200') ? 'italic' : 'normal',
            fill: DOM.fontColorInput.value
        });
        if (AppState.selectedElements.length === 1) updateInspector();
        saveState("save text edit");
    }
    hideTextEditorInternal();
}

function hideTextEditorInternal() {
    DOM.textInputOverlay.classList.add('hidden');
    AppState.setTextEditingElementData(null);
}

function removeElementDataInternal(el) {
    const id = el.id;
    const shapeIndex = AppState.shapes.findIndex(s => s.id === id);
    if (shapeIndex > -1) {
        const shapeData = AppState.shapes.splice(shapeIndex, 1)[0];
        if (shapeData.type !== 'textShape' && shapeData.type !== 'group') {
            [...shapeData.connections].forEach(conn => {
                const lineDataIndex = AppState.lines.findIndex(l => l.id === conn.lineId);
                if (lineDataIndex > -1) {
                    const lineDataToRemove = AppState.lines.splice(lineDataIndex, 1)[0];
                    if (lineDataToRemove.element.parentNode) lineDataToRemove.element.remove();
                    if (lineDataToRemove.centerHandleElement?.parentNode) lineDataToRemove.centerHandleElement.remove();
                    DOM.svgCanvas.querySelectorAll(`.line-handle[data-parent-id="${lineDataToRemove.id}"]`).forEach(h => h.remove());
                    if (lineDataToRemove.textEl?.parentNode) lineDataToRemove.textEl.remove();
                }
            });
        }
        AppState.setShapesState([...AppState.shapes]); // Notify state change
    } else {
        const lineIndex = AppState.lines.findIndex(l => l.id === id);
        if (lineIndex > -1) {
            const lineDataToRemove = AppState.lines.splice(lineIndex, 1)[0];
            DOM.svgCanvas.querySelectorAll(`.line-handle[data-parent-id="${id}"], .line-center-handle[data-parent-id="${id}"]`).forEach(h => h.remove());
            if (lineDataToRemove.textEl?.parentNode) lineDataToRemove.textEl.remove();
            AppState.shapes.forEach(s => {
                s.connections = s.connections.filter(conn => conn.lineId !== id);
            });
            AppState.setLinesState([...AppState.lines]); // Notify state change
        }
    }
}


window.addEventListener('DOMContentLoaded', () => {
    DOM.initDomElements();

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
        const sPos = getSvgCoordinates(evt, DOM.svgCanvas);
        const cPos = getContainerCoordinates(evt, DOM.svgCanvasContainer);
        const target = evt.target;
        const closestIntEl = target.closest('.shape,.line,.text-shape,.resize-handle,.connection-point,.line-handle,.line-center-handle');

        AppState.setIsDragging(false);
        AppState.setIsResizing(false);
        AppState.setIsDraggingLineEnd(null);
        AppState.setIsDraggingLineCenter(null);

        if (AppState.currentTool === 'text') {
            evt.preventDefault();
            const textLabelTarget = target.closest('.svg-text-label, .text-shape');
            let elementToEdit = null;
            let svgElementForBBox = null;
            if (textLabelTarget) {
                if (textLabelTarget.classList.contains('text-shape')) {
                    elementToEdit = AppState.shapes.find(s => s.element === textLabelTarget && s.type === 'textShape');
                    if (elementToEdit) svgElementForBBox = elementToEdit.element;
                } else {
                    const parentGroup = textLabelTarget.closest('g.shape');
                    const lineWithText = AppState.lines.find(l => l.textEl === textLabelTarget);
                    if (parentGroup) {
                        elementToEdit = AppState.shapes.find(s => s.element === parentGroup);
                        if (elementToEdit) svgElementForBBox = elementToEdit.shapeEl || elementToEdit.element;
                    } else if (lineWithText) {
                        elementToEdit = lineWithText;
                        if (elementToEdit) svgElementForBBox = elementToEdit.element;
                    }
                }
            }
            if (elementToEdit && svgElementForBBox) {
                showTextEditor(elementToEdit, svgElementForBBox);
            } else if (target === DOM.svgCanvas || target === DOM.svgCanvasContainer) {
                if (AppState.selectedElements.length > 0) clearSelectionsInternal(false);
                const newTextData = createTextShape(sPos.x, sPos.y, "New Text");
                clearSelectionsInternal(false);
                toggleSelectionInternal(newTextData.element);
                showTextEditor(newTextData, newTextData.element);
                saveState("create text");
            } else {
                clearSelectionsInternal(false);
            }
            return;
        }
        if (AppState.currentTool === 'rect' || AppState.currentTool === 'circle' || AppState.currentTool === 'ellipse') {
            evt.preventDefault();
            AppState.setIsDrawingShape(true);
            AppState.setShapeDrawStartPos({svgX: sPos.x, svgY: sPos.y, containerX: cPos.x, containerY: cPos.y});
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
                }
            } else if (closestIntEl?.classList.contains('line-handle')) {
                const pLEl = document.getElementById(closestIntEl.dataset.parentId);
                AppState.setActiveElementState(pLEl);
                if (AppState.activeElement && AppState.selectedElements.includes(AppState.activeElement)) {
                    AppState.setIsDraggingLineEnd({
                        lineData: AppState.lines.find(l => l.element === AppState.activeElement),
                        endType: closestIntEl.dataset.handleType
                    });
                    document.body.classList.add('dragging-line-end');
                }
            } else if (closestIntEl?.classList.contains('line-center-handle')) {
                const pLId = closestIntEl.dataset.parentId;
                AppState.setActiveElementState(document.getElementById(pLId));
                if (AppState.activeElement && AppState.selectedElements.includes(AppState.activeElement)) {
                    AppState.setIsDraggingLineCenter({lineData: AppState.lines.find(l => l.element === AppState.activeElement)});
                    AppState.setLineDragStartCoords({
                        x1: parseFloat(AppState.activeElement.getAttribute('x1')),
                        y1: parseFloat(AppState.activeElement.getAttribute('y1')),
                        x2: parseFloat(AppState.activeElement.getAttribute('x2')),
                        y2: parseFloat(AppState.activeElement.getAttribute('y2'))
                    });
                    AppState.setDragOffsetX(sPos.x);
                    AppState.setDragOffsetY(sPos.y);
                    document.body.style.cursor = 'grabbing';
                }
            } else if (target === DOM.svgCanvas || target === DOM.svgCanvasContainer) {
                AppState.setIsMarqueeSelecting(true);
                AppState.setMarqueeStartPos(cPos);
                DOM.selectionRectElement.style.left = AppState.marqueeStartPos.x + 'px';
                DOM.selectionRectElement.style.top = AppState.marqueeStartPos.y + 'px';
                DOM.selectionRectElement.style.width = '0px';
                DOM.selectionRectElement.style.height = '0px';
                DOM.selectionRectElement.style.display = 'block';
                if (!evt.shiftKey) clearSelectionsInternal(false);
            } else if (closestIntEl) {
                const mainEl = closestIntEl.closest('.shape,.line,.text-shape');
                if (mainEl) {
                    if (!AppState.selectedElements.includes(mainEl) && !evt.shiftKey) {
                        clearSelectionsInternal(false);
                        toggleSelectionInternal(mainEl);
                    } else if (evt.shiftKey) {
                        toggleSelectionInternal(mainEl);
                    }
                    AppState.setActiveElementState(mainEl);
                    if (AppState.selectedElements.includes(AppState.activeElement) && !mainEl.classList.contains('line')) {
                        AppState.setIsDragging(true);
                        AppState.setMultiDragInitialPositions([]);
                        if (AppState.selectedElements.length > 1) {
                            AppState.selectedElements.forEach(el => {
                                if (el.classList.contains('text-shape')) {
                                    AppState.multiDragInitialPositions.push({
                                        el: el,
                                        x: parseFloat(el.getAttribute('x')),
                                        y: parseFloat(el.getAttribute('y'))
                                    });
                                } else if (el.classList.contains('shape')) {
                                    const t = el.transform.baseVal.consolidate();
                                    AppState.multiDragInitialPositions.push({
                                        el: el,
                                        tx: t ? t.matrix.e : 0,
                                        ty: t ? t.matrix.f : 0
                                    });
                                }
                            });
                            AppState.setDragOffsetX(sPos.x);
                            AppState.setDragOffsetY(sPos.y);
                        } else {
                            if (AppState.activeElement.classList.contains('text-shape')) {
                                AppState.setDragOffsetX(sPos.x - parseFloat(AppState.activeElement.getAttribute('x')));
                                AppState.setDragOffsetY(sPos.y - parseFloat(AppState.activeElement.getAttribute('y')));
                            } else if (AppState.activeElement.classList.contains('shape')) {
                                const t = AppState.activeElement.transform.baseVal.consolidate();
                                const cT = t ? t.matrix : {e: 0, f: 0};
                                AppState.setDragOffsetX(sPos.x - cT.e);
                                AppState.setDragOffsetY(sPos.y - cT.f);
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
            const aTSG = target.closest('.shape:not(.text-shape)');
            const aCP = target.classList.contains('connection-point') ? target : null;
            if (aCP && aTSG) {
                const pSD = AppState.shapes.find(s => s.id === aTSG.id);
                if (pSD) {
                    const gT = pSD.element.transform.baseVal.consolidate();
                    const gM = gT ? gT.matrix : DOM.svgCanvas.createSVGMatrix();
                    let pt = DOM.svgCanvas.createSVGPoint();
                    pt.x = parseFloat(aCP.getAttribute('cx'));
                    pt.y = parseFloat(aCP.getAttribute('cy'));
                    const gAP = pt.matrixTransform(gM);
                    AppState.setLineStartPoint({
                        x: gAP.x,
                        y: gAP.y,
                        elementId: pSD.id,
                        anchorType: aCP.dataset.anchorType
                    });
                    const lineEl = createLineElement(AppState.lineStartPoint.x, AppState.lineStartPoint.y, sPos.x, sPos.y);
                    AppState.setTempLine(addLineData(lineEl, "Line", AppState.lineStartPoint));
                }
            } else {
                AppState.setLineStartPoint({x: sPos.x, y: sPos.y, elementId: null, anchorType: null});
                const lineEl = createLineElement(sPos.x, sPos.y, sPos.x, sPos.y);
                AppState.setTempLine(addLineData(lineEl, "Line", AppState.lineStartPoint));
            }
            return;
        }
    });

    DOM.svgCanvasContainer.addEventListener('pointermove', (evt) => {
        const sPos = getSvgCoordinates(evt, DOM.svgCanvas);
        const cPos = getContainerCoordinates(evt, DOM.svgCanvasContainer);
        if (AppState.isDrawingShape) {
            evt.preventDefault();
            const cContX = cPos.x;
            const cContY = cPos.y;
            const tRectX = Math.min(AppState.shapeDrawStartPos.containerX, cContX);
            const tRectY = Math.min(AppState.shapeDrawStartPos.containerY, cContY);
            const tRectW = Math.abs(cContX - AppState.shapeDrawStartPos.containerX);
            const tRectH = Math.abs(cContY - AppState.shapeDrawStartPos.containerY);
            DOM.tempDrawShapeElement.style.left = tRectX + 'px';
            DOM.tempDrawShapeElement.style.top = tRectY + 'px';
            DOM.tempDrawShapeElement.style.width = tRectW + 'px';
            DOM.tempDrawShapeElement.style.height = tRectH + 'px';
            return;
        }
        if (AppState.isMarqueeSelecting) {
            evt.preventDefault();
            const w = cPos.x - AppState.marqueeStartPos.x;
            const h = cPos.y - AppState.marqueeStartPos.y;
            DOM.selectionRectElement.style.width = Math.abs(w) + 'px';
            DOM.selectionRectElement.style.height = Math.abs(h) + 'px';
            DOM.selectionRectElement.style.left = (w < 0 ? cPos.x : AppState.marqueeStartPos.x) + 'px';
            DOM.selectionRectElement.style.top = (h < 0 ? cPos.y : AppState.marqueeStartPos.y) + 'px';
            return;
        }
        if (AppState.isResizing && AppState.activeElement) {
            evt.preventDefault();
            const sD = AppState.shapes.find(s => s.element === AppState.activeElement);
            if (!sD || !sD.shapeEl) return;
            const vSEl = sD.shapeEl;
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
                let x = parseFloat(vSEl.getAttribute('x')), y = parseFloat(vSEl.getAttribute('y')),
                    w = parseFloat(vSEl.getAttribute('width')), h = parseFloat(vSEl.getAttribute('height'));
                if (AppState.resizeHandleType.includes('e')) w += lDX;
                if (AppState.resizeHandleType.includes('w')) {
                    x += lDX;
                    w -= lDX;
                }
                if (AppState.resizeHandleType.includes('s')) h += lDY;
                if (AppState.resizeHandleType.includes('n')) {
                    y += lDY;
                    h -= lDY;
                }
                if (w > 10) {
                    vSEl.setAttribute('x', String(x));
                    vSEl.setAttribute('width', String(w));
                }
                if (h > 10) {
                    vSEl.setAttribute('y', String(y));
                    vSEl.setAttribute('height', String(h));
                }
            } else if (sD.type === 'circle') {
                const cx = parseFloat(vSEl.getAttribute('cx')), cy = parseFloat(vSEl.getAttribute('cy'));
                const dist = Math.hypot(lMPt.x - cx, lMPt.y - cy);
                if (dist > 5) vSEl.setAttribute('r', String(dist));
            } else if (sD.type === 'ellipse') {
                let rx = parseFloat(vSEl.getAttribute('rx')), ry = parseFloat(vSEl.getAttribute('ry'));
                if (AppState.resizeHandleType === 'n' || AppState.resizeHandleType === 's') ry = Math.abs(lMPt.y - parseFloat(vSEl.getAttribute('cy')));
                if (AppState.resizeHandleType === 'w' || AppState.resizeHandleType === 'e') rx = Math.abs(lMPt.x - parseFloat(vSEl.getAttribute('cx')));
                if (rx > 5) vSEl.setAttribute('rx', String(rx));
                if (ry > 5) vSEl.setAttribute('ry', String(ry));
            }
            AppState.setDragOffsetX(sPos.x);
            AppState.setDragOffsetY(sPos.y);
            addConnectionPoints(sD);
            addResizeHandles(sD);
            updateLineConnections(sD.id);
            updateShapeTextLabelPosition(sD);
            if (AppState.selectedElements.length === 1) updateInspector();
        } else if (AppState.isDraggingLineEnd && AppState.isDraggingLineEnd.lineData) {
            evt.preventDefault();
            const {lineData, endType} = AppState.isDraggingLineEnd;
            let cX1 = parseFloat(lineData.element.getAttribute('x1')),
                cY1 = parseFloat(lineData.element.getAttribute('y1'));
            let cX2 = parseFloat(lineData.element.getAttribute('x2')),
                cY2 = parseFloat(lineData.element.getAttribute('y2'));
            if (endType === 'start') {
                cX1 = sPos.x;
                cY1 = sPos.y;
            } else {
                cX2 = sPos.x;
                cY2 = sPos.y;
            }
            lineData.element.setAttribute('x1', String(cX1));
            lineData.element.setAttribute('y1', String(cY1));
            lineData.element.setAttribute('x2', String(cX2));
            lineData.element.setAttribute('y2', String(cY2));
            updateAllLineHandles(lineData);
            updateShapeTextLabelPosition(lineData);
            if (AppState.selectedElements.length === 1) updateInspector();
        } else if (AppState.isDraggingLineCenter && AppState.isDraggingLineCenter.lineData) {
            evt.preventDefault();
            const {lineData} = AppState.isDraggingLineCenter;
            const dX = sPos.x - AppState.dragOffsetX;
            const dY = sPos.y - AppState.dragOffsetY;
            const nX1 = AppState.lineDragStartCoords.x1 + dX;
            const nY1 = AppState.lineDragStartCoords.y1 + dY;
            const nX2 = AppState.lineDragStartCoords.x2 + dX;
            const nY2 = AppState.lineDragStartCoords.y2 + dY;
            lineData.element.setAttribute('x1', String(nX1));
            lineData.element.setAttribute('y1', String(nY1));
            lineData.element.setAttribute('x2', String(nX2));
            lineData.element.setAttribute('y2', String(nY2));
            updateAllLineHandles(lineData);
            updateShapeTextLabelPosition(lineData);
            if (lineData.startShapeId) {
                const sS = AppState.shapes.find(s => s.id === lineData.startShapeId);
                if (sS) sS.connections = sS.connections.filter(c => !(c.lineId === lineData.id && c.end === 'start'));
                lineData.startShapeId = null;
                lineData.startAnchor = null;
            }
            if (lineData.endShapeId) {
                const eS = AppState.shapes.find(s => s.id === lineData.endShapeId);
                if (eS) eS.connections = eS.connections.filter(c => !(c.lineId === lineData.id && c.end === 'end'));
                lineData.endShapeId = null;
                lineData.endAnchor = null;
            }
            if (AppState.selectedElements.length === 1) updateInspector();
        } else if (AppState.isDragging && (AppState.activeElement || AppState.selectedElements.length > 0)) {
            evt.preventDefault();
            if (AppState.selectedElements.length > 1 && AppState.multiDragInitialPositions.length > 0) {
                const dx = sPos.x - AppState.dragOffsetX;
                const dy = sPos.y - AppState.dragOffsetY;
                AppState.multiDragInitialPositions.forEach(item => {
                    const el = item.el;
                    if (el.classList.contains('text-shape')) {
                        const nX = item.x + dx, nY = item.y + dy;
                        el.setAttribute('x', String(nX));
                        el.setAttribute('y', String(nY));
                        Array.from(el.querySelectorAll('tspan')).forEach(ts => ts.setAttribute('x', String(nX)));
                    } else if (el.classList.contains('shape')) {
                        const nTX = item.tx + dx, nTY = item.ty + dy;
                        el.setAttribute('transform', `translate(${nTX},${nTY})`);
                        updateLineConnections(el.id);
                    }
                });
                if (AppState.selectedElements.length > 1) updateInspector();
            } else if (AppState.activeElement && !AppState.activeElement.classList.contains('line')) {
                if (AppState.activeElement.classList.contains('text-shape')) {
                    const nX = sPos.x - AppState.dragOffsetX, nY = sPos.y - AppState.dragOffsetY;
                    AppState.activeElement.setAttribute('x', String(nX));
                    AppState.activeElement.setAttribute('y', String(nY));
                    Array.from(AppState.activeElement.querySelectorAll('tspan')).forEach(ts => ts.setAttribute('x', String(nX)));
                } else if (AppState.activeElement.classList.contains('shape')) {
                    const sD = AppState.shapes.find(s => s.element === AppState.activeElement);
                    if (sD) {
                        const nX = sPos.x - AppState.dragOffsetX, nY = sPos.y - AppState.dragOffsetY;
                        AppState.activeElement.setAttribute('transform', `translate(${nX},${nY})`);
                        updateLineConnections(sD.id);
                    }
                }
                if (AppState.selectedElements.length === 1) updateInspector();
            }
        } else if (AppState.tempLine?.element) {
            evt.preventDefault();
            AppState.tempLine.element.setAttribute('x2', String(sPos.x));
            AppState.tempLine.element.setAttribute('y2', String(sPos.y));
            updateAllLineHandles(AppState.tempLine);
            updateShapeTextLabelPosition(AppState.tempLine);
        }
    });

    document.addEventListener('pointerup', (evt) => {
        let actionTakenForSaveState = null;
        if (AppState.isDrawingShape) {
            AppState.setIsDrawingShape(false);
            DOM.tempDrawShapeElement.style.display = 'none';
            const sEndPos = getSvgCoordinates(evt, DOM.svgCanvas);
            const sX = Math.min(AppState.shapeDrawStartPos.svgX, sEndPos.x);
            const sY = Math.min(AppState.shapeDrawStartPos.svgY, sEndPos.y);
            const w = Math.abs(sEndPos.x - AppState.shapeDrawStartPos.svgX);
            const h = Math.abs(sEndPos.y - AppState.shapeDrawStartPos.svgY);
            if (w > 5 && h > 5) {
                let nSD;
                let defTxt = "Shape";
                if (AppState.currentTool === 'rect') {
                    defTxt = "Rectangle";
                    nSD = createShape('rect', sX, sY, w, h, defTxt);
                } else if (AppState.currentTool === 'circle') {
                    defTxt = "Circle";
                    nSD = createShape('circle', sX, sY, w, h, defTxt);
                } else if (AppState.currentTool === 'ellipse') {
                    defTxt = "Oval";
                    nSD = createShape('ellipse', sX, sY, w, h, defTxt);
                }
                if (nSD) {
                    clearSelectionsInternal(false);
                    toggleSelectionInternal(nSD.element);
                }
            }
            AppState.setShapeDrawStartPos({svgX: 0, svgY: 0, containerX: 0, containerY: 0});
            actionTakenForSaveState = `create ${AppState.currentTool}`;
            setTool('select');
        }
        if (AppState.isMarqueeSelecting) {
            AppState.setIsMarqueeSelecting(false);
            DOM.selectionRectElement.style.display = 'none';
            const svgContRect = DOM.svgCanvasContainer.getBoundingClientRect();
            const mRectInCont = {
                x: parseFloat(DOM.selectionRectElement.style.left),
                y: parseFloat(DOM.selectionRectElement.style.top),
                width: parseFloat(DOM.selectionRectElement.style.width),
                height: parseFloat(DOM.selectionRectElement.style.height)
            };
            const elementsToCheck = [...AppState.shapes, ...AppState.lines];
            elementsToCheck.forEach(item => {
                const el = item.element;
                const elBBoxPage = el.getBoundingClientRect();
                const elContX = elBBoxPage.left - svgContRect.left + DOM.svgCanvasContainer.scrollLeft;
                const elContY = elBBoxPage.top - svgContRect.top + DOM.svgCanvasContainer.scrollTop;
                const elRectInCont = {x: elContX, y: elContY, width: elBBoxPage.width, height: elBBoxPage.height};
                if (rectsIntersect(mRectInCont, elRectInCont)) {
                    if (!AppState.selectedElements.includes(el)) toggleSelectionInternal(el);
                }
            });
            updateInspector();
        }
        if (AppState.isDragging) {
            actionTakenForSaveState = "drag element(s)";
            AppState.setIsDragging(false);
            AppState.setMultiDragInitialPositions([]);
        }
        if (AppState.isResizing) {
            actionTakenForSaveState = "resize element";
            AppState.setIsResizing(false);
            AppState.setResizeHandleType(null);
        }
        if (AppState.isDraggingLineCenter) {
            actionTakenForSaveState = "move line";
            AppState.setIsDraggingLineCenter(null);
            document.body.style.cursor = 'default';
        }
        if (AppState.isDraggingLineEnd?.lineData) {
            const {lineData, endType} = AppState.isDraggingLineEnd;
            const sPos = getSvgCoordinates(evt, DOM.svgCanvas);
            const targetShEl = document.elementFromPoint(evt.clientX, evt.clientY)?.closest('.shape:not(.text-shape)');
            let connected = false;
            if (endType === 'start' && lineData.startShapeId) {
                const oS = AppState.shapes.find(s => s.id === lineData.startShapeId);
                if (oS) oS.connections = oS.connections.filter(c => !(c.lineId === lineData.id && c.end === 'start'));
                lineData.startShapeId = null;
                lineData.startAnchor = null;
            } else if (endType === 'end' && lineData.endShapeId) {
                const oS = AppState.shapes.find(s => s.id === lineData.endShapeId);
                if (oS) oS.connections = oS.connections.filter(c => !(c.lineId === lineData.id && c.end === 'end'));
                lineData.endShapeId = null;
                lineData.endAnchor = null;
            }
            let fX, fY;
            if (targetShEl) {
                const sD = AppState.shapes.find(s => s.element === targetShEl);
                if (sD && sD.type !== 'textShape') {
                    const cP = getClosestPointOnShapeForLine(sD.element, sPos.x, sPos.y);
                    fX = cP.x;
                    fY = cP.y;
                    if (endType === 'start') {
                        lineData.startShapeId = sD.id;
                        lineData.startAnchor = cP.anchorType;
                        if (!sD.connections.find(c => c.lineId === lineData.id && c.end === 'start')) {
                            sD.connections.push({lineId: lineData.id, end: 'start'});
                        }
                    } else {
                        lineData.endShapeId = sD.id;
                        lineData.endAnchor = cP.anchorType;
                        if (!sD.connections.find(c => c.lineId === lineData.id && c.end === 'end')) {
                            sD.connections.push({lineId: lineData.id, end: 'end'});
                        }
                    }
                    connected = true;
                }
            }
            if (!connected) {
                fX = sPos.x;
                fY = sPos.y;
            }
            if (endType === 'start') {
                lineData.element.setAttribute('x1', String(fX));
                lineData.element.setAttribute('y1', String(fY));
            } else {
                lineData.element.setAttribute('x2', String(fX));
                lineData.element.setAttribute('y2', String(fY));
            }
            updateAllLineHandles(lineData);
            updateShapeTextLabelPosition(lineData);
            actionTakenForSaveState = "resize line";
            AppState.setIsDraggingLineEnd(null);
            document.body.classList.remove('dragging-line-end');
        }
        if (AppState.tempLine) {
            const sPos = getSvgCoordinates(evt, DOM.svgCanvas);
            const targetShEl = document.elementFromPoint(evt.clientX, evt.clientY)?.closest('.shape:not(.text-shape)');
            const lD = AppState.tempLine;
            let x2 = sPos.x, y2 = sPos.y;
            if (targetShEl) {
                const eSD = AppState.shapes.find(s => s.element === targetShEl);
                if (eSD && eSD.type !== 'textShape') {
                    const cP = getClosestPointOnShapeForLine(eSD.element, sPos.x, sPos.y);
                    x2 = cP.x;
                    y2 = cP.y;
                    lD.endShapeId = eSD.id;
                    lD.endAnchor = cP.anchorType;
                    if (!eSD.connections.find(c => c.lineId === lD.id && c.end === 'end')) {
                        eSD.connections.push({lineId: lD.id, end: 'end'});
                    }
                }
            }
            lD.element.setAttribute('x2', String(x2));
            lD.element.setAttribute('y2', String(y2));
            updateAllLineHandles(lD);
            updateShapeTextLabelPosition(lD);
            clearSelectionsInternal(false);
            toggleSelectionInternal(lD.element);
            actionTakenForSaveState = "create line";
            AppState.setTempLine(null);
            AppState.setLineStartPoint(null);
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
        if (AppState.currentTool === 'select') {
            let target = evt.target;
            if (target.classList.contains('line-center-handle') || target.classList.contains('line-handle')) {
                target = document.getElementById(target.dataset.parentId) || target;
            }
            target = target.closest('.shape,.line,.text-shape');
            if (target) {
                let elD, bboxEl;
                if (target.classList.contains('text-shape')) {
                    elD = AppState.shapes.find(s => s.element === target && s.type === 'textShape');
                    bboxEl = elD ? elD.element : null;
                } else if (target.classList.contains('shape')) {
                    elD = AppState.shapes.find(s => s.element === target);
                    bboxEl = elD ? (elD.shapeEl || elD.element) : null;
                } else if (target.classList.contains('line')) {
                    elD = AppState.lines.find(l => l.element === target);
                    bboxEl = elD ? elD.element : null;
                }
                if (elD && bboxEl) {
                    const tTarget = elD.textEl || (elD.type === 'textShape' ? elD.element : null);
                    if (tTarget) showTextEditor(elD, bboxEl);
                }
            }
        }
    });

    // --- Toolbar Event Listeners ---
    if (DOM.selectToolBtn) DOM.selectToolBtn.addEventListener('click', () => setTool('select'));
    if (DOM.textToolBtn) DOM.textToolBtn.addEventListener('click', () => setTool('text'));
    if (DOM.rectToolBtn) DOM.rectToolBtn.addEventListener('click', () => setTool('rect'));
    if (DOM.circleToolBtn) DOM.circleToolBtn.addEventListener('click', () => setTool('circle'));
    if (DOM.ovalToolBtn) DOM.ovalToolBtn.addEventListener('click', () => setTool('ellipse'));
    if (DOM.lineToolBtn) DOM.lineToolBtn.addEventListener('click', () => setTool('line'));

    if (DOM.joinToolBtn) DOM.joinToolBtn.addEventListener('click', () => {
        if (AppState.selectedElements.length === 2) {
            const lineEl = AppState.selectedElements.find(el => el.classList.contains('line'));
            const shapeEl = AppState.selectedElements.find(el => el.classList.contains('shape') && !el.classList.contains('text-shape') && !el.classList.contains('group'));
            if (lineEl && shapeEl) {
                const lineData = AppState.lines.find(l => l.element === lineEl);
                const shapeData = AppState.shapes.find(s => s.element === shapeEl);
                if (lineData && shapeData && shapeData.shapeEl) {
                    const x1 = parseFloat(lineEl.getAttribute('x1')), y1 = parseFloat(lineEl.getAttribute('y1')),
                        x2 = parseFloat(lineEl.getAttribute('x2')), y2 = parseFloat(lineEl.getAttribute('y2'));
                    const sBBox = getGlobalBBox(shapeData.element, DOM.svgCanvas);
                    const sCX = sBBox.x + sBBox.width / 2, sCY = sBBox.y + sBBox.height / 2;
                    const dStart = Math.hypot(x1 - sCX, y1 - sCY), dEnd = Math.hypot(x2 - sCX, y2 - sCY);
                    const endToConnect = (dStart < dEnd) ? 'start' : 'end';
                    const linePtToConnect = {
                        x: (endToConnect === 'start' ? x1 : x2),
                        y: (endToConnect === 'start' ? y1 : y2)
                    };
                    const cPt = getClosestPointOnShapeForLine(shapeData.element, linePtToConnect.x, linePtToConnect.y);
                    if (endToConnect === 'start') {
                        lineData.element.setAttribute('x1', String(cPt.x));
                        lineData.element.setAttribute('y1', String(cPt.y));
                        lineData.startShapeId = shapeData.id;
                        lineData.startAnchor = cPt.anchorType;
                        if (!shapeData.connections.find(c => c.lineId === lineData.id && c.end === 'start')) shapeData.connections.push({
                            lineId: lineData.id,
                            end: 'start'
                        });
                    } else {
                        lineData.element.setAttribute('x2', String(cPt.x));
                        lineData.element.setAttribute('y2', String(cPt.y));
                        lineData.endShapeId = shapeData.id;
                        lineData.endAnchor = cPt.anchorType;
                        if (!shapeData.connections.find(c => c.lineId === lineData.id && c.end === 'end')) shapeData.connections.push({
                            lineId: lineData.id,
                            end: 'end'
                        });
                    }
                    updateAllLineHandles(lineData);
                    updateShapeTextLabelPosition(lineData);
                    saveState("join line");
                    clearSelectionsInternal(false);
                    toggleSelectionInternal(lineEl);
                }
            }
        } else {
            alert("Select one line and one shape to join.");
        }
        setTool('select');
    });
    if (DOM.unjoinToolBtn) DOM.unjoinToolBtn.addEventListener('click', () => {
        if (AppState.selectedElements.length === 1 && AppState.selectedElements[0].classList.contains('line')) {
            const lineEl = AppState.selectedElements[0];
            const lineData = AppState.lines.find(l => l.element === lineEl);
            if (lineData) {
                let unjoined = false;
                if (lineData.startShapeId) {
                    const sS = AppState.shapes.find(s => s.id === lineData.startShapeId);
                    if (sS) sS.connections = sS.connections.filter(c => !(c.lineId === lineData.id && c.end === 'start'));
                    lineData.startShapeId = null;
                    lineData.startAnchor = null;
                    unjoined = true;
                }
                if (lineData.endShapeId) {
                    const eS = AppState.shapes.find(s => s.id === lineData.endShapeId);
                    if (eS) eS.connections = eS.connections.filter(c => !(c.lineId === lineData.id && c.end === 'end'));
                    lineData.endShapeId = null;
                    lineData.endAnchor = null;
                    unjoined = true;
                }
                if (unjoined) {
                    updateAllLineHandles(lineData);
                    saveState("unjoin line");
                }
            }
        } else {
            alert("Select a line to unjoin.");
        }
        setTool('select');
    });

    DOM.lineColorCtrl.addEventListener('input', (e) => {
        const nC = e.target.value;
        let ch = false;
        AppState.selectedElements.forEach(sel => {
            let vEl = sel;
            if (sel.classList.contains('line-center-handle') || sel.classList.contains('line-handle')) vEl = document.getElementById(sel.dataset.parentId);
            if (!vEl) return;
            if (vEl.classList.contains('line')) {
                vEl.setAttribute('stroke', nC);
                applyArrowStyle(vEl, vEl.hasAttribute('marker-end') ? 'end' : 'none');
                ch = true;
            } else if (vEl.classList.contains('shape') && !vEl.classList.contains('text-shape')) {
                const sV = vEl.querySelector('rect,circle,ellipse');
                if (sV) {
                    sV.setAttribute('stroke', nC);
                    ch = true;
                }
            }
        });
        if (ch) {
            saveState("change line/border color");
        } else {
            AppState.setNextStyle('lineColor', nC);
        }
    });
    DOM.fillColorCtrl.addEventListener('input', (e) => {
        const nC = e.target.value;
        let ch = false;
        AppState.selectedElements.forEach(sel => {
            if (sel.classList.contains('shape') && !sel.classList.contains('text-shape') && !sel.classList.contains('group')) {
                const sV = sel.querySelector('rect,circle,ellipse');
                if (sV) {
                    sV.setAttribute('fill', nC);
                    ch = true;
                }
            }
        });
        if (ch) {
            saveState("change shape fill");
        } else {
            AppState.setNextStyle('fillColor', nC);
        }
    });
    DOM.lineStyleCtrl.addEventListener('change', (e) => {
        const nS = e.target.value;
        let ch = false;
        AppState.selectedElements.forEach(sel => {
            let vL = sel;
            if (sel.classList.contains('line-center-handle') || sel.classList.contains('line-handle')) vL = document.getElementById(sel.dataset.parentId);
            if (vL?.classList.contains('line')) {
                applyLineStyle(vL, nS);
                ch = true;
            }
        });
        if (ch) {
            saveState("change line style");
        } else {
            AppState.setNextStyle('lineStyle', nS);
        }
    });
    DOM.arrowStyleCtrl.addEventListener('change', (e) => {
        const nS = e.target.value;
        let ch = false;
        AppState.selectedElements.forEach(sel => {
            let vL = sel;
            if (sel.classList.contains('line-center-handle') || sel.classList.contains('line-handle')) vL = document.getElementById(sel.dataset.parentId);
            if (vL?.classList.contains('line')) {
                applyArrowStyle(vL, nS);
                ch = true;
            }
        });
        if (ch) {
            saveState("change arrow style");
        } else {
            AppState.setNextStyle('arrowStyle', nS);
        }
    });
    if (DOM.textEditorSave) DOM.textEditorSave.addEventListener('click', saveTextEditInternal);
    if (DOM.textInputOverlayCloseBtn) DOM.textInputOverlayCloseBtn.addEventListener('click', hideTextEditorInternal);
    if (DOM.textEditorInput) {
        DOM.textEditorInput.addEventListener('keydown', (e) => {
            if (e.key === 'Escape') {
                hideTextEditorInternal();
            } else if (e.key === 'Enter' && (e.ctrlKey || e.metaKey || e.shiftKey)) {
                e.preventDefault();
                const cP = DOM.textEditorInput.selectionStart;
                const t = DOM.textEditorInput.value;
                DOM.textEditorInput.value = t.slice(0, cP) + '\n' + t.slice(cP);
                DOM.textEditorInput.selectionStart = DOM.textEditorInput.selectionEnd = cP + 1;
            } else if (e.key === 'Enter' && !e.shiftKey && !e.ctrlKey && !e.metaKey) {
                e.preventDefault();
                saveTextEditInternal();
            }
        });
        DOM.textEditorInput.addEventListener('blur', (e) => {
            setTimeout(() => {
                if (document.activeElement !== DOM.textEditorSave && document.activeElement !== DOM.textEditorInput && !DOM.textInputOverlay.classList.contains('hidden')) {
                    hideTextEditorInternal();
                }
            }, 100);
        });
    }
    DOM.fontFamilyInput.addEventListener('change', (e) => {
        const nF = e.target.value;
        if (AppState.selectedElements.length > 0) {
            applyTextStyles({fontFamily: nF});
        } else {
            AppState.setNextStyle('fontFamily', nF);
        }
    });
    DOM.fontSizeInput.addEventListener('change', (e) => {
        const nS = e.target.value + 'px';
        if (AppState.selectedElements.length > 0) {
            applyTextStyles({fontSize: nS});
        } else {
            AppState.setNextStyle('fontSize', parseInt(e.target.value));
        }
    });
    DOM.fontBoldBtn.addEventListener('click', () => {
        DOM.fontBoldBtn.classList.toggle('bg-blue-200');
        const iB = DOM.fontBoldBtn.classList.contains('bg-blue-200');
        if (AppState.selectedElements.length > 0) {
            applyTextStyles({fontWeight: iB ? 'bold' : 'normal'});
        } else {
            AppState.setNextStyle('fontBold', iB);
        }
    });
    DOM.fontItalicBtn.addEventListener('click', () => {
        DOM.fontItalicBtn.classList.toggle('bg-blue-200');
        const iI = DOM.fontItalicBtn.classList.contains('bg-blue-200');
        if (AppState.selectedElements.length > 0) {
            applyTextStyles({fontStyle: iI ? 'italic' : 'normal'});
        } else {
            AppState.setNextStyle('fontItalic', iI);
        }
    });
    DOM.fontColorInput.addEventListener('input', (e) => {
        const nC = e.target.value;
        if (AppState.selectedElements.length > 0) {
            applyTextStyles({fill: nC});
        } else {
            AppState.setNextStyle('fontColor', nC);
        }
    });
    DOM.zoomSlider.addEventListener('input', (e) => {
        AppState.setCurrentZoom(parseFloat(e.target.value));
        DOM.svgCanvas.style.transform = `scale(${AppState.currentZoom})`;
        DOM.zoomValueDisplay.textContent = `${Math.round(AppState.currentZoom * 100)}%`;
    });
    DOM.toggleTextVisibilityCheckbox.addEventListener('change', (e) => {
        const iH = e.target.checked;
        DOM.svgCanvas.querySelectorAll('.svg-text-label,.text-shape').forEach(tEl => tEl.classList.toggle('hidden-text', iH));
        saveState(iH ? "hide all text" : "show all text");
    });
    // if (DOM.bringForwardBtn) DOM.bringForwardBtn.addEventListener('click', () => {
    //     if (AppState.selectedElements.length === 1) {
    //         const el = AppState.selectedElements[0];
    //         const p = el.parentNode;
    //         if (p && el.nextSibling) {
    //             p.insertBefore(el, el.nextSibling.nextSibling);
    //         } else if (p) {
    //             p.appendChild(el);
    //         }
    //         if (el.classList.contains('line')) {
    //             const lD = AppState.lines.find(l => l.id === el.id);
    //             if (lD) {
    //                 if (lD.centerHandleElement) DOM.svgCanvas.appendChild(lD.centerHandleElement);
    //                 DOM.svgCanvas.querySelectorAll(`.line-handle[data-parent-id='${el.id}']`).forEach(h => DOM.svgCanvas.appendChild(h));
    //             }
    //         }
    //         saveState("bring forward");
    //         if (AppState.selectedElements.length === 1) updateInspector();
    //     }
    // });
    if(DOM.bringForwardBtn)DOM.bringForwardBtn.addEventListener('click',()=>{ //
        if(AppState.selectedElements.length===1){
            const el=AppState.selectedElements[0];
            const p=el.parentNode;
            if(p&&el.nextSibling){p.insertBefore(el,el.nextSibling.nextSibling);}
            else if(p){p.appendChild(el);}
            if(el.classList.contains('line')){
                const lD=AppState.lines.find(l=>l.id===el.id);
                if(lD){
                    if(lD.centerHandleElement)DOM.svgCanvas.appendChild(lD.centerHandleElement);
                    DOM.svgCanvas.querySelectorAll(`.line-handle[data-parent-id='${el.id}']`).forEach(h=>DOM.svgCanvas.appendChild(h));
                }
            }
            saveState("bring forward"); //
            if(AppState.selectedElements.length===1)updateInspector(); //
        }
    });
    if(DOM.bringForwardBtn) DOM.bringForwardBtn.addEventListener('click', () => {
        if (AppState.selectedElements.length === 1) {
            const el = AppState.selectedElements[0];
            const p = el.parentNode;
            if (p && el.nextSibling) { p.insertBefore(el, el.nextSibling.nextSibling); }
            else if (p) { p.appendChild(el); }
            if (el.classList.contains('line')) {
                const lD = AppState.lines.find(l => l.id === el.id);
                if (lD) {
                    if (lD.centerHandleElement) DOM.svgCanvas.appendChild(lD.centerHandleElement);
                    DOM.svgCanvas.querySelectorAll(`.line-handle[data-parent-id='${el.id}']`).forEach(h => DOM.svgCanvas.appendChild(h));
                }
            }
            saveState("bring forward"); //
            if(AppState.selectedElements.length === 1) updateInspector(); //
        }

        // Add this section to close the dropdown:
        if (DOM.bringForwardBtn) { // Ensure the button reference is valid
            const dropdownContent = DOM.bringForwardBtn.closest('.dropdown-content');
            if (dropdownContent) {
                dropdownContent.style.display = 'none';
            }
        }
    });
    if (DOM.sendBackwardBtn) DOM.sendBackwardBtn.addEventListener('click', () => {
        if (AppState.selectedElements.length === 1) {
            const el = AppState.selectedElements[0];
            const p = el.parentNode;
            const defs = DOM.svgCanvas.querySelector('defs');
            if (p && el.previousSibling && el.previousSibling !== defs) {
                p.insertBefore(el, el.previousSibling);
            }
            if (el.classList.contains('line')) {
                const lD = AppState.lines.find(l => l.id === el.id);
                const firstElementAfterDefs = (defs && defs.nextSibling) ? defs.nextSibling : DOM.svgCanvas.firstChild;
                if (lD) {
                    DOM.svgCanvas.querySelectorAll(`.line-handle[data-parent-id='${el.id}']`).forEach(h => DOM.svgCanvas.insertBefore(h, firstElementAfterDefs));
                    if (lD.centerHandleElement) DOM.svgCanvas.insertBefore(lD.centerHandleElement, firstElementAfterDefs);
                }
            }
            saveState("send backward");
            if (AppState.selectedElements.length === 1) updateInspector();
        }
    });
    if (DOM.deleteBtn) DOM.deleteBtn.addEventListener('click', () => {
        if (AppState.selectedElements.length > 0) {
            [...AppState.selectedElements].forEach(el => {
                let elToRemove = el, visElForData = el;
                if (el.classList.contains('line-center-handle') || el.classList.contains('line-handle')) {
                    visElForData = document.getElementById(el.dataset.parentId) || el;
                }
                removeElementDataInternal(visElForData);
                if (el.parentNode) el.remove();
                if (visElForData !== el && visElForData.parentNode) visElForData.remove();
            });
            saveState("delete elements");
        }
        clearSelectionsInternal(false);
    });

    document.addEventListener('keydown', (e) => {
        if (document.activeElement === DOM.svgCodeEditor || document.activeElement === DOM.textEditorInput) {
            if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'g') {
            } else {
                return;
            }
        }
        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
            e.preventDefault();
            undo();
        } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
            e.preventDefault();
            redo();
        } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'g' && !e.shiftKey) {
            e.preventDefault();
            groupSelectedElements();
        } else if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'g') {
            e.preventDefault();
            ungroupSelectedElements();
        } else if (e.key === 'Delete' || e.key === 'Backspace') {
            if (AppState.selectedElements.length > 0 && document.activeElement.tagName !== 'TEXTAREA' && document.activeElement.tagName !== 'INPUT') {
                e.preventDefault();
                DOM.deleteBtn.click();
            }
        } else if (e.key.toLowerCase() === 'v') {
            setTool('select');
        } else if (e.key.toLowerCase() === 't') {
            setTool('text');
        } else if (e.key.toLowerCase() === 'r') {
            setTool('rect');
        } else if (e.key.toLowerCase() === 'c') {
            setTool('circle');
        } else if (e.key.toLowerCase() === 'e') {
            setTool('oval');
        } else if (e.key.toLowerCase() === 'l') {
            setTool('line');
        } else if (e.key.toLowerCase() === 'j') {
            if (DOM.joinToolBtn) DOM.joinToolBtn.click();
        } else if (e.key.toLowerCase() === 'u') {
            if (DOM.unjoinToolBtn) DOM.unjoinToolBtn.click();
        }
    });
    if (DOM.undoBtn) DOM.undoBtn.addEventListener('click', undo);
    if (DOM.redoBtn) DOM.redoBtn.addEventListener('click', redo);

    if (DOM.modalConfirmBtn) DOM.modalConfirmBtn.addEventListener('click', () => {
        if (AppState.currentModalActionObject.action) {
            try {
                AppState.currentModalActionObject.action(); // Execute the stored action
            } catch (error) {
                console.error("Error during modal confirmation action:", error);
                // Provide feedback to the user about the error
                alert("An error occurred while performing the action. The diagram might be corrupted or an unexpected issue happened. The application will attempt to recover.");
            }
        }
        // Always hide the modal and clear the action, even if the action failed
        if (DOM.confirmationModal) DOM.confirmationModal.classList.add('hidden');
        AppState.currentModalActionObject.action = null; // Clear the action
    });

    if (DOM.modalCancelBtn) DOM.modalCancelBtn.addEventListener('click', () => {
        if (DOM.confirmationModal) DOM.confirmationModal.classList.add('hidden');
        AppState.currentModalActionObject.action = null; // Clear the action
        if (DOM.diagramExamplesSelect) DOM.diagramExamplesSelect.value = ""; // Reset select if canceled
    });

    if (DOM.applySvgChangesBtn) DOM.applySvgChangesBtn.addEventListener('click', () => {
        if (AppState.selectedElements.length === 1) {
            let cSelEl = AppState.selectedElements[0];
            const isTxtSh = cSelEl.classList.contains('text-shape');
            const isShGrp = cSelEl.classList.contains('shape') && !isTxtSh;
            const isLn = cSelEl.classList.contains('line');
            let elD = isTxtSh ? AppState.shapes.find(s => s.element === cSelEl && s.type === 'textShape') : (isShGrp ? AppState.shapes.find(s => s.element === cSelEl) : (isLn ? AppState.lines.find(l => l.element === cSelEl) : null));
            if (!elD) {
                alert("Element data not found.");
                return;
            }
            const nSvgStr = DOM.svgCodeEditor.value;
            try {
                const p = new DOMParser();
                const sDoc = p.parseFromString(nSvgStr, "image/svg+xml");
                const nEl = sDoc.documentElement;
                if (!nEl || nEl.nodeName === 'parsererror') {
                    alert("Error parsing SVG.");
                    return;
                }
                if (nEl.tagName.toLowerCase() !== elD.element.tagName.toLowerCase() || nEl.id !== elD.id) {
                    alert("Cannot change tag or ID.");
                    DOM.svgCodeEditor.value = formatSVG(cSelEl.outerHTML);
                    return;
                }
                cSelEl.parentNode.replaceChild(nEl, cSelEl);
                elD.element = nEl;
                AppState.selectedElements[0] = nEl;
                if (AppState.activeElement === cSelEl) AppState.setActiveElementState(nEl);
                if (isTxtSh) {
                    nEl.classList.add('text-shape', 'draggable');
                    elD.textEl = nEl;
                    elD.textContent = Array.from(nEl.querySelectorAll('tspan')).map(t => t.textContent).join('\n') || nEl.textContent;
                } else if (isShGrp) {
                    nEl.classList.add('shape', 'draggable');
                    elD.shapeEl = nEl.querySelector('rect,circle,ellipse');
                    elD.textEl = nEl.querySelector('text.svg-text-label');
                    if (elD.textEl) elD.textContent = Array.from(elD.textEl.querySelectorAll('tspan')).map(t => t.textContent).join('\n') || elD.textEl.textContent;
                    if (elD.type !== 'group') {
                        nEl.querySelectorAll('.connection-point,.resize-handle').forEach(p => p.remove());
                        addConnectionPoints(elD);
                        addResizeHandles(elD);
                        updateLineConnections(elD.id);
                    }
                } else if (isLn) {
                    nEl.classList.add('line', 'connectable');
                    elD.textEl = DOM.svgCanvas.querySelector(`text.svg-text-label[data-line-id="${nEl.id}"]`);
                    if (elD.textEl) elD.textContent = Array.from(elD.textEl.querySelectorAll('tspan')).map(t => t.textContent).join('\n') || elD.textEl.textContent;
                    recreateLineHandles(elD);
                    if (AppState.selectedElements[0].classList.contains('selected')) {
                        if (elD.centerHandleElement) elD.centerHandleElement.style.visibility = 'visible';
                        DOM.svgCanvas.querySelectorAll(`.line-handle[data-parent-id="${elD.id}"]`).forEach(h => h.style.visibility = 'visible');
                    }
                }
                updateShapeTextLabelPosition(elD);
                clearSelectionsInternal(false);
                toggleSelectionInternal(nEl);
                saveState("apply SVG changes");
                alert("SVG changes applied.");
            } catch (e) {
                alert("Error applying SVG: " + e.message);
                DOM.svgCodeEditor.value = formatSVG(elD.element.outerHTML);
            }
        }
    });
    DOM.inspectorResizeHandle.addEventListener('pointerdown', (e) => {
        AppState.setIsResizingInspector(true);
        AppState.setInspectorResizeStartY(e.clientY);
        AppState.setInspectorStartHeight(DOM.svgInspectorPane.offsetHeight);
        document.body.style.cursor = 'ns-resize';
        e.preventDefault();
    });

    function initializeElementsFromSVG(isImportOrRestore = false) {
        if (!isImportOrRestore && DOM.svgCanvas.querySelectorAll(':scope > *:not(defs)').length === 0 && AppState.historyStack.length === 0) {
            const defaultKey = 'neuralNetwork';
            if (diagramExamplesData[defaultKey]) {
                const p = new DOMParser();
                const svgString = diagramExamplesData[defaultKey];
                if (typeof svgString !== 'string') {
                    console.error("Default diagram example data for key:", defaultKey, "is not a string.");
                    alert("Error: The default diagram example data is invalid.");
                    return;
                }
                const sD = p.parseFromString(`<svg xmlns="${AppState.SVG_NAMESPACE}">${svgString}</svg>`, "image/svg+xml");
                if (sD.getElementsByTagName("parsererror").length > 0 || !sD.documentElement) {
                    console.error("Error parsing SVG for default example:", defaultKey, sD.getElementsByTagName("parsererror")[0]?.textContent);
                    alert("Error loading default diagram example: The SVG data appears to be corrupted.");
                    return;
                }
                Array.from(sD.documentElement.children).forEach(el => DOM.svgCanvas.appendChild(el.cloneNode(true)));
            }
        }
        const exShapeIds = new Set(AppState.shapes.map(s => s.id));
        const exLineIds = new Set(AppState.lines.map(l => l.id));
        DOM.svgCanvas.querySelectorAll(':scope > g.shape.draggable, :scope > text.text-shape.draggable, :scope > rect.shape.draggable').forEach(el => {
            if (!el.id) el.id = generateId(el.classList.contains('text-shape') ? 'textshape' : (el.tagName.toLowerCase() === 'rect' ? 'rect_imp' : 'group_imp'));
            if (exShapeIds.has(el.id) && isImportOrRestore) return;
            let txt = "";
            const tElInG = el.querySelector('text.svg-text-label');
            if (el.classList.contains('text-shape')) {
                const tsp = el.querySelectorAll('tspan');
                txt = (tsp.length > 0) ? Array.from(tsp).map(t => t.textContent).join('\n') : el.textContent;
                addShapeData(el, null, 'textShape', txt);
            } else if (el.tagName.toLowerCase() === 'rect' && el.classList.contains('shape')) {
                txt = tElInG ? (Array.from(tElInG.querySelectorAll('tspan')).map(t => t.textContent).join('\n') || tElInG.textContent) : "";
                addShapeData(el, el, 'rect', txt);
            } else if (el.tagName.toLowerCase() === 'g') {
                const sEl = el.querySelector('rect, circle, ellipse');
                if (sEl) {
                    const type = sEl.tagName.toLowerCase();
                    txt = tElInG ? (Array.from(tElInG.querySelectorAll('tspan')).map(t => t.textContent).join('\n') || tElInG.textContent) : "";
                    addShapeData(el, sEl, type, txt);
                } else if (el.classList.contains('group')) {
                    txt = tElInG ? (Array.from(tElInG.querySelectorAll('tspan')).map(t => t.textContent).join('\n') || tElInG.textContent) : "";
                    const gD = addShapeData(el, null, 'group', txt);
                    gD.children = Array.from(el.children).filter(c => c.id && (AppState.shapes.find(s => s.id === c.id) || AppState.lines.find(l => l.id === c.id))).map(c => c.id);
                }
            }
        });
        DOM.svgCanvas.querySelectorAll(':scope > line.line.connectable, :scope > path.line.connectable').forEach(lEl => {
            if (!lEl.id) lEl.id = generateId('line_imp');
            if (exLineIds.has(lEl.id) && isImportOrRestore) return;
            const tEl = DOM.svgCanvas.querySelector(`text.svg-text-label[data-line-id="${lEl.id}"]`);
            let txt = "";
            if (tEl) {
                const tsp = tEl.querySelectorAll('tspan');
                txt = (tsp.length > 0) ? Array.from(tsp).map(t => t.textContent).join('\n') : tEl.textContent;
            }
            if (!lEl.getAttribute('stroke')) lEl.setAttribute('stroke', AppState.nextLineColor);
            addLineData(lEl, txt);
        });
        AppState.shapes.forEach(s => {
            if (s.type !== 'textShape' && s.type !== 'group') updateLineConnections(s.id);
        });
        if (!isImportOrRestore && AppState.historyStack.length === 0) saveState("initial diagram load");
    }

    function loadDiagramExample(key) {
        if (!diagramExamplesData[key]) {
            if (DOM.diagramExamplesSelect) DOM.diagramExamplesSelect.value = "";
            return;
        }
        const load = () => {
            clearCanvasAndStateInternal(false);
            const p = new DOMParser();
            const svgString = diagramExamplesData[key];

            if (typeof svgString !== 'string') {
                console.error("Diagram example data for key:", key, "is not a string.");
                alert("Error: The selected diagram example data is invalid.");
                if (DOM.diagramExamplesSelect) DOM.diagramExamplesSelect.value = "";
                return;
            }
            const sD = p.parseFromString(`<svg xmlns="${AppState.SVG_NAMESPACE}">${svgString}</svg>`, "image/svg+xml");

            if (sD.getElementsByTagName("parsererror").length > 0 || !sD.documentElement) {
                console.error("Error parsing SVG for example:", key, sD.getElementsByTagName("parsererror")[0]?.textContent);
                alert("Error loading diagram example: The SVG data appears to be corrupted.");
                if (DOM.diagramExamplesSelect) DOM.diagramExamplesSelect.value = "";
                return;
            }

            Array.from(sD.documentElement.children).forEach(el => DOM.svgCanvas.appendChild(el.cloneNode(true)));
            initializeElementsFromSVG(true);
            saveState(`load example ${key}`);
            updateInspector();
            updateHistoryButtons();
            updateTextControlsForSelected();
            if (DOM.diagramExamplesSelect) DOM.diagramExamplesSelect.value = "";
        };

        if (AppState.historyStack.length > 0 || DOM.svgCanvas.querySelectorAll(':scope >*:not(defs)').length > 0) {
            showConfirmationModal(DOM.modalMessage, DOM.confirmationModal, AppState.currentModalActionObject, "Replace current diagram?", load);
        } else {
            try {
                load();
            } catch (error) {
                console.error("Error loading diagram example directly:", error);
                alert("An error occurred while loading the diagram.");
            }
        }
    }

    if (DOM.diagramExamplesSelect) DOM.diagramExamplesSelect.addEventListener('change', (e) => {
        const sel = e.target.value;
        if (sel) loadDiagramExample(sel);
    });
    if (DOM.exportSVGBtn) DOM.exportSVGBtn.addEventListener('click', () => {
        const selStore = [...AppState.selectedElements];
        clearSelectionsInternal(false);
        const hToRemove = [];
        DOM.svgCanvas.querySelectorAll('.line-handle,.line-center-handle').forEach(h => {
            hToRemove.push({el: h, parent: h.parentNode, nextSibling: h.nextSibling});
            h.remove();
        });
        const svgData = new XMLSerializer().serializeToString(DOM.svgCanvas);
        hToRemove.forEach(hI => {
            if (hI.parent) {
                if (hI.nextSibling && hI.nextSibling.parentNode === hI.parent) hI.parent.insertBefore(hI.el, hI.nextSibling); else hI.parent.appendChild(hI.el);
            }
        });
        const blob = new Blob([svgData], {type: 'image/svg+xml;charset=utf-8'});
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'diagram.svg';
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
        selStore.forEach(el => {
            if (document.getElementById(el.id)) toggleSelectionInternal(el);
        });
    });
    if (DOM.exportJSONBtn) DOM.exportJSONBtn.addEventListener('click', () => {
        const expD = {
            shapes: AppState.shapes.map(s => ({
                id: s.id,
                type: s.type,
                svgString: s.element.outerHTML,
                textContent: s.textContent, ...(s.type === 'group' && {childrenIds: s.children || []})
            })),
            lines: AppState.lines.map(l => ({
                id: l.id,
                startShapeId: l.startShapeId,
                endShapeId: l.endShapeId,
                startAnchor: l.startAnchor,
                endAnchor: l.endAnchor,
                svgString: l.element.outerHTML,
                textContent: l.textContent
            }))
        };
        const jsonD = JSON.stringify(expD, null, 2);
        const blob = new Blob([jsonD], {type: 'application/json;charset=utf-8'});
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'diagram_data.json';
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
    });
    if (DOM.importSVGFileBtn) DOM.importSVGFileBtn.addEventListener('change', function (evt) {
        const f = evt.target.files[0];
        if (!f) return;
        const imp = () => {
            const r = new FileReader();
            r.onload = function (e_r) {
                clearCanvasAndStateInternal(false);
                const p = new DOMParser();
                const sD = p.parseFromString(e_r.target.result, "image/svg+xml");
                const iC = sD.documentElement;
                Array.from(iC.children).forEach(el => {
                    if (el.tagName.toLowerCase() === 'defs') {
                        const mD = DOM.svgCanvas.querySelector('defs');
                        if (mD) Array.from(el.children).forEach(dC => mD.appendChild(dC.cloneNode(true))); else DOM.svgCanvas.insertBefore(el.cloneNode(true), DOM.svgCanvas.firstChild);
                    } else DOM.svgCanvas.appendChild(el.cloneNode(true));
                });
                initializeElementsFromSVG(true);
                saveState("import SVG");
                alert("SVG loaded.");
            };
            r.readAsText(f);
            DOM.importSVGFileBtn.value = null;
        };
        if (AppState.historyStack.length > 0 || DOM.svgCanvas.querySelectorAll(':scope >*:not(defs)').length > 0) {
            showConfirmationModal(DOM.modalMessage, DOM.confirmationModal, AppState.currentModalActionObject, "Importing SVG will replace current diagram?", imp);
        } else {
            imp();
        }
    });
    if (DOM.importJSONFileBtn) DOM.importJSONFileBtn.addEventListener('change', function (evt) {
        const f = evt.target.files[0];
        if (!f) return;
        const imp = () => {
            const r = new FileReader();
            r.onload = function (e_r) {
                try {
                    const iD = JSON.parse(e_r.target.result);
                    clearCanvasAndStateInternal(false);
                    if (iD.shapes) {
                        iD.shapes.forEach(sD => {
                            const tD = document.createElement('div');
                            tD.innerHTML = sD.svgString;
                            const iEl = tD.firstChild;
                            if (iEl) {
                                DOM.svgCanvas.appendChild(iEl);
                                let sDI;
                                if (sD.type === 'textShape') {
                                    sDI = addShapeData(iEl, null, 'textShape', sD.textContent);
                                } else if (iEl.tagName.toLowerCase() === 'g') {
                                    const sEl = iEl.querySelector('rect,circle,ellipse');
                                    if (sD.type === 'group') {
                                        sDI = addShapeData(iEl, null, 'group', sD.textContent || "");
                                        sDI.children = sD.childrenIds || [];
                                    } else if (sEl) {
                                        sDI = addShapeData(iEl, sEl, sD.type, sD.textContent);
                                    }
                                }
                                if (sDI && sDI.id !== sD.id) {
                                    iEl.id = sD.id;
                                    sDI.id = sD.id;
                                }
                            }
                        });
                    }
                    if (iD.lines) {
                        iD.lines.forEach(lD => {
                            const tD = document.createElement('div');
                            tD.innerHTML = lD.svgString;
                            const lEl = tD.firstChild;
                            if (lEl && (lEl.tagName.toLowerCase() === 'line' || lEl.tagName.toLowerCase() === 'path')) {
                                const sI = lD.startShapeId ? {
                                    elementId: lD.startShapeId,
                                    anchorType: lD.startAnchor
                                } : null;
                                const eI = lD.endShapeId ? {elementId: lD.endShapeId, anchorType: lD.endAnchor} : null;
                                const nLD = addLineData(lEl, lD.textContent, sI, eI);
                                if (lD.textContent && !nLD.textEl) {
                                    nLD.textEl = createTextLabel(lD.textContent, 0, 0, nLD.id);
                                    DOM.svgCanvas.appendChild(nLD.textEl);
                                    updateShapeTextLabelPosition(nLD);
                                }
                                if (nLD.id !== lD.id) {
                                    nLD.id = lD.id;
                                    lEl.id = lD.id;
                                    if (nLD.centerHandleElement) {
                                        nLD.centerHandleElement.id = lD.id + "_centerhandle";
                                        nLD.centerHandleElement.dataset.parentId = lD.id;
                                    }
                                    DOM.svgCanvas.querySelectorAll(`.line-handle[data-parent-id="${nLD.id}"]`).forEach(h => h.dataset.parentId = lD.id);
                                    if (nLD.textEl) nLD.textEl.dataset.lineId = lD.id;
                                }
                            }
                        });
                    }
                    AppState.shapes.forEach(s => {
                        if (s.type !== 'textShape' && s.type !== 'group') updateLineConnections(s.id);
                    });
                    saveState("import JSON");
                    alert("JSON imported.");
                } catch (err) {
                    alert("Error importing JSON: " + err.message);
                }
            };
            r.readAsText(f);
            DOM.importJSONFileBtn.value = null;
        };
        if (AppState.historyStack.length > 0 || DOM.svgCanvas.querySelectorAll(':scope >*:not(defs)').length > 0) {
            showConfirmationModal(DOM.modalMessage, DOM.confirmationModal, AppState.currentModalActionObject, "Importing JSON will replace current diagram?", imp);
        } else {
            imp();
        }
    });

    if (DOM.groupElementsBtn) DOM.groupElementsBtn.addEventListener('click', groupSelectedElements);
    if (DOM.ungroupElementsBtn) DOM.ungroupElementsBtn.addEventListener('click', ungroupSelectedElements);
    if (DOM.alignLeftBtn) DOM.alignLeftBtn.addEventListener('click', () => alignElements('left'));
    if (DOM.alignCenterHorizontalBtn) DOM.alignCenterHorizontalBtn.addEventListener('click', () => alignElements('center'));
    if (DOM.alignRightBtn) DOM.alignRightBtn.addEventListener('click', () => alignElements('right'));
    if (DOM.alignTopBtn) DOM.alignTopBtn.addEventListener('click', () => alignElements('top'));
    if (DOM.alignMiddleVerticalBtn) DOM.alignMiddleVerticalBtn.addEventListener('click', () => alignElements('middle'));
    if (DOM.alignBottomBtn) DOM.alignBottomBtn.addEventListener('click', () => alignElements('bottom'));
    if (DOM.distributeHorizontalBtn) DOM.distributeHorizontalBtn.addEventListener('click', () => distributeElements('horizontal'));
    if (DOM.distributeVerticalBtn) DOM.distributeVerticalBtn.addEventListener('click', () => distributeElements('vertical'));

    // Initial Setup
    setTool('select');
    try {
        initializeElementsFromSVG();
    } catch (error) {
        console.error("Error during initial diagram loading:", error);
        alert("There was an error initializing the application. Please refresh the page.");
    }
    updateInspector();
    updateTextControlsForSelected();
    updateHistoryButtons();
});