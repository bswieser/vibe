// import_export.js
import * as AppState from './state.js';
import * as DOM from './dom.js';
import { generateId, formatSVG } from './utils.js';
// We will need several functions from main-setup.js, passed via an object.

/**
 * Imports SVG content into the editor.
 * Adapts common SVG elements to be compatible with the editor's structure and classes.
 * @param {string} svgString - The SVG content as a string.
 * @param {object} mainSetupExports - An object containing necessary functions exported from main-setup.js
 */
export function importSVG(svgString, mainSetupExports) {
    const {
        clearCanvasAndStateInternal,
        initializeElementsFromSVG, // This will be called AFTER DOM is populated by this function
        saveState,
        updateInspector,
        updateTextControlsForSelected,
        showConfirmationModal
    } = mainSetupExports;

    clearCanvasAndStateInternal(false);
    const parser = new DOMParser();
    const doc = parser.parseFromString(svgString, "image/svg+xml");
    const importedSvgRoot = doc.documentElement;

    if (doc.getElementsByTagName("parsererror").length > 0) {
        console.error("Error parsing SVG file:", doc.getElementsByTagName("parsererror")[0].textContent);
        if (showConfirmationModal && DOM.modalMessage && DOM.confirmationModal && AppState.currentModalActionObject) {
            showConfirmationModal(DOM.modalMessage, DOM.confirmationModal, AppState.currentModalActionObject, "Error parsing SVG file. Please check the file format.", () => { if(DOM.confirmationModal) DOM.confirmationModal.classList.add('hidden'); });
            if(DOM.modalConfirmBtn) DOM.modalConfirmBtn.textContent = 'OK';
            if(DOM.modalCancelBtn) DOM.modalCancelBtn.classList.add('hidden');
        }
        return;
    }

    const currentDefs = DOM.svgCanvas.querySelector('defs');
    const importedDefs = importedSvgRoot.querySelector('defs');
    if (importedDefs && currentDefs) {
        Array.from(importedDefs.children).forEach(importedDefChild => {
            if (importedDefChild.id && !currentDefs.querySelector(`#${importedDefChild.id}`)) {
                currentDefs.appendChild(importedDefChild.cloneNode(true));
            } else if (!importedDefChild.id) {
                currentDefs.appendChild(importedDefChild.cloneNode(true));
            }
        });
    } else if (importedDefs && !currentDefs) {
        DOM.svgCanvas.insertBefore(importedDefs.cloneNode(true), DOM.svgCanvas.firstChild);
    }

    const elementsToProcess = [];
    Array.from(importedSvgRoot.childNodes).forEach(node => {
        if (node.nodeType === 1 && node.tagName.toLowerCase() !== 'defs') {
            elementsToProcess.push(node.cloneNode(true));
        }
    });

    const adaptedElements = [];

    elementsToProcess.forEach(el => {
        let currentElement = el;
        const tagName = currentElement.tagName.toLowerCase();

        if (!currentElement.id) {
            currentElement.id = generateId(tagName);
        }

        if (['rect', 'circle', 'ellipse'].includes(tagName)) {
            // Wrap basic shapes in a <g> to conform to editor structure
            if (!currentElement.closest('g.shape')) { // Check if it's already in an editor-like group
                const groupId = generateId('group_' + tagName);
                const gEl = document.createElementNS(AppState.SVG_NAMESPACE, 'g');
                gEl.id = groupId;
                gEl.classList.add('shape', 'draggable', tagName);

                let originalTransformStr = currentElement.getAttribute('transform');
                currentElement.removeAttribute('transform');

                // Adjust shape attributes to be local to the group's new center
                if (tagName === 'rect') {
                    const x = parseFloat(currentElement.getAttribute('x') || 0);
                    const y = parseFloat(currentElement.getAttribute('y') || 0);
                    const width = parseFloat(currentElement.getAttribute('width') || 0);
                    const height = parseFloat(currentElement.getAttribute('height') || 0);
                    gEl.setAttribute('transform', `translate(${x + width / 2}, ${y + height / 2})`);
                    currentElement.setAttribute('x', String(-width / 2));
                    currentElement.setAttribute('y', String(-height / 2));
                } else { // circle, ellipse
                    const cx = parseFloat(currentElement.getAttribute('cx') || 0);
                    const cy = parseFloat(currentElement.getAttribute('cy') || 0);
                    gEl.setAttribute('transform', `translate(${cx}, ${cy})`);
                    currentElement.setAttribute('cx', '0');
                    currentElement.setAttribute('cy', '0');
                }

                // If the original shape had a transform, apply it to the new group
                if (originalTransformStr) {
                    // Get the matrix of the current group transform (which is just a translate)
                    const groupInitialTransformMatrix = gEl.transform.baseVal.consolidate().matrix;
                    // Create a temporary element to parse the original transform string
                    const tempG = document.createElementNS(AppState.SVG_NAMESPACE, 'g');
                    tempG.setAttribute('transform', originalTransformStr);
                    // Append to a temporary SVG to allow getCTM or consolidate to work if needed, though not strictly necessary here
                    // const tempSvg = document.createElementNS(AppState.SVG_NAMESPACE, 'svg');
                    // tempSvg.appendChild(tempG);
                    const originalShapeMatrix = tempG.transform.baseVal.consolidate().matrix;
                    // Combine: apply original, then the group's positioning translate
                    const newCombinedMatrix = groupInitialTransformMatrix.multiply(originalShapeMatrix);
                    gEl.setAttribute('transform', `matrix(${newCombinedMatrix.a} ${newCombinedMatrix.b} ${newCombinedMatrix.c} ${newCombinedMatrix.d} ${newCombinedMatrix.e} ${newCombinedMatrix.f})`);
                }

                gEl.appendChild(currentElement);
                currentElement = gEl;
            }
        } else if (tagName === 'line') {
            currentElement.classList.add('line', 'connectable');
        } else if (tagName === 'path') {
            // ALL paths are wrapped in a group and treated as a 'path-shape'
            // This makes them selectable and draggable as a unit.
            // They won't have line-specific start/end handles unless a more complex
            // path-to-line conversion is implemented later.
            const groupId = generateId('group_path_shape');
            const gEl = document.createElementNS(AppState.SVG_NAMESPACE, 'g');
            gEl.id = groupId;
            gEl.classList.add('shape', 'draggable', 'path-shape'); // Specific class for path-based shapes

            if (currentElement.hasAttribute('transform')) {
                gEl.setAttribute('transform', currentElement.getAttribute('transform'));
                currentElement.removeAttribute('transform');
            }
            gEl.appendChild(currentElement);
            currentElement = gEl;
        } else if (tagName === 'text') {
            currentElement.classList.add('text-shape', 'draggable', 'svg-text-label');
        } else if (tagName === 'g') {
            // If it's a group from an external SVG, ensure it has base classes for the editor
            if (!currentElement.classList.contains('shape')) {
                currentElement.classList.add('shape', 'group', 'draggable', 'imported-group');
            }
            // Recursively adapt children of this group? For now, initializeElementsFromSVG will handle them.
        }
        adaptedElements.push(currentElement);
    });

    const insertTarget = (DOM.svgCanvas.querySelector('defs')?.nextSibling) || DOM.svgCanvas.firstChild;
    adaptedElements.forEach(el => {
        DOM.svgCanvas.insertBefore(el, insertTarget);
    });

    initializeElementsFromSVG(true); // Now, process the adapted DOM to build AppState
    saveState("import SVG");
    updateInspector();
    updateTextControlsForSelected();
    if (DOM.importSVGFileBtn) DOM.importSVGFileBtn.value = '';
}


export function exportSVG(svgCanvas, svgNamespace, formatSVGUtil) {
    if (!svgCanvas) {
        console.error("SVG Canvas element not found for export.");
        return;
    }
    const widthVal = svgCanvas.getAttribute('width');
    const heightVal = svgCanvas.getAttribute('height');

    const defsElement = svgCanvas.querySelector('defs');
    const defsContent = defsElement ? defsElement.outerHTML : '<defs></defs>';

    const elementsToExport = [];
    svgCanvas.childNodes.forEach(node => {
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
    const svgContent = `<svg width="${widthVal}" height="${heightVal}" xmlns="${svgNamespace}">${defsContent}${elementsToExport.join('')}</svg>`;

    const formattedSvg = formatSVGUtil(svgContent);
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

export function importJSON(importedData, mainSetupExports) {
    const {
        clearCanvasAndStateInternal,
        initializeElementsFromSVG,
        createShape, createTextShape, addLineData,
        saveState, updateInspector, updateTextControlsForSelected,
        showConfirmationModal
    } = mainSetupExports;

    try {
        clearCanvasAndStateInternal(false);

        if(importedData.svgWidth) DOM.svgCanvas.setAttribute('width', importedData.svgWidth);
        if(importedData.svgHeight) DOM.svgCanvas.setAttribute('height', importedData.svgHeight);

        if (importedData.nextColorsAndStyles) {
            for(const styleKey in importedData.nextColorsAndStyles) {
                AppState.setNextStyle(styleKey, importedData.nextColorsAndStyles[styleKey]);
            }
            if(DOM.lineColorCtrl) DOM.lineColorCtrl.value = AppState.nextLineColor;
            if(DOM.fillColorCtrl) DOM.fillColorCtrl.value = AppState.nextFillColor;
            // TODO: Update other UI controls for styles (font, line style, arrow style etc.)
        }

        const elementMap = {};

        if(importedData.shapes) {
            importedData.shapes.forEach(sData => {
                let gEl;
                let newShapeDataObj;

                if (sData.type === 'textShape') {
                    newShapeDataObj = createTextShape(
                        parseFloat(sData.textAttributes?.x || sData.x || 0),
                        parseFloat(sData.textAttributes?.y || sData.y || 0),
                        sData.textContent || ""
                    );
                    gEl = newShapeDataObj.element;
                    if (sData.textAttributes) {
                        for(const attr in sData.textAttributes) if(attr !== 'x' && attr !== 'y' && attr !== 'id' && attr !== 'class') gEl.setAttribute(attr, sData.textAttributes[attr]);
                    }
                } else if (sData.type === 'group') {
                    gEl = document.createElementNS(AppState.SVG_NAMESPACE, 'g');
                    gEl.id = sData.id || generateId('group_imported');
                    gEl.classList.add('shape', 'group', 'draggable');
                    if(sData.transform) gEl.setAttribute('transform', sData.transform);
                    DOM.svgCanvas.appendChild(gEl);
                } else {
                    newShapeDataObj = createShape(sData.type, 0,0,
                        parseFloat(sData.shapeElAttributes?.width || 50), // Use stored width/height if available
                        parseFloat(sData.shapeElAttributes?.height || 50),
                        sData.textContent || ""
                    );
                    gEl = newShapeDataObj.element;
                    if(sData.transform) gEl.setAttribute('transform', sData.transform);
                    const visualEl = gEl.querySelector('rect, circle, ellipse, path');
                    if(visualEl && sData.shapeElAttributes) {
                        for(const attr in sData.shapeElAttributes) visualEl.setAttribute(attr, sData.shapeElAttributes[attr]);
                    }
                }
                gEl.id = sData.id || gEl.id;
                elementMap[sData.id] = gEl;

                let existingShapeData = AppState.shapes.find(sh => sh.id === gEl.id);
                if (existingShapeData) {
                    existingShapeData.connections = sData.connections || [];
                    if (sData.type === 'group') existingShapeData.children = sData.children || [];
                    existingShapeData.textContent = sData.textContent || "";
                } else if (newShapeDataObj) {
                    newShapeDataObj.connections = sData.connections || [];
                    if (sData.type === 'group') newShapeDataObj.children = sData.children || [];
                } else if (sData.type === 'group') {
                    const groupData = mainSetupExports.addShapeData(gEl, null, 'group', sData.textContent || "");
                    groupData.children = sData.children || [];
                    groupData.connections = sData.connections || [];
                }
            });
        }
        AppState.shapes.filter(s => s.type === 'group').forEach(groupShapeData => {
            const groupElement = document.getElementById(groupShapeData.id);
            if (groupElement) {
                groupShapeData.children.forEach(childId => {
                    const childEl = elementMap[childId] || document.getElementById(childId);
                    if (childEl && childEl.parentNode !== groupElement) {
                        groupElement.appendChild(childEl);
                    }
                });
            }
        });

        if(importedData.lines) {
            importedData.lines.forEach(lData => {
                const lineEl = createLineElement(0,0,10,10);
                lineEl.id = lData.id || generateId('line_imported');
                if (lData.lineAttributes) {
                    for(const attr in lData.lineAttributes) if(attr !== 'id' && attr !== 'class') lineEl.setAttribute(attr, lData.lineAttributes[attr]);
                }
                elementMap[lData.id] = lineEl;

                let newLineData = AppState.lines.find(ln => ln.id === lineEl.id);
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
                        newLineData.textEl = mainSetupExports.createTextLabel(newLineData.textContent, (x1+x2)/2, (y1+y2)/2 - 5, newLineData.id);
                        (lineEl.parentNode || DOM.svgCanvas).appendChild(newLineData.textEl);
                    } else if (newLineData.textEl) {
                        newLineData.textEl.textContent = newLineData.textContent;
                    }
                }
            });
        }

        initializeElementsFromSVG(true);
        saveState("import JSON");
        updateInspector();
        updateTextControlsForSelected();

    } catch (err) {
        console.error("Error importing JSON:", err);
        if (showConfirmationModal && DOM.modalMessage && DOM.confirmationModal && AppState.currentModalActionObject) {
            showConfirmationModal(DOM.modalMessage, DOM.confirmationModal, AppState.currentModalActionObject, `Error importing JSON: ${err.message}`, () => { if(DOM.confirmationModal) DOM.confirmationModal.classList.add('hidden'); });
            if(DOM.modalConfirmBtn) DOM.modalConfirmBtn.textContent = 'OK';
            if(DOM.modalCancelBtn) DOM.modalCancelBtn.classList.add('hidden');
        }
    }
    if (DOM.importJSONFileBtn) DOM.importJSONFileBtn.value = '';
}

export function exportJSON(appStateSnapshot, svgWidth, svgHeight) {
    const dataToExport = {
        shapes: appStateSnapshot.shapes.map(s => {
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
        lines: appStateSnapshot.lines.map(l => {
            const lineClone = {...l, element: null, textEl: null, centerHandleElement: null};
            if (l.element) {
                lineClone.lineAttributes = {};
                Array.from(l.element.attributes).forEach(attr => {
                    lineClone.lineAttributes[attr.name] = attr.value;
                });
            }
            return lineClone;
        }),
        svgWidth: svgWidth,
        svgHeight: svgHeight,
        nextColorsAndStyles: {
            nextLineColor: appStateSnapshot.nextLineColor,
            nextFillColor: appStateSnapshot.nextFillColor,
            nextLineStyle: appStateSnapshot.nextLineStyle,
            nextArrowStyle: appStateSnapshot.nextArrowStyle,
            nextFontFamily: appStateSnapshot.nextFontFamily,
            nextFontSize: appStateSnapshot.nextFontSize,
            nextFontColor: appStateSnapshot.nextFontColor,
            nextFontBold: appStateSnapshot.nextFontBold,
            nextFontItalic: appStateSnapshot.nextFontItalic,
        }
    };
    const jsonString = JSON.stringify(dataToExport, null, 2);
    const blob = new Blob([jsonString], {type: 'application/json;charset=utf-8'});
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = 'diagram_data.json'; document.body.appendChild(a); a.click();
    document.body.removeChild(a); URL.revokeObjectURL(url);
}
