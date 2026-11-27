// import_export.js
import * as AppState from './state.js';
import * as DOM from './dom.js';
import { generateId } from './utils.js';
import { normalizeImportedJSON } from './bernio-engine.js';

export function importSVG(svgString, mainSetupExports) {
    const {
        clearCanvasAndStateInternal,
        initializeElementsFromSVG,
        saveState,
        updateInspector,
        updateTextControlsForSelected,
        showConfirmationModal
    } = mainSetupExports;

    clearCanvasAndStateInternal(false);
    const parser = new DOMParser();
    const doc = parser.parseFromString(svgString, 'image/svg+xml');
    const importedSvgRoot = doc.documentElement;

    if (doc.getElementsByTagName('parsererror').length > 0) {
        console.error('Error parsing SVG file:', doc.getElementsByTagName('parsererror')[0].textContent);
        if (showConfirmationModal && DOM.modalMessage && DOM.confirmationModal && AppState.currentModalActionObject) {
            showConfirmationModal(
                DOM.modalMessage,
                DOM.confirmationModal,
                AppState.currentModalActionObject,
                'Error parsing SVG file. Please check the file format.',
                () => {
                    if (DOM.confirmationModal) DOM.confirmationModal.classList.add('hidden');
                }
            );
            if (DOM.modalConfirmBtn) DOM.modalConfirmBtn.textContent = 'OK';
            if (DOM.modalCancelBtn) DOM.modalCancelBtn.classList.add('hidden');
        }
        return false;
    }

    const currentDefs = DOM.svgCanvas.querySelector('defs');
    const importedDefs = importedSvgRoot.querySelector('defs');
    if (importedDefs && currentDefs) {
        Array.from(importedDefs.children).forEach((importedDefChild) => {
            if (importedDefChild.id && !currentDefs.querySelector(`#${CSS.escape(importedDefChild.id)}`)) {
                currentDefs.appendChild(importedDefChild.cloneNode(true));
            } else if (!importedDefChild.id) {
                currentDefs.appendChild(importedDefChild.cloneNode(true));
            }
        });
    } else if (importedDefs && !currentDefs) {
        DOM.svgCanvas.insertBefore(importedDefs.cloneNode(true), DOM.svgCanvas.firstChild);
    }

    const elementsToProcess = [];
    Array.from(importedSvgRoot.childNodes).forEach((node) => {
        if (node.nodeType === 1 && node.tagName.toLowerCase() !== 'defs') {
            elementsToProcess.push(node.cloneNode(true));
        }
    });

    const adaptedElements = [];
    elementsToProcess.forEach((el) => {
        let currentElement = el;
        const tagName = currentElement.tagName.toLowerCase();

        if (!currentElement.id) {
            currentElement.id = generateId(tagName);
        }

        if (['rect', 'circle', 'ellipse'].includes(tagName)) {
            if (!currentElement.closest('g.shape')) {
                const groupId = generateId('group_' + tagName);
                const gEl = document.createElementNS(AppState.SVG_NAMESPACE, 'g');
                gEl.id = groupId;
                gEl.classList.add('shape', 'draggable', tagName);

                const originalTransformStr = currentElement.getAttribute('transform');
                currentElement.removeAttribute('transform');

                if (tagName === 'rect') {
                    const x = parseFloat(currentElement.getAttribute('x') || 0);
                    const y = parseFloat(currentElement.getAttribute('y') || 0);
                    const width = parseFloat(currentElement.getAttribute('width') || 0);
                    const height = parseFloat(currentElement.getAttribute('height') || 0);
                    gEl.setAttribute('transform', `translate(${x + width / 2}, ${y + height / 2})`);
                    currentElement.setAttribute('x', String(-width / 2));
                    currentElement.setAttribute('y', String(-height / 2));
                } else {
                    const cx = parseFloat(currentElement.getAttribute('cx') || 0);
                    const cy = parseFloat(currentElement.getAttribute('cy') || 0);
                    gEl.setAttribute('transform', `translate(${cx}, ${cy})`);
                    currentElement.setAttribute('cx', '0');
                    currentElement.setAttribute('cy', '0');
                }

                if (originalTransformStr) {
                    const groupInitialTransformMatrix = gEl.transform.baseVal.consolidate().matrix;
                    const tempG = document.createElementNS(AppState.SVG_NAMESPACE, 'g');
                    tempG.setAttribute('transform', originalTransformStr);
                    const originalShapeMatrix = tempG.transform.baseVal.consolidate()?.matrix;
                    if (originalShapeMatrix) {
                        const newCombinedMatrix = groupInitialTransformMatrix.multiply(originalShapeMatrix);
                        gEl.setAttribute(
                            'transform',
                            `matrix(${newCombinedMatrix.a} ${newCombinedMatrix.b} ${newCombinedMatrix.c} ${newCombinedMatrix.d} ${newCombinedMatrix.e} ${newCombinedMatrix.f})`
                        );
                    }
                }

                gEl.appendChild(currentElement);
                currentElement = gEl;
            }
        } else if (tagName === 'line') {
            currentElement.classList.add('line', 'connectable');
        } else if (tagName === 'path') {
            if (currentElement.classList.contains('line')) {
                if (!currentElement.classList.contains('connectable')) {
                    currentElement.classList.add('connectable');
                }
            } else {
                const groupId = generateId('group_path_shape');
                const gEl = document.createElementNS(AppState.SVG_NAMESPACE, 'g');
                gEl.id = groupId;
                gEl.classList.add('shape', 'draggable', 'path-shape');
                if (currentElement.hasAttribute('transform')) {
                    gEl.setAttribute('transform', currentElement.getAttribute('transform'));
                    currentElement.removeAttribute('transform');
                }
                gEl.appendChild(currentElement);
                currentElement = gEl;
            }
        } else if (tagName === 'text') {
            if (!currentElement.dataset.lineId) {
                currentElement.classList.add('text-shape', 'draggable', 'svg-text-label');
            }
        } else if (tagName === 'g') {
            if (!currentElement.classList.contains('shape')) {
                currentElement.classList.add('shape', 'group', 'draggable', 'imported-group');
            }
        }
        adaptedElements.push(currentElement);
    });

    const insertTarget = DOM.svgCanvas.querySelector('defs')?.nextSibling || DOM.svgCanvas.firstChild;
    adaptedElements.forEach((el) => {
        DOM.svgCanvas.insertBefore(el, insertTarget);
    });

    initializeElementsFromSVG(true);
    saveState('import SVG');
    updateInspector();
    updateTextControlsForSelected();
    if (DOM.importSVGFileBtn) DOM.importSVGFileBtn.value = '';
    return true;
}

export function buildExportSVG(svgCanvas, svgNamespace, formatSVGUtil) {
    const widthVal = svgCanvas.getAttribute('width');
    const heightVal = svgCanvas.getAttribute('height');
    const defsElement = svgCanvas.querySelector('defs');
    const defsContent = defsElement ? defsElement.outerHTML : '<defs></defs>';

    const elementsToExport = [];
    svgCanvas.childNodes.forEach((node) => {
        if (node.nodeType === 1 && node.tagName.toLowerCase() !== 'defs') {
            if (
                node.classList.contains('resize-handle') ||
                node.classList.contains('connection-point') ||
                node.classList.contains('line-handle') ||
                node.classList.contains('line-center-handle')
            ) {
                return;
            }
            const clone = node.cloneNode(true);
            clone.classList.remove('selected');
            clone
                .querySelectorAll('.resize-handle, .connection-point, .line-handle, .line-center-handle')
                .forEach((h) => h.remove());
            elementsToExport.push(clone.outerHTML);
        }
    });
    const svgContent = `<svg width="${widthVal}" height="${heightVal}" xmlns="${svgNamespace}">${defsContent}${elementsToExport.join('')}</svg>`;
    return formatSVGUtil(svgContent);
}

export function exportSVG(svgCanvas, svgNamespace, formatSVGUtil) {
    if (!svgCanvas) {
        console.error('SVG Canvas element not found for export.');
        return;
    }
    const formattedSvg = buildExportSVG(svgCanvas, svgNamespace, formatSVGUtil);
    const blob = new Blob([formattedSvg], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'diagram.svg';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
}

export function exportPNG(svgCanvas, svgNamespace, formatSVGUtil) {
    if (!svgCanvas) {
        console.error('SVG Canvas element not found for PNG export.');
        return Promise.resolve(false);
    }
    const width = parseInt(svgCanvas.getAttribute('width') || '2000', 10) || 2000;
    const height = parseInt(svgCanvas.getAttribute('height') || '1500', 10) || 1500;
    let svgMarkup = buildExportSVG(svgCanvas, svgNamespace, formatSVGUtil);
    const inlineStyle =
        '<style>.svg-text-label,.text-shape{font-family:Inter,Arial,sans-serif;font-size:12px;fill:#1f2937;text-anchor:middle;dominant-baseline:middle;}</style>';
    svgMarkup = svgMarkup.replace(/<defs>/, `<defs>${inlineStyle}`);

    return new Promise((resolve) => {
        const svgBlob = new Blob([svgMarkup], { type: 'image/svg+xml;charset=utf-8' });
        const url = URL.createObjectURL(svgBlob);
        const img = new Image();
        img.onload = () => {
            try {
                const canvas = document.createElement('canvas');
                canvas.width = width;
                canvas.height = height;
                const ctx = canvas.getContext('2d');
                ctx.fillStyle = '#ffffff';
                ctx.fillRect(0, 0, width, height);
                ctx.drawImage(img, 0, 0, width, height);
                URL.revokeObjectURL(url);

                const dataUrl = canvas.toDataURL('image/png');
                const a = document.createElement('a');
                a.href = dataUrl;
                a.download = 'diagram.png';
                document.body.appendChild(a);
                a.click();
                document.body.removeChild(a);
                resolve(true);
            } catch (err) {
                console.error('Error exporting PNG:', err);
                URL.revokeObjectURL(url);
                resolve(false);
            }
        };
        img.onerror = (err) => {
            console.error('Failed to load SVG into Image for PNG export:', err);
            URL.revokeObjectURL(url);
            resolve(false);
        };
        img.src = url;
    });
}

export function importJSON(importedData, mainSetupExports) {
    const {
        clearCanvasAndStateInternal,
        initializeElementsFromSVG,
        createShape,
        createTextShape,
        createLineElement,
        addShapeData,
        addLineData,
        createTextLabel,
        saveState,
        updateInspector,
        updateTextControlsForSelected,
        showConfirmationModal
    } = mainSetupExports;

    try {
        const normalized = normalizeImportedJSON(importedData);
        clearCanvasAndStateInternal(false);

        if (normalized.svgWidth) DOM.svgCanvas.setAttribute('width', normalized.svgWidth);
        if (normalized.svgHeight) DOM.svgCanvas.setAttribute('height', normalized.svgHeight);

        for (const [styleKey, styleVal] of Object.entries(normalized.styles)) {
            AppState.setNextStyle(styleKey, styleVal);
        }
        if (DOM.lineColorCtrl) DOM.lineColorCtrl.value = AppState.nextLineColor;
        if (DOM.fillColorCtrl) DOM.fillColorCtrl.value = AppState.nextFillColor;
        if (DOM.lineStyleCtrl) DOM.lineStyleCtrl.value = AppState.nextLineStyle;
        if (DOM.arrowStyleCtrl) DOM.arrowStyleCtrl.value = AppState.nextArrowStyle;
        if (DOM.fontFamilyInput) DOM.fontFamilyInput.value = AppState.nextFontFamily;
        if (DOM.fontSizeInput) DOM.fontSizeInput.value = AppState.nextFontSize;
        if (DOM.fontColorInput) DOM.fontColorInput.value = AppState.nextFontColor;

        const elementMap = {};

        normalized.shapes.forEach((sData) => {
            let gEl;
            let shapeDataObj;

            if (sData.type === 'textShape') {
                shapeDataObj = createTextShape(
                    parseFloat(sData.textAttributes?.x ?? sData.x ?? 0),
                    parseFloat(sData.textAttributes?.y ?? sData.y ?? 0),
                    sData.textContent
                );
                gEl = shapeDataObj.element;
                for (const [attr, val] of Object.entries(sData.textAttributes)) {
                    if (!['x', 'y', 'id', 'class'].includes(attr)) gEl.setAttribute(attr, val);
                }
            } else if (sData.type === 'group') {
                gEl = document.createElementNS(AppState.SVG_NAMESPACE, 'g');
                gEl.id = sData.id;
                gEl.classList.add('shape', 'group', 'draggable');
                if (sData.transform) gEl.setAttribute('transform', sData.transform);
                DOM.svgCanvas.appendChild(gEl);
                shapeDataObj = addShapeData(gEl, null, 'group', sData.textContent);
                shapeDataObj.children = [...(sData.children || [])];
            } else {
                const shapeType = ['rect', 'circle', 'ellipse'].includes(sData.type) ? sData.type : 'rect';
                const w = parseFloat(sData.shapeElAttributes?.width || (sData.shapeElAttributes?.r ? Number(sData.shapeElAttributes.r) * 2 : 80));
                const h = parseFloat(sData.shapeElAttributes?.height || (sData.shapeElAttributes?.r ? Number(sData.shapeElAttributes.r) * 2 : 50));
                shapeDataObj = createShape(shapeType, 0, 0, w, h, sData.textContent);
                gEl = shapeDataObj.element;
                if (sData.transform) gEl.setAttribute('transform', sData.transform);
                const visualEl = gEl.querySelector('rect, circle, ellipse, path');
                if (visualEl) {
                    for (const [attr, val] of Object.entries(sData.shapeElAttributes)) {
                        visualEl.setAttribute(attr, val);
                    }
                }
            }

            // Preserve original ID consistently in both DOM and AppState
            gEl.id = sData.id;
            if (shapeDataObj) {
                shapeDataObj.id = sData.id;
                shapeDataObj.connections = sData.connections.map((c) => ({ ...c }));
                shapeDataObj.textContent = sData.textContent;
                gEl.querySelectorAll('.connection-point').forEach((cp) => (cp.dataset.parentId = sData.id));
            }
            elementMap[sData.id] = gEl;
        });

        AppState.shapes
            .filter((s) => s.type === 'group')
            .forEach((groupShapeData) => {
                const groupElement = document.getElementById(groupShapeData.id);
                if (groupElement) {
                    groupShapeData.children.forEach((childId) => {
                        const childEl = elementMap[childId] || document.getElementById(childId);
                        if (childEl && childEl.parentNode !== groupElement) {
                            groupElement.appendChild(childEl);
                        }
                    });
                }
            });

        normalized.lines.forEach((lData) => {
            const isPathConnector = lData.tagName === 'path' || typeof lData.lineAttributes?.d === 'string';
            let lineEl;

            if (isPathConnector) {
                lineEl = document.createElementNS(AppState.SVG_NAMESPACE, 'path');
                lineEl.id = lData.id;
                lineEl.classList.add('line', 'connectable');
                if (typeof lData.lineAttributes?.class === 'string') {
                    lData.lineAttributes.class
                        .split(/\s+/)
                        .filter(Boolean)
                        .forEach((cls) => lineEl.classList.add(cls));
                }
                for (const [attr, val] of Object.entries(lData.lineAttributes)) {
                    if (attr !== 'id' && attr !== 'class') lineEl.setAttribute(attr, val);
                }
                if (!lineEl.hasAttribute('fill')) lineEl.setAttribute('fill', 'none');
                if (!lineEl.hasAttribute('stroke')) lineEl.setAttribute('stroke', AppState.nextLineColor);
                if (!lineEl.hasAttribute('stroke-width')) lineEl.setAttribute('stroke-width', '2');

                const defs = DOM.svgCanvas.querySelector('defs');
                const insertBeforeTarget = defs && defs.nextSibling ? defs.nextSibling : DOM.svgCanvas.firstChild;
                DOM.svgCanvas.insertBefore(lineEl, insertBeforeTarget);
            } else {
                const x1 = parseFloat(lData.lineAttributes?.x1 || 0);
                const y1 = parseFloat(lData.lineAttributes?.y1 || 0);
                const x2 = parseFloat(lData.lineAttributes?.x2 || 10);
                const y2 = parseFloat(lData.lineAttributes?.y2 || 10);
                lineEl = createLineElement(x1, y1, x2, y2);
                lineEl.id = lData.id;
                for (const [attr, val] of Object.entries(lData.lineAttributes)) {
                    if (attr !== 'id' && attr !== 'class') lineEl.setAttribute(attr, val);
                }
            }
            elementMap[lData.id] = lineEl;

            const startInfo = lData.startShapeId
                ? { elementId: lData.startShapeId, anchorType: lData.startAnchor }
                : null;
            const endInfo = lData.endShapeId
                ? { elementId: lData.endShapeId, anchorType: lData.endAnchor }
                : null;

            const newLineData = addLineData(lineEl, lData.textContent, startInfo, endInfo);
            if (newLineData.textContent && !newLineData.textEl && createTextLabel) {
                const x1 = parseFloat(lData.lineAttributes?.x1 || 0);
                const y1 = parseFloat(lData.lineAttributes?.y1 || 0);
                const x2 = parseFloat(lData.lineAttributes?.x2 || 0);
                const y2 = parseFloat(lData.lineAttributes?.y2 || 0);
                newLineData.textEl = createTextLabel(
                    newLineData.textContent,
                    (x1 + x2) / 2,
                    (y1 + y2) / 2 - 5,
                    newLineData.id
                );
                (lineEl.parentNode || DOM.svgCanvas).appendChild(newLineData.textEl);
            }
        });

        initializeElementsFromSVG(true);
        saveState('import JSON');
        updateInspector();
        updateTextControlsForSelected();
        if (DOM.importJSONFileBtn) DOM.importJSONFileBtn.value = '';
        return true;
    } catch (err) {
        console.error('Error importing JSON:', err);
        if (showConfirmationModal && DOM.modalMessage && DOM.confirmationModal && AppState.currentModalActionObject) {
            showConfirmationModal(
                DOM.modalMessage,
                DOM.confirmationModal,
                AppState.currentModalActionObject,
                `Error importing JSON: ${err.message}`,
                () => {
                    if (DOM.confirmationModal) DOM.confirmationModal.classList.add('hidden');
                }
            );
            if (DOM.modalConfirmBtn) DOM.modalConfirmBtn.textContent = 'OK';
            if (DOM.modalCancelBtn) DOM.modalCancelBtn.classList.add('hidden');
        }
        if (DOM.importJSONFileBtn) DOM.importJSONFileBtn.value = '';
        return false;
    }
}

export function buildExportJSONData(appStateSnapshot, svgWidth, svgHeight) {
    return {
        shapes: appStateSnapshot.shapes.map((s) => {
            const shapeClone = {
                ...s,
                element: null,
                shapeEl: null,
                textEl: null,
                connections: (s.connections || []).map((c) => ({ ...c })),
                ...(s.type === 'group' ? { children: [...(s.children || [])] } : {})
            };
            if (s.element?.getAttribute('transform')) {
                shapeClone.transform = s.element.getAttribute('transform');
            }
            if (s.shapeEl) {
                shapeClone.shapeElAttributes = {};
                Array.from(s.shapeEl.attributes).forEach((attr) => {
                    shapeClone.shapeElAttributes[attr.name] = attr.value;
                });
            }
            if (s.type === 'textShape' && s.element) {
                shapeClone.textAttributes = {};
                Array.from(s.element.attributes).forEach((attr) => {
                    shapeClone.textAttributes[attr.name] = attr.value;
                });
            }
            return shapeClone;
        }),
        lines: appStateSnapshot.lines.map((l) => {
            const lineClone = {
                ...l,
                tagName: l.element ? l.element.tagName.toLowerCase() : l.tagName || 'line',
                element: null,
                textEl: null,
                centerHandleElement: null
            };
            if (l.element) {
                lineClone.lineAttributes = {};
                Array.from(l.element.attributes).forEach((attr) => {
                    lineClone.lineAttributes[attr.name] = attr.value;
                });
            }
            return lineClone;
        }),
        svgWidth,
        svgHeight,
        nextColorsAndStyles: {
            nextLineColor: appStateSnapshot.nextLineColor,
            nextFillColor: appStateSnapshot.nextFillColor,
            nextLineStyle: appStateSnapshot.nextLineStyle,
            nextArrowStyle: appStateSnapshot.nextArrowStyle,
            nextFontFamily: appStateSnapshot.nextFontFamily,
            nextFontSize: appStateSnapshot.nextFontSize,
            nextFontColor: appStateSnapshot.nextFontColor,
            nextFontBold: appStateSnapshot.nextFontBold,
            nextFontItalic: appStateSnapshot.nextFontItalic
        }
    };
}

export function exportJSON(appStateSnapshot, svgWidth, svgHeight) {
    const dataToExport = buildExportJSONData(appStateSnapshot, svgWidth, svgHeight);
    const jsonString = JSON.stringify(dataToExport, null, 2);
    const blob = new Blob([jsonString], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'diagram_data.json';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
}
