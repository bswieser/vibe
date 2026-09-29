/**
 * effects.js
 * A collection of image processing effects ported from Wazoo's PhotoGenie (C#).
 *
 * Each effect function generally takes an ImageData object and parameters,
 * and returns a NEW ImageData object with the effect applied.
 *
 * ImageData structure:
 * - width: width of the image
 * - height: height of the image
 * - data: Uint8ClampedArray of [R, G, B, A, R, G, B, A, ...]
 */

const ImageEffects = (function() {

    // --- Helper Functions ---

    /**
     * Clamps a value to the 0-255 range.
     * @param {number} value - The value to clamp.
     * @returns {number} The clamped value.
     */
    function trunc(value) {
        return Math.min(255, Math.max(0, Math.floor(value)));
    }

    /**
     * Clamps a value to the 0-255 range, ensuring it's not negative before truncation.
     * @param {number} value - The value to clamp.
     * @returns {number} The clamped value.
     */
    function trunc2(value) {
        if (value < 0) return 0;
        return Math.min(255, Math.floor(value));
    }


    /**
     * Gets the R, G, B, A values for a pixel at (x, y) from ImageData.
     * @param {ImageData} imageData - The source image data.
     * @param {number} x - The x-coordinate.
     * @param {number} y - The y-coordinate.
     * @returns {object|null} An object {r, g, b, a} or null if out of bounds.
     */
    function getPixel(imageData, x, y) {
        if (x < 0 || x >= imageData.width || y < 0 || y >= imageData.height) {
            return null; // Or a default color like {r:0, g:0, b:0, a:0} for border handling
        }
        const i = (y * imageData.width + x) * 4;
        return {
            r: imageData.data[i],
            g: imageData.data[i + 1],
            b: imageData.data[i + 2],
            a: imageData.data[i + 3]
        };
    }

    /**
     * Gets the R, G, B, A values for a pixel at (x, y) from ImageData, returning black for out-of-bounds.
     * Used in filters like EdgeDetect where border pixels might be sampled.
     * @param {ImageData} imageData - The source image data.
     * @param {number} x - The x-coordinate.
     * @param {number} y - The y-coordinate.
     * @returns {object} An object {r, g, b, a}.
     */
    function getPixelWithBorder(imageData, x, y) {
        if (x < 0 || x >= imageData.width || y < 0 || y >= imageData.height) {
            return { r: 0, g: 0, b: 0, a: 255 }; // Treat borders as black
        }
        const i = (y * imageData.width + x) * 4;
        return {
            r: imageData.data[i],
            g: imageData.data[i + 1],
            b: imageData.data[i + 2],
            a: imageData.data[i + 3]
        };
    }

    /**
     * Sets the R, G, B, A values for a pixel at (x, y) in an ImageData object's data array.
     * @param {Uint8ClampedArray} dataArray - The data array of the ImageData.
     * @param {number} width - The width of the ImageData.
     * @param {number} x - The x-coordinate.
     * @param {number} y - The y-coordinate.
     * @param {number} r - Red value.
     * @param {number} g - Green value.
     * @param {number} b - Blue value.
     * @param {number} a - Alpha value.
     */
    function setPixel(dataArray, width, x, y, r, g, b, a = 255) {
        if (x < 0 || x >= width || y < 0 || y >= (dataArray.length / 4 / width) ) {
            return; // Out of bounds
        }
        const i = (y * width + x) * 4;
        dataArray[i] = trunc(r);
        dataArray[i + 1] = trunc(g);
        dataArray[i + 2] = trunc(b);
        dataArray[i + 3] = trunc(a);
    }


    /**
     * Calculates min/max for R, G, B channels.
     * @param {ImageData} imageData - The source image data.
     * @returns {object} { Rmin, Rmax, Gmin, Gmax, Bmin, Bmax }
     */
    function getMetrics(imageData) {
        const data = imageData.data;
        const len = data.length;
        let Rmin = 255, Rmax = 0, Gmin = 255, Gmax = 0, Bmin = 255, Bmax = 0;

        for (let i = 0; i < len; i += 4) {
            const r = data[i];
            const g = data[i + 1];
            const b = data[i + 2];
            if (r < Rmin) Rmin = r;
            if (r > Rmax) Rmax = r;
            if (g < Gmin) Gmin = g;
            if (g > Gmax) Gmax = g;
            if (b < Bmin) Bmin = b;
            if (b > Bmax) Bmax = b;
        }
        return { Rmin, Rmax, Gmin, Gmax, Bmin, Bmax };
    }

    // --- Effect Functions ---

    /**
     * Inverts image colors based on channel min/max. (PhotoGenie's "Reverse")
     * @param {ImageData} srcImageData - The source image data.
     * @returns {ImageData} A new ImageData object with the effect applied.
     */
    function reverse(srcImageData) {
        const { width, height, data: srcData } = srcImageData;
        const dstImageData = new ImageData(width, height);
        const dstData = dstImageData.data;
        const len = srcData.length;
        const metrics = getMetrics(srcImageData);

        for (let i = 0; i < len; i += 4) {
            dstData[i]     = trunc(metrics.Rmax - srcData[i]     + metrics.Rmin); // R
            dstData[i + 1] = trunc(metrics.Gmax - srcData[i + 1] + metrics.Gmin); // G
            dstData[i + 2] = trunc(metrics.Bmax - srcData[i + 2] + metrics.Bmin); // B
            dstData[i + 3] = 255; // Alpha
        }
        return dstImageData;
    }

    /**
     * Converts an image to grayscale.
     * @param {ImageData} srcImageData - The source image data.
     * @param {number} pctR - Percentage of Red (0-100).
     * @param {number} pctG - Percentage of Green (0-100).
     * @param {number} pctB - Percentage of Blue (0-100).
     * @returns {ImageData} A new ImageData object with the effect applied.
     */
    function grayscale(srcImageData, pctR, pctG, pctB) {
        const { width, height, data: srcData } = srcImageData;
        const dstImageData = new ImageData(width, height);
        const dstData = dstImageData.data;
        const len = srcData.length;

        const rFactor = pctR / 100;
        const gFactor = pctG / 100;
        const bFactor = pctB / 100;

        for (let i = 0; i < len; i += 4) {
            const r = srcData[i];
            const g = srcData[i + 1];
            const b = srcData[i + 2];
            const gray = trunc((r * rFactor) + (g * gFactor) + (b * bFactor));
            dstData[i]     = gray;
            dstData[i + 1] = gray;
            dstData[i + 2] = gray;
            dstData[i + 3] = 255; // Alpha
        }
        return dstImageData;
    }

    /**
     * Adjusts image brightness.
     * @param {ImageData} srcImageData - The source image data.
     * @param {number} bR - Brightness factor for Red (0-100, 50 is no change).
     * @param {number} bG - Brightness factor for Green (0-100, 50 is no change).
     * @param {number} bB - Brightness factor for Blue (0-100, 50 is no change).
     * @returns {ImageData} A new ImageData object with the effect applied.
     */
    function brightness(srcImageData, bR, bG, bB) {
        const { width, height, data: srcData } = srcImageData;
        const dstImageData = new ImageData(width, height);
        const dstData = dstImageData.data;
        const len = srcData.length;

        // C# code implies sliders are 0-100, where 50 is no change.
        // So, factor is value / 50.
        const rFactor = bR / 50;
        const gFactor = bG / 50;
        const bFactor = bB / 50;

        for (let i = 0; i < len; i += 4) {
            dstData[i]     = trunc(srcData[i]     * rFactor);
            dstData[i + 1] = trunc(srcData[i + 1] * gFactor);
            dstData[i + 2] = trunc(srcData[i + 2] * bFactor);
            dstData[i + 3] = 255; // Alpha
        }
        return dstImageData;
    }

    /**
     * Applies a global threshold to the image.
     * @param {ImageData} srcImageData - The source image data.
     * @param {number} tR - Threshold for Red (0-100).
     * @param {number} tG - Threshold for Green (0-100).
     * @param {number} tB - Threshold for Blue (0-100).
     * @returns {ImageData} A new ImageData object with the effect applied.
     */
    function globalThreshold(srcImageData, tR, tG, tB) {
        const { width, height, data: srcData } = srcImageData;
        const dstImageData = new ImageData(width, height);
        const dstData = dstImageData.data;
        const len = srcData.length;
        const metrics = getMetrics(srcImageData);

        for (let i = 0; i < len; i += 4) {
            const rNorm = (metrics.Rmax - metrics.Rmin === 0) ? 0 : (100 * (srcData[i] - metrics.Rmin) / (metrics.Rmax - metrics.Rmin));
            const gNorm = (metrics.Gmax - metrics.Gmin === 0) ? 0 : (100 * (srcData[i+1] - metrics.Gmin) / (metrics.Gmax - metrics.Gmin));
            const bNorm = (metrics.Bmax - metrics.Bmin === 0) ? 0 : (100 * (srcData[i+2] - metrics.Bmin) / (metrics.Bmax - metrics.Bmin));

            dstData[i]     = rNorm >= tR ? 255 : 0;
            dstData[i + 1] = gNorm >= tG ? 255 : 0;
            dstData[i + 2] = bNorm >= tB ? 255 : 0;
            dstData[i + 3] = 255; // Alpha
        }
        return dstImageData;
    }

    /**
     * Applies a local threshold to the image.
     * @param {ImageData} srcImageData - The source image data.
     * @param {number} tR - Threshold factor for Red (0-100).
     * @param {number} tG - Threshold factor for Green (0-100).
     * @param {number} tB - Threshold factor for Blue (0-100).
     * @param {number} m - Radius of the local area (kernel half-size).
     * @returns {ImageData} A new ImageData object with the effect applied.
     */
    function localThreshold(srcImageData, tR, tG, tB, m) {
        const { width, height, data: srcData } = srcImageData;
        const dstImageData = new ImageData(width, height);
        const dstData = dstImageData.data;

        const kR = 1.0 + (tR / 100);
        const kG = 1.0 + (tG / 100);
        const kB = 1.0 + (tB / 100);

        for (let y = 0; y < height; y++) {
            for (let x = 0; x < width; x++) {
                let sumR = 0, sumG = 0, sumB = 0, count = 0;
                for (let dy = -m; dy <= m; dy++) {
                    for (let dx = -m; dx <= m; dx++) {
                        const nx = x + dx;
                        const ny = y + dy;
                        if (nx >= 0 && nx < width && ny >= 0 && ny < height) {
                            const i = (ny * width + nx) * 4;
                            sumR += srcData[i];
                            sumG += srcData[i + 1];
                            sumB += srcData[i + 2];
                            count++;
                        }
                    }
                }

                const avgR = count > 0 ? sumR / count : 0;
                const avgG = count > 0 ? sumG / count : 0;
                const avgB = count > 0 ? sumB / count : 0;

                const currentPixelIndex = (y * width + x) * 4;
                dstData[currentPixelIndex]     = srcData[currentPixelIndex]     >= (avgR * kR) ? 255 : 0;
                dstData[currentPixelIndex + 1] = srcData[currentPixelIndex + 1] >= (avgG * kG) ? 255 : 0;
                dstData[currentPixelIndex + 2] = srcData[currentPixelIndex + 2] >= (avgB * kB) ? 255 : 0;
                dstData[currentPixelIndex + 3] = 255; // Alpha
            }
        }
        return dstImageData;
    }

    /**
     * Performs edge detection (Sobel/Prewitt).
     * @param {ImageData} srcImageData - The source image data.
     * @param {number} kV - Kernel factor (1 for Prewitt, 2 for Sobel).
     * @returns {ImageData} A new ImageData object (width-2, height-2) with the effect.
     */
    function edgeDetect(srcImageData, kV) {
        const { width, height } = srcImageData;
        const dstWidth = width - 2;
        const dstHeight = height - 2;
        if (dstWidth <= 0 || dstHeight <= 0) return new ImageData(1,1); // Or handle error

        const dstImageData = new ImageData(dstWidth, dstHeight);
        const dstData = dstImageData.data;

        for (let y = 0; y < dstHeight; y++) {
            for (let x = 0; x < dstWidth; x++) {
                // Current pixel in source is (x+1, y+1)
                const srcX = x + 1;
                const srcY = y + 1;
                let d1r = 0, d2r = 0, d1g = 0, d2g = 0, d1b = 0, d2b = 0;

                // Kernel application for Red
                d1r = -getPixelWithBorder(srcImageData, srcX - 1, srcY - 1).r - kV * getPixelWithBorder(srcImageData, srcX, srcY - 1).r - getPixelWithBorder(srcImageData, srcX + 1, srcY - 1).r +
                       getPixelWithBorder(srcImageData, srcX - 1, srcY + 1).r + kV * getPixelWithBorder(srcImageData, srcX, srcY + 1).r + getPixelWithBorder(srcImageData, srcX + 1, srcY + 1).r;
                d2r = -getPixelWithBorder(srcImageData, srcX - 1, srcY - 1).r - kV * getPixelWithBorder(srcImageData, srcX - 1, srcY).r - getPixelWithBorder(srcImageData, srcX - 1, srcY + 1).r +
                       getPixelWithBorder(srcImageData, srcX + 1, srcY - 1).r + kV * getPixelWithBorder(srcImageData, srcX + 1, srcY).r + getPixelWithBorder(srcImageData, srcX + 1, srcY + 1).r;

                // Kernel application for Green
                d1g = -getPixelWithBorder(srcImageData, srcX - 1, srcY - 1).g - kV * getPixelWithBorder(srcImageData, srcX, srcY - 1).g - getPixelWithBorder(srcImageData, srcX + 1, srcY - 1).g +
                       getPixelWithBorder(srcImageData, srcX - 1, srcY + 1).g + kV * getPixelWithBorder(srcImageData, srcX, srcY + 1).g + getPixelWithBorder(srcImageData, srcX + 1, srcY + 1).g;
                d2g = -getPixelWithBorder(srcImageData, srcX - 1, srcY - 1).g - kV * getPixelWithBorder(srcImageData, srcX - 1, srcY).g - getPixelWithBorder(srcImageData, srcX - 1, srcY + 1).g +
                       getPixelWithBorder(srcImageData, srcX + 1, srcY - 1).g + kV * getPixelWithBorder(srcImageData, srcX + 1, srcY).g + getPixelWithBorder(srcImageData, srcX + 1, srcY + 1).g;

                // Kernel application for Blue
                d1b = -getPixelWithBorder(srcImageData, srcX - 1, srcY - 1).b - kV * getPixelWithBorder(srcImageData, srcX, srcY - 1).b - getPixelWithBorder(srcImageData, srcX + 1, srcY - 1).b +
                       getPixelWithBorder(srcImageData, srcX - 1, srcY + 1).b + kV * getPixelWithBorder(srcImageData, srcX, srcY + 1).b + getPixelWithBorder(srcImageData, srcX + 1, srcY + 1).b;
                d2b = -getPixelWithBorder(srcImageData, srcX - 1, srcY - 1).b - kV * getPixelWithBorder(srcImageData, srcX - 1, srcY).b - getPixelWithBorder(srcImageData, srcX - 1, srcY + 1).b +
                       getPixelWithBorder(srcImageData, srcX + 1, srcY - 1).b + kV * getPixelWithBorder(srcImageData, srcX + 1, srcY).b + getPixelWithBorder(srcImageData, srcX + 1, srcY + 1).b;

                const dstIdx = (y * dstWidth + x) * 4;
                dstData[dstIdx]     = trunc(Math.abs(d1r) + Math.abs(d2r));
                dstData[dstIdx + 1] = trunc(Math.abs(d1g) + Math.abs(d2g));
                dstData[dstIdx + 2] = trunc(Math.abs(d1b) + Math.abs(d2b));
                dstData[dstIdx + 3] = 255; // Alpha
            }
        }
        return dstImageData;
    }

    /**
     * Applies a box blur to the image.
     * @param {ImageData} srcImageData - The source image data.
     * @param {number} m - Radius of the blur kernel (kernel size is (2m+1)x(2m+1)).
     * @returns {ImageData} A new ImageData object with the effect applied.
     */
    function blur(srcImageData, m) {
        const { width, height, data: srcData } = srcImageData;
        const dstImageData = new ImageData(width, height);
        const dstData = dstImageData.data;

        for (let y = 0; y < height; y++) {
            for (let x = 0; x < width; x++) {
                let sumR = 0, sumG = 0, sumB = 0, count = 0;
                for (let dy = -m; dy <= m; dy++) {
                    for (let dx = -m; dx <= m; dx++) {
                        const nx = x + dx;
                        const ny = y + dy;
                        if (nx >= 0 && nx < width && ny >= 0 && ny < height) {
                            const i = (ny * width + nx) * 4;
                            sumR += srcData[i];
                            sumG += srcData[i + 1];
                            sumB += srcData[i + 2];
                            count++;
                        }
                    }
                }
                const dstIdx = (y * width + x) * 4;
                dstData[dstIdx]     = count > 0 ? trunc(sumR / count) : 0;
                dstData[dstIdx + 1] = count > 0 ? trunc(sumG / count) : 0;
                dstData[dstIdx + 2] = count > 0 ? trunc(sumB / count) : 0;
                dstData[dstIdx + 3] = 255; // Alpha
            }
        }
        return dstImageData;
    }

    /**
     * Quantizes image colors uniformly.
     * @param {ImageData} srcImageData - The source image data.
     * @param {number} n - Number of bins per color channel (1-16 in C#).
     * @returns {ImageData} A new ImageData object with the effect applied.
     */
    function quantizeUniform(srcImageData, n) {
        const { width, height, data: srcData } = srcImageData;
        const dstImageData = new ImageData(width, height);
        const dstData = dstImageData.data;
        const len = srcData.length;

        if (n <= 0) n = 1; // Prevent division by zero
        const binSize = 256 / n;
        const midBin = binSize / 2;

        for (let i = 0; i < len; i += 4) {
            for (let c = 0; c < 3; c++) { // R, G, B
                const val = srcData[i + c];
                dstData[i + c] = trunc(Math.floor(val / binSize) * binSize + ((val % binSize) < midBin ? 0 : binSize));
            }
            dstData[i + 3] = 255; // Alpha
        }
        return dstImageData;
    }

    /**
     * Pixelates the image.
     * @param {ImageData} srcImageData - The source image data.
     * @param {number} n - Size of the pixelation block.
     * @returns {ImageData} A new ImageData object with the effect applied.
     */
    function pixelate(srcImageData, n) {
        const { width, height, data: srcData } = srcImageData;
        const dstImageData = new ImageData(width, height);
        const dstData = dstImageData.data;
        if (n <= 0) n = 1;

        for (let y = 0; y < height; y += n) {
            for (let x = 0; x < width; x += n) {
                let sumR = 0, sumG = 0, sumB = 0, count = 0;
                for (let dy = 0; dy < n; dy++) {
                    for (let dx = 0; dx < n; dx++) {
                        const nx = x + dx;
                        const ny = y + dy;
                        if (nx < width && ny < height) {
                            const i = (ny * width + nx) * 4;
                            sumR += srcData[i];
                            sumG += srcData[i + 1];
                            sumB += srcData[i + 2];
                            count++;
                        }
                    }
                }
                const avgR = count > 0 ? trunc(sumR / count) : 0;
                const avgG = count > 0 ? trunc(sumG / count) : 0;
                const avgB = count > 0 ? trunc(sumB / count) : 0;

                for (let dy = 0; dy < n; dy++) {
                    for (let dx = 0; dx < n; dx++) {
                        const nx = x + dx;
                        const ny = y + dy;
                        if (nx < width && ny < height) {
                            const i = (ny * width + nx) * 4;
                            dstData[i]     = avgR;
                            dstData[i + 1] = avgG;
                            dstData[i + 2] = avgB;
                            dstData[i + 3] = 255;
                        }
                    }
                }
            }
        }
        return dstImageData;
    }

    /**
     * Rotates the image 90 degrees clockwise.
     * @param {ImageData} srcImageData - The source image data.
     * @returns {ImageData} A new ImageData object (swapped width/height) with the effect.
     */
    function rotateClockwise(srcImageData) {
        const { width: srcWidth, height: srcHeight, data: srcData } = srcImageData;
        const dstWidth = srcHeight;
        const dstHeight = srcWidth;
        const dstImageData = new ImageData(dstWidth, dstHeight);
        const dstData = dstImageData.data;

        for (let y = 0; y < srcHeight; y++) {
            for (let x = 0; x < srcWidth; x++) {
                const srcIdx = (y * srcWidth + x) * 4;
                const dstX = srcHeight - 1 - y;
                const dstY = x;
                const dstIdx = (dstY * dstWidth + dstX) * 4;

                dstData[dstIdx]     = srcData[srcIdx];
                dstData[dstIdx + 1] = srcData[srcIdx + 1];
                dstData[dstIdx + 2] = srcData[srcIdx + 2];
                dstData[dstIdx + 3] = srcData[srcIdx + 3];
            }
        }
        return dstImageData;
    }

    /**
     * Flips the image horizontally.
     * @param {ImageData} srcImageData - The source image data.
     * @returns {ImageData} A new ImageData object with the effect applied.
     */
    function flipHorizontal(srcImageData) {
        const { width, height, data: srcData } = srcImageData;
        const dstImageData = new ImageData(width, height);
        const dstData = dstImageData.data;

        for (let y = 0; y < height; y++) {
            for (let x = 0; x < width; x++) {
                const srcIdx = (y * width + x) * 4;
                const dstX = width - 1 - x;
                const dstIdx = (y * width + dstX) * 4;

                dstData[dstIdx]     = srcData[srcIdx];
                dstData[dstIdx + 1] = srcData[srcIdx + 1];
                dstData[dstIdx + 2] = srcData[srcIdx + 2];
                dstData[dstIdx + 3] = srcData[srcIdx + 3];
            }
        }
        return dstImageData;
    }

    /**
     * Flips the image vertically.
     * @param {ImageData} srcImageData - The source image data.
     * @returns {ImageData} A new ImageData object with the effect applied.
     */
    function flipVertical(srcImageData) {
        const { width, height, data: srcData } = srcImageData;
        const dstImageData = new ImageData(width, height);
        const dstData = dstImageData.data;

        for (let y = 0; y < height; y++) {
            for (let x = 0; x < width; x++) {
                const srcIdx = (y * width + x) * 4;
                const dstY = height - 1 - y;
                const dstIdx = (dstY * width + x) * 4;

                dstData[dstIdx]     = srcData[srcIdx];
                dstData[dstIdx + 1] = srcData[srcIdx + 1];
                dstData[dstIdx + 2] = srcData[srcIdx + 2];
                dstData[dstIdx + 3] = srcData[srcIdx + 3];
            }
        }
        return dstImageData;
    }

    /**
     * Darkens image based on edge detection.
     * @param {ImageData} srcImageData - Source image.
     * @param {number} n - Edge detection kernel factor (1 for Prewitt, 2 for Sobel), also used as divisor.
     * @returns {ImageData} New darkened image data (width-2, height-2).
     */
    function darken(srcImageData, n) {
        const { width, height } = srcImageData;
        const edgeImageData = edgeDetect(srcImageData, n); // n is kV for edgeDetect
        if (!edgeImageData) return srcImageData;

        const dstWidth = edgeImageData.width;  // width - 2
        const dstHeight = edgeImageData.height; // height - 2
        if (dstWidth <= 0 || dstHeight <= 0) return new ImageData(1,1);

        const dstImageData = new ImageData(dstWidth, dstHeight);
        const dstData = dstImageData.data;

        for (let y = 0; y < dstHeight; y++) {
            for (let x = 0; x < dstWidth; x++) {
                // Original pixel corresponds to (x+1, y+1) in srcImageData
                const origPixel = getPixel(srcImageData, x + 1, y + 1);
                const edgePixel = getPixel(edgeImageData, x, y);

                if (origPixel && edgePixel) {
                    const i = (y * dstWidth + x) * 4;
                    dstData[i]     = trunc2(origPixel.r - (edgePixel.r / n));
                    dstData[i + 1] = trunc2(origPixel.g - (edgePixel.g / n));
                    dstData[i + 2] = trunc2(origPixel.b - (edgePixel.b / n));
                    dstData[i + 3] = 255;
                }
            }
        }
        return dstImageData;
    }

    /**
     * Lightens image based on edge detection.
     * @param {ImageData} srcImageData - Source image.
     * @param {number} n - Edge detection kernel factor (1 for Prewitt, 2 for Sobel), also used as divisor.
     * @returns {ImageData} New lightened image data (width-2, height-2).
     */
    function lighten(srcImageData, n) {
        const { width, height } = srcImageData;
        const edgeImageData = edgeDetect(srcImageData, n);
        if (!edgeImageData) return srcImageData;

        const dstWidth = edgeImageData.width;
        const dstHeight = edgeImageData.height;
        if (dstWidth <= 0 || dstHeight <= 0) return new ImageData(1,1);

        const dstImageData = new ImageData(dstWidth, dstHeight);
        const dstData = dstImageData.data;

        for (let y = 0; y < dstHeight; y++) {
            for (let x = 0; x < dstWidth; x++) {
                const origPixel = getPixel(srcImageData, x + 1, y + 1);
                const edgePixel = getPixel(edgeImageData, x, y);

                if (origPixel && edgePixel) {
                    const i = (y * dstWidth + x) * 4;
                    dstData[i]     = trunc(origPixel.r + (edgePixel.r / n));
                    dstData[i + 1] = trunc(origPixel.g + (edgePixel.g / n));
                    dstData[i + 2] = trunc(origPixel.b + (edgePixel.b / n));
                    dstData[i + 3] = 255;
                }
            }
        }
        return dstImageData;
    }

    /**
     * Embosses the image.
     * @param {ImageData} srcImageData - Source image.
     * @param {number} baseR - Base red for gray (0-100 in C# UI -> 0-255).
     * @param {number} baseG - Base green for gray (0-100 in C# UI -> 0-255).
     * @param {number} baseB - Base blue for gray (0-100 in C# UI -> 0-255).
     * @param {number} direction - Emboss direction (1-8).
     * @returns {ImageData} New embossed image data.
     */
    function emboss(srcImageData, baseR_ui, baseG_ui, baseB_ui, direction) {
        const { width, height, data: srcData } = srcImageData;
        const dstImageData = new ImageData(width, height);
        const dstData = dstImageData.data;

        const baseR = trunc(baseR_ui * 255 / 100);
        const baseG = trunc(baseG_ui * 255 / 100);
        const baseB = trunc(baseB_ui * 255 / 100);

        let dx = 0, dy = 0;
        switch (direction) {
            case 1: dx = -1; dy = -1; break;
            case 2: dx =  0; dy = -1; break;
            case 3: dx =  1; dy = -1; break;
            case 4: dx =  1; dy =  0; break;
            case 5: dx =  1; dy =  1; break;
            case 6: dx =  0; dy =  1; break;
            case 7: dx = -1; dy =  1; break;
            case 8: dx = -1; dy =  0; break;
            default: dx = -1; dy = -1; break;
        }

        for (let y = 0; y < height; y++) {
            for (let x = 0; x < width; x++) {
                const p1 = getPixelWithBorder(srcImageData, x, y);
                const p2 = getPixelWithBorder(srcImageData, x + dx, y + dy);

                let diff = p1.r - p2.r;
                if (Math.abs(p1.g - p2.g) > Math.abs(diff)) diff = p1.g - p2.g;
                if (Math.abs(p1.b - p2.b) > Math.abs(diff)) diff = p1.b - p2.b;

                const i = (y * width + x) * 4;
                dstData[i]     = trunc2(baseR + diff);
                dstData[i + 1] = trunc2(baseG + diff);
                dstData[i + 2] = trunc2(baseB + diff);
                dstData[i + 3] = 255;
            }
        }
        return dstImageData;
    }

    /**
     * Helper to draw a line on ImageData.
     */
    function drawLineOnImageData(imgData, x1, y1, x2, y2, color) {
        x1 = Math.floor(x1); y1 = Math.floor(y1);
        x2 = Math.floor(x2); y2 = Math.floor(y2);

        const dx = Math.abs(x2 - x1);
        const dy = Math.abs(y2 - y1);
        const sx = (x1 < x2) ? 1 : -1;
        const sy = (y1 < y2) ? 1 : -1;
        let err = dx - dy;

        while (true) {
            setPixel(imgData.data, imgData.width, x1, y1, color.r, color.g, color.b, color.a);
            if ((x1 === x2) && (y1 === y2)) break;
            const e2 = 2 * err;
            if (e2 > -dy) { err -= dy; x1 += sx; }
            if (e2 < dx) { err += dx; y1 += sy; }
        }
    }

    /**
     * Sketch effect.
     * @param {ImageData} srcImageData - Source image.
     * @param {number} method - Sketch method (1: angled, 2: random rect, 3: crosshatch).
     * @param {number} densityFactor - Controls line density (higher is less dense, C# used 2-32).
     * @returns {ImageData} New sketched image data.
     */
    function sketch(srcImageData, method, densityFactor) {
        const { width, height, data: srcData } = srcImageData;
        const dstImageData = new ImageData(width, height); // Start with transparent
        // Initialize dstImageData to be fully transparent black or a base color
        for(let i=0; i < dstImageData.data.length; i+=4) {
            dstImageData.data[i] = 0; // R
            dstImageData.data[i+1] = 0; // G
            dstImageData.data[i+2] = 0; // B
            dstImageData.data[i+3] = 0; // A (transparent)
        }


        const lineLength = 32;
        const numLines = Math.floor((width * height) / (densityFactor > 0 ? densityFactor : 16)); // Adjust density

        for (let i = 0; i < numLines; i++) {
            let x1 = Math.random() * width;
            let y1 = Math.random() * height;
            let x2, y2;

            if (method === 1) { // Angled lines
                const angle = Math.random() * 30 * (Math.PI / 180); // 0-30 degrees
                x2 = x1 + Math.cos(angle) * lineLength;
                y2 = y1 + Math.sin(angle) * lineLength;
            } else if (method === 2) { // Random rectangle lines
                x2 = x1 + (Math.random() * lineLength) + 1;
                y2 = y1 + (Math.random() * lineLength) + 1;
            } else { // method 3: Crosshatch-like
                if (i % 2 === 0) {
                    x2 = x1 + (Math.random() * lineLength) + 1;
                    y2 = y1;
                } else {
                    x2 = x1;
                    y2 = y1 + (Math.random() * lineLength) + 1;
                }
            }
            x2 = Math.min(width - 1, Math.max(0, x2));
            y2 = Math.min(height - 1, Math.max(0, y2));

            // Get average color from the source image along the line (approximate)
            let sumR = 0, sumG = 0, sumB = 0, count = 0;
            const steps = Math.max(Math.abs(x2 - x1), Math.abs(y2 - y1));
            if (steps > 0) {
                for (let j = 0; j <= steps; j++) {
                    const t = j / steps;
                    const curX = Math.floor(x1 + t * (x2 - x1));
                    const curY = Math.floor(y1 + t * (y2 - y1));
                    const p = getPixel(srcImageData, curX, curY);
                    if (p) {
                        sumR += p.r; sumG += p.g; sumB += p.b; count++;
                    }
                }
            } else { // Single point
                 const p = getPixel(srcImageData, Math.floor(x1), Math.floor(y1));
                 if (p) { sumR = p.r; sumG = p.g; sumB = p.b; count = 1;}
            }


            if (count > 0) {
                const avgColor = {
                    r: trunc(sumR / count),
                    g: trunc(sumG / count),
                    b: trunc(sumB / count),
                    a: 255
                };
                drawLineOnImageData(dstImageData, x1, y1, x2, y2, avgColor);
            }
        }
        return dstImageData;
    }

    /**
     * Helper to draw a filled circle on ImageData.
     */
    function drawCircleOnImageData(imgData, xc, yc, radius, color) {
        xc = Math.floor(xc); yc = Math.floor(yc); radius = Math.floor(radius);
        for (let y = -radius; y <= radius; y++) {
            for (let x = -radius; x <= radius; x++) {
                if (x * x + y * y <= radius * radius) {
                    setPixel(imgData.data, imgData.width, xc + x, yc + y, color.r, color.g, color.b, color.a);
                }
            }
        }
    }

    /**
     * Paint effect (impressionistic).
     * @param {ImageData} srcImageData - Source image.
     * @param {number} densityFactor - Controls circle density (C# used 2-32).
     * @returns {ImageData} New painted image data.
     */
    function paint(srcImageData, densityFactor) {
        const { width, height } = srcImageData;
        const dstImageData = new ImageData(width, height); // Start with transparent black
        for(let i=0; i < dstImageData.data.length; i+=4) {
            dstImageData.data[i+3] = 0; // Make transparent
        }


        const circleRadius = 16; // C# had linelen = 32, then used linelen/2 for center offset and linelen for radius
        const numCircles = Math.floor((width * height) / (densityFactor > 0 ? densityFactor * 10 : 160)); // Adjust density

        for (let i = 0; i < numCircles; i++) {
            const cx = Math.random() * (width - circleRadius * 2) + circleRadius;
            const cy = Math.random() * (height - circleRadius * 2) + circleRadius;

            let sumR = 0, sumG = 0, sumB = 0, count = 0;
            // Average color in a square region around the circle center from source
            for (let y = Math.floor(cy - circleRadius / 2); y < Math.floor(cy + circleRadius / 2); y++) {
                for (let x = Math.floor(cx - circleRadius / 2); x < Math.floor(cx + circleRadius / 2); x++) {
                    const p = getPixel(srcImageData, x, y);
                    if (p) {
                        sumR += p.r; sumG += p.g; sumB += p.b; count++;
                    }
                }
            }

            if (count > 0) {
                const avgColor = {
                    r: trunc(sumR / count),
                    g: trunc(sumG / count),
                    b: trunc(sumB / count),
                    a: 255
                };
                drawCircleOnImageData(dstImageData, cx, cy, circleRadius, avgColor);
            }
        }
        return dstImageData;
    }


    /**
     * Calculates color distance metric.
     * @param {ImageData} srcImageData - Source image.
     * @returns {ImageData} New image data where R,G,B are the distance value.
     */
    function distance(srcImageData) {
        const { width, height, data: srcData } = srcImageData;
        const dstImageData = new ImageData(width, height);
        const dstData = dstImageData.data;
        const len = srcData.length;

        for (let i = 0; i < len; i += 4) {
            const r = srcData[i];
            const g = srcData[i + 1];
            const b = srcData[i + 2];
            const d1 = r - g;
            const d2 = r - b;
            const d3 = g - b;
            const distVal = trunc(Math.sqrt(d1 * d1 + d2 * d2 + d3 * d3));
            dstData[i]     = distVal;
            dstData[i + 1] = distVal;
            dstData[i + 2] = distVal;
            dstData[i + 3] = 255;
        }
        return dstImageData;
    }

    /**
     * Quantizes image colors based on local block averages.
     * @param {ImageData} srcImageData - Source image.
     * @param {number} n - Number of blocks per row/col to divide image into (C# used 2-16).
     * @returns {ImageData} New quantized image data.
     */
    function quantizeLocal(srcImageData, n) {
        const { width, height, data: srcData } = srcImageData;
        const dstImageData = new ImageData(width, height);
        const dstData = dstImageData.data;
        if (n <= 0) n = 1;

        const blockWidth = Math.ceil(width / n);
        const blockHeight = Math.ceil(height / n);
        const avgColors = [];

        for (let by = 0; by < n; by++) {
            for (let bx = 0; bx < n; bx++) {
                let sumR = 0, sumG = 0, sumB = 0, count = 0;
                const startX = bx * blockWidth;
                const startY = by * blockHeight;
                for (let y = startY; y < Math.min(startY + blockHeight, height); y++) {
                    for (let x = startX; x < Math.min(startX + blockWidth, width); x++) {
                        const i = (y * width + x) * 4;
                        sumR += srcData[i];
                        sumG += srcData[i + 1];
                        sumB += srcData[i + 2];
                        count++;
                    }
                }
                if (count > 0) {
                    avgColors.push({
                        r: sumR / count,
                        g: sumG / count,
                        b: sumB / count
                    });
                } else {
                     avgColors.push({ r: 0, g: 0, b: 0 }); // Should not happen if n is reasonable
                }
            }
        }

        for (let i = 0; i < srcData.length; i += 4) {
            const r = srcData[i];
            const g = srcData[i + 1];
            const b = srcData[i + 2];
            let bestDist = Infinity;
            let bestColor = avgColors[0];

            for (const avgC of avgColors) {
                const dr = r - avgC.r;
                const dg = g - avgC.g;
                const db = b - avgC.b;
                const dist = dr * dr + dg * dg + db * db;
                if (dist < bestDist) {
                    bestDist = dist;
                    bestColor = avgC;
                }
            }
            dstData[i]     = trunc(bestColor.r);
            dstData[i + 1] = trunc(bestColor.g);
            dstData[i + 2] = trunc(bestColor.b);
            dstData[i + 3] = 255;
        }
        return dstImageData;
    }

    /**
     * Adds noise by randomly swapping pixels.
     * @param {ImageData} srcImageData - Source image.
     * @param {number} n - Max displacement for swapping (radius).
     * @returns {ImageData} New image data with noise.
     */
    function noise(srcImageData, n) {
        const { width, height, data: srcData } = srcImageData;
        // Clone the source data to modify it
        const dstData = Uint8ClampedArray.from(srcData);
        const dstImageData = new ImageData(dstData, width, height);


        for (let y = 0; y < height; y++) {
            for (let x = 0; x < width; x++) {
                const x1 = x + Math.floor(Math.random() * (2 * n + 1)) - n;
                const y1 = y + Math.floor(Math.random() * (2 * n + 1)) - n;

                if (x1 >= 0 && x1 < width && y1 >= 0 && y1 < height) {
                    const idx1 = (y * width + x) * 4;
                    const idx2 = (y1 * width + x1) * 4;

                    // Swap R, G, B, A
                    for (let c = 0; c < 4; c++) {
                        const temp = dstData[idx1 + c];
                        dstData[idx1 + c] = dstData[idx2 + c];
                        dstData[idx2 + c] = temp;
                    }
                }
            }
        }
        return dstImageData;
    }

    /**
     * Helper: Checks if a point is inside a triangle.
     * Uses barycentric coordinates or area comparison. C# used area.
     */
    function isPointInTriangle(px, py, x1, y1, x2, y2, x3, y3) {
        // Using cross products to check orientation
        const d1 = (px - x2) * (y1 - y2) - (x1 - x2) * (py - y2);
        const d2 = (px - x3) * (y2 - y3) - (x2 - x3) * (py - y3);
        const d3 = (px - x1) * (y3 - y1) - (x3 - x1) * (py - y1);
        const hasNeg = (d1 < 0) || (d2 < 0) || (d3 < 0);
        const hasPos = (d1 > 0) || (d2 > 0) || (d3 > 0);
        return !(hasNeg && hasPos);
    }


    /**
     * Mosaic effect.
     * @param {ImageData} srcImageData - Source image.
     * @param {number} n - Tile size parameter (C# used 8-64).
     * @returns {ImageData} New mosaic image data.
     */
    function mosaic(srcImageData, n) {
        const { width, height, data: srcData } = srcImageData;
        const dstImageData = new ImageData(width, height); // Start transparent black
        for(let i=0; i < dstImageData.data.length; i+=4) { dstImageData.data[i+3] = 0; }


        const numTilesY = Math.floor(height / n) + 1;
        const numTilesX = Math.floor(width / n) + 1;
        const tileHeight = height / (numTilesY -1);
        const tileWidth = width / (numTilesX -1);

        const gridPoints = []; // Array of {x, y}

        // Initialize grid points
        for (let r = 0; r < numTilesY; r++) {
            for (let c = 0; c < numTilesX; c++) {
                gridPoints.push({
                    x: Math.min(width, c * tileWidth),
                    y: Math.min(height, r * tileHeight)
                });
            }
        }

        // Perturb interior grid points
        const perturbation = n * 0.4; // C# used n*2/5
        for (let r = 1; r < numTilesY - 1; r++) {
            for (let c = 1; c < numTilesX - 1; c++) {
                const idx = r * numTilesX + c;
                gridPoints[idx].x += (Math.random() * perturbation) - (perturbation / 2);
                gridPoints[idx].y += (Math.random() * perturbation) - (perturbation / 2);
                gridPoints[idx].x = Math.max(0, Math.min(width -1, gridPoints[idx].x));
                gridPoints[idx].y = Math.max(0, Math.min(height -1, gridPoints[idx].y));
            }
        }

        // Process each quadrilateral
        for (let r = 0; r < numTilesY - 1; r++) {
            for (let c = 0; c < numTilesX - 1; c++) {
                const p1 = gridPoints[r * numTilesX + c];         // Top-left
                const p2 = gridPoints[r * numTilesX + (c + 1)];   // Top-right
                const p3 = gridPoints[(r + 1) * numTilesX + c];   // Bottom-left
                const p4 = gridPoints[(r + 1) * numTilesX + (c + 1)]; // Bottom-right

                // Bounding box of the quadrilateral
                const minX = Math.floor(Math.min(p1.x, p2.x, p3.x, p4.x));
                const maxX = Math.ceil(Math.max(p1.x, p2.x, p3.x, p4.x));
                const minY = Math.floor(Math.min(p1.y, p2.y, p3.y, p4.y));
                const maxY = Math.ceil(Math.max(p1.y, p2.y, p3.y, p4.y));

                // Calculate average color within this bounding box from source
                let sumR = 0, sumG = 0, sumB = 0, count = 0;
                for (let y = minY; y < maxY; y++) {
                    for (let x = minX; x < maxX; x++) {
                         // Check if pixel is roughly within the quad for averaging
                        if (isPointInTriangle(x, y, p1.x, p1.y, p2.x, p2.y, p4.x, p4.y) ||
                            isPointInTriangle(x, y, p1.x, p1.y, p3.x, p3.y, p4.x, p4.y)) {
                            const pix = getPixel(srcImageData, x, y);
                            if (pix) {
                                sumR += pix.r; sumG += pix.g; sumB += pix.b; count++;
                            }
                        }
                    }
                }
                const avgColor = (count > 0) ?
                    { r: trunc(sumR / count), g: trunc(sumG / count), b: trunc(sumB / count), a: 255 } :
                    { r: 0, g: 0, b: 0, a: 255 };

                // Fill pixels in the destination that fall within the quad
                for (let y = minY; y < maxY; y++) {
                    for (let x = minX; x < maxX; x++) {
                        if (isPointInTriangle(x, y, p1.x, p1.y, p2.x, p2.y, p4.x, p4.y) ||
                            isPointInTriangle(x, y, p1.x, p1.y, p3.x, p3.y, p4.x, p4.y)) {
                            setPixel(dstImageData.data, width, x, y, avgColor.r, avgColor.g, avgColor.b, avgColor.a);
                        }
                    }
                }
                // Draw black lines for tile borders
                const lineColor = {r:0, g:0, b:0, a:255};
                drawLineOnImageData(dstImageData, p1.x, p1.y, p2.x, p2.y, lineColor);
                drawLineOnImageData(dstImageData, p2.x, p2.y, p4.x, p4.y, lineColor);
                drawLineOnImageData(dstImageData, p4.x, p4.y, p3.x, p3.y, lineColor);
                drawLineOnImageData(dstImageData, p3.x, p3.y, p1.x, p1.y, lineColor);
            }
        }
        return dstImageData;
    }


    // Expose public functions
    return {
        reverse,
        grayscale,
        brightness,
        globalThreshold,
        localThreshold,
        edgeDetect,
        blur,
        quantizeUniform,
        pixelate, // chunk in C#
        rotateClockwise,
        flipHorizontal,
        flipVertical,
        darken,
        lighten,
        emboss,
        sketch,
        paint,
        distance,
        quantizeLocal,
        noise,
        mosaic
        // Add other ported effects here
    };

})();

// Example of how you might use it (not part of effects.js, but for testing/integration)
/*
const myCanvas = document.getElementById('myCanvas');
const ctx = myCanvas.getContext('2d');
const originalImageData = ctx.getImageData(0, 0, myCanvas.width, myCanvas.height);

// Apply grayscale
const grayscaleParams = { pctR: 30, pctG: 59, pctB: 11 };
const grayscaledImageData = ImageEffects.grayscale(originalImageData, grayscaleParams.pctR, grayscaleParams.pctG, grayscaleParams.pctB);
ctx.putImageData(grayscaledImageData, 0, 0);

// Apply blur
const blurredImageData = ImageEffects.blur(grayscaledImageData, 2); // blur radius 2
ctx.putImageData(blurredImageData, 0, 0);
*/
