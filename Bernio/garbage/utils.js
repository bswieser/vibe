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

/**
 * Checks if a line segment intersects with an axis-aligned rectangle.
 * This is a precise geometric check, not a simple bounding-box check, making it
 * accurate for diagonal lines.
 * @param {object} line - An object with the line's start and end points: {x1, y1, x2, y2}.
 * @param {object} rect - An object representing the selection rectangle: {x, y, width, height}.
 * @returns {boolean} - True if the line segment intersects the rectangle, false otherwise.
 */
export function lineIntersectsRect(line, rect) {
    /**
     * Given three collinear points p, q, r, the function checks if point q lies on line segment 'pr'
     */
    function onSegment(p, q, r) {
        return (q.x <= Math.max(p.x, r.x) && q.x >= Math.min(p.x, r.x) &&
            q.y <= Math.max(p.y, r.y) && q.y >= Math.min(p.y, r.y));
    }

    /**
     * To find orientation of ordered triplet (p, q, r).
     * @returns {number} 0 --> p, q and r are collinear
     * 1 --> Clockwise
     * 2 --> Counterclockwise
     */
    function orientation(p, q, r) {
        // See https://www.geeksforgeeks.org/orientation-3-ordered-points/ for details
        const val = (q.y - p.y) * (r.x - q.x) - (q.x - p.x) * (r.y - q.y);
        if (Math.abs(val) < 0.00001) return 0;  // Use a small epsilon for float comparisons
        return (val > 0) ? 1 : 2; // Clockwise or Counterclockwise
    }

    /**
     * The main function that returns true if line segment 'p1q1'
     * and 'p2q2' intersect.
     */
    function segmentsIntersect(p1, q1, p2, q2) {
        // Find the four orientations needed for general and special cases
        const o1 = orientation(p1, q1, p2);
        const o2 = orientation(p1, q1, q2);
        const o3 = orientation(p2, q2, p1);
        const o4 = orientation(p2, q2, q1);

        // General case: The segments cross each other
        if (o1 !== o2 && o3 !== o4) {
            return true;
        }

        // Special Cases for when points are collinear
        if (o1 === 0 && onSegment(p1, p2, q1)) return true;
        if (o2 === 0 && onSegment(p1, q2, q1)) return true;
        if (o3 === 0 && onSegment(p2, p1, q2)) return true;
        if (o4 === 0 && onSegment(p2, q1, q2)) return true;

        return false; // Doesn't fall in any of the above cases
    }

    // Create point objects for the line segment
    const p1 = { x: line.x1, y: line.y1 };
    const q1 = { x: line.x2, y: line.y2 };

    // Check if either endpoint of the line is inside the rectangle.
    // This handles cases where the line is fully contained within the marquee.
    const isP1Inside = p1.x >= rect.x && p1.x <= rect.x + rect.width && p1.y >= rect.y && p1.y <= rect.y + rect.height;
    const isQ1Inside = q1.x >= rect.x && q1.x <= rect.x + rect.width && q1.y >= rect.y && q1.y <= rect.y + rect.height;
    if (isP1Inside || isQ1Inside) {
        return true;
    }

    // Get rectangle corners
    const topLeft = { x: rect.x, y: rect.y };
    const topRight = { x: rect.x + rect.width, y: rect.y };
    const bottomLeft = { x: rect.x, y: rect.y + rect.height };
    const bottomRight = { x: rect.x + rect.width, y: rect.y + rect.height };

    // Check for intersection with each of the 4 sides of the rectangle
    if (segmentsIntersect(p1, q1, topLeft, topRight)) return true;       // Top edge
    if (segmentsIntersect(p1, q1, topRight, bottomRight)) return true; // Right edge
    if (segmentsIntersect(p1, q1, bottomRight, bottomLeft)) return true; // Bottom edge
    if (segmentsIntersect(p1, q1, bottomLeft, topLeft)) return true;      // Left edge

    return false; // No intersection found
}
