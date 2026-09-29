
import java.io.*;

public final class GIFCompress // really LZW compress now
	{
	// cannot be single as not re-entrant (yet)
	//public static GIFCompress instance = null;
	//public static GIFCompress getInstance()
	//	{
	//	if( instance == null )
	//		instance = new GIFCompress();
	//	return instance;
	//	}
		
    // GIFCOMPR.C       - GIF Image compression routines
    //
    // Lempel-Ziv compression based on 'compress'.  GIF modifications by
    // David Rowley (mgardi@watdcsu.waterloo.edu)

    // General DEFINEs

    static final int BITS = 12;

    static final int HSIZE = 5003;		// 80% occupancy

    // GIF Image compression - modified 'compress'
    //
    // Based on: compress.c - File compression ala IEEE Computer, June 1984.
    //
    // By Authors:  Spencer W. Thomas      (decvax!harpo!utah-cs!utah-gr!thomas)
    //              Jim McKie              (decvax!mcvax!jim)
    //              Steve Davies           (decvax!vax135!petsd!peora!srd)
    //              Ken Turkowski          (decvax!decwrl!turtlevax!ken)
    //              James A. Woods         (decvax!ihnp4!ames!jaw)
    //              Joe Orost              (decvax!vax135!petsd!joe)

    int n_bits;				// number of bits/code
    int maxbits = BITS;			// user settable max # bits/code
    int maxcode;			// maximum code, given n_bits
    int maxmaxcode = 1 << BITS; // should NEVER generate this code

    static int MAXCODE( int n_bits )
	{
	return ( 1 << n_bits ) - 1;
	}

    int[] htab = new int[HSIZE];
    int[] codetab = new int[HSIZE];

    int hsize = HSIZE;		// for dynamic table sizing

    int free_ent = 0;			// first unused entry

    // block compression parameters -- after all codes are used up,
    // and compression rate changes, start over.
    boolean clear_flg = false;

    // Algorithm:  use open addressing double hashing (no chaining) on the
    // prefix code / next character combination.  We do a variant of Knuth's
    // algorithm D (vol. 3, sec. 6.4) along with G. Knott's relatively-prime
    // secondary probe.  Here, the modular division first probe is gives way
    // to a faster exclusive-or manipulation.  Also do block compression with
    // an adaptive reset, whereby the code table is cleared when the compression
    // ratio decreases, but after the table fills.  The variable-length output
    // codes are re-sized at this point, and a special CLEAR code is generated
    // for the decompressor.  Late addition:  construct the table according to
    // file size for noticeable speed improvement on small files.  Please direct
    // questions about this implementation to ames!jaw.

    int g_init_bits;

    int ClearCode;
    int EOFCode;

    // public final synchronized void compress
    
    public void compress( GIFImageBlock gis, OutputStream outs ) throws IOException
	{
	int fcode;
	int i /* = 0 */;
	int c;
	int ent;
	int disp;
	int hsize_reg;
	int hshift;

	// Set up the globals:  g_init_bits - initial number of bits
	g_init_bits = gis.getInitBits()+1; // init_bits;

	// Set up the necessary values
	clear_flg = false;
	n_bits = g_init_bits;
	maxcode = MAXCODE( n_bits );

	ClearCode = 1 << ( g_init_bits - 1 );
	EOFCode = ClearCode + 1;
	free_ent = ClearCode + 2;

	ent = gis.getNextPixel();

	hshift = 0;
	for ( fcode = hsize; fcode < 65536; fcode *= 2 )
	    ++hshift;
	hshift = 8 - hshift;			// set hash code range bound

	hsize_reg = hsize;
	cl_hash( hsize_reg );	// clear hash table

	output( ClearCode, outs );

	outer_loop:
	while ( (c = gis.getNextPixel()) != gis.EOF )
	    {
	    fcode = ( c << maxbits ) + ent;
	    i = ( c << hshift ) ^ ent;		// xor hashing

	    if ( htab[i] == fcode )
		{
		ent = codetab[i];
		continue;
		}
	    else if ( htab[i] >= 0 )	// non-empty slot
		{
		disp = hsize_reg - i;	// secondary hash (after G. Knott)
		if ( i == 0 )
		    disp = 1;
		do
		    {
		    if ( (i -= disp) < 0 )
			i += hsize_reg;

		    if ( htab[i] == fcode )
			{
			ent = codetab[i];
			continue outer_loop;
			}
		    }
		while ( htab[i] >= 0 );
		}
	    output( ent, outs );
	    ent = c;
	    if ( free_ent < maxmaxcode )
		{
		codetab[i] = free_ent++;	// code -> hashtable
		htab[i] = fcode;
		}
	    else
		cl_block( outs );
	    }
	// Put out the final code.
	output( ent, outs );
	output( EOFCode, outs );
	}

    // output
    //
    // Output the given code.
    // Inputs:
    //      code:   A n_bits-bit integer.  If == -1, then EOF.  This assumes
    //              that n_bits =< wordsize - 1.
    // Outputs:
    //      Outputs code to the file.
    // Assumptions:
    //      Chars are 8 bits long.
    // Algorithm:
    //      Maintain a BITS character long buffer (so that 8 codes will
    // fit in it exactly).  Use the VAX insv instruction to insert each
    // code in turn.  When the buffer fills up empty it and start over.

    int cur_accum = 0;
    int cur_bits = 0;

    static final int masks[] = { 0x0000, 0x0001, 0x0003, 0x0007, 0x000F,
		    0x001F, 0x003F, 0x007F, 0x00FF,
		    0x01FF, 0x03FF, 0x07FF, 0x0FFF,
		    0x1FFF, 0x3FFF, 0x7FFF, 0xFFFF };

     void output( int code, OutputStream outs ) throws IOException
	{
	cur_accum &= masks[cur_bits];

	if ( cur_bits > 0 )
	    cur_accum |= ( code << cur_bits );
	else
	    cur_accum = code;

	cur_bits += n_bits;

	while ( cur_bits >= 8 )
	    {
	    outs.write( cur_accum & 0xff );
	    cur_accum >>= 8;
	    cur_bits -= 8;
	    }

	// If the next entry is going to be too big for the code size,
	// then increase it, if possible.
       if ( free_ent > maxcode || clear_flg )
	    {
	    if ( clear_flg )
		{
		maxcode = MAXCODE(n_bits = g_init_bits);
		clear_flg = false;
		}
	    else
		{
		++n_bits;
		if ( n_bits == maxbits )
		    maxcode = maxmaxcode;
		else
		    maxcode = MAXCODE(n_bits);
		}
	    }

	if ( code == EOFCode )
	    {
	    // At EOF, write the rest of the buffer.
	    while ( cur_bits > 0 )
		{
		outs.write( cur_accum & 0xff );
		cur_accum >>= 8;
		cur_bits -= 8;
		}
	    }
	}

    // Clear out the hash table

    // table clear for block compress
     void cl_block( OutputStream outs ) throws IOException
	{
	cl_hash( hsize );
	free_ent = ClearCode + 2;
	clear_flg = true;

	output( ClearCode, outs );
	}

    // reset code table
     void cl_hash( int hsize )
	{
	for ( int i = 0; i < hsize; ++i )
	    htab[i] = -1;
	}




//#define codetabof(i)	codetab[i]
//#define tab_prefixof(i)	codetabof(i)
//public int tab_prefixof( int i ) { return codetab[i]; }
//# define tab_suffixof(i)	((char_type *)(htab))[i]
//public int tab_suffixof( int i ) { return htab[i]; }
//# define de_stack		((char_type *)&tab_suffixof(1L<<BITS))
InputStream is;
public void decompress( GIFImageBlock gis, InputStream is ) throws IOException {
    // register char_type *stackp;
    this.is = is;
    int[] stack = new int[ 8192 ]; // byte
    int p = 0;
    int finchar;
    int code, oldcode, incode; // byte

    /*
     * As above, initialize the first 256 entries in the table.
     */
    for ( code = 255; code >= 0; code-- ) {
	codetab[code] = 0;
	htab[code] = code;
    }
    
    g_init_bits = gis.getInitBits()+1; // init_bits;

	// Set up the necessary values
	clear_flg = false;
	n_bits = g_init_bits;
	maxcode = MAXCODE( n_bits );

	ClearCode = 1 << ( g_init_bits - 1 );
	EOFCode = ClearCode + 1;
	int FIRST = free_ent = ClearCode + 2;

    //stackp = de_stack;
    oldcode = finchar = EOFCode;

    while ( (code = getcode()) > -1 ) {

	if ( code == EOFCode )
		{
		System.out.println("EOF");
		break;
		}
	if ( code == ClearCode ) {
	    for ( code = 255; code >= 0; code-- )
		codetab[code] = 0;
	    clear_flg = true;
	    free_ent = FIRST -1;
	    if ( (code = getcode ()) == -1 )	/* O, untimely death! */
		{
		System.out.println("-1");
		break;
		}
	}
		
	incode = code;
	/*
	 * Special case for KwKwK string.
	 */
	if ( code >= free_ent ) {
            stack[p++] = finchar;
	    code = oldcode;
	}

	/*
	 * Generate output characters in reverse order
	 */

	while ( code >= 256 ) {
	    stack[p++] = htab[code];
	    code = codetab[code];
	}
	stack[p++] = finchar = htab[code];

	/*
	 * And put them out in forward order
	 */
	do 	{
		gis.putNextPixel( stack[--p] );
		}
	    //(void)putchar ((char) *--stackp );
	while ( p > 0 );

	/*
	 * Generate the new entry.
	 */
	if ( (code=free_ent) < maxmaxcode ) {
	    codetab[code] = oldcode;
	    htab[code] = finchar;
	    free_ent = code+1;
	} 
	/*
	 * Remember previous code.
	 */
	oldcode = incode;
    }
    
}

/*****************************************************************
 * TAG( getcode )
 *
 * Read one code from the standard input.  If EOF, return -1.
 * Inputs:
 * 	stdin
 * Outputs:
 * 	code or -1 is returned.
 */
int poffset = 0, size = 0;

byte[] pbuf = new byte[BITS];
     
static int rmask[] = {0x00, 0x01, 0x03, 0x07, 0x0f, 0x1f, 0x3f, 0x7f, 0xff};

int 
getcode() throws IOException {
    /*
     * On the VAX, it is important to have the register declarations
     * in exactly the order given, or the asm will break.
     */
    int code;
    int r_off, bits;
    //register char_type *bp = pbuf;
	int p = 0;
	
    if ( clear_flg || poffset >= size || free_ent > maxcode ) {
	/*
	 * If the next entry will be too big for the current code
	 * size, then we must increase the size.  This implies reading
	 * a new pbuffer full, too.
	 */
	if ( free_ent > maxcode ) {
	    n_bits++;
	    if ( n_bits == maxbits )
		maxcode = maxmaxcode;	/* won't get any bigger now */
	    else
		maxcode = MAXCODE(n_bits);
	}
	if ( clear_flg ) {
    	    maxcode = MAXCODE (n_bits = g_init_bits);
	    clear_flg = false;
	}
	size = is.read( pbuf, 0, n_bits ); // fread((char *) pbuf, 1, n_bits, stdin );
	if ( size <= 0 )
	    return -1;			/* end of file */
	poffset = 0;
	/* Round size down to integral number of codes */
	size = (size << 3) - (n_bits - 1);
    }
    r_off = poffset;
    bits = n_bits;

	/*
	 * Get to the first byte.
	 */
	p += (r_off >> 3);
	r_off &= 7;
	/* Get first part (low order bits) */

	// code = (*bp++ >> r_off);
	code = (pbuf[p++]&0xFF) >> r_off;

	bits -= (8 - r_off);
	r_off = 8 - r_off;		/* now, poffset into code word */
	/* Get any 8 bit parts in the middle (<=1 for up to 16 bits). */
	if ( bits >= 8 ) {

	    code |= (pbuf[p++]&0xFF) << r_off;

	    r_off += 8;
	    bits -= 8;
	}
	/* high order bits. */
	code |= (pbuf[p] & rmask[bits]) << r_off;

    poffset += n_bits;

    return code;
}
}

    