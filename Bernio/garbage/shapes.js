// shapes.js
import * as AppState from './state.js';
import * as DOM from './dom.js';
import { generateId, getGlobalBBox, showConfirmationModal } from './utils.js';
import { saveState } from './history.js';
import { updateAllLineHandles, recreateLineHandles, updateLineConnections as updateConnectedLinesToShape, addLineData, updateCurvePath as updateLineCurvePath } from './lines.js';

const SVG_NAMESPACE = AppState.SVG_NAMESPACE;
const connectionPointRadius = 5;
const resizeHandleRadius = 4;

// --- Helper Functions for Curved Lines ---

/**
 * Parses a line or path element to get its start, end, and control points.
 * @param {SVGElement} lineElement - The <line> or <path> element.
 * @returns {{start: {x,y}, end: {x,y}, control: {x,y}}}
 */
export function getPointsFromPath(lineElement) {
    if (!lineElement) return { start: {x:0, y:0}, control: {x:0, y:0}, end: {x:0, y:0} };

    if (lineElement.tagName.toLowerCase() === 'line') {
        const x1 = parseFloat(lineElement.getAttribute('x1') || 0);
        const y1 = parseFloat(lineElement.getAttribute('y1') || 0);
        const x2 = parseFloat(lineElement.getAttribute('x2') || 0);
        const y2 = parseFloat(lineElement.getAttribute('y2') || 0);
        // For a straight line, the "control" point can be the midpoint.
        return {
            start: { x: x1, y: y1 },
            control: { x: (x1 + x2) / 2, y: (y1 + y2) / 2 },
            end: { x: x2, y: y2 }
        };
    } else if (lineElement.tagName.toLowerCase() === 'path') {
        const d = lineElement.getAttribute('d') || "M 0 0 Q 0 0 0 0";
        // Expected format: "M startX startY Q controlX controlY endX endY"
        const parts = d.replace(/[M,Q]/g, ' ').split(/\s+/).filter(p => p !== '');
        if (parts.length >= 6) {
            return {
                start: { x: parseFloat(parts[0]), y: parseFloat(parts[1]) },
                control: { x: parseFloat(parts[2]), y: parseFloat(parts[3]) },
                end: { x: parseFloat(parts[4]), y: parseFloat(parts[5]) }
            };
        }
    }
    // Fallback for unexpected types or malformed 'd' attribute
    return { start: {x:0, y:0}, control: {x:0, y:0}, end: {x:0, y:0} };
}

/**
 * Updates the 'd' attribute of a curved line (path) based on new points.
 * @param {object} lineData - The line's data object from AppState.
 * @param {{x,y}} start - The new start point.
 * @param {{x,y}} end - The new end point.
 * @param {{x,y}} control - The new control point.
 */
export function updateCurvePath(lineData, start, end, control) {
    updateLineCurvePath(lineData, start, end, control);
}


/**
 * Calculates the collective global bounding box of a group's children.
 * @param {object} groupData - The group data object from AppState.shapes.
 * @param {SVGElement} svgCanvas - The main SVG canvas element.
 * @returns {object|null} The global bounding box { x, y, width, height, right, bottom } or null if no children/error.
 */
export function getGlobalBBoxOfChildren(groupData, svgCanvas) {
    if (!groupData || !groupData.children || groupData.children.length === 0) {
        if (groupData.element && typeof groupData.element.getBBox === 'function') {
            try {
                return getGlobalBBox(groupData.element, svgCanvas);
            } catch (e) { return null; }
        }
        return null;
    }

    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    let hasValidChildBBox = false;

    groupData.children.forEach(childId => {
        const childElement = document.getElementById(childId);
        if (childElement) {
            // If the child is a line group, get BBox of its visual element for accuracy.
            const elementForBBox = childElement.classList.contains('line') ? childElement.querySelector('.line-visual') : childElement;
            const childBBox = getGlobalBBox(elementForBBox, svgCanvas);
            if (childBBox) {
                minX = Math.min(minX, childBBox.x);
                minY = Math.min(minY, childBBox.y);
                maxX = Math.max(maxX, childBBox.right);
                maxY = Math.max(maxY, childBBox.bottom);
                hasValidChildBBox = true;
            }
        }
    });

    if (!hasValidChildBBox) {
        if (groupData.element && typeof groupData.element.getBBox === 'function') {
            try { return getGlobalBBox(groupData.element, svgCanvas); } catch(e) { return null;}
        }
        return null;
    }
    return { x: minX, y: minY, width: maxX - minX, height: maxY - minY, right: maxX, bottom: maxY };
}


// Adds shape data to AppState and sets up its visual components like handles.
export function addShapeData(groupElement, shapeVisualElement, type, textContent = "") {
    const textElement = (type === 'textShape') ? groupElement : groupElement.querySelector('text.svg-text-label');
    const shapeData = {
        id: groupElement.id,
        type, // 'rect', 'circle', 'ellipse', 'textShape', 'group'
        element: groupElement, // The main <g> or <text> element
        shapeEl: (type === 'textShape' ? null : shapeVisualElement), // The visual <rect>, <circle>, <ellipse>
        textEl: textElement, // The <text> element for the label
        connections: [], // Array of { lineId: string, end: 'start'|'end' }
        textContent: textContent,
        children: (type === 'group' ? [] : undefined) // For groups, array of child element IDs
    };

    if (type === 'group' && groupElement) { // If it's a group, try to populate children from DOM
        shapeData.children = Array.from(groupElement.children)
            .map(childNode => childNode.id)
            .filter(id => {
                const childExists = document.getElementById(id);
                return id && childExists && (
                    childExists.classList.contains('shape') ||
                    childExists.classList.contains('line') ||
                    childExists.classList.contains('text-shape')
                );
            });
    }

    AppState.addShapeToState(shapeData); // Add to global state

    if (type !== 'textShape') {
        addConnectionPoints(shapeData);
        addResizeHandles(shapeData);
    }
    updateTextLabelPosition(shapeData);
    return shapeData;
}

// Creates a new shape (rect, circle, ellipse) with a surrounding group for transformations and text.
export function createShape(type, x, y, width, height, textContent = ""){
    const groupId = generateId('group_' + type);
    const groupElement = document.createElementNS(SVG_NAMESPACE,'g');
    groupElement.id = groupId;
    groupElement.classList.add('shape', 'draggable', type);

    let shapeVisualElement, groupTranslateX = x, groupTranslateY = y;

    if(type==='rect'){
        shapeVisualElement=document.createElementNS(SVG_NAMESPACE,'rect');
        shapeVisualElement.setAttribute('x', String(-width/2));
        shapeVisualElement.setAttribute('y', String(-height/2));
        shapeVisualElement.setAttribute('width',String(width));
        shapeVisualElement.setAttribute('height',String(height));
        shapeVisualElement.setAttribute('rx','5');
        shapeVisualElement.setAttribute('ry','5');
        groupTranslateX += width / 2;
        groupTranslateY += height / 2;
    } else if(type==='circle'){
        shapeVisualElement=document.createElementNS(SVG_NAMESPACE,'circle');
        const radius = Math.min(width,height)/2;
        shapeVisualElement.setAttribute('cx','0');
        shapeVisualElement.setAttribute('cy','0');
        shapeVisualElement.setAttribute('r',String(radius));
        groupTranslateX += radius;
        groupTranslateY += radius;
    } else if(type==='ellipse'){
        shapeVisualElement=document.createElementNS(SVG_NAMESPACE,'ellipse');
        shapeVisualElement.setAttribute('cx','0');
        shapeVisualElement.setAttribute('cy','0');
        shapeVisualElement.setAttribute('rx',String(width/2));
        shapeVisualElement.setAttribute('ry',String(height/2));
        groupTranslateX += width / 2;
        groupTranslateY += height / 2;
    } else {
        console.error("Unknown shape type in createShape:", type);
        return null;
    }
    shapeVisualElement.setAttribute('fill',AppState.nextFillColor);
    shapeVisualElement.setAttribute('stroke',AppState.nextLineColor);
    shapeVisualElement.setAttribute('stroke-width','1.5');
    groupElement.appendChild(shapeVisualElement);
    groupElement.setAttribute('transform',`translate(${groupTranslateX},${groupTranslateY})`);

    const textElement = createTextLabel(textContent, 0, 0);
    groupElement.appendChild(textElement);

    const defs = DOM.svgCanvas.querySelector('defs');
    const insertBeforeTarget = (defs && defs.nextSibling) ? defs.nextSibling : DOM.svgCanvas.firstChild;
    DOM.svgCanvas.insertBefore(groupElement, insertBeforeTarget);

    return addShapeData(groupElement, shapeVisualElement, type, textContent);
}

// Creates a standalone SVG text element.
export function createTextShape(x, y, initialText = "Text"){
    const id = generateId('textshape');
    const textElement = document.createElementNS(SVG_NAMESPACE,'text');
    textElement.id = id;
    textElement.setAttribute('x',String(x));
    textElement.setAttribute('y',String(y));
    textElement.classList.add('text-shape','draggable', 'svg-text-label');
    textElement.style.fontFamily = AppState.nextFontFamily;
    textElement.style.fontSize = AppState.nextFontSize + 'px';
    textElement.style.fill = AppState.nextFontColor;
    if(AppState.nextFontBold) textElement.style.fontWeight = 'bold';
    if(AppState.nextFontItalic) textElement.style.fontStyle = 'italic';
    const linesArray = initialText.split('\n');
    if(linesArray.length > 1){
        linesArray.forEach((line, index)=>{
            const tspan = document.createElementNS(SVG_NAMESPACE,"tspan");
            tspan.setAttribute("x",String(x));
            tspan.setAttribute("dy",index === 0 ? "0" : "1.2em");
            tspan.textContent = line;
            textElement.appendChild(tspan);
        });
    } else {
        textElement.textContent = initialText;
    }
    const defs = DOM.svgCanvas.querySelector('defs');
    const insertBeforeTarget = (defs && defs.nextSibling) ? defs.nextSibling : DOM.svgCanvas.firstChild;
    DOM.svgCanvas.insertBefore(textElement, insertBeforeTarget);

    return addShapeData(textElement, null, 'textShape', initialText);
}

// Adds connection points (visual anchors) to a shape.
export function addConnectionPoints(shapeData){
    const groupElement = shapeData.element;
    groupElement.querySelectorAll('.connection-point').forEach(cp=>cp.remove());
    if (shapeData.type === 'group' || shapeData.type === 'textShape') return;

    const shapeVisualElement = shapeData.shapeEl;
    if(!shapeVisualElement || typeof shapeVisualElement.getBBox !== 'function') return;
    const bbox = shapeVisualElement.getBBox();

    const pointsData=[
        {type:'top',    cx:bbox.x+bbox.width/2, cy:bbox.y},
        {type:'bottom', cx:bbox.x+bbox.width/2, cy:bbox.y+bbox.height},
        {type:'left',   cx:bbox.x,              cy:bbox.y+bbox.height/2},
        {type:'right',  cx:bbox.x+bbox.width,   cy:bbox.y+bbox.height/2}
    ];
    pointsData.forEach(pD=>{
        const point = document.createElementNS(SVG_NAMESPACE,'circle');
        point.setAttribute('cx',String(pD.cx));
        point.setAttribute('cy',String(pD.cy));
        point.setAttribute('r',String(connectionPointRadius));
        point.classList.add('connection-point');
        point.dataset.anchorType = pD.type;
        point.dataset.parentId = shapeData.id;
        groupElement.appendChild(point);
    });
}
// Updates positions of existing connection points if shape resizes.
export function updateConnectionPoints(shapeData){
    if (shapeData.type === 'group' || shapeData.type === 'textShape') return;
    const groupElement = shapeData.element;
    const shapeVisualElement = shapeData.shapeEl;
    if(!shapeVisualElement || typeof shapeVisualElement.getBBox !== 'function')return;
    const bbox = shapeVisualElement.getBBox();
    const points = groupElement.querySelectorAll('.connection-point');
    points.forEach(point=>{
        const type=point.dataset.anchorType;
        if(type==='top'){point.setAttribute('cx',String(bbox.x+bbox.width/2));point.setAttribute('cy',String(bbox.y));}
        else if(type==='bottom'){point.setAttribute('cx',String(bbox.x+bbox.width/2));point.setAttribute('cy',String(bbox.y+bbox.height));}
        else if(type==='left'){point.setAttribute('cx',String(bbox.x));point.setAttribute('cy',String(bbox.y+bbox.height/2));}
        else if(type==='right'){point.setAttribute('cx',String(bbox.x+bbox.width));point.setAttribute('cy',String(bbox.y+bbox.height/2));}
    });
}

// Adds resize handles to a shape.
export function addResizeHandles(shapeData){
    const groupElement = shapeData.element;
    groupElement.querySelectorAll('.resize-handle').forEach(h=>h.remove());

    let handleTypes;
    if (shapeData.type === 'group') {
        handleTypes = ['nw', 'ne', 'se', 'sw'];
    } else if (shapeData.type === 'rect') {
        handleTypes = ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'];
    } else if (shapeData.type === 'circle' || shapeData.type === 'ellipse') {
        handleTypes = ['n', 'e', 's', 'w'];
    } else {
        return;
    }

    handleTypes.forEach(type=>{
        const handle=document.createElementNS(SVG_NAMESPACE,'circle');
        handle.classList.add('resize-handle');
        handle.dataset.handleType=type;
        handle.setAttribute('r',String(resizeHandleRadius));
        groupElement.appendChild(handle);
    });
    updateResizeHandles(shapeData);
}

// Updates positions of existing resize handles.
export function updateResizeHandles(shapeData){
    const groupElement = shapeData.element;
    const handles = groupElement.querySelectorAll('.resize-handle');
    if (handles.length === 0) return;

    if (shapeData.type === 'group') {
        const childrenGlobalBBox = getGlobalBBoxOfChildren(shapeData, DOM.svgCanvas);
        if (!childrenGlobalBBox) {
            handles.forEach(h => h.style.visibility = 'hidden');
            return;
        }
        const groupMatrix = groupElement.transform.baseVal.consolidate()?.matrix || DOM.svgCanvas.createSVGMatrix();
        const invGroupMatrix = groupMatrix.inverse();

        handles.forEach(h => {
            const type = h.dataset.handleType;
            let globalPt = DOM.svgCanvas.createSVGPoint();
            if (type === 'nw') { globalPt.x = childrenGlobalBBox.x; globalPt.y = childrenGlobalBBox.y; }
            else if (type === 'ne') { globalPt.x = childrenGlobalBBox.right; globalPt.y = childrenGlobalBBox.y; }
            else if (type === 'se') { globalPt.x = childrenGlobalBBox.right; globalPt.y = childrenGlobalBBox.bottom; }
            else if (type === 'sw') { globalPt.x = childrenGlobalBBox.x; globalPt.y = childrenGlobalBBox.bottom; }
            else { return; }

            const localPt = globalPt.matrixTransform(invGroupMatrix);
            h.setAttribute('cx', String(localPt.x));
            h.setAttribute('cy', String(localPt.y));
            h.style.visibility = groupElement.classList.contains('selected') ? 'visible' : 'hidden';
        });

    } else {
        const shapeVisualElement = shapeData.shapeEl;
        if(!shapeVisualElement || typeof shapeVisualElement.getBBox !== 'function') return;
        const bbox = shapeVisualElement.getBBox();

        handles.forEach(h=>{
            const type=h.dataset.handleType;
            let cx,cy;
            if(shapeData.type==='rect'){
                if(type.includes('n'))cy=bbox.y; else if(type.includes('s'))cy=bbox.y+bbox.height; else cy=bbox.y+bbox.height/2;
                if(type.includes('w'))cx=bbox.x; else if(type.includes('e'))cx=bbox.x+bbox.width; else cx=bbox.x+bbox.width/2;
            } else {
                const shapeCenterX=parseFloat(shapeVisualElement.getAttribute('cx')||0);
                const shapeCenterY=parseFloat(shapeVisualElement.getAttribute('cy')||0);
                const radiusX=(shapeData.type==='circle')?parseFloat(shapeVisualElement.getAttribute('r')):parseFloat(shapeVisualElement.getAttribute('rx'));
                const radiusY=(shapeData.type==='circle')?parseFloat(shapeVisualElement.getAttribute('r')):parseFloat(shapeVisualElement.getAttribute('ry'));
                if(type==='n'){cx=shapeCenterX;cy=shapeCenterY-radiusY;}
                else if(type==='s'){cx=shapeCenterX;cy=shapeCenterY+radiusY;}
                else if(type==='w'){cx=shapeCenterX-radiusX;cy=shapeCenterY;}
                else if(type==='e'){cx=shapeCenterX+radiusX;cy=shapeCenterY;}
            }
            h.setAttribute('cx',String(cx)); h.setAttribute('cy',String(cy));
            h.style.visibility = groupElement.classList.contains('selected') ? 'visible' : 'hidden';
        });
    }
}


// Creates an SVG text label element.
export function createTextLabel(textContent, x, y, lineId = null){
    const textElement = document.createElementNS(SVG_NAMESPACE,"text");
    textElement.setAttribute("x",String(x));
    textElement.setAttribute("y",String(y));
    textElement.classList.add("svg-text-label");
    textElement.setAttribute('text-anchor', 'middle');
    textElement.setAttribute('dominant-baseline', 'middle');
    textElement.style.fontFamily = AppState.nextFontFamily;
    textElement.style.fontSize = AppState.nextFontSize + 'px';
    textElement.style.fill = AppState.nextFontColor;
    if(AppState.nextFontBold) textElement.style.fontWeight = 'bold';
    if(AppState.nextFontItalic) textElement.style.fontStyle = 'italic';

    if(textContent && typeof textContent ==='string'){
        const lines = textContent.split('\n');
        if(lines.length > 1){
            lines.forEach((line, index)=>{
                const tspan = document.createElementNS(SVG_NAMESPACE,"tspan");
                tspan.setAttribute("x",String(x));
                tspan.setAttribute("dy",index === 0 ? "0" : "1.2em");
                tspan.textContent = line;
                textElement.appendChild(tspan);
            });
        }else{
            textElement.textContent = textContent;
        }
    }else{
        textElement.textContent = textContent || "";
    }
    if(lineId) textElement.dataset.lineId = lineId;
    return textElement;
}

// Updates the position of a text label associated with a shape or line.
export function updateTextLabelPosition(elementData, createIfNeeded = false){
    if(!elementData) return null;
    let textEl = elementData.textEl;

    if (createIfNeeded && !textEl && elementData.textContent) {
        let x = 0, y = 0;
        // Use visualEl for line positioning
        const visualElement = elementData.visualEl || elementData.element;
        if (elementData.type === 'line' || elementData.type === 'curved') {
            const pts = getPointsFromPath(visualElement);
            x = (pts.start.x + pts.end.x) / 2;
            y = (pts.start.y + pts.end.y) / 2 - 5;
        }
        textEl = createTextLabel(elementData.textContent, x, y, (elementData.type === 'line' || elementData.type === 'curved') ? elementData.id : null);
        elementData.textEl = textEl;
        // Append text to line group or shape group
        elementData.element.appendChild(textEl);
    }

    if(!textEl) return null;

    if(elementData.type==='textShape'){
        const textX = textEl.getAttribute('x');
        Array.from(textEl.querySelectorAll('tspan')).forEach(ts=>ts.setAttribute('x',textX));
    } else if(elementData.type==='rect'||elementData.type==='circle'||elementData.type==='ellipse'||elementData.type==='group'){
        textEl.setAttribute("x","0");
        textEl.setAttribute("y","0");
        Array.from(textEl.children).forEach(tspan=>{if(tspan.tagName.toLowerCase()==='tspan')tspan.setAttribute("x","0");});
    } else if (elementData.type === 'line' || elementData.type === 'curved') {
        const visualElement = elementData.visualEl;
        if (!visualElement) return null;
        let midX, midY;
        const pts = getPointsFromPath(visualElement);
        midX=(pts.start.x+pts.end.x)/2;
        midY=(pts.start.y+pts.end.y)/2 - 10; // offset above the line

        textEl.setAttribute("x",String(midX));
        textEl.setAttribute("y",String(midY));
        Array.from(textEl.children).forEach(tspan=>{if(tspan.tagName.toLowerCase()==='tspan')tspan.setAttribute("x",String(midX));});
    }
    return textEl;
}

// --- Grouping, Aligning, Distributing Functions ---
export function groupSelectedElements() {
    const elementsToGroup = AppState.selectedElements.filter(el =>
        (el.classList.contains('shape') || el.classList.contains('text-shape') || el.classList.contains('line')) &&
        !el.closest('g.group') // Ensure element is not already a child of a group
    );

    if (elementsToGroup.length < 2) {
        showConfirmationModal(DOM.modalMessage, DOM.confirmationModal, AppState.currentModalActionObject, "Select at least two ungrouped items to group.", () => { DOM.confirmationModal.classList.add('hidden'); });
        return;
    }

    const groupId = generateId('group_master');
    const groupElement = document.createElementNS(SVG_NAMESPACE, 'g');
    groupElement.setAttribute('id', groupId);
    groupElement.classList.add('shape', 'group', 'draggable');

    const groupTransformMatrix = groupElement.transform.baseVal.consolidate().matrix;
    const invGroupTransformMatrix = groupTransformMatrix.inverse();

    elementsToGroup.forEach(el => {
        const originalGlobalMatrix = el.getCTM() || DOM.svgCanvas.createSVGMatrix();
        const newLocalMatrix = invGroupTransformMatrix.multiply(originalGlobalMatrix);
        el.setAttribute('transform', `matrix(${newLocalMatrix.a} ${newLocalMatrix.b} ${newLocalMatrix.c} ${newLocalMatrix.d} ${newLocalMatrix.e} ${newLocalMatrix.f})`);
        groupElement.appendChild(el);
    });

    DOM.svgCanvas.appendChild(groupElement);

    const groupData = addShapeData(groupElement, null, 'group', "");

    elementsToGroup.forEach(el => {
        let shapeIdx = AppState.shapes.findIndex(s => s.id === el.id);
        if (shapeIdx > -1) AppState.shapes.splice(shapeIdx, 1);
        let lineIdx = AppState.lines.findIndex(l => l.id === el.id);
        if (lineIdx > -1) AppState.lines.splice(lineIdx, 1);
    });

    AppState.setSelectedElementsState([groupElement]);
    saveState("group elements");
    updateResizeHandles(groupData);
}


export function ungroupSelectedElements() {
    const groupsToUngroup = AppState.selectedElements.filter(el => el.classList.contains('group'));
    if (groupsToUngroup.length === 0) {
        showConfirmationModal(DOM.modalMessage, DOM.confirmationModal, AppState.currentModalActionObject, "Select a group to ungroup.", () => { DOM.confirmationModal.classList.add('hidden'); });
        return;
    }
    const newSelections = [];
    groupsToUngroup.forEach(groupEl => {
        const groupData = AppState.shapes.find(s => s.element === groupEl && s.type === 'group');
        if (!groupData) return;

        const groupTransformMatrix = groupEl.transform.baseVal.consolidate()?.matrix || DOM.svgCanvas.createSVGMatrix();

        [...groupEl.children].forEach(childEl => {
            if(childEl.classList.contains('resize-handle') || childEl.classList.contains('connection-point') || childEl.classList.contains('svg-text-label')) return;

            const childOriginalLocalMatrix = childEl.transform.baseVal.length > 0 ? childEl.transform.baseVal.consolidate().matrix : DOM.svgCanvas.createSVGMatrix();
            const newGlobalMatrix = groupTransformMatrix.multiply(childOriginalLocalMatrix);
            childEl.setAttribute('transform', `matrix(${newGlobalMatrix.a} ${newGlobalMatrix.b} ${newGlobalMatrix.c} ${newGlobalMatrix.d} ${newGlobalMatrix.e} ${newGlobalMatrix.f})`);

            DOM.svgCanvas.insertBefore(childEl, groupEl);
            newSelections.push(childEl);

            if (childEl.classList.contains('line')) addLineData(childEl);
            else addShapeData(childEl, childEl.querySelector('rect,circle,ellipse'), childEl.classList.contains('text-shape') ? 'textShape' : 'rect');
        });

        const groupIndex = AppState.shapes.findIndex(s => s.id === groupEl.id);
        if (groupIndex > -1) AppState.shapes.splice(groupIndex, 1);
        groupEl.remove();
    });
    AppState.setSelectedElementsState(newSelections);
    saveState("ungroup elements");
}


// Aligns selected elements based on the specified type.
export function alignElements(type) {
    if (AppState.selectedElements.length < 2) {
        showConfirmationModal(DOM.modalMessage, DOM.confirmationModal, AppState.currentModalActionObject, "Select at least two elements to align.", () => { DOM.confirmationModal.classList.add('hidden'); });
        return;
    }
    const elementsWithBBoxes = AppState.selectedElements.map(el => {
        const elementForBBox = el.classList.contains('line') ? el.querySelector('.line-visual') : el;
        if (!elementForBBox) return null;
        return { element: el, bbox: getGlobalBBox(elementForBBox, DOM.svgCanvas) };
    }).filter(item => item && item.bbox);

    if (elementsWithBBoxes.length < 2) { console.warn("Not enough valid elements for alignment."); return; }

    if (type === 'circle') {
        const n = elementsWithBBoxes.length;
        const totalCenter = elementsWithBBoxes.reduce((acc, item) => ({x: acc.x + item.bbox.x + item.bbox.width / 2, y: acc.y + item.bbox.y + item.bbox.height / 2}), {x: 0, y: 0});
        const circleCenterX = totalCenter.x / n;
        const circleCenterY = totalCenter.y / n;
        let maxDist = Math.max(...elementsWithBBoxes.map(item => Math.hypot(item.bbox.x + item.bbox.width / 2 - circleCenterX, item.bbox.y + item.bbox.height / 2 - circleCenterY)));
        const radius = maxDist > 0 ? maxDist : 100;
        const angleStep = (2 * Math.PI) / n;

        elementsWithBBoxes.forEach((item, i) => {
            const el = item.element, currentBBox = item.bbox;
            const currentCenterX = currentBBox.x + currentBBox.width / 2, currentCenterY = currentBBox.y + currentBBox.height / 2;
            const angle = i * angleStep;
            const targetX = circleCenterX + radius * Math.cos(angle), targetY = circleCenterY + radius * Math.sin(angle);
            const dx = targetX - currentCenterX, dy = targetY - currentCenterY;

            const transform = el.transform.baseVal.consolidate();
            const currentMatrix = transform ? transform.matrix : DOM.svgCanvas.createSVGMatrix();
            const newMatrix = DOM.svgCanvas.createSVGMatrix().translate(dx, dy).multiply(currentMatrix);
            el.setAttribute('transform', `matrix(${newMatrix.a} ${newMatrix.b} ${newMatrix.c} ${newMatrix.d} ${newMatrix.e} ${newMatrix.f})`);
            const shapeData = AppState.shapes.find(s => s.element === el);
            if(shapeData) updateConnectedLinesToShape(shapeData.id);
        });
        saveState(`align circle`);
        return;
    }

    let targetPos;
    switch (type) {
        case 'left': targetPos = Math.min(...elementsWithBBoxes.map(item => item.bbox.x)); break;
        case 'center': targetPos = elementsWithBBoxes.reduce((sum, item) => sum + item.bbox.x + item.bbox.width / 2, 0) / elementsWithBBoxes.length; break;
        case 'right': targetPos = Math.max(...elementsWithBBoxes.map(item => item.bbox.right)); break;
        case 'top': targetPos = Math.min(...elementsWithBBoxes.map(item => item.bbox.y)); break;
        case 'middle': targetPos = elementsWithBBoxes.reduce((sum, item) => sum + item.bbox.y + item.bbox.height / 2, 0) / elementsWithBBoxes.length; break;
        case 'bottom': targetPos = Math.max(...elementsWithBBoxes.map(item => item.bbox.bottom)); break;
        default: return;
    }

    elementsWithBBoxes.forEach(item => {
        const el = item.element, currentBBox = item.bbox;
        let dx = 0, dy = 0;
        if (type === 'left') dx = targetPos - currentBBox.x;
        else if (type === 'center') dx = targetPos - (currentBBox.x + currentBBox.width / 2);
        else if (type === 'right') dx = targetPos - currentBBox.right;
        else if (type === 'top') dy = targetPos - currentBBox.y;
        else if (type === 'middle') dy = targetPos - (currentBBox.y + currentBBox.height / 2);
        else if (type === 'bottom') dy = targetPos - currentBBox.bottom;

        const transform = el.transform.baseVal.consolidate();
        const currentMatrix = transform ? transform.matrix : DOM.svgCanvas.createSVGMatrix();
        const newMatrix = DOM.svgCanvas.createSVGMatrix().translate(dx, dy).multiply(currentMatrix);
        el.setAttribute('transform', `matrix(${newMatrix.a} ${newMatrix.b} ${newMatrix.c} ${newMatrix.d} ${newMatrix.e} ${newMatrix.f})`);

        const shapeData = AppState.shapes.find(s => s.element === el);
        if (shapeData) updateConnectedLinesToShape(shapeData.id);
    });
    saveState(`align ${type}`);
}

export function distributeElements(axis) {
    if (AppState.selectedElements.length < 3) {
        showConfirmationModal(DOM.modalMessage, DOM.confirmationModal, AppState.currentModalActionObject, "Select at least three elements to distribute.", () => { DOM.confirmationModal.classList.add('hidden'); });
        return;
    }
    const elementsWithBBoxes = AppState.selectedElements.map(el => {
        const elementForBBox = el.classList.contains('line') ? el.querySelector('.line-visual') : el;
        if (!elementForBBox) return null;
        return { element: el, bbox: getGlobalBBox(elementForBBox, DOM.svgCanvas) };
    }).filter(item => item && item.bbox);

    if (elementsWithBBoxes.length < 3) return;

    if (axis === 'horizontal') elementsWithBBoxes.sort((a, b) => a.bbox.x - b.bbox.x);
    else elementsWithBBoxes.sort((a, b) => a.bbox.y - b.bbox.y);

    const first = elementsWithBBoxes[0], last = elementsWithBBoxes[elementsWithBBoxes.length - 1];
    let totalSpace, totalSize = 0;
    if (axis === 'horizontal') {
        totalSpace = last.bbox.x - (first.bbox.x + first.bbox.width);
        for (let i = 1; i < elementsWithBBoxes.length - 1; i++) totalSize += elementsWithBBoxes[i].bbox.width;
    } else {
        totalSpace = last.bbox.y - (first.bbox.y + first.bbox.height);
        for (let i = 1; i < elementsWithBBoxes.length - 1; i++) totalSize += elementsWithBBoxes[i].bbox.height;
    }

    const spacing = (totalSpace - totalSize) / (elementsWithBBoxes.length - 1);
    if (spacing < 0) {
        showConfirmationModal(DOM.modalMessage, DOM.confirmationModal, AppState.currentModalActionObject, "Cannot distribute: Elements overlap.", () => { DOM.confirmationModal.classList.add('hidden'); });
        return;
    }

    let currentPos = (axis === 'horizontal') ? first.bbox.x + first.bbox.width : first.bbox.y + first.bbox.height;
    for (let i = 1; i < elementsWithBBoxes.length - 1; i++) {
        const item = elementsWithBBoxes[i];
        const el = item.element, currentBBox = item.bbox;
        let dx = 0, dy = 0;
        if (axis === 'horizontal') {
            dx = (currentPos + spacing) - currentBBox.x;
            currentPos += spacing + currentBBox.width;
        } else {
            dy = (currentPos + spacing) - currentBBox.y;
            currentPos += spacing + currentBBox.height;
        }
        const transform = el.transform.baseVal.consolidate();
        const currentMatrix = transform ? transform.matrix : DOM.svgCanvas.createSVGMatrix();
        const newMatrix = DOM.svgCanvas.createSVGMatrix().translate(dx, dy).multiply(currentMatrix);
        el.setAttribute('transform', `matrix(${newMatrix.a} ${newMatrix.b} ${newMatrix.c} ${newMatrix.d} ${newMatrix.e} ${newMatrix.f})`);

        const shapeData = AppState.shapes.find(s => s.element === el);
        if (shapeData) updateConnectedLinesToShape(shapeData.id);
    }
    saveState(`distribute ${axis}`);
}
