/**
 * @file Theogny/theogny-map.js
 * @description Pure zero-DOM Ancient Greece hex map data, geometry, picking,
 * region lookup, and A* pathfinding engine for Theogny.
 * Data extracted directly from the original Mac/Java Greece.java (1990s-2016).
 */

export const K_PXWIDTH = 2034;
export const K_PXHEIGHT = 1570;
export const K_SSIZE = 16;
export const K_HSIZE = K_SSIZE * 3; // 48
export const K_VSIZE = K_SSIZE * 2; // 32
export const K_WIDTH = 63;
export const K_HEIGHT = 49;
export const TOTAL_HEXES = K_WIDTH * K_HEIGHT; // 3087

export const K_INVALID = 0;
export const K_WATER = 1;
export const K_PLAIN = 2;
export const K_TREE = 3;
export const K_MOUNTAIN = 4;
export const K_CITY = 5;

export const TILE_KEYS = Object.freeze(['', 'water', 'grass', 'trees', 'mountains', 'city']);

export const TERRAINS = Object.freeze(["","WATER","PLAIN","TREE","MOUNTAIN","ARGOS","TEGEA","SPARTA","PYLOS","MANTINEA","OLYMPIA","CORINTH","RHIUM","MEGARA","ATHENS","PIRAEUS","MARATHON","THEBES","DELPHI","THERMOPYLAE","NAUPACTUS","ANTIRRHIUM","ANACTORIUM","CHALCIS","ERETRIA","CARYSTUS","ELIS","MESSENE"]);

export const GODS = Object.freeze(["ZEUS","NEMISIS","ARES","HERA","ARTEMIS","APOLLO","APHRODITE","EROS","HADES","THANATOS","HYPNOS","MORPHEUS","THEMIS","AESCULAPIUS","HERMES","ATHENA","POSEIDON","HEPHAESTUS"]);

export const REGION_NAMES = Object.freeze(["AEGINA","SALAMIS","ITHACA","CEOS","MELOS","LEUCAS","ZACYNTHUS","CEPHALLENIA","EUBOEA","ELIS","ACARNANIA","AETOLIA","LOCRIS","PHOCIS","BOEOTIA","ATTICA","ARGOLIS","ACHAEA","ARCADIA","SCIRITIS","LACONIA","EUTRESIA","MESSENE","PARRHASIA","TRIPHYLIA"]);

/**
 * 63 x 49 Ancient Greece hex terrain & city IDs (0-based index = row * 63 + col; 1-based hexId = index + 1).
 * 0=Invalid, 1=Water, 2=Plain, 3=Tree, 4=Mountain, 5..27=Named Greek City-States.
 */
export const MAP_DATA = Object.freeze([
    1,1,1,1,1,1,1,1,2,2,22,2,2,2,2,2,2,2,2,4,4,4,4,4,4,2,2,2,2,2,2,2,2,2,2,2,2,2,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,
    1,1,1,1,1,1,1,1,2,2,2,2,2,2,2,2,2,2,2,4,4,4,4,4,4,2,2,2,2,2,2,2,2,2,2,2,2,2,1,1,1,2,2,2,2,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,
    1,1,1,1,2,1,1,1,2,2,2,2,2,2,2,2,2,2,2,4,4,4,4,4,2,2,2,2,2,2,2,2,1,2,1,2,1,1,1,1,2,2,3,2,2,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,
    1,1,1,1,3,3,1,1,1,2,2,2,2,2,3,3,3,2,2,2,2,4,2,2,2,2,4,2,2,2,2,2,1,1,1,1,1,1,2,2,2,3,3,3,3,2,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,
    1,1,1,3,4,3,1,1,1,1,2,2,3,3,3,3,3,3,3,2,3,2,3,3,3,2,2,2,2,2,2,2,19,2,2,1,1,1,1,2,2,2,2,2,2,3,3,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,
    1,1,1,3,4,3,1,1,1,2,2,2,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,2,4,4,2,2,4,2,2,2,2,1,1,1,1,1,1,1,2,2,3,3,2,1,1,1,1,1,1,1,1,1,1,1,1,1,1,
    1,1,1,3,3,3,1,1,1,2,2,2,2,3,3,3,3,3,3,3,3,3,3,3,3,3,3,2,2,2,4,4,4,4,4,2,2,2,2,1,1,1,1,1,1,2,2,3,3,2,2,1,1,1,1,1,1,1,1,1,1,1,1,
    1,1,1,1,2,2,1,1,1,1,2,2,2,3,3,3,3,3,3,3,2,3,3,3,3,3,3,3,3,2,4,4,4,4,4,3,2,2,2,2,2,1,2,1,1,2,2,2,3,3,3,2,2,2,2,1,1,1,1,1,1,1,1,
    1,1,1,1,1,2,1,1,1,1,2,2,2,3,2,2,2,2,2,2,2,2,2,3,3,3,3,3,3,3,3,4,4,4,3,3,3,2,2,2,2,2,2,2,1,1,1,2,2,3,3,3,3,2,2,1,1,1,1,1,1,1,1,
    1,1,1,1,1,1,1,1,1,1,2,2,2,3,1,2,2,2,2,2,2,2,2,2,2,2,2,2,2,2,2,3,3,3,2,3,3,3,4,2,2,2,2,2,2,1,1,2,23,2,2,3,3,3,3,2,1,1,1,1,1,1,1,
    1,1,1,1,4,1,3,3,1,1,2,2,2,3,1,1,2,2,2,2,2,2,2,2,2,2,2,2,2,2,2,2,18,2,2,2,2,2,2,4,2,2,2,2,2,2,1,1,1,2,2,2,2,3,3,2,1,1,1,1,1,1,1,
    1,1,4,4,4,1,1,3,1,1,1,2,2,3,1,1,2,2,2,2,20,2,2,2,2,2,2,2,2,2,1,2,2,2,2,2,2,2,2,2,2,2,2,2,2,2,2,1,1,1,1,24,1,2,3,3,1,1,1,1,1,1,1,
    1,4,4,4,2,1,1,3,1,1,1,2,2,3,1,1,1,2,21,2,1,2,1,1,1,2,2,2,2,1,1,2,2,2,2,2,2,2,2,2,2,2,17,2,2,2,2,1,1,1,1,1,1,1,2,3,2,1,1,1,1,1,1,
    1,3,3,4,4,2,1,1,1,1,1,1,1,3,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,2,2,2,2,2,2,2,2,2,2,2,2,2,2,2,2,1,2,1,1,1,1,2,2,1,1,1,1,1,1,
    1,3,3,3,3,2,2,1,1,1,1,1,1,1,1,1,1,1,1,1,2,2,2,1,1,1,1,1,1,1,1,1,1,1,1,2,2,2,2,2,2,2,2,2,4,3,3,3,3,2,2,2,2,1,1,2,2,1,1,1,1,1,1,
    1,3,1,3,3,3,3,2,1,1,1,1,1,1,1,1,2,1,1,12,2,2,2,2,2,1,1,1,1,1,1,1,1,1,1,1,1,2,2,2,2,2,2,3,3,3,2,3,4,2,2,2,2,1,1,1,2,2,1,1,1,1,1,
    1,1,1,1,1,1,1,3,1,1,1,1,1,1,2,2,2,2,2,2,2,2,2,2,2,2,2,2,2,1,1,1,1,1,1,1,1,1,1,1,2,2,2,2,2,2,2,2,2,2,2,2,16,1,1,1,2,2,2,1,2,1,1,
    1,1,1,1,1,1,1,1,1,1,1,1,1,1,2,2,2,2,2,2,2,2,2,2,2,2,2,2,2,2,2,1,1,1,1,1,1,1,2,2,2,2,2,2,2,2,2,2,2,2,2,2,2,1,1,1,1,2,2,2,2,2,1,
    1,1,1,1,1,1,1,1,1,1,1,1,1,2,2,2,3,3,3,2,2,2,2,2,2,2,2,2,2,2,2,2,2,1,1,1,1,2,2,2,2,2,2,2,2,2,2,2,2,2,2,2,2,1,1,1,1,2,2,25,2,1,1,
    1,1,1,1,1,1,1,1,1,1,1,1,2,2,2,2,3,3,3,3,3,4,2,2,2,2,2,2,2,2,2,2,2,2,2,1,1,1,2,2,2,2,13,2,1,1,2,14,2,2,2,2,2,1,1,1,1,1,1,2,1,1,1,
    1,1,1,1,4,4,4,1,1,1,1,2,2,2,26,2,3,3,3,3,3,3,4,2,2,2,2,2,2,2,2,2,2,2,2,2,2,2,2,2,1,1,1,1,2,1,2,2,2,2,3,4,2,2,1,1,1,1,1,1,1,1,1,
    1,1,1,4,4,4,4,4,1,1,1,2,2,2,2,2,3,3,3,3,4,3,3,4,4,2,2,2,2,2,2,2,2,2,2,11,2,1,1,1,1,1,1,1,1,1,1,15,2,3,3,3,2,2,1,1,1,1,1,1,1,1,1,
    1,1,1,1,1,3,3,3,1,1,1,1,1,2,2,2,2,3,3,3,3,3,3,3,3,4,4,4,4,2,2,2,2,2,2,2,2,2,2,1,1,1,1,1,1,1,1,2,2,3,2,2,3,2,1,1,1,1,1,1,1,1,1,
    1,1,1,1,1,1,3,3,2,1,1,1,1,2,2,2,2,2,2,3,3,3,3,3,3,3,3,4,2,2,2,2,2,2,2,2,2,2,2,1,1,1,1,1,1,1,1,2,2,2,2,2,2,2,1,1,1,1,1,1,1,1,1,
    1,1,1,1,1,1,1,2,2,2,1,1,1,2,2,2,2,2,2,4,3,3,3,3,3,3,3,3,3,2,2,2,2,2,2,2,2,2,2,2,1,1,1,1,1,1,1,1,1,2,2,2,2,2,1,1,1,1,1,1,1,1,1,
    1,1,1,1,1,1,1,2,1,1,1,1,1,1,2,2,10,2,2,2,2,3,3,3,3,3,3,3,3,2,2,2,2,2,2,2,2,2,2,2,1,1,1,1,1,2,1,1,1,1,1,2,1,1,1,1,1,1,3,1,1,1,1,
    1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,2,2,2,2,2,2,3,3,3,3,3,3,3,9,3,3,2,2,2,2,2,2,2,2,2,1,1,2,1,1,1,1,1,1,1,1,1,1,1,1,1,1,3,3,3,1,1,1,
    1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,2,2,2,2,3,3,3,3,3,3,3,2,2,2,3,3,5,2,2,2,2,2,2,2,1,2,2,1,1,1,1,1,1,1,1,1,1,1,1,1,3,3,3,1,1,1,
    1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,2,2,2,2,2,2,3,3,4,3,3,3,2,2,2,2,3,1,2,2,2,2,2,2,2,2,2,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,
    1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,2,2,2,2,2,3,3,3,3,3,3,3,2,4,2,2,2,1,1,1,2,2,2,2,2,2,2,2,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,
    1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,2,2,2,2,2,3,3,3,3,3,3,6,2,2,2,2,2,1,1,1,1,1,2,2,2,2,2,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,
    1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,2,3,3,3,3,3,3,3,3,2,2,2,2,2,2,1,1,1,1,1,2,2,2,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,
    1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,3,3,3,3,3,3,2,3,3,3,2,2,2,2,2,4,4,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,
    1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,2,3,3,3,2,2,2,2,2,3,2,2,2,2,2,2,4,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,
    1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,2,2,2,2,2,27,2,2,2,2,3,2,2,2,2,2,2,3,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,
    1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,2,2,2,2,2,2,2,2,2,2,3,4,2,7,2,2,2,2,3,1,3,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,
    1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,2,2,2,2,2,2,2,2,3,3,3,3,2,2,2,2,2,2,3,3,3,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,
    1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,2,2,2,2,2,1,2,1,3,3,3,3,2,2,2,2,2,2,3,3,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,
    1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,8,2,2,2,2,1,1,1,3,3,3,4,2,4,2,2,2,2,2,3,3,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,
    1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,2,2,2,1,1,1,1,1,4,4,4,4,2,2,2,2,2,2,3,3,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,
    1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,2,2,2,1,1,1,1,1,4,4,4,4,2,1,2,2,2,2,2,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,
    1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,4,4,4,1,1,1,2,2,2,2,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,3,1,1,
    1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,4,4,4,1,1,1,1,2,2,2,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,3,3,3,3,3,1,
    1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,4,4,4,1,1,1,1,2,2,2,2,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,3,3,3,3,1,1,
    1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,4,4,4,1,1,1,1,1,2,2,2,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,
    1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,4,4,1,1,1,1,1,1,1,2,2,2,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,
    1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,4,4,1,1,1,1,1,1,1,2,2,2,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,
    1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,4,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,
    0,1,0,1,0,1,0,1,0,1,0,1,0,1,0,1,0,1,0,1,0,1,0,1,0,1,0,1,0,1,0,1,0,1,0,1,0,1,0,1,0,1,0,1,0,1,0,1,0,1,0,1,0,1,0,1,0,1,0,1,0,1,0
]);

/**
 * 25 historical Greek regions, each containing 1-based hex IDs.
 */
export const REGIONS = Object.freeze([
    /* 0: AEGINA */ [1621],
    /* 1: SALAMIS */ [1305],
    /* 2: ITHACA */ [637,638,701,764],
    /* 3: CEOS */ [1634,1696,1697,1698,1759,1760,1761],
    /* 4: MELOS */ [2644,2704,2705,2706,2707,2708,2767,2768,2769,2770],
    /* 5: LEUCAS */ [131,194,195,256,257,258,319,320,321,382,383,384,446,447,510],
    /* 6: ZACYNTHUS */ [1265,1266,1267,1327,1328,1329,1330,1331,1392,1393,1394,1456,1457,1458,1520,1521,1522,1583],
    /* 7: CEPHALLENIA */ [635,696,697,698,758,759,760,761,821,822,823,824,825,884,885,886,887,888,889,947,949,950,951,952,953,1016],
    /* 8: EUBOEA */ [105,106,107,108,167,168,169,170,171,228,229,230,231,232,233,234,235,292,293,294,295,296,297,298,299,360,361,362,363,364,424,425,426,427,428,429,487,488,489,490,491,492,493,494,495,496,552,553,554,555,556,557,558,559,615,617,618,619,620,621,622,623,680,681,682,683,684,685,686,747,748,749,811,812,813,875,876,938,939,1002,1003,1065,1066,1067,1069,1129,1130,1131,1132,1133,1192,1193,1195,1257],
    /* 9: ELIS */ [962,1023,1024,1025,1026,1027,1086,1087,1088,1089,1090,1148,1149,1150,1151,1152,1153,1210,1211,1212,1213,1214,1215,1216,1272,1273,1274,1276,1277,1278,1279,1335,1336,1337,1338,1339,1340,1341,1342,1400,1401,1402,1403,1404,1405,1463,1464,1465,1466,1467,1468,1526,1527,1528,1529,1590,1591],
    /* 10: ACARNANIA */ [9,10,12,13,14,15,16,17,18,19,20,72,73,74,75,76,77,78,79,80,81,82,83,135,136,137,138,139,140,141,142,143,144,145,146,199,200,201,202,203,204,205,206,207,208,263,264,265,266,267,268,269,270,271,325,326,327,328,329,330,331,332,333,388,389,390,391,392,393,394,395,396,452,453,454,455,456,457,458,459,515,516,517,518,519,520,521,578,579,580,581,583,641,642,643,644,705,706,707,768,769,770,833],
    /* 11: AETOLIA */ [21,22,23,24,25,26,27,28,29,30,31,32,33,34,35,36,37,38,84,85,86,87,88,89,90,91,92,93,94,95,96,97,98,99,100,101,147,148,149,150,151,152,153,154,155,156,157,158,160,162,209,210,211,212,213,214,215,216,217,218,219,220,221,272,273,274,275,276,277,278,279,280,281,282,283,284,334,335,336,337,338,339,340,341,342,343,344,345,346,347,348,397,398,399,400,401,402,403,404,405,406,407,408,409,410,411,412,413,460,461,462,463,464,465,466,467,468,469,470,471,472,473,474,475,476,522,523,524,525,526,527,528,529,530,531,532,534,536,537,538,584,585,586,587,588,589,590,591,647,648,649,650,651,652,710,711,712,713,774,776],
    /* 12: LOCRIS */ [533,535,592,593,594,595,596,597,598,599,653,654,655,656,657,658,659,660,661,662,715,716,717,718,719,720,721,722,723,725,778,782,783,784,785,788],
    /* 13: PHOCIS */ [286,287,349,350,351,352,414,415,416,417,477,478,479,480,481,482,539,540,541,542,543,544,545,546,600,601,602,603,604,605,606,607,608,664,665,666,667,668,669,670,726,727,728,729,730,731,732,733,789,790,791,792,793,794,795,853,854,855,856,857,918,919,920],
    /* 14: BOEOTIA */ [484,547,548,609,610,611,612,671,672,673,674,675,676,734,735,736,737,738,739,740,796,797,798,800,801,802,803,858,859,860,861,862,863,864,865,866,867,868,921,922,923,924,925,926,927,928,930,983,984,985,986,987,988,989],
    /* 15: ATTICA */ [870,929,931,932,933,934,935,990,991,992,993,994,995,996,997,998,1049,1050,1051,1052,1053,1054,1055,1056,1057,1058,1059,1060,1110,1111,1112,1113,1114,1115,1116,1117,1118,1119,1120,1121,1122,1123,1124,1172,1173,1174,1175,1176,1177,1178,1179,1180,1181,1182,1183,1184,1185,1186,1187,1236,1237,1238,1239,1241,1244,1246,1247,1248,1249,1250,1298,1299,1300,1307,1308,1309,1310,1311,1312,1313,1314,1372,1373,1374,1375,1376,1377,1434,1435,1436,1437,1438,1439,1440,1497,1498,1499,1500,1501,1502,1503,1562,1563,1564,1565,1566,1627],
    /* 16: ARGOLIS */ [1232,1295,1296,1297,1357,1358,1360,1419,1420,1421,1422,1423,1424,1425,1482,1483,1484,1485,1486,1487,1488,1544,1545,1546,1547,1548,1549,1550,1551,1552,1607,1608,1609,1610,1611,1612,1613,1614,1615,1670,1671,1672,1673,1674,1675,1676,1677,1678,1681,1733,1734,1736,1737,1738,1739,1740,1741,1742,1744,1745,1796,1797,1798,1800,1801,1802,1803,1804,1805,1806,1807,1808,1865,1866,1867,1868,1869,1870,1871,1872,1930,1931,1932,1933,1934,1993,1994,1995],
    /* 17: ACHAEA */ [903,904,905,966,967,968,969,970,1028,1029,1030,1031,1032,1033,1034,1035,1036,1037,1091,1092,1093,1094,1095,1096,1097,1098,1099,1100,1101,1102,1154,1155,1156,1157,1158,1159,1160,1161,1162,1163,1164,1165,1166,1167,1217,1218,1219,1220,1221,1222,1223,1224,1225,1226,1227,1228,1229,1230,1231,1280,1281,1282,1283,1284,1285,1286,1287,1288,1289,1290,1292,1293,1294,1345,1347,1348,1349,1351],
    /* 18: ARCADIA */ [1291,1343,1344,1346,1350,1352,1353,1354,1355,1356,1406,1407,1408,1409,1410,1411,1412,1413,1414,1415,1416,1417,1418,1469,1470,1471,1472,1473,1474,1475,1476,1477,1478,1479,1480,1481,1534,1535,1536,1537,1538,1539,1540,1541,1542,1543,1599,1600,1601,1602,1603,1604,1605,1606,1664,1665,1666,1668,1669],
    /* 19: SCIRITIS */ [1858,1859,1860,1861,1921,1922,1923,1924,1982,1983,1984,1985,1986,1987,2043,2044,2045,2046,2047,2048,2050,2107,2109],
    /* 20: LACONIA */ [2049,2051,2108,2110,2111,2112,2113,2114,2170,2171,2172,2173,2174,2175,2176,2177,2232,2233,2234,2236,2237,2238,2239,2240,2242,2295,2296,2297,2298,2299,2300,2301,2302,2303,2304,2305,2357,2358,2359,2360,2361,2362,2363,2364,2365,2366,2367,2368,2420,2421,2422,2423,2424,2425,2426,2427,2428,2429,2430,2431,2432,2485,2486,2487,2488,2489,2490,2491,2492,2493,2494,2495,2496,2548,2549,2550,2551,2552,2554,2555,2556,2557,2558,2612,2613,2614,2618,2619,2620,2621,2675,2676,2677,2682,2683,2684,2738,2739,2740,2745,2746,2747,2748,2801,2802,2803,2809,2810,2811,2864,2865,2873,2874,2875,2927,2928,2936,2937,2938,2991],
    /* 21: EUTRESIA */ [1663,1725,1726,1727,1728,1729,1730,1731,1732,1790,1791,1792,1793,1794,1795,1853,1854,1855,1856,1857,1917,1918,1920,1980,1981],
    /* 22: MESSENE */ [1974,1975,1976,1977,1978,2035,2036,2037,2038,2039,2040,2041,2042,2098,2099,2100,2101,2102,2103,2104,2105,2106,2160,2161,2162,2163,2164,2166,2167,2168,2169,2222,2223,2224,2225,2226,2227,2228,2229,2230,2231,2285,2286,2287,2288,2289,2290,2291,2292,2293,2294,2349,2350,2351,2352,2353,2355,2413,2414,2415,2416,2477,2478,2479,2540,2541,2542],
    /* 23: PARRHASIA */ [1724,1783,1785,1787,1788,1789,1845,1846,1847,1848,1849,1850,1851,1852,1908,1909,1910,1911,1912,1913,1914,1915,1916,1973,1979],
    /* 24: TRIPHYLIA */ [1530,1531,1532,1533,1593,1594,1595,1596,1597,1598,1654,1655,1656,1657,1658,1659,1660,1661,1662,1719,1720,1721,1722,1723,1782,1784,1786]
]);

/** Reverse lookup: 1-based hexId -> regionIndex (0..24), or -1 if water/unassigned. */
export const HEX_TO_REGION = (() => {
    const arr = new Int8Array(TOTAL_HEXES + 1).fill(-1);
    for (let r = 0; r < REGIONS.length; r++) {
        for (const hexId of REGIONS[r]) {
            if (hexId >= 1 && hexId <= TOTAL_HEXES) {
                arr[hexId] = r;
            }
        }
    }
    return arr;
})();

export function isValidCoord(col, row) {
    return col >= 0 && col < K_WIDTH && row >= 0 && row < K_HEIGHT;
}

export function coordToIndex(col, row) {
    return row * K_WIDTH + col;
}

export function coordToHexId(col, row) {
    return row * K_WIDTH + col + 1;
}

export function hexIdToCoord(hexId) {
    const idx = hexId - 1;
    return { col: idx % K_WIDTH, row: Math.floor(idx / K_WIDTH) };
}

export function getRawTileType(col, row) {
    if (!isValidCoord(col, row)) return K_INVALID;
    return MAP_DATA[coordToIndex(col, row)];
}

export function getBaseTerrainType(rawType) {
    if (rawType <= K_INVALID) return K_INVALID;
    if (rawType <= K_MOUNTAIN) return rawType;
    return K_CITY;
}

export function getTileSpriteKey(rawType) {
    return TILE_KEYS[getBaseTerrainType(rawType)] || null;
}

export function getTerrainName(rawType) {
    if (rawType < 0 || rawType >= TERRAINS.length) return 'INVALID';
    return TERRAINS[rawType] || 'INVALID';
}

export function getRegionIndexForHexId(hexId) {
    if (hexId < 1 || hexId > TOTAL_HEXES) return -1;
    return HEX_TO_REGION[hexId];
}

export function getRegionNameForHexId(hexId) {
    const idx = getRegionIndexForHexId(hexId);
    return idx >= 0 ? REGION_NAMES[idx] : null;
}

/**
 * Exact bounding rectangle & vertical offset matching TileImagePanel.chokABlock().
 * Odd columns are at offset 0 (shifted UP); even columns are at offset +16 (shifted DOWN).
 */
export function getHexBounds(col, row) {
    const offset = (col & 1) === 1 ? 0 : K_SSIZE;
    const left = col * (K_HSIZE - K_SSIZE);
    const top = row * K_VSIZE + offset;
    return {
        left,
        top,
        right: left + K_HSIZE + 1,
        bottom: top + K_VSIZE + 1,
        offset
    };
}

export function getHexCenter(col, row) {
    const b = getHexBounds(col, row);
    return { x: b.left + 24, y: b.top + 16 };
}

/**
 * Exact 6-vertex flat-top hex polygon matching TileImagePanel.chokABlock().
 */
export function getHexPolygon(col, row) {
    const b = getHexBounds(col, row);
    return [
        { x: b.left + 0,  y: b.top + 16 },
        { x: b.left + 16, y: b.top + 0 },
        { x: b.left + 32, y: b.top + 0 },
        { x: b.left + 48, y: b.top + 16 },
        { x: b.left + 32, y: b.top + 32 },
        { x: b.left + 16, y: b.top + 32 }
    ];
}

/**
 * Exact sprite top-left draw position aligning tall sprites (mountains/trees/cities)
 * to the bottom-right of the hex bounds just like TileImagePanel.java L118-119.
 */
export function getSpriteDrawPos(col, row, spriteWidth, spriteHeight) {
    const b = getHexBounds(col, row);
    return {
        x: b.right - spriteWidth,
        y: b.bottom - spriteHeight
    };
}

/**
 * Exact painter's order matching TileImagePanel.blat():
 * Row by row (y = 0..48), odd columns first (x = 1,3,5...), then even columns (x = 0,2,4...).
 */
export function getDrawOrder() {
    const order = [];
    for (let row = 0; row < K_HEIGHT; row++) {
        for (let col = 1; col < K_WIDTH; col += 2) {
            const rawType = MAP_DATA[row * K_WIDTH + col];
            if (rawType !== K_INVALID) order.push({ col, row, hexId: row * K_WIDTH + col + 1, rawType });
        }
        for (let col = 0; col < K_WIDTH; col += 2) {
            const rawType = MAP_DATA[row * K_WIDTH + col];
            if (rawType !== K_INVALID) order.push({ col, row, hexId: row * K_WIDTH + col + 1, rawType });
        }
    }
    return order;
}

/**
 * Ray-casting point-in-polygon check against a hex's 6 vertices.
 */
export function pointInPolygon(px, py, poly) {
    let inside = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
        const xi = poly[i].x, yi = poly[i].y;
        const xj = poly[j].x, yj = poly[j].y;
        const intersect = ((yi > py) !== (yj > py)) &&
            (px < ((xj - xi) * (py - yi)) / (yj - yi) + xi);
        if (intersect) inside = !inside;
    }
    return inside;
}

/**
 * Converts map pixel coordinates (px, py) to the exact hex under the cursor using
 * candidate bounding-box lookup + exact point-in-hex-polygon test.
 */
export function pixelToHex(px, py) {
    if (px < 0 || py < 0 || px > K_PXWIDTH || py > K_PXHEIGHT) return null;
    const approxCol = Math.floor(px / (K_HSIZE - K_SSIZE));
    const approxRow = Math.floor(py / K_VSIZE);

    let best = null;
    let bestDistSq = Infinity;
    for (let dc = -1; dc <= 1; dc++) {
        for (let dr = -1; dr <= 1; dr++) {
            const col = approxCol + dc;
            const row = approxRow + dr;
            if (!isValidCoord(col, row)) continue;
            const rawType = getRawTileType(col, row);
            if (rawType === K_INVALID) continue;
            if (pointInPolygon(px, py, getHexPolygon(col, row))) {
                return getHexInfo(col, row);
            }
            const c = getHexCenter(col, row);
            const d2 = (px - c.x) ** 2 + (py - c.y) ** 2;
            if (d2 < bestDistSq) {
                bestDistSq = d2;
                best = { col, row };
            }
        }
    }
    // Fallback for exact edge pixels shared between hexes
    if (best && bestDistSq <= 24 * 24) {
        return getHexInfo(best.col, best.row);
    }
    return null;
}

/**
 * Even-Q flat-top hex axial/cube conversion (even columns shifted DOWN, odd columns UP).
 */
export function offsetToCube(col, row) {
    const q = col;
    const r = row - ((col + (col & 1)) >> 1);
    const s = -q - r;
    return { q, r, s };
}

export function hexDistance(colA, rowA, colB, rowB) {
    const a = offsetToCube(colA, rowA);
    const b = offsetToCube(colB, rowB);
    return Math.max(Math.abs(a.q - b.q), Math.abs(a.r - b.r), Math.abs(a.s - b.s));
}

const ODD_COL_NEIGHBORS = [
    { dir: 'N',  dc: 0,  dr: -1 },
    { dir: 'NE', dc: 1,  dr: -1 },
    { dir: 'SE', dc: 1,  dr: 0  },
    { dir: 'S',  dc: 0,  dr: 1  },
    { dir: 'SW', dc: -1, dr: 0  },
    { dir: 'NW', dc: -1, dr: -1 }
];

const EVEN_COL_NEIGHBORS = [
    { dir: 'N',  dc: 0,  dr: -1 },
    { dir: 'NE', dc: 1,  dr: 0  },
    { dir: 'SE', dc: 1,  dr: 1  },
    { dir: 'S',  dc: 0,  dr: 1  },
    { dir: 'SW', dc: -1, dr: 1  },
    { dir: 'NW', dc: -1, dr: 0  }
];

/**
 * Returns valid in-bounds non-invalid adjacent hexes with compass directions (N, NE, SE, S, SW, NW).
 */
export function getHexNeighbors(col, row) {
    const deltas = (col & 1) === 1 ? ODD_COL_NEIGHBORS : EVEN_COL_NEIGHBORS;
    const out = [];
    for (const d of deltas) {
        const nc = col + d.dc;
        const nr = row + d.dr;
        if (!isValidCoord(nc, nr)) continue;
        const rawType = getRawTileType(nc, nr);
        if (rawType === K_INVALID) continue;
        out.push({
            dir: d.dir,
            col: nc,
            row: nr,
            hexId: coordToHexId(nc, nr),
            rawType,
            baseType: getBaseTerrainType(rawType),
            terrainName: getTerrainName(rawType)
        });
    }
    return out;
}

export function getHexInfo(col, row) {
    if (!isValidCoord(col, row)) return null;
    const hexId = coordToHexId(col, row);
    const rawType = getRawTileType(col, row);
    const baseType = getBaseTerrainType(rawType);
    const regionIndex = getRegionIndexForHexId(hexId);
    return {
        hexId,
        col,
        row,
        rawType,
        baseType,
        isCity: baseType === K_CITY,
        isWater: baseType === K_WATER,
        terrainName: getTerrainName(rawType),
        baseTerrainName: baseType === K_CITY ? 'CITY' : getTerrainName(baseType),
        cityName: baseType === K_CITY ? getTerrainName(rawType) : null,
        regionIndex,
        regionName: regionIndex >= 0 ? REGION_NAMES[regionIndex] : null,
        bounds: getHexBounds(col, row),
        center: getHexCenter(col, row)
    };
}

export function getAllCities() {
    const cities = [];
    for (let row = 0; row < K_HEIGHT; row++) {
        for (let col = 0; col < K_WIDTH; col++) {
            const rawType = MAP_DATA[row * K_WIDTH + col];
            if (rawType >= K_CITY) {
                cities.push(getHexInfo(col, row));
            }
        }
    }
    cities.sort((a, b) => a.cityName.localeCompare(b.cityName));
    return cities;
}

export function getRegionHexes(regionIndex) {
    if (regionIndex < 0 || regionIndex >= REGIONS.length) return [];
    return REGIONS[regionIndex].map(hexId => {
        const { col, row } = hexIdToCoord(hexId);
        return getHexInfo(col, row);
    }).filter(Boolean);
}

export function getRegionCenter(regionIndex) {
    const hexes = getRegionHexes(regionIndex);
    if (!hexes.length) return null;
    let sx = 0, sy = 0;
    for (const h of hexes) {
        sx += h.center.x;
        sy += h.center.y;
    }
    return { x: sx / hexes.length, y: sy / hexes.length };
}

/**
 * Terrain movement cost helper for A* hex pathfinding.
 * Modes: 'land' (walks plains/trees/cities/mountains), 'land_no_mtn' (avoids mountains),
 * 'sea' (sails water + coastal cities), 'any' (divine flight / Zeus).
 */
export function getMoveCost(rawType, mode = 'land') {
    const base = getBaseTerrainType(rawType);
    if (base === K_INVALID) return Infinity;
    if (mode === 'any') return 1;
    if (mode === 'sea') {
        if (base === K_WATER) return 1;
        if (base === K_CITY) return 2; // port call
        return Infinity;
    }
    if (mode === 'land_no_mtn') {
        if (base === K_PLAIN || base === K_CITY) return 1;
        if (base === K_TREE) return 2;
        return Infinity;
    }
    // Default 'land'
    if (base === K_PLAIN || base === K_CITY) return 1;
    if (base === K_TREE) return 2;
    if (base === K_MOUNTAIN) return 4;
    return Infinity;
}

/**
 * A* hex pathfinder between two 1-based hex IDs.
 * Returns { reachable, path: HexInfo[], cost, steps }
 */
export function findHexPath(startHexId, goalHexId, mode = 'land') {
    if (startHexId < 1 || startHexId > TOTAL_HEXES || goalHexId < 1 || goalHexId > TOTAL_HEXES) {
        return { reachable: false, path: [], cost: Infinity, steps: 0 };
    }
    const start = hexIdToCoord(startHexId);
    const goal = hexIdToCoord(goalHexId);
    if (startHexId === goalHexId) {
        return { reachable: true, path: [getHexInfo(start.col, start.row)], cost: 0, steps: 0 };
    }
    const goalCost = getMoveCost(getRawTileType(goal.col, goal.row), mode);
    if (!Number.isFinite(goalCost)) {
        return { reachable: false, path: [], cost: Infinity, steps: 0 };
    }

    const gScore = new Map([[startHexId, 0]]);
    const fScore = new Map([[startHexId, hexDistance(start.col, start.row, goal.col, goal.row)]]);
    const cameFrom = new Map();
    const open = new Set([startHexId]);

    while (open.size > 0) {
        let current = -1;
        let lowestF = Infinity;
        for (const id of open) {
            const f = fScore.get(id) ?? Infinity;
            if (f < lowestF) {
                lowestF = f;
                current = id;
            }
        }
        if (current === goalHexId) {
            const ids = [current];
            while (cameFrom.has(current)) {
                current = cameFrom.get(current);
                ids.push(current);
            }
            ids.reverse();
            const path = ids.map(id => {
                const { col, row } = hexIdToCoord(id);
                return getHexInfo(col, row);
            });
            return {
                reachable: true,
                path,
                cost: gScore.get(goalHexId),
                steps: path.length - 1
            };
        }

        open.delete(current);
        const curCoord = hexIdToCoord(current);
        const curG = gScore.get(current);

        for (const nb of getHexNeighbors(curCoord.col, curCoord.row)) {
            const stepCost = getMoveCost(nb.rawType, mode);
            if (!Number.isFinite(stepCost)) continue;
            // In 'sea' mode, ships can enter/leave coastal cities but cannot sail across inland cities
            if (mode === 'sea' && nb.baseType === K_CITY && nb.hexId !== goalHexId) continue;
            const tentativeG = curG + stepCost;
            if (tentativeG < (gScore.get(nb.hexId) ?? Infinity)) {
                cameFrom.set(nb.hexId, current);
                gScore.set(nb.hexId, tentativeG);
                fScore.set(nb.hexId, tentativeG + hexDistance(nb.col, nb.row, goal.col, goal.row));
                open.add(nb.hexId);
            }
        }
    }

    return { reachable: false, path: [], cost: Infinity, steps: 0 };
}

export function getMapStats() {
    const counts = { water: 0, plain: 0, tree: 0, mountain: 0, city: 0, invalid: 0 };
    for (let i = 0; i < MAP_DATA.length; i++) {
        const base = getBaseTerrainType(MAP_DATA[i]);
        if (base === K_WATER) counts.water++;
        else if (base === K_PLAIN) counts.plain++;
        else if (base === K_TREE) counts.tree++;
        else if (base === K_MOUNTAIN) counts.mountain++;
        else if (base === K_CITY) counts.city++;
        else counts.invalid++;
    }
    return {
        width: K_WIDTH,
        height: K_HEIGHT,
        pixelWidth: K_PXWIDTH,
        pixelHeight: K_PXHEIGHT,
        totalHexes: TOTAL_HEXES,
        regionCount: REGION_NAMES.length,
        godCount: GODS.length,
        counts
    };
}
