/**
 * bswgif.js - A library to encode and decode GIFs.
 * Adapted from a Java GIF encoding/decoding library.
 */

const BSWGIF = (() => {
    'use strict';

    // --- Helper Functions ---
    function writeWord(array, offset, value) {
        array[offset] = value & 0xFF;
        array[offset + 1] = (value >> 8) & 0xFF;
    }

    function readWord(dataView, offset) {
        return dataView.getUint16(offset, true); // true for little-endian
    }

    function readString(dataView, offset, length) {
        let str = "";
        for (let i = 0; i < length; i++) {
            str += String.fromCharCode(dataView.getUint8(offset + i));
        }
        return str;
    }

    // --- LZW Encoder ---
    class LZWEncoder {
        constructor(width, height, indexedPixels, colorDepth) {
            this.width = width;
            this.height = height;
            this.indexedPixels = indexedPixels; // Array of color indices
            this.colorDepth = colorDepth; // Number of bits per pixel (initial code size)

            this.MAXBITS = 12;
            this.HSIZE = 5003; // 80% occupancy

            this.htab = new Int32Array(this.HSIZE);
            this.codetab = new Int32Array(this.HSIZE);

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

    // --- GIF Encoder Function (Static GIF) ---
    function encodeGIF(imageData, paletteHex, transparentColorIndex = -1, delayTime = 0) {
        const width = imageData.width;
        const height = imageData.height;
        const canvasPixels = imageData.data;
        let outputStream = [];

        const paletteRGB = [];
        let paletteNumColors = paletteHex.length;

        if (paletteNumColors === 0 || paletteNumColors > 256) {
            // console.warn("Palette has " + paletteNumColors + " colors. GIF supports 1-256. Adjusting or using default.");
            if (paletteNumColors > 256) paletteHex = paletteHex.slice(0, 256);
            else if (paletteNumColors === 0) paletteHex = ["#000000", "#FFFFFF"]; // Default to B&W if empty
            paletteNumColors = paletteHex.length;
        }
         if (paletteNumColors === 0) { // Should not happen with the above fallback
            // console.error("Cannot create GIF with an empty palette after adjustments.");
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
        while ((1 << colorDepth) < paletteRGB.length) colorDepth++;
        const actualTableSize = 1 << colorDepth;

        const indexedPixels = new Uint8Array(width * height);
        for (let i = 0, p = 0; i < canvasPixels.length; i += 4, p++) {
            const r = canvasPixels[i], g = canvasPixels[i + 1], b = canvasPixels[i + 2], a = canvasPixels[i + 3];
            let bestMatchIndex = 0;
            if (a < 128 && transparentColorIndex !== -1 && transparentColorIndex < paletteRGB.length) {
                bestMatchIndex = transparentColorIndex;
            } else {
                let minDistance = Infinity;
                for (let j = 0; j < paletteRGB.length; j++) {
                     if (j === transparentColorIndex && a >=128 && transparentColorIndex !== -1) continue;
                    const dr = r - paletteRGB[j].r, dg = g - paletteRGB[j].g, db = b - paletteRGB[j].b;
                    const distance = dr * dr + dg * dg + db * db;
                    if (distance < minDistance) { minDistance = distance; bestMatchIndex = j; }
                }
            }
            indexedPixels[p] = bestMatchIndex;
        }

        outputStream.push(0x47, 0x49, 0x46, 0x38, 0x39, 0x61); 
        writeWord(outputStream, outputStream.length, width);
        writeWord(outputStream, outputStream.length, height);
        const packedFields = 0x80 | ((colorDepth - 1) << 4) | (colorDepth - 1);
        outputStream.push(packedFields);
        outputStream.push(transparentColorIndex !== -1 && transparentColorIndex < actualTableSize ? transparentColorIndex : 0);
        outputStream.push(0x00);

        for (let i = 0; i < actualTableSize; i++) {
            if (i < paletteRGB.length) outputStream.push(paletteRGB[i].r, paletteRGB[i].g, paletteRGB[i].b);
            else outputStream.push(0, 0, 0); 
        }

        if ((transparentColorIndex !== -1 && transparentColorIndex < actualTableSize) || delayTime > 0) {
            outputStream.push(0x21, 0xF9, 0x04); 
            let gcePackedFields = (1 << 2); 
            if (transparentColorIndex !== -1 && transparentColorIndex < actualTableSize) gcePackedFields |= 0x01; 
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

        const lzwEncoderInstance = new LZWEncoder(width, height, indexedPixels, colorDepth);
        lzwEncoderInstance.encode(outputStream);
        
        outputStream.push(0x3B); 
        return new Uint8Array(outputStream);
    }
    
    // --- LZW Decompressor ---
    class LZWDecoder {
        constructor(minCodeSize) {
            this.minCodeSize = minCodeSize;
            this.clearCode = 1 << this.minCodeSize;
            this.eofCode = this.clearCode + 1;
            
            this.prefix = new Int32Array(4096); 
            this.suffix = new Uint8Array(4096);
            this.pixelStack = new Uint8Array(4097); 
            this.top = 0;
            
            this.accum = 0;
            this.shift = 0;
            
            this.dataPtr = 0;
            this.dataSubBlock = null;
            this.subBlockSize = 0;

            this.initTable(); // Initialize table on construction
        }

        initTable() {
            this.runningCode = this.eofCode + 1;
            this.runningBits = this.minCodeSize + 1;
            this.maxCode = 1 << this.runningBits;
            this.oldCode = -1; // Special value for first code after clear
            this.finChar = 0;

            for (let i = 0; i < this.clearCode; i++) {
                this.prefix[i] = -1; 
                this.suffix[i] = i;
            }
        }
        
        getCode(dataBlockReader) {
            while (this.shift < this.runningBits) {
                if (this.subBlockSize === 0) {
                    this.subBlockSize = dataBlockReader.readByte(); 
                    if (this.subBlockSize === 0) return this.eofCode; 
                    this.dataSubBlock = dataBlockReader.readBytes(this.subBlockSize);
                    this.dataPtr = 0;
                }
                if (this.dataPtr >= this.subBlockSize) { 
                     this.subBlockSize = 0; 
                     continue;
                }
                this.accum += this.dataSubBlock[this.dataPtr++] << this.shift;
                this.shift += 8;
                if(this.dataPtr === this.subBlockSize) this.subBlockSize = 0; 
            }
            let code = this.accum & ((1 << this.runningBits) - 1);
            this.accum >>= this.runningBits;
            this.shift -= this.runningBits;

            if (code > this.runningCode && code !== this.clearCode && code !== this.eofCode) {
                // This condition might indicate an error or an unexpected code.
                // For robustness, one might treat it as EOF or throw an error.
                // console.warn("LZW Warning: Code out of range: " + code + ", runningCode: " + this.runningCode);
                // return this.eofCode; // Or handle as an error
            }
            return code;
        }


        decompress(pixelData, dataBlockReader) {
            this.initTable(); // Ensure table is fresh for each frame
            let outCount = 0;
            let code;

            // eslint-disable-next-line no-constant-condition
            while ((code = this.getCode(dataBlockReader)) !== this.eofCode) {
                if (code === this.clearCode) {
                    this.initTable();
                    // Read the very next code after a clear code. This code is the first actual pixel value.
                    code = this.getCode(dataBlockReader);
                    if (code === this.eofCode) break; 
                    // This first code after clear is itself a single character, so output it directly.
                    pixelData[outCount++] = code;
                    this.oldCode = code;
                    this.finChar = code;
                    continue;
                }

                const inCode = code; // Save the input code

                if (code >= this.runningCode) { // KwKwK case: code is not in table yet
                    if (this.top >= this.pixelStack.length) throw new Error("LZW Decompression: Stack overflow (KwKwK).");
                    this.pixelStack[this.top++] = this.finChar; // Output previous string's first char
                    code = this.oldCode; // The string is previous_string + previous_string's_first_char
                }

                while (code >= this.clearCode) { // If code is a string (prefix exists)
                     if (this.top >= this.pixelStack.length) throw new Error("LZW Decompression: Stack overflow (prefix walk).");
                    this.pixelStack[this.top++] = this.suffix[code];
                    code = this.prefix[code];
                     if (code === -1) break; // Reached end of prefix chain
                }
                 if (this.top >= this.pixelStack.length) throw new Error("LZW Decompression: Stack overflow (final char).");
                this.finChar = code; // The last code in the chain is the first char of the string
                this.pixelStack[this.top++] = this.finChar;

                // Add new entry to string table
                // Condition: oldCode must not be the clearCode (which has no string to prefix)
                // and runningCode must be within table limits (4096)
                if (this.oldCode !== -1 && this.runningCode < 4096) {
                    this.prefix[this.runningCode] = this.oldCode;
                    this.suffix[this.runningCode] = this.finChar;
                    this.runningCode++;
                    if ((this.runningCode & this.maxCode) === 0 && this.runningCode < 4096) {
                        this.runningBits++;
                        this.maxCode = 1 << this.runningBits;
                    }
                }
                this.oldCode = inCode; // Current input code becomes oldCode for next iteration

                // Output pixels from stack
                while (this.top > 0) {
                    if (outCount >= pixelData.length) {
                        // This can happen if the GIF data is malformed or indicates more pixels than expected
                        // console.warn("LZW Decompression: Output buffer full, but more pixels in stack. GIF might be truncated or malformed.");
                        return outCount; // Return pixels written so far
                    }
                    pixelData[outCount++] = this.pixelStack[--this.top];
                }
            }
            return outCount;
        }
    }
    
    // --- GIF Decoder ---
    function decodeGIF(arrayBuffer) {
        const dataView = new DataView(arrayBuffer);
        let offset = 0;

        const gif = {
            header: {},
            lsd: {}, 
            globalColorTable: null,
            frames: [],
            loopCount: 0, 
            comments: [],
            applicationExtensions: []
        };

        const dataBlockReader = {
            _offset: 0, _dataView: null,
            init: function(dv, startOffset) { this._dataView = dv; this._offset = startOffset; },
            readByte: function() {
                if (this._offset < this._dataView.byteLength) return this._dataView.getUint8(this._offset++);
                throw new Error("GIF decode: Unexpected end of stream while reading byte.");
            },
            readBytes: function(len) {
                if (this._offset + len <= this._dataView.byteLength) {
                    const bytes = new Uint8Array(this._dataView.buffer, this._offset, len);
                    this._offset += len; return bytes;
                }
                throw new Error(`GIF decode: Unexpected end of stream while reading ${len} bytes.`);
            },
            readDataSubBlocks: function() {
                const data = []; let blockSize;
                while ((blockSize = this.readByte()) !== 0) {
                    const block = this.readBytes(blockSize);
                    for(let i=0; i<block.length; i++) data.push(block[i]);
                }
                return new Uint8Array(data);
            },
            currentOffset: function() { return this._offset; },
            setDataOffset: function(newOffset) { this._offset = newOffset; }
        };
        dataBlockReader.init(dataView, 0);


        gif.header.signature = readString(dataView, offset, 3); offset += 3;
        gif.header.version = readString(dataView, offset, 3); offset += 3;
        if (gif.header.signature !== "GIF") throw new Error("Not a GIF file");

        gif.lsd.width = readWord(dataView, offset); offset += 2;
        gif.lsd.height = readWord(dataView, offset); offset += 2;
        const packedLSD = dataView.getUint8(offset++);
        gif.lsd.globalColorTableFlag = (packedLSD & 0x80) !== 0;
        gif.lsd.colorResolution = ((packedLSD & 0x70) >> 4) + 1;
        gif.lsd.sortFlag = (packedLSD & 0x08) !== 0;
        gif.lsd.globalColorTableSize = 1 << ((packedLSD & 0x07) + 1);
        gif.lsd.backgroundColorIndex = dataView.getUint8(offset++);
        gif.lsd.pixelAspectRatio = dataView.getUint8(offset++); 

        if (gif.lsd.globalColorTableFlag) {
            gif.globalColorTable = [];
            for (let i = 0; i < gif.lsd.globalColorTableSize; i++) {
                gif.globalColorTable.push({
                    r: dataView.getUint8(offset++), g: dataView.getUint8(offset++), b: dataView.getUint8(offset++)
                });
            }
        }
        dataBlockReader.setDataOffset(offset); 

        let currentGCE = null;

        // eslint-disable-next-line no-constant-condition
        while (true) {
            let introducer;
            try {
                introducer = dataBlockReader.readByte();
            } catch (e) { // Likely end of stream if readByte throws
                // console.log("End of GIF stream suspected during introducer read.");
                break;
            }
            offset = dataBlockReader.currentOffset();

            if (introducer === 0x2C) { // Image Descriptor
                const frame = {
                    left: readWord(dataView, offset), top: readWord(dataView, offset + 2),
                    width: readWord(dataView, offset + 4), height: readWord(dataView, offset + 6),
                    localColorTableFlag: false, interlaceFlag: false, sortFlag: false, 
                    localColorTableSize: 0, localColorTable: null, lzwMinCodeSize: 0,
                    imageData: null, 
                    delay: currentGCE ? currentGCE.delayTime : 0,
                    disposalMethod: currentGCE ? currentGCE.disposalMethod : 0,
                    transparentColorIndex: currentGCE ? currentGCE.transparentColorIndex : -1,
                    transparentColorFlag: currentGCE ? currentGCE.transparentColorFlag : false,
                };
                offset += 8;
                const packedID = dataView.getUint8(offset++);
                frame.localColorTableFlag = (packedID & 0x80) !== 0;
                frame.interlaceFlag = (packedID & 0x40) !== 0;
                frame.sortFlag = (packedID & 0x20) !== 0;
                frame.localColorTableSize = 1 << ((packedID & 0x07) + 1);
                
                dataBlockReader.setDataOffset(offset); 

                if (frame.localColorTableFlag) {
                    frame.localColorTable = [];
                    for (let i = 0; i < frame.localColorTableSize; i++) {
                        frame.localColorTable.push({
                            r: dataBlockReader.readByte(), g: dataBlockReader.readByte(), b: dataBlockReader.readByte()
                        });
                    }
                }
                
                frame.lzwMinCodeSize = dataBlockReader.readByte();
                const lzwDataBlocks = dataBlockReader.readDataSubBlocks(); 

                frame.imageData = new Uint8Array(frame.width * frame.height);
                const lzwDecoder = new LZWDecoder(frame.lzwMinCodeSize);
                
                const lzwBlockReader = {
                    _offset: 0, _data: lzwDataBlocks,
                    readByte: function() { 
                        if (this._offset >= this._data.length) throw new Error("LZW block reader: Out of bounds");
                        return this._data[this._offset++]; 
                    },
                    readBytes: function(len) { 
                        if (this._offset + len > this._data.length) throw new Error("LZW block reader: Out of bounds for multi-byte read");
                        const s = this._data.slice(this._offset, this._offset + len); this._offset += len; return s; 
                    }
                };
                try {
                    lzwDecoder.decompress(frame.imageData, lzwBlockReader);
                } catch (e) {
                    console.error("Error during LZW decompression for a frame:", e);
                    // Decide how to handle: skip frame, stop parsing, etc.
                    // For now, we'll add the frame with potentially incomplete imageData.
                }
                
                gif.frames.push(frame);
                currentGCE = null; 
                offset = dataBlockReader.currentOffset(); 

            } else if (introducer === 0x21) { // Extension Block
                const extensionLabel = dataBlockReader.readByte();
                if (extensionLabel === 0xF9) { // Graphic Control Extension
                    dataBlockReader.readByte(); // Block Size (should be 4)
                    const packedGCE = dataBlockReader.readByte();
                    currentGCE = {
                        disposalMethod: (packedGCE >> 2) & 0x07,
                        userInputFlag: (packedGCE & 0x02) !== 0,
                        transparentColorFlag: (packedGCE & 0x01) !== 0,
                        delayTime: readWord(dataView, dataBlockReader.currentOffset()),
                        transparentColorIndex: -1 
                    };
                    dataBlockReader._offset += 2; 
                    const transIndex = dataBlockReader.readByte();
                    if (currentGCE.transparentColorFlag) {
                        currentGCE.transparentColorIndex = transIndex;
                    }
                    dataBlockReader.readByte(); // Block terminator (0x00)
                    offset = dataBlockReader.currentOffset();

                } else if (extensionLabel === 0xFF) { // Application Extension
                    dataBlockReader.readByte(); // Block Size (should be 11 for Netscape)
                    const appId = readString(dataView, dataBlockReader.currentOffset(), 8);
                    dataBlockReader._offset += 8;
                    const appAuthCode = readString(dataView, dataBlockReader.currentOffset(), 3);
                    dataBlockReader._offset += 3;
                    
                    const appData = dataBlockReader.readDataSubBlocks();
                    gif.applicationExtensions.push({appId, appAuthCode, appData});

                    if (appId === "NETSCAPE" && appAuthCode === "2.0") {
                        if (appData.length >= 3 && appData[0] === 0x01) { 
                           gif.loopCount = (appData[2] << 8) | appData[1]; 
                        }
                    }
                    offset = dataBlockReader.currentOffset();
                } else if (extensionLabel === 0xFE) { // Comment Extension
                    const commentData = dataBlockReader.readDataSubBlocks();
                    try {
                        gif.comments.push(new TextDecoder("utf-8", { fatal: false }).decode(commentData));
                    } catch (e) { // Fallback if TextDecoder fails (e.g. invalid UTF-8)
                        let fallbackComment = "";
                        for(let k=0; k < commentData.length; k++) fallbackComment += String.fromCharCode(commentData[k]);
                        gif.comments.push(fallbackComment + " (raw)");
                    }
                    offset = dataBlockReader.currentOffset();
                } else if (extensionLabel === 0x01) { // Plain Text Extension
                    dataBlockReader.readDataSubBlocks(); 
                    offset = dataBlockReader.currentOffset();
                } else { 
                    // console.warn("Unknown GIF extension label: 0x" + extensionLabel.toString(16));
                    dataBlockReader.readDataSubBlocks(); 
                    offset = dataBlockReader.currentOffset();
                }
            } else if (introducer === 0x3B) { // Trailer
                break; 
            } else if (introducer === undefined) { // Likely proper end of stream
                // console.log("End of GIF stream reached.");
                break;
            }
            else {
                throw new Error("Invalid GIF block introducer: 0x" + introducer.toString(16) + " at offset " + (dataBlockReader.currentOffset()-1));
            }
        }
        return gif;
    }


    return {
        encodeGIF: encodeGIF,
        // encodeAnimatedGIF: encodeAnimatedGIF, // Placeholder for full animated GIF encoding
        decodeGIF: decodeGIF
    };

})();
