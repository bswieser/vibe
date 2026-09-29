// effects.js

// Array to hold all image effect definitions
const imageEffects = [
    {
        name: "Sobel Edge Trace", // Display name for the effect
        id: "sobelEffect",       // Unique ID for the button and related elements
        apply: function(ctx, selection) {
            // Applies a Sobel edge detection filter to the specified selection on the canvas.
            // ctx: The 2D rendering context of the logical canvas.
            // selection: An object { x, y, width, height } defining the area to process.

            const targetX = selection.x;
            const targetY = selection.y;
            const processWidth = selection.width;
            const processHeight = selection.height;

            if (processWidth <= 0 || processHeight <= 0) return; // Nothing to process

            const imageData = ctx.getImageData(targetX, targetY, processWidth, processHeight);
            const data = imageData.data;
            const outputData = new Uint8ClampedArray(data.length); // Create a new array for output

            // Sobel kernels for edge detection
            const Gx = [ [-1, 0, 1], [-2, 0, 2], [-1, 0, 1] ];
            const Gy = [ [-1, -2, -1], [0, 0, 0], [1, 2, 1] ];

            for (let y = 0; y < processHeight; y++) {
                for (let x = 0; x < processWidth; x++) {
                    let sumX = 0; 
                    let sumY = 0;
                    const currentPixelIndex = (y * processWidth + x) * 4;

                    // Skip border pixels for simplicity to avoid out-of-bounds access during kernel application
                    if (x === 0 || x === processWidth - 1 || y === 0 || y === processHeight - 1) {
                        outputData[currentPixelIndex] = data[currentPixelIndex];         // R
                        outputData[currentPixelIndex+1] = data[currentPixelIndex+1]; // G
                        outputData[currentPixelIndex+2] = data[currentPixelIndex+2]; // B
                        outputData[currentPixelIndex+3] = data[currentPixelIndex+3]; // A
                        continue;
                    }

                    // Apply Sobel operator using the kernels
                    for (let ky = -1; ky <= 1; ky++) {
                        for (let kx = -1; kx <= 1; kx++) {
                            const pixelIndex = ((y + ky) * processWidth + (x + kx)) * 4;
                            // Convert to grayscale for edge detection (luminance method)
                            const gray = data[pixelIndex] * 0.299 + data[pixelIndex+1] * 0.587 + data[pixelIndex+2] * 0.114;
                            sumX += gray * Gx[ky + 1][kx + 1];
                            sumY += gray * Gy[ky + 1][kx + 1];
                        }
                    }
                    
                    const magnitude = Math.sqrt(sumX * sumX + sumY * sumY); // Calculate gradient magnitude
                    const edgeValue = magnitude > 128 ? 0 : 255; // Threshold to determine edge (black or white)
                    
                    outputData[currentPixelIndex] = edgeValue;     // R
                    outputData[currentPixelIndex+1] = edgeValue; // G
                    outputData[currentPixelIndex+2] = edgeValue; // B
                    outputData[currentPixelIndex+3] = 255;       // Alpha (fully opaque)
                }
            }
            const outputImageData = new ImageData(outputData, processWidth, processHeight);
            ctx.putImageData(outputImageData, targetX, targetY); // Put processed data back onto the canvas
        },
        params: [] // No parameters for Sobel effect
    },
    {
        name: "Grayscale",
        id: "grayscaleEffect",
        apply: function(ctx, selection) {
            // Converts the selected area of the canvas to grayscale.
            const imageData = ctx.getImageData(selection.x, selection.y, selection.width, selection.height);
            const data = imageData.data;
            for (let i = 0; i < data.length; i += 4) {
                const avg = (data[i] + data[i + 1] + data[i + 2]) / 3; // Simple averaging for grayscale
                data[i] = avg;     // Red
                data[i + 1] = avg; // Green
                data[i + 2] = avg; // Blue
            }
            ctx.putImageData(imageData, selection.x, selection.y);
        },
        params: []
    },
    {
        name: "Invert Colors",
        id: "invertEffect",
        apply: function(ctx, selection) {
            // Inverts the colors in the selected area of the canvas.
            const imageData = ctx.getImageData(selection.x, selection.y, selection.width, selection.height);
            const data = imageData.data;
            for (let i = 0; i < data.length; i += 4) {
                data[i] = 255 - data[i];     // Red
                data[i + 1] = 255 - data[i + 1]; // Green
                data[i + 2] = 255 - data[i + 2]; // Blue
                // Alpha (data[i+3]) remains unchanged
            }
            ctx.putImageData(imageData, selection.x, selection.y);
        },
        params: []
    },
    {
        name: "Brightness",
        id: "brightnessEffect",
        apply: function(ctx, selection, amount) {
            // Adjusts the brightness of the selected area.
            // amount: A value from -255 to 255.
            const imageData = ctx.getImageData(selection.x, selection.y, selection.width, selection.height);
            const data = imageData.data;
            for (let i = 0; i < data.length; i += 4) {
                data[i] = Math.max(0, Math.min(255, data[i] + amount));         // Red
                data[i + 1] = Math.max(0, Math.min(255, data[i + 1] + amount)); // Green
                data[i + 2] = Math.max(0, Math.min(255, data[i + 2] + amount)); // Blue
            }
            ctx.putImageData(imageData, selection.x, selection.y);
        },
        params: [ // Parameters for the brightness effect
            { name: "Amount", id: "brightnessAmount", type: "range", min: -150, max: 150, value: 0, step: 1 }
        ]
    },
    {
        name: "Contrast",
        id: "contrastEffect",
        apply: function(ctx, selection, amount) {
            // Adjusts the contrast of the selected area.
            // amount: A value typically from -100 to 100.
            // Formula: factor = (259 * (contrast + 255)) / (255 * (259 - contrast)); color = factor * (color - 128) + 128;
            const factor = (259 * (amount + 255)) / (255 * (259 - amount));
            const imageData = ctx.getImageData(selection.x, selection.y, selection.width, selection.height);
            const data = imageData.data;
            for (let i = 0; i < data.length; i += 4) {
                data[i] = Math.max(0, Math.min(255, factor * (data[i] - 128) + 128));
                data[i + 1] = Math.max(0, Math.min(255, factor * (data[i + 1] - 128) + 128));
                data[i + 2] = Math.max(0, Math.min(255, factor * (data[i + 2] - 128) + 128));
            }
            ctx.putImageData(imageData, selection.x, selection.y);
        },
        params: [
            { name: "Level", id: "contrastLevel", type: "range", min: -100, max: 100, value: 0, step: 1 }
        ]
    },
    {
        name: "Sepia",
        id: "sepiaEffect",
        apply: function(ctx, selection) {
            // Applies a sepia tone to the selected area.
            const imageData = ctx.getImageData(selection.x, selection.y, selection.width, selection.height);
            const data = imageData.data;
            for (let i = 0; i < data.length; i += 4) {
                const r = data[i];
                const g = data[i+1];
                const b = data[i+2];
                data[i] = Math.min(255, (r * 0.393) + (g * 0.769) + (b * 0.189));
                data[i+1] = Math.min(255, (r * 0.349) + (g * 0.686) + (b * 0.168));
                data[i+2] = Math.min(255, (r * 0.272) + (g * 0.534) + (b * 0.131));
            }
            ctx.putImageData(imageData, selection.x, selection.y);
        },
        params: []
    }
    // Add more effects here as needed
];
