/**
 * @file CoptsnRobbers/copts-engine.js
 * @description Pure, zero-DOM game engine for Copts and Robbers (Multi-Level).
 * Contains the 3-level hex/CSV map archive, maze builder, movement & collision rules,
 * vault & castle gate logic, item interactions, and Ghost/Mummy/Magnet AI.
 */

export const ROOM_COLS = 140;
export const ROOM_ROWS = 96;
export const TILE_SIZE = 4; // Canvas size: 560x384

export const EMPTY = 0;
export const WALL = 1;
export const DEPOSIT = 2;
export const BARRIER_1 = 7;
export const BARRIER_2 = 8;
export const WIN_DEPOSIT = 9;
export const GATE_CLOSED = 15;

export const KEY = 'Key';
export const STAR = 'Star';
export const VASE = 'Vase';
export const RING = 'Ring';
export const STONE = 'Stone';
export const MAGNET = 'Magnet';

export const PLAYER_SPEED = 2;
export const MUMMY_TOUCH_GRACE_MS = 1000;

export const LEVELS = {
    1: {
        name: 'Level 1: The Crypt',
        spawnRoom: 1,
        mapState: [
            '1,Tmpl_3,#4066e5,29,2,9,4,170,50', '2,Tmpl_4,#f26d21,30,3,10,1,290,50', '3,Tmpl_2,#4066e5,27,4,11,2,410,50',
            '4,Tmpl_2,#31b52d,28,1,12,3,530,50', '9,Tmpl_12,#31b52d,1,10,17,12,170,130', '10,Tmpl_5,#4066e5,2,11,18,9,290,130',
            '11,Tmpl_6,#c247a8,3,12,19,10,410,130', '12,Tmpl_11,#f26d21,4,9,20,11,530,130', '17,Tmpl_13,#c247a8,9,18,29,20,170,210',
            '18,Tmpl_14,#c247a8,10,19,30,17,290,210', '19,Tmpl_7,#31b52d,11,20,27,18,410,210', '20,Tmpl_8,#c247a8,12,17,28,19,530,210',
            '27,Tmpl_2,#f26d21,19,28,3,30,410,290', '28,Tmpl_2,#c247a8,20,29,4,27,530,290', '29,Tmpl_9,#f26d21,17,30,1,28,170,290',
            '30,Tmpl_10,#31b52d,18,27,2,29,290,290'
        ],
        templates: [
            { id: 'Tmpl_2', metadata: { cols: 8, rows: 8, accuracy: '100%' }, colors: ['#31b52d'], data: ['e7', '81', '81', '00', '00', '81', '81', 'e7'] },
            { id: 'Tmpl_3', metadata: { cols: 8, rows: 8, accuracy: '100%' }, colors: ['#4066e5'], data: ['ff', '80', '80', '00', '00', 'ff', '80', '81'] },
            { id: 'Tmpl_4', metadata: { cols: 8, rows: 8, accuracy: '100%' }, colors: ['#f26d21'], data: ['ff', '01', '01', '00', '00', 'ff', '01', '81'] },
            { id: 'Tmpl_5', metadata: { cols: 8, rows: 8, accuracy: '100%' }, colors: ['#4066e5'], data: ['81', '00', 'ff', '00', 'f8', '00', '00', 'ff'] },
            { id: 'Tmpl_6', metadata: { cols: 8, rows: 8, accuracy: '100%' }, colors: ['#c247a8'], data: ['e7', '00', 'ff', '00', '07', '00', '00', '87'] },
            { id: 'Tmpl_7', metadata: { cols: 8, rows: 8, accuracy: '100%' }, colors: ['#31b52d'], data: ['87', '80', '80', 'ff', 'ff', '80', '80', 'e7'] },
            { id: 'Tmpl_8', metadata: { cols: 8, rows: 8, accuracy: '100%' }, colors: ['#c247a8'], data: ['e1', '00', '00', 'e0', 'e0', '00', '00', 'e7'] },
            { id: 'Tmpl_9', metadata: { cols: 8, rows: 8, accuracy: '100%' }, colors: ['#f26d21'], data: ['81', '80', 'fe', '02', '02', '83', '80', 'ff'] },
            { id: 'Tmpl_10', metadata: { cols: 8, rows: 8, accuracy: '100%' }, colors: ['#31b52d'], data: ['ff', '01', '01', '00', '00', 'ff', '01', 'ff'] },
            { id: 'Tmpl_11', metadata: { cols: 8, rows: 8, accuracy: 'Merged' }, colors: ['#f26d21'], data: ['e7', '00', 'ff', '00', 'ff', '00', '00', 'e1'] },
            { id: 'Tmpl_12', metadata: { cols: 8, rows: 8, accuracy: 'Merged' }, colors: ['#31b52d'], data: ['81', '00', 'f9', '08', 'cf', '38', '08', '89'] },
            { id: 'Tmpl_13', metadata: { cols: 8, rows: 8, accuracy: 'Merged' }, colors: ['#c247a8'], data: ['89', '09', '09', '08', '08', '0f', '01', '81'] },
            {
                id: 'Tmpl_14', metadata: { cols: 35, rows: 32, vault: true }, colors: ['#c247a8'],
                data: [
                    '7ffffffff', '7ffffffff', '7ffffffff', '7ffffffff', '7ffffffff', '7ffffffff', '7ffffffff', '7ffffffff',
                    '7fc3fe1ff', '7fc3fe1ff', '7fc3fe1ff', '7fc3fe1ff', '00000000f', '00000000f', '00000000f', '00000000f',
                    '00000000f', '00000000f', '00000000f', '00000000f', '7fc3fe1ff', '7fc3fe1ff', '7fc3fe1ff', '7fc3fe1ff',
                    '7ffffffff', '7ffffffff', '7ffffffff', '7ffffffff', '7ffffffff', '7ffffffff', '7ffffffff', '7ffffffff'
                ]
            }
        ]
    },
    2: {
        name: 'Level 2: Wings',
        spawnRoom: 0,
        mapState: [
            '0,Tmpl_2,#4066e5,5,1,5,11,170,50', '1,Tmpl_3,#f26d21,6,2,6,0,290,50', '2,Tmpl_4,#31b52d,7,3,7,1,410,50', '3,Tmpl_5,#c247a8,13,4,8,2,530,50',
            '4,Tmpl_6,#4066e5,9,11,9,3,650,50', '5,Tmpl_7,#c247a8,0,6,0,16,170,130', '6,Tmpl_8,#31b52d,1,7,1,5,290,130', '7,Tmpl_9,#c247a8,2,8,2,6,410,130',
            '8,Tmpl_10,#c247a8,3,9,13,7,530,130', '9,Tmpl_11,#f26d21,4,15,4,8,650,130', '11,Tmpl_12,#31b52d,21,0,16,4,50,50', '13,Tmpl_13,#31b52d,8,20,3,21,530,210',
            '15,Tmpl_14,#f26d21,20,16,20,9,770,130', '16,Tmpl_15,#4066e5,11,5,21,15,50,130', '20,Tmpl_16,#4066e5,15,21,15,13,770,210', '21,Tmpl_17,#c247a8,16,13,11,20,50,210'
        ],
        templates: [
            { id: 'Tmpl_2', metadata: { width: 140, height: 96, cols: 46, rows: 32, accuracy: '100%' }, colors: ['#4066e5'], data: ['3fffffffffff', '3fffffffffff', '3fffffffffff', '3fffffffffff', '3f0020000000', '3f0020000000', '3f0020000000', '3f0020000000', '3f0020000000', '3f0020000000', '3f0020000000', '3f00207fffff', '3f00207fffff', '3f0020400000', '3f0020400000', '3f0020400000', '3f0020400000', '3f0020400000', '3f0020400000', '3f0020400000', '3f002043ffc0', '3f0020420000', '3f0020420000', '3f0020420000', '3f0020420000', '3f0020420000', '3f0020420000', '3f0020420000', '3f0000400001', '3f0000400001', '3f0000400001', '3f000040003f'] },
            { id: 'Tmpl_3', metadata: { width: 140, height: 96, cols: 46, rows: 32, accuracy: '100%' }, colors: ['#f26d21'], data: ['3fffffffffff', '3fffffffffff', '3fffffffffff', '3fffffffffff', '0003e0000000', '0003e0000000', '0003e0000000', '0003e0000000', '0003fffff840', '0003e0010040', '0003e0010040', '3f03e00107c0', '3f03e0400000', '0103e0400000', '0103e0400000', '0103e07fffff', '0103e001ffff', '0103e001ffff', '0103e001ffff', '0103e001ffff', '0103ff81ffff', '0103e081fc00', '0103e081fc00', '0103e081fc00', '0103e001fc30', '0103e001fc30', '0103e001fc30', '0103e07ffc30', '2103e07ffc00', '2103e001fc00', '2103e001fc00', '3f03e001ffff'] },
            { id: 'Tmpl_4', metadata: { width: 140, height: 96, cols: 46, rows: 32, accuracy: '100%' }, colors: ['#31b52d'], data: ['3fffffffffff', '3f0000000000', '3f0000000000', '3f0000000000', '000000000000', '000000000000', '000000000000', '000000000000', '0007ffffffff', '000400600000', '000400600000', '000400600000', '000400600000', '000400600000', '000400600000', '3ffc0061ffff', '3ffc1861f800', '3ffc1861f800', '3ffc1861f800', '3ffc1861f800', '3ffc1861f800', '3fc01861f800', '3fc01861f800', '3fc01861ffff', '00c21801ffff', '00c21801ffff', '00c21801ffff', '00c3f801ffff', '00001801ffff', '00001801ffff', '00001801ffff', '3fffffffffff'] },
            { id: 'Tmpl_5', metadata: { width: 140, height: 96, cols: 46, rows: 32, accuracy: '100%' }, colors: ['#c247a8'], data: ['3fffffffffff', '000020000000', '000020000000', '000020000000', '00f8007e0000', '00f8007e0000', '00f8007e0000', '00f8007e0000', '3fffffffffff', '000000000000', '000000000000', '000000000000', '000000000000', '000000000000', '000000000000', '3fffffffffff', '00000000003f', '00000000003f', '00000000003f', '00000000003f', '00000001fc3f', '000000000c00', '000000000c00', '3ffffffe0fc0', '3f001ffe0c00', '3f001ffe0c00', '3f001ffe0c00', '3f001ffe0c3f', '3f07fffe003f', '3f001ffe003f', '3f001ffe003f', '3f001ffe003f'] },
            { id: 'Tmpl_6', metadata: { width: 140, height: 96, cols: 46, rows: 32, accuracy: '100%' }, colors: ['#4066e5'], data: ['3fffffffffff', '00f80001ffff', '00f80001ffff', '00f80001ffff', '00001f800fff', '00001f800fff', '00001f800fff', '00001f800fff', '3ff81ffe003f', '00001ffe003f', '00001ffe003f', '00001ffe003f', '00001ffff03f', '00001ffff03f', '00001ffff03f', '3f001ffff03f', '3f0000c0003f', '3f0000c0003f', '3f0000c0003f', '3f0000c0003f', '3f07e0c1ffff', '0007e0c1ffff', '0007e0c1ffff', '0007e0c1ffff', '000000c0003f', '000000c0003f', '000000c0003f', '3ff800c0003f', '3f001ffe003f', '3f001ffe003f', '3f001ffe003f', '3f001ffe003f'] },
            { id: 'Tmpl_7', metadata: { width: 140, height: 96, cols: 46, rows: 32, accuracy: '100%' }, colors: ['#c247a8'], data: ['3f0000400001', '3f0000400001', '3f0000400001', '3f0000400001', '3f003041ffff', '3f003041ffc0', '3f003041ffc0', '3f003041ffc0', '3f0030400000', '3f0030400000', '3f0030400000', '3f00307fffff', '3f00307e003f', '3f00307e003f', '3f00307e003f', '3ff8307e003f', '3f0030000c00', '3f0030000c00', '3f0030000c00', '3f07ffffffc0', '3f07ffffffc0', '3f0030000c00', '3f0030000c00', '3f0030000c00', '3ff8007e003f', '3ff8007e003f', '3ff8007e003f', '3ff8007e003f', '3fffffffffff', '3fffffffffff', '3fffffffffff', '3fffffffffff'] },
            { id: 'Tmpl_8', metadata: { width: 140, height: 96, cols: 46, rows: 32, accuracy: '100%' }, colors: ['#31b52d'], data: ['3f03e001ffff', '3f03e001ffff', '3f03e001ffff', '3f03e001ffff', '3f000000003f', '00000000003f', '00000000003f', '00000000003f', '00000000003f', '00000000003f', '00000000003f', '3fffffffffff', '3f0400401800', '3f0400401800', '3f0400401800', '3f0400401800', '000410400000', '000410400000', '000410400000', '000410400000', '00041041ffff', '00041040183f', '00041040183f', '00041040183f', '3f001000003f', '3f001000003f', '3f001000003f', '3f001000003f', '3fffffffffff', '3fffffffffff', '3fffffffffff', '3fffffffffff'] },
            { id: 'Tmpl_9', metadata: { width: 140, height: 96, cols: 46, rows: 32, vault: true, accuracy: '100%' }, colors: ['#c247a8'], data: ['3fffffffffff', '3fffffffffff', '3fffffffffff', '3fffffffffff', '3fffffffffff', '3fffffffffff', '3fffffffffff', '3fffffffffff', '3ffc1ffe0fff', '3ffc1ffe0fff', '3ffc1ffe0fff', '3ffc1ffe0fff', '00000000001f', '00000000001f', '00000000001f', '00000000001f', '00000000001f', '00000000001f', '00000000001f', '00000000001f', '3ffc1ffe0fff', '3ffc1ffe0fff', '3ffc1ffe0fff', '3ffc1ffe0fff', '3fffffffffff', '3fffffffffff', '3fffffffffff', '3fffffffffff', '3fffffffffff', '3fffffffffff', '3fffffffffff', '3fffffffffff'] },
            { id: 'Tmpl_10', metadata: { width: 140, height: 96, cols: 46, rows: 32, accuracy: '100%' }, colors: ['#c247a8'], data: ['3f001ffe003f', '3f001ffe003f', '3f001ffe003f', '3f001ffe003f', '200000c00000', '200000c00000', '200000c00000', '200000c00000', '200600c00c00', '200600c00c00', '200600c00c00', '20ffffffffc0', '20ffffffffc0', '2007fffffc00', '2007fffffc00', '3f07fffffc3f', '3f07fffffc3f', '2007fffffc00', '2007fffffc00', '20ffffffffc0', '20ffffffffc0', '200600c00c00', '200600c00c00', '200600c00c00', '200000c00000', '200000c00000', '200000c00000', '200000c00000', '3ff800000fff', '3ff800000fff', '3ff800000fff', '3ff800000fff'] },
            { id: 'Tmpl_11', metadata: { width: 140, height: 96, cols: 46, rows: 32, accuracy: '100%' }, colors: ['#f26d21'], data: ['3f001ffe003f', '3f001ffe003f', '3f001ffe003f', '3f001ffe003f', '00000002083f', '00000002083f', '00000002083f', '00000002083f', '00ffff82083f', '00000082083f', '00000082083f', '00000082083f', '00000082083f', '00000082083f', '00000082083f', '3fffff82083f', '3fffff82083f', '00000002083f', '00000002083f', '00000002083f', '0003fffe083f', '00020000083f', '00020000083f', '00020000083f', '0003fffff83f', '00000000003f', '00000000003f', '00000000003f', '3fffffffffff', '3fffffffffff', '3fffffffffff', '3fffffffffff'] },
            { id: 'Tmpl_12', metadata: { width: 140, height: 96, cols: 46, rows: 32, accuracy: '100%' }, colors: ['#31b52d'], data: ['3fffffffffff', '3fffffffffff', '3fffffffffff', '3fffffffffff', '3f000000003f', '3f000000003f', '3f000000003f', '3f000000003f', '3f000000003f', '3f000000003f', '3f000000003f', '3f000000003f', '3f000000003f', '3f000000003f', '3f000000003f', '3f000000003f', '3f000000003f', '3f000000003f', '3f000000003f', '3f000000003f', '3f000000003f', '3f000000003f', '3f000000003f', '3f000000003f', '3f000000003f', '3f000000003f', '3f000000003f', '3f000000003f', '3ffc00c00fff', '3ffc00c00fff', '3ffc00c00fff', '3ffc00c00fff'] },
            { id: 'Tmpl_13', metadata: { width: 140, height: 96, cols: 46, rows: 32, accuracy: '100%' }, colors: ['#31b52d'], data: ['3ff800000fff', '3ff800000fff', '3ff800000fff', '3ff800000fff', '3f000000003f', '3f000000003f', '3f000000003f', '3f000000003f', '3f000000003f', '3f000000003f', '3f000000003f', '3f000000003f', '3f000000003f', '3f000000003f', '3f000000003f', '3f000000003f', '3f000000003f', '3f0000000000', '3f0000000000', '3f0000000000', '3f0000000000', '3f0000000000', '3f0000000000', '3f0000000000', '3f000000003f', '3f000000003f', '3f000000003f', '3f000000003f', '3fffffffffff', '3fffffffffff', '3fffffffffff', '3fffffffffff'] },
            { id: 'Tmpl_14', metadata: { width: 140, height: 96, cols: 46, rows: 32, accuracy: '100%' }, colors: ['#f26d21'], data: ['3fffffffffff', '3fffffffffff', '3fffffffffff', '3fffffffffff', '3f0000000000', '3f0000000000', '3f0000000000', '3f0000000000', '3f0000000000', '3f0000000000', '3f0000000000', '3f0000000000', '3f0000000000', '3f0000000000', '3f0000000000', '3f00007fffff', '3f00007e0000', '3f00007e0000', '3f00007e0000', '3f00007e0000', '3f00007e0000', '3f00007e0000', '3f00007e0000', '3f00007e0000', '3f00007e0000', '3f00007e0000', '3f00007e0000', '3f00007e0000', '3f00007e003f', '3f00007e003f', '3f00007e003f', '3f00007e003f'] },
            { id: 'Tmpl_15', metadata: { width: 140, height: 96, cols: 46, rows: 32, accuracy: '100%' }, colors: ['#4066e5'], data: ['3ffc00c00fff', '3ffc00c00fff', '3ffc00c00fff', '3ffc00c00fff', '000000c0003f', '000000c0003f', '000000c0003f', '000000c0003f', '000000c0003f', '000000c0003f', '000000c0003f', '000000c0003f', '000000c0003f', '000000c0003f', '000000c0003f', '3fffffc0003f', '00000000003f', '00000000003f', '00000000003f', '00000000003f', '00000000003f', '00000000003f', '00000000003f', '00000000003f', '00000000003f', '00000000003f', '00000000003f', '00000000003f', '3fffffffffff', '3fffffffffff', '3fffffffffff', '3fffffffffff'] },
            { id: 'Tmpl_16', metadata: { width: 140, height: 96, cols: 46, rows: 32, accuracy: '100%' }, colors: ['#4066e5'], data: ['3f00007e003f', '3f00007e003f', '3f00007e003f', '3f00007e003f', '3f00007e003f', '3f000000003f', '3f000000003f', '3f000000003f', '3f000000003f', '3f000000003f', '3f000000003f', '3f000000003f', '3f0000000000', '3f0000000000', '3f0000000000', '3f0000000000', '3f0000000000', '000000000000', '000000000000', '000000000000', '00000000003f', '00000000003f', '00000000003f', '00000000003f', '3f000000003f', '3f000000003f', '3f000000003f', '3f000000003f', '3fffffffffff', '3fffffffffff', '3fffffffffff', '3fffffffffff'] },
            { id: 'Tmpl_17', metadata: { width: 140, height: 96, cols: 46, rows: 32, accuracy: '100%' }, colors: ['#c247a8'], data: ['3fffffffffff', '3fffffffffff', '3fffffffffff', '3fffffffffff', '3f000000003f', '3f000000003f', '3f000000003f', '3f000000003f', '3f000000003f', '3f000000003f', '3f000000003f', '3f000000003f', '00000000003f', '00000000003f', '00000000003f', '00000000003f', '00000000003f', '00000000003f', '00000000003f', '00000000003f', '3f000000003f', '3f000000003f', '3f000000003f', '3f000000003f', '3f000000003f', '3f000000003f', '3f000000003f', '3f000000003f', '3fffffffffff', '3fffffffffff', '3fffffffffff', '3fffffffffff'] }
        ]
    },
    3: {
        name: 'Level 3: Adventure',
        spawnRoom: 34,
        mapState: [
            '1,Tmpl_2,#c247a8,,,6,,170,50',
            '6,Tmpl_3,#f26d21,1,,35,,170,130',
            '16,Tmpl_4,#4066e5,35,25,21,26,170,290',
            '18,Tmpl_2,#f26d21,,,23,,410,290',
            '21,Tmpl_6,#4066e5,16,22,26,22,170,370',
            '22,Tmpl_7,#4066e5,25,21,27,21,290,370',
            '23,Tmpl_8,#f26d21,18,,28,23,410,370',
            '25,Tmpl_9,#4066e5,,26,22,16,290,290',
            '26,Tmpl_10,#4066e5,21,16,,25,50,290',
            '27,Tmpl_11,#31b52d,22,28,,29,290,450',
            '28,Tmpl_11,#31b52d,23,29,,27,410,450',
            '29,Tmpl_13,#f26d21,,27,34,28,170,450',
            '34,Tmpl_14,#f26d21,29,,,,170,530',
            '35,Tmpl_8,#ffffff,6,,16,,170,210'
        ],
        templates: [
            { id: 'Tmpl_2', metadata: { width: 320, height: 193, cols: 40, rows: 24, accuracy: '100%' }, colors: ['#c247a8'], data: ['ffffffffff', 'ffffffffff', 'c000000003', 'c000000003', 'c000000003', 'c000000003', 'c000000003', 'c000000003', 'c000000003', 'c000000003', 'c000000003', 'c000000003', 'c000000003', 'c000000003', 'c000000003', 'c000000003', 'c000000003', 'c000000003', 'c000000003', 'c000000003', 'c000000003', 'c000000003', 'ffff00ffff', 'ffff00ffff'] },
            { id: 'Tmpl_3', metadata: { width: 320, height: 193, cols: 40, rows: 24, accuracy: '100%' }, colors: ['#f26d21'], data: ['ffff00ffff', 'ffff00ffff', 'c000000003', 'c000000003', 'c000000003', 'c000000003', 'c000000003', 'c000000003', 'c000000003', 'c000000003', 'c000000003', 'c000000003', 'c000000003', 'c000000003', 'c000000003', 'c000000003', 'c000000003', 'c000000003', 'c000000003', 'c000000003', 'c000000003', 'c000000003', 'ffff00ffff', 'ffff00ffff'] },
            { id: 'Tmpl_4', metadata: { width: 320, height: 193, cols: 40, rows: 24, accuracy: '100%' }, colors: ['#4066e5'], data: ['ffff00ffff', 'ffff00ffff', '00c300c300', '00c300c300', '00c300c300', '00c300c300', 'f0c3c3c30f', 'f0c3c3c30f', 'f0c3c3c30f', 'f0c3c3c30f', 'f0c000030f', 'f0c000030f', 'f0c000030f', 'f0c000030f', 'ffffc3ffff', 'ffffc3ffff', 'ffffc3ffff', 'ffffc3ffff', '0300c300c0', '0300c300c0', '0300c300c0', '0300c300c0', 'f33fc3fccf', 'f33fc3fccf'] },
            { id: 'Tmpl_5', metadata: { width: 320, height: 193, cols: 40, rows: 24, accuracy: '100%' }, colors: ['#f26d21'], data: ['ffffffffff', 'ffffffffff', 'c000000003', 'c000000003', 'c000000003', 'c000000003', 'c000000003', 'c000000003', 'c000000003', 'c000000003', 'c000000003', 'c000000003', 'c000000003', 'c000000003', 'c000000003', 'c000000003', 'c000000003', 'c000000003', 'c000000003', 'c000000003', 'c000000003', 'c000000003', 'ffff00ffff', 'ffff00ffff'] },
            { id: 'Tmpl_6', metadata: { width: 320, height: 193, cols: 40, rows: 24, accuracy: '100%' }, colors: ['#4066e5'], data: ['f33fc3fccf', 'f33fc3fccf', '0303c3c0c0', '0303c3c0c0', '0303c3c0c0', '0303c3c0c0', 'fff3c3cfff', 'fff3c3cfff', 'fff3c3cfff', 'fff3c3cfff', '0033c3cc00', '0033c3cc00', '0033c3cc00', '0033c3cc00', 'f333c3cccf', 'f333c3cccf', 'f333c3cccf', 'f333c3cccf', '033300ccc0', '033300ccc0', '033300ccc0', '033300ccc0', 'ff3300ccff', 'ff3300ccff'] },
            { id: 'Tmpl_7', metadata: { width: 320, height: 193, cols: 40, rows: 24, accuracy: '100%' }, colors: ['#4066e5'], data: ['ff333cccff', 'ff333cccff', '033300ccc0', '033300ccc0', '033300ccc0', '033300ccc0', 'f333ffcccf', 'f333ffcccf', 'f333ffcccf', 'f333ffcccf', '0330000cc0', '0330000cc0', '0330000cc0', '0330000cc0', 'ff3ffffcff', 'ff3ffffcff', 'ff3ffffcff', 'ff3ffffcff', '0000000000', '0000000000', '0000000000', '0000000000', 'ffff00ffff', 'ffff00ffff'] },
            { id: 'Tmpl_8', metadata: { width: 320, height: 193, cols: 40, rows: 24, accuracy: '100%', castle: true }, colors: ['#f26d21'], data: ['ffea8157ff', 'ffea8157ff', 'c03f81fc03', 'c03f81fc03', 'c03f81fc03', 'c03f81fc03', 'c03ffffc03', 'c03ffffc03', 'c03ffffc03', 'c03ffffc03', 'c00ffff003', 'c00ffff003', 'c00ffff003', 'c00ffff003', 'c00fc3f003', 'c00fc3f003', 'c00fc3f003', 'c00fc3f003', 'c000000003', 'c000000003', 'c000000003', 'c000000003', 'ffff00ffff', 'ffff00ffff'] },
            { id: 'Tmpl_9', metadata: { width: 320, height: 193, cols: 40, rows: 24, accuracy: '100%' }, colors: ['#4066e5'], data: ['ffffffffff', 'ffffffffff', '0000000000', '0000000000', '0000000000', '0000000000', 'ffcffff3ff', 'ffcffff3ff', 'ffcffff3ff', 'ffcffff3ff', 'f0003c000f', 'f0003c000f', 'f0003c000f', 'f0003c000f', 'f3ff3cffcf', 'f3ff3cffcf', 'f3ff3cffcf', 'f3ff3cffcf', '03033cc0c0', '03033cc0c0', '03033cc0c0', '03033cc0c0', 'ff333cccff', 'ff333cccff'] },
            { id: 'Tmpl_10', metadata: { width: 320, height: 193, cols: 40, rows: 24, accuracy: '100%' }, colors: ['#4066e5'], data: ['ff3300ccff', 'ff3300ccff', '030300c0c0', '030300c0c0', '030300c0c0', '030300c0c0', 'f3ff00ffcf', 'f3ff00ffcf', 'f3ff00ffcf', 'f3ff00ffcf', 'f00000000f', 'f00000000f', 'f00000000f', 'f00000000f', 'ff000000ff', 'ff000000ff', 'ff000000ff', 'ff000000ff', '03000000c0', '03000000c0', '03000000c0', '03000000c0', 'ffffffffff', 'ffffffffff'] },
            { id: 'Tmpl_11', metadata: { width: 320, height: 193, cols: 40, rows: 24, accuracy: '100%' }, colors: ['#31b52d'], data: ['ffff00ffff', 'ffff00ffff', '0000000000', '0000000000', '0000000000', '0000000000', '0000000000', '0000000000', '0000000000', '0000000000', '0000000000', '0000000000', '0000000000', '0000000000', '0000000000', '0000000000', '0000000000', '0000000000', '0000000000', '0000000000', '0000000000', '0000000000', 'ffffffffff', 'ffffffffff'] },
            { id: 'Tmpl_12', metadata: { width: 320, height: 193, cols: 40, rows: 24, accuracy: '100%' }, colors: ['#31b52d'], data: ['ffff00ffff', 'ffff00ffff', '0000000000', '0000000000', '0000000000', '0000000000', '0000000000', '0000000000', '0000000000', '0000000000', '0000000000', '0000000000', '0000000000', '0000000000', '0000000000', '0000000000', '0000000000', '0000000000', '0000000000', '0000000000', '0000000000', '0000000000', 'ffffffffff', 'ffffffffff'] },
            { id: 'Tmpl_13', metadata: { width: 320, height: 193, cols: 40, rows: 24, accuracy: '100%' }, colors: ['#f26d21'], data: ['ffffffffff', 'ffffffffff', '0000000000', '0000000000', '0000000000', '0000000000', '0000000000', '0000000000', '0000000000', '0000000000', '0000000000', '0000000000', '0000000000', '0000000000', '0000000000', '0000000000', '0000000000', '0000000000', '0000000000', '0000000000', '0000000000', '0000000000', 'ffff00ffff', 'ffff00ffff'] },
            { id: 'Tmpl_14', metadata: { width: 320, height: 193, cols: 40, rows: 24, accuracy: '100%' }, colors: ['#f26d21'], data: ['ffff00ffff', 'ffff00ffff', 'c000000003', 'c000000003', 'c000000003', 'c000000003', 'c000000003', 'c000000003', 'c000000003', 'c000000003', 'c000000003', 'c000000003', 'c000000003', 'c000000003', 'c000000003', 'c000000003', 'c000000003', 'c000000003', 'c000000003', 'c000000003', 'c000000003', 'c000000003', 'ffffffffff', 'ffffffffff'] }
        ]
    }
};

/**
 * Decodes hex-packed room template rows into 2D binary matrices (0 = floor, 1 = wall).
 * Supports both hex-string rows and already-decoded number arrays.
 */
export function decodeTemplates(templates) {
    return templates.map(t => {
        const cols = t.metadata.cols;
        const decData = t.data.map(row => {
            if (Array.isArray(row)) return row.slice(0, cols).map(Number);
            let bits = row.split('').map(h => parseInt(h, 16).toString(2).padStart(4, '0')).join('');
            bits = bits.substring(bits.length - cols);
            return bits.split('').map(Number);
        });
        return {
            ...t,
            metadata: { ...t.metadata },
            colors: Array.isArray(t.colors) ? [...t.colors] : ['#ffffff'],
            data: decData
        };
    });
}

/**
 * Encodes a 2D binary matrix into right-aligned hex strings (compatible with decodeTemplates).
 */
export function encodeTemplateDataToHex(data, cols) {
    const hexLen = Math.max(1, Math.ceil(cols / 4));
    return data.map(row => {
        const binStr = row.join('') || '0';
        return BigInt('0b' + binStr).toString(16).padStart(hexLen, '0');
    });
}

/**
 * Decodes CSV map state strings ("id,templateId,color,n,e,s,w[,edX,edY]") into room objects.
 */
export function decodeMapState(mapStateArray) {
    return mapStateArray.map(row => {
        if (typeof row === 'object' && row !== null) return { ...row };
        const parts = row.split(',');
        const parse = v => (v !== '' && v !== undefined && v !== 'null') ? parseInt(v, 10) : null;
        return {
            id: parse(parts[0]),
            templateId: parts[1],
            color: parts[2],
            n: parse(parts[3]),
            e: parse(parts[4]),
            s: parse(parts[5]),
            w: parse(parts[6]),
            edX: parse(parts[7]),
            edY: parse(parts[8])
        };
    });
}

/**
 * Encodes room node objects into CSV strings.
 */
export function encodeMapStateToCsv(nodes, includeCoords = false) {
    const val = v => (v === null || v === undefined ? '' : v);
    return nodes.map(n => {
        const base = `${n.id},${n.templateId},${n.color},${val(n.n)},${val(n.e)},${val(n.s)},${val(n.w)}`;
        if (includeCoords && n.edX !== null && n.edX !== undefined && n.edY !== null && n.edY !== undefined) {
            return `${base},${Math.round(n.edX)},${Math.round(n.edY)}`;
        }
        return base;
    });
}

/**
 * Builds the upscaled 140x96 tile grids for every room in a level.
 * Places vault barriers/receptacles (Levels 1-2) or castle portcullis gates (Level 3).
 */
export function buildMaze(mapState, decodedTemplates, levelId) {
    const maze = {};
    let vaultRoomId = null;

    if (levelId === 3) {
        vaultRoomId = 1;
    } else {
        const vaultNode = mapState.find(m => {
            const t = decodedTemplates.find(tmpl => tmpl.id === m.templateId);
            return Boolean(t && (t.vault || (t.metadata && t.metadata.vault)));
        });
        vaultRoomId = vaultNode ? vaultNode.id : null;
    }

    mapState.forEach(roomState => {
        const template = decodedTemplates.find(t => t.id === roomState.templateId);
        const roomGrid = [];
        for (let r = 0; r < ROOM_ROWS; r++) {
            roomGrid[r] = new Array(ROOM_COLS);
            for (let c = 0; c < ROOM_COLS; c++) {
                if (template && template.data.length > 0 && template.data[0].length > 0) {
                    const tRows = template.data.length;
                    const tCols = template.data[0].length;
                    const sourceR = Math.floor(r * tRows / ROOM_ROWS);
                    const sourceC = Math.floor(c * tCols / ROOM_COLS);

                    const isCastle = Boolean(template.castle || (template.metadata && template.metadata.castle));
                    // Castle portcullis spans rows 6..13, cols 18..21 so opening the gate
                    // connects the south entrance (rows 14..17) through to the north exit (rows 0..5).
                    if (isCastle && sourceR >= 6 && sourceR <= 13 && sourceC >= 18 && sourceC <= 21) {
                        roomGrid[r][c] = GATE_CLOSED;
                    } else {
                        roomGrid[r][c] = template.data[sourceR][sourceC];
                    }
                } else {
                    roomGrid[r][c] = EMPTY;
                }
            }
        }
        maze[roomState.id] = roomGrid;
    });

    if (vaultRoomId !== null && levelId !== 3 && maze[vaultRoomId]) {
        const vault = maze[vaultRoomId];
        const placeObj = (type, x, y, w, h) => {
            for (let r = y; r < y + h; r++) {
                for (let c = x; c < x + w; c++) {
                    vault[r][c] = type;
                }
            }
        };

        // Orange Barrier (Hollow Box)
        placeObj(BARRIER_1, 36, 36, 68, 4);
        placeObj(BARRIER_1, 36, 56, 68, 4);
        placeObj(BARRIER_1, 36, 40, 4, 16);
        placeObj(BARRIER_1, 100, 40, 4, 16);

        // Green Barrier (Hollow Box behind Orange)
        placeObj(BARRIER_2, 104, 36, 20, 4);
        placeObj(BARRIER_2, 104, 56, 20, 4);
        placeObj(BARRIER_2, 104, 40, 4, 16);
        placeObj(BARRIER_2, 120, 40, 4, 16);

        // 4 Star Receptacles
        placeObj(DEPOSIT, 40, 24, 12, 12);
        placeObj(DEPOSIT, 88, 24, 12, 12);
        placeObj(DEPOSIT, 40, 60, 12, 12);
        placeObj(DEPOSIT, 88, 60, 12, 12);

        // Vase Win Receptacle (Inside Green Barrier)
        placeObj(WIN_DEPOSIT, 108, 40, 12, 16);
    }

    return { maze, vaultRoomId };
}

export function isAreaClear(maze, roomId, cx, cy, rad = 1) {
    const grid = maze[roomId];
    if (!grid) return false;
    for (let y = cy - rad; y <= cy + rad; y++) {
        for (let x = cx - rad; x <= cx + rad; x++) {
            if (x < 0 || x >= ROOM_COLS || y < 0 || y >= ROOM_ROWS) return false;
            if (grid[y][x] !== EMPTY) return false;
        }
    }
    return true;
}

export function findValidSpawn(maze, roomId, reqRad = 1, avoidX = -1, avoidY = -1, avoidDist = 0) {
    const cx = 70;
    const cy = 48;
    for (let rad = 0; rad < 60; rad += 2) {
        for (let angle = 0; angle < Math.PI * 2; angle += Math.PI / 4) {
            const tx = Math.floor(cx + Math.cos(angle) * rad);
            const ty = Math.floor(cy + Math.sin(angle) * rad);
            if (avoidDist > 0 && Math.hypot(tx - avoidX, ty - avoidY) < avoidDist) continue;
            if (isAreaClear(maze, roomId, tx, ty, reqRad)) return { x: tx, y: ty };
        }
    }
    for (let y = 5; y < ROOM_ROWS - 5; y++) {
        for (let x = 5; x < ROOM_COLS - 5; x++) {
            if (avoidDist > 0 && Math.hypot(x - avoidX, y - avoidY) < avoidDist) continue;
            if (isAreaClear(maze, roomId, x, y, reqRad)) return { x, y };
        }
    }
    return { x: 70, y: 48 };
}

/**
 * Initializes a fresh game state for a built-in level (1, 2, or 3)
 * or a custom playtest level configuration object ({ name, spawnRoom, templates, mapState }).
 */
export function createGameState(levelId = 1, rng = Math.random) {
    const isCustom = typeof levelId === 'object' && levelId !== null &&
        Array.isArray(levelId.templates) && Array.isArray(levelId.mapState);
    const lvlId = isCustom ? (levelId.levelId ?? 'custom') : (LEVELS[levelId] ? Number(levelId) : 1);
    const rawLvl = isCustom ? levelId : LEVELS[lvlId];

    const templates = decodeTemplates(rawLvl.templates);
    const mapState = decodeMapState(rawLvl.mapState);
    const { maze, vaultRoomId } = buildMaze(mapState, templates, lvlId);

    const hasSpawnRoom = mapState.some(m => m.id === rawLvl.spawnRoom);
    const currentRoomId = hasSpawnRoom ? rawLvl.spawnRoom : (mapState[0] ? mapState[0].id : 0);
    const hasVaultMechanics = vaultRoomId !== null && lvlId !== 3;
    const goalRoomId = lvlId === 3
        ? 1
        : (isCustom && !hasVaultMechanics ? (mapState.some(m => m.id === 1) ? 1 : currentRoomId) : vaultRoomId);

    const pSpawn = findValidSpawn(maze, currentRoomId, 1);
    const player = {
        roomId: currentRoomId,
        x: pSpawn.x,
        y: pSpawn.y,
        inventory: null,
        deposited: 0,
        mTouch: false,
        mTouchAt: -Infinity
    };

    const items = [];
    const coffins = [];
    const mummies = [];
    const ghosts = [];

    // Spawn the starting Key in the spawn room away from the player
    const keySpawn = findValidSpawn(maze, currentRoomId, 1, player.x, player.y, 8);
    items.push({ roomId: currentRoomId, x: keySpawn.x, y: keySpawn.y, type: KEY });

    const addGhost = (roomId, x, y) => {
        ghosts.push({ roomId, x, y, vx: 1, vy: 1, carrying: null, pickupCooldown: 0 });
    };

    let placements = [];
    if (lvlId === 1) {
        const g1 = findValidSpawn(maze, 17, 1); addGhost(17, g1.x, g1.y);
        const g2 = findValidSpawn(maze, 10, 1); addGhost(10, g2.x, g2.y);
        const g3 = findValidSpawn(maze, 3, 1); addGhost(3, g3.x, g3.y);
        placements = [
            { roomId: 4, item: STAR }, { roomId: 11, item: STAR },
            { roomId: 20, item: STAR }, { roomId: 29, item: STAR },
            { roomId: 2, item: RING }, { roomId: 19, item: MAGNET },
            { roomId: 10, item: VASE }, { roomId: 12, item: STONE },
            { roomId: 9, item: 'Mummy' }, { roomId: 27, item: 'Mummy' },
            { roomId: 28, item: 'Mummy' }, { roomId: 30, item: 'Mummy' }
        ];
    } else {
        const validRooms = mapState
            .map(m => m.id)
            .filter(id => id !== vaultRoomId && id !== currentRoomId);
        // Fisher-Yates shuffle using injectable rng
        for (let i = validRooms.length - 1; i > 0; i--) {
            const j = Math.floor(rng() * (i + 1));
            [validRooms[i], validRooms[j]] = [validRooms[j], validRooms[i]];
        }

        const ghostCount = Math.min(3, validRooms.length);
        for (let gi = 0; gi < ghostCount; gi++) {
            const gSpot = findValidSpawn(maze, validRooms[gi], 1);
            addGhost(validRooms[gi], gSpot.x, gSpot.y);
        }

        const placementRooms = validRooms.length > 0 ? validRooms : mapState.map(m => m.id);
        let rIdx = 0;
        const getR = () => placementRooms[rIdx++ % placementRooms.length];

        // Level 3 (and non-vault custom maps) has no Vault deposit mechanic, so replace the 4 useless Stars
        // with an extra Stone + 3 empty coffins while keeping the 12-coffin exploration pool intact.
        const coffinPool = hasVaultMechanics
            ? [STAR, STAR, STAR, STAR, RING, MAGNET, VASE, STONE, 'Mummy', 'Mummy', 'Mummy', 'Mummy']
            : [RING, MAGNET, VASE, STONE, STONE, null, null, null, 'Mummy', 'Mummy', 'Mummy', 'Mummy'];

        if (placementRooms.length > 0) {
            coffinPool.forEach(item => {
                placements.push({ roomId: getR(), item });
            });
        }
    }

    placements.forEach(p => {
        const rm = mapState.find(m => m.id === p.roomId);
        if (rm) {
            const tmpl = templates.find(t => t.id === rm.templateId);
            const isCastle = Boolean(tmpl && (tmpl.castle || (tmpl.metadata && tmpl.metadata.castle)));
            const spot = isCastle
                ? findValidSpawn(maze, p.roomId, 1, 70, 48, 24)
                : findValidSpawn(maze, p.roomId, 1);
            coffins.push({ roomId: p.roomId, x: spot.x, y: spot.y, isOpen: false, content: p.item });
        }
    });

    const levelName = rawLvl.name || (isCustom ? 'Custom Playtest Map' : `Level ${lvlId}`);
    const objectiveHint = lvlId === 3
        ? 'Find the Key, unlock the Castle, and bring the Vase to Room 1!'
        : (isCustom && !hasVaultMechanics
            ? `Playtesting ${levelName}! Find the Vase and bring it to Room ${goalRoomId}.`
            : `Loaded ${levelName}! Find the Key and open Coffins.`);

    return {
        levelId: lvlId,
        isCustom,
        levelName,
        mapState,
        templates,
        maze,
        vaultRoomId,
        goalRoomId,
        currentRoomId,
        player,
        items,
        coffins,
        mummies,
        ghosts,
        isGameOver: false,
        hasWon: false,
        message: objectiveHint,
        messageColor: '#FFD700'
    };
}

/**
 * Castle gates open whenever the Key is inside the castle room
 * (held by the player, carried by a ghost, or resting on the floor).
 */
export function isGateOpen(state, roomId) {
    if (state.player && state.player.inventory === KEY && state.player.roomId === roomId) {
        return true;
    }
    if (state.ghosts.some(g => g.roomId === roomId && g.carrying === KEY)) {
        return true;
    }
    if (state.items.some(i => i.roomId === roomId && i.type === KEY)) {
        return true;
    }
    return false;
}

export function replaceAllTiles(maze, roomId, target, replace) {
    const grid = maze[roomId];
    if (!grid) return;
    for (let r = 0; r < ROOM_ROWS; r++) {
        for (let c = 0; c < ROOM_COLS; c++) {
            if (grid[r][c] === target) grid[r][c] = replace;
        }
    }
}

export function depositStar(state) {
    state.player.inventory = null;
    state.player.deposited++;

    if (state.player.deposited >= 4) {
        replaceAllTiles(state.maze, state.vaultRoomId, BARRIER_1, EMPTY);
        replaceAllTiles(state.maze, state.vaultRoomId, BARRIER_2, EMPTY);
        state.message = 'Vault fully open! Bring the Vase inside to win!';
        state.messageColor = '#48bb78';
    } else {
        state.message = `Star Deposited! (${state.player.deposited}/4)`;
        state.messageColor = '#00FFFF';
    }
}

export function isMovementAllowed(state, nx, ny, roomId) {
    const rad = 1.0;
    let hitBarrier1 = false;
    let hitBarrier2 = false;
    let hitWin = false;
    let hitDeposit = false;
    let blocked = false;
    const grid = state.maze[roomId];

    for (let y = Math.floor(ny - rad); y <= Math.ceil(ny + rad); y++) {
        for (let x = Math.floor(nx - rad); x <= Math.ceil(nx + rad); x++) {
            if (x < 0 || x >= ROOM_COLS || y < 0 || y >= ROOM_ROWS) continue;
            if (!grid || !grid[y]) {
                blocked = true;
                continue;
            }
            const t = grid[y][x];
            if (t === WALL) blocked = true;
            if (t === GATE_CLOSED && !isGateOpen(state, roomId)) blocked = true;
            if (t === BARRIER_1) { hitBarrier1 = true; blocked = true; }
            if (t === BARRIER_2) { hitBarrier2 = true; blocked = true; }
            if (t === WIN_DEPOSIT) { hitWin = true; blocked = true; }
            if (t === DEPOSIT) { hitDeposit = true; blocked = true; }

            const coffinHit = state.coffins.find(
                c => c.roomId === roomId && !c.isOpen && Math.abs(c.x - x) < 4 && Math.abs(c.y - y) < 4
            );
            if (coffinHit) blocked = true;
        }
    }

    if (roomId === state.vaultRoomId && state.levelId !== 3) {
        if (state.player.inventory === STAR && (hitBarrier1 || hitDeposit) && state.player.deposited < 4) {
            depositStar(state);
            return { allowed: false, sound: 'deposit', depositedStar: true, won: false };
        }
        if (state.player.inventory === VASE && hitWin && state.player.deposited >= 4) {
            state.player.inventory = null;
            state.hasWon = true;
            state.message = 'YOU PLACED THE VASE! YOU ESCAPED! YOU WIN!';
            state.messageColor = '#FFD700';
            return { allowed: false, sound: 'win', depositedStar: false, won: true };
        }
    }

    return { allowed: !blocked, sound: null, depositedStar: false, won: false };
}

export function getRandomWarp(state, isPlayer = false, rng = Math.random) {
    const validRoomIds = state.mapState.map(m => m.id);
    const randomRoomId = validRoomIds[Math.floor(rng() * validRoomIds.length)];
    const spot = findValidSpawn(state.maze, randomRoomId, 1);
    if (isPlayer) {
        state.message = 'Warped into a random room!';
        state.messageColor = '#31b52d';
    }
    return { roomId: randomRoomId, x: spot.x, y: spot.y, warped: true };
}

export function handleTransition(state, entity, nx, ny, isPlayer = false, rng = Math.random) {
    const room = state.mapState.find(m => m.id === entity.roomId);
    if (!room) return { roomId: entity.roomId, x: nx, y: ny, warped: false };

    let nextRoomId = entity.roomId;
    let finalX = nx;
    let finalY = ny;

    if (nx < 0) {
        if (room.w === null || room.w === undefined) return getRandomWarp(state, isPlayer, rng);
        nextRoomId = room.w;
        finalX = ROOM_COLS + nx;
    } else if (nx >= ROOM_COLS) {
        if (room.e === null || room.e === undefined) return getRandomWarp(state, isPlayer, rng);
        nextRoomId = room.e;
        finalX = nx - ROOM_COLS;
    }

    if (ny < 0) {
        if (room.n === null || room.n === undefined) return getRandomWarp(state, isPlayer, rng);
        nextRoomId = room.n;
        finalY = ROOM_ROWS + ny;
    } else if (ny >= ROOM_ROWS) {
        if (room.s === null || room.s === undefined) return getRandomWarp(state, isPlayer, rng);
        nextRoomId = room.s;
        finalY = ny - ROOM_ROWS;
    }

    return { roomId: nextRoomId, x: finalX, y: finalY, warped: false };
}

export function checkMummyCollision(state, mummy, nowMs = 0) {
    if (state.isGameOver || state.hasWon) return { event: 'none', sound: null };
    if (mummy.roomId !== state.currentRoomId) return { event: 'none', sound: null };
    if (Math.hypot(mummy.x - state.player.x, mummy.y - state.player.y) >= 4) {
        return { event: 'none', sound: null };
    }

    if (state.player.inventory === RING) {
        return { event: 'immune', sound: null };
    }
    if (state.player.inventory === STONE) {
        state.mummies = state.mummies.filter(mu => mu !== mummy);
        state.message = 'You smashed a Mummy with the Stone!';
        state.messageColor = '#00FFFF';
        return { event: 'smashed', sound: 'hit' };
    }

    if (!state.player.mTouch) {
        state.player.mTouch = true;
        state.player.mTouchAt = nowMs;
        state.message = 'Mummy touched you! RUN!';
        state.messageColor = '#FFD700';
        return { event: 'touched', sound: 'hit' };
    }

    if (nowMs - state.player.mTouchAt < MUMMY_TOUCH_GRACE_MS) {
        return { event: 'grace', sound: null };
    }

    state.isGameOver = true;
    state.message = 'A Mummy killed you! GAME OVER.';
    state.messageColor = '#FF4500';
    return { event: 'killed', sound: 'hit' };
}

function applyPlayerPosition(state, next, nowMs, sounds) {
    if (next.roomId !== state.currentRoomId) {
        state.player.mTouch = false;
        state.player.mTouchAt = -Infinity;
    }

    state.currentRoomId = next.roomId;
    state.player.roomId = next.roomId;
    state.player.x = next.x;
    state.player.y = next.y;

    const hitMummy = state.mummies.find(
        m => m.roomId === state.currentRoomId && Math.hypot(m.x - state.player.x, m.y - state.player.y) < 4
    );
    if (hitMummy) {
        const res = checkMummyCollision(state, hitMummy, nowMs);
        if (res.sound) sounds.push(res.sound);
    }

    const goalId = state.goalRoomId ?? 1;
    if ((state.levelId === 3 || (state.isCustom && state.vaultRoomId === null)) &&
        state.currentRoomId === goalId && state.player.inventory === VASE) {
        state.hasWon = true;
        state.player.inventory = null;
        state.message = `YOU BROUGHT THE CHALICE TO ROOM ${goalId}! YOU WIN!`;
        state.messageColor = '#FFD700';
        sounds.push('win');
    }
}

export function movePlayer(state, dx, dy, nowMs = 0, rng = Math.random) {
    if (state.isGameOver || state.hasWon) return { moved: false, sounds: [], warped: false };
    const sounds = [];
    let moved = false;
    let warped = false;

    if (dx !== 0) {
        const nextX = handleTransition(state, state.player, state.player.x + dx, state.player.y, true, rng);
        const checkX = isMovementAllowed(state, nextX.x, nextX.y, nextX.roomId);
        if (checkX.sound) sounds.push(checkX.sound);
        if (checkX.allowed) {
            if (nextX.warped) { warped = true; sounds.push('open'); }
            applyPlayerPosition(state, nextX, nowMs, sounds);
            moved = true;
        }
    }

    if (dy !== 0 && !state.isGameOver && !state.hasWon) {
        const nextY = handleTransition(state, state.player, state.player.x, state.player.y + dy, true, rng);
        const checkY = isMovementAllowed(state, nextY.x, nextY.y, nextY.roomId);
        if (checkY.sound) sounds.push(checkY.sound);
        if (checkY.allowed) {
            if (nextY.warped) { warped = true; sounds.push('open'); }
            applyPlayerPosition(state, nextY, nowMs, sounds);
            moved = true;
        }
    }

    return { moved, sounds, warped };
}

export function performAction(state) {
    if (state.isGameOver || state.hasWon) return { action: 'ignored', sound: null };

    const itemIdx = state.items.findIndex(
        i => i.roomId === state.currentRoomId && Math.hypot(i.x - state.player.x, i.y - state.player.y) < 5
    );
    if (itemIdx !== -1) {
        const item = state.items[itemIdx];
        const oldInv = state.player.inventory;
        state.player.inventory = item.type;
        state.items.splice(itemIdx, 1);
        state.message = `Picked up ${item.type}.`;
        state.messageColor = '#00FFFF';

        if (oldInv) {
            state.items.push({ roomId: state.currentRoomId, x: state.player.x, y: state.player.y, type: oldInv });
        }

        const goalId = state.goalRoomId ?? 1;
        if ((state.levelId === 3 || (state.isCustom && state.vaultRoomId === null)) &&
            state.currentRoomId === goalId && state.player.inventory === VASE) {
            state.hasWon = true;
            state.player.inventory = null;
            state.message = `YOU BROUGHT THE CHALICE TO ROOM ${goalId}! YOU WIN!`;
            state.messageColor = '#FFD700';
            return { action: 'win', sound: 'win' };
        }
        return { action: 'pickup', sound: 'pickup' };
    }

    const coffin = state.coffins.find(
        c => c.roomId === state.currentRoomId && !c.isOpen && Math.hypot(c.x - state.player.x, c.y - state.player.y) < 8
    );
    if (coffin) {
        if (state.player.inventory === KEY) {
            coffin.isOpen = true;
            if (!coffin.content) {
                state.message = 'Opened coffin — it is empty!';
                state.messageColor = '#aaa';
                return { action: 'open_empty', sound: 'open' };
            }
            if (coffin.content === 'Mummy') {
                state.mummies.push({ roomId: state.currentRoomId, x: coffin.x, y: coffin.y });
                state.message = 'A Mummy awoke!';
                state.messageColor = '#FF4500';
                return { action: 'open_mummy', sound: 'open' };
            }
            state.items.push({ roomId: state.currentRoomId, x: coffin.x, y: coffin.y, type: coffin.content });
            state.message = `Opened coffin! Found a ${coffin.content}.`;
            state.messageColor = '#FFD700';
            return { action: 'open_item', sound: 'open' };
        }
        state.message = 'You need the Key to open Coffins!';
        state.messageColor = '#FFD700';
        return { action: 'locked', sound: null };
    }

    if (state.player.inventory) {
        const dropped = state.player.inventory;
        state.items.push({ roomId: state.currentRoomId, x: state.player.x, y: state.player.y, type: dropped });
        state.player.inventory = null;
        state.message = `Dropped ${dropped}.`;
        state.messageColor = '#aaa';
        return { action: 'drop', sound: 'drop' };
    }

    state.message = 'Nothing to do here.';
    state.messageColor = '#aaa';
    return { action: 'none', sound: null };
}

export function stepGhosts(state, rng = Math.random) {
    if (state.isGameOver || state.hasWon) return { sounds: [] };
    const sounds = [];

    state.ghosts.forEach(g => {
        if (rng() < 0.1) {
            g.vx = Math.floor(rng() * 3) - 1;
            g.vy = Math.floor(rng() * 3) - 1;
        }
        const next = handleTransition(state, g, g.x + g.vx * 2, g.y + g.vy * 2, false, rng);
        g.roomId = next.roomId;
        g.x = next.x;
        g.y = next.y;

        if (g.pickupCooldown > 0) g.pickupCooldown--;

        if (!g.carrying && g.pickupCooldown <= 0) {
            const itemIdx = state.items.findIndex(
                i => i.roomId === g.roomId && Math.hypot(i.x - g.x, i.y - g.y) < 4
            );
            if (itemIdx !== -1) {
                g.carrying = state.items[itemIdx].type;
                state.items.splice(itemIdx, 1);
            } else {
                const mummyIdx = state.mummies.findIndex(
                    m => m.roomId === g.roomId && Math.hypot(m.x - g.x, m.y - g.y) < 4
                );
                if (mummyIdx !== -1) {
                    g.carrying = 'Mummy';
                    state.mummies.splice(mummyIdx, 1);
                }
            }
        }

        if (!g.carrying && state.player.inventory && g.roomId === state.currentRoomId &&
            Math.hypot(g.x - state.player.x, g.y - state.player.y) < 5) {
            g.carrying = state.player.inventory;
            state.player.inventory = null;
            state.message = 'A Ghost stole your item!';
            state.messageColor = '#FFD700';
            sounds.push('hit');
            g.pickupCooldown = 40;
        }

        if (g.carrying && rng() < 0.01) {
            if (isAreaClear(state.maze, g.roomId, g.x, g.y, 2)) {
                if (g.carrying === 'Mummy') {
                    state.mummies.push({ roomId: g.roomId, x: g.x, y: g.y });
                } else {
                    state.items.push({ roomId: g.roomId, x: g.x, y: g.y, type: g.carrying });
                }
                g.carrying = null;
                g.pickupCooldown = 100;
            }
        }
    });

    return { sounds };
}

export function stepMummies(state, nowMs = 0, rng = Math.random) {
    if (state.isGameOver || state.hasWon) return { sounds: [] };
    const sounds = [];

    let ringX = null;
    let ringY = null;
    if (state.player.inventory === RING) {
        ringX = state.player.x;
        ringY = state.player.y;
    } else {
        const ringOnGround = state.items.find(i => i.type === RING && i.roomId === state.currentRoomId);
        if (ringOnGround) {
            ringX = ringOnGround.x;
            ringY = ringOnGround.y;
        }
    }

    const activeMummies = state.mummies.slice();
    for (const m of activeMummies) {
        if (state.isGameOver || state.hasWon) break;
        if (m.roomId !== state.currentRoomId) continue;

        if (ringX !== null && ringY !== null) {
            let dx = Math.sign(m.x - ringX);
            let dy = Math.sign(m.y - ringY);
            if (dx === 0 && dy === 0) {
                dx = rng() < 0.5 ? 1 : -1;
                dy = rng() < 0.5 ? 1 : -1;
            }
            const next = handleTransition(state, m, m.x + dx, m.y + dy, false, rng);
            m.roomId = next.roomId;
            m.x = next.x;
            m.y = next.y;
        } else {
            const dx = Math.sign(state.player.x - m.x);
            const dy = Math.sign(state.player.y - m.y);
            if (dx !== 0 && dy !== 0) {
                if (rng() < 0.5) m.x += dx;
                else m.y += dy;
            } else if (dx !== 0) {
                m.x += dx;
            } else if (dy !== 0) {
                m.y += dy;
            }
            const next = handleTransition(state, m, m.x, m.y, false, rng);
            m.roomId = next.roomId;
            m.x = next.x;
            m.y = next.y;
        }

        const res = checkMummyCollision(state, m, nowMs);
        if (res.sound) sounds.push(res.sound);
        if (state.isGameOver || state.hasWon) break;
    }

    return { sounds };
}

export function isTileWalkableForItem(state, roomId, x, y) {
    if (x < 0 || x >= ROOM_COLS || y < 0 || y >= ROOM_ROWS) return false;
    const grid = state.maze && state.maze[roomId];
    if (!grid || !grid[y]) return false;
    const tile = grid[y][x];
    if (tile === EMPTY) return true;
    if (tile === GATE_CLOSED && isGateOpen(state, roomId)) return true;
    return false;
}

export function stepMagnet(state) {
    if (state.isGameOver || state.hasWon) return false;
    if (state.player.inventory !== MAGNET) return false;
    let pulled = false;
    state.items.forEach(item => {
        if (item.roomId === state.currentRoomId && item.type !== RING) {
            const dx = Math.sign(state.player.x - item.x);
            const stepsX = Math.min(2, Math.abs(state.player.x - item.x));
            for (let s = 0; s < stepsX; s++) {
                const nx = item.x + dx;
                if (isTileWalkableForItem(state, item.roomId, nx, item.y)) {
                    item.x = nx;
                    pulled = true;
                } else {
                    break;
                }
            }

            const dy = Math.sign(state.player.y - item.y);
            const stepsY = Math.min(2, Math.abs(state.player.y - item.y));
            for (let s = 0; s < stepsY; s++) {
                const ny = item.y + dy;
                if (isTileWalkableForItem(state, item.roomId, item.x, ny)) {
                    item.y = ny;
                    pulled = true;
                } else {
                    break;
                }
            }
        }
    });
    return pulled;
}

export function getRoomGridPos(roomState) {
    const id = roomState.id;
    const gx = roomState.edX !== null && roomState.edX !== undefined ? roomState.edX / 100 : (id % 5) * 1.05;
    const gy = roomState.edY !== null && roomState.edY !== undefined ? roomState.edY / 80 : Math.floor(id / 5) * 1.05;
    return { x: gx, y: gy };
}

export function computeMinimapLayout(mapState, canvasW, canvasH, padding = 10) {
    if (!mapState || mapState.length === 0) {
        return { minX: 0, minY: 0, ts: 1, project: () => ({ x: 0, y: 0 }) };
    }
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    mapState.forEach(roomState => {
        const pos = getRoomGridPos(roomState);
        const rx1 = pos.x * ROOM_COLS;
        const rx2 = (pos.x + 1) * ROOM_COLS;
        const ry1 = pos.y * ROOM_ROWS;
        const ry2 = (pos.y + 1) * ROOM_ROWS;
        if (rx1 < minX) minX = rx1;
        if (rx2 > maxX) maxX = rx2;
        if (ry1 < minY) minY = ry1;
        if (ry2 > maxY) maxY = ry2;
    });
    const boxW = Math.max(1, maxX - minX);
    const boxH = Math.max(1, maxY - minY);
    const ts = Math.min((canvasW - padding * 2) / boxW, (canvasH - padding * 2) / boxH);

    const project = (id, x, y) => {
        const n = mapState.find(m => m.id === id);
        if (!n) return { x: 0, y: 0 };
        const pos = getRoomGridPos(n);
        return {
            x: padding + (pos.x * ROOM_COLS + x - minX) * ts,
            y: padding + (pos.y * ROOM_ROWS + y - minY) * ts
        };
    };

    return { minX, minY, ts, project };
}
