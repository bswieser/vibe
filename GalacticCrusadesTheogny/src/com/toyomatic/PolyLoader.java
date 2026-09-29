  package com.toyomatic;

import java.util.logging.*;

import org.w3c.dom.css.RGBColor;

import javax.swing.*;
import javax.imageio.ImageIO;

import galaxy.Galaxy;

import java.awt.image.BufferedImage;
import java.awt.*;
import java.io.File;
import java.io.IOException;

  public class PolyLoader {
    static Logger log = Logger.getLogger(PolyLoader.class.getName());
                  static final int K = 3;
    
    public void loadAndDisplayImage(JFrame frame) {
        //BufferedImage loadImg = loadMaskedImage("theogny/water", Color.WHITE);
        frame.setSize(new java.awt.Dimension(640, 480));
        JImagePanel panel = new JImagePanel((12*15*K)+(5*K), (9*20*K)+(10*K));
        JScrollPane jsp = new JScrollPane(panel, JScrollPane.VERTICAL_SCROLLBAR_ALWAYS, JScrollPane.HORIZONTAL_SCROLLBAR_ALWAYS);

        frame.getContentPane().add(jsp);
        frame.setVisible(true);
    }

    public static void main(String[] args) {
        PolyLoader ia = new PolyLoader();
        JFrame frame = new JFrame("GalacticCrusades");
        ia.loadAndDisplayImage(frame);
    }


//    public static BufferedImage loadImage(String ref) {
//        BufferedImage bimg = null;
//        try {
//            bimg = ImageIO.read(new File(ref));
//        } catch (Exception e) {
//            e.printStackTrace();
//        }
//        return bimg;
//    }

//    public static BufferedImage makeColorTransparent(String ref, Color color) {
//        BufferedImage image = loadImage(ref);
//        BufferedImage dimg = new BufferedImage(image.getWidth(), image.getHeight(), BufferedImage.TYPE_INT_ARGB);
//        Graphics2D g = dimg.createGraphics();
//        g.setComposite(AlphaComposite.Src);
//        g.drawImage(image, null, 0, 0);
//        g.dispose();
//        for (int i = 0; i < dimg.getHeight(); i++) {
//            for (int j = 0; j < dimg.getWidth(); j++) {
//                if (dimg.getRGB(j, i) == color.getRGB()) {
//                    dimg.setRGB(j, i, 0x8F1C1C);
//                }
//            }
//        }
//        return dimg;
//    }

    public class Rect {
        public int top = 0, left = 0, bottom = 0, right = 0;
//        public Rect( int top, int left, int bottom, int right )
//        {
//            this.top = top;
//            this.left = left;
//            this.bottom = bottom;
//            this.right = right;

        //        }
        public void offsetRect(int x, int y) {
            top += y;
            bottom += y;
            left += x;
            right += x;
        }
    }

    public class JImagePanel extends JPanel implements Scrollable {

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
            return K*20;
        }

        public int getScrollableUnitIncrement(Rectangle visibleRect, int orientation, int direction) {
            return K*10;
        }

         BufferedImage img;
        public JImagePanel(int x, int y) {
            super();
            this.setSize(x, y);
            this.setPreferredSize(new Dimension(x, y));
            //this.setAutoscrolls(true);
             img = new BufferedImage(x, y, BufferedImage.TYPE_INT_RGB);
            Graphics2D g2d = img.createGraphics();
            blat( img.getGraphics() );
            try {
            ImageIO.write(img, "PNG", new File("bifnekid.png"));
            } catch( IOException ioe )
            {
                log.log(Level.SEVERE, "",ioe);
            }
        }



        void blat(Graphics g) {

            for( int i = 0; i < Galaxy.map.length; i++ ) {
                int col = Galaxy.map[i][0];
                int row = Galaxy.map[i][1];
                int rgn = Galaxy.map[i][2];
                Color color;
                    switch( rgn )
                    {
                        case 1:
                            color = Color.GREEN;
                            break;
                        case 2:
                            color = Color.BLUE;
                            break;
                        case 3:
                            color = Color.CYAN;
                            break;
                        case 4:
                            color = Color.LIGHT_GRAY;
                            break;
                        case 5:
                            color = Color.YELLOW;
                            break;
                        case 6:
                            color = Color.MAGENTA;
                            break;
                        default:
                            color = Color.RED;
                            break;
                    }
            Polygon p = new Polygon();
                p.addPoint(0*K,10*K);
                p.addPoint(5*K,0*K);
                p.addPoint(15*K,0*K);
                p.addPoint(20*K,10*K);
                p.addPoint(15*K,20*K);
                p.addPoint(5*K,20*K);
                p.addPoint(0*K,10*K);
                p.translate(K*15*(col-1),K*( (20*(row-1)) + ((col&1)==0 ? 10 : 0) ));
                g.setColor( color );
                g.fillPolygon(p);

            }
        }

        protected void paintComponent(Graphics g) {
            super.paintComponent(g);
            //g.drawImage(image, x, y, null);
              g.drawImage(img,0,0,null);
        }
    }

//    public static BufferedImage loadMaskedImage(String ref, Color color) {
//        BufferedImage imageColor = loadImage("theogny/" + ref + "-c.gif");
//        BufferedImage imageMask = loadImage("theogny/" + ref + "-m.gif");
//        BufferedImage dimg = new BufferedImage(imageColor.getWidth(), imageColor.getHeight(), BufferedImage.TYPE_INT_ARGB);
//        Graphics2D g = dimg.createGraphics();
//        g.setComposite(AlphaComposite.Src);
//        g.drawImage(imageColor, null, 0, 0);
//        g.dispose();
//        for (int i = 0; i < dimg.getHeight(); i++) {
//            for (int j = 0; j < dimg.getWidth(); j++) {
//                if (imageMask.getRGB(j, i) == color.getRGB()) {
//                    dimg.setRGB(j, i, 0x8F1C1C);
//                }
//            }
//        }
//        return dimg;
//    }

}