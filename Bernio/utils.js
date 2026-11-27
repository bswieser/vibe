// utils.js
import {
    generateId,
    rectsIntersect,
    lineIntersectsRect,
    rgbToHex,
    formatSVGMarkup,
    parseTransformMatrix,
    formatTransformWithTranslation,
    updateTransformTranslation
} from './bernio-engine.js';

export {
    generateId,
    rectsIntersect,
    lineIntersectsRect,
    rgbToHex,
    parseTransformMatrix,
    formatTransformWithTranslation,
    updateTransformTranslation
};

/**
 * Returns the cumulative 2D affine matrix of an SVG element relative to svgCanvasElement.
 * Accurately includes parent group transforms (scale, rotation, translation).
 */
export function getElementWorldMatrix(el, svgCanvasElement) {
    if (!el || !svgCanvasElement) return svgCanvasElement?.createSVGMatrix?.() || null;
    let ctm = typeof el.getCTM === 'function' ? el.getCTM() : null;
    if (!ctm) {
        const t = el.transform?.baseVal?.consolidate();
        ctm = t ? t.matrix : svgCanvasElement.createSVGMatrix();
    }
    const rootCtm = typeof svgCanvasElement.getCTM === 'function' ? svgCanvasElement.getCTM() : null;
    if (rootCtm) {
        try {
            ctm = rootCtm.inverse().multiply(ctm);
        } catch {
            // Keep ctm if non-invertible
        }
    }
    return ctm;
}

export function getSvgCoordinates(evt, svgCanvasElement) {
    const CTM = svgCanvasElement.getScreenCTM();
    if (!CTM) return { x: 0, y: 0 };
    const iCTM = CTM.inverse();
    const cX = evt.touches ? evt.touches[0].clientX : evt.clientX;
    const cY = evt.touches ? evt.touches[0].clientY : evt.clientY;
    const pt = svgCanvasElement.createSVGPoint();
    pt.x = cX;
    pt.y = cY;
    return pt.matrixTransform(iCTM);
}

export function getContainerCoordinates(evt, contEl) {
    const r = contEl.getBoundingClientRect();
    const cX = evt.touches ? evt.touches[0].clientX : evt.clientX;
    const cY = evt.touches ? evt.touches[0].clientY : evt.clientY;
    return { x: cX - r.left + contEl.scrollLeft, y: cY - r.top + contEl.scrollTop };
}

export function getGlobalBBox(el, svgCanvasElement) {
    if (!el || typeof el.getBBox !== 'function') return null;

    let bbox;
    try {
        bbox = el.getBBox();
    } catch (e) {
        let transformMatrix = el.getCTM ? el.getCTM() : null;
        if (!transformMatrix) {
            const ownTransform = el.transform?.baseVal?.consolidate();
            transformMatrix = ownTransform ? ownTransform.matrix : svgCanvasElement.createSVGMatrix();
        }
        const originPoint = svgCanvasElement.createSVGPoint();
        originPoint.x = 0;
        originPoint.y = 0;
        const globalOrigin = originPoint.matrixTransform(transformMatrix);
        return {
            x: globalOrigin.x,
            y: globalOrigin.y,
            width: 0,
            height: 0,
            right: globalOrigin.x,
            bottom: globalOrigin.y
        };
    }

    let ctm = el.getCTM ? el.getCTM() : null;
    if (!ctm) {
        const t = el.transform?.baseVal?.consolidate();
        ctm = t ? t.matrix : svgCanvasElement.createSVGMatrix();
    }
    // Remove root svgCanvas CTM offset if present so coords are in svgCanvas space
    const rootCtm = svgCanvasElement.getCTM ? svgCanvasElement.getCTM() : null;
    if (rootCtm) {
        try {
            ctm = rootCtm.inverse().multiply(ctm);
        } catch {
            // Keep ctm if non-invertible
        }
    }

    const p1 = svgCanvasElement.createSVGPoint(); p1.x = bbox.x; p1.y = bbox.y;
    const p2 = svgCanvasElement.createSVGPoint(); p2.x = bbox.x + bbox.width; p2.y = bbox.y;
    const p3 = svgCanvasElement.createSVGPoint(); p3.x = bbox.x; p3.y = bbox.y + bbox.height;
    const p4 = svgCanvasElement.createSVGPoint(); p4.x = bbox.x + bbox.width; p4.y = bbox.y + bbox.height;

    const P1 = p1.matrixTransform(ctm);
    const P2 = p2.matrixTransform(ctm);
    const P3 = p3.matrixTransform(ctm);
    const P4 = p4.matrixTransform(ctm);

    const mX = Math.min(P1.x, P2.x, P3.x, P4.x);
    const mY = Math.min(P1.y, P2.y, P3.y, P4.y);
    const maX = Math.max(P1.x, P2.x, P3.x, P4.x);
    const maY = Math.max(P1.y, P2.y, P3.y, P4.y);

    return { x: mX, y: mY, width: maX - mX, height: maY - mY, right: maX, bottom: maY };
}

export function formatSVG(svgStr) {
    try {
        if (typeof DOMParser !== 'undefined' && typeof XMLSerializer !== 'undefined') {
            const p = new DOMParser();
            const x = p.parseFromString(svgStr, 'image/svg+xml');
            if (!x.getElementsByTagName('parsererror').length && x.documentElement) {
                const s = new XMLSerializer();
                return formatSVGMarkup(s.serializeToString(x.documentElement));
            }
        }
        return formatSVGMarkup(svgStr);
    } catch {
        return formatSVGMarkup(svgStr);
    }
}

export function showConfirmationModal(modalMessageEl, confirmationModalEl, currentModalActionRef, message, onConfirm) {
    if (modalMessageEl) modalMessageEl.textContent = message;
    if (confirmationModalEl) confirmationModalEl.classList.remove('hidden');
    if (currentModalActionRef) currentModalActionRef.action = onConfirm;
}
