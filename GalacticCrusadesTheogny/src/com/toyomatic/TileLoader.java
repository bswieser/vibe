package com.toyomatic;

import theogny.Greece;

import javax.imageio.ImageIO;
import javax.swing.*;
import java.awt.image.BufferedImage;
import java.awt.*;
import java.io.File;

import java.io.IOException;
import java.util.logging.*;


/**
 * Created by IntelliJ IDEA.
 * User: Bernie Wieser
 * Date: 23-Jun-2009
 * Time: 11:10:11 PM
 * To change this template use File | Settings | File Templates.
 */
public class TileLoader {
    static Logger log = Logger.getLogger(TileLoader.class.getName());

    public void loadAndDisplayImage(JFrame frame) {
        //BufferedImage loadImg = loadMaskedImage("theogny/water", Color.WHITE);
        frame.setSize(new java.awt.Dimension(640, 480));
        TileImagePanel panel = new TileImagePanel (Greece.K_PXWIDTH, Greece.K_PXHEIGHT);
        JScrollPane jsp = new JScrollPane(panel, JScrollPane.VERTICAL_SCROLLBAR_ALWAYS, JScrollPane.HORIZONTAL_SCROLLBAR_ALWAYS);

        frame.getContentPane().add(jsp);
        frame.setVisible(true);


    }

    public static void main(String[] args) {
        TileLoader ia = new TileLoader();
        JFrame frame = new JFrame("Theogny");
        ia.loadAndDisplayImage(frame);
    }


    public static BufferedImage loadImage(String ref) {
        BufferedImage bimg = null;
        try {

            bimg = ImageIO.read(new File(ref));
        } catch (Exception e) {
            e.printStackTrace();
        }
        return bimg;
    }

    public static BufferedImage makeColorTransparent(String ref, Color color) {
        BufferedImage image = loadImage(ref);
        BufferedImage dimg = new BufferedImage(image.getWidth(), image.getHeight(), BufferedImage.TYPE_INT_ARGB);
        Graphics2D g = dimg.createGraphics();
        g.setComposite(AlphaComposite.Src);
        g.drawImage(image, null, 0, 0);
        g.dispose();
        for (int i = 0; i < dimg.getHeight(); i++) {
            for (int j = 0; j < dimg.getWidth(); j++) {
                if (dimg.getRGB(j, i) == color.getRGB()) {
                    dimg.setRGB(j, i, 0); // 0x8F1C1C this number is not relevant if alpha = 0

                }
            }
        }
        return dimg;
    }

    public static BufferedImage loadMaskedImage(String ref, Color color) {
        BufferedImage imageColor = loadImage("theogny/" + ref + "-c.gif"); // bsw 2016-04-24
        BufferedImage imageMask = loadImage("theogny/" + ref + "-m.gif");
        BufferedImage dimg = new BufferedImage(imageColor.getWidth(), imageColor.getHeight(), BufferedImage.TYPE_INT_ARGB);
        Graphics2D g = dimg.createGraphics();
        g.setComposite(AlphaComposite.Src);
        g.drawImage(imageColor, null, 0, 0);
        g.dispose();
        for (int i = 0; i < dimg.getHeight(); i++) {
            for (int j = 0; j < dimg.getWidth(); j++) {
                if (imageMask.getRGB(j, i) == color.getRGB()) {
                    dimg.setRGB(j, i, 0);
                }
            }
        }
        return dimg;
    }

}
