package com.toyomatic;

public  class Rect {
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
