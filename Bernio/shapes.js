// shapes.js

// =================================================================================
// DATA MODEL PHILOSOPHY
// =================================================================================
// This application maintains two parallel representations of the diagram:
//
// 1. THE SVG DOM (The "View"):
//    - This is the standard SVG markup (<rect>, <line>, <g>, etc.) rendered by the browser.
//    - It is visually correct and can be exported as a standard .svg file.
//    - It does NOT contain the rich application-specific data like line-to-shape
//      connections or the logical structure of groups.
//
// 2. THE APPSTATE MODEL (The "Model" / "JSON View"):
//    - This is a JavaScript object model held in `AppState.shapes` and `AppState.lines`.
//    - It mirrors the DOM elements but enriches them with critical metadata:
//      - `connections`: Tracks which lines are connected to which shapes and at which anchors.
//      - `children`: Lists the IDs of elements contained within a group.
//      - `handles`: References to interactive control points (resize, line handles).
//    - This model is the "source of truth" for application logic and is what gets
//      exported to JSON, preserving the full editor state.
//
// Functions in this file, like `addShapeData` and `ungroupSelectedElements`, are
// responsible for keeping these two models in sync.
// =================================================================================

import * as AppState from './state.js';
import * as DOM from './dom.js'; // Assuming DOM elements like DOM.svgCanvas are initialized
import { generateId, getGlobalBBox, showConfirmationModal } from './utils.js'; // Added showConfirmationModal
import { saveState } from './history.js';
import { updateAllLineHandles, recreateLineHandles, updateLineConnections as updateConnectedLinesToShape, addLineData } from './lines.js';

const SVG_NAMESPACE = AppState.SVG_NAMESPACE;
const connectionPointRadius = 5;
const resizeHandleRadius = 4;

/**
 * Calculates the collective global bounding box of a group's children.
 * @param {object} groupData - The group data object from AppState.shapes.
 * @param {SVGElement} svgCanvas - The main SVG canvas element.
 * @returns {object|null} The global bounding box { x, y, width, height, right, bottom } or null if no children/error.
 */
export function getGlobalBBoxOfChildren(groupData, svgCanvas) {
    if (!groupData || !groupData.children || groupData.children.length === 0) {
        // If a group has no children, try to get its own bbox if it's a simple <g> element
        if (groupData.element && typeof groupData.element.getBBox === 'function') {
            try {
                // For an empty group, its own bbox might be 0,0,0,0 relative to its transform.
                // We need its global position.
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
            const childBBox = getGlobalBBox(childElement, svgCanvas); // This function handles CTM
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
        // Fallback to group's own element if children bboxes failed but group element exists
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
            .filter(id => { // Ensure child is a valid diagram element already processed or existing
                const childExists = document.getElementById(id);
                return id && childExists && (
                    childExists.classList.contains('shape') ||
                    childExists.classList.contains('line') ||
                    childExists.classList.contains('text-shape')
                );
            });
    }

    AppState.addShapeToState(shapeData); // Add to global state

    // Add handles based on type
    if (type !== 'textShape') { // Text shapes don't get these standard handles
        addConnectionPoints(shapeData); // Connection points (not for groups directly)
        addResizeHandles(shapeData);    // Resize handles
    }
    // Ensure text label position is correct after adding
    updateTextLabelPosition(shapeData);
    return shapeData;
}

// Creates a new shape (rect, circle, ellipse) with a surrounding group for transformations and text.
export function createShape(type, x, y, width, height, textContent = ""){
    const groupId = generateId('group_' + type);
    const groupElement = document.createElementNS(SVG_NAMESPACE,'g');
    groupElement.id = groupId;
    groupElement.classList.add('shape', 'draggable'); // All shapes are draggable via their group
    if (type === 'rect' || type === 'circle' || type === 'ellipse') {
        groupElement.classList.add(type); // Add specific type class for styling if needed
    }


    let shapeVisualElement, groupTranslateX = x, groupTranslateY = y;

    if(type==='rect'){
        shapeVisualElement=document.createElementNS(SVG_NAMESPACE,'rect');
        // Position rect centered within the group, group is translated to x,y of top-left
        shapeVisualElement.setAttribute('x', String(-width/2));
        shapeVisualElement.setAttribute('y', String(-height/2));
        shapeVisualElement.setAttribute('width',String(width));
        shapeVisualElement.setAttribute('height',String(height));
        shapeVisualElement.setAttribute('rx','5'); // Rounded corners
        shapeVisualElement.setAttribute('ry','5');
        groupTranslateX = x + width/2; // Group's origin at the center of the conceptual rect
        groupTranslateY = y + height/2;
    } else if(type==='circle'){
        shapeVisualElement=document.createElementNS(SVG_NAMESPACE,'circle');
        const radius = Math.min(width,height)/2;
        shapeVisualElement.setAttribute('cx','0'); // Centered in the group
        shapeVisualElement.setAttribute('cy','0');
        shapeVisualElement.setAttribute('r',String(radius));
        groupTranslateX = x + radius; // Group's origin at the center of the circle
        groupTranslateY = y + radius;
    } else if(type==='ellipse'){
        shapeVisualElement=document.createElementNS(SVG_NAMESPACE,'ellipse');
        shapeVisualElement.setAttribute('cx','0'); // Centered in the group
        shapeVisualElement.setAttribute('cy','0');
        shapeVisualElement.setAttribute('rx',String(width/2));
        shapeVisualElement.setAttribute('ry',String(height/2));
        groupTranslateX = x + width/2; // Group's origin at the center of the ellipse
        groupTranslateY = y + height/2;
    } else {
        console.error("Unknown shape type in createShape:", type);
        return null;
    }
    // Apply default styles
    shapeVisualElement.setAttribute('fill',AppState.nextFillColor);
    shapeVisualElement.setAttribute('stroke',AppState.nextLineColor);
    shapeVisualElement.setAttribute('stroke-width','1.5');
    groupElement.appendChild(shapeVisualElement);
    groupElement.setAttribute('transform',`translate(${groupTranslateX},${groupTranslateY})`);

    // Create and add text label, centered within the group
    const textElement = createTextLabel(textContent, 0, 0);
    groupElement.appendChild(textElement);

    // Add the group to the main SVG canvas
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
    textElement.classList.add('text-shape','draggable', 'svg-text-label'); // svg-text-label for common styling
    // Apply default text styles
    textElement.style.fontFamily = AppState.nextFontFamily;
    textElement.style.fontSize = AppState.nextFontSize + 'px';
    textElement.style.fill = AppState.nextFontColor;
    if(AppState.nextFontBold) textElement.style.fontWeight = 'bold';
    if(AppState.nextFontItalic) textElement.style.fontStyle = 'italic';
    // Handle multi-line text with tspans
    const linesArray = initialText.split('\n');
    if(linesArray.length > 1){
        linesArray.forEach((line, index)=>{
            const tspan = document.createElementNS(SVG_NAMESPACE,"tspan");
            tspan.setAttribute("x",String(x)); // Each tspan starts at the text element's x
            tspan.setAttribute("dy",index === 0 ? "0" : "1.2em"); // Adjust dy for subsequent lines
            tspan.textContent = line;
            textElement.appendChild(tspan);
        });
    } else {
        textElement.textContent = initialText;
    }
    // Add to canvas
    const defs = DOM.svgCanvas.querySelector('defs');
    const insertBeforeTarget = (defs && defs.nextSibling) ? defs.nextSibling : DOM.svgCanvas.firstChild;
    DOM.svgCanvas.insertBefore(textElement, insertBeforeTarget);

    return addShapeData(textElement, null, 'textShape', initialText);
}

// Adds connection points (visual anchors) to a shape.
export function addConnectionPoints(shapeData){
    const groupElement = shapeData.element;
    // Remove existing connection points first
    groupElement.querySelectorAll('.connection-point').forEach(cp=>cp.remove());
    if (shapeData.type === 'group' || shapeData.type === 'textShape') return; // Groups and textShapes don't have these

    const shapeVisualElement = shapeData.shapeEl;
    if(!shapeVisualElement || typeof shapeVisualElement.getBBox !== 'function') return; // No visual element to attach to
    const bbox = shapeVisualElement.getBBox(); // BBox is in local coords of the shapeVisualElement

    // Define anchor points relative to the bbox of the shapeVisualElement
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
        point.dataset.parentId = shapeData.id; // Link to parent shape group
        groupElement.appendChild(point); // Append to the shape's group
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
    groupElement.querySelectorAll('.resize-handle').forEach(h=>h.remove()); // Clear existing

    let handleTypes;
    if (shapeData.type === 'group') { // Groups get corner handles based on children's global bbox
        handleTypes = ['nw', 'ne', 'se', 'sw'];
    } else if (shapeData.type === 'rect') { // Rects get 8 handles
        handleTypes = ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'];
    } else if (shapeData.type === 'circle' || shapeData.type === 'ellipse') { // Circles/Ellipses get 4 cardinal handles
        handleTypes = ['n', 'e', 's', 'w'];
    } else { // textShapes or unknown don't get these handles
        return;
    }

    handleTypes.forEach(type=>{
        const handle=document.createElementNS(SVG_NAMESPACE,'circle');
        handle.classList.add('resize-handle');
        handle.dataset.handleType=type;
        handle.setAttribute('r',String(resizeHandleRadius));
        groupElement.appendChild(handle); // Append to the shape's group
    });
    updateResizeHandles(shapeData); // Position them correctly
}

// Updates positions of existing resize handles.
export function updateResizeHandles(shapeData){
    const groupElement = shapeData.element;
    const handles = groupElement.querySelectorAll('.resize-handle');
    if (handles.length === 0) return;

    if (shapeData.type === 'group') {
        const childrenGlobalBBox = getGlobalBBoxOfChildren(shapeData, DOM.svgCanvas);
        if (!childrenGlobalBBox) { // If no valid bbox (e.g., empty group), hide handles
            handles.forEach(h => h.style.visibility = 'hidden');
            return;
        }
        // Transform global bbox corners to the group's local coordinate system for handle positions
        const groupMatrix = groupElement.transform.baseVal.consolidate()?.matrix || DOM.svgCanvas.createSVGMatrix();
        const invGroupMatrix = groupMatrix.inverse();

        handles.forEach(h => {
            const type = h.dataset.handleType;
            let globalPt = DOM.svgCanvas.createSVGPoint();
            if (type === 'nw') { globalPt.x = childrenGlobalBBox.x; globalPt.y = childrenGlobalBBox.y; }
            else if (type === 'ne') { globalPt.x = childrenGlobalBBox.right; globalPt.y = childrenGlobalBBox.y; }
            else if (type === 'se') { globalPt.x = childrenGlobalBBox.right; globalPt.y = childrenGlobalBBox.bottom; }
            else if (type === 'sw') { globalPt.x = childrenGlobalBBox.x; globalPt.y = childrenGlobalBBox.bottom; }
            else { return; } // Should not happen for groups with current handleTypes

            const localPt = globalPt.matrixTransform(invGroupMatrix);
            h.setAttribute('cx', String(localPt.x));
            h.setAttribute('cy', String(localPt.y));
            h.style.visibility = groupElement.classList.contains('selected') ? 'visible' : 'hidden';
        });

    } else { // Individual shapes (rect, circle, ellipse)
        const shapeVisualElement = shapeData.shapeEl;
        if(!shapeVisualElement || typeof shapeVisualElement.getBBox !== 'function') return;
        const bbox = shapeVisualElement.getBBox(); // BBox in local coords of the shapeVisualElement

        handles.forEach(h=>{
            const type=h.dataset.handleType;
            let cx,cy;
            if(shapeData.type==='rect'){
                if(type.includes('n'))cy=bbox.y; else if(type.includes('s'))cy=bbox.y+bbox.height; else cy=bbox.y+bbox.height/2;
                if(type.includes('w'))cx=bbox.x; else if(type.includes('e'))cx=bbox.x+bbox.width; else cx=bbox.x+bbox.width/2;
            } else { // Circle or Ellipse (cx/cy are relative to shapeVisualElement's origin, usually 0,0)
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
    // Apply default text styles from AppState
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
                tspan.setAttribute("x",String(x)); // Each tspan relative to text element's x
                tspan.setAttribute("dy",index === 0 ? "0" : "1.2em"); // Adjust for multi-line
                tspan.textContent = line;
                textElement.appendChild(tspan);
            });
        }else{
            textElement.textContent = textContent;
        }
    }else{
        textElement.textContent = textContent || ""; // Handle null/undefined
    }
    if(lineId) textElement.dataset.lineId = lineId; // For associating with a line
    return textElement;
}

// Updates the position of a text label associated with a shape or line.
export function updateTextLabelPosition(elementData, createIfNeeded = false){
    if(!elementData) return null;
    let textEl = elementData.textEl;

    if (createIfNeeded && !textEl && elementData.textContent) {
        const x = (elementData.type === 'line') ? (parseFloat(elementData.element.getAttribute('x1')) + parseFloat(elementData.element.getAttribute('x2')))/2 : 0;
        const y = (elementData.type === 'line') ? (parseFloat(elementData.element.getAttribute('y1')) + parseFloat(elementData.element.getAttribute('y2')))/2 - 5 : 0;
        textEl = createTextLabel(elementData.textContent, x, y, elementData.type === 'line' ? elementData.id : null);
        elementData.textEl = textEl;
        if (elementData.type !== 'line') {
            elementData.element.appendChild(textEl);
        } else {
            (elementData.element.parentNode || DOM.svgCanvas).appendChild(textEl);
        }
    }

    if(!textEl) return null;


    if(elementData.type==='textShape'){ // Standalone text shape
        const textX = textEl.getAttribute('x');
        // Ensure all tspans align with the main text element's x attribute
        Array.from(textEl.querySelectorAll('tspan')).forEach(ts=>ts.setAttribute('x',textX));
    } else if(elementData.type==='rect'||elementData.type==='circle'||elementData.type==='ellipse'||elementData.type==='group'){
        // For shapes within a <g>, text label is typically at (0,0) relative to the group's transform.
        textEl.setAttribute("x","0");
        textEl.setAttribute("y","0");
        // Ensure tspans within are also relative to (0,0) of the text element
        Array.from(textEl.children).forEach(tspan=>{if(tspan.tagName.toLowerCase()==='tspan')tspan.setAttribute("x","0");});
    } else if(elementData.element?.classList.contains('line')){ // Line labels
        const visualElement = elementData.element;
        const x1=parseFloat(visualElement.getAttribute("x1")),y1=parseFloat(visualElement.getAttribute("y1"));
        const x2=parseFloat(visualElement.getAttribute("x2")),y2=parseFloat(visualElement.getAttribute("y2"));
        const midX=(x1+x2)/2, midY=(y1+y2)/2 - 5; // Position slightly above line center
        textEl.setAttribute("x",String(midX));
        textEl.setAttribute("y",String(midY));
        // Ensure tspans align with the text element's new x
        Array.from(textEl.children).forEach(tspan=>{if(tspan.tagName.toLowerCase()==='tspan')tspan.setAttribute("x",String(midX));});
    }
    return textEl;
}

// --- Grouping, Aligning, Distributing Functions ---
export function groupSelectedElements() {
    const elementsToGroup = AppState.selectedElements.filter(el =>
        (el.classList.contains('shape') || el.classList.contains('text-shape') || el.classList.contains('line')) &&
        !el.closest('g.group') // Prevent selecting elements already in a group
    );

    if (elementsToGroup.length < 2) {
        showConfirmationModal(DOM.modalMessage, DOM.confirmationModal, AppState.currentModalActionObject, "Select at least two ungrouped items to group.", () => { DOM.confirmationModal.classList.add('hidden'); DOM.modalConfirmBtn.textContent = 'Confirm'; DOM.modalCancelBtn.classList.remove('hidden'); });
        DOM.modalConfirmBtn.textContent = 'OK'; DOM.modalCancelBtn.classList.add('hidden');
        return;
    }

    const groupId = generateId('group_master');
    const groupElement = document.createElementNS(SVG_NAMESPACE, 'g');
    groupElement.setAttribute('id', groupId);
    groupElement.classList.add('shape', 'group', 'draggable');

    // Calculate the collective bounding box of all elements to be grouped in global coordinates
    let collectiveMinX = Infinity, collectiveMinY = Infinity;
    elementsToGroup.forEach(el => {
        const bbox = getGlobalBBox(el, DOM.svgCanvas);
        if (bbox) {
            collectiveMinX = Math.min(collectiveMinX, bbox.x);
            collectiveMinY = Math.min(collectiveMinY, bbox.y);
        }
    });
    if (collectiveMinX === Infinity) collectiveMinX = 0; // Fallback
    if (collectiveMinY === Infinity) collectiveMinY = 0;

    // Set the group's origin (translate) to this collective top-left
    groupElement.setAttribute('transform', `translate(${collectiveMinX}, ${collectiveMinY})`);
    // Add to DOM to make CTM calculations work for children, insert after defs
    const defs = DOM.svgCanvas.querySelector('defs');
    const insertBeforeTarget = (defs && defs.nextSibling) ? defs.nextSibling : DOM.svgCanvas.firstChild;
    DOM.svgCanvas.insertBefore(groupElement, insertBeforeTarget);


    const groupTransformMatrix = groupElement.transform.baseVal.consolidate().matrix;
    const invGroupTransformMatrix = groupTransformMatrix.inverse();
    const childElementIds = [];

    elementsToGroup.forEach(el => {
        childElementIds.push(el.id);
        const originalGlobalMatrix = el.getCTM() || DOM.svgCanvas.createSVGMatrix(); // CTM before reparenting

        if (el.classList.contains('line')) {
            const lineData = AppState.lines.find(l => l.id === el.id);
            let p1 = DOM.svgCanvas.createSVGPoint(); p1.x = parseFloat(el.getAttribute('x1')); p1.y = parseFloat(el.getAttribute('y1'));
            let p2 = DOM.svgCanvas.createSVGPoint(); p2.x = parseFloat(el.getAttribute('x2')); p2.y = parseFloat(el.getAttribute('y2'));

            // Transform line endpoints from global to be local to the new group's coordinate system
            const localP1 = p1.matrixTransform(invGroupTransformMatrix);
            const localP2 = p2.matrixTransform(invGroupTransformMatrix);

            el.setAttribute('x1', String(localP1.x)); el.setAttribute('y1', String(localP1.y));
            el.setAttribute('x2', String(localP2.x)); el.setAttribute('y2', String(localP2.y));
            el.removeAttribute('transform'); // Lines in groups use local coords, not transforms

            // Move line handles and text label into the group as well
            if (lineData) {
                if(lineData.textEl) groupElement.appendChild(lineData.textEl); // Move text label
                if(lineData.centerHandleElement) groupElement.appendChild(lineData.centerHandleElement); // Move center handle
                // Move end handles (they are direct children of svgCanvas, find and move)
                DOM.svgCanvas.querySelectorAll(`.line-handle[data-parent-id="${el.id}"]`).forEach(h => groupElement.appendChild(h));
                updateTextLabelPosition(lineData); // Update text label position relative to new local line coords
                updateAllLineHandles(lineData);    // Update handle positions relative to new local line coords
            }

        } else { // Shapes and Text Shapes
            // Calculate the new local transform for the child element relative to the group
            const newLocalMatrix = invGroupTransformMatrix.multiply(originalGlobalMatrix);
            if (el.classList.contains('text-shape')) {
                // For text shapes, set x and y attributes directly in the group's local space
                el.setAttribute('x', String(newLocalMatrix.e));
                el.setAttribute('y', String(newLocalMatrix.f));
                Array.from(el.querySelectorAll('tspan')).forEach(ts => ts.setAttribute('x', String(newLocalMatrix.e)));
                el.removeAttribute('transform');
            } else { // Other shapes (rect, circle, ellipse)
                el.setAttribute('transform', `matrix(${newLocalMatrix.a} ${newLocalMatrix.b} ${newLocalMatrix.c} ${newLocalMatrix.d} ${newLocalMatrix.e} ${newLocalMatrix.f})`);
            }
        }
        groupElement.appendChild(el); // Move element into the group
    });

    const groupData = addShapeData(groupElement, null, 'group', ""); // Add group to AppState
    groupData.children = childElementIds; // Assign children IDs

    // Remove original elements from top-level AppState arrays (they are now children of the group)
    elementsToGroup.forEach(el => {
        let idx = AppState.shapes.findIndex(s => s.id === el.id);
        if (idx > -1) AppState.shapes.splice(idx, 1);
        else {
            idx = AppState.lines.findIndex(l => l.id === el.id);
            if (idx > -1) AppState.lines.splice(idx, 1);
        }
    });

    AppState.setSelectedElementsState([groupElement]); // Select the new group
    saveState("group elements");
    updateResizeHandles(groupData); // Update handles for the newly formed group
}


/**
 * [FIXED] Rewritten to properly handle ungrouping elements.
 * This function now robustly reconstructs element data instead of relying on
 * finding old data that was deleted during the grouping process.
 */
export function ungroupSelectedElements() {
    const groupsToUngroup = AppState.selectedElements.filter(el => el.classList.contains('group'));
    if (groupsToUngroup.length === 0) {
        showConfirmationModal(DOM.modalMessage, DOM.confirmationModal, AppState.currentModalActionObject, "Select a group to ungroup.", () => { DOM.confirmationModal.classList.add('hidden'); });
        DOM.modalConfirmBtn.textContent = 'OK';
        DOM.modalCancelBtn.classList.add('hidden');
        return;
    }

    const newSelections = [];
    groupsToUngroup.forEach(groupEl => {
        const groupData = AppState.shapes.find(s => s.element === groupEl && s.type === 'group');
        if (!groupData) return;

        const groupTransformMatrix = groupEl.transform.baseVal.consolidate()?.matrix || DOM.svgCanvas.createSVGMatrix();
        const childrenToMoveIds = [...groupData.children];

        childrenToMoveIds.forEach(childId => {
            const childEl = document.getElementById(childId);
            if (!childEl || !groupEl.contains(childEl)) {
                console.warn(`Child ${childId} not found in group ${groupEl.id} during ungroup.`);
                return;
            }

            const defs = DOM.svgCanvas.querySelector('defs');
            const insertBeforeTarget = (defs && defs.nextSibling) ? defs.nextSibling : DOM.svgCanvas.firstChild;

            // Common logic for moving element out of the group into the main SVG canvas
            DOM.svgCanvas.insertBefore(childEl, insertBeforeTarget);
            newSelections.push(childEl);

            if (childEl.classList.contains('line')) {
                // 1. Convert local line coordinates to global coordinates
                let p1 = DOM.svgCanvas.createSVGPoint(); p1.x = parseFloat(childEl.getAttribute('x1')); p1.y = parseFloat(childEl.getAttribute('y1'));
                let p2 = DOM.svgCanvas.createSVGPoint(); p2.x = parseFloat(childEl.getAttribute('x2')); p2.y = parseFloat(childEl.getAttribute('y2'));
                const globalP1 = p1.matrixTransform(groupTransformMatrix);
                const globalP2 = p2.matrixTransform(groupTransformMatrix);
                childEl.setAttribute('x1', String(globalP1.x));
                childEl.setAttribute('y1', String(globalP1.y));
                childEl.setAttribute('x2', String(globalP2.x));
                childEl.setAttribute('y2', String(globalP2.y));
                childEl.removeAttribute('transform');

                // 2. Find, get content from, and move the text label
                const textEl = Array.from(groupEl.children).find(c => c.tagName.toLowerCase() === 'text' && c.dataset.lineId === childId);
                const textContent = textEl ? textEl.textContent : "";
                if (textEl) {
                    DOM.svgCanvas.insertBefore(textEl, insertBeforeTarget);
                }

                // 3. Re-initialize the line's data completely. This recreates its handles and AppState entry.
                // Note: Connection info is lost, as it was deleted during grouping. This is a limitation
                // of the original grouping logic, but this fix prevents the crash and restores the line.
                addLineData(childEl, textContent);

            } else { // For shapes and textShapes
                // 1. Calculate the new global transform
                const childOriginalLocalMatrix = childEl.transform.baseVal.length > 0 ? childEl.transform.baseVal.consolidate().matrix : DOM.svgCanvas.createSVGMatrix();
                const newGlobalMatrix = groupTransformMatrix.multiply(childOriginalLocalMatrix);

                if (childEl.classList.contains('text-shape')) {
                    childEl.setAttribute('x', String(newGlobalMatrix.e));
                    childEl.setAttribute('y', String(newGlobalMatrix.f));
                    Array.from(childEl.querySelectorAll('tspan')).forEach(ts => ts.setAttribute('x', String(newGlobalMatrix.e)));
                    childEl.removeAttribute('transform');
                } else {
                    childEl.setAttribute('transform', `matrix(${newGlobalMatrix.a} ${newGlobalMatrix.b} ${newGlobalMatrix.c} ${newGlobalMatrix.d} ${newGlobalMatrix.e} ${newGlobalMatrix.f})`);
                }

                // 2. Re-initialize the shape's data from the DOM element
                const type = childEl.classList.contains('text-shape') ? 'textShape' : (childEl.querySelector('rect,circle,ellipse,path')?.tagName.toLowerCase() || 'group');
                const visEl = childEl.querySelector('rect,circle,ellipse,path');
                const textLabel = childEl.querySelector('text.svg-text-label');
                const textContent = textLabel ? textLabel.textContent : "";

                // This will re-create the data in AppState and add fresh handles
                addShapeData(childEl, visEl, type, textContent);
            }
        });

        // Remove the old group data and DOM element
        const groupIndex = AppState.shapes.findIndex(s => s.id === groupEl.id);
        if (groupIndex > -1) AppState.shapes.splice(groupIndex, 1);
        groupEl.remove();
    });

    AppState.setSelectedElementsState(newSelections); // Select the newly ungrouped elements
    saveState("ungroup elements");
}



// Aligns selected elements based on the specified type.
export function alignElements(type) {
    if (AppState.selectedElements.length < 2) {
        showConfirmationModal(DOM.modalMessage, DOM.confirmationModal, AppState.currentModalActionObject, "Select at least two elements to align.", () => { DOM.confirmationModal.classList.add('hidden'); DOM.modalConfirmBtn.textContent = 'Confirm'; DOM.modalCancelBtn.classList.remove('hidden'); });
        DOM.modalConfirmBtn.textContent = 'OK'; DOM.modalCancelBtn.classList.add('hidden');
        return;
    }
    // Map selected elements to their global bounding boxes
    const elementsWithBBoxes = AppState.selectedElements.map(elRef => {
        let el = elRef; // Actual element to operate on
        // If a line handle is selected, operate on its parent line
        if (elRef.classList.contains('line-center-handle') || elRef.classList.contains('line-handle')) {
            el = document.getElementById(elRef.dataset.parentId);
        }
        return { element: el, bbox: getGlobalBBox(el, DOM.svgCanvas) };
    }).filter(item => item.bbox); // Filter out any elements that couldn't get a bbox

    if (elementsWithBBoxes.length < 2) { console.warn("Not enough valid elements for alignment."); return; }

    let targetPos; // The target coordinate for alignment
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
        const el = item.element;
        const currentBBox = item.bbox;
        let dx = 0, dy = 0; // Delta x and y to move the element

        // Calculate delta based on alignment type
        if (type === 'left') dx = targetPos - currentBBox.x;
        else if (type === 'center') dx = targetPos - (currentBBox.x + currentBBox.width / 2);
        else if (type === 'right') dx = targetPos - currentBBox.right;
        else if (type === 'top') dy = targetPos - currentBBox.y;
        else if (type === 'middle') dy = targetPos - (currentBBox.y + currentBBox.height / 2);
        else if (type === 'bottom') dy = targetPos - currentBBox.bottom;

        // Apply transformation
        if (el.classList.contains('text-shape')) { // Standalone text
            const currentX = parseFloat(el.getAttribute('x') || 0);
            const currentY = parseFloat(el.getAttribute('y') || 0);
            el.setAttribute('x', String(currentX + dx));
            el.setAttribute('y', String(currentY + dy));
            // Also update tspans if any
            Array.from(el.querySelectorAll('tspan')).forEach(ts => ts.setAttribute('x', String(currentX + dx)));
        } else if (el.classList.contains('shape') || el.classList.contains('group')) { // Shapes and Groups
            const transform = el.transform.baseVal.consolidate();
            const currentMatrix = transform ? transform.matrix : DOM.svgCanvas.createSVGMatrix();
            const translateMatrix = DOM.svgCanvas.createSVGMatrix().translate(dx, dy);
            const newMatrix = translateMatrix.multiply(currentMatrix);
            el.setAttribute('transform', `matrix(${newMatrix.a} ${newMatrix.b} ${newMatrix.c} ${newMatrix.d} ${newMatrix.e} ${newMatrix.f})`);
            const shapeData = AppState.shapes.find(s => s.element === el);
            if (shapeData) {
                updateConnectedLinesToShape(shapeData.id); // Update lines connected to this shape
                if (shapeData.type === 'group') { // If it's a group, update connections for its children too
                    shapeData.children.forEach(childId => {
                        const childShape = AppState.shapes.find(s => s.id === childId);
                        if (childShape) updateConnectedLinesToShape(childShape.id);
                        const childLine = AppState.lines.find(l => l.id === childId);
                        if (childLine) updateAllLineHandles(childLine);
                    });
                }
            }
        } else if (el.classList.contains('line')) { // Lines
            const lineData = AppState.lines.find(l => l.element === el);
            if (lineData) {
                const x1 = parseFloat(el.getAttribute('x1')) + dx, y1 = parseFloat(el.getAttribute('y1')) + dy;
                const x2 = parseFloat(el.getAttribute('x2')) + dx, y2 = parseFloat(el.getAttribute('y2')) + dy;
                lineData.element.setAttribute('x1', String(x1)); lineData.element.setAttribute('y1', String(y1));
                lineData.element.setAttribute('x2', String(x2)); lineData.element.setAttribute('y2', String(y2));
                updateAllLineHandles(lineData);
                updateTextLabelPosition(lineData);
                // Detach if connected, as alignment implies free movement and potentially invalidates anchor points
                if (lineData.startShapeId) { const sS = AppState.shapes.find(s=>s.id === lineData.startShapeId); if(sS)sS.connections = sS.connections.filter(c=>!(c.lineId === lineData.id && c.end === 'start')); lineData.startShapeId = null; lineData.startAnchor = null; }
                if (lineData.endShapeId) { const eS = AppState.shapes.find(s=>s.id === lineData.endShapeId); if(eS)eS.connections = eS.connections.filter(c=>!(c.lineId === lineData.id && c.end === 'end')); lineData.endShapeId = null; lineData.endAnchor = null; }
            }
        }
    });
    saveState(`align ${type}`);
}

export function distributeElements(axis) {
    if (AppState.selectedElements.length < 3) {
        showConfirmationModal(DOM.modalMessage, DOM.confirmationModal, AppState.currentModalActionObject, "Select at least three elements to distribute.", () => { DOM.confirmationModal.classList.add('hidden'); DOM.modalConfirmBtn.textContent = 'Confirm'; DOM.modalCancelBtn.classList.remove('hidden'); });
        DOM.modalConfirmBtn.textContent = 'OK'; DOM.modalCancelBtn.classList.add('hidden');
        return;
    }
    const elementsWithBBoxes = AppState.selectedElements.map(elRef => {
        let el = elRef;
        if (elRef.classList.contains('line-center-handle') || elRef.classList.contains('line-handle')) {
            el = document.getElementById(elRef.dataset.parentId);
        }
        return { element: el, bbox: getGlobalBBox(el, DOM.svgCanvas) };
    }).filter(item => item.bbox);

    if (elementsWithBBoxes.length < 3) { console.warn("Not enough valid elements for distribution."); return; }

    // Sort elements by their position along the distribution axis
    if (axis === 'horizontal') elementsWithBBoxes.sort((a, b) => a.bbox.x - b.bbox.x);
    else elementsWithBBoxes.sort((a, b) => a.bbox.y - b.bbox.y);

    const first = elementsWithBBoxes[0];
    const last = elementsWithBBoxes[elementsWithBBoxes.length - 1];
    let totalSpaceToDistributeIn, totalSizeOfInnerElements = 0;

    // Calculate total space available between the first and last element, and total size of inner elements
    if (axis === 'horizontal') {
        totalSpaceToDistributeIn = last.bbox.x - (first.bbox.x + first.bbox.width);
        for (let i = 1; i < elementsWithBBoxes.length - 1; i++) totalSizeOfInnerElements += elementsWithBBoxes[i].bbox.width;
    } else { // vertical
        totalSpaceToDistributeIn = last.bbox.y - (first.bbox.y + first.bbox.height);
        for (let i = 1; i < elementsWithBBoxes.length - 1; i++) totalSizeOfInnerElements += elementsWithBBoxes[i].bbox.height;
    }

    const numberOfGaps = elementsWithBBoxes.length - 1;
    if (numberOfGaps <= 0) return; // Should not happen with length check, but defensive

    const spacing = (totalSpaceToDistributeIn - totalSizeOfInnerElements) / numberOfGaps;
    if (spacing < 0) {
        console.warn("Cannot distribute: Elements overlap or not enough space.");
        // Optionally show a message to the user
        showConfirmationModal(DOM.modalMessage, DOM.confirmationModal, AppState.currentModalActionObject, "Cannot distribute: Elements overlap or there is not enough space.", () => { DOM.confirmationModal.classList.add('hidden'); });
        DOM.modalConfirmBtn.textContent = 'OK'; DOM.modalCancelBtn.classList.add('hidden');
        return;
    }


    let currentPos; // Tracks the end position of the previously placed element
    if (axis === 'horizontal') currentPos = first.bbox.x + first.bbox.width;
    else currentPos = first.bbox.y + first.bbox.height;

    // Reposition the inner elements (all elements except the first and last)
    for (let i = 1; i < elementsWithBBoxes.length - 1; i++) {
        const item = elementsWithBBoxes[i];
        const el = item.element;
        const currentBBox = item.bbox;
        let dx = 0, dy = 0;

        if (axis === 'horizontal') {
            dx = (currentPos + spacing) - currentBBox.x; // Target x for this element
            currentPos += spacing + currentBBox.width; // Update currentPos for the next element
        } else { // vertical
            dy = (currentPos + spacing) - currentBBox.y; // Target y
            currentPos += spacing + currentBBox.height;
        }

        // Apply transformation (similar to alignElements)
        if (el.classList.contains('text-shape')) {
            const currentX = parseFloat(el.getAttribute('x') || 0), currentY = parseFloat(el.getAttribute('y') || 0);
            el.setAttribute('x', String(currentX + dx)); el.setAttribute('y', String(currentY + dy));
            Array.from(el.querySelectorAll('tspan')).forEach(ts => ts.setAttribute('x', String(currentX + dx)));
        } else if (el.classList.contains('shape') || el.classList.contains('group')) {
            const transform = el.transform.baseVal.consolidate();
            const currentMatrix = transform ? transform.matrix : DOM.svgCanvas.createSVGMatrix();
            const translateMatrix = DOM.svgCanvas.createSVGMatrix().translate(dx, dy);
            const newMatrix = translateMatrix.multiply(currentMatrix);
            el.setAttribute('transform', `matrix(${newMatrix.a} ${newMatrix.b} ${newMatrix.c} ${newMatrix.d} ${newMatrix.e} ${newMatrix.f})`);
            const shapeData = AppState.shapes.find(s => s.element === el);
            if (shapeData) {
                updateConnectedLinesToShape(shapeData.id);
                if (shapeData.type === 'group') {
                    shapeData.children.forEach(childId => {
                        const childShape = AppState.shapes.find(s => s.id === childId);
                        if (childShape) updateConnectedLinesToShape(childShape.id);
                        const childLine = AppState.lines.find(l => l.id === childId);
                        if (childLine) updateAllLineHandles(childLine);
                    });
                }
            }
        } else if (el.classList.contains('line')) {
            const lineData = AppState.lines.find(l => l.element === el);
            if (lineData) {
                const x1 = parseFloat(el.getAttribute('x1')) + dx, y1 = parseFloat(el.getAttribute('y1')) + dy;
                const x2 = parseFloat(el.getAttribute('x2')) + dx, y2 = parseFloat(el.getAttribute('y2')) + dy;
                lineData.element.setAttribute('x1', String(x1)); lineData.element.setAttribute('y1', String(y1));
                lineData.element.setAttribute('x2', String(x2)); lineData.element.setAttribute('y2', String(y2));
                updateAllLineHandles(lineData);
                updateTextLabelPosition(lineData);
                // Detach lines when distributing, as their connections might become invalid
                if (lineData.startShapeId) { const sS = AppState.shapes.find(s=>s.id === lineData.startShapeId); if(sS)sS.connections = sS.connections.filter(c=>!(c.lineId === lineData.id && c.end === 'start')); lineData.startShapeId = null; lineData.startAnchor = null; }
                if (lineData.endShapeId) { const eS = AppState.shapes.find(s=>s.id === lineData.endShapeId); if(eS)eS.connections = eS.connections.filter(c=>!(c.lineId === lineData.id && c.end === 'end')); lineData.endShapeId = null; lineData.endAnchor = null; }
            }
        }
    }
    saveState(`distribute ${axis}`);
}

/**
 * [NEW] Extracts points from an SVG path element's 'd' attribute.
 * This is a placeholder function to resolve the missing export error.
 * A full implementation would require a proper SVG path parser.
 * @param {SVGPathElement} pathElement - The SVG path element.
 * @returns {Array} An array of points.
 */
export function getPointsFromPath(pathElement) {
    // Placeholder implementation
    console.warn("getPointsFromPath is a placeholder and does not accurately parse SVG paths.");
    const d = pathElement.getAttribute('d');
    if (!d) return [];

    // Very basic parsing for M and L commands.
    const points = [];
    const commands = d.match(/[ML][^ML]+/g);
    if (commands) {
        commands.forEach(command => {
            const type = command.charAt(0);
            const coords = command.slice(1).trim().split(/[\s,]+/);
            if ((type === 'M' || type === 'L') && coords.length >= 2) {
                points.push({ x: parseFloat(coords[0]), y: parseFloat(coords[1]) });
            }
        });
    }
    return points;
}
