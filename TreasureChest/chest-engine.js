/**
 * @file TreasureChest/chest-engine.js
 * @description Pure SVG geometry & lid-opening interpolation math for TreasureChest.
 * Zero DOM dependencies — runnable in browsers (ES modules) and Node.js tests.
 */

export const LIP_HEIGHT_FIXED = 30;
export const KEYHOLE_OFFSET_Y = 7;

export const ANIM_CONFIG = Object.freeze({
    translateStartY: 10,
    translateEndY: 28,
    scaleStartY: 1.0,
    scaleEndY: 0.5,
    interiorInitialY: 16,
    interiorFinalY: 0,
    durationMs: 1000
});

export function computeWallGeometry(wallHeight) {
    const h = Math.max(20, Math.min(70, Number(wallHeight) || 45));
    const lipYTop = h;
    const lipYBottom = h + LIP_HEIGHT_FIXED;
    return {
        wallHeight: h,
        interiorHeight: Math.max(5, h - 5),
        lipYTop,
        lipYBottom,
        lipPathD: `M0,${lipYTop} L180,${lipYTop} L170,${lipYBottom} L10,${lipYBottom} Z`,
        keyholeY: lipYTop + KEYHOLE_OFFSET_Y
    };
}

export function computeLidAnimationFrame(elapsedMs, config = ANIM_CONFIG) {
    const progress = Math.max(0, Math.min(1, elapsedMs / config.durationMs));
    const lidTranslateY = -(config.translateStartY + (config.translateEndY - config.translateStartY) * progress);
    const lidScaleY = config.scaleStartY + (config.scaleEndY - config.scaleStartY) * progress;
    const interiorTranslateY = config.interiorInitialY + (config.interiorFinalY - config.interiorInitialY) * progress;

    return {
        progress,
        done: progress >= 1,
        lidTranslateY,
        lidScaleY,
        interiorTranslateY,
        lidTransform: `translate(0, ${lidTranslateY}) scale(1, ${lidScaleY})`,
        interiorTransform: `translate(0, ${interiorTranslateY})`
    };
}
