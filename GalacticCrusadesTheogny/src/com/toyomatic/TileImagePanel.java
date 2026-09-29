package com.toyomatic;

import theogny.Greece;

import javax.imageio.ImageIO;
import javax.swing.*;
import java.awt.*;
import java.awt.image.BufferedImage;
import java.io.File;
import java.io.IOException;
import java.util.logging.Level;
import java.util.logging.Logger;

class TileImagePanel extends JPanel implements Scrollable {
        static Logger log = Logger.getLogger(TileImagePanel.class.getName());

        public boolean getScrollableTracksViewportHeight() {
            return false;
        }

        public boolean getScrollableTracksViewportWidth() {
            return false;
        }

        public Dimension getPreferredScrollableViewportSize() {
            return new Dimension(640, 480);
        }

        public int getScrollableBlockIncrement(Rectangle visibleRect, int orientation, int direction) {
            return orientation == SwingConstants.VERTICAL ? Greece.K_VSIZE : Greece.K_HSIZE;
        }

        public int getScrollableUnitIncrement(Rectangle visibleRect, int orientation, int direction) {
            return Greece.K_SSIZE;
        }

        BufferedImage images[] = {
                TileLoader.loadMaskedImage("water", Color.WHITE),
                TileLoader.loadMaskedImage("grass", Color.WHITE),
                TileLoader.loadMaskedImage("trees", Color.WHITE),
                TileLoader.loadMaskedImage("mountains", Color.WHITE),
                TileLoader.loadMaskedImage("city", Color.WHITE)
        };

        BufferedImage img;

        public TileImagePanel(int x, int y) {
            super();
            this.setSize(x, y);
            this.setPreferredSize(new Dimension(x, y));
            //this.setAutoscrolls(true);
            img = new BufferedImage(x, y, BufferedImage.TYPE_INT_RGB);
            Graphics2D g2d = img.createGraphics();
            this.blat(img.getGraphics());

            try {
            ImageIO.write(img, "PNG", new File("TheogonyMap.png"));
            } catch( IOException ioe )
            {
                log.log(Level.SEVERE, "",ioe);
            }
        }

         int city = 0;
          int order = 0;

        void chokABlock(  Graphics g, int x, int y) {
            BufferedImage image;
            int offset;
            Rect bounds = new Rect();
            final int index = ((y * Greece.K_WIDTH) + x);
                  final int id = index+1;

            /* if it is odd, then offset down >> 1 */
            bounds.top = 0;
            bounds.left = 0;
            bounds.bottom = Greece.K_VSIZE + 1;
            bounds.right = Greece.K_HSIZE + 1;
            //OffsetRect(&bounds, HOFFSET, VOFFSET);
            offset = (x & 1) == 1 ? 0 : Greece.K_SSIZE;
            bounds.offsetRect(x * (Greece.K_HSIZE - Greece.K_SSIZE), (y * Greece.K_VSIZE) + offset);

            int type = Greece.map[index];
            switch (type) {
                case Greece.K_INVALID:
                    image = null;
                    break;
                case Greece.K_WATER:
                    image = images[0];
                    break;
                case Greece.K_PLAIN:
                    image = images[1];
                    break;
                case Greece.K_TREE:
                    image = images[2];
                    break;
                case Greece.K_MOUNTAIN:
                    image = images[3];
                    break;
                default:
                    image = images[4];
                    System.out.println("CITY["+(city++)+"]="+id+","+Greece.terrains[type]);
                    type = Greece.K_CITY;
                    break;
            }
            if (image != null)  {
                Polygon p = new Polygon();
            p.addPoint(0, 16);
            p.addPoint(16, 0);
            p.addPoint(32, 0);
            p.addPoint(48, 16);
            p.addPoint(32, 32);
            p.addPoint(16, 32);
            p.addPoint(0, 16);
            p.translate(bounds.left, bounds.top);

            // adjust for iso height, width
            bounds.left = bounds.right - image.getWidth();
            bounds.top = bounds.bottom - image.getHeight();
            //
                System.out.println("RECT["+id+"]=("+bounds.left+","+bounds.top+"),("+bounds.right+","+bounds.bottom+")"); // bounding rect
                System.out.println("TYPE["+id+"]="+type); // terrain type
                System.out.println("ORDER["+id+"]="+(order++));   // drawing order

                g.drawImage(image, bounds.left, bounds.top, null);
                
// this big of code draws the poly - I guess I was going to use a pt in poly test
            //g.setColor(Color.WHITE);
           // g.drawPolygon(p);
            //    System.out.println("POLY["+id+"]="+polyDump(p));
         
            }

        }

         String polyDump(Polygon p )
         {
             StringBuffer sb = new StringBuffer();
             for( int i = 0; i < p.npoints; i++ )
             {
                 if( i > 0 ) sb.append(",");
              sb.append("(");
                 sb.append( Integer.toString(p.xpoints[i]));
                 sb.append(",");
                 sb.append( Integer.toString(p.ypoints[i]));
                 sb.append(")");
             }
             return sb.toString();
         }

        void blat(Graphics g) {
            int x, y;
            for (y = 0; y < Greece.K_HEIGHT; y++) {
                for (x = 1; x < Greece.K_WIDTH; x += 2) {
                     this.chokABlock(  g, x, y);
                }
                for (x = 0; x < Greece.K_WIDTH; x += 2) {
                     this.chokABlock( g, x, y);
                }
            }
        }

        protected void paintComponent(Graphics g) {
            super.paintComponent(g);
            //g.drawImage(image, x, y, null);
            g.drawImage(img, 0, 0, null);
        }

}