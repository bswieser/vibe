// refactor 1/lines.js

import * as AppState from './state.js';
import * as DOM from './dom.js';
import {generateId} from './utils.js';
import {updateTextLabelPosition} from './shapes.js';

// --- Line Specific Functions (Handles, Style, Connections) ---

export function addLineData(lEl, txt = "", startInfo = null, endInfo = null) {
    const tEl = DOM.svgCanvas.querySelector(`text.svg-text-label[data-line-id="${lEl.id}"]`);
    const lD = {
        id: lEl.id,
        element: lEl,
        textEl: tEl,
        centerHandleElement: null,
        startShapeId: startInfo?.elementId,
        endShapeId: endInfo?.elementId,
        startAnchor: startInfo?.anchorType,
        endAnchor: endInfo?.anchorType,
        textContent: txt
    };
    AppState.lines.push(lD); // Or use AppState.addLineToState(lD);
    recreateLineHandles(lD);
    if (startInfo?.elementId) {
        const s = AppState.shapes.find(sh => sh.id === startInfo.elementId);
        if (s) s.connections.push({lineId: lD.id, end: 'start'});
    }
    if (endInfo?.elementId) {
        const e = AppState.shapes.find(sh => sh.id === endInfo.elementId);
        if (e) e.connections.push({lineId: lD.id, end: 'end'});
    }
    return lD;
}

export function updateAllLineHandles(lD) {
    if (!lD?.element) return;
    updateLineEndHandles(lD);
    updateLineCenterHandlePosition(lD);
}

export function addLineEndHandles(lD) {
    DOM.svgCanvas.querySelectorAll(`.line-handle[data-parent-id="${lD.id}"]`).forEach(h => h.remove());
    ['start', 'end'].forEach(type => {
        const h = document.createElementNS(AppState.SVG_NAMESPACE, 'circle');
        h.classList.add('line-handle');
        h.dataset.handleType = type;
        h.dataset.parentId = lD.id;
        h.setAttribute('r', String(AppState.lineHandleRadius || 5));
        h.style.visibility = 'hidden';
        DOM.svgCanvas.appendChild(h);
    });
}

export function updateLineEndHandles(lD) {
    const lEl = lD.element;
    if (!lEl) return;
    const hs = Array.from(DOM.svgCanvas.querySelectorAll(`.line-handle[data-parent-id="${lD.id}"]`));

    let p1x, p1y, p2x, p2y;

    if (lEl.tagName.toLowerCase() === 'line') {
        p1x = parseFloat(lEl.getAttribute('x1'));
        p1y = parseFloat(lEl.getAttribute('y1'));
        p2x = parseFloat(lEl.getAttribute('x2'));
        p2y = parseFloat(lEl.getAttribute('y2'));
    } else if (lEl.tagName.toLowerCase() === 'path') {
        try {
            const bbox = lEl.getBBox();
            // Using bbox corners as an approximation for path "endpoints" for handles
            p1x = bbox.x;
            p1y = bbox.y + bbox.height / 2; // Mid-point on the left edge
            p2x = bbox.x + bbox.width;
            p2y = bbox.y + bbox.height / 2; // Mid-point on the right edge
        } catch (e) {
            console.warn("Could not get BBox for path element (end handles):", lEl.id, e);
            p1x = 0;
            p1y = 0;
            p2x = 0;
            p2y = 0; // Fallback
        }
    } else {
        console.warn("Unsupported element type for line end handles:", lEl.tagName);
        p1x = 0;
        p1y = 0;
        p2x = 0;
        p2y = 0; // Default for unsupported types
    }

    // Ensure values are not NaN before setting attributes
    const finalP1x = isNaN(p1x) ? 0 : p1x;
    const finalP1y = isNaN(p1y) ? 0 : p1y;
    const finalP2x = isNaN(p2x) ? 0 : p2x;
    const finalP2y = isNaN(p2y) ? 0 : p2y;

    hs.forEach(h => {
        if (h.dataset.handleType === 'start') {
            h.setAttribute('cx', String(finalP1x));
            h.setAttribute('cy', String(finalP1y));
        } else if (h.dataset.handleType === 'end') {
            h.setAttribute('cx', String(finalP2x));
            h.setAttribute('cy', String(finalP2y));
        }
    });
}


export function addLineCenterHandle(lD) {
    if (lD.centerHandleElement?.parentNode) lD.centerHandleElement.remove();
    const cH = document.createElementNS(AppState.SVG_NAMESPACE, 'circle');
    cH.classList.add('line-center-handle');
    cH.dataset.parentId = lD.id;
    cH.setAttribute('r', String(AppState.lineCenterHandleRadius || 4));
    cH.style.visibility = 'hidden';
    DOM.svgCanvas.appendChild(cH);
    lD.centerHandleElement = cH;
}

export function updateLineCenterHandlePosition(lD) {
    if (!lD?.element || !lD.centerHandleElement) return;
    const lEl = lD.element;
    let mX, mY;

    if (lEl.tagName.toLowerCase() === 'line') {
        const x1 = parseFloat(lEl.getAttribute('x1'));
        const y1 = parseFloat(lEl.getAttribute('y1'));
        const x2 = parseFloat(lEl.getAttribute('x2'));
        const y2 = parseFloat(lEl.getAttribute('y2'));
        mX = (x1 + x2) / 2;
        mY = (y1 + y2) / 2;
    } else if (lEl.tagName.toLowerCase() === 'path') {
        try {
            const bbox = lEl.getBBox();
            mX = bbox.x + bbox.width / 2;
            mY = bbox.y + bbox.height / 2;
        } catch (e) {
            console.warn("Could not get BBox for path element (center handle):", lEl.id, e);
            mX = 0;
            mY = 0; // Fallback
        }
    } else {
        console.warn("Unsupported element type for line center handle:", lEl.tagName);
        mX = 0;
        mY = 0; // Default for unsupported types
    }

    // Ensure values are not NaN
    const finalMX = isNaN(mX) ? 0 : mX;
    const finalMY = isNaN(mY) ? 0 : mY;

    lD.centerHandleElement.setAttribute('cx', String(finalMX));
    lD.centerHandleElement.setAttribute('cy', String(finalMY));
}

export function recreateLineHandles(lD) {
    addLineEndHandles(lD);
    addLineCenterHandle(lD);
    updateAllLineHandles(lD);
}

export function createLineElement(x1, y1, x2, y2) {
    const id = generateId('line');
    const el = document.createElementNS(AppState.SVG_NAMESPACE, 'line');
    el.id = id;
    el.setAttribute('x1', String(isNaN(x1) ? 0 : x1));
    el.setAttribute('y1', String(isNaN(y1) ? 0 : y1));
    el.setAttribute('x2', String(isNaN(x2) ? 0 : x2));
    el.setAttribute('y2', String(isNaN(y2) ? 0 : y2));
    el.setAttribute('stroke', AppState.nextLineColor);
    el.setAttribute('stroke-width', '2');
    applyLineStyle(el, AppState.nextLineStyle);
    applyArrowStyle(el, AppState.nextArrowStyle);
    el.classList.add('line', 'connectable');
    const defs = DOM.svgCanvas.querySelector('defs');
    const iBT = (defs && defs.nextSibling) ? defs.nextSibling : DOM.svgCanvas.firstChild;
    DOM.svgCanvas.insertBefore(el, iBT);
    return el;
}

export function applyLineStyle(el, style) {
    if (style === 'dashed') el.setAttribute('stroke-dasharray', '5,5');
    else if (style === 'dotted') el.setAttribute('stroke-dasharray', '2,2');
    else el.removeAttribute('stroke-dasharray');
}

export function applyArrowStyle(el, style) {
    const mId = "arrowEnd";
    if (style === 'end') {
        el.setAttribute('marker-end', `url(#${mId})`);
        const mP = DOM.svgCanvas.querySelector(`#${mId}>path`);
        if (mP) mP.setAttribute('fill', el.getAttribute('stroke') || 'currentColor');
    } else {
        el.removeAttribute('marker-end');
    }
}

export function updateLineConnections(sId) { // sId is shapeId
    if (!sId) return;
    const sD = AppState.shapes.find(s => s.id === sId);
    if (!sD || sD.type === 'textShape' || sD.type === 'group' || !sD.shapeEl) return; // Added !sD.shapeEl

    sD.connections.forEach(conn => {
        const lD = AppState.lines.find(l => l.id === conn.lineId);
        if (!lD || !lD.element) return;
        const lEl = lD.element;
        // Ensure sD.shapeEl is valid before proceeding
        if (!sD.shapeEl || typeof sD.shapeEl.getBBox !== 'function') return;

        const gT = sD.element.transform.baseVal.consolidate();
        const gM = gT ? gT.matrix : DOM.svgCanvas.createSVGMatrix();

        let cX1 = parseFloat(lEl.getAttribute('x1'));
        let cY1 = parseFloat(lEl.getAttribute('y1'));
        let cX2 = parseFloat(lEl.getAttribute('x2'));
        let cY2 = parseFloat(lEl.getAttribute('y2'));

        // Fallback for NaN coordinates on the line element itself before recalculating
        if (isNaN(cX1)) cX1 = 0;
        if (isNaN(cY1)) cY1 = 0;
        if (isNaN(cX2)) cX2 = 0;
        if (isNaN(cY2)) cY2 = 0;

        const currentGetAnchorCoords = getAnchorCoords;

        if (conn.end === 'start' && lD.startAnchor) { // check lD.startAnchor
            const lAC = currentGetAnchorCoords(sD.shapeEl, lD.startAnchor);
            let pt = DOM.svgCanvas.createSVGPoint();
            pt.x = lAC.x;
            pt.y = lAC.y;
            let gAC = pt.matrixTransform(gM);
            cX1 = isNaN(gAC.x) ? 0 : gAC.x;
            cY1 = isNaN(gAC.y) ? 0 : gAC.y;
        } else if (conn.end === 'end' && lD.endAnchor) { // check lD.endAnchor
            const lAC = currentGetAnchorCoords(sD.shapeEl, lD.endAnchor);
            let pt = DOM.svgCanvas.createSVGPoint();
            pt.x = lAC.x;
            pt.y = lAC.y;
            let gAC = pt.matrixTransform(gM);
            cX2 = isNaN(gAC.x) ? 0 : gAC.x;
            cY2 = isNaN(gAC.y) ? 0 : gAC.y;
        }
        lEl.setAttribute('x1', String(cX1));
        lEl.setAttribute('y1', String(cY1));
        lEl.setAttribute('x2', String(cX2));
        lEl.setAttribute('y2', String(cY2));
        updateAllLineHandles(lD);
        updateTextLabelPosition(lD);
    });
}

export function getAnchorCoords(sEl, type) {
    if (!sEl || typeof sEl.getBBox !== 'function') return {x: 0, y: 0}; // Added guard for sEl
    let bbox;
    try {
        bbox = sEl.getBBox();
    } catch (e) {
        console.warn("Could not get BBox for anchor calculation:", sEl.id, e);
        return {x: 0, y: 0}; // Fallback if getBBox fails
    }

    let x = bbox.x + bbox.width / 2; // Default to center x
    let y = bbox.y + bbox.height / 2; // Default to center y

    if (type === 'top') {
        y = bbox.y;
    } else if (type === 'bottom') {
        y = bbox.y + bbox.height;
    } else if (type === 'left') {
        x = bbox.x;
    } else if (type === 'right') {
        x = bbox.x + bbox.width;
    }
    // If type is 'edge' or unknown, use center calculated above.

    return {x: isNaN(x) ? 0 : x, y: isNaN(y) ? 0 : y};
}

export function getClosestPointOnShape(sElToAttachTo, gX, gY) {
    const sD = AppState.shapes.find(s => s.element === sElToAttachTo);
    if (!sD || sD.type === 'textShape' || !sD.shapeEl || typeof sD.shapeEl.getBBox !== 'function') { // Added guard for sD.shapeEl
        return {x: isNaN(gX) ? 0 : gX, y: isNaN(gY) ? 0 : gY, anchorType: null};
    }
    const vS = sD.shapeEl; // This is the visual <rect>, <circle>, <ellipse>
    const gT = sD.element.transform.baseVal.consolidate(); // Transform of the parent <g>
    const gM = gT ? gT.matrix : DOM.svgCanvas.createSVGMatrix();
    const iGM = gM.inverse();

    let pt = DOM.svgCanvas.createSVGPoint();
    pt.x = gX;
    pt.y = gY;
    const lPt = pt.matrixTransform(iGM); // Point in local coords of the <g>

    let cX, cY; // Closest point in local coords of the visual shape inside <g>
    let type = 'edge'; // Default anchor type

    try {
        const bbox = vS.getBBox(); // BBox of the visual shape (rect, circle, ellipse) in its own coord system
        if (vS.tagName.toLowerCase() === 'circle' || vS.tagName.toLowerCase() === 'ellipse') {
            const shapeCx = parseFloat(vS.getAttribute('cx') || 0);
            const shapeCy = parseFloat(vS.getAttribute('cy') || 0);
            const rx = parseFloat(vS.getAttribute(vS.tagName === 'circle' ? 'r' : 'rx') || 0);
            const ry = parseFloat(vS.getAttribute(vS.tagName === 'circle' ? 'r' : 'ry') || 0);

            // lPt is in the <g>'s coordinate system. If the circle/ellipse cx/cy are relative to this <g>
            // then lPt.x and lPt.y can be used directly with shapeCx, shapeCy.
            const ang = Math.atan2(lPt.y - shapeCy, lPt.x - shapeCx);
            cX = shapeCx + rx * Math.cos(ang);
            cY = shapeCy + ry * Math.sin(ang);

            const PI4 = Math.PI / 4;
            if (ang > -PI4 && ang <= PI4) type = 'right';
            else if (ang > PI4 && ang <= 3 * PI4) type = 'bottom';
            else if (ang > 3 * PI4 || ang <= -3 * PI4) type = 'left';
            else type = 'top';
        } else { // Rect
            cX = Math.max(bbox.x, Math.min(lPt.x, bbox.x + bbox.width));
            cY = Math.max(bbox.y, Math.min(lPt.y, bbox.y + bbox.height));

            const dTop = Math.abs(lPt.y - bbox.y);
            const dBottom = Math.abs(lPt.y - (bbox.y + bbox.height));
            const dLeft = Math.abs(lPt.x - bbox.x);
            const dRight = Math.abs(lPt.x - (bbox.x + bbox.width));
            const minDist = Math.min(dTop, dBottom, dLeft, dRight);

            if (minDist === dTop) {
                cY = bbox.y;
                type = 'top';
            } else if (minDist === dBottom) {
                cY = bbox.y + bbox.height;
                type = 'bottom';
            } else if (minDist === dLeft) {
                cX = bbox.x;
                type = 'left';
            } else {
                cX = bbox.x + bbox.width;
                type = 'right';
            }
        }
    } catch (e) {
        console.warn("Error in getClosestPointOnShape:", e);
        cX = lPt.x;
        cY = lPt.y; // Fallback to original point in local coords
    }

    let globalCPt = DOM.svgCanvas.createSVGPoint();
    globalCPt.x = cX;
    globalCPt.y = cY;
    globalCPt = globalCPt.matrixTransform(gM); // Transform local closest point back to global coords

    return {
        x: isNaN(globalCPt.x) ? 0 : globalCPt.x,
        y: isNaN(globalCPt.y) ? 0 : globalCPt.y,
        anchorType: type
    };
}