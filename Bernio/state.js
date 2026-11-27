// state.js
import { SVG_NAMESPACE, HISTORY_LIMIT, DEFAULT_STYLES, STYLE_KEY_MAP } from './bernio-engine.js';

export { SVG_NAMESPACE, HISTORY_LIMIT };

export let currentZoom = 1;
export let currentTool = 'select';
export let selectedElements = [];
export let activeElement = null;

export let isDragging = false;
export let isResizing = false;
export let isDrawingShape = false;
export let isDrawingLine = false;
export let shapeDrawStartPos = { svgX: 0, svgY: 0, containerX: 0, containerY: 0 };
export let isDraggingLineEnd = null;
export let isDraggingLineCenter = null;
export let isMarqueeSelecting = false;
export let marqueeStartPos = { x: 0, y: 0 };
export let resizeHandleType = null;
export let dragOffsetX = 0, dragOffsetY = 0;
export let lineDragStartCoords = { x1: 0, y1: 0, x2: 0, y2: 0 };
export let multiDragInitialPositions = [];
export let tempLine = null;
export let lineStartPoint = null;
export let textEditingElementData = null;
export let currentModalActionObject = { action: null };
export let isResizingInspector = false;
export let inspectorResizeStartY = 0;
export let inspectorStartHeight = 0;

export let nextLineColor = DEFAULT_STYLES.lineColor;
export let nextFillColor = DEFAULT_STYLES.fillColor;
export let nextLineStyle = DEFAULT_STYLES.lineStyle;
export let nextArrowStyle = DEFAULT_STYLES.arrowStyle;
export let nextFontFamily = DEFAULT_STYLES.fontFamily;
export let nextFontSize = DEFAULT_STYLES.fontSize;
export let nextFontColor = DEFAULT_STYLES.fontColor;
export let nextFontBold = DEFAULT_STYLES.fontBold;
export let nextFontItalic = DEFAULT_STYLES.fontItalic;

export let shapes = [];
export let lines = [];
export let historyStack = [];
export let redoStack = [];

export let initialGroupGlobalBBox = null;
export let initialGroupTransformMatrix = null;
export let singleDragInitialMatrix = null;

export function setCurrentToolState(tool) { currentTool = tool; }
export function setSelectedElementsState(elements) { selectedElements = elements; }
export function setActiveElementState(element) { activeElement = element; }
export function addShapeToState(shape) { shapes.push(shape); }
export function addLineToState(line) { lines.push(line); }
export function setShapesState(newShapes) { shapes = newShapes; }
export function setLinesState(newLines) { lines = newLines; }
export function setTempLine(line) { tempLine = line; }
export function setLineStartPoint(point) { lineStartPoint = point; }
export function setIsDragging(val) { isDragging = val; }
export function setIsResizing(val) { isResizing = val; }
export function setIsDrawingShape(val) { isDrawingShape = val; }
export function setIsDrawingLine(val) { isDrawingLine = val; }
export function setIsDraggingLineEnd(val) { isDraggingLineEnd = val; }
export function setIsDraggingLineCenter(val) { isDraggingLineCenter = val; }
export function setIsMarqueeSelecting(val) { isMarqueeSelecting = val; }
export function setDragOffsetX(val) { dragOffsetX = val; }
export function setDragOffsetY(val) { dragOffsetY = val; }
export function setResizeHandleType(val) { resizeHandleType = val; }
export function setLineDragStartCoords(val) { lineDragStartCoords = val; }
export function setShapeDrawStartPos(val) { shapeDrawStartPos = val; }
export function setMarqueeStartPos(val) { marqueeStartPos = val; }
export function setMultiDragInitialPositions(val) { multiDragInitialPositions = val; }
export function setTextEditingElementData(data) { textEditingElementData = data; }
export function setIsResizingInspector(val) { isResizingInspector = val; }
export function setInspectorResizeStartY(val) { inspectorResizeStartY = val; }
export function setInspectorStartHeight(val) { inspectorStartHeight = val; }
export function setCurrentZoom(zoom) { currentZoom = zoom; }
export function setInitialGroupGlobalBBox(bbox) { initialGroupGlobalBBox = bbox; }
export function setInitialGroupTransformMatrix(matrix) { initialGroupTransformMatrix = matrix; }
export function setSingleDragInitialMatrix(matrix) { singleDragInitialMatrix = matrix; }

export function setNextStyle(style, value) {
    const key = STYLE_KEY_MAP[style] || style;
    switch (key) {
        case 'lineColor': nextLineColor = value; break;
        case 'fillColor': nextFillColor = value; break;
        case 'lineStyle': nextLineStyle = value; break;
        case 'arrowStyle': nextArrowStyle = value; break;
        case 'fontFamily': nextFontFamily = value; break;
        case 'fontSize': nextFontSize = value; break;
        case 'fontColor': nextFontColor = value; break;
        case 'fontBold': nextFontBold = value; break;
        case 'fontItalic': nextFontItalic = value; break;
    }
}
