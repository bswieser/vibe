// utils.js
import * as AppState from './state.js'; // For AppState.currentModalActionObject if needed directly
import * as DOM from './dom.js';       // For modal DOM elements if not passed as params

export function generateId(prefix = 'item') {
    return prefix + '_' + Date.now() + '_' + Math.random().toString(36).substr(2, 9);
}

export function getSvgCoordinates(evt, svgCanvasElement) {
    const CTM = svgCanvasElement.getScreenCTM();
    if (!CTM) return {x: 0, y: 0}; // Should not happen if element is in DOM and rendered
    const iCTM = CTM.inverse();
    const cX = evt.touches ? evt.touches[0].clientX : evt.clientX;
    const cY = evt.touches ? evt.touches[0].clientY : evt.clientY;
    let pt = svgCanvasElement.createSVGPoint();
    pt.x = cX;
    pt.y = cY;
    return pt.matrixTransform(iCTM);
}

export function getContainerCoordinates(evt, contEl) {
    const r = contEl.getBoundingClientRect();
    const cX = evt.touches ? evt.touches[0].clientX : evt.clientX;
    const cY = evt.touches ? evt.touches[0].clientY : evt.clientY;
    return {x: cX - r.left + contEl.scrollLeft, y: cY - r.top + contEl.scrollTop};
}

export function rectsIntersect(r1, r2) {
    return !(r2.x > r1.x + r1.width || r2.x + r2.width < r1.x || r2.y > r1.y + r1.height || r2.y + r2.height < r1.y);
}

export function getGlobalBBox(el, svgCanvasElement) {
    if (!el || typeof el.getBBox !== 'function') {
        // console.warn("getGlobalBBox: Element is null or not an SVGLocatable", el);
        return null;
    }

    let bbox;
    try {
        bbox = el.getBBox();
    } catch (e) {
        // console.warn(`getGlobalBBox: getBBox() failed for element #${el.id}. Fallback to zero-size bbox at transformed origin.`, e);
        // Determine the element's matrix (CTM if available, otherwise its own transform or identity)
        let transformMatrix = el.getCTM(); // Try to get CTM first
        if (!transformMatrix) { // Fallback if CTM is null (e.g., element not rendered or display:none)
            const ownTransform = el.transform.baseVal.consolidate();
            transformMatrix = ownTransform ? ownTransform.matrix : svgCanvasElement.createSVGMatrix(); // Default to identity if no transform
        }

        // Transform the point (0,0) from the element's local space to global space
        // This gives the top-left of the element's own coordinate system in global space
        let originPoint = svgCanvasElement.createSVGPoint();
        originPoint.x = 0;
        originPoint.y = 0;
        const globalOrigin = originPoint.matrixTransform(transformMatrix);

        return {
            x: globalOrigin.x, y: globalOrigin.y,
            width: 0, height: 0, // Since getBBox failed, assume zero size
            right: globalOrigin.x, bottom: globalOrigin.y
        };
    }

    // If getBBox() succeeded, proceed to transform its corners
    let ctm = el.getCTM();
    if (!ctm) {
        // This fallback might be needed if an element is in the DOM but somehow not fully rendered
        // or if there's a browser quirk. It uses the element's own transform.
        // console.warn(`getGlobalBBox: Element #${el.id} has no CTM after successful getBBox. Using its local transform relative to SVG origin.`);
        const t = el.transform.baseVal.consolidate();
        ctm = t ? t.matrix : svgCanvasElement.createSVGMatrix(); // Fallback to identity matrix
    }

    // Create points for the four corners of the local bounding box
    const p1 = svgCanvasElement.createSVGPoint(); p1.x = bbox.x; p1.y = bbox.y;
    const p2 = svgCanvasElement.createSVGPoint(); p2.x = bbox.x + bbox.width; p2.y = bbox.y;
    const p3 = svgCanvasElement.createSVGPoint(); p3.x = bbox.x; p3.y = bbox.y + bbox.height;
    const p4 = svgCanvasElement.createSVGPoint(); p4.x = bbox.x + bbox.width; p4.y = bbox.y + bbox.height;

    // Transform these points using the element's CTM
    const P1 = p1.matrixTransform(ctm);
    const P2 = p2.matrixTransform(ctm);
    const P3 = p3.matrixTransform(ctm);
    const P4 = p4.matrixTransform(ctm);

    // Determine the min/max x and y of the transformed points to get the global bounding box
    const mX = Math.min(P1.x, P2.x, P3.x, P4.x);
    const mY = Math.min(P1.y, P2.y, P3.y, P4.y);
    const maX = Math.max(P1.x, P2.x, P3.x, P4.x);
    const maY = Math.max(P1.y, P2.y, P3.y, P4.y);

    return {x: mX, y: mY, width: maX - mX, height: maY - mY, right: maX, bottom: maY};
}


export function formatSVG(svgStr) {
    try {
        const p = new DOMParser();
        const x = p.parseFromString(svgStr, "image/svg+xml");
        if (x.getElementsByTagName("parsererror").length) {
            console.error("SVG parsing error in formatSVG:", x.getElementsByTagName("parsererror")[0].textContent);
            return svgStr; // Return original string on error
        }
        const s = new XMLSerializer();
        let f = s.serializeToString(x.documentElement);
        // Basic pretty printing
        f = f.replace(/>\s*</g, '>\n<').replace(/></g, '>\n<'); // Add newlines between tags
        const ls = f.split('\n');
        let iL = 0; // Indentation level
        const iS = "  "; // Indentation string (2 spaces)
        return ls.map(l => {
            let cI = iL; // Current indentation for this line
            if (l.match(/^<\/\w/) && iL > 0) { // Closing tag
                iL--;
                cI = iL; // Indent closing tag same as its opening tag's content
            }
            const iLn = iS.repeat(cI) + l.trim();
            if (l.match(/^<\w/) && !l.match(/\/>$/) && !l.match(/^<\/\w/)) { // Opening tag (not self-closing)
                iL++;
            }
            return iLn;
        }).join('\n');
    } catch (e) {
        console.error("Error in formatSVG:", e);
        return svgStr; // Return original string on error
    }
}

export function showConfirmationModal(modalMessageEl, confirmationModalEl, currentModalActionRef, message, onConfirm) {
    if (modalMessageEl) modalMessageEl.textContent = message;
    if (confirmationModalEl) confirmationModalEl.classList.remove('hidden');
    if (currentModalActionRef) currentModalActionRef.action = onConfirm; // Store the confirm action
}

export function rgbToHex(rgb) {
    if (!rgb || typeof rgb !== 'string') return rgb; // Return if null, undefined, or not a string
    if (rgb.startsWith('#')) return rgb; // Already hex
    if (!rgb.startsWith('rgb')) return rgb; // Not an rgb string we can parse

    // Get parts of the RGB string
    let sep = rgb.indexOf(",") > -1 ? "," : " "; // Can be comma or space separated
    let parts = rgb.substr(rgb.indexOf("(") + 1).split(")")[0].split(sep);

    // Handle potential alpha value (rgba) by taking only the first 3 parts
    if (parts.length < 3) return rgb; // Not a valid rgb string

    let r = parseInt(parts[0], 10);
    let g = parseInt(parts[1], 10);
    let b = parseInt(parts[2], 10);

    // Convert to hex, ensuring two digits
    const rHex = r.toString(16).padStart(2, '0');
    const gHex = g.toString(16).padStart(2, '0');
    const bHex = b.toString(16).padStart(2, '0');

    return "#" + rHex + gHex + bHex;
}
