// shapes.js
// Maintains sync between the SVG DOM ("View") and AppState.shapes/lines ("Model").

import * as AppState from './state.js';
import * as DOM from './dom.js';
import { generateId, getGlobalBBox, showConfirmationModal } from './utils.js';
import {
    computeAlignmentDeltas,
    computeDistributionDeltas
} from './bernio-engine.js';
import { saveState } from './history.js';
import {
    updateAllLineHandles,
    updateLineConnections as updateConnectedLinesToShape,
    addLineData,
    getLineGeometryPoints
} from './lines.js';

const SVG_NAMESPACE = AppState.SVG_NAMESPACE;
const connectionPointRadius = 5;
const resizeHandleRadius = 4;

export function getGlobalBBoxOfChildren(groupData, svgCanvas) {
    if (!groupData || !groupData.children || groupData.children.length === 0) {
        if (groupData?.element && typeof groupData.element.getBBox === 'function') {
            try {
                return getGlobalBBox(groupData.element, svgCanvas);
            } catch {
                return null;
            }
        }
        return null;
    }

    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    let hasValidChildBBox = false;

    groupData.children.forEach((childId) => {
        const childElement = document.getElementById(childId);
        if (childElement) {
            const childBBox = getGlobalBBox(childElement, svgCanvas);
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
            try {
                return getGlobalBBox(groupData.element, svgCanvas);
            } catch {
                return null;
            }
        }
        return null;
    }
    return { x: minX, y: minY, width: maxX - minX, height: maxY - minY, right: maxX, bottom: maxY };
}

export function addShapeData(groupElement, shapeVisualElement, type, textContent = '') {
    const textElement =
        type === 'textShape' ? groupElement : groupElement.querySelector('text.svg-text-label');
    const shapeData = {
        id: groupElement.id,
        type,
        element: groupElement,
        shapeEl: type === 'textShape' ? null : shapeVisualElement,
        textEl: textElement,
        connections: [],
        textContent,
        children: type === 'group' ? [] : undefined
    };

    if (type === 'group' && groupElement) {
        shapeData.children = Array.from(groupElement.children)
            .map((childNode) => childNode.id)
            .filter((id) => {
                const childExists = id ? document.getElementById(id) : null;
                return (
                    childExists &&
                    (childExists.classList.contains('shape') ||
                        childExists.classList.contains('line') ||
                        childExists.classList.contains('text-shape'))
                );
            });
    }

    AppState.addShapeToState(shapeData);

    if (type !== 'textShape') {
        addConnectionPoints(shapeData);
        addResizeHandles(shapeData);
    }
    updateTextLabelPosition(shapeData);
    return shapeData;
}

export function createShape(type, x, y, width, height, textContent = '') {
    const groupId = generateId('group_' + type);
    const groupElement = document.createElementNS(SVG_NAMESPACE, 'g');
    groupElement.id = groupId;
    groupElement.classList.add('shape', 'draggable');
    if (type === 'rect' || type === 'circle' || type === 'ellipse') {
        groupElement.classList.add(type);
    }

    let shapeVisualElement;
    let groupTranslateX = x;
    let groupTranslateY = y;

    if (type === 'rect') {
        shapeVisualElement = document.createElementNS(SVG_NAMESPACE, 'rect');
        shapeVisualElement.setAttribute('x', String(-width / 2));
        shapeVisualElement.setAttribute('y', String(-height / 2));
        shapeVisualElement.setAttribute('width', String(width));
        shapeVisualElement.setAttribute('height', String(height));
        shapeVisualElement.setAttribute('rx', '5');
        shapeVisualElement.setAttribute('ry', '5');
        groupTranslateX = x + width / 2;
        groupTranslateY = y + height / 2;
    } else if (type === 'circle') {
        shapeVisualElement = document.createElementNS(SVG_NAMESPACE, 'circle');
        const radius = Math.min(width, height) / 2;
        shapeVisualElement.setAttribute('cx', '0');
        shapeVisualElement.setAttribute('cy', '0');
        shapeVisualElement.setAttribute('r', String(radius));
        groupTranslateX = x + radius;
        groupTranslateY = y + radius;
    } else if (type === 'ellipse') {
        shapeVisualElement = document.createElementNS(SVG_NAMESPACE, 'ellipse');
        shapeVisualElement.setAttribute('cx', '0');
        shapeVisualElement.setAttribute('cy', '0');
        shapeVisualElement.setAttribute('rx', String(width / 2));
        shapeVisualElement.setAttribute('ry', String(height / 2));
        groupTranslateX = x + width / 2;
        groupTranslateY = y + height / 2;
    } else {
        console.error('Unknown shape type in createShape:', type);
        return null;
    }

    shapeVisualElement.setAttribute('fill', AppState.nextFillColor);
    shapeVisualElement.setAttribute('stroke', AppState.nextLineColor);
    shapeVisualElement.setAttribute('stroke-width', '1.5');
    groupElement.appendChild(shapeVisualElement);
    groupElement.setAttribute('transform', `translate(${groupTranslateX},${groupTranslateY})`);

    const textElement = createTextLabel(textContent, 0, 0);
    groupElement.appendChild(textElement);

    const defs = DOM.svgCanvas.querySelector('defs');
    const insertBeforeTarget = defs && defs.nextSibling ? defs.nextSibling : DOM.svgCanvas.firstChild;
    DOM.svgCanvas.insertBefore(groupElement, insertBeforeTarget);

    return addShapeData(groupElement, shapeVisualElement, type, textContent);
}

export function createTextShape(x, y, initialText = 'Text') {
    const id = generateId('textshape');
    const textElement = document.createElementNS(SVG_NAMESPACE, 'text');
    textElement.id = id;
    textElement.setAttribute('x', String(x));
    textElement.setAttribute('y', String(y));
    textElement.classList.add('text-shape', 'draggable', 'svg-text-label');
    textElement.style.fontFamily = AppState.nextFontFamily;
    textElement.style.fontSize = AppState.nextFontSize + 'px';
    textElement.style.fill = AppState.nextFontColor;
    if (AppState.nextFontBold) textElement.style.fontWeight = 'bold';
    if (AppState.nextFontItalic) textElement.style.fontStyle = 'italic';

    const linesArray = String(initialText).split('\n');
    if (linesArray.length > 1) {
        linesArray.forEach((line, index) => {
            const tspan = document.createElementNS(SVG_NAMESPACE, 'tspan');
            tspan.setAttribute('x', String(x));
            tspan.setAttribute('dy', index === 0 ? '0' : '1.2em');
            tspan.textContent = line;
            textElement.appendChild(tspan);
        });
    } else {
        textElement.textContent = initialText;
    }

    const defs = DOM.svgCanvas.querySelector('defs');
    const insertBeforeTarget = defs && defs.nextSibling ? defs.nextSibling : DOM.svgCanvas.firstChild;
    DOM.svgCanvas.insertBefore(textElement, insertBeforeTarget);

    return addShapeData(textElement, null, 'textShape', initialText);
}

export function addConnectionPoints(shapeData) {
    const groupElement = shapeData.element;
    groupElement.querySelectorAll('.connection-point').forEach((cp) => cp.remove());
    if (shapeData.type === 'group' || shapeData.type === 'textShape') return;

    const shapeVisualElement = shapeData.shapeEl;
    if (!shapeVisualElement || typeof shapeVisualElement.getBBox !== 'function') return;
    let bbox;
    try {
        bbox = shapeVisualElement.getBBox();
    } catch {
        return;
    }

    const pointsData = [
        { type: 'top', cx: bbox.x + bbox.width / 2, cy: bbox.y },
        { type: 'bottom', cx: bbox.x + bbox.width / 2, cy: bbox.y + bbox.height },
        { type: 'left', cx: bbox.x, cy: bbox.y + bbox.height / 2 },
        { type: 'right', cx: bbox.x + bbox.width, cy: bbox.y + bbox.height / 2 }
    ];
    pointsData.forEach((pD) => {
        const point = document.createElementNS(SVG_NAMESPACE, 'circle');
        point.setAttribute('cx', String(pD.cx));
        point.setAttribute('cy', String(pD.cy));
        point.setAttribute('r', String(connectionPointRadius));
        point.classList.add('connection-point');
        point.dataset.anchorType = pD.type;
        point.dataset.parentId = shapeData.id;
        groupElement.appendChild(point);
    });
}

export function updateConnectionPoints(shapeData) {
    if (shapeData.type === 'group' || shapeData.type === 'textShape') return;
    const groupElement = shapeData.element;
    const shapeVisualElement = shapeData.shapeEl;
    if (!shapeVisualElement || typeof shapeVisualElement.getBBox !== 'function') return;
    let bbox;
    try {
        bbox = shapeVisualElement.getBBox();
    } catch {
        return;
    }
    const points = groupElement.querySelectorAll('.connection-point');
    points.forEach((point) => {
        const type = point.dataset.anchorType;
        if (type === 'top') {
            point.setAttribute('cx', String(bbox.x + bbox.width / 2));
            point.setAttribute('cy', String(bbox.y));
        } else if (type === 'bottom') {
            point.setAttribute('cx', String(bbox.x + bbox.width / 2));
            point.setAttribute('cy', String(bbox.y + bbox.height));
        } else if (type === 'left') {
            point.setAttribute('cx', String(bbox.x));
            point.setAttribute('cy', String(bbox.y + bbox.height / 2));
        } else if (type === 'right') {
            point.setAttribute('cx', String(bbox.x + bbox.width));
            point.setAttribute('cy', String(bbox.y + bbox.height / 2));
        }
    });
}

export function addResizeHandles(shapeData) {
    const groupElement = shapeData.element;
    groupElement.querySelectorAll('.resize-handle').forEach((h) => h.remove());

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

    handleTypes.forEach((type) => {
        const handle = document.createElementNS(SVG_NAMESPACE, 'circle');
        handle.classList.add('resize-handle');
        handle.dataset.handleType = type;
        handle.setAttribute('r', String(resizeHandleRadius));
        groupElement.appendChild(handle);
    });
    updateResizeHandles(shapeData);
}

export function updateResizeHandles(shapeData) {
    const groupElement = shapeData.element;
    const handles = groupElement.querySelectorAll('.resize-handle');
    if (handles.length === 0) return;

    if (shapeData.type === 'group') {
        const childrenGlobalBBox = getGlobalBBoxOfChildren(shapeData, DOM.svgCanvas);
        if (!childrenGlobalBBox) {
            handles.forEach((h) => (h.style.visibility = 'hidden'));
            return;
        }
        const groupMatrix =
            groupElement.transform?.baseVal?.consolidate()?.matrix || DOM.svgCanvas.createSVGMatrix();
        const invGroupMatrix = groupMatrix.inverse();

        handles.forEach((h) => {
            const type = h.dataset.handleType;
            const globalPt = DOM.svgCanvas.createSVGPoint();
            if (type === 'nw') { globalPt.x = childrenGlobalBBox.x; globalPt.y = childrenGlobalBBox.y; }
            else if (type === 'ne') { globalPt.x = childrenGlobalBBox.right; globalPt.y = childrenGlobalBBox.y; }
            else if (type === 'se') { globalPt.x = childrenGlobalBBox.right; globalPt.y = childrenGlobalBBox.bottom; }
            else if (type === 'sw') { globalPt.x = childrenGlobalBBox.x; globalPt.y = childrenGlobalBBox.bottom; }
            else return;

            const localPt = globalPt.matrixTransform(invGroupMatrix);
            h.setAttribute('cx', String(localPt.x));
            h.setAttribute('cy', String(localPt.y));
            h.style.visibility = groupElement.classList.contains('selected') ? 'visible' : 'hidden';
        });
    } else {
        const shapeVisualElement = shapeData.shapeEl;
        if (!shapeVisualElement || typeof shapeVisualElement.getBBox !== 'function') return;
        let bbox;
        try {
            bbox = shapeVisualElement.getBBox();
        } catch {
            return;
        }

        handles.forEach((h) => {
            const type = h.dataset.handleType;
            let cx = 0, cy = 0;
            if (shapeData.type === 'rect') {
                if (type.includes('n')) cy = bbox.y;
                else if (type.includes('s')) cy = bbox.y + bbox.height;
                else cy = bbox.y + bbox.height / 2;

                if (type.includes('w')) cx = bbox.x;
                else if (type.includes('e')) cx = bbox.x + bbox.width;
                else cx = bbox.x + bbox.width / 2;
            } else {
                const shapeCenterX = parseFloat(shapeVisualElement.getAttribute('cx') || 0);
                const shapeCenterY = parseFloat(shapeVisualElement.getAttribute('cy') || 0);
                const radiusX =
                    shapeData.type === 'circle'
                        ? parseFloat(shapeVisualElement.getAttribute('r') || 0)
                        : parseFloat(shapeVisualElement.getAttribute('rx') || 0);
                const radiusY =
                    shapeData.type === 'circle'
                        ? parseFloat(shapeVisualElement.getAttribute('r') || 0)
                        : parseFloat(shapeVisualElement.getAttribute('ry') || 0);
                if (type === 'n') { cx = shapeCenterX; cy = shapeCenterY - radiusY; }
                else if (type === 's') { cx = shapeCenterX; cy = shapeCenterY + radiusY; }
                else if (type === 'w') { cx = shapeCenterX - radiusX; cy = shapeCenterY; }
                else if (type === 'e') { cx = shapeCenterX + radiusX; cy = shapeCenterY; }
            }
            h.setAttribute('cx', String(cx));
            h.setAttribute('cy', String(cy));
            h.style.visibility = groupElement.classList.contains('selected') ? 'visible' : 'hidden';
        });
    }
}

export function createTextLabel(textContent, x, y, lineId = null) {
    const textElement = document.createElementNS(SVG_NAMESPACE, 'text');
    textElement.setAttribute('x', String(x));
    textElement.setAttribute('y', String(y));
    textElement.classList.add('svg-text-label');
    textElement.style.fontFamily = AppState.nextFontFamily;
    textElement.style.fontSize = AppState.nextFontSize + 'px';
    textElement.style.fill = AppState.nextFontColor;
    if (AppState.nextFontBold) textElement.style.fontWeight = 'bold';
    if (AppState.nextFontItalic) textElement.style.fontStyle = 'italic';

    if (textContent && typeof textContent === 'string') {
        const lines = textContent.split('\n');
        if (lines.length > 1) {
            lines.forEach((line, index) => {
                const tspan = document.createElementNS(SVG_NAMESPACE, 'tspan');
                tspan.setAttribute('x', String(x));
                tspan.setAttribute('dy', index === 0 ? '0' : '1.2em');
                tspan.textContent = line;
                textElement.appendChild(tspan);
            });
        } else {
            textElement.textContent = textContent;
        }
    } else {
        textElement.textContent = textContent || '';
    }
    if (lineId) textElement.dataset.lineId = lineId;
    return textElement;
}

export function updateTextLabelPosition(elementData, createIfNeeded = false) {
    if (!elementData) return null;
    let textEl = elementData.textEl;

    if (createIfNeeded && !textEl && elementData.textContent) {
        const isLine = elementData.type === 'line' || elementData.element?.classList?.contains('line');
        const geom = isLine ? getLineGeometryPoints(elementData.element) : null;
        const x = geom ? geom.mid.x : 0;
        const y = geom ? geom.mid.y - 5 : 0;
        textEl = createTextLabel(elementData.textContent, x, y, isLine ? elementData.id : null);
        elementData.textEl = textEl;
        if (!isLine) {
            elementData.element.appendChild(textEl);
        } else {
            (elementData.element.parentNode || DOM.svgCanvas).appendChild(textEl);
        }
    }

    if (!textEl) return null;

    if (elementData.type === 'textShape') {
        const textX = textEl.getAttribute('x');
        Array.from(textEl.querySelectorAll('tspan')).forEach((ts) => ts.setAttribute('x', textX));
    } else if (
        elementData.type === 'rect' ||
        elementData.type === 'circle' ||
        elementData.type === 'ellipse' ||
        elementData.type === 'group'
    ) {
        // Preserve intentional multi-text offsets (e.g. from diagram examples) if element has multiple labels
        const labels = elementData.element.querySelectorAll(':scope > text.svg-text-label');
        if (labels.length <= 1) {
            textEl.setAttribute('x', '0');
            textEl.setAttribute('y', '0');
            Array.from(textEl.children).forEach((tspan) => {
                if (tspan.tagName.toLowerCase() === 'tspan') tspan.setAttribute('x', '0');
            });
        }
    } else if (elementData.element?.classList.contains('line')) {
        const { mid } = getLineGeometryPoints(elementData.element);
        const midX = mid.x;
        const midY = mid.y - 5;
        textEl.setAttribute('x', String(midX));
        textEl.setAttribute('y', String(midY));
        Array.from(textEl.children).forEach((tspan) => {
            if (tspan.tagName.toLowerCase() === 'tspan') tspan.setAttribute('x', String(midX));
        });
    }
    return textEl;
}

export function groupSelectedElements() {
    const elementsToGroup = AppState.selectedElements.filter(
        (el) =>
            (el.classList.contains('shape') || el.classList.contains('text-shape') || el.classList.contains('line')) &&
            !el.closest('g.group')
    );

    if (elementsToGroup.length < 2) {
        showConfirmationModal(
            DOM.modalMessage,
            DOM.confirmationModal,
            AppState.currentModalActionObject,
            'Select at least two ungrouped items to group.',
            () => {
                DOM.confirmationModal.classList.add('hidden');
                DOM.modalConfirmBtn.textContent = 'Confirm';
                DOM.modalCancelBtn.classList.remove('hidden');
            }
        );
        if (DOM.modalConfirmBtn) DOM.modalConfirmBtn.textContent = 'OK';
        if (DOM.modalCancelBtn) DOM.modalCancelBtn.classList.add('hidden');
        return;
    }

    const groupId = generateId('group_master');
    const groupElement = document.createElementNS(SVG_NAMESPACE, 'g');
    groupElement.setAttribute('id', groupId);
    groupElement.classList.add('shape', 'group', 'draggable');

    let collectiveMinX = Infinity, collectiveMinY = Infinity;
    elementsToGroup.forEach((el) => {
        const bbox = getGlobalBBox(el, DOM.svgCanvas);
        if (bbox) {
            collectiveMinX = Math.min(collectiveMinX, bbox.x);
            collectiveMinY = Math.min(collectiveMinY, bbox.y);
        }
    });
    if (collectiveMinX === Infinity) collectiveMinX = 0;
    if (collectiveMinY === Infinity) collectiveMinY = 0;

    groupElement.setAttribute('transform', `translate(${collectiveMinX}, ${collectiveMinY})`);
    const defs = DOM.svgCanvas.querySelector('defs');
    const insertBeforeTarget = defs && defs.nextSibling ? defs.nextSibling : DOM.svgCanvas.firstChild;
    DOM.svgCanvas.insertBefore(groupElement, insertBeforeTarget);

    const groupTransformMatrix = groupElement.transform.baseVal.consolidate().matrix;
    const invGroupTransformMatrix = groupTransformMatrix.inverse();
    const childElementIds = [];

    elementsToGroup.forEach((el) => {
        childElementIds.push(el.id);
        const rootCtm = DOM.svgCanvas.getCTM();
        let originalGlobalMatrix = el.getCTM() || DOM.svgCanvas.createSVGMatrix();
        if (rootCtm) {
            try {
                originalGlobalMatrix = rootCtm.inverse().multiply(originalGlobalMatrix);
            } catch {
                // Keep original
            }
        }

        if (el.classList.contains('line')) {
            const lineData = AppState.lines.find((l) => l.id === el.id);
            if (el.tagName.toLowerCase() === 'line') {
                const p1 = DOM.svgCanvas.createSVGPoint();
                p1.x = parseFloat(el.getAttribute('x1') || 0);
                p1.y = parseFloat(el.getAttribute('y1') || 0);
                const p2 = DOM.svgCanvas.createSVGPoint();
                p2.x = parseFloat(el.getAttribute('x2') || 0);
                p2.y = parseFloat(el.getAttribute('y2') || 0);

                const localP1 = p1.matrixTransform(invGroupTransformMatrix);
                const localP2 = p2.matrixTransform(invGroupTransformMatrix);

                el.setAttribute('x1', String(localP1.x));
                el.setAttribute('y1', String(localP1.y));
                el.setAttribute('x2', String(localP2.x));
                el.setAttribute('y2', String(localP2.y));
                el.removeAttribute('transform');
            } else {
                const newLocalMatrix = invGroupTransformMatrix.multiply(originalGlobalMatrix);
                el.setAttribute(
                    'transform',
                    `matrix(${newLocalMatrix.a} ${newLocalMatrix.b} ${newLocalMatrix.c} ${newLocalMatrix.d} ${newLocalMatrix.e} ${newLocalMatrix.f})`
                );
            }

            if (lineData) {
                if (lineData.textEl) groupElement.appendChild(lineData.textEl);
                if (lineData.centerHandleElement) groupElement.appendChild(lineData.centerHandleElement);
                DOM.svgCanvas
                    .querySelectorAll(`.line-handle[data-parent-id="${el.id}"]`)
                    .forEach((h) => groupElement.appendChild(h));
                updateTextLabelPosition(lineData);
                updateAllLineHandles(lineData);
            }
        } else {
            const newLocalMatrix = invGroupTransformMatrix.multiply(originalGlobalMatrix);
            if (el.classList.contains('text-shape')) {
                const curX = parseFloat(el.getAttribute('x') || 0);
                const curY = parseFloat(el.getAttribute('y') || 0);
                const pt = DOM.svgCanvas.createSVGPoint();
                pt.x = curX;
                pt.y = curY;
                const localPt = pt.matrixTransform(newLocalMatrix);
                el.setAttribute('x', String(localPt.x));
                el.setAttribute('y', String(localPt.y));
                Array.from(el.querySelectorAll('tspan')).forEach((ts) => ts.setAttribute('x', String(localPt.x)));
                el.removeAttribute('transform');
            } else {
                el.setAttribute(
                    'transform',
                    `matrix(${newLocalMatrix.a} ${newLocalMatrix.b} ${newLocalMatrix.c} ${newLocalMatrix.d} ${newLocalMatrix.e} ${newLocalMatrix.f})`
                );
            }
        }
        el.classList.remove('selected');
        groupElement.appendChild(el);
    });

    const groupData = addShapeData(groupElement, null, 'group', '');
    groupData.children = childElementIds;

    elementsToGroup.forEach((el) => {
        let idx = AppState.shapes.findIndex((s) => s.id === el.id);
        if (idx > -1) AppState.shapes.splice(idx, 1);
        else {
            idx = AppState.lines.findIndex((l) => l.id === el.id);
            if (idx > -1) AppState.lines.splice(idx, 1);
        }
    });

    groupElement.classList.add('selected');
    AppState.setSelectedElementsState([groupElement]);
    saveState('group elements');
    updateResizeHandles(groupData);
    return groupData;
}

export function ungroupSelectedElements() {
    const groupsToUngroup = AppState.selectedElements.filter((el) => el.classList.contains('group'));
    if (groupsToUngroup.length === 0) {
        showConfirmationModal(
            DOM.modalMessage,
            DOM.confirmationModal,
            AppState.currentModalActionObject,
            'Select a group to ungroup.',
            () => {
                DOM.confirmationModal.classList.add('hidden');
            }
        );
        if (DOM.modalConfirmBtn) DOM.modalConfirmBtn.textContent = 'OK';
        if (DOM.modalCancelBtn) DOM.modalCancelBtn.classList.add('hidden');
        return;
    }

    const newSelections = [];
    groupsToUngroup.forEach((groupEl) => {
        const groupData = AppState.shapes.find((s) => s.element === groupEl && s.type === 'group');
        if (!groupData) return;

        const groupTransformMatrix =
            groupEl.transform?.baseVal?.consolidate()?.matrix || DOM.svgCanvas.createSVGMatrix();
        const childrenToMoveIds = [...groupData.children];

        childrenToMoveIds.forEach((childId) => {
            const childEl = document.getElementById(childId);
            if (!childEl || !groupEl.contains(childEl)) return;

            const defs = DOM.svgCanvas.querySelector('defs');
            const insertBeforeTarget = defs && defs.nextSibling ? defs.nextSibling : DOM.svgCanvas.firstChild;

            DOM.svgCanvas.insertBefore(childEl, insertBeforeTarget);
            newSelections.push(childEl);

            if (childEl.classList.contains('line')) {
                if (childEl.tagName.toLowerCase() === 'line') {
                    const p1 = DOM.svgCanvas.createSVGPoint();
                    p1.x = parseFloat(childEl.getAttribute('x1') || 0);
                    p1.y = parseFloat(childEl.getAttribute('y1') || 0);
                    const p2 = DOM.svgCanvas.createSVGPoint();
                    p2.x = parseFloat(childEl.getAttribute('x2') || 0);
                    p2.y = parseFloat(childEl.getAttribute('y2') || 0);
                    const globalP1 = p1.matrixTransform(groupTransformMatrix);
                    const globalP2 = p2.matrixTransform(groupTransformMatrix);
                    childEl.setAttribute('x1', String(globalP1.x));
                    childEl.setAttribute('y1', String(globalP1.y));
                    childEl.setAttribute('x2', String(globalP2.x));
                    childEl.setAttribute('y2', String(globalP2.y));
                    childEl.removeAttribute('transform');
                } else {
                    const childOriginalLocalMatrix =
                        childEl.transform?.baseVal?.length > 0
                            ? childEl.transform.baseVal.consolidate().matrix
                            : DOM.svgCanvas.createSVGMatrix();
                    const newGlobalMatrix = groupTransformMatrix.multiply(childOriginalLocalMatrix);
                    childEl.setAttribute(
                        'transform',
                        `matrix(${newGlobalMatrix.a} ${newGlobalMatrix.b} ${newGlobalMatrix.c} ${newGlobalMatrix.d} ${newGlobalMatrix.e} ${newGlobalMatrix.f})`
                    );
                }

                const textEl = Array.from(groupEl.children).find(
                    (c) => c.tagName.toLowerCase() === 'text' && c.dataset.lineId === childId
                );
                const textContent = textEl ? textEl.textContent : '';
                if (textEl) DOM.svgCanvas.insertBefore(textEl, insertBeforeTarget);

                addLineData(childEl, textContent);
            } else {
                const childOriginalLocalMatrix =
                    childEl.transform?.baseVal?.length > 0
                        ? childEl.transform.baseVal.consolidate().matrix
                        : DOM.svgCanvas.createSVGMatrix();
                const newGlobalMatrix = groupTransformMatrix.multiply(childOriginalLocalMatrix);

                if (childEl.classList.contains('text-shape')) {
                    const pt = DOM.svgCanvas.createSVGPoint();
                    pt.x = parseFloat(childEl.getAttribute('x') || 0);
                    pt.y = parseFloat(childEl.getAttribute('y') || 0);
                    const gPt = pt.matrixTransform(newGlobalMatrix);
                    childEl.setAttribute('x', String(gPt.x));
                    childEl.setAttribute('y', String(gPt.y));
                    Array.from(childEl.querySelectorAll('tspan')).forEach((ts) => ts.setAttribute('x', String(gPt.x)));
                    childEl.removeAttribute('transform');
                } else {
                    childEl.setAttribute(
                        'transform',
                        `matrix(${newGlobalMatrix.a} ${newGlobalMatrix.b} ${newGlobalMatrix.c} ${newGlobalMatrix.d} ${newGlobalMatrix.e} ${newGlobalMatrix.f})`
                    );
                }

                const visEl = childEl.querySelector('rect,circle,ellipse,path');
                const type = childEl.classList.contains('text-shape')
                    ? 'textShape'
                    : visEl?.tagName.toLowerCase() || 'group';
                const textLabel = childEl.querySelector('text.svg-text-label');
                const textContent = textLabel ? textLabel.textContent : '';

                const restoredShapeData = addShapeData(childEl, visEl, type, textContent);
                if (restoredShapeData && type !== 'textShape' && type !== 'group') {
                    AppState.lines.forEach((line) => {
                        if (line.startShapeId === childEl.id) {
                            restoredShapeData.connections.push({ lineId: line.id, end: 'start' });
                        }
                        if (line.endShapeId === childEl.id) {
                            restoredShapeData.connections.push({ lineId: line.id, end: 'end' });
                        }
                    });
                    updateConnectedLinesToShape(childEl.id);
                }
            }
            childEl.classList.add('selected');
        });

        const groupIndex = AppState.shapes.findIndex((s) => s.id === groupEl.id);
        if (groupIndex > -1) AppState.shapes.splice(groupIndex, 1);
        groupEl.remove();
    });

    AppState.setSelectedElementsState(newSelections);
    saveState('ungroup elements');
}

function translateElementByDelta(el, dx, dy) {
    if (el.classList.contains('text-shape')) {
        const currentX = parseFloat(el.getAttribute('x') || 0);
        const currentY = parseFloat(el.getAttribute('y') || 0);
        el.setAttribute('x', String(currentX + dx));
        el.setAttribute('y', String(currentY + dy));
        Array.from(el.querySelectorAll('tspan')).forEach((ts) => ts.setAttribute('x', String(currentX + dx)));
    } else if (el.classList.contains('shape') || el.classList.contains('group')) {
        const transform = el.transform?.baseVal?.consolidate();
        const currentMatrix = transform ? transform.matrix : DOM.svgCanvas.createSVGMatrix();
        const translateMatrix = DOM.svgCanvas.createSVGMatrix().translate(dx, dy);
        const newMatrix = translateMatrix.multiply(currentMatrix);
        el.setAttribute(
            'transform',
            `matrix(${newMatrix.a} ${newMatrix.b} ${newMatrix.c} ${newMatrix.d} ${newMatrix.e} ${newMatrix.f})`
        );
        const shapeData = AppState.shapes.find((s) => s.element === el);
        if (shapeData) {
            updateConnectedLinesToShape(shapeData.id);
        }
    } else if (el.classList.contains('line')) {
        const lineData = AppState.lines.find((l) => l.element === el);
        if (lineData) {
            const tag = el.tagName.toLowerCase();
            if (tag === 'line') {
                const x1 = parseFloat(el.getAttribute('x1') || 0) + dx;
                const y1 = parseFloat(el.getAttribute('y1') || 0) + dy;
                const x2 = parseFloat(el.getAttribute('x2') || 0) + dx;
                const y2 = parseFloat(el.getAttribute('y2') || 0) + dy;
                lineData.element.setAttribute('x1', String(x1));
                lineData.element.setAttribute('y1', String(y1));
                lineData.element.setAttribute('x2', String(x2));
                lineData.element.setAttribute('y2', String(y2));
            } else if (tag === 'path') {
                const transform = el.transform?.baseVal?.consolidate();
                const currentMatrix = transform ? transform.matrix : DOM.svgCanvas.createSVGMatrix();
                const translateMatrix = DOM.svgCanvas.createSVGMatrix().translate(dx, dy);
                const newMatrix = translateMatrix.multiply(currentMatrix);
                el.setAttribute(
                    'transform',
                    `matrix(${newMatrix.a} ${newMatrix.b} ${newMatrix.c} ${newMatrix.d} ${newMatrix.e} ${newMatrix.f})`
                );
            }
            updateAllLineHandles(lineData);
            updateTextLabelPosition(lineData);
            if (lineData.startShapeId) {
                const sS = AppState.shapes.find((s) => s.id === lineData.startShapeId);
                if (sS) sS.connections = sS.connections.filter((c) => !(c.lineId === lineData.id && c.end === 'start'));
                lineData.startShapeId = null;
                lineData.startAnchor = null;
            }
            if (lineData.endShapeId) {
                const eS = AppState.shapes.find((s) => s.id === lineData.endShapeId);
                if (eS) eS.connections = eS.connections.filter((c) => !(c.lineId === lineData.id && c.end === 'end'));
                lineData.endShapeId = null;
                lineData.endAnchor = null;
            }
        }
    }
}

export function alignElements(type) {
    if (AppState.selectedElements.length < 2) {
        showConfirmationModal(
            DOM.modalMessage,
            DOM.confirmationModal,
            AppState.currentModalActionObject,
            'Select at least two elements to align.',
            () => {
                DOM.confirmationModal.classList.add('hidden');
                DOM.modalConfirmBtn.textContent = 'Confirm';
                DOM.modalCancelBtn.classList.remove('hidden');
            }
        );
        if (DOM.modalConfirmBtn) DOM.modalConfirmBtn.textContent = 'OK';
        if (DOM.modalCancelBtn) DOM.modalCancelBtn.classList.add('hidden');
        return;
    }

    const items = AppState.selectedElements
        .map((elRef) => {
            let el = elRef;
            if (elRef.classList.contains('line-center-handle') || elRef.classList.contains('line-handle')) {
                el = document.getElementById(elRef.dataset.parentId);
            }
            const bbox = el ? getGlobalBBox(el, DOM.svgCanvas) : null;
            return el && bbox ? { id: el.id, element: el, bbox } : null;
        })
        .filter(Boolean);

    if (items.length < 2) return;

    const deltas = computeAlignmentDeltas(items, type);
    const byId = new Map(items.map((it) => [it.id, it.element]));
    deltas.forEach(({ id, dx, dy }) => {
        const el = byId.get(id);
        if (el) translateElementByDelta(el, dx, dy);
    });
    saveState(`align ${type}`);
}

export function distributeElements(axis) {
    if (AppState.selectedElements.length < 3) {
        showConfirmationModal(
            DOM.modalMessage,
            DOM.confirmationModal,
            AppState.currentModalActionObject,
            'Select at least three elements to distribute.',
            () => {
                DOM.confirmationModal.classList.add('hidden');
                DOM.modalConfirmBtn.textContent = 'Confirm';
                DOM.modalCancelBtn.classList.remove('hidden');
            }
        );
        if (DOM.modalConfirmBtn) DOM.modalConfirmBtn.textContent = 'OK';
        if (DOM.modalCancelBtn) DOM.modalCancelBtn.classList.add('hidden');
        return;
    }

    const items = AppState.selectedElements
        .map((elRef) => {
            let el = elRef;
            if (elRef.classList.contains('line-center-handle') || elRef.classList.contains('line-handle')) {
                el = document.getElementById(elRef.dataset.parentId);
            }
            const bbox = el ? getGlobalBBox(el, DOM.svgCanvas) : null;
            return el && bbox ? { id: el.id, element: el, bbox } : null;
        })
        .filter(Boolean);

    const res = computeDistributionDeltas(items, axis);
    if (!res.ok) {
        showConfirmationModal(
            DOM.modalMessage,
            DOM.confirmationModal,
            AppState.currentModalActionObject,
            res.reason || 'Cannot distribute selected elements.',
            () => {
                DOM.confirmationModal.classList.add('hidden');
                DOM.modalConfirmBtn.textContent = 'Confirm';
                DOM.modalCancelBtn.classList.remove('hidden');
            }
        );
        if (DOM.modalConfirmBtn) DOM.modalConfirmBtn.textContent = 'OK';
        if (DOM.modalCancelBtn) DOM.modalCancelBtn.classList.add('hidden');
        return;
    }

    const byId = new Map(items.map((it) => [it.id, it.element]));
    res.deltas.forEach(({ id, dx, dy }) => {
        const el = byId.get(id);
        if (el) translateElementByDelta(el, dx, dy);
    });
    saveState(`distribute ${axis}`);
}
