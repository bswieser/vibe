// import_export.js
import * as AppState from './state.js';
import * as DOM from './dom.js';
import { generateId, formatSVG } from './utils.js';
import { createLineElement, addLineData, applyLineStyle, applyArrowStyle } from './lines.js';
import { getPointsFromPath, createShape, addShapeData } from './shapes.js';

/**
 * Imports SVG content into the editor.
 * Adapts common SVG elements to be compatible with the editor's structure and classes.
 * @param {string} svgString - The SVG content as a string.
 * @param {object} mainSetupExports - An object containing necessary functions exported from main-setup.js
 */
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
    // Wrap the incoming string in an SVG tag to ensure the parser works correctly, even for fragments.
    const parser = new DOMParser();
    const doc = parser.parseFromString(`<svg xmlns="${AppState.SVG_NAMESPACE}">${svgString}</svg>`, "image/svg+xml");
    const importedSvgRoot = doc.documentElement;

    if (doc.getElementsByTagName("parsererror").length > 0) {
        console.error("Error parsing SVG file:", doc.getElementsByTagName("parsererror")[0].textContent);
        if (showConfirmationModal && DOM.modalMessage && DOM.confirmationModal) {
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
            if (!importedDefChild.id || !currentDefs.querySelector(`#${importedDefChild.id}`)) {
                currentDefs.appendChild(importedDefChild.cloneNode(true));
            }
        });
    }

    const elementsToProcess = Array.from(importedSvgRoot.children).filter(node => node.tagName.toLowerCase() !== 'defs');
    const insertTarget = (DOM.svgCanvas.querySelector('defs')?.nextSibling) || DOM.svgCanvas.firstChild;

    elementsToProcess.forEach(el => {
        let currentElement = el.cloneNode(true);
        if (!currentElement.id) {
            currentElement.id = generateId(currentElement.tagName.toLowerCase());
        }
        DOM.svgCanvas.insertBefore(currentElement, insertTarget);
    });

    initializeElementsFromSVG(true); // This will handle wrapping and data creation correctly.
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
    const exportClone = svgCanvas.cloneNode(true);

    exportClone.querySelectorAll('.resize-handle, .connection-point, .line-handle, .line-center-handle, .control-handle, .line-hitbox').forEach(h => h.remove());

    exportClone.querySelectorAll('g.line').forEach(g => {
        const visualEl = g.querySelector('.line-visual');
        if (visualEl) {
            const transform = g.transform.baseVal.consolidate();
            const matrix = transform ? transform.matrix : svgCanvas.createSVGMatrix();
            visualEl.style.pointerEvents = '';

            const pts = getPointsFromPath(visualEl);
            let p1 = svgCanvas.createSVGPoint(); p1.x = pts.start.x; p1.y = pts.start.y;
            let p2 = svgCanvas.createSVGPoint(); p2.x = pts.end.x; p2.y = pts.end.y;

            let p1t = p1.matrixTransform(matrix);
            let p2t = p2.matrixTransform(matrix);

            if (visualEl.tagName.toLowerCase() === 'line') {
                visualEl.setAttribute('x1', p1t.x); visualEl.setAttribute('y1', p1t.y);
                visualEl.setAttribute('x2', p2t.x); visualEl.setAttribute('y2', p2t.y);
            } else {
                let cp = svgCanvas.createSVGPoint(); cp.x = pts.control.x; cp.y = pts.control.y;
                let cpt = cp.matrixTransform(matrix);
                visualEl.setAttribute('d', `M ${p1t.x} ${p1t.y} Q ${cpt.x} ${cpt.y} ${p2t.x} ${p2t.y}`);
            }

            const textEl = g.querySelector('.svg-text-label');
            if (textEl) {
                let textP = svgCanvas.createSVGPoint();
                textP.x = parseFloat(textEl.getAttribute('x') || 0); textP.y = parseFloat(textEl.getAttribute('y') || 0);
                let textPt = textP.matrixTransform(matrix);
                textEl.setAttribute('x', textPt.x); textEl.setAttribute('y', textPt.y);
                g.parentNode.insertBefore(textEl, g);
            }
            // Use cloneNode(true) to ensure all attributes are preserved
            g.parentNode.replaceChild(visualEl.cloneNode(true), g);
        } else {
            g.remove();
        }
    });

    const svgContent = exportClone.innerHTML;
    const finalSvgString = `<svg width="${svgCanvas.getAttribute('width')}" height="${svgCanvas.getAttribute('height')}" xmlns="${svgNamespace}">${svgContent}</svg>`;
    const formattedSvg = formatSVGUtil(finalSvgString);
    const blob = new Blob([formattedSvg], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = 'diagram.svg';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
}

export function importJSON(importedData, mainSetupExports) {
    const {
        clearCanvasAndStateInternal, initializeElementsFromSVG,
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
        }

        if(importedData.shapes) {
            importedData.shapes.forEach(sData => {
                let gEl;
                if (sData.type === 'textShape') {
                    gEl = mainSetupExports.createTextShape(parseFloat(sData.textAttributes?.x || 0), parseFloat(sData.textAttributes?.y || 0), sData.textContent || "").element;
                    if(sData.textAttributes) for(const attr in sData.textAttributes) gEl.setAttribute(attr, sData.textAttributes[attr]);
                } else {
                    gEl = mainSetupExports.createShape(sData.type, 0,0, parseFloat(sData.shapeElAttributes?.width || 50), parseFloat(sData.shapeElAttributes?.height || 50), sData.textContent || "").element;
                    if(sData.transform) gEl.setAttribute('transform', sData.transform);
                    const visualEl = gEl.querySelector('rect, circle, ellipse, path');
                    if(visualEl && sData.shapeElAttributes) for(const attr in sData.shapeElAttributes) visualEl.setAttribute(attr, sData.shapeElAttributes[attr]);
                }
                gEl.id = sData.id;
            });
        }

        if(importedData.lines) {
            importedData.lines.forEach(lData => {
                AppState.setNextStyle('lineType', lData.type || 'straight');
                const tempEl = document.createElementNS(AppState.SVG_NAMESPACE, lData.type === 'curved' ? 'path' : 'line');
                if(lData.lineAttributes) for(const attr in lData.lineAttributes) tempEl.setAttribute(attr, lData.lineAttributes[attr]);

                const pts = getPointsFromPath(tempEl);
                const lineGroupEl = createLineElement(pts.start.x, pts.start.y, pts.end.x, pts.end.y);
                lineGroupEl.id = lData.id;
                const visualEl = lineGroupEl.querySelector('.line-visual');
                if (lData.lineAttributes) for(const attr in lData.lineAttributes) visualEl.setAttribute(attr, lData.lineAttributes[attr]);

                mainSetupExports.addLineData(lineGroupEl, lData.textContent,
                    {elementId: lData.startShapeId, anchorType: lData.startAnchor},
                    {elementId: lData.endShapeId, anchorType: lData.endAnchor}
                );
            });
        }

        initializeElementsFromSVG(true);
        saveState("import JSON");
        updateInspector();
        updateTextControlsForSelected();
    } catch (err) {
        console.error("Error importing JSON:", err);
        showConfirmationModal(DOM.modalMessage, DOM.confirmationModal, AppState.currentModalActionObject, `Error importing JSON: ${err.message}`, () => { DOM.confirmationModal.classList.add('hidden'); });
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
                Array.from(s.shapeEl.attributes).forEach(attr => shapeClone.shapeElAttributes[attr.name] = attr.value);
            }
            if (s.type === 'textShape' && s.element) {
                shapeClone.textAttributes = {};
                Array.from(s.element.attributes).forEach(attr => shapeClone.textAttributes[attr.name] = attr.value);
            }
            return shapeClone;
        }),
        lines: appStateSnapshot.lines.map(l => {
            const lineClone = {...l, element: null, visualEl: null, hitboxEl: null, textEl: null, centerHandleElement: null};
            if (l.visualEl) {
                lineClone.lineAttributes = {};
                Array.from(l.visualEl.attributes).forEach(attr => {
                    if (attr.name !== 'style' && attr.name !== 'class') lineClone.lineAttributes[attr.name] = attr.value;
                });
            }
            return lineClone;
        }),
        svgWidth: svgWidth,
        svgHeight: svgHeight,
        nextColorsAndStyles: {
            nextLineColor: appStateSnapshot.nextLineColor, nextFillColor: appStateSnapshot.nextFillColor,
            nextLineStyle: appStateSnapshot.nextLineStyle, nextArrowStyle: appStateSnapshot.nextArrowStyle,
            nextLineType: appStateSnapshot.nextLineType, nextFontFamily: appStateSnapshot.nextFontFamily,
            nextFontSize: appStateSnapshot.nextFontSize, nextFontColor: appStateSnapshot.nextFontColor,
            nextFontBold: appStateSnapshot.nextFontBold, nextFontItalic: appStateSnapshot.nextFontItalic,
        }
    };
    const jsonString = JSON.stringify(dataToExport, null, 2);
    const blob = new Blob([jsonString], {type: 'application/json;charset=utf-8'});
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = 'diagram_data.json'; document.body.appendChild(a); a.click();
    document.body.removeChild(a); URL.revokeObjectURL(url);
}
