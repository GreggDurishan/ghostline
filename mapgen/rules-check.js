// Check fresh map sets against the agreed rules (RESUME.md): R1-R6, R8-R12
// hard gates; R7/R13 suspended (stats only), R14 reported as stats only.
// Also reports min/avg/max tunnel counts per axis (U/D = vertical paired
// top+bottom gaps, L/R = horizontal paired left+right gaps) as the
// completion-authorization stats.
// Usage: node rules-check.js <file.json> [file2.json ...]
const fs = require('fs');
const path = require('path');
// ROWS/COLS are derived per file from the first map's grid (see checkFile);
// R10 cap is re-derived there as ceil(min(ROWS, COLS) / 3), which is 10 at
// the 31x28 reference (calibrated to the 80s map's longest turnless run).
// Wallgroup budget: 32, measured max interior component across 60 finals.
// Report only, not a gate.
const WALLGROUP_BUDGET = 32;
const isWalk = t => t === '.' || t === 'o' || t === ' ';
const isWall = t => t === '#';
// R12/R13 walkable set: player-walkable includes the player-start pair 'P'
// (same semantics as the 80s calibration).
const isWalkP = t => t === '.' || t === 'o' || t === ' ' || t === 'P';
// R13 TEMPORARILY SUSPENDED (2026-12-25): the deg-3/deg-2 gate is disabled;
// degree shares are still reported as stats. Re-implement later or fix in the
// display logic. Calibration: 80s measured 8.1% deg-3 (d2 89.6%, d4 2.2%);
// cap was 14.5% (deg-2 floor 85%).
// No deg-4 cap: 4-way tiles are sparing by construction in a 1-wide lattice
// (deg-2 >= 85% caps junction density).
const R13_SUSPENDED = true;
const R13_DEG3_MAX = 14.5, R13_DEG2_MIN = 85;
// R7 TEMPORARILY SUSPENDED (2026-12-25): the 2-per-axis cap and the
// mouth-flank check are disabled as gates; tunnel counts are still reported
// as stats. Pairing is still gated by R11 below (top/bottom same col,
// left/right same row). Re-implement later or fix in the generator.
const R7_SUSPENDED = true;
// R14 bar-length budgets per tier (proposals pending review; stats only).
// Bar length = tiles along the bar axis (a 2x6 bar has length 6).
const R14_BUDGETS = { easy: 6, medium: 9, hard: 12 };

// ghost house fragment (10 wide x 7 tall), from test5/maps/ghosthouse.json
const HOUSE = [
    "          ",
    " ###DD### ",
    " #HHHHHH# ",
    " #HHHHHH# ",
    " #HHHHHH# ",
    " ######## ",
    "          ",
];
const HW = HOUSE[0].length, HH = HOUSE.length;

function findHouse(g) {
    // locate the " ###DD### " signature row, then verify the 10x7 block matches
    // (position-independent: scans every offset within the grid's own dims).
    const rows = g.length, cols = g[0] ? g[0].length : 0;
    for (let y = 0; y <= rows - HH; y++) {
        for (let x = 0; x <= cols - HW; x++) {
            let ok = true;
            for (let dy = 0; dy < HH && ok; dy++)
                for (let dx = 0; dx < HW && ok; dx++)
                    if (g[y + dy][x + dx] !== HOUSE[dy][dx]) ok = false;
            if (ok) return { x, y };
        }
    }
    return null;
}

// R14 (stats only): can an interior wallgroup be tiled by 2-tile-wide bars?
// Greedy longest-bar-first decomposition over a Set of "y,x" keys. Heuristic:
// greedy can mis-read plus-shaped groups; stats only, so approximation is OK.
// Returns { ok, maxLen } — ok=false when some cells admit no 2-wide bar.
function barDecompose(cells) {
    const rem = new Set(cells);
    let maxLen = 0;
    while (rem.size > 0) {
        let bestLen = 0, bestKeys = null;
        for (const key of Array.from(rem)) {
            const comma = key.indexOf(',');
            const y = +key.slice(0, comma), x = +key.slice(comma + 1);
            // horizontal bar: rows y and y+1, run right from here
            if (!rem.has(y + ',' + (x - 1))) {
                let k = 0;
                while (rem.has(y + ',' + (x + k)) && rem.has((y + 1) + ',' + (x + k))) k++;
                if (k >= 2 && k > bestLen) {
                    bestLen = k;
                    bestKeys = [];
                    for (let i = 0; i < k; i++) { bestKeys.push(y + ',' + (x + i)); bestKeys.push((y + 1) + ',' + (x + i)); }
                }
            }
            // vertical bar: cols x and x+1, run down from here
            if (!rem.has((y - 1) + ',' + x)) {
                let k = 0;
                while (rem.has((y + k) + ',' + x) && rem.has((y + k) + ',' + (x + 1))) k++;
                if (k >= 2 && k > bestLen) {
                    bestLen = k;
                    bestKeys = [];
                    for (let i = 0; i < k; i++) { bestKeys.push((y + i) + ',' + x); bestKeys.push((y + i) + ',' + (x + 1)); }
                }
            }
        }
        if (!bestKeys) return { ok: false, maxLen };
        for (const k of bestKeys) rem.delete(k);
        if (bestLen > maxLen) maxLen = bestLen;
    }
    return { ok: true, maxLen };
}

// Histogram of a count array (tunnel census output).
function hist(a) {
    const h = {};
    for (const v of a) h[v] = (h[v] || 0) + 1;
    return h;
}

function checkFile(file) {
    const full = path.resolve(file);
    const maps = JSON.parse(fs.readFileSync(full, 'utf8'));
    const report = { file, perMap: [], totals: {} };
    report.r14 = { interior: 0, sizes: {}, decomposable: 0, pass: { easy: 0, medium: 0, hard: 0 } };
    // Tunnel census (completion-authorization stats): per-map U/D (vertical)
    // and L/R (horizontal) tunnel-pair counts, same semantics as R7/R7-cap.
    report.tunnels = { tb: [], lr: [] };
    // Wallgroup report (stats only, not a gate): per-map max interior '#'
    // component (4-connectivity, interior = not border-touching; includes
    // house walls, same definition as archive/scratch/measure-wallgroup.js).
    report.wallgroups = { budget: WALLGROUP_BUDGET, max: 0, overBudget: 0, overMaps: [], perMapMax: [], distMax: {}, sizes: {}, interior: 0 };
    // Dimensions derived from the first map's grid; every rule below uses
    // these ROWS/COLS. R1 still flags maps that differ from the first.
    const ROWS = maps.length && maps[0].grid ? maps[0].grid.length : 0;
    const COLS = ROWS && maps[0].grid[0] ? maps[0].grid[0].length : 0;
    const TURNLESS_CAP = COLS ? Math.ceil(Math.min(ROWS, COLS) / 3) : 0;
    let ruleFails = {};
    const fail = (id, rule, msg) => {
        ruleFails[rule] = (ruleFails[rule] || 0) + 1;
        report.perMap.push({ id, rule, msg });
    };
    if (!Array.isArray(maps) || maps.length === 0) {
        fail(0, 'R1', 'empty maps array');
        report.ruleFails = ruleFails;
        return report;
    }

    for (const m of maps) {
        const g = m.grid;
        // R1 rectangular: a malformed/short grid fails R1 instead of throwing
        // on later checks that index ROWS/COLS coordinates.
        if (!Array.isArray(g) || g.length !== ROWS || g.some(r => typeof r !== 'string' || r.length !== COLS)) {
            fail(m.id, 'R1', 'not ' + ROWS + 'x' + COLS);
            continue;
        }

        // R2 corners wall
        for (const [cy, cx] of [[0,0],[0,COLS-1],[ROWS-1,0],[ROWS-1,COLS-1]])
            if (!isWall(g[cy][cx])) fail(m.id, 'R2', 'corner ('+cy+','+cx+') not wall');

        // R3 wall groups >= 2x2 (excluding border-frame tiles AND the ghost
        // house, whose walls are legitimately 1-tile wide). We flag interior
        // wall tiles (not on the outer ring, not inside the house block) that
        // are not part of any 2x2 all-wall block.
        const hpR3 = findHouse(g);
        const inHouse = (y, x) => hpR3 && y >= hpR3.y && y < hpR3.y + HH && x >= hpR3.x && x < hpR3.x + HW;
        for (let y = 1; y < ROWS - 1; y++) {
            for (let x = 1; x < COLS - 1; x++) {
                if (!isWall(g[y][x])) continue;
                if (inHouse(y, x)) continue;
                let in2x2 = false;
                for (const [oy, ox] of [[0,0],[0,-1],[-1,0],[-1,-1]]) {
                    const y0 = y + oy, x0 = x + ox;
                    if (y0 < 0 || x0 < 0 || y0 + 1 >= ROWS || x0 + 1 >= COLS) continue;
                    if (isWall(g[y0][x0]) && isWall(g[y0][x0+1]) && isWall(g[y0+1][x0]) && isWall(g[y0+1][x0+1])) { in2x2 = true; break; }
                }
                if (!in2x2) fail(m.id, 'R3', 'interior wall ('+y+','+x+') not in any 2x2 block');
            }
        }

        // R4 ghost house embedded verbatim, exactly once, not on edge tiles
        const hp = findHouse(g);
        if (!hp) fail(m.id, 'R4', 'house fragment not found');
        else {
            if (hp.x <= 0 || hp.y <= 0 || hp.x + HW >= COLS || hp.y + HH >= ROWS)
                fail(m.id, 'R4', 'house on edge tiles at ('+hp.x+','+hp.y+')');
            // exactly once: count occurrences of the signature row
            let count = 0;
            for (let y = 0; y <= ROWS - HH; y++)
                for (let x = 0; x <= COLS - HW; x++) {
                    let ok = true;
                    for (let dy = 0; dy < HH && ok; dy++)
                        for (let dx = 0; dx < HW && ok; dx++)
                            if (g[y+dy][x+dx] !== HOUSE[dy][dx]) ok = false;
                    if (ok) count++;
                }
            if (count !== 1) fail(m.id, 'R4', 'house found ' + count + ' times');
        }

        // R5 fruit spawn inside fragment on door centerline. The door
        // centerline is the DD pair's columns (hp.x+4 and hp.x+5). Default
        // spawn (empty fruit_spawns) is by construction inside the fragment
        // (R4), so it is only verified when spawns are specified.
        if (hp) {
            if (!m.notes) fail(m.id, 'R5', 'no notes (fruit spawn spec missing)');
            else if (Array.isArray(m.notes.fruit_spawns)) {
                for (const s of m.notes.fruit_spawns) {
                    const y = Array.isArray(s) ? s[0] : s.y, x = Array.isArray(s) ? s[1] : s.x;
                    if (y < hp.y || y >= hp.y + HH || x < hp.x || x >= hp.x + HW ||
                        !(x === hp.x + 4 || x === hp.x + 5) ||
                        !(y >= hp.y + 2 && y <= hp.y + 4) || g[y][x] !== 'H')
                        fail(m.id, 'R5', 'fruit spawn ' + JSON.stringify(s) + ' not on door centerline inside house');
                }
            }
        }

        // R6 no diagonally-touching wall segments.
        // A true diagonal touch = two wall tiles meeting only at a corner where
        // BOTH orthogonal connector tiles are open floor (the walls are not
        // connected through a shared edge). Wall-wall corner contacts that are
        // part of a solid block, or where a connector is also wall, are fine.
        const r6Seen = new Set();
        for (let y = 1; y < ROWS - 1; y++) {
            for (let x = 1; x < COLS - 1; x++) {
                if (!isWall(g[y][x])) continue;
                for (const [dy, dx] of [[1,1],[1,-1],[-1,1],[-1,-1]]) {
                    const ny = y + dy, nx = x + dx;
                    if (ny < 0 || ny >= ROWS || nx < 0 || nx >= COLS) continue;
                    if (!isWall(g[ny][nx])) continue;
                    // Dedupe: each unordered diagonal pair is seen from both
                    // endpoints; report it once (gate outcome unchanged).
                    const ka = y + ',' + x, kb = ny + ',' + nx;
                    const key = ka < kb ? ka + '|' + kb : kb + '|' + ka;
                    if (r6Seen.has(key)) continue;
                    r6Seen.add(key);
                    const a = g[y][nx], b = g[ny][x]; // the two orthogonal connectors
                    if (isWalkP(a) && isWalkP(b)) fail(m.id, 'R6', 'diagonal wall touch at ('+y+','+x+')->('+ny+','+nx+')');
                }
            }
        }

        // R7 tunnels: paired same-axis border gaps, 1-tile corridor flanked by walls
        const topOpen = [], botOpen = [], sideRows = [];
        for (let c = 0; c < COLS; c++) {
            if (g[0][c] !== '#') topOpen.push(c);
            if (g[ROWS-1][c] !== '#') botOpen.push(c);
        }
        for (let r = 0; r < ROWS; r++) {
            const L = g[r][0] !== '#', R = g[r][COLS-1] !== '#';
            if (L || R) sideRows.push({ r, L, R });
        }
        // vertical tunnels: top col c must have bottom col c open too
        // (R7 suspended: pairing/cap/flank reported, not gated)
        let tbPairs = 0;
        for (const c of topOpen) if (botOpen.includes(c)) tbPairs++;
        let lrPairs = 0;
        for (const s of sideRows) if (s.L && s.R) lrPairs++;
        if (!R7_SUSPENDED) {
            for (const c of topOpen) if (!botOpen.includes(c)) fail(m.id, 'R7', 'top gap col '+c+' has no bottom pair');
            for (const c of botOpen) if (!topOpen.includes(c)) fail(m.id, 'R7', 'bottom gap col '+c+' has no top pair');
            for (const s of sideRows) if (!(s.L && s.R)) fail(m.id, 'R7', 'side row '+s.r+' open on one side only');
            // R7-cap: at most 2 tunnels per axis per map. A vertical tunnel = a
            // column open on BOTH top and bottom; a horizontal tunnel = a row open
            // on BOTH left and right. (Paired gaps counted once each.)
            if (tbPairs > 2) fail(m.id, 'R7-cap', tbPairs + ' vertical tunnels (max 2)');
            if (lrPairs > 2) fail(m.id, 'R7-cap', lrPairs + ' horizontal tunnels (max 2)');
            // R7 flank: each tunnel mouth (interior tile adjacent to a gap) must
            // be flanked by wall tiles on both perpendicular sides.
            for (const c of topOpen) if (botOpen.includes(c)) {
                if (g[1][c - 1] !== '#' || g[1][c + 1] !== '#' || g[ROWS - 2][c - 1] !== '#' || g[ROWS - 2][c + 1] !== '#')
                    fail(m.id, 'R7', 'vertical tunnel col ' + c + ' mouth not wall-flanked');
            }
            for (const s of sideRows) if (s.L && s.R) {
                if (g[s.r - 1][1] !== '#' || g[s.r + 1][1] !== '#' || g[s.r - 1][COLS - 2] !== '#' || g[s.r + 1][COLS - 2] !== '#')
                    fail(m.id, 'R7', 'horizontal tunnel row ' + s.r + ' mouth not wall-flanked');
            }
        }
        report.tunnels.tb.push(tbPairs);
        report.tunnels.lr.push(lrPairs);

        // R11 border ring stays wall except at warp-tunnel gaps. The 1-tile
        // ring (row 0, row ROWS-1, col 0, col COLS-1) must be wall everywhere;
        // the only non-wall ring tiles are the paired tunnel gaps already
        // validated by R7 (top/bottom same col, left/right same row).
        const topSet = new Set(topOpen), botSet = new Set(botOpen);
        const lSet = new Set(sideRows.filter(s => s.L).map(s => s.r));
        const rSet = new Set(sideRows.filter(s => s.R).map(s => s.r));
        for (let c = 0; c < COLS; c++) {
            if (g[0][c] !== '#' && !botSet.has(c)) fail(m.id, 'R11', 'top ring col '+c+' non-wall without bottom pair');
            if (g[ROWS-1][c] !== '#' && !topSet.has(c)) fail(m.id, 'R11', 'bottom ring col '+c+' non-wall without top pair');
        }
        for (let r = 0; r < ROWS; r++) {
            if (g[r][0] !== '#' && !rSet.has(r)) fail(m.id, 'R11', 'left ring row '+r+' non-wall without right pair');
            if (g[r][COLS-1] !== '#' && !lSet.has(r)) fail(m.id, 'R11', 'right ring row '+r+' non-wall without left pair');
        }

        // R8 no dead-end pockets in interior (tunnel mouths exempt)
        // exempt: tiles on the frame row/col adjacent to a tunnel gap
        const exempt = new Set();
        for (const c of topOpen) { exempt.add('0,'+c); exempt.add('1,'+c); }
        for (const c of botOpen) { exempt.add((ROWS-1)+','+c); exempt.add((ROWS-2)+','+c); }
        for (const s of sideRows) { exempt.add(s.r+',0'); exempt.add(s.r+',1'); exempt.add(s.r+','+(COLS-1)); exempt.add(s.r+','+(COLS-2)); }
        let dead = 0;
        for (let y = 1; y < ROWS - 1; y++) {
            for (let x = 1; x < COLS - 1; x++) {
                if (!isWalkP(g[y][x])) continue;
                if (exempt.has(y+','+x)) continue;
                let n = 0;
                for (const [dy, dx] of [[1,0],[-1,0],[0,1],[0,-1]]) {
                    const ny = y + dy, nx = x + dx;
                    if (ny < 0 || ny >= ROWS || nx < 0 || nx >= COLS || !isWalkP(g[ny][nx])) continue;
                    n++;
                }
                if (n <= 1) { dead++; fail(m.id, 'R8', 'dead end ('+y+','+x+')'); }
            }
        }

        // R9 connectivity: all player floor reachable from PP; house from DD.
        // Exact-two-P gate: the grid must contain exactly two 'P' tiles, and
        // they must form the adjacent PP pair used as the BFS seed.
        let ppRow = -1, ppCols = [];
        let pCount = 0;
        for (let y = 0; y < ROWS; y++) {
            for (let x = 0; x < COLS; x++) if (g[y][x] === 'P') pCount++;
            const idx = g[y].indexOf('PP');
            if (idx !== -1 && ppRow < 0) { ppRow = y; ppCols = [idx, idx+1]; }
        }
        if (pCount !== 2) fail(m.id, 'R9', 'P tile count ' + pCount + ' (expected exactly 2)');
        else if (ppRow < 0) fail(m.id, 'R9', 'no PP');
        else if (g[ppRow][ppCols[0]] !== 'P' || g[ppRow][ppCols[1]] !== 'P')
            fail(m.id, 'R9', 'PP pair not two P tiles at (' + ppRow + ',' + ppCols[0] + ')');
        else {
            const seen = new Set();
            const stack = [];
            // seed the PP pair itself, then BFS through walkable floor (incl. P)
            for (const c of ppCols) { seen.add(ppRow * COLS + c); stack.push([ppRow, c]); }
            while (stack.length) {
                const [y, x] = stack.pop();
                for (const [dy, dx] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
                    const ny = y + dy, nx = x + dx, k = ny * COLS + nx;
                    if (ny < 0 || ny >= ROWS || nx < 0 || nx >= COLS || seen.has(k) || !isWalkP(g[ny][nx])) continue;
                    seen.add(k); stack.push([ny, nx]);
                }
            }
            let unreach = 0;
            for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++)
                if (isWalkP(g[y][x]) && !seen.has(y * COLS + x)) unreach++;
            if (unreach > 0) fail(m.id, 'R9', unreach + ' unreachable floor');
        }
        // house half: every H tile must be reachable from a DD tile through H
        if (hp) {
            const hSeen = new Set(), hStack = [];
            for (let dy = 0; dy < HH; dy++) for (let dx = 0; dx < HW; dx++)
                if (g[hp.y + dy][hp.x + dx] === 'D') { hSeen.add((hp.y + dy) * COLS + hp.x + dx); hStack.push([hp.y + dy, hp.x + dx]); }
            while (hStack.length) {
                const [y, x] = hStack.pop();
                for (const [dy, dx] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
                    const ny = y + dy, nx = x + dx, k = ny * COLS + nx;
                    if (ny < 0 || ny >= ROWS || nx < 0 || nx >= COLS || hSeen.has(k) || g[ny][nx] !== 'H') continue;
                    hSeen.add(k); hStack.push([ny, nx]);
                }
            }
            let hUnreach = 0;
            for (let dy = 0; dy < HH; dy++) for (let dx = 0; dx < HW; dx++)
                if (g[hp.y + dy][hp.x + dx] === 'H' && !hSeen.has((hp.y + dy) * COLS + hp.x + dx)) hUnreach++;
            if (hUnreach > 0) fail(m.id, 'R9', hUnreach + ' house interior tiles unreachable from DD');
        }

        // R10 no turnless run > 1/3 smaller dim. Ported exactly from
        // analyze_metrics.longest_turnless: longest consecutive straight stretch
        // of floor tiles with NO perpendicular exit (a stretch you walk down
        // with no chance to turn). floor = . o space P.
        const floorSet = new Set();
        for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
            const t = g[y][x];
            if (t === '.' || t === 'o' || t === ' ' || t === 'P') floorSet.add(y * COLS + x);
        }
        const hasFloor = (y, x) => y >= 0 && y < ROWS && x >= 0 && x < COLS && floorSet.has(y * COLS + x);
        let best = 0;
        // horizontal
        for (let r = 0; r < ROWS; r++) {
            let c = 0;
            while (c < COLS) {
                if (hasFloor(r, c)) {
                    const s = c;
                    while (c < COLS && hasFloor(r, c)) c++;
                    let cur = 0;
                    for (let cc = s; cc < c; cc++) {
                        if (!hasFloor(r - 1, cc) && !hasFloor(r + 1, cc)) { cur++; if (cur > best) best = cur; }
                        else cur = 0;
                    }
                } else c++;
            }
        }
        // vertical
        for (let c = 0; c < COLS; c++) {
            let r = 0;
            while (r < ROWS) {
                if (hasFloor(r, c)) {
                    const s = r;
                    while (r < ROWS && hasFloor(r, c)) r++;
                    let cur = 0;
                    for (let rr = s; rr < r; rr++) {
                        if (!hasFloor(rr, c - 1) && !hasFloor(rr, c + 1)) { cur++; if (cur > best) best = cur; }
                        else cur = 0;
                    }
                } else r++;
            }
        }
        report.perMap.push({ id: m.id, info: 'longestTurnless', val: best });
        if (best > TURNLESS_CAP) fail(m.id, 'R10', 'turnless run ' + best + ' > cap ' + TURNLESS_CAP);

        // R12 1-wide player paths: zero 2x2 fully-open blocks outside the
        // ghost house block. A block with any tile inside the house block is
        // exempt (the door approach is the only legitimate wide zone).
        // Walkable includes 'P' (player start is in scope per the plan).
        let wide2x2 = 0;
        for (let y = 0; y < ROWS - 1; y++) {
            for (let x = 0; x < COLS - 1; x++) {
                if (!isWalkP(g[y][x]) || !isWalkP(g[y][x + 1]) || !isWalkP(g[y + 1][x]) || !isWalkP(g[y + 1][x + 1])) continue;
                if (inHouse(y, x) || inHouse(y, x + 1) || inHouse(y + 1, x) || inHouse(y + 1, x + 1)) continue;
                wide2x2++;
            }
        }
        if (wide2x2 > 0) {
            fail(m.id, 'R12', wide2x2 + ' open 2x2 blocks');
            report.perMap.push({ id: m.id, info: 'open2x2', val: wide2x2 });
        }

        // R13 degree shares of player-walkable tiles, house block excluded
        // from the denominator. Tunnel wrap: paired TB cols wrap top<->bottom,
        // paired LR rows wrap left<->right (80s calibration semantics).
        const tbCols = topOpen.filter(c => botOpen.includes(c));
        const lrRows = sideRows.filter(s => s.L && s.R).map(s => s.r);
        const walkAt = (y, x) => {
            if (y < 0) return tbCols.indexOf(x) !== -1 && isWalkP(g[ROWS - 1][x]);
            if (y >= ROWS) return tbCols.indexOf(x) !== -1 && isWalkP(g[0][x]);
            if (x < 0) return lrRows.indexOf(y) !== -1 && isWalkP(g[y][COLS - 1]);
            if (x >= COLS) return lrRows.indexOf(y) !== -1 && isWalkP(g[y][0]);
            return isWalkP(g[y][x]);
        };
        let n2 = 0, n3 = 0, n4 = 0, nLow = 0;
        for (let y = 0; y < ROWS; y++) {
            for (let x = 0; x < COLS; x++) {
                if (!isWalkP(g[y][x]) || inHouse(y, x)) continue;
                let d = 0;
                for (const [dy, dx] of [[-1,0],[1,0],[0,-1],[0,1]]) if (walkAt(y + dy, x + dx)) d++;
                if (d === 2) n2++; else if (d === 3) n3++; else if (d === 4) n4++; else nLow++;
            }
        }
        const totDeg = n2 + n3 + n4 + nLow;
        const pct = v => totDeg ? (100 * v / totDeg).toFixed(1) : '0.0';
        report.perMap.push({ id: m.id, info: 'degreeShares', val: [n2, n3, n4, nLow, totDeg] });
        if (!R13_SUSPENDED) {
            if (n3 * 100 > R13_DEG3_MAX * totDeg) fail(m.id, 'R13', 'deg-3 ' + pct(n3) + '% > ' + R13_DEG3_MAX + '%');
            if (n2 * 100 < R13_DEG2_MIN * totDeg) fail(m.id, 'R13', 'deg-2 ' + pct(n2) + '% < ' + R13_DEG2_MIN + '%');
        }

        // R14 stats (not a gate): interior wallgroup sizes + bar-budget pass
        // rate. House-block wall tiles excluded from the flood (house exempt);
        // border-touching groups excluded (plan targets interior groups).
        // Skipped when the house is missing (R4 already fails; inHouse would
        // be false everywhere and the flood would eat the house walls).
        if (hp) {
            const seenW = new Set();
            for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
                if (g[y][x] !== '#' || inHouse(y, x) || seenW.has(y * COLS + x)) continue;
                const cells = new Set();
                const stack = [[y, x]];
                seenW.add(y * COLS + x);
                let border = false;
                while (stack.length) {
                    const [cy, cx] = stack.pop();
                    cells.add(cy + ',' + cx);
                    if (cy === 0 || cy === ROWS - 1 || cx === 0 || cx === COLS - 1) border = true;
                    for (const [dy, dx] of [[-1,0],[1,0],[0,-1],[0,1]]) {
                        const ny = cy + dy, nx = cx + dx;
                        if (ny < 0 || ny >= ROWS || nx < 0 || nx >= COLS) continue;
                        if (g[ny][nx] !== '#' || inHouse(ny, nx) || seenW.has(ny * COLS + nx)) continue;
                        seenW.add(ny * COLS + nx);
                        stack.push([ny, nx]);
                    }
                }
                if (border) continue;
                report.r14.interior++;
                const n = cells.size;
                report.r14.sizes[n] = (report.r14.sizes[n] || 0) + 1;
                const dec = barDecompose(cells);
                if (dec.ok) report.r14.decomposable++;
                for (const tier of Object.keys(R14_BUDGETS))
                    if (dec.ok && dec.maxLen <= R14_BUDGETS[tier]) report.r14.pass[tier]++;
            }
        }

        // Wallgroup report (not a gate): all '#' components (4-connectivity,
        // no house exclusion — same definition as measure-wallgroup.js).
        // Interior = component not touching the border. Report per-map max,
        // file-wide max, size distribution, and maps over WALLGROUP_BUDGET.
        {
            const seen = new Set();
            let maxInterior = 0;
            for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
                if (g[y][x] !== '#' || seen.has(y * COLS + x)) continue;
                const stack = [[y, x]];
                seen.add(y * COLS + x);
                let size = 0, border = false;
                while (stack.length) {
                    const [cy, cx] = stack.pop();
                    size++;
                    if (cy === 0 || cy === ROWS - 1 || cx === 0 || cx === COLS - 1) border = true;
                    for (const [dy, dx] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
                        const ny = cy + dy, nx = cx + dx;
                        if (ny < 0 || ny >= ROWS || nx < 0 || nx >= COLS) continue;
                        if (g[ny][nx] !== '#' || seen.has(ny * COLS + nx)) continue;
                        seen.add(ny * COLS + nx);
                        stack.push([ny, nx]);
                    }
                }
                if (!border) {
                    report.wallgroups.interior++;
                    report.wallgroups.sizes[size] = (report.wallgroups.sizes[size] || 0) + 1;
                    if (size > maxInterior) maxInterior = size;
                }
            }
            report.perMap.push({ id: m.id, info: 'wallgroupMax', val: maxInterior });
            report.wallgroups.perMapMax.push(maxInterior);
            report.wallgroups.distMax[maxInterior] = (report.wallgroups.distMax[maxInterior] || 0) + 1;
            if (maxInterior > report.wallgroups.max) report.wallgroups.max = maxInterior;
            if (maxInterior > WALLGROUP_BUDGET) {
                report.wallgroups.overBudget++;
                report.wallgroups.overMaps.push(m.id);
            }
        }
    }

    report.ruleFails = ruleFails;
    return report;
}

const files = process.argv.slice(2);
if (!files.length) { console.error('usage: node rules-check.js <file.json> ...'); process.exit(1); }
for (const f of files) {
    const rep = checkFile(f);
    const fails = rep.perMap.filter(p => p.rule);
    console.log('=== ' + f + ' ===');
    if (!fails.length) console.log('  no rule violations detected');
    else {
        const byRule = {};
        for (const p of fails) { byRule[p.rule] = byRule[p.rule] || []; byRule[p.rule].push(p); }
        for (const rule of Object.keys(byRule).sort()) {
            const arr = byRule[rule];
            console.log('  ' + rule + ': ' + arr.length + ' violation(s)');
            for (const p of arr.slice(0, 5)) console.log('    map ' + p.id + ': ' + p.msg);
            if (arr.length > 5) console.log('    ... +' + (arr.length - 5) + ' more');
        }
    }
    // max straight run summary
    const runs = rep.perMap.filter(p => p.info === 'longestTurnless').map(p => p.val);
    console.log('  longest turnless run per map: ' + JSON.stringify(runs));
    // R12/R13 summaries
    const open2x2 = rep.perMap.filter(p => p.info === 'open2x2').map(p => p.val);
    if (open2x2.length) console.log('  R12 open-2x2 blocks per map: ' + JSON.stringify(open2x2));
    const ds = rep.perMap.filter(p => p.info === 'degreeShares').map(p => p.val);
    if (ds.length) {
        const avg = i => ds.reduce((s, v) => s + v[i], 0) / ds.length;
        const tot = avg(4);
        const nLowMaps = ds.filter(v => v[3] > 0).length;
        console.log('  R13 mean shares: d2 ' + (100 * avg(0) / tot).toFixed(1) + '%  d3 ' + (100 * avg(1) / tot).toFixed(1) +
            '%  d4 ' + (100 * avg(2) / tot).toFixed(1) + '%  (mean walkable ' + tot.toFixed(0) + '/map' +
            (nLowMaps ? '; ' + nLowMaps + ' maps with deg<=1 tiles' : '') + ')');
    }
    // Tunnel census (completion-authorization stats): min/avg/max per axis.
    const tb = rep.tunnels.tb, lr = rep.tunnels.lr;
    const stat = a => {
        if (!a.length) return 'n/a';
        const min = Math.min(...a), max = Math.max(...a);
        const avg = a.reduce((s, v) => s + v, 0) / a.length;
        return 'min ' + min + ' / avg ' + avg.toFixed(2) + ' / max ' + max;
    };
    console.log('  tunnels U/D (vertical):   ' + stat(tb) + '  hist=' + JSON.stringify(hist(tb)));
    console.log('  tunnels L/R (horizontal): ' + stat(lr) + '  hist=' + JSON.stringify(hist(lr)));
    // R14 stats
    const r14 = rep.r14;
    const sizes = Object.keys(r14.sizes).map(Number).sort((a, b) => a - b);
    console.log('  R14 interior groups: ' + r14.interior + ', bar-decomposable: ' + r14.decomposable +
        ' | budget pass: easy(<=' + R14_BUDGETS.easy + ') ' + r14.pass.easy + '/' + r14.interior +
        ', medium(<=' + R14_BUDGETS.medium + ') ' + r14.pass.medium + '/' + r14.interior +
        ', hard(<=' + R14_BUDGETS.hard + ') ' + r14.pass.hard + '/' + r14.interior);
    console.log('  R14 interior size histogram: ' + sizes.map(s => s + ':' + r14.sizes[s]).join(' '));
    // Wallgroup report (stats only, budget 32; flags over-budget maps without
    // failing gates).
    const wg = rep.wallgroups;
    const wgSizes = Object.keys(wg.sizes).map(Number).sort((a, b) => a - b);
    console.log('  wallgroups: max interior ' + wg.max + ' (budget ' + wg.budget + ') | maps over budget: ' +
        wg.overBudget + (wg.overBudget ? ' (ids: ' + wg.overMaps.join(', ') + ')' : '') +
        ' | per-map max: ' + JSON.stringify(wg.perMapMax) +
        ' | dist of per-map max: ' + Object.keys(wg.distMax).sort((a, b) => a - b).map(k => k + ':' + wg.distMax[k]).join(' '));
    console.log('  wallgroup interior size histogram: ' + wgSizes.map(s => s + ':' + wg.sizes[s]).join(' '));
}