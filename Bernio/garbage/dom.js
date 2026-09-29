// dom.js
// DOM Elements - to be populated by initDomElements()
export let svgCanvasContainer, svgCanvas, selectionRectElement, tempDrawShapeElement,
    svgInspectorPane, inspectorResizeHandle, svgCodeEditor, textInputOverlay,
    textEditorInput, textEditorSave, textInputOverlayCloseBtn, fontFamilyInput,
    fontSizeInput, fontBoldBtn, fontItalicBtn, fontColorInput,
    toggleTextVisibilityCheckbox, zoomSlider, zoomValueDisplay, selectToolBtn,
    textToolBtn, rectToolBtn, circleToolBtn, ovalToolBtn, lineToolBtn,
    lineColorCtrl, fillColorCtrl, lineStyleCtrl, lineTypeCtrl, arrowStyleCtrl, groupElementsBtn,
    ungroupElementsBtn, joinToolBtn, unjoinToolBtn, bringForwardBtn, sendBackwardBtn,
    undoBtn, redoBtn, alignLeftBtn, alignCenterHorizontalBtn, alignRightBtn,
    alignTopBtn, alignMiddleVerticalBtn, alignBottomBtn, distributeHorizontalBtn,
    distributeVerticalBtn, alignInCircleBtn, deleteBtn, applySvgChangesBtn, exportSVGBtn,
    exportJSONBtn, importSVGFileBtn, importJSONFileBtn, diagramExamplesSelect,
    confirmationModal, modalMessage, modalConfirmBtn, modalCancelBtn;

// Helper function to get elements and log a warning if not found
function getElementOrLog(id, name) {
    const el = document.getElementById(id);
    if (!el) {
        console.warn(`[DOM] Element not found: ${name} (ID: ${id})`);
    }
    return el;
}

// Initialize all DOM element variables
export function initDomElements() {
    console.log("[DOM] Initializing DOM elements...");
    svgCanvasContainer = getElementOrLog('svgCanvasContainer', 'SVG Canvas Container');
    svgCanvas = getElementOrLog('svgCanvas', 'SVG Canvas');
    selectionRectElement = getElementOrLog('selectionRect', 'Selection Rect Element');
    tempDrawShapeElement = getElementOrLog('tempDrawShape', 'Temp Draw Shape Element');
    svgInspectorPane = getElementOrLog('svgInspector', 'SVG Inspector Pane');
    inspectorResizeHandle = getElementOrLog('inspectorResizeHandle', 'Inspector Resize Handle');
    svgCodeEditor = getElementOrLog('svgCodeEditor', 'SVG Code Editor');
    textInputOverlay = getElementOrLog('textInputOverlay', 'Text Input Overlay');
    textEditorInput = getElementOrLog('textEditorInput', 'Text Editor Input');
    textEditorSave = getElementOrLog('textEditorSave', 'Text Editor Save Button');
    textInputOverlayCloseBtn = getElementOrLog('textInputOverlayCloseBtn', 'Text Input Overlay Close Button');
    fontFamilyInput = getElementOrLog('fontFamily', 'Font Family Input');
    fontSizeInput = getElementOrLog('fontSize', 'Font Size Input');
    fontBoldBtn = getElementOrLog('fontBold', 'Font Bold Button');
    fontItalicBtn = getElementOrLog('fontItalic', 'Font Italic Button');
    fontColorInput = getElementOrLog('fontColor', 'Font Color Input');
    toggleTextVisibilityCheckbox = getElementOrLog('toggleTextVisibility', 'Toggle Text Visibility Checkbox');
    zoomSlider = getElementOrLog('zoomSlider', 'Zoom Slider');
    zoomValueDisplay = getElementOrLog('zoomValue', 'Zoom Value Display');
    selectToolBtn = getElementOrLog('selectTool', 'Select Tool Button');
    textToolBtn = getElementOrLog('textTool', 'Text Tool Button');
    rectToolBtn = getElementOrLog('rectTool', 'Rect Tool Button');
    circleToolBtn = getElementOrLog('circleTool', 'Circle Tool Button');
    ovalToolBtn = getElementOrLog('ovalTool', 'Oval Tool Button');
    lineToolBtn = getElementOrLog('lineTool', 'Line Tool Button');
    lineColorCtrl = getElementOrLog('lineColorCtrl', 'Line Color Control');
    fillColorCtrl = getElementOrLog('fillColorCtrl', 'Fill Color Control');
    lineStyleCtrl = getElementOrLog('lineStyle', 'Line Style Control');
    lineTypeCtrl = getElementOrLog('lineTypeCtrl', 'Line Type Control'); // New
    arrowStyleCtrl = getElementOrLog('arrowStyle', 'Arrow Style Control');
    groupElementsBtn = getElementOrLog('groupElements', 'Group Elements Button');
    ungroupElementsBtn = getElementOrLog('ungroupElements', 'Ungroup Elements Button');
    joinToolBtn = getElementOrLog('joinTool', 'Join Tool Button');
    unjoinToolBtn = getElementOrLog('unjoinTool', 'Unjoin Tool Button');
    bringForwardBtn = getElementOrLog('bringForward', 'Bring Forward Button');
    sendBackwardBtn = getElementOrLog('sendBackward', 'Send Backward Button');
    undoBtn = getElementOrLog('undoAction', 'Undo Button');
    redoBtn = getElementOrLog('redoAction', 'Redo Button');
    alignLeftBtn = getElementOrLog('alignLeft', 'Align Left Button');
    alignCenterHorizontalBtn = getElementOrLog('alignCenterHorizontal', 'Align Center Horizontal Button');
    alignRightBtn = getElementOrLog('alignRight', 'Align Right Button');
    alignTopBtn = getElementOrLog('alignTop', 'Align Top Button');
    alignMiddleVerticalBtn = getElementOrLog('alignMiddleVertical', 'Align Middle Vertical Button');
    alignBottomBtn = getElementOrLog('alignBottom', 'Align Bottom Button');
    distributeHorizontalBtn = getElementOrLog('distributeHorizontal', 'Distribute Horizontal Button');
    distributeVerticalBtn = getElementOrLog('distributeVertical', 'Distribute Vertical Button');
    alignInCircleBtn = getElementOrLog('alignInCircle', 'Align in Circle Button'); // New
    deleteBtn = getElementOrLog('deleteSelected', 'Delete Button');
    applySvgChangesBtn = getElementOrLog('applySvgChanges', 'Apply SVG Changes Button');
    exportSVGBtn = getElementOrLog('exportSVG', 'Export SVG Button');
    exportJSONBtn = getElementOrLog('exportJSON', 'Export JSON Button');
    importSVGFileBtn = getElementOrLog('importSVGFile', 'Import SVG File Button');
    importJSONFileBtn = getElementOrLog('importJSONFile', 'Import JSON File Button');
    diagramExamplesSelect = getElementOrLog('diagramExamples', 'Diagram Examples Select');
    confirmationModal = getElementOrLog('confirmationModal', 'Confirmation Modal');
    modalMessage = getElementOrLog('modalMessage', 'Modal Message Element');
    modalConfirmBtn = getElementOrLog('modalConfirmBtn', 'Modal Confirm Button');
    modalCancelBtn = getElementOrLog('modalCancelBtn', 'Modal Cancel Button');
    console.log("[DOM] DOM elements initialization finished.");
}
