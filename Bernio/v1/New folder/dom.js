// dom.js
// DOM Elements - to be populated by initDomElements()
export let svgCanvasContainer, svgCanvas, selectionRectElement, tempDrawShapeElement,
    svgInspectorPane, inspectorResizeHandle, svgCodeEditor, textInputOverlay,
    textEditorInput, textEditorSave, textInputOverlayCloseBtn, fontFamilyInput,
    fontSizeInput, fontBoldBtn, fontItalicBtn, fontColorInput,
    toggleTextVisibilityCheckbox, zoomSlider, zoomValueDisplay, selectToolBtn,
    textToolBtn, rectToolBtn, circleToolBtn, ovalToolBtn, lineToolBtn,
    lineColorCtrl, fillColorCtrl, lineStyleCtrl, arrowStyleCtrl, groupElementsBtn,
    ungroupElementsBtn, joinToolBtn, unjoinToolBtn, bringForwardBtn, sendBackwardBtn,
    undoBtn, redoBtn, alignLeftBtn, alignCenterHorizontalBtn, alignRightBtn,
    alignTopBtn, alignMiddleVerticalBtn, alignBottomBtn, distributeHorizontalBtn,
    distributeVerticalBtn, deleteBtn, applySvgChangesBtn, exportSVGBtn,
    exportJSONBtn, importSVGFileBtn, importJSONFileBtn, diagramExamplesSelect,
    confirmationModal, modalMessage, modalConfirmBtn, modalCancelBtn;

export function initDomElements() {
    svgCanvasContainer = document.getElementById('svgCanvasContainer');
    svgCanvas = document.getElementById('svgCanvas');
    selectionRectElement = document.getElementById('selectionRect');
    tempDrawShapeElement = document.getElementById('tempDrawShape');
    svgInspectorPane = document.getElementById('svgInspector');
    inspectorResizeHandle = document.getElementById('inspectorResizeHandle');
    svgCodeEditor = document.getElementById('svgCodeEditor');
    textInputOverlay = document.getElementById('textInputOverlay');
    textEditorInput = document.getElementById('textEditorInput');
    textEditorSave = document.getElementById('textEditorSave');
    textInputOverlayCloseBtn = document.getElementById('textInputOverlayCloseBtn');
    fontFamilyInput = document.getElementById('fontFamily');
    fontSizeInput = document.getElementById('fontSize');
    fontBoldBtn = document.getElementById('fontBold');
    fontItalicBtn = document.getElementById('fontItalic');
    fontColorInput = document.getElementById('fontColor');
    toggleTextVisibilityCheckbox = document.getElementById('toggleTextVisibility');
    zoomSlider = document.getElementById('zoomSlider');
    zoomValueDisplay = document.getElementById('zoomValue');
    selectToolBtn = document.getElementById('selectTool');
    textToolBtn = document.getElementById('textTool');
    rectToolBtn = document.getElementById('rectTool');
    circleToolBtn = document.getElementById('circleTool');
    ovalToolBtn = document.getElementById('ovalTool');
    lineToolBtn = document.getElementById('lineTool');
    lineColorCtrl = document.getElementById('lineColorCtrl');
    fillColorCtrl = document.getElementById('fillColorCtrl');
    lineStyleCtrl = document.getElementById('lineStyle');
    arrowStyleCtrl = document.getElementById('arrowStyle');
    groupElementsBtn = document.getElementById('groupElements');
    ungroupElementsBtn = document.getElementById('ungroupElements');
    joinToolBtn = document.getElementById('joinTool');
    unjoinToolBtn = document.getElementById('unjoinTool');
    bringForwardBtn = document.getElementById('bringForward');
    sendBackwardBtn = document.getElementById('sendBackward');
    undoBtn = document.getElementById('undoAction');
    redoBtn = document.getElementById('redoAction');
    alignLeftBtn = document.getElementById('alignLeft');
    alignCenterHorizontalBtn = document.getElementById('alignCenterHorizontal');
    alignRightBtn = document.getElementById('alignRight');
    alignTopBtn = document.getElementById('alignTop');
    alignMiddleVerticalBtn = document.getElementById('alignMiddleVertical');
    alignBottomBtn = document.getElementById('alignBottom');
    distributeHorizontalBtn = document.getElementById('distributeHorizontal');
    distributeVerticalBtn = document.getElementById('distributeVertical');
    deleteBtn = document.getElementById('deleteSelected');
    applySvgChangesBtn = document.getElementById('applySvgChanges');
    exportSVGBtn = document.getElementById('exportSVG');
    exportJSONBtn = document.getElementById('exportJSON');
    importSVGFileBtn = document.getElementById('importSVGFile');
    importJSONFileBtn = document.getElementById('importJSONFile');
    diagramExamplesSelect = document.getElementById('diagramExamples');
    confirmationModal = document.getElementById('confirmationModal');
    modalMessage = document.getElementById('modalMessage');
    modalConfirmBtn = document.getElementById('modalConfirmBtn');
    modalCancelBtn = document.getElementById('modalCancelBtn');
}