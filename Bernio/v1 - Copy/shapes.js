// shapes.js
import * as AppState from './state.js';
import * as DOM from './dom.js'; // Assuming DOM elements like DOM.svgCanvas are initialized
import { generateId, getGlobalBBox } from './utils.js';
import { saveState } from './history.js';
import { updateAllLineHandles, recreateLineHandles, updateLineConnections as updateConnectedLinesToShape } from './lines.js'; // Renamed to avoid confusion

const SVG_NAMESPACE = AppState.SVG_NAMESPACE;
const connectionPointRadius = 5; // Default, consider moving to AppState if configurable
const resizeHandleRadius = 4;    // Default, consider moving to AppState if configurable

/**
 * Calculates the collective global bounding box of a group's children.
 * @param {object} groupData - The group data object from AppState.shapes.
 * @param {SVGElement} svgCanvas - The main SVG canvas element.
 * @returns {object|null} The global bounding box { x, y, width, height, right, bottom } or null if no children.
 */
export function getGlobalBBoxOfChildren(groupData, svgCanvas) {
    if (!groupData || !groupData.children || groupData.children.length === 0) {
        // If a group has no children, try to get its own bbox if it's a simple <g> element
        if (groupData.element) {
            const groupBBox = getGlobalBBox(groupData.element, svgCanvas);
            // console.log(`getGlobalBBoxOfChildren: Group ${groupData.id} has no children, returning its own bbox:`, groupBBox);
            return groupBBox;
        }
        // console.log(`getGlobalBBoxOfChildren: Group ${groupData.id} has no children and no element, returning null.`);
        return null;
    }

    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    let hasValidChildBBox = false;

    groupData.children.forEach(childId => {
        const childElement = document.getElementById(childId); // Get element from main DOM
        if (childElement) {
            const childBBox = getGlobalBBox(childElement, svgCanvas);
            if (childBBox) {
                minX = Math.min(minX, childBBox.x);
                minY = Math.min(minY, childBBox.y);
                maxX = Math.max(maxX, childBBox.right);
                maxY = Math.max(maxY, childBBox.bottom);
                hasValidChildBBox = true;
            } else {
                // console.warn(`getGlobalBBoxOfChildren: Child ${childId} of group ${groupData.id} has no valid BBox.`);
            }
        } else {
            // console.warn(`getGlobalBBoxOfChildren: Child element ${childId} of group ${groupData.id} not found in DOM.`);
        }
    });

    if (!hasValidChildBBox) {
        // Fallback to group's own element if children bboxes failed but group element exists
        if (groupData.element) {
            // console.log(`getGlobalBBoxOfChildren: Group ${groupData.id} children had no valid bboxes, returning group's own bbox.`);
            return getGlobalBBox(groupData.element, svgCanvas);
        }
        // console.log(`getGlobalBBoxOfChildren: Group ${groupData.id} children had no valid bboxes and group element missing, returning null.`);
        return null;
    }
    return { x: minX, y: minY, width: maxX - minX, height: maxY - minY, right: maxX, bottom: maxY };
}


export function addShapeData(gEl, sEl, type, txt = "") {
    const tEl = (type === 'textShape') ? gEl : gEl.querySelector('text.svg-text-label');
    const sD = {
        id: gEl.id,
        type,
        element: gEl,
        shapeEl: (type === 'textShape' ? null : sEl),
        textEl: tEl,
        connections: [], // Lines connected TO this shape
        textContent: txt,
        children: (type === 'group' ? [] : undefined) // Initialize children for groups
    };

    if (type === 'group') {
        // Populate children if they are already part of the gEl in the DOM (e.g., on import)
        sD.children = Array.from(gEl.children)
            .map(childNode => childNode.id)
            .filter(id => id && (document.getElementById(id)?.classList.contains('shape') || document.getElementById(id)?.classList.contains('line') || document.getElementById(id)?.classList.contains('text-shape')));
    }

    AppState.addShapeToState(sD);
    if (type !== 'textShape') { // Groups will get specific handles, other shapes get normal ones
        addConnectionPoints(sD); // Groups typically don't have connection points directly
        addResizeHandles(sD);    // Handles are added based on type
    } else if (type === 'textShape') {
        // Text shapes might not have traditional resize handles, but could have a bounding box visual
    }
    return sD;
}

export function createShape(type,x,y,w,h,txt=""){
    const gId=generateId('group_'+type);
    const gEl=document.createElementNS(SVG_NAMESPACE,'g');
    gEl.id=gId;gEl.classList.add('shape','draggable');
    let sEl,gX=x,gY=y; // gX, gY will be the translation coords for the group <g>

    if(type==='rect'){
        sEl=document.createElementNS(SVG_NAMESPACE,'rect');
        sEl.setAttribute('x', String(-w/2)); sEl.setAttribute('y', String(-h/2)); // Position relative to group center
        sEl.setAttribute('width',String(w)); sEl.setAttribute('height',String(h));
        sEl.setAttribute('rx','5'); sEl.setAttribute('ry','5');
        gX=x+w/2; gY=y+h/2; // Group translates to the shape's top-left + half width/height
    } else if(type==='circle'){
        sEl=document.createElementNS(SVG_NAMESPACE,'circle');
        const r=Math.min(w,h)/2;
        sEl.setAttribute('cx','0'); sEl.setAttribute('cy','0'); // Centered in the group
        sEl.setAttribute('r',String(r));
        gX=x+r; gY=y+r; // Group translates to the circle's center
    } else if(type==='ellipse'){
        sEl=document.createElementNS(SVG_NAMESPACE,'ellipse');
        sEl.setAttribute('cx','0'); sEl.setAttribute('cy','0'); // Centered in the group
        sEl.setAttribute('rx',String(w/2)); sEl.setAttribute('ry',String(h/2));
        gX=x+w/2; gY=y+h/2; // Group translates to the ellipse's center
    }
    sEl.setAttribute('fill',AppState.nextFillColor);
    sEl.setAttribute('stroke',AppState.nextLineColor);
    sEl.setAttribute('stroke-width','1.5');
    gEl.appendChild(sEl);
    gEl.setAttribute('transform',`translate(${gX},${gY})`);

    const tEl=createTextLabel(txt,0,0); // Text label centered within the group
    gEl.appendChild(tEl);
    DOM.svgCanvas.appendChild(gEl);
    return addShapeData(gEl,sEl,type,txt);
}

export function createTextShape(x,y,iTxt="Text"){
    const id=generateId('textshape');
    const el=document.createElementNS(SVG_NAMESPACE,'text');
    el.id=id;el.setAttribute('x',String(x));el.setAttribute('y',String(y));
    el.classList.add('text-shape','draggable');
    el.style.fontFamily=AppState.nextFontFamily;
    el.style.fontSize=AppState.nextFontSize+'px';
    el.style.fill=AppState.nextFontColor;
    if(AppState.nextFontBold)el.style.fontWeight='bold';
    if(AppState.nextFontItalic)el.style.fontStyle='italic';

    const lArr=iTxt.split('\n');
    if(lArr.length>1){
        lArr.forEach((l,i)=>{
            const ts=document.createElementNS(SVG_NAMESPACE,"tspan");
            ts.setAttribute("x",String(x));ts.setAttribute("dy",i===0?"0":"1.2em");
            ts.textContent=l;el.appendChild(ts);
        });
    } else {
        el.textContent=iTxt;
    }
    DOM.svgCanvas.appendChild(el);
    return addShapeData(el,null,'textShape',iTxt);
}

export function addConnectionPoints(sD){
    const gEl=sD.element;
    gEl.querySelectorAll('.connection-point').forEach(cp=>cp.remove());
    if (sD.type === 'group') return; // Groups don't have direct connection points

    const sEl=sD.shapeEl;
    if(!sEl || typeof sEl.getBBox !== 'function') return;
    const bbox=sEl.getBBox();
    const pD=[
        {type:'top',cx:bbox.x+bbox.width/2,cy:bbox.y},
        {type:'bottom',cx:bbox.x+bbox.width/2,cy:bbox.y+bbox.height},
        {type:'left',cx:bbox.x,cy:bbox.y+bbox.height/2},
        {type:'right',cx:bbox.x+bbox.width,cy:bbox.y+bbox.height/2}
    ];
    pD.forEach(p=>{
        const pt=document.createElementNS(SVG_NAMESPACE,'circle');
        pt.setAttribute('cx',String(p.cx));pt.setAttribute('cy',String(p.cy));
        pt.setAttribute('r',String(connectionPointRadius));
        pt.classList.add('connection-point');
        pt.dataset.anchorType=p.type;
        pt.dataset.parentId=sD.id;
        // pt.style.visibility = 'hidden'; // Let CSS handle default visibility
        gEl.appendChild(pt);
    });
}
export function updateConnectionPoints(sD){
    if (sD.type === 'group') return;
    const gEl=sD.element;const sEl=sD.shapeEl;
    if(!sEl || typeof sEl.getBBox !== 'function')return;
    const bbox=sEl.getBBox();
    const pts=gEl.querySelectorAll('.connection-point');
    pts.forEach(pt=>{
        const type=pt.dataset.anchorType;
        if(type==='top'){pt.setAttribute('cx',String(bbox.x+bbox.width/2));pt.setAttribute('cy',String(bbox.y));}
        else if(type==='bottom'){pt.setAttribute('cx',String(bbox.x+bbox.width/2));pt.setAttribute('cy',String(bbox.y+bbox.height));}
        else if(type==='left'){pt.setAttribute('cx',String(bbox.x));pt.setAttribute('cy',String(bbox.y+bbox.height/2));}
        else if(type==='right'){pt.setAttribute('cx',String(bbox.x+bbox.width));pt.setAttribute('cy',String(bbox.y+bbox.height/2));}
    });
}

export function addResizeHandles(sD){
    const gEl=sD.element;
    gEl.querySelectorAll('.resize-handle').forEach(h=>h.remove());
    let handleTypes;
    if (sD.type === 'group') {
        handleTypes = ['nw', 'ne', 'se', 'sw']; // Only corner handles for groups
    } else if (sD.type === 'rect') {
        handleTypes = ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'];
    } else if (sD.type === 'circle' || sD.type === 'ellipse') {
        handleTypes = ['n', 'e', 's', 'w'];
    } else {
        return; // No handles for text shapes or unknown types directly
    }

    handleTypes.forEach(type=>{
        const h=document.createElementNS(SVG_NAMESPACE,'circle');
        h.classList.add('resize-handle');
        h.dataset.handleType=type;
        h.setAttribute('r',String(resizeHandleRadius));
        // h.style.visibility = 'hidden'; // Let CSS handle default visibility
        gEl.appendChild(h);
    });
    updateResizeHandles(sD);
}

export function updateResizeHandles(sD){
    const gEl=sD.element;
    const handles = gEl.querySelectorAll('.resize-handle');
    if (handles.length === 0) return;

    if (sD.type === 'group') {
        const childrenGlobalBBox = getGlobalBBoxOfChildren(sD, DOM.svgCanvas);
        if (!childrenGlobalBBox) {
            // console.warn(`updateResizeHandles: No childrenBBox for group ${sD.id}, hiding handles.`);
            handles.forEach(h => h.style.visibility = 'hidden'); // Explicitly hide if no bbox
            return;
        }
        const groupMatrix = gEl.transform.baseVal.consolidate()?.matrix || DOM.svgCanvas.createSVGMatrix();
        const invGroupMatrix = groupMatrix.inverse();

        handles.forEach(h => {
            const type = h.dataset.handleType;
            let globalPt = DOM.svgCanvas.createSVGPoint();
            if (type === 'nw') { globalPt.x = childrenGlobalBBox.x; globalPt.y = childrenGlobalBBox.y; }
            else if (type === 'ne') { globalPt.x = childrenGlobalBBox.right; globalPt.y = childrenGlobalBBox.y; }
            else if (type === 'se') { globalPt.x = childrenGlobalBBox.right; globalPt.y = childrenGlobalBBox.bottom; }
            else if (type === 'sw') { globalPt.x = childrenGlobalBBox.x; globalPt.y = childrenGlobalBBox.bottom; }
            else { return; } // Should not happen for groups

            const localPt = globalPt.matrixTransform(invGroupMatrix);
            h.setAttribute('cx', String(localPt.x));
            h.setAttribute('cy', String(localPt.y));
            // Visibility is controlled by CSS based on .selected class on gEl
            // No: h.style.visibility = 'visible';
        });

    } else { // Logic for individual shapes (rect, circle, ellipse)
        const sEl=sD.shapeEl;
        if(!sEl || typeof sEl.getBBox !== 'function') return;
        const bbox=sEl.getBBox(); // BBox is in the shape's local coordinate system (inside the <g>)
        handles.forEach(h=>{
            const type=h.dataset.handleType;
            let cx,cy;
            if(sD.type==='rect'){
                if(type.includes('n'))cy=bbox.y; else if(type.includes('s'))cy=bbox.y+bbox.height; else cy=bbox.y+bbox.height/2;
                if(type.includes('w'))cx=bbox.x; else if(type.includes('e'))cx=bbox.x+bbox.width; else cx=bbox.x+bbox.width/2;
            } else { // Circle or Ellipse, cx/cy are relative to the shapeEl's own origin (which is 0,0 for elements centered in group)
                const scx=parseFloat(sEl.getAttribute('cx')||0);
                const scy=parseFloat(sEl.getAttribute('cy')||0);
                const rx=(sD.type==='circle')?parseFloat(sEl.getAttribute('r')):parseFloat(sEl.getAttribute('rx'));
                const ry=(sD.type==='circle')?parseFloat(sEl.getAttribute('r')):parseFloat(sEl.getAttribute('ry'));
                if(type==='n'){cx=scx;cy=scy-ry;} else if(type==='s'){cx=scx;cy=scy+ry;}
                else if(type==='w'){cx=scx-rx;cy=scy;} else if(type==='e'){cx=scx+rx;cy=scy;}
            }
            h.setAttribute('cx',String(cx)); h.setAttribute('cy',String(cy));
            // Visibility is controlled by CSS based on .selected class on gEl
            // REMOVED: h.style.visibility = 'visible';
        });
    }
}


export function createTextLabel(txt,x,y,lId=null){
    const el=document.createElementNS(SVG_NAMESPACE,"text");
    el.setAttribute("x",String(x));el.setAttribute("y",String(y));
    el.classList.add("svg-text-label");
    if(txt&&typeof txt==='string'){
        const ls=txt.split('\n');
        if(ls.length>1){
            ls.forEach((l,i)=>{
                const ts=document.createElementNS(SVG_NAMESPACE,"tspan");
                ts.setAttribute("x",String(x));ts.setAttribute("dy",i===0?"0":"1.2em");
                ts.textContent=l;el.appendChild(ts);
            });
        }else{el.textContent=txt;}
    }else{el.textContent=txt||"";} // Handle null/undefined txt
    if(lId)el.dataset.lineId=lId;
    return el;
}

export function updateTextLabelPosition(elD){
    if(!elD||!elD.textEl)return;
    const tEl=elD.textEl;
    if(elD.type==='textShape'){
        // For standalone text shapes, tspans should align with the main text element's x
        const tX=tEl.getAttribute('x');
        Array.from(tEl.querySelectorAll('tspan')).forEach(ts=>ts.setAttribute('x',tX));
    } else if(elD.type==='rect'||elD.type==='circle'||elD.type==='ellipse'||elD.type==='group'){
        // For shapes within a <g>, text (0,0) is relative to the <g>'s transform.
        // If the group is the text container, its textEl should also be at (0,0) within the group.
        tEl.setAttribute("x","0");tEl.setAttribute("y","0");
        Array.from(tEl.children).forEach(ts=>{if(ts.tagName.toLowerCase()==='tspan')ts.setAttribute("x","0");});
    } else if(elD.element?.classList.contains('line')){
        // For lines, position text label near the center of the line
        const vEl=elD.element;
        const x1=parseFloat(vEl.getAttribute("x1")),y1=parseFloat(vEl.getAttribute("y1"));
        const x2=parseFloat(vEl.getAttribute("x2")),y2=parseFloat(vEl.getAttribute("y2"));
        const mX=(x1+x2)/2,mY=(y1+y2)/2-5; // Position slightly above line center
        tEl.setAttribute("x",String(mX));tEl.setAttribute("y",String(mY));
        Array.from(tEl.children).forEach(ts=>{if(ts.tagName.toLowerCase()==='tspan')ts.setAttribute("x",String(mX));});
    }
}

// --- Grouping, Aligning, Distributing Functions ---
export function groupSelectedElements() {
    const elementsToGroup = AppState.selectedElements.filter(el =>
        el.classList.contains('shape') || el.classList.contains('text-shape') || el.classList.contains('line')
    ).filter(el => !el.classList.contains('group')); // Exclude already grouped elements for simplicity

    if (elementsToGroup.length < 2) {
        showConfirmationModal(DOM.modalMessage, DOM.confirmationModal, AppState.currentModalActionObject, "Select at least two ungrouped items to group.", () => { DOM.confirmationModal.classList.add('hidden'); DOM.modalConfirmBtn.textContent = 'Confirm'; DOM.modalCancelBtn.classList.remove('hidden'); });
        DOM.modalConfirmBtn.textContent = 'OK'; DOM.modalCancelBtn.classList.add('hidden');
        return;
    }

    const groupId = generateId('group_abstract');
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
    if (collectiveMinX === Infinity) collectiveMinX = 0; // Fallback if no valid bboxes
    if (collectiveMinY === Infinity) collectiveMinY = 0;

    // Set the group's origin (translate) to this collective top-left
    groupElement.setAttribute('transform', `translate(${collectiveMinX}, ${collectiveMinY})`);
    DOM.svgCanvas.appendChild(groupElement); // Add to DOM to make CTM calculations work for children

    const groupTransformMatrix = groupElement.transform.baseVal.consolidate().matrix;
    const invGroupTransformMatrix = groupTransformMatrix.inverse();
    const childElementIds = [];

    elementsToGroup.forEach(el => {
        childElementIds.push(el.id);
        const originalGlobalMatrix = el.getCTM() || DOM.svgCanvas.createSVGMatrix(); // Get CTM before reparenting

        if (el.classList.contains('line')) {
            const lineData = AppState.lines.find(l => l.id === el.id);
            let p1 = DOM.svgCanvas.createSVGPoint(); p1.x = parseFloat(el.getAttribute('x1')); p1.y = parseFloat(el.getAttribute('y1'));
            let p2 = DOM.svgCanvas.createSVGPoint(); p2.x = parseFloat(el.getAttribute('x2')); p2.y = parseFloat(el.getAttribute('y2'));

            // Transform line endpoints to be local to the new group's coordinate system
            const localP1 = p1.matrixTransform(invGroupTransformMatrix);
            const localP2 = p2.matrixTransform(invGroupTransformMatrix);

            el.setAttribute('x1', String(localP1.x)); el.setAttribute('y1', String(localP1.y));
            el.setAttribute('x2', String(localP2.x)); el.setAttribute('y2', String(localP2.y));
            el.removeAttribute('transform'); // Lines in groups use local coords, not transforms

            // Move line handles and text label into the group as well
            if (lineData) {
                if(lineData.textEl) groupElement.appendChild(lineData.textEl);
                if(lineData.centerHandleElement) groupElement.appendChild(lineData.centerHandleElement);
                DOM.svgCanvas.querySelectorAll(`.line-handle[data-parent-id="${el.id}"]`).forEach(h => groupElement.appendChild(h));
                // Update text label position relative to new local line coords
                updateTextLabelPosition(lineData);
                // Update handle positions relative to new local line coords
                updateAllLineHandles(lineData);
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
    groupData.children = childElementIds;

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
    // Ensure children connection points and handles are also updated if necessary (usually handled by their own selection state)
}


export function ungroupSelectedElements() {
    const groupsToUngroup = AppState.selectedElements.filter(el => el.classList.contains('group'));
    if (groupsToUngroup.length === 0) {
        showConfirmationModal(DOM.modalMessage, DOM.confirmationModal, AppState.currentModalActionObject, "Select a group to ungroup.", () => { DOM.confirmationModal.classList.add('hidden'); DOM.modalConfirmBtn.textContent = 'Confirm'; DOM.modalCancelBtn.classList.remove('hidden'); });
        DOM.modalConfirmBtn.textContent = 'OK'; DOM.modalCancelBtn.classList.add('hidden');
        return;
    }

    const newSelections = [];
    groupsToUngroup.forEach(groupEl => {
        const groupData = AppState.shapes.find(s => s.element === groupEl && s.type === 'group');
        if (!groupData) return;

        const groupTransformMatrix = groupEl.transform.baseVal.consolidate()?.matrix || DOM.svgCanvas.createSVGMatrix();
        const childrenToMoveIds = [...groupData.children]; // Iterate over IDs from groupData

        childrenToMoveIds.forEach(childId => {
            const childEl = document.getElementById(childId);
            if (!childEl || !groupEl.contains(childEl)) { // Ensure child is still in the group DOM
                console.warn(`Child ${childId} not found in group ${groupEl.id} during ungroup.`);
                return;
            }

            // For lines, transform their endpoints to global coordinates
            if (childEl.classList.contains('line')) {
                let p1 = DOM.svgCanvas.createSVGPoint(); p1.x = parseFloat(childEl.getAttribute('x1')); p1.y = parseFloat(childEl.getAttribute('y1'));
                let p2 = DOM.svgCanvas.createSVGPoint(); p2.x = parseFloat(childEl.getAttribute('x2')); p2.y = parseFloat(childEl.getAttribute('y2'));

                const globalP1 = p1.matrixTransform(groupTransformMatrix);
                const globalP2 = p2.matrixTransform(groupTransformMatrix);

                childEl.setAttribute('x1', String(globalP1.x)); childEl.setAttribute('y1', String(globalP1.y));
                childEl.setAttribute('x2', String(globalP2.x)); childEl.setAttribute('y2', String(globalP2.y));
                childEl.removeAttribute('transform'); // Lines generally don't use transform directly for position

                // Move line handles and text label out of the group too
                const lineData = AppState.lines.find(l => l.id === childId); // Find or re-add line data
                if (lineData) {
                    if(lineData.textEl) DOM.svgCanvas.appendChild(lineData.textEl);
                    if(lineData.centerHandleElement) DOM.svgCanvas.appendChild(lineData.centerHandleElement);
                    groupEl.querySelectorAll(`.line-handle[data-parent-id="${childId}"]`).forEach(h => DOM.svgCanvas.appendChild(h));
                    updateTextLabelPosition(lineData);
                    updateAllLineHandles(lineData);
                }


            } else { // For shapes and textShapes, apply the group's transform to their own
                const childOriginalLocalMatrix = childEl.transform.baseVal.length > 0 ?
                    childEl.transform.baseVal.consolidate().matrix :
                    DOM.svgCanvas.createSVGMatrix(); // Identity if no transform

                const newGlobalMatrix = groupTransformMatrix.multiply(childOriginalLocalMatrix);

                if (childEl.classList.contains('text-shape')) {
                    // For text shapes, set x and y attributes based on the new global E and F components
                    childEl.setAttribute('x', String(newGlobalMatrix.e));
                    childEl.setAttribute('y', String(newGlobalMatrix.f));
                    Array.from(childEl.querySelectorAll('tspan')).forEach(ts => ts.setAttribute('x', String(newGlobalMatrix.e)));
                    childEl.removeAttribute('transform'); // Remove any local transform it might have had inside group
                } else { // Other shapes
                    childEl.setAttribute('transform', `matrix(${newGlobalMatrix.a} ${newGlobalMatrix.b} ${newGlobalMatrix.c} ${newGlobalMatrix.d} ${newGlobalMatrix.e} ${newGlobalMatrix.f})`);
                }
            }

            // Move element from group to svgCanvas (after defs)
            const defs = DOM.svgCanvas.querySelector('defs');
            const insertBeforeTarget = (defs && defs.nextSibling) ? defs.nextSibling : DOM.svgCanvas.firstChild;
            DOM.svgCanvas.insertBefore(childEl, insertBeforeTarget);
            newSelections.push(childEl);

            // Restore element to AppState top-level arrays
            if (childEl.classList.contains('line')) {
                let lineData = AppState.lines.find(l => l.id === childEl.id);
                if (!lineData) { // Should exist if it was part of groupData.children
                    const textContent = childEl.querySelector(`text.svg-text-label[data-line-id="${childEl.id}"]`)?.textContent ||
                        (AppState.lines.find(l=>l.id === childId)?.textContent || ""); // Try to get from old state if possible
                    lineData = addLineData(childEl, textContent);
                    // AppState.setLinesState([...AppState.lines, lineData]); // addLineData already pushes
                }
                recreateLineHandles(lineData); // Update handle positions based on new global line coords
            } else { // Shape or TextShape
                let shapeData = AppState.shapes.find(s => s.id === childEl.id);
                if(!shapeData) {
                    const type = childEl.classList.contains('text-shape')?'textShape':(childEl.querySelector('rect,circle,ellipse')?.tagName.toLowerCase()||'unknown');
                    const vis = childEl.querySelector('rect,circle,ellipse');
                    const textContent = childEl.querySelector('text.svg-text-label')?.textContent ||
                        (AppState.shapes.find(s=>s.id === childId)?.textContent || "");
                    shapeData = addShapeData(childEl,vis,type, textContent);
                    // AppState.setShapesState([...AppState.shapes, shapeData]); // addShapeData already pushes
                }
                if(shapeData.type !== 'group' && shapeData.type !== 'textShape') {
                    addConnectionPoints(shapeData);
                    addResizeHandles(shapeData);
                    updateConnectedLinesToShape(shapeData.id);
                }
                updateTextLabelPosition(shapeData);
            }
        });

        const groupIndex = AppState.shapes.findIndex(s => s.id === groupEl.id);
        if (groupIndex > -1) AppState.shapes.splice(groupIndex, 1);
        groupEl.remove(); // Remove the empty group element
    });

    AppState.setSelectedElementsState(newSelections);
    saveState("ungroup elements");
}


export function alignElements(type) {
    if (AppState.selectedElements.length < 2) {
        showConfirmationModal(DOM.modalMessage, DOM.confirmationModal, AppState.currentModalActionObject, "Select at least two elements to align.", () => { DOM.confirmationModal.classList.add('hidden'); DOM.modalConfirmBtn.textContent = 'Confirm'; DOM.modalCancelBtn.classList.remove('hidden'); });
        DOM.modalConfirmBtn.textContent = 'OK'; DOM.modalCancelBtn.classList.add('hidden');
        return;
    }
    const bboxes = AppState.selectedElements.map(elRef => {
        let el = elRef;
        // If a handle is selected, operate on its parent element
        if (elRef.classList.contains('line-center-handle') || elRef.classList.contains('line-handle')) {
            el = document.getElementById(elRef.dataset.parentId);
        }
        return getGlobalBBox(el, DOM.svgCanvas);
    }).filter(b => b); // Filter out null bboxes

    if (bboxes.length < 2) { console.warn("Not enough valid elements for alignment."); return; }

    let targetPos;
    switch (type) {
        case 'left': targetPos = Math.min(...bboxes.map(b => b.x)); break;
        case 'center': targetPos = bboxes.reduce((sum, b) => sum + b.x + b.width / 2, 0) / bboxes.length; break;
        case 'right': targetPos = Math.max(...bboxes.map(b => b.right)); break;
        case 'top': targetPos = Math.min(...bboxes.map(b => b.y)); break;
        case 'middle': targetPos = bboxes.reduce((sum, b) => sum + b.y + b.height / 2, 0) / bboxes.length; break;
        case 'bottom': targetPos = Math.max(...bboxes.map(b => b.bottom)); break;
        default: return;
    }

    AppState.selectedElements.forEach((elRef, idx) => {
        let el = elRef;
        if (elRef.classList.contains('line-center-handle') || elRef.classList.contains('line-handle')) {
            el = document.getElementById(elRef.dataset.parentId);
        }
        if (!el) return;

        const currentBBox = bboxes[idx]; // Use the pre-calculated bbox for this element
        if (!currentBBox) return; // Should have been filtered, but defensive check

        let dx = 0, dy = 0;
        if (type === 'left') dx = targetPos - currentBBox.x;
        else if (type === 'center') dx = targetPos - (currentBBox.x + currentBBox.width / 2);
        else if (type === 'right') dx = targetPos - currentBBox.right;
        else if (type === 'top') dy = targetPos - currentBBox.y;
        else if (type === 'middle') dy = targetPos - (currentBBox.y + currentBBox.height / 2);
        else if (type === 'bottom') dy = targetPos - currentBBox.bottom;

        if (el.classList.contains('text-shape')) {
            const currentX = parseFloat(el.getAttribute('x') || 0);
            const currentY = parseFloat(el.getAttribute('y') || 0);
            el.setAttribute('x', String(currentX + dx));
            el.setAttribute('y', String(currentY + dy));
            Array.from(el.querySelectorAll('tspan')).forEach(ts => ts.setAttribute('x', String(currentX + dx)));
        } else if (el.classList.contains('shape') || el.classList.contains('group')) { // Also apply to groups
            const transform = el.transform.baseVal.consolidate();
            const currentMatrix = transform ? transform.matrix : DOM.svgCanvas.createSVGMatrix();
            // Create a new translate matrix and multiply
            const translateMatrix = DOM.svgCanvas.createSVGMatrix().translate(dx, dy);
            const newMatrix = translateMatrix.multiply(currentMatrix);
            el.setAttribute('transform', `matrix(${newMatrix.a} ${newMatrix.b} ${newMatrix.c} ${newMatrix.d} ${newMatrix.e} ${newMatrix.f})`);
            const shapeData = AppState.shapes.find(s => s.element === el);
            if (shapeData) updateConnectedLinesToShape(shapeData.id);
        } else if (el.classList.contains('line')) {
            const lineData = AppState.lines.find(l => l.element === el);
            if (lineData) {
                const x1 = parseFloat(el.getAttribute('x1')) + dx, y1 = parseFloat(el.getAttribute('y1')) + dy;
                const x2 = parseFloat(el.getAttribute('x2')) + dx, y2 = parseFloat(el.getAttribute('y2')) + dy;
                lineData.element.setAttribute('x1', String(x1)); lineData.element.setAttribute('y1', String(y1));
                lineData.element.setAttribute('x2', String(x2)); lineData.element.setAttribute('y2', String(y2));
                updateAllLineHandles(lineData);
                updateTextLabelPosition(lineData);
                // Detach if connected, as alignment implies free movement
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
    }).filter(item => item.bbox); // Ensure bbox is valid

    if (elementsWithBBoxes.length < 3) { console.warn("Not enough valid elements for distribution."); return; }

    if (axis === 'horizontal') elementsWithBBoxes.sort((a, b) => a.bbox.x - b.bbox.x);
    else elementsWithBBoxes.sort((a, b) => a.bbox.y - b.bbox.y);

    const first = elementsWithBBoxes[0];
    const last = elementsWithBBoxes[elementsWithBBoxes.length - 1];
    let totalSpaceToDistributeIn, totalSizeOfInnerElements = 0;

    if (axis === 'horizontal') {
        totalSpaceToDistributeIn = last.bbox.x - (first.bbox.x + first.bbox.width);
        for (let i = 1; i < elementsWithBBoxes.length - 1; i++) totalSizeOfInnerElements += elementsWithBBoxes[i].bbox.width;
    } else { // vertical
        totalSpaceToDistributeIn = last.bbox.y - (first.bbox.y + first.bbox.height);
        for (let i = 1; i < elementsWithBBoxes.length - 1; i++) totalSizeOfInnerElements += elementsWithBBoxes[i].bbox.height;
    }

    const numberOfGaps = elementsWithBBoxes.length - 1;
    if (numberOfGaps <= 0) return;

    const spacing = (totalSpaceToDistributeIn - totalSizeOfInnerElements) / numberOfGaps;

    let currentPos;
    if (axis === 'horizontal') currentPos = first.bbox.x + first.bbox.width;
    else currentPos = first.bbox.y + first.bbox.height;

    for (let i = 1; i < elementsWithBBoxes.length - 1; i++) { // Only distribute elements between first and last
        const item = elementsWithBBoxes[i];
        const el = item.element;
        const currentBBox = item.bbox;
        let dx = 0, dy = 0;

        if (axis === 'horizontal') {
            dx = (currentPos + spacing) - currentBBox.x;
            currentPos += spacing + currentBBox.width;
        } else { // vertical
            dy = (currentPos + spacing) - currentBBox.y;
            currentPos += spacing + currentBBox.height;
        }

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
            if (shapeData) updateConnectedLinesToShape(shapeData.id);
        } else if (el.classList.contains('line')) {
            const lineData = AppState.lines.find(l => l.element === el);
            if (lineData) {
                const x1 = parseFloat(el.getAttribute('x1')) + dx, y1 = parseFloat(el.getAttribute('y1')) + dy;
                const x2 = parseFloat(el.getAttribute('x2')) + dx, y2 = parseFloat(el.getAttribute('y2')) + dy;
                lineData.element.setAttribute('x1', String(x1)); lineData.element.setAttribute('y1', String(y1));
                lineData.element.setAttribute('x2', String(x2)); lineData.element.setAttribute('y2', String(y2));
                updateAllLineHandles(lineData);
                updateTextLabelPosition(lineData);
                if (lineData.startShapeId) { const sS = AppState.shapes.find(s=>s.id === lineData.startShapeId); if(sS)sS.connections = sS.connections.filter(c=>!(c.lineId === lineData.id && c.end === 'start')); lineData.startShapeId = null; lineData.startAnchor = null; }
                if (lineData.endShapeId) { const eS = AppState.shapes.find(s=>s.id === lineData.endShapeId); if(eS)eS.connections = eS.connections.filter(c=>!(c.lineId === lineData.id && c.end === 'end')); lineData.endShapeId = null; lineData.endAnchor = null; }
            }
        }
    }
    saveState(`distribute ${axis}`);
}
