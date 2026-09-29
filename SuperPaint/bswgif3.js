/**
 * bswgif.js - A library to encode GIFs, including support for transparency.
 * Adapted from a Java GIF encoding library.
 */

const BSWGIF = (() => {
    'use strict';

    // Helper to write a 16-bit little-endian word to a byte array
    function writeWord(array, offset, value) {
        array[offset] = value & 0xFF;
        array[offset + 1] = (value >> 8) & 0xFF;
    }

    // Helper to write a string to a byte array
    function writeString(array, offset, str) {
        for (let i = 0; i < str.length; i++) {
            array[offset + i] = str.charCodeAt(i);
        }
    }

    /**
     * LZW Compressor
     * Adapted from the Java GIFCompress.java
     */
    class LZWEncoder {
        constructor(width, height, indexedPixels, colorDepth) {
            this.width = width;
            this.height = height;
            this.indexedPixels = indexedPixels; // Array of color indices
            this.colorDepth = colorDepth; // Number of bits per pixel (initial code size)

            this.MAXBITS = 12;
            this.HSIZE = 5003; // 80% occupancy

            this.htab = new Int32Array(this.HSIZE);
            this.codetab = new Int32Array(this.HSIZE); // Corrected: Was Int33Array in previous thought, should be Int32Array

            this.cur_accum = 0;
            this.cur_bits = 0;
            this.accum = new Uint8Array(256);
            this.accumCount = 0;

            this.EOF = -1;
            this.pixelIdx = 0;

            // Static masks for LZW
            this.masks = [0x0000, 0x0001, 0x0003, 0x0007, 0x000F,
                          0x001F, 0x003F, 0x007F, 0x00FF,
                          0x01FF, 0x03FF, 0x07FF, 0x0FFF,
                          0x1FFF, 0x3FFF, 0x7FFF, 0xFFFF];
            
            this.maxmaxcode = 1 << this.MAXBITS; // Pre-calculate maxmaxcode
        }

        // Gets the next pixel from the indexedPixels array
        getNextPixel() {
            if (this.pixelIdx >= this.indexedPixels.length) {
                return this.EOF;
            }
            return this.indexedPixels[this.pixelIdx++] & 0xFF;
        }

        // Add a character to the output stream to be written to the file.
        char_out(c, outs) {
            this.accum[this.accumCount++] = c;
            if (this.accumCount >= 254) { // Max block size is 255, data starts after count byte
                this.flush_char(outs);
            }
        }

        // Flush the packet to the stream, and reset the accumulator
        flush_char(outs) {
            if (this.accumCount > 0) {
                outs.push(this.accumCount); // Write block size
                for (let i = 0; i < this.accumCount; i++) {
                    outs.push(this.accum[i]);
                }
                this.accumCount = 0;
            }
        }

        // Clear out the hash table
        cl_hash(hsize) {
            for (let i = 0; i < hsize; ++i) {
                this.htab[i] = -1; // Fill with -1 to denote empty slots
            }
        }

        // Reset code table
        cl_block(outs) {
            this.cl_hash(this.HSIZE);
            this.free_ent = this.ClearCode + 2;
            this.clear_flg = true;
            this.output(this.ClearCode, outs);
        }

        // Output the given code.
        output(code, outs) {
            this.cur_accum &= this.masks[this.cur_bits];

            if (this.cur_bits > 0) {
                this.cur_accum |= (code << this.cur_bits);
            } else {
                this.cur_accum = code;
            }

            this.cur_bits += this.n_bits;

            while (this.cur_bits >= 8) {
                this.char_out(this.cur_accum & 0xff, outs);
                this.cur_accum >>= 8;
                this.cur_bits -= 8;
            }

            if (this.free_ent > this.maxcode || this.clear_flg) {
                if (this.clear_flg) {
                    this.maxcode = this.MAXCODE(this.n_bits = this.g_init_bits);
                    this.clear_flg = false;
                } else {
                    ++this.n_bits;
                    if (this.n_bits === this.MAXBITS) {
                        this.maxcode = this.maxmaxcode;
                    } else {
                        this.maxcode = this.MAXCODE(this.n_bits);
                    }
                }
            }

            if (code === this.EOFCode) {
                while (this.cur_bits > 0) {
                    this.char_out(this.cur_accum & 0xff, outs);
                    this.cur_accum >>= 8;
                    this.cur_bits -= 8;
                }
                this.flush_char(outs);
            }
        }

        MAXCODE(n_bits_val) {
            return (1 << n_bits_val) - 1;
        }


        compress(init_bits, outs) {
            let fcode;
            let i /* = 0 */;
            let c;
            let ent;
            let disp;
            let hsize_reg;
            let hshift;

            this.g_init_bits = init_bits;
            this.clear_flg = false;
            this.n_bits = this.g_init_bits;
            this.maxcode = this.MAXCODE(this.n_bits);

            this.ClearCode = 1 << (init_bits - 1);
            this.EOFCode = this.ClearCode + 1;
            this.free_ent = this.ClearCode + 2;

            this.accumCount = 0; 

            ent = this.getNextPixel();

            hshift = 0;
            for (fcode = this.HSIZE; fcode < 65536; fcode *= 2) {
                ++hshift;
            }
            hshift = 8 - hshift; 

            hsize_reg = this.HSIZE;
            this.cl_hash(hsize_reg); 

            this.output(this.ClearCode, outs);

            outer_loop:
            while ((c = this.getNextPixel()) !== this.EOF) {
                fcode = (c << this.MAXBITS) + ent;
                i = (c << hshift) ^ ent; 

                if (this.htab[i] === fcode) {
                    ent = this.codetab[i];
                    continue;
                } else if (this.htab[i] >= 0) { 
                    disp = hsize_reg - i; 
                    if (i === 0) {
                        disp = 1;
                    }
                    do {
                        if ((i -= disp) < 0) {
                            i += hsize_reg;
                        }

                        if (this.htab[i] === fcode) {
                            ent = this.codetab[i];
                            continue outer_loop;
                        }
                    } while (this.htab[i] >= 0);
                }
                this.output(ent, outs);
                ent = c;
                if (this.free_ent < this.maxmaxcode) { 
                    this.codetab[i] = this.free_ent++; 
                    this.htab[i] = fcode;
                } else {
                    this.cl_block(outs);
                }
            }
            this.output(ent, outs);
            this.output(this.EOFCode, outs);
        }

        encode(outs) {
            outs.push(this.colorDepth); // LZW Minimum Code Size

            this.cur_accum = 0;
            this.cur_bits = 0;
            this.pixelIdx = 0; 

            this.compress(this.colorDepth + 1, outs); // init_bits = colorDepth + 1 for GIF
            outs.push(0); // Write block terminator for image data
        }
    }


    /**
     * Main GIF Encoder Function
     * @param {object} imageData - Canvas ImageData object {width, height, data}
     * @param {string[]} paletteHex - Array of hex color strings (e.g., ['#FF0000', '#00FF00'])
     * @param {number} transparentColorIndex - Index in paletteHex for transparent color, or -1 if none
     * @param {number} delayTime - Delay time in 1/100ths of a second (for animations, 0 for static)
     * @returns {Uint8Array | null} - Byte array representing the GIF file, or null on error
     */
    function encodeGIF(imageData, paletteHex, transparentColorIndex = -1, delayTime = 0) {
        const width = imageData.width;
        const height = imageData.height;
        const canvasPixels = imageData.data; 

        let outputStream = []; 

        const paletteRGB = []; 
        let paletteNumColors = paletteHex.length;

        if (paletteNumColors === 0 || paletteNumColors > 256) {
            console.warn("Palette has " + paletteNumColors + " colors. GIF supports 1-256. Adjusting or using default.");
            if (paletteNumColors > 256) {
                 paletteHex = paletteHex.slice(0, 256);
            } else if (paletteNumColors === 0) {
                 // Default 2-color (black & white) palette if empty
                paletteHex = ["#000000", "#FFFFFF"];
            }
            paletteNumColors = paletteHex.length;
        }
         if (paletteNumColors === 0) { 
            console.error("Cannot create GIF with an empty palette after adjustments.");
            return null;
        }


        for (const hex of paletteHex) {
            paletteRGB.push({
                r: parseInt(hex.substring(1, 3), 16),
                g: parseInt(hex.substring(3, 5), 16),
                b: parseInt(hex.substring(5, 7), 16)
            });
        }

        let colorDepth = 1;
        while ((1 << colorDepth) < paletteRGB.length) {
            colorDepth++;
        }
        const actualTableSize = 1 << colorDepth; 

        const indexedPixels = new Uint8Array(width * height);
        for (let i = 0, p = 0; i < canvasPixels.length; i += 4, p++) {
            const r = canvasPixels[i];
            const g = canvasPixels[i + 1];
            const b = canvasPixels[i + 2];
            const a = canvasPixels[i + 3];

            let bestMatchIndex = 0;
            if (a < 128 && transparentColorIndex !== -1 && transparentColorIndex < paletteRGB.length) {
                 bestMatchIndex = transparentColorIndex;
            } else {
                let minDistance = Infinity;
                for (let j = 0; j < paletteRGB.length; j++) {
                    if (j === transparentColorIndex && a >= 128) { // Opaque pixel should not map to transparent index
                        continue;
                    }
                    const dr = r - paletteRGB[j].r;
                    const dg = g - paletteRGB[j].g;
                    const db = b - paletteRGB[j].b;
                    const distance = dr * dr + dg * dg + db * db;
                    if (distance < minDistance) {
                        minDistance = distance;
                        bestMatchIndex = j;
                    }
                }
            }
            indexedPixels[p] = bestMatchIndex;
        }

        outputStream.push(0x47, 0x49, 0x46, 0x38, 0x39, 0x61); // GIF89a

        writeWord(outputStream, outputStream.length, width);       
        writeWord(outputStream, outputStream.length, height);      

        const packedFieldsLSD = 0x80 | 
                             ((colorDepth - 1) << 4) | 
                             (colorDepth - 1); 
        outputStream.push(packedFieldsLSD);
        outputStream.push(transparentColorIndex !== -1 && transparentColorIndex < actualTableSize ? transparentColorIndex : 0); 
        outputStream.push(0x00); 


        for (let i = 0; i < actualTableSize; i++) {
            if (i < paletteRGB.length) {
                outputStream.push(paletteRGB[i].r);
                outputStream.push(paletteRGB[i].g);
                outputStream.push(paletteRGB[i].b);
            } else {
                outputStream.push(0, 0, 0);
            }
        }

        if (transparentColorIndex !== -1 || delayTime > 0) {
            outputStream.push(0x21); 
            outputStream.push(0xF9); 
            outputStream.push(0x04); 

            let gcePackedFields = (1 << 2); // Disposal Method 1: Do not dispose
            if (transparentColorIndex !== -1 && transparentColorIndex < actualTableSize) {
                gcePackedFields |= 0x01; 
            }
            outputStream.push(gcePackedFields);

            writeWord(outputStream, outputStream.length, delayTime); 
            outputStream.push(transparentColorIndex !== -1 && transparentColorIndex < actualTableSize ? transparentColorIndex : 0); 
            outputStream.push(0x00); 
        }

        outputStream.push(0x2C); 
        writeWord(outputStream, outputStream.length, 0);    
        writeWord(outputStream, outputStream.length, 0);    
        writeWord(outputStream, outputStream.length, width);  
        writeWord(outputStream, outputStream.length, height); 
        outputStream.push(0x00); 

        // Ensure LZWEncoder's codetab is properly initialized as Int32Array
        const lzwEncoderInstance = new LZWEncoder(width, height, indexedPixels, colorDepth);
        lzwEncoderInstance.codetab = new Int32Array(lzwEncoderInstance.HSIZE); // Explicitly ensure it's Int32Array
        lzwEncoderInstance.encode(outputStream); 

        outputStream.push(0x3B); 

        return new Uint8Array(outputStream);
    }

    return {
        encodeGIF: encodeGIF
    };

})();
