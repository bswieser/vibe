// effects.js

// Helper object to encapsulate the core image processing functions
// (largely from the user's uploaded effects.js)
const ImageEffectsHelper = (function() {
    function trunc(value) {
        return Math.min(255, Math.max(0, Math.floor(value)));
    }
    function trunc2(value) {
        if (value < 0) return 0;
        return Math.min(255, Math.floor(value));
    }
    function getPixel(imageData, x, y) {
        if (x < 0 || x >= imageData.width || y < 0 || y >= imageData.height) {
            return null;
        }
        const i = (y * imageData.width + x) * 4;
        return { r: imageData.data[i], g: imageData.data[i + 1], b: imageData.data[i + 2], a: imageData.data[i + 3] };
    }
    function getPixelWithBorder(imageData, x, y) {
        if (x < 0 || x >= imageData.width || y < 0 || y >= imageData.height) {
            return { r: 0, g: 0, b: 0, a: 255 };
        }
        const i = (y * imageData.width + x) * 4;
        return { r: imageData.data[i], g: imageData.data[i + 1], b: imageData.data[i + 2], a: imageData.data[i + 3] };
    }
    function setPixel(dataArray, width, x, y, r, g, b, a = 255) {
        if (x < 0 || x >= width || y < 0 || y >= (dataArray.length / 4 / width) ) return;
        const i = (y * width + x) * 4;
        dataArray[i] = trunc(r);
        dataArray[i + 1] = trunc(g);
        dataArray[i + 2] = trunc(b);
        dataArray[i + 3] = trunc(a);
    }
    function getMetrics(imageData) {
        const data = imageData.data;
        const len = data.length;
        let Rmin = 255, Rmax = 0, Gmin = 255, Gmax = 0, Bmin = 255, Bmax = 0;
        for (let i = 0; i < len; i += 4) {
            const r = data[i], g = data[i + 1], b = data[i + 2];
            if (r < Rmin) Rmin = r; if (r > Rmax) Rmax = r;
            if (g < Gmin) Gmin = g; if (g > Gmax) Gmax = g;
            if (b < Bmin) Bmin = b; if (b > Bmax) Bmax = b;
        }
        return { Rmin, Rmax, Gmin, Gmax, Bmin, Bmax };
    }
    function drawLineOnImageData(imgData, x1, y1, x2, y2, color) {
        x1 = Math.floor(x1); y1 = Math.floor(y1); x2 = Math.floor(x2); y2 = Math.floor(y2);
        const dx = Math.abs(x2 - x1), dy = Math.abs(y2 - y1);
        const sx = (x1 < x2) ? 1 : -1, sy = (y1 < y2) ? 1 : -1;
        let err = dx - dy;
        while (true) {
            setPixel(imgData.data, imgData.width, x1, y1, color.r, color.g, color.b, color.a);
            if ((x1 === x2) && (y1 === y2)) break;
            const e2 = 2 * err;
            if (e2 > -dy) { err -= dy; x1 += sx; }
            if (e2 < dx) { err += dx; y1 += sy; }
        }
    }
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
     function isPointInTriangle(px, py, x1, y1, x2, y2, x3, y3) {
        const d1 = (px - x2) * (y1 - y2) - (x1 - x2) * (py - y2);
        const d2 = (px - x3) * (y2 - y3) - (x2 - x3) * (py - y3);
        const d3 = (px - x1) * (y3 - y1) - (x3 - x1) * (py - y1);
        const hasNeg = (d1 < 0) || (d2 < 0) || (d3 < 0);
        const hasPos = (d1 > 0) || (d2 > 0) || (d3 > 0);
        return !(hasNeg && hasPos);
    }

    return {
        reverse: function(srcImageData) {
            const { width, height, data: srcData } = srcImageData;
            const dstImageData = new ImageData(width, height);
            const dstData = dstImageData.data;
            const len = srcData.length;
            const metrics = getMetrics(srcImageData);
            for (let i = 0; i < len; i += 4) {
                dstData[i]     = trunc(metrics.Rmax - srcData[i]     + metrics.Rmin);
                dstData[i + 1] = trunc(metrics.Gmax - srcData[i + 1] + metrics.Gmin);
                dstData[i + 2] = trunc(metrics.Bmax - srcData[i + 2] + metrics.Bmin);
                dstData[i + 3] = srcData[i + 3];
            }
            return dstImageData;
        },
        grayscale: function(srcImageData, pctR, pctG, pctB) {
            const { width, height, data: srcData } = srcImageData;
            const dstImageData = new ImageData(width, height);
            const dstData = dstImageData.data;
            const len = srcData.length;
            const rFactor = pctR / 100, gFactor = pctG / 100, bFactor = pctB / 100;
            for (let i = 0; i < len; i += 4) {
                const gray = trunc((srcData[i] * rFactor) + (srcData[i + 1] * gFactor) + (srcData[i + 2] * bFactor));
                dstData[i] = gray; dstData[i + 1] = gray; dstData[i + 2] = gray;
                dstData[i + 3] = srcData[i + 3];
            }
            return dstImageData;
        },
        brightness: function(srcImageData, bR, bG, bB) {
            const { width, height, data: srcData } = srcImageData;
            const dstImageData = new ImageData(width, height);
            const dstData = dstImageData.data;
            const len = srcData.length;
            const rFactor = bR / 50, gFactor = bG / 50, bFactor = bB / 50; // 50 is no change
            for (let i = 0; i < len; i += 4) {
                dstData[i]     = trunc(srcData[i]     * rFactor);
                dstData[i + 1] = trunc(srcData[i + 1] * gFactor);
                dstData[i + 2] = trunc(srcData[i + 2] * bFactor);
                dstData[i + 3] = srcData[i + 3];
            }
            return dstImageData;
        },
        globalThreshold: function(srcImageData, tR, tG, tB) {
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
                dstData[i + 3] = srcData[i + 3];
            }
            return dstImageData;
        },
        localThreshold: function(srcImageData, tR, tG, tB, m) {
            const { width, height, data: srcData } = srcImageData;
            const dstImageData = new ImageData(width, height);
            const dstData = dstImageData.data;
            const kR = 1.0 + (tR / 100), kG = 1.0 + (tG / 100), kB = 1.0 + (tB / 100);
            for (let y = 0; y < height; y++) {
                for (let x = 0; x < width; x++) {
                    let sumR = 0, sumG = 0, sumB = 0, count = 0;
                    for (let dy = -m; dy <= m; dy++) {
                        for (let dx = -m; dx <= m; dx++) {
                            const p = getPixel(srcImageData, x + dx, y + dy);
                            if (p) { sumR += p.r; sumG += p.g; sumB += p.b; count++; }
                        }
                    }
                    const avgR = count > 0 ? sumR / count : 0;
                    const avgG = count > 0 ? sumG / count : 0;
                    const avgB = count > 0 ? sumB / count : 0;
                    const cpi = (y * width + x) * 4; // current pixel index
                    dstData[cpi]     = srcData[cpi]     >= (avgR * kR) ? 255 : 0;
                    dstData[cpi + 1] = srcData[cpi + 1] >= (avgG * kG) ? 255 : 0;
                    dstData[cpi + 2] = srcData[cpi + 2] >= (avgB * kB) ? 255 : 0;
                    dstData[cpi + 3] = srcData[cpi + 3];
                }
            }
            return dstImageData;
        },
        edgeDetect: function(srcImageData, kV) {
            const { width, height } = srcImageData;
            const dstWidth = width - 2, dstHeight = height - 2;
            if (dstWidth <= 0 || dstHeight <= 0) return new ImageData(1,1);
            const dstImageData = new ImageData(dstWidth, dstHeight);
            const dstData = dstImageData.data;
            for (let y = 0; y < dstHeight; y++) {
                for (let x = 0; x < dstWidth; x++) {
                    const srcX = x + 1, srcY = y + 1;
                    let d1r = 0, d2r = 0, d1g = 0, d2g = 0, d1b = 0, d2b = 0;
                    d1r = -getPixelWithBorder(srcImageData,srcX-1,srcY-1).r -kV*getPixelWithBorder(srcImageData,srcX,srcY-1).r -getPixelWithBorder(srcImageData,srcX+1,srcY-1).r +getPixelWithBorder(srcImageData,srcX-1,srcY+1).r +kV*getPixelWithBorder(srcImageData,srcX,srcY+1).r +getPixelWithBorder(srcImageData,srcX+1,srcY+1).r;
                    d2r = -getPixelWithBorder(srcImageData,srcX-1,srcY-1).r -kV*getPixelWithBorder(srcImageData,srcX-1,srcY).r -getPixelWithBorder(srcImageData,srcX-1,srcY+1).r +getPixelWithBorder(srcImageData,srcX+1,srcY-1).r +kV*getPixelWithBorder(srcImageData,srcX+1,srcY).r +getPixelWithBorder(srcImageData,srcX+1,srcY+1).r;
                    d1g = -getPixelWithBorder(srcImageData,srcX-1,srcY-1).g -kV*getPixelWithBorder(srcImageData,srcX,srcY-1).g -getPixelWithBorder(srcImageData,srcX+1,srcY-1).g +getPixelWithBorder(srcImageData,srcX-1,srcY+1).g +kV*getPixelWithBorder(srcImageData,srcX,srcY+1).g +getPixelWithBorder(srcImageData,srcX+1,srcY+1).g;
                    d2g = -getPixelWithBorder(srcImageData,srcX-1,srcY-1).g -kV*getPixelWithBorder(srcImageData,srcX-1,srcY).g -getPixelWithBorder(srcImageData,srcX-1,srcY+1).g +getPixelWithBorder(srcImageData,srcX+1,srcY-1).g +kV*getPixelWithBorder(srcImageData,srcX+1,srcY).g +getPixelWithBorder(srcImageData,srcX+1,srcY+1).g;
                    d1b = -getPixelWithBorder(srcImageData,srcX-1,srcY-1).b -kV*getPixelWithBorder(srcImageData,srcX,srcY-1).b -getPixelWithBorder(srcImageData,srcX+1,srcY-1).b +getPixelWithBorder(srcImageData,srcX-1,srcY+1).b +kV*getPixelWithBorder(srcImageData,srcX,srcY+1).b +getPixelWithBorder(srcImageData,srcX+1,srcY+1).b;
                    d2b = -getPixelWithBorder(srcImageData,srcX-1,srcY-1).b -kV*getPixelWithBorder(srcImageData,srcX-1,srcY).b -getPixelWithBorder(srcImageData,srcX-1,srcY+1).b +getPixelWithBorder(srcImageData,srcX+1,srcY-1).b +kV*getPixelWithBorder(srcImageData,srcX+1,srcY).b +getPixelWithBorder(srcImageData,srcX+1,srcY+1).b;
                    const dstIdx = (y * dstWidth + x) * 4;
                    dstData[dstIdx]=trunc(Math.abs(d1r)+Math.abs(d2r)); dstData[dstIdx+1]=trunc(Math.abs(d1g)+Math.abs(d2g)); dstData[dstIdx+2]=trunc(Math.abs(d1b)+Math.abs(d2b));
                    dstData[dstIdx+3] = getPixel(srcImageData, srcX, srcY)?.a || 255; // Preserve alpha of center pixel
                }
            }
            return dstImageData;
        },
        blur: function(srcImageData, m) {
            const { width, height, data: srcData } = srcImageData;
            const dstImageData = new ImageData(width, height);
            const dstData = dstImageData.data;
            for (let y = 0; y < height; y++) {
                for (let x = 0; x < width; x++) {
                    let sumR = 0, sumG = 0, sumB = 0, sumA = 0, count = 0;
                    for (let dy = -m; dy <= m; dy++) {
                        for (let dx = -m; dx <= m; dx++) {
                            const p = getPixel(srcImageData, x + dx, y + dy);
                            if (p) { sumR+=p.r; sumG+=p.g; sumB+=p.b; sumA+=p.a; count++; }
                        }
                    }
                    const i = (y * width + x) * 4;
                    dstData[i]=count>0?trunc(sumR/count):0; dstData[i+1]=count>0?trunc(sumG/count):0; dstData[i+2]=count>0?trunc(sumB/count):0; dstData[i+3]=count>0?trunc(sumA/count):255;
                }
            }
            return dstImageData;
        },
        quantizeUniform: function(srcImageData, n) {
            const { width, height, data: srcData } = srcImageData;
            const dstImageData = new ImageData(width, height);
            const dstData = dstImageData.data;
            const len = srcData.length;
            if (n <= 0) n = 1; const binSize = 256 / n; const midBin = binSize / 2;
            for (let i = 0; i < len; i += 4) {
                for (let c = 0; c < 3; c++) {
                    const val = srcData[i + c];
                    dstData[i + c] = trunc(Math.floor(val / binSize) * binSize + ((val % binSize) < midBin ? 0 : binSize));
                }
                dstData[i + 3] = srcData[i + 3];
            }
            return dstImageData;
        },
        pixelate: function(srcImageData, n) {
            const { width, height, data: srcData } = srcImageData;
            const dstImageData = new ImageData(width, height);
            const dstData = dstImageData.data;
            if (n <= 0) n = 1;
            for (let y = 0; y < height; y += n) {
                for (let x = 0; x < width; x += n) {
                    let sumR = 0, sumG = 0, sumB = 0, sumA = 0, count = 0;
                    for (let dy = 0; dy < n; dy++) {
                        for (let dx = 0; dx < n; dx++) {
                            const p = getPixel(srcImageData, x + dx, y + dy);
                            if (p) { sumR+=p.r; sumG+=p.g; sumB+=p.b; sumA+=p.a; count++; }
                        }
                    }
                    const avgR=count>0?trunc(sumR/count):0, avgG=count>0?trunc(sumG/count):0, avgB=count>0?trunc(sumB/count):0, avgA=count>0?trunc(sumA/count):255;
                    for (let dy = 0; dy < n; dy++) {
                        for (let dx = 0; dx < n; dx++) {
                            if (x + dx < width && y + dy < height) {
                                setPixel(dstData, width, x + dx, y + dy, avgR, avgG, avgB, avgA);
                            }
                        }
                    }
                }
            }
            return dstImageData;
        },
        rotateClockwise: function(srcImageData) {
            const { width: srcWidth, height: srcHeight, data: srcData } = srcImageData;
            const dstWidth = srcHeight, dstHeight = srcWidth;
            const dstImageData = new ImageData(dstWidth, dstHeight);
            const dstData = dstImageData.data;
            for (let y = 0; y < srcHeight; y++) {
                for (let x = 0; x < srcWidth; x++) {
                    const srcIdx = (y * srcWidth + x) * 4;
                    const dstX = srcHeight - 1 - y, dstY = x;
                    const dstIdx = (dstY * dstWidth + dstX) * 4;
                    dstData[dstIdx]=srcData[srcIdx]; dstData[dstIdx+1]=srcData[srcIdx+1]; dstData[dstIdx+2]=srcData[srcIdx+2]; dstData[dstIdx+3]=srcData[srcIdx+3];
                }
            }
            return dstImageData;
        },
        flipHorizontal: function(srcImageData) {
            const { width, height, data: srcData } = srcImageData;
            const dstImageData = new ImageData(width, height);
            const dstData = dstImageData.data;
            for (let y = 0; y < height; y++) {
                for (let x = 0; x < width; x++) {
                    const srcIdx=(y*width+x)*4, dstX=width-1-x, dstIdx=(y*width+dstX)*4;
                    dstData[dstIdx]=srcData[srcIdx]; dstData[dstIdx+1]=srcData[srcIdx+1]; dstData[dstIdx+2]=srcData[srcIdx+2]; dstData[dstIdx+3]=srcData[srcIdx+3];
                }
            }
            return dstImageData;
        },
        flipVertical: function(srcImageData) {
            const { width, height, data: srcData } = srcImageData;
            const dstImageData = new ImageData(width, height);
            const dstData = dstImageData.data;
            for (let y = 0; y < height; y++) {
                for (let x = 0; x < width; x++) {
                    const srcIdx=(y*width+x)*4, dstY=height-1-y, dstIdx=(dstY*width+x)*4;
                    dstData[dstIdx]=srcData[srcIdx]; dstData[dstIdx+1]=srcData[srcIdx+1]; dstData[dstIdx+2]=srcData[srcIdx+2]; dstData[dstIdx+3]=srcData[srcIdx+3];
                }
            }
            return dstImageData;
        },
        darken: function(srcImageData, n) {
            if (n <= 0) n = 1;
            const edgeImageData = this.edgeDetect(srcImageData, n); // Assuming n is also kV for edgeDetect
            const { width, height } = srcImageData;
            const dstWidth = edgeImageData.width, dstHeight = edgeImageData.height;
            if (dstWidth <= 0 || dstHeight <= 0) return new ImageData(1,1);
            const dstImageData = new ImageData(dstWidth, dstHeight);
            const dstData = dstImageData.data;
            for (let y = 0; y < dstHeight; y++) {
                for (let x = 0; x < dstWidth; x++) {
                    const op = getPixel(srcImageData, x + 1, y + 1), ep = getPixel(edgeImageData, x, y);
                    if (op && ep) {
                        const i=(y*dstWidth+x)*4;
                        dstData[i]=trunc2(op.r-(ep.r/n)); dstData[i+1]=trunc2(op.g-(ep.g/n)); dstData[i+2]=trunc2(op.b-(ep.b/n)); dstData[i+3]=op.a;
                    }
                }
            }
            return dstImageData;
        },
        lighten: function(srcImageData, n) {
            if (n <= 0) n = 1;
            const edgeImageData = this.edgeDetect(srcImageData, n);
            const { width, height } = srcImageData;
            const dstWidth = edgeImageData.width, dstHeight = edgeImageData.height;
             if (dstWidth <= 0 || dstHeight <= 0) return new ImageData(1,1);
            const dstImageData = new ImageData(dstWidth, dstHeight);
            const dstData = dstImageData.data;
            for (let y = 0; y < dstHeight; y++) {
                for (let x = 0; x < dstWidth; x++) {
                    const op=getPixel(srcImageData,x+1,y+1), ep=getPixel(edgeImageData,x,y);
                    if (op && ep) {
                        const i=(y*dstWidth+x)*4;
                        dstData[i]=trunc(op.r+(ep.r/n)); dstData[i+1]=trunc(op.g+(ep.g/n)); dstData[i+2]=trunc(op.b+(ep.b/n)); dstData[i+3]=op.a;
                    }
                }
            }
            return dstImageData;
        },
        emboss: function(srcImageData, baseR_ui, baseG_ui, baseB_ui, direction) {
            const { width, height } = srcImageData;
            const dstImageData = new ImageData(width, height);
            const dstData = dstImageData.data;
            const baseR=trunc(baseR_ui*2.55), baseG=trunc(baseG_ui*2.55), baseB=trunc(baseB_ui*2.55);
            let dx=0, dy=0;
            switch(direction){case 1:dx=-1;dy=-1;break; case 2:dx=0;dy=-1;break; case 3:dx=1;dy=-1;break; case 4:dx=1;dy=0;break; case 5:dx=1;dy=1;break; case 6:dx=0;dy=1;break; case 7:dx=-1;dy=1;break; case 8:dx=-1;dy=0;break; default:dx=-1;dy=-1;}
            for(let y=0;y<height;y++){for(let x=0;x<width;x++){
                const p1=getPixelWithBorder(srcImageData,x,y), p2=getPixelWithBorder(srcImageData,x+dx,y+dy);
                let diff=p1.r-p2.r; if(Math.abs(p1.g-p2.g)>Math.abs(diff))diff=p1.g-p2.g; if(Math.abs(p1.b-p2.b)>Math.abs(diff))diff=p1.b-p2.b;
                const i=(y*width+x)*4;
                dstData[i]=trunc2(baseR+diff); dstData[i+1]=trunc2(baseG+diff); dstData[i+2]=trunc2(baseB+diff); dstData[i+3]=p1.a;
            }}
            return dstImageData;
        },
        sketch: function(srcImageData, method, densityFactor) {
            const { width, height } = srcImageData;
            const dstImageData = new ImageData(width, height);
            for(let i=0; i<dstImageData.data.length; i+=4) { dstImageData.data[i+3] = 0; } // Transparent base
            const lineLength = 32;
            const numLines = Math.floor((width * height) / (densityFactor > 0 ? densityFactor : 16));
            for (let i = 0; i < numLines; i++) {
                let x1=Math.random()*width, y1=Math.random()*height, x2, y2;
                if(method===1){const a=Math.random()*30*(Math.PI/180); x2=x1+Math.cos(a)*lineLength; y2=y1+Math.sin(a)*lineLength;}
                else if(method===2){x2=x1+(Math.random()*lineLength)+1; y2=y1+(Math.random()*lineLength)+1;}
                else{if(i%2===0){x2=x1+(Math.random()*lineLength)+1;y2=y1;}else{x2=x1;y2=y1+(Math.random()*lineLength)+1;}}
                x2=Math.min(width-1,Math.max(0,x2)); y2=Math.min(height-1,Math.max(0,y2));
                let sr=0,sg=0,sb=0,sa=0,c=0; const st=Math.max(Math.abs(x2-x1),Math.abs(y2-y1));
                if(st>0){for(let j=0;j<=st;j++){const t=j/st,cx=Math.floor(x1+t*(x2-x1)),cy=Math.floor(y1+t*(y2-y1)),p=getPixel(srcImageData,cx,cy); if(p){sr+=p.r;sg+=p.g;sb+=p.b;sa+=p.a;c++;}}}
                else{const p=getPixel(srcImageData,Math.floor(x1),Math.floor(y1)); if(p){sr=p.r;sg=p.g;sb=p.b;sa=p.a;c=1;}}
                if(c>0){const ac={r:trunc(sr/c),g:trunc(sg/c),b:trunc(sb/c),a:trunc(sa/c)}; drawLineOnImageData(dstImageData,x1,y1,x2,y2,ac);}
            }
            return dstImageData;
        },
        paint: function(srcImageData, densityFactor) {
            const { width, height } = srcImageData;
            const dstImageData = new ImageData(width, height);
            for(let i=0; i<dstImageData.data.length; i+=4) { dstImageData.data[i+3] = 0; }
            const circleRadius = 16;
            const numCircles = Math.floor((width*height)/(densityFactor>0?densityFactor*10:160));
            for(let i=0;i<numCircles;i++){
                const cx=Math.random()*(width-circleRadius*2)+circleRadius, cy=Math.random()*(height-circleRadius*2)+circleRadius;
                let sr=0,sg=0,sb=0,sa=0,c=0;
                for(let y=Math.floor(cy-circleRadius/2);y<Math.floor(cy+circleRadius/2);y++){
                    for(let x=Math.floor(cx-circleRadius/2);x<Math.floor(cx+circleRadius/2);x++){
                        const p=getPixel(srcImageData,x,y); if(p){sr+=p.r;sg+=p.g;sb+=p.b;sa+=p.a;c++;}
                    }
                }
                if(c>0){const ac={r:trunc(sr/c),g:trunc(sg/c),b:trunc(sb/c),a:trunc(sa/c)}; drawCircleOnImageData(dstImageData,cx,cy,circleRadius,ac);}
            }
            return dstImageData;
        },
        distance: function(srcImageData) {
            const { width, height, data: srcData } = srcImageData;
            const dstImageData = new ImageData(width, height);
            const dstData = dstImageData.data; const len = srcData.length;
            for (let i = 0; i < len; i += 4) {
                const r=srcData[i],g=srcData[i+1],b=srcData[i+2],d1=r-g,d2=r-b,d3=g-b,dv=trunc(Math.sqrt(d1*d1+d2*d2+d3*d3));
                dstData[i]=dv; dstData[i+1]=dv; dstData[i+2]=dv; dstData[i+3]=srcData[i+3];
            }
            return dstImageData;
        },
        quantizeLocal: function(srcImageData, n) {
            const { width, height, data: srcData } = srcImageData;
            const dstImageData = new ImageData(width, height);
            const dstData = dstImageData.data; if(n<=0)n=1;
            const blockWidth=Math.ceil(width/n), blockHeight=Math.ceil(height/n); const avgColors=[];
            for(let by=0;by<n;by++){for(let bx=0;bx<n;bx++){
                let sr=0,sg=0,sb=0,sa=0,c=0; const sx=bx*blockWidth,sy=by*blockHeight;
                for(let y=sy;y<Math.min(sy+blockHeight,height);y++){for(let x=sx;x<Math.min(sx+blockWidth,width);x++){
                    const i=(y*width+x)*4; sr+=srcData[i];sg+=srcData[i+1];sb+=srcData[i+2];sa+=srcData[i+3];c++;
                }}
                avgColors.push(c>0?{r:sr/c,g:sg/c,b:sb/c,a:sa/c}:{r:0,g:0,b:0,a:255});
            }}
            for(let i=0;i<srcData.length;i+=4){
                const r=srcData[i],g=srcData[i+1],b=srcData[i+2]; let bd=Infinity,bc=avgColors[0];
                for(const ac of avgColors){const dr=r-ac.r,dg=g-ac.g,db=b-ac.b,d=dr*dr+dg*dg+db*db; if(d<bd){bd=d;bc=ac;}}
                dstData[i]=trunc(bc.r);dstData[i+1]=trunc(bc.g);dstData[i+2]=trunc(bc.b);dstData[i+3]=srcData[i+3];
            }
            return dstImageData;
        },
        noise: function(srcImageData, n) {
            const { width, height, data: srcData } = srcImageData;
            const dstData = Uint8ClampedArray.from(srcData);
            const dstImageData = new ImageData(dstData, width, height);
            for(let y=0;y<height;y++){for(let x=0;x<width;x++){
                const x1=x+Math.floor(Math.random()*(2*n+1))-n, y1=y+Math.floor(Math.random()*(2*n+1))-n;
                if(x1>=0&&x1<width&&y1>=0&&y1<height){
                    const id1=(y*width+x)*4,id2=(y1*width+x1)*4;
                    for(let c=0;c<4;c++){const t=dstData[id1+c];dstData[id1+c]=dstData[id2+c];dstData[id2+c]=t;}
                }
            }}
            return dstImageData;
        },
        mosaic: function(srcImageData, n) {
            const { width, height, data: srcData } = srcImageData;
            const dstImageData = new ImageData(width, height);
            for(let i=0; i<dstImageData.data.length; i+=4) { dstImageData.data[i+3] = 255; dstImageData.data[i]=255; dstImageData.data[i+1]=255; dstImageData.data[i+2]=255; } // Start white opaque
            if (n <= 0) n = 8;
            const numTilesY=Math.floor(height/n)+1, numTilesX=Math.floor(width/n)+1;
            const tileHeight=height/(numTilesY-1), tileWidth=width/(numTilesX-1);
            const gridPoints=[];
            for(let r=0;r<numTilesY;r++){for(let c=0;c<numTilesX;c++){gridPoints.push({x:Math.min(width-1,c*tileWidth),y:Math.min(height-1,r*tileHeight)});}}
            const p=n*0.4;
            for(let r=1;r<numTilesY-1;r++){for(let c=1;c<numTilesX-1;c++){const id=r*numTilesX+c; gridPoints[id].x+=Math.random()*p-p/2; gridPoints[id].y+=Math.random()*p-p/2; gridPoints[id].x=Math.max(0,Math.min(width-1,gridPoints[id].x)); gridPoints[id].y=Math.max(0,Math.min(height-1,gridPoints[id].y));}}
            for(let r=0;r<numTilesY-1;r++){for(let c=0;c<numTilesX-1;c++){
                const p1=gridPoints[r*numTilesX+c],p2=gridPoints[r*numTilesX+(c+1)],p3=gridPoints[(r+1)*numTilesX+c],p4=gridPoints[(r+1)*numTilesX+(c+1)];
                const minX=Math.floor(Math.min(p1.x,p2.x,p3.x,p4.x)),maxX=Math.ceil(Math.max(p1.x,p2.x,p3.x,p4.x)),minY=Math.floor(Math.min(p1.y,p2.y,p3.y,p4.y)),maxY=Math.ceil(Math.max(p1.y,p2.y,p3.y,p4.y));
                let sr=0,sg=0,sb=0,sa=0,cnt=0;
                for(let y=minY;y<maxY;y++){for(let x=minX;x<maxX;x++){
                    if(isPointInTriangle(x,y,p1.x,p1.y,p2.x,p2.y,p4.x,p4.y)||isPointInTriangle(x,y,p1.x,p1.y,p3.x,p3.y,p4.x,p4.y)){
                        const pix=getPixel(srcImageData,x,y);if(pix){sr+=pix.r;sg+=pix.g;sb+=pix.b;sa+=pix.a;cnt++;}}
                }}
                const ac=(cnt>0)?{r:trunc(sr/cnt),g:trunc(sg/cnt),b:trunc(sb/cnt),a:trunc(sa/cnt)}:{r:0,g:0,b:0,a:255};
                for(let y=minY;y<maxY;y++){for(let x=minX;x<maxX;x++){
                    if(isPointInTriangle(x,y,p1.x,p1.y,p2.x,p2.y,p4.x,p4.y)||isPointInTriangle(x,y,p1.x,p1.y,p3.x,p3.y,p4.x,p4.y)){
                        setPixel(dstImageData.data,width,x,y,ac.r,ac.g,ac.b,ac.a);}}}
                const lc={r:0,g:0,b:0,a:255};
                drawLineOnImageData(dstImageData,p1.x,p1.y,p2.x,p2.y,lc); drawLineOnImageData(dstImageData,p2.x,p2.y,p4.x,p4.y,lc);
                drawLineOnImageData(dstImageData,p4.x,p4.y,p3.x,p3.y,lc); drawLineOnImageData(dstImageData,p3.x,p3.y,p1.x,p1.y,lc);
            }}
            return dstImageData;
        }
    };
})();


// Array to hold all image effect definitions for the UI
const imageEffects = [
    {
        name: "Sobel Edge Trace",
        id: "sobelEffect",
        apply: function(ctx, selection) {
            const imageData = ctx.getImageData(selection.x, selection.y, selection.width, selection.height);
            // This specific Sobel implementation from the previous effects.js is slightly different
            // than ImageEffectsHelper.edgeDetect, especially in how it creates outputData.
            // For consistency, we'll use a refined version here.
            const data = imageData.data;
            const outputData = new Uint8ClampedArray(data.length);
            const Gx = [ [-1, 0, 1], [-2, 0, 2], [-1, 0, 1] ];
            const Gy = [ [-1, -2, -1], [0, 0, 0], [1, 2, 1] ];
            for (let y = 0; y < selection.height; y++) {
                for (let x = 0; x < selection.width; x++) {
                    let sumX = 0, sumY = 0;
                    const cpi = (y * selection.width + x) * 4; // current pixel index
                    if (x === 0 || x === selection.width - 1 || y === 0 || y === selection.height - 1) {
                        outputData[cpi]=data[cpi]; outputData[cpi+1]=data[cpi+1]; outputData[cpi+2]=data[cpi+2]; outputData[cpi+3]=data[cpi+3];
                        continue;
                    }
                    for (let ky = -1; ky <= 1; ky++) {
                        for (let kx = -1; kx <= 1; kx++) {
                            const pi = ((y + ky) * selection.width + (x + kx)) * 4; // pixel index in kernel
                            const gray = data[pi]*0.299 + data[pi+1]*0.587 + data[pi+2]*0.114;
                            sumX += gray * Gx[ky+1][kx+1];
                            sumY += gray * Gy[ky+1][kx+1];
                        }
                    }
                    const magnitude = Math.sqrt(sumX*sumX + sumY*sumY);
                    const edgeValue = magnitude > 128 ? 0 : 255;
                    outputData[cpi]=edgeValue; outputData[cpi+1]=edgeValue; outputData[cpi+2]=edgeValue; outputData[cpi+3]=255;
                }
            }
            ctx.putImageData(new ImageData(outputData, selection.width, selection.height), selection.x, selection.y);
        },
        params: []
    },
    {
        name: "Grayscale (Weighted)",
        id: "grayscaleEffectWeighted",
        apply: function(ctx, selection, rP, gP, bP) {
            const imageData = ctx.getImageData(selection.x, selection.y, selection.width, selection.height);
            const processedImageData = ImageEffectsHelper.grayscale(imageData, rP, gP, bP);
            ctx.putImageData(processedImageData, selection.x, selection.y);
        },
        params: [
            { name: "Red %", id: "grayscaleRedPct", type: "range", min: 0, max: 100, value: 29.9, step: 0.1 }, // Luma coefficients
            { name: "Green %", id: "grayscaleGreenPct", type: "range", min: 0, max: 100, value: 58.7, step: 0.1 },
            { name: "Blue %", id: "grayscaleBluePct", type: "range", min: 0, max: 100, value: 11.4, step: 0.1 }
        ]
    },
    {
        name: "Invert Colors (Simple)",
        id: "invertEffectSimple",
        apply: function(ctx, selection) {
            const imageData = ctx.getImageData(selection.x, selection.y, selection.width, selection.height);
            const data = imageData.data;
            for (let i = 0; i < data.length; i += 4) {
                data[i] = 255 - data[i]; data[i+1] = 255 - data[i+1]; data[i+2] = 255 - data[i+2];
            }
            ctx.putImageData(imageData, selection.x, selection.y);
        },
        params: []
    },
     {
        name: "Reverse (Channel Min/Max Invert)",
        id: "reverseEffect",
        apply: function(ctx, selection) {
            const imageData = ctx.getImageData(selection.x, selection.y, selection.width, selection.height);
            const processedImageData = ImageEffectsHelper.reverse(imageData);
            ctx.putImageData(processedImageData, selection.x, selection.y);
        },
        params: []
    },
    {
        name: "Brightness (RGB Factors)",
        id: "brightnessEffectRGB",
        apply: function(ctx, selection, bR, bG, bB) {
            const imageData = ctx.getImageData(selection.x, selection.y, selection.width, selection.height);
            const processedImageData = ImageEffectsHelper.brightness(imageData, bR, bG, bB);
            ctx.putImageData(processedImageData, selection.x, selection.y);
        },
        params: [
            { name: "Red (0-100, 50=none)", id: "brightnessRed", type: "range", min: 0, max: 100, value: 50, step: 1 },
            { name: "Green (0-100, 50=none)", id: "brightnessGreen", type: "range", min: 0, max: 100, value: 50, step: 1 },
            { name: "Blue (0-100, 50=none)", id: "brightnessBlue", type: "range", min: 0, max: 100, value: 50, step: 1 }
        ]
    },
    {
        name: "Contrast",
        id: "contrastEffect",
        apply: function(ctx, selection, amount) {
            const imageData = ctx.getImageData(selection.x, selection.y, selection.width, selection.height);
            const factor = (259 * (amount + 255)) / (255 * (259 - amount));
            const data = imageData.data;
            for (let i = 0; i < data.length; i += 4) {
                data[i] = ImageEffectsHelper.trunc(factor * (data[i] - 128) + 128);
                data[i+1] = ImageEffectsHelper.trunc(factor * (data[i+1] - 128) + 128);
                data[i+2] = ImageEffectsHelper.trunc(factor * (data[i+2] - 128) + 128);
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
            const imageData = ctx.getImageData(selection.x, selection.y, selection.width, selection.height);
            const data = imageData.data;
            for (let i = 0; i < data.length; i += 4) {
                const r=data[i],g=data[i+1],b=data[i+2];
                data[i] = Math.min(255,(r*0.393)+(g*0.769)+(b*0.189)); data[i+1]=Math.min(255,(r*0.349)+(g*0.686)+(b*0.168)); data[i+2]=Math.min(255,(r*0.272)+(g*0.534)+(b*0.131));
            }
            ctx.putImageData(imageData, selection.x, selection.y);
        },
        params: []
    },
    {
        name: "Global Threshold",
        id: "globalThresholdEffect",
        apply: function(ctx, selection, tR, tG, tB) {
            const imageData = ctx.getImageData(selection.x, selection.y, selection.width, selection.height);
            const processedImageData = ImageEffectsHelper.globalThreshold(imageData, tR, tG, tB);
            ctx.putImageData(processedImageData, selection.x, selection.y);
        },
        params: [
            { name: "Red Thresh. %", id: "globalThreshRed", type: "range", min: 0, max: 100, value: 50, step: 1 },
            { name: "Green Thresh. %", id: "globalThreshGreen", type: "range", min: 0, max: 100, value: 50, step: 1 },
            { name: "Blue Thresh. %", id: "globalThreshBlue", type: "range", min: 0, max: 100, value: 50, step: 1 }
        ]
    },
    {
        name: "Local Threshold",
        id: "localThresholdEffect",
        apply: function(ctx, selection, tR, tG, tB, m) {
            const imageData = ctx.getImageData(selection.x, selection.y, selection.width, selection.height);
            const processedImageData = ImageEffectsHelper.localThreshold(imageData, tR, tG, tB, m);
            ctx.putImageData(processedImageData, selection.x, selection.y);
        },
        params: [
            { name: "Red Factor %", id: "localThreshRed", type: "range", min: 0, max: 100, value: 10, step: 1 },
            { name: "Green Factor %", id: "localThreshGreen", type: "range", min: 0, max: 100, value: 10, step: 1 },
            { name: "Blue Factor %", id: "localThreshBlue", type: "range", min: 0, max: 100, value: 10, step: 1 },
            { name: "Radius (m)", id: "localThreshRadius", type: "range", min: 1, max: 10, value: 3, step: 1 }
        ]
    },
    {
        name: "Edge Detect (Sobel/Prewitt)",
        id: "edgeDetectAdvancedEffect",
        apply: function(ctx, selection, kV) {
            const imageData = ctx.getImageData(selection.x, selection.y, selection.width, selection.height);
            const processedImageData = ImageEffectsHelper.edgeDetect(imageData, kV);
             // edgeDetect might return smaller image, place it at top-left of selection
            ctx.putImageData(processedImageData, selection.x, selection.y);
        },
        params: [
            { name: "Kernel (1:Prewitt, 2:Sobel)", id: "edgeDetectKernel", type: "range", min: 1, max: 2, value: 2, step: 1 }
        ]
    },
    {
        name: "Blur (Box)",
        id: "blurBoxEffect",
        apply: function(ctx, selection, m) {
            const imageData = ctx.getImageData(selection.x, selection.y, selection.width, selection.height);
            const processedImageData = ImageEffectsHelper.blur(imageData, m);
            ctx.putImageData(processedImageData, selection.x, selection.y);
        },
        params: [
            { name: "Radius", id: "blurRadius", type: "range", min: 1, max: 10, value: 1, step: 1 }
        ]
    },
    {
        name: "Quantize Uniform",
        id: "quantizeUniformEffect",
        apply: function(ctx, selection, n) {
            const imageData = ctx.getImageData(selection.x, selection.y, selection.width, selection.height);
            const processedImageData = ImageEffectsHelper.quantizeUniform(imageData, n);
            ctx.putImageData(processedImageData, selection.x, selection.y);
        },
        params: [
            { name: "Bins per Channel", id: "quantizeBins", type: "range", min: 1, max: 16, value: 4, step: 1 }
        ]
    },
    {
        name: "Pixelate",
        id: "pixelateEffect",
        apply: function(ctx, selection, n) {
            const imageData = ctx.getImageData(selection.x, selection.y, selection.width, selection.height);
            const processedImageData = ImageEffectsHelper.pixelate(imageData, n);
            ctx.putImageData(processedImageData, selection.x, selection.y);
        },
        params: [
            { name: "Block Size", id: "pixelateBlockSize", type: "range", min: 2, max: 32, value: 8, step: 1 }
        ]
    },
    {
        name: "Rotate 90° Clockwise",
        id: "rotateClockwiseEffect",
        apply: function(canvasCtx, currentSelection, logicalCanvasRef, autoZoomFitFunc, drawViewFunc) { // Needs extra refs
            // This effect changes canvas dimensions, so it needs special handling
            const fullImageData = canvasCtx.getImageData(0, 0, logicalCanvasRef.width, logicalCanvasRef.height);
            const rotatedImageData = ImageEffectsHelper.rotateClockwise(fullImageData);
            
            logicalCanvasRef.width = rotatedImageData.width;
            logicalCanvasRef.height = rotatedImageData.height;
            // Update UI inputs for canvas size
            document.getElementById('canvasWidth').value = logicalCanvasRef.width;
            document.getElementById('canvasHeight').value = logicalCanvasRef.height;

            canvasCtx.putImageData(rotatedImageData, 0, 0);
            
            // Call functions passed from the main script to update view
            if (typeof autoZoomFitFunc === 'function') autoZoomFitFunc();
            if (typeof drawViewFunc === 'function') drawViewFunc();
            // Note: Undo stack should be managed carefully here or reset.
        },
        params: [],
        specialHandling: true // Flag for the main script to pass extra args
    },
    { name: "Flip Horizontal", id: "flipHorizontalEffect", apply: (ctx, sel) => { const img = ctx.getImageData(sel.x,sel.y,sel.width,sel.height); ctx.putImageData(ImageEffectsHelper.flipHorizontal(img), sel.x, sel.y);}, params: [] },
    { name: "Flip Vertical", id: "flipVerticalEffect", apply: (ctx, sel) => { const img = ctx.getImageData(sel.x,sel.y,sel.width,sel.height); ctx.putImageData(ImageEffectsHelper.flipVertical(img), sel.x, sel.y);}, params: [] },
    {
        name: "Darken (Edge-Based)",
        id: "darkenEdgeEffect",
        apply: function(ctx, selection, n) {
            const imageData = ctx.getImageData(selection.x, selection.y, selection.width, selection.height);
            const processedImageData = ImageEffectsHelper.darken(imageData, n);
            // darken might return smaller image, place it at top-left of selection
            ctx.putImageData(processedImageData, selection.x, selection.y);
        },
        params: [ { name: "Factor/Kernel", id: "darkenFactor", type: "range", min: 1, max: 5, value: 2, step: 1 }]
    },
    {
        name: "Lighten (Edge-Based)",
        id: "lightenEdgeEffect",
        apply: function(ctx, selection, n) {
            const imageData = ctx.getImageData(selection.x, selection.y, selection.width, selection.height);
            const processedImageData = ImageEffectsHelper.lighten(imageData, n);
            ctx.putImageData(processedImageData, selection.x, selection.y);
        },
        params: [ { name: "Factor/Kernel", id: "lightenFactor", type: "range", min: 1, max: 5, value: 2, step: 1 }]
    },
    {
        name: "Emboss",
        id: "embossEffect",
        apply: function(ctx, selection, baseR, baseG, baseB, direction) {
            const imageData = ctx.getImageData(selection.x, selection.y, selection.width, selection.height);
            const processedImageData = ImageEffectsHelper.emboss(imageData, baseR, baseG, baseB, direction);
            ctx.putImageData(processedImageData, selection.x, selection.y);
        },
        params: [
            { name: "Base Red %", id: "embossBaseR", type: "range", min: 0, max: 100, value: 50, step: 1 },
            { name: "Base Green %", id: "embossBaseG", type: "range", min: 0, max: 100, value: 50, step: 1 },
            { name: "Base Blue %", id: "embossBaseB", type: "range", min: 0, max: 100, value: 50, step: 1 },
            { name: "Direction", id: "embossDirection", type: "select", options: [
                {value: 1, text: "NW"}, {value: 2, text: "N"}, {value: 3, text: "NE"}, {value: 4, text: "E"},
                {value: 5, text: "SE"}, {value: 6, text: "S"}, {value: 7, text: "SW"}, {value: 8, text: "W"}
            ], value: 1 }
        ]
    },
    {
        name: "Sketch",
        id: "sketchEffect",
        apply: function(ctx, selection, method, density) {
            const imageData = ctx.getImageData(selection.x, selection.y, selection.width, selection.height);
            const processedImageData = ImageEffectsHelper.sketch(imageData, method, density);
            ctx.putImageData(processedImageData, selection.x, selection.y);
        },
        params: [
            { name: "Method", id: "sketchMethod", type: "select", options: [
                {value: 1, text: "Angled"}, {value: 2, text: "Random Rect"}, {value: 3, text: "Crosshatch"}
            ], value: 1 },
            { name: "Density", id: "sketchDensity", type: "range", min: 2, max: 32, value: 16, step: 1 }
        ]
    },
    {
        name: "Paint (Impressionist)",
        id: "paintEffect",
        apply: function(ctx, selection, density) {
            const imageData = ctx.getImageData(selection.x, selection.y, selection.width, selection.height);
            const processedImageData = ImageEffectsHelper.paint(imageData, density);
            ctx.putImageData(processedImageData, selection.x, selection.y);
        },
        params: [
            { name: "Density", id: "paintDensity", type: "range", min: 2, max: 32, value: 10, step: 1 }
        ]
    },
    {
        name: "Color Distance Metric",
        id: "distanceEffect",
        apply: function(ctx, selection) {
            const imageData = ctx.getImageData(selection.x, selection.y, selection.width, selection.height);
            const processedImageData = ImageEffectsHelper.distance(imageData);
            ctx.putImageData(processedImageData, selection.x, selection.y);
        },
        params: []
    },
    {
        name: "Quantize Local (Block Avg)",
        id: "quantizeLocalEffect",
        apply: function(ctx, selection, n) {
            const imageData = ctx.getImageData(selection.x, selection.y, selection.width, selection.height);
            const processedImageData = ImageEffectsHelper.quantizeLocal(imageData, n);
            ctx.putImageData(processedImageData, selection.x, selection.y);
        },
        params: [
            { name: "Blocks per Row/Col", id: "quantizeLocalBlocks", type: "range", min: 2, max: 16, value: 4, step: 1 }
        ]
    },
    {
        name: "Noise (Pixel Swap)",
        id: "noiseEffect",
        apply: function(ctx, selection, n) {
            const imageData = ctx.getImageData(selection.x, selection.y, selection.width, selection.height);
            const processedImageData = ImageEffectsHelper.noise(imageData, n);
            ctx.putImageData(processedImageData, selection.x, selection.y);
        },
        params: [
            { name: "Displacement", id: "noiseDisplacement", type: "range", min: 1, max: 10, value: 2, step: 1 }
        ]
    },
    {
        name: "Mosaic",
        id: "mosaicEffect",
        apply: function(ctx, selection, n) {
            const imageData = ctx.getImageData(selection.x, selection.y, selection.width, selection.height);
            const processedImageData = ImageEffectsHelper.mosaic(imageData, n);
            ctx.putImageData(processedImageData, selection.x, selection.y);
        },
        params: [
            { name: "Tile Size Approx.", id: "mosaicTileSize", type: "range", min: 8, max: 64, value: 16, step: 1 }
        ]
    }
];
