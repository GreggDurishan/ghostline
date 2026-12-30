var getRandomInt = function(min,max) {
    return Math.floor(Math.random() * (max-min+1)) + min;
};

var shuffle = function(list) {
    var len = list.length;
    var i,j;
    var temp;
    for (i=0; i<len; i++) {
        j = getRandomInt(0,len-1);
        temp = list[i];
        list[i] = list[j];
        list[j] = temp;
    }
};

var randomElement = function(list) {
    var len = list.length;
    if (len > 0) {
        return list[getRandomInt(0,len-1)];
    }
};

var UP = 0;
var RIGHT = 1;
var DOWN = 2;
var LEFT = 3;

var cells = [];
var tallRows = [];
var narrowCols = [];

var rows = 12;
var cols = 12;

var validateSize = function() {
    if (rows < 7 || cols < 4 || cols % 2 !== 0) {
        throw new Error('mapgen: rows=' + rows + ' cols=' + cols +
            ' below minimum (rows>=7, cols>=4, cols even)');
    }
};
var subrowsOf = function() { return rows * 3 + 4; };
var fullcolsOf = function() { return cols * 3 - 2; };
var subcolsOf = function() { return fullcolsOf() / 2 + 2; };
var midcolsOf = function() { return fullcolsOf() / 2; };
var cellColsOf = function() { return cols / 2; };
var houseXOf = function() { return Math.floor((fullcolsOf() - 10) / 2); };
var houseYOf = function() {
    var hy = Math.floor((subrowsOf() - 7) / 2);
    if (hy % 3 === 0) hy -= 1;
    else if (hy % 3 === 1) hy += 1;
    return hy; // house top must be ≡ 2 mod 3 (seed rect top = houseY-1,
               // door at rect top + 2); 17 for 40 rows, 26 for 58, 11 for 31
};
var seedRowOf = function() { return Math.floor((houseYOf() - 1) / 3); };

var reset = function() {
    var i;
    var c;

    // initialize cells
    for (i=0; i<rows*cellColsOf(); i++) {
        cells[i] = {
            x: i%cellColsOf(),
            y: Math.floor(i/cellColsOf()),
            filled: false,
            connect: [false, false, false, false],
            next: [],
            no: undefined,
            group: undefined,
        };
    }

    // allow each cell to refer to surround cells by direction
    for (i=0; i<rows*cellColsOf(); i++) {
        var c = cells[i];
        if (c.x > 0)
            c.next[LEFT] = cells[i-1];
        if (c.x < cellColsOf() - 1)
            c.next[RIGHT] = cells[i+1];
        if (c.y > 0)
            c.next[UP] = cells[i-cellColsOf()];
        if (c.y < rows - 1)
            c.next[DOWN] = cells[i+cellColsOf()];
    }

    // define the ghost home square

    i = seedRowOf()*cellColsOf();
    c = cells[i];
    c.filled=true;
    c.connect[LEFT] = c.connect[RIGHT] = c.connect[DOWN] = true;

    i++;
    c = cells[i];
    c.filled=true;
    c.connect[LEFT] = c.connect[DOWN] = true;

    i+=cellColsOf()-1;
    c = cells[i];
    c.filled=true;
    c.connect[LEFT] = c.connect[UP] = c.connect[RIGHT] = true;

    i++;
    c = cells[i];
    c.filled=true;
    c.connect[UP] = c.connect[LEFT] = true;
};


var genRandom = function() {

    // ---- growth-shape presets (MAPGEN_OPTS.preset) ----
    // Corridors form at boundaries between cell groups, so a group's size and
    // shape directly scale the corridors it produces: big/straight groups ->
    // long straight corridor stretches -> long wall segments between them.
    // Default = medium (no preset).
    var GROWTH_PRESETS = {
        easy:   { probStopGrowingAtSize: [0, 0, 0.45, 0.85, 0.95, 1],
                  maxLongPieces: 0, probExtendAtSize2: 0.7, probExtendAtSize3or4: 0.2,
                  straightBan: true, maxSize: 3 },
        medium: { probStopGrowingAtSize: [0, 0, 0.10, 0.5, 0.75, 1],
                  maxLongPieces: 1, probExtendAtSize2: 1, probExtendAtSize3or4: 0.5,
                  straightBan: true, maxSize: 5 },
        hard:   { probStopGrowingAtSize: [0, 0, 0.02, 0.05, 0.10, 0.3],
                  maxLongPieces: 4, probExtendAtSize2: 1, probExtendAtSize3or4: 0.9,
                  straightBan: false, maxSize: 5 }
    };
    var presetName = (typeof MAPGEN_OPTS !== "undefined" && MAPGEN_OPTS.preset)
        ? MAPGEN_OPTS.preset : "medium";
    var preset = GROWTH_PRESETS[presetName] || GROWTH_PRESETS.medium;
    var STRAIGHT_BAN = preset.straightBan;

    var getLeftMostEmptyCells = function() {
        var x;
        var leftCells = [];
        for (x=0; x<cellColsOf(); x++) {
            for (y=0; y<rows; y++) {
                var c = cells[x+y*cellColsOf()];
                if (!c.filled) {
                    leftCells.push(c);
                }
            }

            if (leftCells.length > 0) {
                break;
            }
        }
        return leftCells;
    };
    var isOpenCell = function(cell,i,prevDir,size) {

        // prevent wall from going through starting position
        if (cell.y == seedRowOf() && cell.x == 0 && i == DOWN ||
            cell.y == seedRowOf()+1 && cell.x == 0 && i == UP) {
            return false;
        }

        // prevent long straight pieces of length 3 (preset-controlled)
        if (size == 2 && STRAIGHT_BAN && (i==prevDir || (i+2)%4==prevDir)) {
            return false;
        }

        // examine an adjacent empty cell
        if (cell.next[i] && !cell.next[i].filled) {
            
            // only open if the cell to the left of it is filled
            if (cell.next[i].next[LEFT] && !cell.next[i].next[LEFT].filled) {
            }
            else {
                return true;
            }
        }

        return false;
    };
    var getOpenCells = function(cell,prevDir,size) {
        var openCells = [];
        var numOpenCells = 0;
        for (i=0; i<4; i++) {
            if (isOpenCell(cell,i,prevDir,size)) {
                openCells.push(i);
                numOpenCells++;
            }
        }
        return { openCells: openCells, numOpenCells: numOpenCells };
    };
    var connectCell = function(cell,dir) {
        cell.connect[dir] = true;
        cell.next[dir].connect[(dir+2)%4] = true;
        if (cell.x == 0 && dir == RIGHT) {
            cell.connect[LEFT] = true;
        }
    };

    var gen = function() {
    
        var cell;      // cell at the center of growth (open cells are chosen around this cell)
        var newCell;   // most recent cell filled
        var firstCell; // the starting cell of the current group

        var openCells;    // list of open cells around the center cell
        var numOpenCells; // size of openCells

        var dir; // the most recent direction of growth relative to the center cell
        var i;   // loop control variable used for iterating directions

        var numFilled = 0;  // current count of total cells filled
        var numGroups;      // current count of cell groups created
        var size;           // current number of cells in the current group

        var probStopGrowingAtSize = preset.probStopGrowingAtSize; // probability of stopping growth at sizes...

        // A single cell group of size 1 is allowed at each row at y=0 and y=rows-1,
        // so keep count of those created.
        var singleCount = {};
        singleCount[0] = singleCount[rows-1] = 0;
        var probTopAndBotSingleCellJoin = 0.35;

        // A count and limit of the number long pieces (i.e. an "L" of size 4 or "T" of size 5)
        var longPieces = 0;
        var maxLongPieces = preset.maxLongPieces;
        var probExtendAtSize2 = preset.probExtendAtSize2;
        var probExtendAtSize3or4 = preset.probExtendAtSize3or4;

        var fillCell = function(cell) {
            cell.filled = true;
            cell.no = numFilled++;
            cell.group = numGroups;
        };

        for (numGroups=0; ; numGroups++) {

            // find all the leftmost empty cells
            openCells = getLeftMostEmptyCells();

            // stop add pieces if there are no more empty cells.
            numOpenCells = openCells.length;
            if (numOpenCells == 0) {
                break;
            }

            // choose the center cell to be a random open cell, and fill it.
            firstCell = cell = openCells[getRandomInt(0,numOpenCells-1)];
            fillCell(cell);

            // randomly allow one single-cell piece on the top or bottom of the map.
            if (cell.x < cellColsOf()-1 && (cell.y in singleCount) && Math.random() <= probTopAndBotSingleCellJoin) {
                if (singleCount[cell.y] == 0) {
                    cell.connect[cell.y == 0 ? UP : DOWN] = true;
                    singleCount[cell.y]++;
                    continue;
                }
            }

            // number of cells in this contiguous group
            size = 1;

            if (cell.x == cellColsOf()-1) {
                // if the first cell is at the right edge, then don't grow it.
                cell.connect[RIGHT] = true;
                cell.isRaiseHeightCandidate = true;
            }
            else {
                // only allow the piece to grow to the preset's max size.
                while (size < preset.maxSize) {

                    var stop = false;

                    if (size == 2) {
                        // With a horizontal 2-cell group, try to turn it into a 4-cell "L" group.
                        // This is done here because this case cannot be reached when a piece has already grown to size 3.
                        var c = firstCell;
                        if (c.x > 0 && c.connect[RIGHT] && c.next[RIGHT] && c.next[RIGHT].next[RIGHT]) {
                            if (longPieces < maxLongPieces && Math.random() <= probExtendAtSize2) {

                                c = c.next[RIGHT].next[RIGHT];
                                var dirs = {};
                                if (isOpenCell(c,UP)) {
                                    dirs[UP] = true;
                                }
                                if (isOpenCell(c,DOWN)) {
                                    dirs[DOWN] = true;
                                }

                                if (dirs[UP] && dirs[DOWN]) {
                                    i = [UP,DOWN][getRandomInt(0,1)];
                                }
                                else if (dirs[UP]) {
                                    i = UP;
                                }
                                else if (dirs[DOWN]) {
                                    i = DOWN;
                                }
                                else {
                                    i = undefined;
                                }

                                if (i != undefined) {
                                    connectCell(c,LEFT);
                                    fillCell(c);
                                    connectCell(c,i);
                                    fillCell(c.next[i]);
                                    longPieces++;
                                    size+=2;
                                    stop = true;
                                }
                            }
                        }
                    }

                    if (!stop) {
                        // find available open adjacent cells.
                        var result = getOpenCells(cell,dir,size);
                        openCells = result['openCells'];
                        numOpenCells = result['numOpenCells'];

                        // if no open cells found from center point, then use the last cell as the new center
                        // but only do this if we are of length 2 to prevent numerous short pieces.
                        // then recalculate the open adjacent cells.
                        if (numOpenCells == 0 && size == 2) {
                            cell = newCell;
                            result = getOpenCells(cell,dir,size);
                            openCells = result['openCells'];
                            numOpenCells = result['numOpenCells'];
                        }

                        // no more adjacent cells, so stop growing this piece.
                        if (numOpenCells == 0) {
                            stop = true;
                        }
                        else {
                            // choose a random valid direction to grow.
                            dir = openCells[getRandomInt(0,numOpenCells-1)];
                            newCell = cell.next[dir];

                            // connect the cell to the new cell.
                            connectCell(cell,dir);

                            // fill the cell
                            fillCell(newCell);

                            // increase the size count of this piece.
                            size++;

                            // don't let center pieces grow past 3 cells
                            if (firstCell.x == 0 && size == 3) {
                                stop = true;
                            }

                            // Use a probability to determine when to stop growing the piece.
                            if (Math.random() <= probStopGrowingAtSize[size]) {
                                stop = true;
                            }
                        }
                    }

                    // Close the piece.
                    if (stop) {

                        if (size == 1) {
                            // This is provably impossible because this loop is never entered with size==1.
                        }
                        else if (size == 2) {

                            // With a vertical 2-cell group, attach to the right wall if adjacent.
                            var c = firstCell;
                            if (c.x == cellColsOf()-1) {

                                // select the top cell
                                if (c.connect[UP]) {
                                    c = c.next[UP];
                                }
                                c.connect[RIGHT] = c.next[DOWN].connect[RIGHT] = true;
                            }
                            
                        }
                        else if (size == 3 || size == 4) {

                            // Try to extend group to have a long leg
                            if (longPieces < maxLongPieces && firstCell.x > 0 && Math.random() <= probExtendAtSize3or4) {
                                var dirs = [];
                                var dirsLength = 0;
                                for (i=0; i<4; i++) {
                                    if (cell.connect[i] && isOpenCell(cell.next[i],i)) {
                                        dirs.push(i);
                                        dirsLength++;
                                    }
                                }
                                if (dirsLength > 0) {
                                    i = dirs[getRandomInt(0,dirsLength-1)];
                                    c = cell.next[i];
                                    connectCell(c,i);
                                    fillCell(c.next[i]);
                                    longPieces++;
                                }
                            }
                        }

                        break;
                    }
                }
            }
        }
        setResizeCandidates();
    };


    var setResizeCandidates = function() {
        var i;
        var c,q,c2,q2;
        var x,y;
        for (i=0; i<rows*cellColsOf(); i++) {
            c = cells[i];
            x = i % cellColsOf();
            y = Math.floor(i/cellColsOf());

            // determine if it has flexible height

            //
            // |_|
            //
            // or
            //  _
            // | |
            //
            q = c.connect;
            if ((c.x == 0 || !q[LEFT]) &&
                (c.x == cellColsOf()-1 || !q[RIGHT]) &&
                q[UP] != q[DOWN]) {
                c.isRaiseHeightCandidate = true;
            }

            //  _ _
            // |_ _|
            //
            c2 = c.next[RIGHT];
            if (c2 != undefined) {
                q2 = c2.connect;
                if (((c.x == 0 || !q[LEFT]) && !q[UP] && !q[DOWN]) &&
                    ((c2.x == cellColsOf()-1 || !q2[RIGHT]) && !q2[UP] && !q2[DOWN])
                    ) {
                    c.isRaiseHeightCandidate = c2.isRaiseHeightCandidate = true;
                }
            }

            // determine if it has flexible width

            // if cell is on the right edge with an opening to the right
            if (c.x == cellColsOf()-1 && q[RIGHT]) {
                c.isShrinkWidthCandidate = true;
            }

            //  _
            // |_
            // 
            // or
            //  _
            //  _|
            //
            if ((c.y == 0 || !q[UP]) &&
                (c.y == rows-1 || !q[DOWN]) &&
                q[LEFT] != q[RIGHT]) {
                c.isShrinkWidthCandidate = true;
            }

        }
    };

    // Identify if a cell is the center of a cross.
    var cellIsCrossCenter = function(c) {
        return c.connect[UP] && c.connect[RIGHT] && c.connect[DOWN] && c.connect[LEFT];
    };

    var chooseNarrowCols = function() {

        var canShrinkWidth = function(x,y) {

            // Can cause no more tight turns.
            if (y==rows-1) {
                return true;
            }

            // get the right-hand-side bound
            var x0;
            var c,c2;
            for (x0=x; x0<cellColsOf(); x0++) {
                c = cells[x0+y*cellColsOf()];
                c2 = c.next[DOWN]
                if ((!c.connect[RIGHT] || cellIsCrossCenter(c)) &&
                    (!c2.connect[RIGHT] || cellIsCrossCenter(c2))) {
                    break;
                }
            }

            // build candidate list
            var candidates = [];
            var numCandidates = 0;
            for (; c2; c2=c2.next[LEFT]) {
                if (c2.isShrinkWidthCandidate) {
                    candidates.push(c2);
                    numCandidates++;
                }

                // cannot proceed further without causing irreconcilable tight turns
                if ((!c2.connect[LEFT] || cellIsCrossCenter(c2)) &&
                    (!c2.next[UP].connect[LEFT] || cellIsCrossCenter(c2.next[UP]))) {
                    break;
                }
            }
            shuffle(candidates);

            var i;
            for (i=0; i<numCandidates; i++) {
                c2 = candidates[i];
                if (canShrinkWidth(c2.x,c2.y)) {
                    c2.shrinkWidth = true;
                    narrowCols[c2.y] = c2.x;
                    return true;
                }
            }

            return false;
        };

        var x;
        var c;
        for (x=cellColsOf()-1; x>=0; x--) {
            c = cells[x];
            if (c.isShrinkWidthCandidate && canShrinkWidth(x,0)) {
                c.shrinkWidth = true;
                narrowCols[c.y] = c.x;
                return true;
            }
        }

        return false;
    };

    var chooseTallRows = function() {

        var canRaiseHeight = function(x,y) {

            // Can cause no more tight turns.
            if (x==cellColsOf()-1) {
                return true;
            }

            // find the first cell below that will create too tight a turn on the right
            var y0;
            var c;
            var c2;
            for (y0=y; y0>=0; y0--) {
                c = cells[x+y0*cellColsOf()];
                c2 = c.next[RIGHT]
                if ((!c.connect[UP] || cellIsCrossCenter(c)) && 
                    (!c2.connect[UP] || cellIsCrossCenter(c2))) {
                    break;
                }
            }

            // Proceed from the right cell upwards, looking for a cell that can be raised.
            var candidates = [];
            var numCandidates = 0;
            for (; c2; c2=c2.next[DOWN]) {
                if (c2.isRaiseHeightCandidate) {
                    candidates.push(c2);
                    numCandidates++;
                }

                // cannot proceed further without causing irreconcilable tight turns
                if ((!c2.connect[DOWN] || cellIsCrossCenter(c2)) &&
                    (!c2.next[LEFT].connect[DOWN] || cellIsCrossCenter(c2.next[LEFT]))) {
                    break;
                }
            }
            shuffle(candidates);

            var i;
            for (i=0; i<numCandidates; i++) {
                c2 = candidates[i];
                if (canRaiseHeight(c2.x,c2.y)) {
                    c2.raiseHeight = true;
                    tallRows[c2.x] = c2.y;
                    return true;
                }
            }

            return false;
        };

        // From the top left, examine cells below until hitting top of ghost house.
        // A raisable cell must be found before the ghost house.
        var y;
        var c;
        for (y=0; y<seedRowOf(); y++) {
            c = cells[y*cellColsOf()];
            if (c.isRaiseHeightCandidate && canRaiseHeight(0,y)) {
                c.raiseHeight = true;
                tallRows[c.x] = c.y;
                return true;
            }
        }

        return false;
    };

    // This is a function to detect impurities in the map that have no heuristic implemented to avoid it yet in gen().
    var isDesirable = function() {

        // ensure a solid top right corner
        var c = cells[cellColsOf()-1];
        if (c.connect[UP] || c.connect[RIGHT]) {
            global.__dbg = { stage: 'corner-top' }; return false;
        }

        // ensure a solid bottom right corner
        c = cells[rows*cellColsOf()-1];
        if (c.connect[DOWN] || c.connect[RIGHT]) {
            global.__dbg = { stage: 'corner-bot' }; return false;
        }

        // ensure there are no two stacked/side-by-side 2-cell pieces.
        var isHori = function(x,y) {
            var q1 = cells[x+y*cellColsOf()].connect;
            var q2 = cells[x+1+y*cellColsOf()].connect;
            return !q1[UP] && !q1[DOWN] && (x==0 || !q1[LEFT]) && q1[RIGHT] && 
                   !q2[UP] && !q2[DOWN] && q2[LEFT] && !q2[RIGHT];
        };
        var isVert = function(x,y) {
            var q1 = cells[x+y*cellColsOf()].connect;
            var q2 = cells[x+(y+1)*cellColsOf()].connect;
            if (x==cellColsOf()-1) {
                // special case (we can consider two single cells as vertical at the right edge)
                return !q1[LEFT] && !q1[UP] && !q1[DOWN] &&
                       !q2[LEFT] && !q2[UP] && !q2[DOWN];
            }
            return !q1[LEFT] && !q1[RIGHT] && !q1[UP] && q1[DOWN] && 
                   !q2[LEFT] && !q2[RIGHT] && q2[UP] && !q2[DOWN];
        };
        var x,y;
        var g;
        for (y=0; y<rows-1; y++) {
            for (x=0; x<cellColsOf()-1; x++) {
                if (isHori(x,y) && isHori(x,y+1) ||
                    isVert(x,y) && isVert(x+1,y)) {

                    // don't allow them in the middle because they'll be two large when reflected.
                    if (x==0) {
                        global.__dbg = { stage: 'stacked' }; return false;
                    }

                    // Join the four cells to create a square.
                    cells[x+y*cellColsOf()].connect[DOWN] = true;
                    cells[x+y*cellColsOf()].connect[RIGHT] = true;
                    g = cells[x+y*cellColsOf()].group;

                    cells[x+1+y*cellColsOf()].connect[DOWN] = true;
                    cells[x+1+y*cellColsOf()].connect[LEFT] = true;
                    cells[x+1+y*cellColsOf()].group = g;

                    cells[x+(y+1)*cellColsOf()].connect[UP] = true;
                    cells[x+(y+1)*cellColsOf()].connect[RIGHT] = true;
                    cells[x+(y+1)*cellColsOf()].group = g;

                    cells[x+1+(y+1)*cellColsOf()].connect[UP] = true;
                    cells[x+1+(y+1)*cellColsOf()].connect[LEFT] = true;
                    cells[x+1+(y+1)*cellColsOf()].group = g;
                }
            }
        }

        if (!chooseTallRows()) {
            global.__dbg = { stage: 'tall' }; return false;
        }

        if (!chooseNarrowCols()) {
            global.__dbg = { stage: 'narrow' }; return false;
        }

        return true;
    };

    // Dead-end check on the tile grid: a walkable tile with at most one
    // walkable 4-neighbor is a dead end. The player start row and the ghost
    // set the final position and size of each cell when upscaling the simple model to actual size
    var setUpScaleCoords = function() {
        var i,c;
        for (i=0; i<rows*cellColsOf(); i++) {
            c = cells[i];
            c.final_x = c.x*3;
            if (narrowCols[c.y] < c.x) {
                c.final_x--;
            }
            c.final_y = c.y*3;
            if (tallRows[c.x] < c.y) {
                c.final_y++;
            }
            c.final_w = c.shrinkWidth ? 2 : 3;
            c.final_h = c.raiseHeight ? 4 : 3;
        }
    };

    var reassignGroup = function(oldg,newg) {
        var i;
        var c;
        for (i=0; i<rows*cellColsOf(); i++) {
            c = cells[i];
            if (c.group == oldg) {
                c.group = newg;
            }
        }
    };

    var createTunnels = function() {

        // declare candidates
        var singleDeadEndCells = [];
        var topSingleDeadEndCells = [];
        var botSingleDeadEndCells = [];

        var voidTunnelCells = [];
        var topVoidTunnelCells = [];
        var botVoidTunnelCells = [];

        var edgeTunnelCells = [];
        var topEdgeTunnelCells = [];
        var botEdgeTunnelCells = [];

        var doubleDeadEndCells = [];

        // top-bottom candidates, on the north edge. A north-edge cell opens a
        // vertical warp when connected UP (gap in the top border); getTiles
        // mirrors it so the mouth lands on both tile rows 0 and subrows-1
        // in the same column.
        //   topEdgeCells:     horizontal interior north-edge cell (carveable)
        //   topDeadEndCells:  UP-blocked only by a solid side neighbor

        var topEdgeCells = [];      // carveable interior north-edge cell
        var topDeadEndCells = [];   // UP-blocked only by a solid side neighbor
        var topVoidCells = [];      // already connected UP with a solid side neighbor

        var numTunnelsCreated = 0;

        // prepare candidates (left-right tunnels, on the east edge)
        var c;
        var upDead;
        var downDead;
        for (y=0; y<rows; y++) {
            c = cells[cellColsOf()-1+y*cellColsOf()];
            if (c.connect[UP]) {
                continue;
            }
            if (c.y > 1 && c.y < rows-2) {
                c.isEdgeTunnelCandidate = true;
                edgeTunnelCells.push(c);
                if (c.y <= 2) {
                    topEdgeTunnelCells.push(c);
                }
                else if (c.y >= 5) {
                    botEdgeTunnelCells.push(c);
                }
            }
            upDead = (!c.next[UP] || c.next[UP].connect[RIGHT]);
            downDead = (!c.next[DOWN] || c.next[DOWN].connect[RIGHT]);
            if (c.connect[RIGHT]) {
                if (upDead) {
                    c.isVoidTunnelCandidate = true;
                    voidTunnelCells.push(c);
                    if (c.y <= 2) {
                        topVoidTunnelCells.push(c);
                    }
                    else if (c.y >= 6) {
                        botVoidTunnelCells.push(c);
                    }
                }
            }
            else {
                if (c.connect[DOWN]) {
                    continue;
                }
                if (upDead != downDead) {
                    if (!c.raiseHeight && y < rows-1 && !c.next[LEFT].connect[LEFT]) {
                        singleDeadEndCells.push(c);
                        c.isSingleDeadEndCandidate = true;
                        c.singleDeadEndDir = upDead ? UP : DOWN;
                        var offset = upDead ? 1 : 0;
                        if (c.y <= 1+offset) {
                            topSingleDeadEndCells.push(c);
                        }
                        else if (c.y >= 5+offset) {
                            botSingleDeadEndCells.push(c);
                        }
                    }
                }
                else if (upDead && downDead) {
                    if (y > 0 && y < rows-1) {
                        if (c.next[LEFT].connect[UP] && c.next[LEFT].connect[DOWN]) {
                            c.isDoubleDeadEndCandidate = true;
                            if (c.y >= 2 && c.y <= 5) {
                                doubleDeadEndCells.push(c);
                            }
                        }
                    }
                }
            }
        }

        // prepare top-bottom candidates (north edge, excluding corners with
        // a 2-tile margin: cells 0..1 and cellColsOf()-2..cellColsOf()-1 are never mouths).
        // A mouth is a gap in the top border carved by connect[UP] on a
        // north-edge cell; getTiles mirrors it to both tile rows 0 and
        // subrows-1. Candidates mirror joinWalls' top-boundary join: prefer
        // cells that already have an open side neighbor so the new border
        // opening does not create a dead end, and fall back to any interior
        // north-edge cell. Cells already connected UP are void candidates.
        var leftOpen, rightOpen, x2;
        for (x2=2; x2<cellColsOf()-2; x2++) {
            c = cells[x2];
            leftOpen  = !!(c.next[LEFT]  && c.next[LEFT].connect[UP]);
            rightOpen = !!(c.next[RIGHT] && c.next[RIGHT].connect[UP]);
            if (c.connect[UP]) {
                c.isTopVoidCandidate = true;
                topVoidCells.push(c);
            }
            else if (leftOpen || rightOpen) {
                c.isTopDeadEndCandidate = true;
                topDeadEndCells.push(c);
            }
            else {
                c.isTopEdgeCandidate = true;
                topEdgeCells.push(c);
            }
        }

        // choose tunnels from candidates.
        // Two draws, left-right (east edge) and top-bottom (north edge).
        // Budget: 0-2 tunnels per axis, 0-4 total. Draw: 50% -> 0, 25% -> 1,
        // 25% -> 2 (avg 0.75/axis). If both axes draw 0, redraw the map to
        // guarantee at least one tunnel per map. Top-bottom cap: each pick
        // ships two mirrored gap columns, so a 2-pick draw keeps a random
        // subset of ONE pick (see the cap rule below) -> max 2 TB tunnels.
        var drawTunnels = function() {
            var roll = Math.random();
            if (roll < 0.5) return 0;
            if (roll < 0.75) return 1;
            return 2;
        };
        var numTBDesired = drawTunnels();
        var numLRDesired = drawTunnels();
        if (numTBDesired + numLRDesired == 0) {
            // Both axes drew 0: redraw the map (return false to trigger continue)
            return false;
        }
        var selectSingleDeadEnd = function(c) {
            c.connect[RIGHT] = true;
            if (c.singleDeadEndDir == UP) {
                c.topTunnel = true;
            }
            else {
                c.next[DOWN].topTunnel = true;
            }
        };

        // left-right tunnels
        if (numLRDesired == 1) {
            if (c = randomElement(voidTunnelCells)) {
                c.topTunnel = true;
            }
            else if (c = randomElement(singleDeadEndCells)) {
                selectSingleDeadEnd(c);
            }
            else if (c = randomElement(edgeTunnelCells)) {
                c.topTunnel = true;
            }
            else {
                return false;
            }
        }
        else if (numLRDesired == 2) {
            if (c = randomElement(doubleDeadEndCells)) {
                c.connect[RIGHT] = true;
                c.topTunnel = true;
                c.next[DOWN].topTunnel = true;
            }
            else {
                numTunnelsCreated = 1;
                if (c = randomElement(topVoidTunnelCells)) {
                    c.topTunnel = true;
                }
                else if (c = randomElement(topSingleDeadEndCells)) {
                    selectSingleDeadEnd(c);
                }
                else if (c = randomElement(topEdgeTunnelCells)) {
                    c.topTunnel = true;
                }
                else {
                    // could not find a top tunnel opening
                    numTunnelsCreated = 0;
                }

                if (c = randomElement(botVoidTunnelCells)) {
                    c.topTunnel = true;
                }
                else if (c = randomElement(botSingleDeadEndCells)) {
                    selectSingleDeadEnd(c);
                }
                else if (c = randomElement(botEdgeTunnelCells)) {
                    c.topTunnel = true;
                }
                else {
                    // could not find a bottom tunnel opening
                    if (numTunnelsCreated == 0) {
                        return false;
                    }
                }
            }
        }

        // top-bottom tunnels (each opening carves connect[UP] on a north-edge
        // cell). Mirror the left-right fallback chain: prefer the safest pool
        // first, then fall back through the others, and give up (skip the
        // top-bottom tunnels) only when every pool is empty.
        var openTop = function(c) {
            c.connect[UP] = true;
            c.topTunnel = true;
            c.topBottomTunnel = true; // distinct from side mouths: the straight-through
                                      // checks below are directional, and topTunnel is
                                      // shared by both kinds.
        };
        // Merge the three u/d pools and shuffle: pick uniformly across all
        // candidate cells rather than pool-order-first (dead-end cells used to
        // always win, biasing mouth locations toward the map center).
        var shuffle = function(arr) {
            for (var i = arr.length - 1; i > 0; i--) {
                var j = Math.floor(Math.random() * (i + 1));
                var tmp = arr[i];
                arr[i] = arr[j];
                arr[j] = tmp;
            }
        };
        var topMerged = topDeadEndCells.concat(topEdgeCells, topVoidCells);
        shuffle(topMerged);
        var pickTop = function(exclude) {
            for (var j = 0; j < topMerged.length; j++) {
                if (topMerged[j] != exclude) {
                    return topMerged[j];
                }
            }
            return null;
        };
        // Raw output columns a pick's mouth mirrors to. Mirrors the getTiles
        // math locally (midcols there = subcols-2 = (cellColsOf()*3-1+2)-2 = cellColsOf()*3-1;
        // setTile: x -> raw midcols + x - 2 and midcols - 1 - x, where
        // x = final_x + x0, x0 in 0..final_w-1).
        var mc = midcolsOf();
        var mouthRawCols = function(c) {
            var rawCols = [];
            for (var x0 = 0; x0 < c.final_w; x0++) {
                var raw = c.final_x + x0 - 2;
                rawCols.push(mc + raw, mc - 1 - raw);
            }
            return rawCols;
        };
        // Second pick's mouth must not sit adjacent to the first's: each mouth
        // is 2 raw columns wide, and adjacent mouths merge into one wide border
        // gap group (counted as >1 tunnel by the checker). Require >=3 raw
        // columns between any two of their mirror columns. Falls back to any
        // remaining cell if the spacing filter empties the pool.
        var pickTopSpaced = function(c1) {
            if (!c1) return pickTop(null);
            var cols1 = mouthRawCols(c1);
            var minDist = function(c2) {
                var d = 99;
                for (var a = 0; a < cols1.length; a++) {
                    for (var b = 0; b < mouthRawCols(c2).length; b++) {
                        d = Math.min(d, Math.abs(cols1[a] - mouthRawCols(c2)[b]));
                    }
                }
                return d;
            };
            for (var j = 0; j < topMerged.length; j++) {
                var cj = topMerged[j];
                if (cj == c1) continue;
                if (minDist(cj) >= 3) return cj;
            }
            return pickTop(c1);
        };
        if (numTBDesired == 1) {
            if (c = pickTop(null)) {
                openTop(c);
            }
            else {
                // no north-edge cell can take an opening: skip top-bottom
                numTBDesired = 0;
            }
        }
        else if (numTBDesired == 2) {
            var c1 = pickTop(null);
            var c2b = pickTopSpaced(c1);
            if (c1) {
                // Keep/discard at the pick level: a tunnel is a matched pair of
                // opposite border gaps, so the pick decides whether the pair
                // exists and the mirror follows from it -- one kept pick = one
                // vertical tunnel. Coin-flip each pick independently (p=0.5)
                // BEFORE opening, so dropped cells are never touched (no
                // carving, no re-sealing, no dead-end repair). Two independent
                // flips ship 0, 1, or 2 vertical tunnels per map (~25/50/25),
                // and the max-2-per-axis cap holds by construction (2 picks max).
                // (The mirror write places one pick's mouth at two raw columns;
                // those two gaps form ONE tunnel pair, not two. The second pick
                // is spacing-filtered so the two mouths never merge into one
                // wide gap group.)
                if (Math.random() < 0.5) {
                    openTop(c1);
                }
                if (c2b && Math.random() < 0.5) {
                    openTop(c2b);
                }
                numTBDesired = 0; // picks already opened; nothing more to draw
            }
            else {
                numTBDesired = 0;
            }
        }

        // don't allow a path to cut straight through a map (through tunnels).
        // The two checks are directional: the first walks leftward from a
        // side mouth, the second walks downward from a top-bottom mouth.
        // topTunnel marks both kinds, so each loop filters on its own kind.
        var exit,topy,topx;
        for (y=0; y<rows; y++) {
            c = cells[cellColsOf()-1+y*cellColsOf()];
            if (c.topTunnel && !c.topBottomTunnel) {
                exit = true;
                topy = c.final_y;
                while (c.next[LEFT]) {
                    c = c.next[LEFT];
                    if (!c.connect[UP] && c.final_y == topy) {
                        continue;
                    }
                    else {
                        exit = false;
                        break;
                    }
                }
                if (exit) {
                    return false;
                }
            }
        }
        for (x=0; x<cellColsOf(); x++) {
            c = cells[x];
            if (c.topBottomTunnel) {
                exit = true;
                topx = c.final_x;
                c = c.next[DOWN];
                while (c) {
                    if (!c.connect[LEFT] && c.final_x == topx) {
                        c = c.next[DOWN];
                    }
                    else {
                        exit = false;
                        break;
                    }
                }
                if (exit) {
                    return false;
                }
            }
        }

        // clear unused void tunnels (dead ends)
        var len = voidTunnelCells.length;
        var i;

        var replaceGroup = function(oldg,newg) {
            var i,c;
            for (i=0; i<rows*cellColsOf(); i++) {
                c = cells[i];
                if (c.group == oldg) {
                    c.group = newg;
                }
            }
        };
        for (i=0; i<len; i++) {
            c = voidTunnelCells[i];
            if (!c.topTunnel) {
                replaceGroup(c.group, c.next[UP].group);
                c.connect[UP] = true;
                c.next[UP].connect[DOWN] = true;
            }
        }

        return true;
    };

    var joinWalls = function() {

        // randomly join wall pieces to the boundary to increase difficulty

        var x,y;
        var c;

        // join cells to the top boundary
        for (x=0; x<cellColsOf(); x++) {
            c = cells[x];
            if (!c.connect[LEFT] && !c.connect[RIGHT] && !c.connect[UP] &&
                (!c.connect[DOWN] || !c.next[DOWN].connect[DOWN])) {

                // ensure it will not create a dead-end
                if ((!c.next[LEFT] || !c.next[LEFT].connect[UP]) &&
                    (c.next[RIGHT] && !c.next[RIGHT].connect[UP])) {

                    // prevent connecting very large piece
                    if (!(c.next[DOWN] && c.next[DOWN].connect[RIGHT] && c.next[DOWN].next[RIGHT].connect[RIGHT])) {
                        c.isJoinCandidate = true;
                        if (Math.random() <= 0.25) {
                            c.connect[UP] = true;
                        }
                    }
                }
            }
        }

        // join cells to the bottom boundary
        for (x=0; x<cellColsOf(); x++) {
            c = cells[x+(rows-1)*cellColsOf()];
            if (!c.connect[LEFT] && !c.connect[RIGHT] && !c.connect[DOWN] &&
                (!c.connect[UP] || !c.next[UP].connect[UP])) {

                // ensure it will not creat a dead-end
                if ((!c.next[LEFT] || !c.next[LEFT].connect[DOWN]) &&
                    (c.next[RIGHT] && !c.next[RIGHT].connect[DOWN])) {

                    // prevent connecting very large piece
                    if (!(c.next[UP] && c.next[UP].connect[RIGHT] && c.next[UP].next[RIGHT].connect[RIGHT])) {
                        c.isJoinCandidate = true;
                        if (Math.random() <= 0.25) {
                            c.connect[DOWN] = true;
                        }
                    }
                }
            }
        }

        // join cells to the right boundary
        var c2;
        for (y=1; y<rows-1; y++) {
            c = cells[cellColsOf()-1+y*cellColsOf()];
            if (c.raiseHeight) {
                continue;
            }
            if (!c.connect[RIGHT] && !c.connect[UP] && !c.connect[DOWN] &&
                !c.next[UP].connect[RIGHT] && !c.next[DOWN].connect[RIGHT]) {
                if (c.connect[LEFT]) {
                    c2 = c.next[LEFT];
                    if (!c2.connect[UP] && !c2.connect[DOWN] && !c2.connect[LEFT]) {
                        c.isJoinCandidate = true;
                        if (Math.random() <= 0.5) {
                            c.connect[RIGHT] = true;
                        }
                    }
                }
            }
        }
    };

    // Single attempt: the outer generateMap gate retries on wallgroup /
    // defect / PP-reachability. No probe loop, no un-mirror passes.
    reset();
    gen();
    if (!isDesirable()) { if (!global.__dbg) global.__dbg = { stage: 'desirable' }; return null; }
    global.__dbg = { stage: 'desirable-ok' };
    setUpScaleCoords();
    joinWalls();
    if (!createTunnels()) { global.__dbg = { stage: 'tunnels' }; return null; }
    var __g = getTiles();
    if (!__g) { global.__dbg = { stage: 'tiles' }; return null; }
    global.__dbg = { stage: 'ok' };
    return __g;
};

// Transform the simple cells to a tile array used for creating the map.
var getTiles = function() {

    var tiles = []; // each is a character indicating a wall(|), path(.), or blank(_).
    var tileCells = []; // maps each tile to a specific cell of our simple map
    var subrows = subrowsOf();
    var subcols = subcolsOf();

    var midcols = midcolsOf();
    var fullcols = fullcolsOf();

    // getter and setter for tiles (ensures vertical symmetry axis)
    var setTile = function(x,y,v) {
        if (x<0 || x>subcols-1 || y<0 || y>subrows-1) {
            return;
        }
        x -= 2;
        tiles[midcols+x+y*fullcols] = v;
        tiles[midcols-1-x+y*fullcols] = v;
    };
    var getTile = function(x,y) {
        if (x<0 || x>subcols-1 || y<0 || y>subrows-1) {
            return undefined;
        }
        x -= 2;
        return tiles[midcols+x+y*fullcols];
    };

    // getter and setter for tile cells
    var setTileCell = function(x,y,cell) {
        if (x<0 || x>subcols-1 || y<0 || y>subrows-1) {
            return;
        }
        x -= 2;
        tileCells[x+y*subcols] = cell;
    };
    var getTileCell = function(x,y) {
        if (x<0 || x>subcols-1 || y<0 || y>subrows-1) {
            return undefined;
        }
        x -= 2;
        return tileCells[x+y*subcols];
    };

    // initialize tiles
    var i;
    for (i=0; i<subrows*fullcols; i++) {
        tiles.push('_');
    }
    for (i=0; i<subrows*subcols; i++) {
        tileCells.push(undefined);
    }

    // set tile cells
    var c;
    var x,y,w,h;
    var x0,y0;
    for (i=0; i<rows*cellColsOf(); i++) {
        c = cells[i];
        for (x0=0; x0<c.final_w; x0++) {
            for (y0=0; y0<c.final_h; y0++) {
                setTileCell(c.final_x+x0,c.final_y+1+y0,c);
            }
        }
    }

    // set path tiles
    var cl, cu;
    for (y=0; y<subrows; y++) {
        for (x=0; x<subcols; x++) {
            c = getTileCell(x,y); // cell
            cl = getTileCell(x-1,y); // left cell
            cu = getTileCell(x,y-1); // up cell

            if (c) {
                // inside map
                if (cl && c.group != cl.group || // at vertical boundary
                    cu && c.group != cu.group || // at horizontal boundary
                    !cu && !c.connect[UP]) { // at top boundary
                    setTile(x,y,'.');
                }
            }
            else {
                // outside map
                if (cl && (!cl.connect[RIGHT] || getTile(x-1,y) == '.') || // at right boundary
                    cu && (!cu.connect[DOWN] || getTile(x,y-1) == '.')) { // at bottom boundary
                    setTile(x,y,'.');
                }
            }

            // at corner connecting two paths
            if (getTile(x-1,y) == '.' && getTile(x,y-1) == '.' && getTile(x-1,y-1) == '_') {
                setTile(x,y,'.');
            }
        }
    }

    // extend tunnels
    // left-right mouths: east-edge cell (mirrored to both tile columns 0 and
    // subcols-1). top-bottom mouths: north-edge cell (mirrored to both tile
    // rows 0 and subrows-1).
    var y,x;
    for (c=cells[cellColsOf()-1]; c; c = c.next[DOWN]) {
        if (c.topTunnel && !c.topBottomTunnel) {
            y = c.final_y+1;
            setTile(subcols-1, y,'.');
            setTile(subcols-2, y,'.');
        }
    }
    // top-bottom mouths: north-edge cell (mirrored to both tile rows 0 and
    // subrows-1), at the cell's final_x column. The mouth must connect into
    // the player floor: carve the tiles straight down from the opening until
    // floor is reached, so the mouth isn't an isolated pocket.
    // House raw-column band: the ghost door is at setTile(2,12,'-') which maps
    // to raw cellColsOf() 13–14 (mirror pair of cell-x=2). The house fragment (10 wide)
    // has its door at raw cellColsOf() hx+4..hx+5, so hx=9; house spans raw cellColsOf() 9–18,
    // rows 11–17 (hy=11 since door row hy+1=12). During the mouth carve, never
    // write to tiles inside this band (protects house walls/interior from R4).
    var houseRawX0 = houseXOf(), houseRawX1 = houseXOf() + 9, houseRawY0 = houseYOf(), houseRawY1 = houseYOf() + 6;
    // Safe setTile wrapper: skips writes whose mirror raw column falls in the
    // house band at a house row. Used only during the mouth carve phase.
    var safeSetTile = function(cx, cy, v) {
        var raw = cx - 2;
        var rA = raw + midcols, rB = midcols - 1 - raw;
        if (cy >= houseRawY0 && cy <= houseRawY1) {
            if ((rA >= houseRawX0 && rA <= houseRawX1) ||
                (rB >= houseRawX0 && rB <= houseRawX1)) return; // house tile: skip
        }
        setTile(cx, cy, v);
    };
    var ct;
    for (x=0; x<cellColsOf(); x++) {
        ct = cells[x];
        if (ct.topBottomTunnel) {
            var tx = ct.final_x;
            ct.tbSkipped = false;
            safeSetTile(tx, 0, '.');
            safeSetTile(tx, subrows-1, '.');
            // Framed mouth: stamp 2-thick flanks and carve a capped channel.
            // All writes go through safeSetTile to protect the house.
            var ty, tyMax = Math.floor(subrows / 2);
            var carveCap = 10; // max vertical channel length from the edge
            // Flanks are short stamp strips (2 tiles) near each edge. A deeper
            // stamp let the maze lattice wall columns (2-wide, aligned with the
            // flank columns) continue below the stamp down to the first
            // horizontal corridor, so the wall group beside the mouth grew to
            // 6-10 tiles. Jut = 2: stamp rows 1-2 (top) / subrows-3..subrows-2
            // (bottom), then sever the lattice with a horizontal cross-corridor
            // one row inside the flanks (row 3 top / row 27 bottom).
            for (ty = 1; ty < 3; ty++) {
                safeSetTile(tx - 1, ty, '|');
                safeSetTile(tx - 2, ty, '|');
                safeSetTile(tx + 1, ty, '|');
                safeSetTile(tx + 2, ty, '|');
            }
            for (ty = subrows - 3; ty < subrows - 1; ty++) {
                safeSetTile(tx - 1, ty, '|');
                safeSetTile(tx - 2, ty, '|');
                safeSetTile(tx + 1, ty, '|');
                safeSetTile(tx + 2, ty, '|');
            }
            // Cross-corridor cut: open a horizontal floor corridor at the cut
            // row spanning the flank width (tx-2..tx+2), then extend sideways
            // until hitting existing floor so the cut's end tiles connect to the
            // maze instead of dead-ending (R8) or stranding an isolated pocket
            // (R9). Each safeSetTile write mirrors to both output columns, so
            // one cut serves the mirrored tunnel pair.
            var cutRow = function(cy) {
                var lx, lt, step;
                for (lx = tx - 2; lx <= tx + 2; lx++) safeSetTile(lx, cy, '.');
                // Extend left, then right, each independently until it lands on
                // existing floor or the sub-grid edge. (Extending in lockstep and
                // breaking on the first hit would strand the other direction's
                // end tiles as dead ends.)
                for (step = 0; step < 8; step++) {
                    lx = tx - 3 - step;
                    if (lx < 1) break;
                    lt = getTile(lx, cy);
                    if (lt === '.' || lt === 'o' || lt === ' ') break;
                    safeSetTile(lx, cy, '.');
                }
                for (step = 0; step < 8; step++) {
                    lx = tx + 3 + step;
                    if (lx > subcols - 2) break;
                    lt = getTile(lx, cy);
                    if (lt === '.' || lt === 'o' || lt === ' ') break;
                    safeSetTile(lx, cy, '.');
                }
            };
            cutRow(3);
            cutRow(subrows - 4);
            // Carve channel down from top mouth, capped.
            for (ty = 1; ty < tyMax && ty < carveCap; ty++) {
                var tAbove = getTile(tx, ty-1);
                if (tAbove === '.' || tAbove === 'o' || tAbove === ' ') break;
                safeSetTile(tx, ty, '.');
            }
            // Carve channel up from bottom mouth, capped (same off-by-one:
            // the mouth at row subrows-1 counts, so carve (carveCap-1) tiles).
            for (ty = subrows-2; ty > subrows-1-tyMax && ty > subrows-1-carveCap; ty--) {
                var tBelow = getTile(tx, ty+1);
                if (tBelow === '.' || tBelow === 'o' || tBelow === ' ') break;
                safeSetTile(tx, ty, '.');
            }
            // Sideways link from inner end of each carve.
            var link = function(startY, dirY) {
                var lx, ly = startY;
                for (var step = 0; step < 4; step++) {
                    for (lx = tx - 1 - step; lx <= tx + 1 + step; lx++) {
                        if (lx < 1 || lx > subcols - 2) continue;
                        var lt = getTile(lx, ly);
                        if (lt === '.' || lt === 'o' || lt === ' ') {
                            safeSetTile(lx, ly, '.');
                            return true;
                        }
                    }
                    var nt = getTile(tx, ly + dirY);
                    if (nt === '.' || nt === 'o' || nt === ' ') return true;
                    if (ly + dirY < 0 || ly + dirY > subrows - 1) return false;
                    ly += dirY;
                    safeSetTile(tx, ly, '.');
                }
                return false;
            };
            link(1, 1);
            link(subrows-2, -1);
        }
    }
    // Collect the mouth columns once: the fill-in pass exempts them and the
    // orphan pass seeds its reachability flood from them. Keep the cell refs
    // too: getTiles runs twice per attempt (probe, then final output), and the
    // stamp roll below must be the same in both runs or the probe validates a
    // different map than the one shipped.
    var tbMouthX = [];
    var tbMouthCells = [];
    for (x=0; x<cellColsOf(); x++) {
        if (cells[x].topBottomTunnel) { tbMouthX.push(cells[x].final_x); tbMouthCells.push(cells[x]); }
    }

    // (The 2-wide flanks beside each TB mouth are stamped during the mouth
    // carve above, before the channel is opened — so the carve never strands
    // them. The old post-carve stamp is now redundant.)

    // fill in walls
    // Top-bottom mouths are exempt: the whole mouth channel column (all rows)
    // must stay as carved, or this pass re-walls the interior channel cells the
    // mouth carve opened. That re-wall is what strands the stamp flanks at the
    // reconnect pass (fixMouth's carve then opens a wall cell whose only 2x2
    // thickness was the channel), killing the TB tunnel.
    // Conditional exemption: a mouth-column cell is exempt only while the
    // channel is still carved floor. Walls beside a dead-ended carve stay
    // wall (no stranded stubs); open channel cells are never re-walled here.
    var isTBEdge = function(xx, yy) {
        for (var m=0; m<tbMouthX.length; m++) {
            if (xx !== tbMouthX[m]) continue;
            var t = getTile(xx, yy);
            if (t === '.' || t === 'o' || t === ' ') return true;
        }
        return false;
    };
    for (y=0; y<subrows; y++) {
        for (x=0; x<subcols; x++) {
            // any blank tile that shares a vertex with a path tile should be a wall tile
            if (getTile(x,y) != '.' && !isTBEdge(x,y) && (getTile(x-1,y) == '.' || getTile(x,y-1) == '.' || getTile(x+1,y) == '.' || getTile(x,y+1) == '.' ||
                getTile(x-1,y-1) == '.' || getTile(x+1,y-1) == '.' || getTile(x+1,y+1) == '.' || getTile(x-1,y+1) == '.')) {
                setTile(x,y,'|');
            }
        }
    }

    // create the ghost door
    setTile(2, houseYOf()+1, '-');

    // ---- pillar-avoidance pass (R3) ----
    // The fill pass wall-ifies isolated blank tiles sitting in gaps between
    // parallel corridors; those lone wall tiles are 1-wide pillars (never in a
    // 2x2 block). Revert each interior pillar tile to blank floor ('_') when
    // doing so does not create a new interior dead end. Runs after the ghost
    // door is placed so the house region can be protected; frame tiles and
    // tiles adjacent to tunnel mouths are left alone.
    // NOTE: uses the raw tiles array directly (not getTile/setTile): the
    // shifted getters are mirror-limited to x <= subcols-1, so the right half
    // of the map (x > 15) would be invisible to a getTile-based scan, and
    // mirrored writes would clobber the frame columns.
    var r3Floor = function(t) { return t === '.' || t === 'o' || t === ' '; };
    var r3Raw = function(tx, ty) {
        if (tx < 0 || tx >= fullcols || ty < 0 || ty >= subrows) return undefined;
        return tiles[ty*fullcols + tx];
    };
    var r3Walk = function(tx, ty) {
        var n = 0;
        if (r3Floor(r3Raw(tx-1,ty))) n++;
        if (r3Floor(r3Raw(tx+1,ty))) n++;
        if (r3Floor(r3Raw(tx,ty-1))) n++;
        if (r3Floor(r3Raw(tx,ty+1))) n++;
        return n;
    };
    // raw column of a top-bottom mouth opening (setTile mirror pair)
    var r3MouthRawCols = [];
    for (var r3mi = 0; r3mi < tbMouthX.length; r3mi++) {
        var r3tx = tbMouthX[r3mi] - 2;
        r3MouthRawCols.push(r3tx + midcols, midcols - 1 - r3tx);
    }
    var r3NearMouth = function(tx, ty) {
        // frame row/col, or any tile in a top-bottom mouth column (the mouth
        // channel runs the full height; its wall tiles must stay wall)
        if (ty === 0 || ty === subrows-1 || tx === 0 || tx === fullcols-1) return true;
        for (var m=0; m<r3MouthRawCols.length; m++) {
            if (tx === r3MouthRawCols[m]) return true;
        }
        return false;
    };
    // Locate the ghost house in the raw tiles array (tile vocab: '-' door,
    // '_' house floor/blank, '|' wall). The house fragment is 7 rows x 10 cellColsOf();
    // in tile vocab the door row is '_','|','|','|','-','-','|','|','|','_' and
    // the three interior rows are '|', then 6x '_', then '|'.
    // Used to protect house tiles from the revert pass.
    var r3HouseBox = null;
    var r3HouseHH = 7, r3HouseHW = 10;
    (function() {
        var HH = r3HouseHH, HW = r3HouseHW;
        // Tile-vocab house fragment (verified against the tiles array and the
        // output grid): in the raw tiles array the house occupies columns
        // hx..hx+9 with
        //   row hy+1 (door):  '|','|','-','-','|'   (2-wide flanks around DD)
        //   rows hy+2..hy+4:  '|', 6x '_', '|'
        //   row hy+5:         '|' at dx 1..8
        var doorRow = ['|','|','-','-','|'];
        outer:
        for (var hy = 0; hy <= subrows - HH; hy++) {
            for (var hx = 0; hx <= fullcols - HW; hx++) {
                var ok = true;
                // door row at raw columns hx+2 .. hx+6
                for (var dx = 0; dx < 5 && ok; dx++) {
                    if (tiles[(hy+1)*fullcols + (hx+2+dx)] !== doorRow[dx]) ok = false;
                }
                if (ok) {
                    // interior rows hy+2..hy+4: '|' at hx+1 and hx+8,
                    // '_' at hx+2..hx+7. The fragment's side walls sit one
                    // column inside hx..hx+9; the ring corridors at hx and
                    // hx+9 are floor ('.'/' '), not wall.
                    for (var dy = 2; dy <= 4 && ok; dy++) {
                        if (tiles[(hy+dy)*fullcols + (hx+1)] !== '|') ok = false;
                        if (tiles[(hy+dy)*fullcols + (hx+8)] !== '|') ok = false;
                        for (var dx2 = 2; dx2 <= 7 && ok; dx2++) {
                            if (tiles[(hy+dy)*fullcols + (hx+dx2)] !== '_') ok = false;
                        }
                    }
                }
                if (ok) {
                    // bottom wall row hy+5: '|' at dx 1..8
                    for (var dx3 = 1; dx3 <= 8 && ok; dx3++) {
                        if (tiles[(hy+5)*fullcols + (hx+dx3)] !== '|') ok = false;
                    }
                }
                if (ok) { r3HouseBox = { x: hx, y: hy }; break outer; }
            }
        }
    })();
    var r3NearHouse = function(tx, ty) {
        if (!r3HouseBox) return false;
        return tx >= r3HouseBox.x - 1 && tx <= r3HouseBox.x + r3HouseHW &&
               ty >= r3HouseBox.y - 1 && ty <= r3HouseBox.y + r3HouseHH;
    };
    var revertPillars = function() {
        var reverted = true;
        var guard = 0;
        while (reverted && guard++ < 6) {
            reverted = false;
            for (y=1; y<subrows-1 && !reverted; y++) {
                for (x=1; x<fullcols-1 && !reverted; x++) {
                    if (r3Raw(x,y) !== '|') continue;
                    if (r3NearMouth(x,y) || r3NearHouse(x,y)) continue;
                    // reverting this tile must keep every 2x2 all-wall block it
                    // belongs to intact: for each of the 4 candidate offsets,
                    // the other 3 tiles of the block must all be walls. Tiles
                    // inside a 2x2 block are left alone (reverting one strands
                    // the rest as 1-wide pillars).
                    var ok = true;
                    for (var oy=0; oy<2 && ok; oy++) {
                        for (var ox=0; ox<2 && ok; ox++) {
                            var y0=y-oy, x0=x-ox, all=true;
                            for (var dy=0; dy<2 && all; dy++) {
                                for (var dx=0; dx<2 && all; dx++) {
                                    if (x0+dx===x && y0+dy===y) continue; // this tile
                                    if (r3Raw(x0+dx, y0+dy) !== '|') all=false;
                                }
                            }
                            if (!all) ok=false;
                        }
                    }
                    if (!ok) continue;
                    // safe to revert? reverting opens the tile as floor; no
                    // neighbor may drop below 2 floor neighbors (no dead ends).
                    var safe = true;
                    var nbrs = [[x-1,y],[x+1,y],[x,y-1],[x,y+1]];
                    for (var ni2=0; ni2<4 && safe; ni2++) {
                        var nx=nbrs[ni2][0], ny=nbrs[ni2][1];
                        if (!r3Floor(r3Raw(nx,ny))) continue;
                        if (r3Walk(nx,ny) + 1 < 2) safe=false;
                    }
                    if (!safe) continue;
                    // revert to '_' (blank), not '.': the fill pass re-wall-ifies
                    // '.'-adjacent blanks, but this pass runs after it, and the
                    // downstream orphan passes treat '_' like floor in the output.
                    tiles[y*fullcols + x] = '_';
                    tiles[y*fullcols + (fullcols-1-x)] = '_';
                    reverted = true;
                }
            }
        }
    };
    revertPillars();

    // ---- symmetric carve pass: open player paths through oversized walls ----
    // A wall group is "too large" if it has room for a mirrored floor feature
    // without touching the canvas frame. We carve wall tiles that are adjacent
    // to existing floor on >=2 sides (corridor extensions / loops), never
    // border tiles (no warp tunnels), and only when the carve connects the new
    // floor to the existing player floor (no isolated islands).
    var isBorderTile = function(x, y) {
        return x === 0 || x === fullcols - 1 || y === 0 || y === subrows - 1;
    };
    var isWall = function(t) {
        return t === '|' || t === '#';
    };
    var isPath = function(t) {
        return t === '.' || t === 'o' || t === ' ';
    };

    // Collect the set of floor tiles reachable from the first floor tile
    // (the player region) so we can verify carve connectivity.
    var floorSeen = [];
    for (var fs_i = 0; fs_i < subrows * fullcols; fs_i++) floorSeen.push(false);
    var fsStack = [];
    var fsSeed = null;
    for (var fsy = 0; fsy < subrows && !fsSeed; fsy++) {
        for (var fsx = 0; fsx < fullcols; fsx++) {
            if (isPath(getTile(fsx, fsy))) { fsSeed = [fsx, fsy]; break; }
        }
    }
    if (fsSeed) {
        fsStack.push(fsSeed);
        while (fsStack.length) {
            var fp = fsStack.pop();
            if (fp[0] < 0 || fp[0] >= fullcols || fp[1] < 0 || fp[1] >= subrows) continue;
            var fkey = fp[1] * fullcols + fp[0];
            if (floorSeen[fkey]) continue;
            if (!isPath(getTile(fp[0], fp[1]))) continue;
            floorSeen[fkey] = true;
            fsStack.push([fp[0]+1, fp[1]], [fp[0]-1, fp[1]],
                         [fp[0], fp[1]+1], [fp[0], fp[1]-1]);
        }
    }

    // Candidate carve sites: non-border wall tiles adjacent to existing floor
    // on >=2 sides. Carve the best candidates (highest floor-adjacency) and
    // only keep carves that connect new floor to the player region.
    var CARVE_MAX = 0; // conservative cap: 0 = carve pass disabled
    var candidates = [];
    for (var cy = 1; cy < subrows - 1; cy++) {
        for (var cx = 1; cx < fullcols - 1; cx++) {
            if (!isWall(getTile(cx, cy))) continue;
            if (isBorderTile(cx, cy)) continue;
            var touch = 0;
            var dn = [[cx+1,cy],[cx-1,cy],[cx,cy+1],[cx,cy-1]];
            for (var di = 0; di < 4; di++) {
                var d = dn[di];
                if (d[0] < 0 || d[0] >= fullcols || d[1] < 0 || d[1] >= subrows) continue;
                if (isPath(getTile(d[0], d[1]))) touch++;
            }
            if (touch >= 2) candidates.push([cx, cy, touch]);
        }
    }
    // sort by floor-adjacency desc, carve greedily
    candidates.sort(function(a, b) { return b[2] - a[2]; });
    var carved = 0;
    for (var ci2 = 0; ci2 < candidates.length; ci2++) {
        var cc = candidates[ci2];
        var wx = cc[0], wy = cc[1];
        if (!isWall(getTile(wx, wy))) continue; // already carved by mirror
        if (carved >= CARVE_MAX) break;
        // carve this tile and its mirror (setTile handles mirror)
        setTile(wx, wy, '.');
        // verify the carved tile connects to the player floor region
        var connKey = wy * fullcols + wx;
        var connects = false;
        var cn = [[wx+1,wy],[wx-1,wy],[wx,wy+1],[wx,wy-1]];
        for (var cn2 = 0; cn2 < 4; cn2++) {
            var n2 = cn[cn2];
            if (n2[0] < 0 || n2[0] >= fullcols || n2[1] < 0 || n2[1] >= subrows) continue;
            if (floorSeen[n2[1] * fullcols + n2[0]]) { connects = true; break; }
        }
        if (connects) {
            floorSeen[connKey] = true;
            carved++;
        } else {
            // isolated: revert
            setTile(wx, wy, '|');
        }
    }

    // break any pure diagonal wall contacts the carve created.
    for (y = 1; y < subrows - 1; y++) {
        for (x = 1; x < fullcols - 1; x++) {
            if (!isWall(getTile(x, y))) continue;
            for (var dr2 = -1; dr2 <= 1; dr2 += 2) {
                for (var dc2 = -1; dc2 <= 1; dc2 += 2) {
                    var ny2 = y + dr2, nx2 = x + dc2;
                    if (nx2 < 0 || nx2 >= fullcols || ny2 < 0 || ny2 >= subrows) continue;
                    if (!isWall(getTile(nx2, ny2))) continue;
                    if (!isWall(getTile(x, ny2)) && !isWall(getTile(nx2, y))) {
                        setTile(nx2, ny2, '|');
                    }
                }
            }
        }
    }

    // set energizers
    var getTopEnergizerRange = function() {
        var miny;
        var maxy = subrows/2;
        var x = cellColsOf()*3 - 1;
        var y;
        for (y=2; y<maxy; y++) {
            if (getTile(x,y) == '.' && getTile(x,y+1) == '.') {
                miny = y+1;
                break;
            }
        }
        if (miny === undefined) return null;
        maxy = Math.min(maxy,miny+7);
        for (y=miny+1; y<maxy; y++) {
            if (getTile(x-1,y) == '.') {
                maxy = y-1;
                break;
            }
        }
        return {miny:miny, maxy:maxy};
    };
    var getBotEnergizerRange = function() {
        var miny = subrows/2;
        var maxy;
        var x = cellColsOf()*3 - 1;
        var y;
        for (y=subrows-3; y>=miny; y--) {
            if (getTile(x,y) == '.' && getTile(x,y+1) == '.') {
                maxy = y;
                break;
            }
        }
        if (maxy === undefined) return null;
        miny = Math.max(miny,maxy-7);
        for (y=maxy-1; y>miny; y--) {
            if (getTile(x-1,y) == '.') {
                miny = y+1;
                break;
            }
        }
        return {miny:miny, maxy:maxy};
    };
    var x = cellColsOf()*3 - 1;
    var y;
    var range;
    if (range = getTopEnergizerRange()) {
        y = getRandomInt(range.miny, range.maxy);
        setTile(x,y,'o');
    }
    if (range = getBotEnergizerRange()) {
        y = getRandomInt(range.miny, range.maxy);
        setTile(x,y,'o');
    }

    // erase pellets in the tunnels
    var eraseUntilIntersection = function(x,y) {
        var adj;
        while (true) {
            adj = [];
            if (getTile(x-1,y) == '.') {
                adj.push({x:x-1,y:y});
            }
            if (getTile(x+1,y) == '.') {
                adj.push({x:x+1,y:y});
            }
            if (getTile(x,y-1) == '.') {
                adj.push({x:x,y:y-1});
            }
            if (getTile(x,y+1) == '.') {
                adj.push({x:x,y:y+1});
            }
            if (adj.length == 1) {
                setTile(x,y,' ');
                x = adj[0].x;
                y = adj[0].y;
            }
            else {
                break;
            }
        }
    };
    x = subcols-1;
    for (y=0; y<subrows; y++) {
        if (getTile(x,y) == '.') {
            eraseUntilIntersection(x,y);
        }
    }

    // erase pellets on starting position
    setTile(1,subrows-8,' ');

    // erase pellets around the ghost house
    var i,j;
    var y;
    for (i=0; i<7; i++) {

        // erase pellets from bottom of the ghost house proceeding down.
        // Flank-independent: erase every '.' tile in the column regardless
        // of whether the flanks are walls (an open flank previously stopped
        // the walk, leaving dots in the house-adjacent band). 'o' power
        // pellets are never erased (the walk stops at any non-'.' tile).
        y = houseYOf()+6;
        setTile(i, y, ' ');
        j = 1;
        while (getTile(i,y+j) == '.') {
            setTile(i,y+j,' ');
            j++;
        }

        // erase pellets from top of the ghost house proceeding up.
        // Flank-independent, as above.
        y = houseYOf();
        setTile(i, y, ' ');
        j = 1;
        while (getTile(i,y-j) == '.') {
            setTile(i,y-j,' ');
            j++;
        }
    }
    // erase pellets on the side of the ghost house
    for (i=0; i<7; i++) {

        // erase pellets on the side of the ghost house proceeding right.
        // Flank-independent: erase every '.' tile in the row regardless of
        // whether the top/bottom flanks are walls. 'o' is never erased.
        x = 6;
        y = houseYOf()+6-i;
        setTile(x, y, ' ');
        j = 1;
        while (getTile(x+j,y) == '.') {
            setTile(x+j,y,' ');
            j++;
        }
    }

    // ---- orphan-wall pass: seal floor regions unreachable from PP ----
    // Runs AFTER the erase-pellet passes so newly created ' ' floor tiles are
    // also checked. Flood-fill the player floor from any floor seed; any floor
    // tile not reached becomes wall. The tile grid is already symmetric, so
    // sealing both mirror positions directly keeps the output symmetric.
    var isFloor = function(t) {
        return t === '.' || t === 'o' || t === ' ' || t === 'H';
    };
    // Read the FULL tile grid from the raw tiles array. getTile() is
    // mirror-limited to the left half (x < subcols).
    var tileAt = function(x, y) {
        if (x < 0 || x >= fullcols || y < 0 || y >= subrows) return undefined;
        return tiles[y * fullcols + x];
    };
    // Seed the reachability flood from the player start pair (row 23, cellColsOf()
    // 13-14) rather than "the first floor tile found scanning top-down".
    // A top-bottom tunnel mouth sits on the top row, so a top-down scan picks
    // it first; if that mouth is a dead-end pocket the flood covers only the
    // pocket and seals the rest of the map.
    var ppStart = null;
    for (var ppTry = 0; ppTry < 2 && !ppStart; ppTry++) {
        var ppX = houseXOf() + 4 + ppTry;
        var ptt = tileAt(ppX, subrows-8);
        if (ptt === '.' || ptt === 'o' || ptt === ' ' || ptt === '_') {
            ppStart = [ppX, subrows-8];
        }
    }
    if (!ppStart) {
        // Player start unusable: fall back to the largest floor region rather
        // than an arbitrary tile, so unrelated pockets can't be treated as
        // the player area.
        var regSeen = [];
        for (var rsi = 0; rsi < subrows * fullcols; rsi++) regSeen.push(false);
        var best = null, bestSize = 0;
        for (var by = 0; by < subrows; by++) {
            for (var bx = 0; bx < fullcols; bx++) {
                var bkey = by * fullcols + bx;
                if (regSeen[bkey]) continue;
                if (!isFloor(tileAt(bx, by))) { regSeen[bkey] = true; continue; }
                var comp = [];
                var bstack = [[bx, by]];
                while (bstack.length) {
                    var bp = bstack.pop();
                    if (bp[0] < 0 || bp[0] >= fullcols || bp[1] < 0 || bp[1] >= subrows) continue;
                    var bk = bp[1] * fullcols + bp[0];
                    if (regSeen[bk]) continue;
                    regSeen[bk] = true;
                    if (!isFloor(tileAt(bp[0], bp[1]))) continue;
                    comp.push([bp[0], bp[1]]);
                    bstack.push([bp[0]+1, bp[1]], [bp[0]-1, bp[1]],
                                [bp[0], bp[1]+1], [bp[0], bp[1]-1]);
                }
                if (comp.length > bestSize) { bestSize = comp.length; best = comp; }
            }
        }
        if (best) ppStart = best[0];
    }
    if (ppStart) {
        var reached = [];
        for (var rri = 0; rri < subrows * fullcols; rri++) reached.push(false);
        var stack2 = [ppStart];
        // Seed border floor tiles (LR mouths) so side channels stay open.
        for (var lrY = 0; lrY < subrows; lrY++) {
            if (isFloor(tileAt(0, lrY))) stack2.push([0, lrY]);
            if (isFloor(tileAt(fullcols - 1, lrY))) stack2.push([fullcols - 1, lrY]);
        }
        // Also seed the flood from the top-bottom mouth frame tiles: a mouth
        // whose channel does not connect to the player floor must still keep
        // both its frame openings, or the tunnel ends up one-sided (bottom
        // open, top sealed). The fill-in pass already exempts these tiles;
        // seeding here keeps the orphan seal from closing them either.
        for (var tbm = 0; tbm < tbMouthX.length; tbm++) {
            var tbRaw = tbMouthX[tbm] - 2; // setTile/getTile shift cell-x by -2
            stack2.push([tbRaw + midcols, 0], [tbRaw + midcols - 1, 0]);
            stack2.push([tbRaw + midcols, subrows - 1], [tbRaw + midcols - 1, subrows - 1]);
        }
        while (stack2.length) {
            var p = stack2.pop();
            if (p[0] < 0 || p[0] >= fullcols || p[1] < 0 || p[1] >= subrows) continue;
            var key = p[1] * fullcols + p[0];
            if (reached[key]) continue;
            if (!isFloor(tileAt(p[0], p[1]))) continue;
            reached[key] = true;
            stack2.push([p[0]+1, p[1]], [p[0]-1, p[1]],
                        [p[0], p[1]+1], [p[0], p[1]-1]);
        }
        for (y = 0; y < subrows; y++) {
            for (x = 0; x < fullcols; x++) {
                if (isFloor(tileAt(x, y)) && !reached[y * fullcols + x]) {
                    // Mouth channel columns are exempt ONLY where the channel
                    // floor is 2-wide (a side neighbour is also floor): such
                    // cells can never strand a pillar. Unreachable 1-wide
                    // channel floor from a dead-ended carve is sealed like any
                    // other orphan floor, so no shafts survive.
                    var isMouthCol = false;
                    for (var tbe = 0; tbe < tbMouthX.length; tbe++) {
                        var tbRawE = tbMouthX[tbe] - 2;
                        if (x === tbRawE + midcols || x === midcols - 1 - tbRawE) { isMouthCol = true; break; }
                    }
                    if (isMouthCol && (isFloor(tileAt(x-1, y)) || isFloor(tileAt(x+1, y)))) continue;
                    tiles[y * fullcols + x] = '|';
                    tiles[y * fullcols + (fullcols - 1 - x)] = '|';
                }
            }
        }
        // Top-bottom mouth frame tiles are warp openings, not floor pockets:
        // exempt them from the orphan seal so both frame rows always keep the
        // mouth open, even when the mouth channel doesn't connect to the
        // player floor. Restore both mirrors of each frame tile.
        for (var tbr = 0; tbr < tbMouthX.length; tbr++) {
            var tbrx = tbMouthX[tbr] - 2; // setTile/getTile shift cell-x by -2
            var tbra = tbrx + midcols;
            var tbrb = midcols - 1 - tbrx;
            tiles[0 * fullcols + tbra] = '.';
            tiles[0 * fullcols + tbrb] = '.';
            tiles[(subrows - 1) * fullcols + tbra] = '.';
            tiles[(subrows - 1) * fullcols + tbrb] = '.';
        }
    }

    // ---- GHOSTLINE output: emit our tile vocabulary directly ----
    // Build a 2D grid (subrows x fullcols) from the flat tiles array.
    var grid = [];
    for (y=0; y<subrows; y++) {
        var rowArr = [];
        for (x=0; x<fullcols; x++) {
            rowArr.push(tiles[y*fullcols+x]);
        }
        grid.push(rowArr);
    }

    // Flood-fill the house interior from the door (-) tiles.
    var door = [];
    for (y=0; y<subrows; y++)
        for (x=0; x<fullcols; x++)
            if (grid[y][x] === '-') door.push([y,x]);

    var house = {};
    var stack = door.slice();
    while (stack.length) {
        var p = stack.pop();
        var hr = p[0], hc = p[1];
        if (house[hr+','+hc]) continue;
        if (hr<0||hr>=subrows||hc<0||hc>=fullcols) continue;
        var ht = grid[hr][hc];
        if (ht !== '_' && ht !== '-') continue;
        house[hr+','+hc] = true;
        stack.push([hr+1,hc],[hr-1,hc],[hr,hc+1],[hr,hc-1]);
    }

    // Orphan-wall pass, part 2: `_` tiles that are not house interior map to
    // player floor in the output (' '), so they must also be player-reachable
    // or they become unsealed pockets. The tile-grid pass above never sees
    // `_` (its isFloor matches '.', 'o', ' ', 'H' — and 'H' does not exist in
    // the tile grid). Flood the player floor through these tiles, starting
    // from any adjacent floor tile; unreachable ones are sealed to wall.
    var isP2Floor = function(t) {
        return t === '.' || t === 'o' || t === ' ' || t === '_';
    };
    var isP2Seed = function(x, y) {
        if (x < 0 || x >= fullcols || y < 0 || y >= subrows) return false;
        var t = grid[y][x];
        return (t === '.' || t === 'o' || t === ' ');
    };
    var p2reach = {};
    var p2stack = [];
    for (y=0; y<subrows; y++)
        for (x=0; x<fullcols; x++)
            if (grid[y][x] === '_') {
                if (house[y+','+x]) continue;
                if (isP2Seed(x+1,y) || isP2Seed(x-1,y) || isP2Seed(x,y+1) || isP2Seed(x,y-1))
                    p2stack.push([x,y]);
            }
    while (p2stack.length) {
        var q = p2stack.pop();
        var qx = q[0], qy = q[1];
        var qk = qy*fullcols+qx;
        if (p2reach[qk]) continue;
        if (qx<0||qx>=fullcols||qy<0||qy>=subrows) continue;
        if (!isP2Floor(grid[qy][qx])) continue;
        p2reach[qk] = true;
        p2stack.push([qx+1,qy],[qx-1,qy],[qx,qy+1],[qx,qy-1]);
    }
    for (y=0; y<subrows; y++)
        for (x=0; x<fullcols; x++)
            if (grid[y][x] === '_' && !house[y+','+x] && !p2reach[y*fullcols+x])
                grid[y][x] = '|';

    // ---- reconnect pass: rejoin disconnected mouth channels to player floor ----
    // The fill-in and orphan passes can wall over a mouth's carved channel even
    // though the choice of opening was made once and mirrored. Flood from the
    // player start; for each mouth whose frame tiles aren't walk-reachable, carve
    // inward until the channel meets reachable floor. Unfixable mouths set
    // tbUnfixable so the caller can redraw instead of shipping a dead tunnel.
    var ppStart = null;
    for (var ppx = houseXOf()+4; ppx <= houseXOf()+5 && !ppStart; ppx++) {
        var pft = grid[subrows-8][ppx];
        if (pft === '.' || pft === 'o' || pft === ' ' || pft === 'H') ppStart = [ppx, subrows-8];
    }
    if (ppStart) {
        // Ring connector: the corridor around the ghost house (ring rows
        // rcy0/rcy1, ring cellColsOf() rcx0/rcx1) is sealed by the orphan pass because
        // it is unreachable from the player floor. TB mouth channels at house
        // columns can only rejoin within a few steps if the ring is reachable.
        // Unseal the ring's four sides and carve a short corridor from ring row
        // rcy1 down to the player floor at the player-start columns (row 23
        // there is floor by construction). Runs before the reach flood so the
        // flood marks ring + corridor reachable and every house-column channel
        // joins at ring rows rcy0 / rcy1 instead of dying at the house walls.
        if (r3HouseBox && tbMouthX.length) {
            var rcx0 = r3HouseBox.x, rcx1 = r3HouseBox.x + r3HouseHW - 1;
            var rcy0 = r3HouseBox.y, rcy1 = r3HouseBox.y + r3HouseHH - 1;
            // Restore to ' ' (blank floor), not '.': the ring zone is pellet-
            // erased, and the house-fragment template the checker matches
            // requires ' ' at the ring rows/cellColsOf() around the house.
            for (var rcCol = rcx0; rcCol <= rcx1; rcCol++) {
                if (grid[rcy0][rcCol] === '|') grid[rcy0][rcCol] = ' ';
                if (grid[rcy1][rcCol] === '|') grid[rcy1][rcCol] = ' ';
            }
            for (var rcRow = rcy0; rcRow <= rcy1; rcRow++) {
                if (grid[rcRow][rcx0] === '|') grid[rcRow][rcx0] = ' ';
                if (grid[rcRow][rcx1] === '|') grid[rcRow][rcx1] = ' ';
            }
            var rcColA = ppStart[0], rcColB = fullcols - 1 - ppStart[0];
            for (var rcY = rcy1 + 1; rcY <= subrows - 9; rcY++) {
                if (grid[rcY][rcColA] === '|') grid[rcY][rcColA] = ' ';
                if (grid[rcY][rcColB] === '|') grid[rcY][rcColB] = ' ';
            }
        }
        var reach = [];
        for (var rri = 0; rri < subrows * fullcols; rri++) reach.push(false);
        var rstack = [ppStart];
        while (rstack.length) {
            var rp = rstack.pop();
            if (rp[0] < 0 || rp[0] >= fullcols || rp[1] < 0 || rp[1] >= subrows) continue;
            var rk = rp[1] * fullcols + rp[0];
            if (reach[rk]) continue;
            var rt = grid[rp[1]][rp[0]];
            // '_' outside the house maps to ' ' (floor) in output, so it is
            // walkable here too; house '_' maps to 'H' and is not.
            if (!(rt === '.' || rt === 'o' || rt === ' ' || rt === 'H' ||
                  (rt === '_' && !house[rp[1] + ',' + rp[0]]))) continue;
            reach[rk] = true;
            rstack.push([rp[0]+1, rp[1]], [rp[0]-1, rp[1]],
                        [rp[0], rp[1]+1], [rp[0], rp[1]-1]);
        }
        var midBound = Math.floor(subrows / 2);
        // Rejoin each mouth channel to the player floor: carve straight down
        // (and across, if the column runs into a wall before reaching floor)
        // until the channel meets reachable floor. No strand-refusal here: the
        // mouth flanks are 2-wide (stamped during the mouth carve), so carving
        // the channel column cannot strand them. A mouth that can't be rejoined
        // is flagged tbUnfixable and the map is redrawn.
        // House protection: never carve into or bridge through the ghost house
        // region (r3HouseBox). Mouth columns that overlap the house are skipped.
        var houseX0 = r3HouseBox ? r3HouseBox.x : -1;
        var houseX1 = r3HouseBox ? r3HouseBox.x + r3HouseHW - 1 : -1;
        var houseY0 = r3HouseBox ? r3HouseBox.y : -1;
        var houseY1 = r3HouseBox ? r3HouseBox.y + r3HouseHH - 1 : -1;
        var inHouse = function(tx, ty) {
            return tx >= houseX0 && tx <= houseX1 && ty >= houseY0 && ty <= houseY1;
        };
        var carveToFloor = function(fy, tx, dirY) {
            // If the mouth channel itself is inside the house, don't carve it.
            if (inHouse(tx, fy + dirY)) return false;
            for (var step = 0; step < midBound; step++) {
                fy += dirY;
                if (fy < 1 || fy > subrows - 2) return false;
                if (inHouse(tx, fy)) return false; // channel hit the house: stop
                grid[fy][tx] = '.';
                if (reach[fy * fullcols + tx]) return true;
                if (reach[(fy + dirY) * fullcols + tx]) return true;
                // Sideways bridge: if this column is walled off on both sides
                // at this row, try to join an adjacent floor tile so the
                // channel isn't a dead-end shaft. Never bridge into the house.
                var joined = false;
                for (var sdx = -1; sdx <= 1; sdx += 2) {
                    var wx = tx + sdx;
                    if (wx < 1 || wx > fullcols - 2) continue;
                    if (inHouse(wx, fy)) continue; // don't bridge into house
                    var wbt = grid[fy][wx];
                    if (wbt === '.' || wbt === 'o' || wbt === ' ' ||
                        (wbt === '_' && !house[fy + ',' + wx])) {
                        grid[fy][wx] = '.';
                        if (reach[fy * fullcols + wx]) { joined = true; break; }
                    }
                }
                if (joined) return true;
            }
            return false;
        };
        for (var tbi = 0; tbi < tbMouthX.length; tbi++) {
            // Mirrored maps: rejoin BOTH mirror columns of each TB mouth.
            var tbRaw = tbMouthX[tbi] - 2;
            var mouthCols = [tbRaw + midcols, midcols - 1 - tbRaw];
            var fixMouth = function(frameY, dirY, tx) {
                if (reach[frameY * fullcols + tx]) return true;
                return carveToFloor(frameY, tx, dirY);
            };
            for (var mci = 0; mci < mouthCols.length; mci++) {
                if (!fixMouth(0, 1, mouthCols[mci])) tbUnfixable = true;
                if (!fixMouth(subrows - 1, -1, mouthCols[mci])) tbUnfixable = true;
            }
        }
    }
    // ---- R10 enforcement: break turnless runs exceeding the cap ----
    // Runs after all carving/fill/orphan/reconnect passes on the 2D grid.
    // Floor semantics must match the output vocabulary mapping below:
    // '.' 'o' ' ' are floor; '_' is floor only OUTSIDE the house interior
    // (it maps to ' ' in output); house '_' maps to 'H' and '-' maps to 'D'
    // — neither is floor in output.
    // Over-cap no-turn runs are fixed by carving a lateral bridge to nearby
    // floor (splits the run, leaves no stubs). If no row of the run can
    // bridge, wall off the excess as a fallback — that leaves a dead-end
    // stub, which the dead-end retry gate rejects (map is redrawn).
    var R10_CAP = Math.ceil(Math.min(subrows, fullcols) / 3);
    var R10_DEPTH = 4;
    var r10IsFloorTile = function(t, inHouse) {
        if (t === '.' || t === 'o' || t === ' ') return true;
        if (t === '_') return !inHouse;
        return false;
    };
    var r10Floor = function(ty, tx) {
        if (tx < 0 || tx >= fullcols || ty < 0 || ty >= subrows) return false;
        return r10IsFloorTile(grid[ty][tx], !!house[ty + ',' + tx]);
    };
    // From run tile (ty,tx), look perpendicular (dr,dc) for floor within
    // R10_DEPTH without crossing house tiles; carve the wall path tiles.
    var r10Bridge = function(ty, tx, dr, dc) {
        var path = [];
        for (var d = 1; d <= R10_DEPTH; d++) {
            var ny = ty + dr * d, nx = tx + dc * d;
            if (ny < 0 || ny >= subrows || nx < 0 || nx >= fullcols) return false;
            var t = grid[ny][nx];
            if (house[ny + ',' + nx]) return false;
            if (r10IsFloorTile(t, false)) {
                for (var pi = 0; pi < path.length; pi++) grid[path[pi][0]][path[pi][1]] = '.';
                return true;
            }
            if (t !== '|') return false;
            path.push([ny, nx]);
        }
        return false;
    };
    // Break over-cap run [a,b] along its axis (column=fixed for vertical,
    // row=fixed for horizontal): bridge every ~CAP tiles so each piece
    // stays within the cap. Fallback walls off the excess (dead-end stub
    // -> dead-end gate redraws the map).
    var r10BreakRun = function(isV, fixed, a, b) {
        var segStart = a;
        while (b - segStart + 1 > R10_CAP) {
            var hiT = Math.min(b - 1, segStart + R10_CAP);
            var placed = -1;
            for (var off = R10_CAP - 2; off <= R10_CAP; off++) {
                var t = segStart + off;
                if (t > hiT) continue;
                if (isV) { if (r10Bridge(t, fixed, 0, -1) || r10Bridge(t, fixed, 0, 1)) { placed = t; break; } }
                else { if (r10Bridge(fixed, t, -1, 0) || r10Bridge(fixed, t, 1, 0)) { placed = t; break; } }
            }
            if (placed === -1) {
                for (var t2 = segStart + 1; t2 <= hiT; t2++) {
                    if (isV) { if (r10Bridge(t2, fixed, 0, -1) || r10Bridge(t2, fixed, 0, 1)) { placed = t2; break; } }
                    else { if (r10Bridge(fixed, t2, -1, 0) || r10Bridge(fixed, t2, 1, 0)) { placed = t2; break; } }
                }
            }
            if (placed === -1) {
                for (var w = segStart + R10_CAP; w <= b; w++) {
                    if (isV) grid[w][fixed] = '|';
                    else grid[fixed][w] = '|';
                }
                return;
            }
            segStart = placed + 1;
        }
    };
    // Collect every over-cap no-turn run (both axes) on the current grid.
    var r10CollectRuns = function() {
        var runs = [];
        var p, q, s, e, rs, i;
        for (p = 0; p < fullcols; p++) {
            q = 0;
            while (q < subrows) {
                if (!r10Floor(q, p)) { q++; continue; }
                s = q;
                while (q < subrows && r10Floor(q, p)) q++;
                e = q - 1; rs = -1;
                for (i = s; i <= e; i++) {
                    if (!r10Floor(i, p - 1) && !r10Floor(i, p + 1)) {
                        if (rs === -1) rs = i;
                    } else if (rs !== -1) {
                        if (i - rs > R10_CAP) runs.push([true, p, rs, i - 1]);
                        rs = -1;
                    }
                }
                if (rs !== -1 && e - rs + 1 > R10_CAP) runs.push([true, p, rs, e]);
            }
        }
        for (p = 0; p < subrows; p++) {
            q = 0;
            while (q < fullcols) {
                if (!r10Floor(p, q)) { q++; continue; }
                s = q;
                while (q < fullcols && r10Floor(p, q)) q++;
                e = q - 1; rs = -1;
                for (i = s; i <= e; i++) {
                    if (!r10Floor(p - 1, i) && !r10Floor(p + 1, i)) {
                        if (rs === -1) rs = i;
                    } else if (rs !== -1) {
                        if (i - rs > R10_CAP) runs.push([false, p, rs, i - 1]);
                        rs = -1;
                    }
                }
                if (rs !== -1 && e - rs + 1 > R10_CAP) runs.push([false, p, rs, e]);
            }
        }
        return runs;
    };
    for (var r10iter = 0; r10iter < 8; r10iter++) {
        var r10runs = r10CollectRuns();
        if (!r10runs.length) break;
        for (var r10ri = 0; r10ri < r10runs.length; r10ri++) {
            r10BreakRun(r10runs[r10ri][0], r10runs[r10ri][1], r10runs[r10ri][2], r10runs[r10ri][3]);
        }
    }


    // Map tetris chars -> GHOSTLINE vocabulary:
    //   | -> #    . -> .    o -> o    ' ' -> ' '
    //   - -> D    _ -> H (house interior) or ' ' (blank floor)
    var out = [];
    for (y=0; y<subrows; y++) {
        var rowstr = '';
        for (x=0; x<fullcols; x++) {
            var t = grid[y][x];
            if (t === '|') rowstr += '#';
            else if (t === '-') rowstr += 'D';
            else if (t === 'o') rowstr += 'o';
            else if (t === '.') rowstr += '.';
            else if (t === '_') rowstr += (house[y+','+x] ? 'H' : ' ');
            else rowstr += ' ';
        }
        out.push(rowstr);
    }

    // Player start pair at row subrows-8, cols houseX+4 / houseX+5 (centered).
    out[subrows-8] = out[subrows-8].slice(0, houseXOf()+4) + 'PP' +
        out[subrows-8].slice(houseXOf()+6);

    // ---- Dead-end + pillar repair for un-mirrored TB maps ----
    // TB processing strands artifacts the retry gate rejects:
    // - dead-end floor stubs: lattice-pocket fragments cut by the stamp
    //   flanks, cut-row corridor fragments, channel remnants below a
    //   sealed frame tile;
    // - pillars (interior '#' with no 2x2 all-wall block): the un-mirror
    //   seal's 1-wide wall column where flank support ends (row 3+), and
    //   lattice wall runs whose 2x2 support the cut-row carve removed.
    // For TB maps (tbMouthX non-empty) repair both, iteratively:
    // - dead ends: if the stub is stranded (its own flood does not reach the
    //   player start), re-route first -- carve a straight <=2-deep wall gap
    //   linking it back into the main maze, committed only when the flank
    //   jut holds, nothing strands, and the 4-way count does not rise;
    //   otherwise wall the tile if a 2x2 all-wall block forms, the wall
    //   strands nothing, and the 4-way count does not rise; else bridge it
    //   to floor (existing <=4-deep carve), else leave it (gate redraws);
    // - pillars: complete a 2x2 by walling the floor cells of the smallest
    //   candidate block containing the pillar (<=2 cells), committing the
    //   first block that strands nothing.
    // Guards: never wall the kept tunnel columns; a kept tunnel's flank
    // columns (keepCol +- 1) may only be walled when that column's contiguous
    // edge-ring wall stays at depth <=2 (the jut=2 invariant -- a deeper run
    // would deepen the tunnel's measured jut); and every walling commit must
    // keep all walkable floor reachable from the player start (flood check,
    // R9 semantics). Anything unrepairable is left for the gate to redraw.
    // Runs after PP placement; walkable/bounds semantics match hasDeadEnds
    // and hasPillars so the gate sees clean grids. Non-TB maps keep the
    // redraw-instead-of-repair behaviour.
    if (true) {
        var rpWalk = function(t) { return t === '.' || t === 'o' || t === ' '; };
        var rpIsWall = function(t) { return t === '#'; };
        var rpHas2x2 = function(y, x) {
            for (var oy = -1; oy <= 0; oy++) {
                for (var ox = -1; ox <= 0; ox++) {
                    var y0 = y + oy, x0 = x + ox;
                    if (y0 < 0 || x0 < 0 || y0 + 1 >= subrows || x0 + 1 >= fullcols) continue;
                    if (rpIsWall(out[y0][x0]) && rpIsWall(out[y0][x0 + 1]) &&
                        rpIsWall(out[y0 + 1][x0]) && rpIsWall(out[y0 + 1][x0 + 1])) return true;
                }
            }
            return false;
        };
        var rpBridge = function(y, x) {
            var bd0 = rpDiagTouch();
            var bw0 = rpWide2x2();
            for (var bd = 0; bd < 4; bd++) {
                var bdy = bd === 0 ? 1 : bd === 1 ? -1 : 0;
                var bdx = bd === 2 ? 1 : bd === 3 ? -1 : 0;
                var path = [];
                var found = false;
                for (var bs = 1; bs <= 4; bs++) {
                    var ny = y + bdy * bs, nx = x + bdx * bs;
                    if (ny < 1 || ny > subrows - 2 || nx < 1 || nx > fullcols - 2) break;
                    var t = out[ny][nx];
                    if (rpWalk(t)) { found = true; break; }
                    if (t !== '#') break; // house/door/player: not bridgeable
                    path.push([ny, nx]);
                }
                if (found) {
                    var bch = out[y][x];
                    var bsv = [];
                    for (var bs2 = 0; bs2 < path.length; bs2++)
                        bsv.push(out[path[bs2][0]][path[bs2][1]]);
                    out[y] = out[y].slice(0, x) + '.' + out[y].slice(x + 1);
                    for (var pi = 0; pi < path.length; pi++) {
                        out[path[pi][0]] = out[path[pi][0]].slice(0, path[pi][1]) + '.' + out[path[pi][0]].slice(path[pi][1] + 1);
                    }
                    if (rpDiagTouch() > bd0 || rpWide2x2() > bw0) { // corner touch / wide-path: revert, try next direction
                        out[y] = out[y].slice(0, x) + bch + out[y].slice(x + 1);
                        for (var bj = 0; bj < path.length; bj++)
                            out[path[bj][0]] = out[path[bj][0]].slice(0, path[bj][1]) + bsv[bj] + out[path[bj][0]].slice(path[bj][1] + 1);
                        continue;
                    }
                    return true;
                }
            }
            return false;
        };
        var rpKeep = {};
        for (var rpk = 0; rpk < tbMouthX.length; rpk++) { var tbR = tbMouthX[rpk] - 2; rpKeep[tbR + midcols] = true; rpKeep[midcols - 1 - tbR] = true; }
        // Jut guard: only a kept tunnel's flank columns (keepCol +- 1) feed
        // the jut metric, so a walled cell there must not push that column's
        // contiguous edge-ring wall past depth 2 (the jut=2 invariant).
        var rpFlankCol = {};
        for (var rpf = 0; rpf < tbMouthX.length; rpf++) {
            var tbR2 = tbMouthX[rpf] - 2;
            for (var kc = 0; kc < 2; kc++) {
                var kcCol = kc === 0 ? tbR2 + midcols : midcols - 1 - tbR2;
                rpFlankCol[kcCol - 1] = true;
                rpFlankCol[kcCol + 1] = true;
            }
        }
        var rpFlankOk = function(x) {
            if (!rpFlankCol[x]) return true; // only flank columns feed the jut metric
            var d = 0;
            for (var y = 1; y < subrows - 1; y++) { if (rpIsWall(out[y][x])) d++; else break; }
            if (d > 2) return false;
            d = 0;
            for (var y2 = subrows - 2; y2 > 0; y2--) { if (rpIsWall(out[y2][x])) d++; else break; }
            return d <= 2;
        };
        // Connectivity guard: flood walkable floor from the PP-adjacent tiles
        // (R9 semantics); true when every walkable tile stays reachable. Call
        // AFTER the candidate walling is applied to out.
        var rpConnected = function() {
            var seedY = -1, seedX = -1;
            for (var cy = 0; cy < subrows; cy++) {
                var ci = out[cy].indexOf('PP');
                if (ci !== -1) { seedY = cy; seedX = ci; break; }
            }
            if (seedY < 0) return false;
            var seen = {};
            var stack = [];
            for (var si = 0; si < 2; si++) {
                for (var sd = 0; sd < 4; sd++) {
                    var sy = seedY + (sd === 0 ? 1 : sd === 1 ? -1 : 0);
                    var sx = seedX + si + (sd === 2 ? 1 : sd === 3 ? -1 : 0);
                    if (sy < 0 || sy >= subrows || sx < 0 || sx >= fullcols) continue;
                    if (rpWalk(out[sy][sx])) stack.push([sy, sx]);
                }
            }
            while (stack.length) {
                var p = stack.pop();
                var k = p[0] + ',' + p[1];
                if (seen[k]) continue;
                seen[k] = true;
                for (var sd2 = 0; sd2 < 4; sd2++) {
                    var ny = p[0] + (sd2 === 0 ? 1 : sd2 === 1 ? -1 : 0);
                    var nx = p[1] + (sd2 === 2 ? 1 : sd2 === 3 ? -1 : 0);
                    if (ny < 0 || ny >= subrows || nx < 0 || nx >= fullcols) continue;
                    if (rpWalk(out[ny][nx]) && !seen[ny + ',' + nx]) stack.push([ny, nx]);
                }
            }
            for (var y2 = 0; y2 < subrows; y2++) {
                for (var x2 = 0; x2 < fullcols; x2++) {
                    if (rpWalk(out[y2][x2]) && !seen[y2 + ',' + x2]) return false;
                }
            }
            return true;
        };
        // Stranded test: flood walkable floor from the player start; a stub
        // is stranded when its tile is not in that flood.
        var rpPPSeed = function() {
            var seeds = [], cy = -1;
            for (var y = 0; y < subrows; y++) { var ci = out[y].indexOf('PP'); if (ci !== -1) { cy = y; break; } }
            if (cy < 0) return seeds;
            for (var si = 0; si < 2; si++)
                for (var sd = 0; sd < 4; sd++) {
                    var sy = cy + (sd === 0 ? 1 : sd === 1 ? -1 : 0);
                    var sx = cy + si + (sd === 2 ? 1 : sd === 3 ? -1 : 0);
                    if (sy < 0 || sy >= subrows || sx < 0 || sx >= fullcols) continue;
                    if (rpWalk(out[sy][sx])) seeds.push([sy, sx]);
                }
            return seeds;
        };
        var rpFlood = function(seeds) {
            var seen = {}, stack = seeds.slice();
            while (stack.length) {
                var p = stack.pop(), k = p[0] + ',' + p[1];
                if (seen[k]) continue;
                seen[k] = true;
                for (var sd = 0; sd < 4; sd++) {
                    var ny = p[0] + (sd === 0 ? 1 : sd === 1 ? -1 : 0);
                    var nx = p[1] + (sd === 2 ? 1 : sd === 3 ? -1 : 0);
                    if (ny < 0 || ny >= subrows || nx < 0 || nx >= fullcols) continue;
                    if (rpWalk(out[ny][nx]) && !seen[ny + ',' + nx]) stack.push([ny, nx]);
                }
            }
            return seen;
        };
        var rpInMain = function(y, x) { return !!rpFlood(rpPPSeed())[y + ',' + x]; };
        var rpFourWays = function() {
            var n = 0;
            for (var y = 1; y < subrows - 1; y++)
                for (var x = 1; x < fullcols - 1; x++) {
                    if (!rpWalk(out[y][x])) continue;
                    var c = 0;
                    for (var d = 0; d < 4; d++) {
                        var ny = y + (d === 0 ? 1 : d === 1 ? -1 : 0);
                        var nx = x + (d === 2 ? 1 : d === 3 ? -1 : 0);
                        if (ny >= 0 && ny < subrows && nx >= 0 && nx < fullcols && rpWalk(out[ny][nx])) c++;
                    }
                    if (c === 4) n++;
                }
            return n;
        };
        // Pillar count over `out` (hasPillars semantics: interior '#' outside
        // the house block with no 2x2 all-wall block containing it). Used to
        // prove a re-route carve does not orphan a wall tile's support.
        var rpPillarCount = function() {
            var n = 0;
            for (var py = 1; py < subrows - 1; py++)
                for (var px = 1; px < fullcols - 1; px++) {
                    if (!rpIsWall(out[py][px])) continue;
                    if (py >= houseYOf() && py <= houseYOf()+6 && px >= houseXOf() && px <= houseXOf()+9) continue; // house block
                    var in2x2 = false;
                    for (var oy = 0; oy < 2 && !in2x2; oy++) {
                        for (var ox = 0; ox < 2 && !in2x2; ox++) {
                            var y0 = py - oy, x0 = px - ox;
                            if (y0 < 0 || x0 < 0 || y0 + 1 >= subrows || x0 + 1 >= fullcols) continue;
                            if (out[y0][x0] === '#' && out[y0][x0 + 1] === '#' &&
                                out[y0 + 1][x0] === '#' && out[y0 + 1][x0 + 1] === '#') in2x2 = true;
                        }
                    }
                    if (!in2x2) n++;
                }
            return n;
        };
        // Pillars the pillar loop could still complete: no 2x2 block containing
        // the pillar with <=2 non-kept walkable floor cells (the loop's own
        // candidate rule). A reroute carve adds floor near the stub and can
        // push a pillar's only candidate blocks over the <=2-floor cap; the
        // count must not rise.
        var rpUnfixablePillars = function() {
            var n = 0;
            for (var py = 1; py < subrows - 1; py++)
                for (var px = 1; px < fullcols - 1; px++) {
                    if (!rpIsWall(out[py][px])) continue;
                    if (py >= houseYOf() && py <= houseYOf()+6 && px >= houseXOf() && px <= houseXOf()+9) continue; // house exempt
                    if (rpHas2x2(py, px)) continue; // already supported
                    var fixable = false;
                    for (var oy = -1; oy <= 0 && !fixable; oy++) {
                        for (var ox = -1; ox <= 0 && !fixable; ox++) {
                            var y1 = py + oy, x1 = px + ox;
                            if (y1 < 0 || x1 < 0 || y1 + 1 >= subrows || x1 + 1 >= fullcols) continue;
                            var floors = 0, okBlock = true;
                            for (var byy = 0; byy < 2 && okBlock; byy++)
                                for (var bxx = 0; bxx < 2; bxx++) {
                                    var bt = out[y1 + byy][x1 + bxx];
                                    if (rpIsWall(bt)) continue;
                                    if (rpWalk(bt) && !rpKeep[x1 + bxx]) floors++;
                                    else { okBlock = false; break; }
                                }
                            if (okBlock && floors <= 2) fixable = true;
                        }
                    }
                    if (!fixable) n++;
                }
            return n;
        };
        // Longest turnless run as a length (hasLongTurnlessRun semantics:
        // straight floor stretches with no perpendicular exit, floor chars
        // include 'P'); the gate rejects runs over cap 10.
        var rpTurnlessMax = function() {
            var isFloor = function(y, x) {
                if (y < 0 || y >= subrows || x < 0 || x >= fullcols) return false;
                var t = out[y][x];
                return t === '.' || t === 'o' || t === ' ' || t === 'P';
            };
            var best = 0, cur;
            for (var r = 0; r < subrows; r++) {
                var cc = 0;
                while (cc < fullcols) {
                    if (isFloor(r, cc)) {
                        var s = cc;
                        while (cc < fullcols && isFloor(r, cc)) cc++;
                        cur = 0;
                        for (var q = s; q < cc; q++) {
                            if (!isFloor(r - 1, q) && !isFloor(r + 1, q)) { cur++; if (cur > best) best = cur; }
                            else cur = 0;
                        }
                    } else cc++;
                }
            }
            for (var c2 = 0; c2 < fullcols; c2++) {
                var rr = 0;
                while (rr < subrows) {
                    if (isFloor(rr, c2)) {
                        var s2 = rr;
                        while (rr < subrows && isFloor(rr, c2)) rr++;
                        cur = 0;
                        for (var q2 = s2; q2 < rr; q2++) {
                            if (!isFloor(q2, c2 - 1) && !isFloor(q2, c2 + 1)) { cur++; if (cur > best) best = cur; }
                            else cur = 0;
                        }
                    } else rr++;
                }
            }
            return best;
        };
        // Diagonal wall-touch count (R6 semantics): two interior '#' tiles
        // meeting only at a corner where BOTH orthogonal connector tiles are
        // walkable floor. Carving a connector tile open can create one; the
        // count must not rise across a re-route carve.
        var rpDiagTouch = function() {
            var n = 0;
            for (var cy2 = 1; cy2 < subrows - 1; cy2++) {
                for (var cx2 = 1; cx2 < fullcols - 1; cx2++) {
                    if (!rpIsWall(out[cy2][cx2])) continue;
                    for (var dd = 0; dd < 4; dd++) {
                        var ey = cy2 + (dd === 0 || dd === 1 ? 1 : -1);
                        var ex = cx2 + (dd === 0 || dd === 2 ? 1 : -1);
                        if (ey < 0 || ey >= subrows || ex < 0 || ex >= fullcols) continue;
                        if (!rpIsWall(out[ey][ex])) continue;
                        var ca = out[cy2][ex], cb = out[ey][cx2];
                        if ((ca === '.' || ca === 'o' || ca === ' ') &&
                            (cb === '.' || cb === 'o' || cb === ' ')) n++;
                    }
                }
            }
            return n;
        };
        // Wide-path count (R12 semantics): fully-open 2x2 blocks with all four
        // tiles outside the house block (the door approach is the only
        // legitimate wide zone). The gate rejects any map with one; every
        // repair move's commit guard must keep this count from rising.
        var rpWide2x2 = function() {
            var n = 0;
            for (var wy = 0; wy < subrows - 1; wy++) {
                for (var wx = 0; wx < fullcols - 1; wx++) {
                    if (!rpWalk(out[wy][wx]) || !rpWalk(out[wy][wx + 1]) || !rpWalk(out[wy + 1][wx]) || !rpWalk(out[wy + 1][wx + 1])) continue;
                    if ((wy >= houseYOf() && wy <= houseYOf()+6 && wx >= houseXOf() && wx <= houseXOf()+9) ||
                        (wy >= houseYOf() && wy <= houseYOf()+6 && wx + 1 >= houseXOf() && wx + 1 <= houseXOf()+9) ||
                        (wy + 1 >= houseYOf() && wy + 1 <= houseYOf()+6 && wx >= houseXOf() && wx <= houseXOf()+9) ||
                        (wy + 1 >= houseYOf() && wy + 1 <= houseYOf()+6 && wx + 1 >= houseXOf() && wx + 1 <= houseXOf()+9)) continue; // any tile in house block: exempt
                    n++;
                }
            }
            return n;
        };
        // Re-route: from the dead-end, carve a straight run of up to 2 wall
        // cells to the first walkable tile beyond; commit only when every
        // carved column keeps the flank jut invariant, nothing strands, the
        // 4-way count does not rise by more than 1, the pillar count and the
        // count of unfixable pillars do not rise, no diagonal wall touch
        // appears, and no turnless run crosses the cap of 10. A carve cannot
        // create dead ends (carved tiles gain >=2 walkable neighbours and no
        // tile's degree drops).
        var rpReroute = function(ry, rx, fb) {
            for (var bd = 0; bd < 4; bd++) {
                var bdy = bd === 0 ? 1 : bd === 1 ? -1 : 0;
                var bdx = bd === 2 ? 1 : bd === 3 ? -1 : 0;
                var path = [], found = false;
                for (var bs = 1; bs <= 2; bs++) {
                    var ny = ry + bdy * bs, nx = rx + bdx * bs;
                    if (ny < 1 || ny > subrows - 2 || nx < 1 || nx > fullcols - 2) break;
                    var t = out[ny][nx];
                    if (rpWalk(t)) { found = true; break; }
                    if (t !== '#') break; // house/door/player: not bridgeable
                    path.push([ny, nx]);
                }
                if (!found || path.length === 0) continue; // no-op: can't fix the stub
                var p0 = rpPillarCount();
                var u0 = rpUnfixablePillars();
                var t0 = rpTurnlessMax();
                var g0 = rpDiagTouch();
                var w0 = rpWide2x2();
                var saved = [];
                for (var pi = 0; pi < path.length; pi++) {
                    saved.push(out[path[pi][0]].slice(path[pi][1], path[pi][1] + 1));
                    out[path[pi][0]] = out[path[pi][0]].slice(0, path[pi][1]) + '.' + out[path[pi][0]].slice(path[pi][1] + 1);
                }
                var jok = true;
                for (var pj = 0; pj < path.length; pj++)
                    if (!rpFlankOk(path[pj][1]) || rpKeep[path[pj][1]]) jok = false;
                if (!jok || !rpConnected() || rpFourWays() > fb ||
                    rpPillarCount() > p0 || rpUnfixablePillars() > u0 ||
                    rpDiagTouch() > g0 || rpWide2x2() > w0 ||
                    (t0 <= R10_CAP && rpTurnlessMax() > R10_CAP)) {
                    for (var ri = 0; ri < path.length; ri++) // revert
                        out[path[ri][0]] = out[path[ri][0]].slice(0, path[ri][1]) + saved[ri] + out[path[ri][0]].slice(path[ri][1] + 1);
                    continue;
                }
                return true;
            }
            return false;
        };
        for (var rpIter = 0; rpIter < 64; rpIter++) {
            var rpChanged = false;
            // Dead ends: wall with 2x2 support, else bridge, else leave.
            for (var ry = 1; ry < subrows - 1; ry++) {
                for (var rx = 1; rx < fullcols - 1; rx++) {
                    if (!rpWalk(out[ry][rx])) continue;
                    if (rpKeep[rx]) continue; // never touch the kept tunnel channel
                    var rn = 0;
                    for (var rd = 0; rd < 4; rd++) {
                        var rny = ry + (rd === 0 ? 1 : rd === 1 ? -1 : 0);
                        var rnx = rx + (rd === 2 ? 1 : rd === 3 ? -1 : 0);
                        if (rny < 0 || rny >= subrows || rnx < 0 || rnx >= fullcols) continue;
                        if (rpWalk(out[rny][rnx])) rn++;
                    }
                    if (rn > 1) continue;
                    var fb = rpFourWays();
                    var fw0 = rpWide2x2();
                    // Re-route first: a straight <=2-deep carve re-links the
                    // stub instead of walling it into the adjacent wall group
                    // (walling is what solidifies corners); commit only when
                    // the 4-way count and the wide-path count do not rise.
                    if (rpReroute(ry, rx, fb)) { rpChanged = true; continue; }
                    var rch = out[ry][rx];
                    var rd0 = rpDiagTouch();
                    out[ry] = out[ry].slice(0, rx) + '#' + out[ry].slice(rx + 1);
                    if (rpHas2x2(ry, rx) && rpFlankOk(rx) && rpConnected() && rpFourWays() <= fb && rpDiagTouch() <= rd0 && rpWide2x2() <= fw0) { rpChanged = true; }
                    else {
                        out[ry] = out[ry].slice(0, rx) + rch + out[ry].slice(rx + 1); // revert
                        if (rpBridge(ry, rx)) rpChanged = true;
                    }
                }
            }
            // Pillars: complete a 2x2 by walling its floor cells.
            for (var py2 = 1; py2 < subrows - 1; py2++) {
                for (var px2 = 1; px2 < fullcols - 1; px2++) {
                    if (!rpIsWall(out[py2][px2])) continue;
                    if (py2 >= houseYOf() && py2 <= houseYOf()+6 && px2 >= houseXOf() && px2 <= houseXOf()+9) continue; // house exempt
                    if (rpHas2x2(py2, px2)) continue;
                    var blocks = [];
                    for (var oy2 = -1; oy2 <= 0; oy2++) {
                        for (var ox2 = -1; ox2 <= 0; ox2++) {
                            var y1 = py2 + oy2, x1 = px2 + ox2;
                            if (y1 < 0 || x1 < 0 || y1 + 1 >= subrows || x1 + 1 >= fullcols) continue;
                            var floors = [];
                            var okBlock = true;
                            for (var byy = 0; byy < 2 && okBlock; byy++) {
                                for (var bxx = 0; bxx < 2; bxx++) {
                                    var bt = out[y1 + byy][x1 + bxx];
                                    if (rpIsWall(bt)) continue;
                                    if (rpWalk(bt) && !rpKeep[x1 + bxx]) floors.push([y1 + byy, x1 + bxx]);
                                    else { okBlock = false; break; }
                                }
                            }
                            if (!okBlock || floors.length > 2) continue;
                            blocks.push(floors);
                        }
                    }
                    blocks.sort(function(a, b) { return a.length - b.length; });
                    var dp0 = rpDiagTouch();
                    var pw0 = rpWide2x2();
                    for (var bci = 0; bci < blocks.length; bci++) {
                        var cand = blocks[bci];
                        var cchars = [];
                        var cok = true;
                        for (var bi = 0; bi < cand.length; bi++) {
                            cchars.push(out[cand[bi][0]][cand[bi][1]]);
                            out[cand[bi][0]] = out[cand[bi][0]].slice(0, cand[bi][1]) + '#' + out[cand[bi][0]].slice(cand[bi][1] + 1);
                            if (!rpFlankOk(cand[bi][1])) cok = false;
                        }
                        if (cok && rpConnected() && rpDiagTouch() <= dp0 && rpWide2x2() <= pw0) { rpChanged = true; break; }
                        for (var ri = 0; ri < cand.length; ri++) { // revert, try next block
                            out[cand[ri][0]] = out[cand[ri][0]].slice(0, cand[ri][1]) + cchars[ri] + out[cand[ri][0]].slice(cand[ri][1] + 1);
                        }
                    }
                }
            }
            if (!rpChanged) break;
        }
    }

    // ---- Shape editor (R12/R13/R14 post-pass) ----
    // Deterministic, guarded editing pass run after the repair block on EVERY
    // map (TB or not). Same discipline as the repair block: deterministic
    // candidate order, apply -> guards -> revert-on-fail, iterate until no
    // change (64-pass cap). If it cannot converge (a pass with no change and
    // violations remaining), the map is left with the violations and the gate
    // redraws it.
    // Moves (in pass order):
    // 1. join-merge: wall 1-tile floor gaps between interior wallgroups (frequent
    //    directly above PP) so nearby groups become one group; increases variety
    //    without adding open-path width.
    // 2. group-split: for interior groups over the per-tier bar budget, wall the
    //    join cells that merge 2-wide bars (perimeter cells with >=2 wall
    //    neighbours, interior side), splitting toward the 2-wide-bar vocabulary.
    // 3. narrow: wall one tile of every 2x2 fully-open block outside the house
    //    block (R12); prefers the tile that keeps the widest neighbour lane
    //    connected and creates no dead end.
    // 4. junction-trim: wall a degree-3/4 arm tile that shortcuts two lanes
    //    into the same corridor (R13 degree-share relief).
    // Guard set for every commit: rpConnected (R9), rpPillarCount/rpUnfixablePillars
    // (R3), rpDiagTouch (R6), rpTurnlessMax <= 10 (R10), rpWide2x2 (R12),
    // degree shares within headroom (R13), rpFlankOk (jut=2 invariant),
    // rpKeep columns never touched. Every walled tile must keep >=2 walkable
    // neighbours (no dead end), and no candidate may sit on a row or column
    // that is a tunnel mouth (a wall there would seal the tunnel).
    var eWalk = function(t) { return t === '.' || t === 'o' || t === ' ' || t === 'P'; };
    var eIsWall = function(t) { return t === '#'; };
    var eKeep = {};
    for (var ek = 0; ek < tbMouthX.length; ek++) { var tbE = tbMouthX[ek] - 2; eKeep[tbE + midcols] = true; eKeep[midcols - 1 - tbE] = true; }
    var eFlankCol = {};
    for (var ef = 0; ef < tbMouthX.length; ef++) {
        var tbE2 = tbMouthX[ef] - 2;
        for (var kec = 0; kec < 2; kec++) {
            var kecCol = kec === 0 ? tbE2 + midcols : midcols - 1 - tbE2;
            eFlankCol[kecCol - 1] = true;
            eFlankCol[kecCol + 1] = true;
        }
    }
    var eFlankOk = function(x) {
        if (!eFlankCol[x]) return true;
        var d = 0;
        for (var y = 1; y < subrows - 1; y++) { if (eIsWall(out[y][x])) d++; else break; }
        if (d > 2) return false;
        d = 0;
        for (var y2 = subrows - 2; y2 > 0; y2--) { if (eIsWall(out[y2][x])) d++; else break; }
        return d <= 2;
    };
    // House block located by the checker's full fragment compare (findHouse).
    var eFrag = ["          ", " ###DD### ", " #HHHHHH# ", " #HHHHHH# ", " #HHHHHH# ", " ######## ", "          "];
    var eHouse = null;
    for (var ey = 0; ey <= subrows - 7 && !eHouse; ey++) {
        for (var ex = 0; ex <= fullcols - 10; ex++) {
            var eok = true;
            for (var edy = 0; edy < 7 && eok; edy++)
                for (var edx = 0; edx < 10 && eok; edx++)
                    if (out[ey + edy][ex + edx] !== eFrag[edy][edx]) eok = false;
            if (eok) { eHouse = { x: ex, y: ey }; }
        }
    }
    var eInHouse = function(y, x) { return eHouse && y >= eHouse.y && y < eHouse.y + 7 && x >= eHouse.x && x < eHouse.x + 10; };
    // Tunnel mouths: the exact border rows/cellColsOf() that contain a gap. Walls must
    // not be placed on a mouth row/col (would seal the tunnel or shorten the
    // warp); the border ring itself is never a candidate.
    var eMouthRows = {}, eMouthCols = {};
    for (var ex0 = 0; ex0 < fullcols; ex0++) {
        if (out[0][ex0] !== '#') { eMouthRows[0] = true; eMouthRows[subrows - 1] = true; }
        if (out[subrows - 1][ex0] !== '#') { eMouthRows[0] = true; eMouthRows[subrows - 1] = true; }
    }
    for (var ey0 = 0; ey0 < subrows; ey0++) {
        if (out[ey0][0] !== '#') { eMouthCols[0] = true; eMouthCols[fullcols - 1] = true; }
        if (out[ey0][fullcols - 1] !== '#') { eMouthCols[0] = true; eMouthCols[fullcols - 1] = true; }
    }
    var eConn = function() {
        var seedY = -1, seedX = -1;
        for (var cy = 0; cy < subrows; cy++) {
            var ci = out[cy].indexOf('PP');
            if (ci !== -1) { seedY = cy; seedX = ci; break; }
        }
        if (seedY < 0) return false;
        var seen = {};
        var stack = [];
        for (var si = 0; si < 2; si++) {
            for (var sd = 0; sd < 4; sd++) {
                var sy = seedY + (sd === 0 ? 1 : sd === 1 ? -1 : 0);
                var sx = seedX + si + (sd === 2 ? 1 : sd === 3 ? -1 : 0);
                if (sy < 0 || sy >= subrows || sx < 0 || sx >= fullcols) continue;
                if (eWalk(out[sy][sx])) stack.push([sy, sx]);
            }
        }
        while (stack.length) {
            var p = stack.pop();
            var k = p[0] + ',' + p[1];
            if (seen[k]) continue;
            seen[k] = true;
            for (var sd2 = 0; sd2 < 4; sd2++) {
                var ny = p[0] + (sd2 === 0 ? 1 : sd2 === 1 ? -1 : 0);
                var nx = p[1] + (sd2 === 2 ? 1 : sd2 === 3 ? -1 : 0);
                if (ny < 0 || ny >= subrows || nx < 0 || nx >= fullcols) continue;
                if (eWalk(out[ny][nx]) && !seen[ny + ',' + nx]) stack.push([ny, nx]);
            }
        }
        for (var y2 = 0; y2 < subrows; y2++)
            for (var x2 = 0; x2 < fullcols; x2++)
                if (eWalk(out[y2][x2]) && !seen[y2 + ',' + x2]) return false;
        return true;
    };
    var ePillarCount = function() {
        var n = 0;
        for (var py = 1; py < subrows - 1; py++)
            for (var px = 1; px < fullcols - 1; px++) {
                if (!eIsWall(out[py][px])) continue;
                if (eInHouse(py, px)) continue;
                var in2x2 = false;
                for (var oy = 0; oy < 2 && !in2x2; oy++)
                    for (var ox = 0; ox < 2 && !in2x2; ox++) {
                        var y0 = py - oy, x0 = px - ox;
                        if (y0 < 0 || x0 < 0 || y0 + 1 >= subrows || x0 + 1 >= fullcols) continue;
                        if (out[y0][x0] === '#' && out[y0][x0 + 1] === '#' &&
                            out[y0 + 1][x0] === '#' && out[y0 + 1][x0 + 1] === '#') in2x2 = true;
                    }
                if (!in2x2) n++;
            }
        return n;
    };
    var eUnfixablePillars = function() {
        var n = 0;
        for (var py = 1; py < subrows - 1; py++)
            for (var px = 1; px < fullcols - 1; px++) {
                if (!eIsWall(out[py][px])) continue;
                if (eInHouse(py, px)) continue;
                var in2x2 = false;
                for (var oy = 0; oy < 2 && !in2x2; oy++)
                    for (var ox = 0; ox < 2 && !in2x2; ox++) {
                        var y0 = py - oy, x0 = px - ox;
                        if (y0 < 0 || x0 < 0 || y0 + 1 >= subrows || x0 + 1 >= fullcols) continue;
                        if (out[y0][x0] === '#' && out[y0][x0 + 1] === '#' &&
                            out[y0 + 1][x0] === '#' && out[y0 + 1][x0 + 1] === '#') in2x2 = true;
                    }
                if (in2x2) continue;
                var fixable = false;
                for (var oy2 = -1; oy2 <= 0 && !fixable; oy2++)
                    for (var ox2 = -1; ox2 <= 0 && !fixable; ox2++) {
                        var y1 = py + oy2, x1 = px + ox2;
                        if (y1 < 0 || x1 < 0 || y1 + 1 >= subrows || x1 + 1 >= fullcols) continue;
                        var floors = 0, okBlock = true;
                        for (var byy = 0; byy < 2 && okBlock; byy++)
                            for (var bxx = 0; bxx < 2; bxx++) {
                                var bt = out[y1 + byy][x1 + bxx];
                                if (eIsWall(bt)) continue;
                                if (eWalk(bt) && !eKeep[x1 + bxx]) floors++;
                                else { okBlock = false; break; }
                            }
                        if (okBlock && floors <= 2) fixable = true;
                    }
                if (!fixable) n++;
            }
        return n;
    };
    var eDiagTouch = function() {
        var n = 0;
        for (var cy2 = 1; cy2 < subrows - 1; cy2++)
            for (var cx2 = 1; cx2 < fullcols - 1; cx2++) {
                if (!eIsWall(out[cy2][cx2])) continue;
                for (var dd = 0; dd < 4; dd++) {
                    var ey2 = cy2 + (dd === 0 || dd === 1 ? 1 : -1);
                    var ex2 = cx2 + (dd === 0 || dd === 2 ? 1 : -1);
                    if (ey2 < 0 || ey2 >= subrows || ex2 < 0 || ex2 >= fullcols) continue;
                    if (!eIsWall(out[ey2][ex2])) continue;
                    var ca = out[cy2][ex2], cb = out[ey2][cx2];
                    if (eWalk(ca) && eWalk(cb)) n++;
                }
            }
        return n;
    };
    var eTurnlessMax = function() {
        var isFloor = function(y, x) {
            if (y < 0 || y >= subrows || x < 0 || x >= fullcols) return false;
            return eWalk(out[y][x]);
        };
        var best = 0, cur;
        for (var r = 0; r < subrows; r++) {
            var cc = 0;
            while (cc < fullcols) {
                if (isFloor(r, cc)) {
                    var s = cc;
                    while (cc < fullcols && isFloor(r, cc)) cc++;
                    cur = 0;
                    for (var q = s; q < cc; q++) {
                        if (!isFloor(r - 1, q) && !isFloor(r + 1, q)) { cur++; if (cur > best) best = cur; }
                        else cur = 0;
                    }
                } else cc++;
            }
        }
        for (var c2 = 0; c2 < fullcols; c2++) {
            var rr = 0;
            while (rr < subrows) {
                if (isFloor(rr, c2)) {
                    var s2 = rr;
                    while (rr < subrows && isFloor(rr, c2)) rr++;
                    cur = 0;
                    for (var q2 = s2; q2 < rr; q2++) {
                        if (!isFloor(q2, c2 - 1) && !isFloor(q2, c2 + 1)) { cur++; if (cur > best) best = cur; }
                        else cur = 0;
                    }
                } else rr++;
            }
        }
        return best;
    };
    var eWide2x2 = function() {
        var n = 0;
        for (var wy = 0; wy < subrows - 1; wy++)
            for (var wx = 0; wx < fullcols - 1; wx++) {
                if (!eWalk(out[wy][wx]) || !eWalk(out[wy][wx + 1]) || !eWalk(out[wy + 1][wx]) || !eWalk(out[wy + 1][wx + 1])) continue;
                if (eInHouse(wy, wx) || eInHouse(wy, wx + 1) || eInHouse(wy + 1, wx) || eInHouse(wy + 1, wx + 1)) continue;
                n++;
            }
        return n;
    };
    // Degree shares over player-walkable tiles outside the house block,
    // tunnel-wrap neighbours (checker R13 semantics).
    var eDegStats = function() {
        var topOpen = [], botOpen = [];
        for (var c = 0; c < fullcols; c++) {
            if (out[0][c] !== '#') topOpen.push(c);
            if (out[subrows - 1][c] !== '#') botOpen.push(c);
        }
        var tbCols = {};
        for (var ti = 0; ti < topOpen.length; ti++) if (botOpen.indexOf(topOpen[ti]) !== -1) tbCols[topOpen[ti]] = true;
        var lrRows = {};
        for (var r = 0; r < subrows; r++)
            if (out[r][0] !== '#' && out[r][fullcols - 1] !== '#') lrRows[r] = true;
        var walkAt = function(y, x) {
            if (y < 0) return tbCols[x] === true && eWalk(out[subrows - 1][x]);
            if (y >= subrows) return tbCols[x] === true && eWalk(out[0][x]);
            if (x < 0) return lrRows[y] === true && eWalk(out[y][fullcols - 1]);
            if (x >= fullcols) return lrRows[y] === true && eWalk(out[y][0]);
            return eWalk(out[y][x]);
        };
        var n2 = 0, n3 = 0, n4 = 0, nLow = 0;
        for (var y2 = 0; y2 < subrows; y2++)
            for (var x2 = 0; x2 < fullcols; x2++) {
                if (!eWalk(out[y2][x2]) || eInHouse(y2, x2)) continue;
                var d = 0;
                for (var dd = 0; dd < 4; dd++)
                    if (walkAt(y2 + (dd === 0 ? 1 : dd === 1 ? -1 : 0), x2 + (dd === 2 ? 1 : dd === 3 ? -1 : 0))) d++;
                if (d === 2) n2++; else if (d === 3) n3++; else if (d === 4) n4++; else nLow++;
            }
        return [n2, n3, n4, nLow];
    };
    var eDegOk = function() {
        var d = eDegStats();
        var tot = d[0] + d[1] + d[2] + d[3];
        if (tot === 0) return false;
        if (d[1] * 100 > 12 * tot) return false;
        if (d[0] * 100 < 85 * tot) return false;
        return true;
    };
    // Editor degree guard (hybrid): absolute R13 compliance always passes; on
    // a map that arrives violating, a commit may not worsen the shares the
    // editor started from. Incremental walling then converges toward
    // compliance across passes instead of freezing every candidate; the gate
    // still enforces absolute R13 at ship time.
    var eDegNoWorse = function() {
        var d = eDegStats();
        var tot = d[0] + d[1] + d[2] + d[3];
        if (tot === 0) return false;
        if (d[1] * 100 <= 12 * tot && d[0] * 100 >= 85 * tot) return true;
        var b = eBase.deg0;
        var btot = b[0] + b[1] + b[2] + b[3];
        if (btot === 0) return false;
        if (d[1] * btot > b[1] * tot) return false; // deg-3 share may not rise
        if (d[0] * btot < b[0] * tot) return false; // deg-2 share may not fall
        return true;
    };
    var eWallsAroundWalk = function(y, x) {
        var n = 0;
        for (var d = 0; d < 4; d++) {
            var ny = y + (d === 0 ? 1 : d === 1 ? -1 : 0);
            var nx = x + (d === 2 ? 1 : d === 3 ? -1 : 0);
            if (ny < 0 || ny >= subrows || nx < 0 || nx >= fullcols) continue;
            if (eWalk(out[ny][nx])) n++;
        }
        return n;
    };
    // Dead-end count on the live grid (hasDeadEnds semantics: interior floor
    // tile with <=1 walkable neighbours). Editor guard: never add dead ends.
    var eDeadCount = function() {
        var n = 0;
        for (var y = 1; y < subrows - 1; y++) {
            for (var x = 1; x < fullcols - 1; x++) {
                if (!eWalk(out[y][x])) continue;
                var c = 0;
                for (var d = 0; d < 4; d++) {
                    var ny = y + (d === 0 ? 1 : d === 1 ? -1 : 0);
                    var nx = x + (d === 2 ? 1 : d === 3 ? -1 : 0);
                    if (ny < 0 || ny >= subrows || nx < 0 || nx >= fullcols) continue;
                    if (eWalk(out[ny][nx])) c++;
                }
                if (c <= 1) n++;
            }
        }
        return n;
    };
    // Baseline metrics for the guard.
    var eBase = {
        p0: ePillarCount(), u0: eUnfixablePillars(), g0: eDiagTouch(),
        w0: eWide2x2(), t0: eTurnlessMax(), deg0: eDegStats(),
        d0: eDeadCount(),
        tot0: (function() { var d = eDegStats(); return d[0] + d[1] + d[2] + d[3]; })()
    };
    // Apply a walling at (y,x); true when every rule still holds.
    // Walling a floor tile leaves its walkable neighbours; the tile becomes a
    // dead end unless it had exactly 2 (hasDeadEnds semantics: n <= 1 fails).
    // The new wall tile must sit in some 2x2 all-wall block (R3 support) --
    // check on the LIVE grid, since the walling can supply the support itself.
    var eIn2x2At = function(y, x) {
        for (var oy = -1; oy <= 0; oy++) {
            for (var ox = -1; ox <= 0; ox++) {
                var y0 = y + oy, x0 = x + ox;
                if (y0 < 0 || x0 < 0 || y0 + 1 >= subrows || x0 + 1 >= fullcols) continue;
                if (out[y0][x0] === '#' && out[y0][x0 + 1] === '#' &&
                    out[y0 + 1][x0] === '#' && out[y0 + 1][x0 + 1] === '#') return true;
            }
        }
        return false;
    };
    var eCommit = function(y, x) {
        if (eKeep[x]) return false;
        if (y <= 0 || y >= subrows - 1 || x <= 0 || x >= fullcols - 1) return false; // border ring: never wall
        if (eMouthRows[y] || eMouthCols[x]) return false; // never wall on a tunnel mouth row/col
        if (!eWalk(out[y][x])) return false;
        if (out[y][x] === 'o' || out[y][x] === 'P') return false; // never wall a power pellet or the player start
        if (eInHouse(y, x)) return false; // house block untouched
        if (eWallsAroundWalk(y, x) !== 2) return false; // exactly 2: no dead end, no degree-4 cut
        if (!eFlankOk(x)) return false;
        var ch = out[y][x];
        out[y] = out[y].slice(0, x) + '#' + out[y].slice(x + 1);
        var wgOk = true;
        for (var wgi = 0; wgi < eGroups().length; wgi++)
            if (eGroups()[wgi].length > 32) { wgOk = false; break; }
        var ok = wgOk && eConn() &&
            ePillarCount() <= eBase.p0 && eUnfixablePillars() <= eBase.u0 &&
            eDiagTouch() <= eBase.g0 && eWide2x2() <= eBase.w0 &&
            eTurnlessMax() <= (eBase.t0 <= R10_CAP ? R10_CAP : eBase.t0) &&
            eDegNoWorse() && eDeadCount() <= eBase.d0 &&
            eIn2x2At(y, x); // R3: the new wall needs 2x2 support (live grid)
        if (!ok) {
            out[y] = out[y].slice(0, x) + ch + out[y].slice(x + 1);
            return false;
        }
        return true;
    };
    // Atomic multi-tile commit: apply walling ('#') or carving ('.') to every
    // cell in one step, then guard the whole move on the live grid; revert all
    // cells when any guard fails. Multi-tile runs are what make wide-band
    // narrowing possible: a lone new wall tile in open space has no 2x2
    // support (pillar), but a whole lane run walls into a supported bar at
    // once, leaving the parallel lane 1-wide. wideMax (optional) caps the
    // open-2x2 count after the move, for strict-improvement requirements.
    var eCommitRun = function(cells, ch, wideMax) {
        var i, y, x;
        for (i = 0; i < cells.length; i++) {
            y = cells[i][0]; x = cells[i][1];
            if (eKeep[x]) return false;
            if (y <= 0 || y >= subrows - 1 || x <= 0 || x >= fullcols - 1) return false; // border ring
            if (eMouthRows[y] || eMouthCols[x]) return false; // tunnel mouth row/col
            if (eInHouse(y, x)) return false; // house block untouched
            if (!eFlankOk(x)) return false; // flank jut invariant
            if (ch === '#') {
                if (!eWalk(out[y][x])) return false;
                if (out[y][x] === 'o' || out[y][x] === 'P') return false; // keep pellets and the player start
            }
            else if (!eIsWall(out[y][x])) return false;
        }
        var saved = [];
        for (i = 0; i < cells.length; i++) saved.push(out[cells[i][0]][cells[i][1]]);
        for (i = 0; i < cells.length; i++) {
            y = cells[i][0]; x = cells[i][1];
            out[y] = out[y].slice(0, x) + ch + out[y].slice(x + 1);
        }
        var wgOk = true;
        for (var wgi = 0; wgi < eGroups().length; wgi++)
            if (eGroups()[wgi].length > 32) { wgOk = false; break; }
        var ok = wgOk && eConn() &&
            ePillarCount() <= eBase.p0 && eUnfixablePillars() <= eBase.u0 &&
            eDiagTouch() <= eBase.g0 && eWide2x2() <= eBase.w0 &&
            (wideMax === undefined || eWide2x2() <= wideMax) &&
            eTurnlessMax() <= (eBase.t0 <= R10_CAP ? R10_CAP : eBase.t0) &&
            eDegNoWorse() && eDeadCount() <= eBase.d0;
        if (!ok) {
            for (i = 0; i < cells.length; i++) {
                y = cells[i][0]; x = cells[i][1];
                out[y] = out[y].slice(0, x) + saved[i] + out[y].slice(x + 1);
            }
            return false;
        }
        return true;
    };
    // Interior wallgroups (4-conn flood of '#', house-block walls excluded,
    // groups touching the border ring excluded). Deterministic top-down/left-
    // right first-seed order.
    var eGroups = function() {
        var seen = {};
        var groups = [];
        for (var y = 0; y < subrows; y++) {
            for (var x = 0; x < fullcols; x++) {
                if (out[y][x] !== '#' || eInHouse(y, x) || seen[y + ',' + x]) continue;
                var cells = [];
                var stack = [[y, x]];
                seen[y + ',' + x] = true;
                var border = false;
                while (stack.length) {
                    var p = stack.pop();
                    cells.push(p);
                    if (p[0] === 0 || p[0] === subrows - 1 || p[1] === 0 || p[1] === fullcols - 1) border = true;
                    for (var d = 0; d < 4; d++) {
                        var ny = p[0] + (d === 0 ? 1 : d === 1 ? -1 : 0);
                        var nx = p[1] + (d === 2 ? 1 : d === 3 ? -1 : 0);
                        if (ny < 0 || ny >= subrows || nx < 0 || nx >= fullcols) continue;
                        if (out[ny][nx] !== '#' || eInHouse(ny, nx) || seen[ny + ',' + nx]) continue;
                        seen[ny + ',' + nx] = true;
                        stack.push([ny, nx]);
                    }
                }
                if (border) continue;
                groups.push(cells);
            }
        }
        return groups;
    };
    // Join-merge: wall 1-tile floor gaps between two interior wallgroups.
    // The gap tile must be walkable, interior, and its two opposing
    // orthogonal neighbours must both be wall in the SAME group pair (a
    // straight corridor between groups). A single-tile walling cannot form
    // a 2x2 block (walls on two opposing sides only), so the primary commit
    // is a paired 2-tile commit via eCommitRun: wall the gap plus one
    // perpendicular walkable neighbour, atomically, so the pair forms a 2x2
    // block against an existing wall. Single-tile eCommit remains as a
    // fallback when the gap already has 2x2 support. Deterministic: rows
    // top-down, cellColsOf() left-right; each gap applied at most once per pass.
    var eJoinMerge = function() {
        var changed = false;
        var groups = eGroups();
        var gid = {};
        for (var gi = 0; gi < groups.length; gi++)
            for (var gci = 0; gci < groups[gi].length; gci++)
                gid[groups[gi][gci][0] + ',' + groups[gi][gci][1]] = gi;
        // Paired commit: try gap + one perpendicular walkable neighbour in
        // deterministic order (above, then below / left, then right).
        // eCommitRun guards (pillar/2x2 via pillar count, conn, diag,
        // wide, turnless, deg, dead, keep/mouth/house/flank/pellet) decide.
        var tryPaired = function(y, x, nbrs) {
            for (var ni = 0; ni < nbrs.length; ni++) {
                var ny = nbrs[ni][0], nx = nbrs[ni][1];
                if (!eWalk(out[ny][nx])) continue;
                if (eCommitRun([[y, x], [ny, nx]], '#')) return true;
            }
            return false;
        };
        for (var y = 1; y < subrows - 1 && !changed; y++) {
            for (var x = 1; x < fullcols - 1; x++) {
                if (!eWalk(out[y][x]) || eKeep[x] || eInHouse(y, x)) continue;
                // horizontal gap: wall at (y,x) joins the wall left and right
                if (eIsWall(out[y][x - 1]) && eIsWall(out[y][x + 1]) &&
                    gid[(y) + ',' + (x - 1)] !== undefined && gid[(y) + ',' + (x + 1)] !== undefined &&
                    gid[(y) + ',' + (x - 1)] !== gid[(y) + ',' + (x + 1)]) {
                    if (tryPaired(y, x, [[y - 1, x], [y + 1, x]]) || eCommit(y, x)) { changed = true; break; }
                }
                // vertical gap: wall at (y,x) joins the wall above and below
                if (eIsWall(out[y - 1][x]) && eIsWall(out[y + 1][x]) &&
                    gid[(y - 1) + ',' + (x)] !== undefined && gid[(y + 1) + ',' + (x)] !== undefined &&
                    gid[(y - 1) + ',' + (x)] !== gid[(y + 1) + ',' + (x)]) {
                    if (tryPaired(y, x, [[y, x - 1], [y, x + 1]]) || eCommit(y, x)) { changed = true; break; }
                }
            }
        }
        return changed;
    };
    // Group-split: carve floor through join points of interior groups over the
    // bar budget, separating the merged 2-wide bars into distinct groups.
    // A join point = a wall tile with BOTH orthogonal neighbours walkable (a
    // cut-through between two arms/bars). Carving it (wall -> floor) splits the
    // group in two; a 2-wide bar has no wall cell with >=2 wall neighbours, so
    // walling can never split -- carving is the only split operation. Guards:
    // eCommitCarve (connectivity, no new dead ends, R12/R13 shares, no new
    // wide blocks, turnless cap, flank/jut, keep columns untouched). One carve
    // per pass; the loop re-runs until no group is over budget or no join point
    // commits. Budget = per-tier bar-length cap (checker R14 budgets); a 2-wide
    // bar of length L has 2L cells, so size limit 2*budget.
    var eBudget = 9;
    if (typeof MAPGEN_OPTS !== 'undefined' && MAPGEN_OPTS.preset === 'easy') eBudget = 6;
    else if (typeof MAPGEN_OPTS !== 'undefined' && MAPGEN_OPTS.preset === 'hard') eBudget = 12;
    // Baselines for carve guards (same as eBase, recomputed here).
    var eCarveBase = {
        p0: ePillarCount(), u0: eUnfixablePillars(), g0: eDiagTouch(),
        w0: eWide2x2(), t0: eTurnlessMax()
    };
    // Apply a carve at (y,x) (wall -> floor); true when every rule still holds.
    var eCommitCarve = function(y, x) {
        if (eKeep[x]) return false;
        if (y <= 0 || y >= subrows - 1 || x <= 0 || x >= fullcols - 1) return false; // border ring: never carve
        if (eMouthRows[y] || eMouthCols[x]) return false; // never carve on a tunnel mouth row/col
        if (!eIsWall(out[y][x])) return false;
        if (eInHouse(y, x)) return false; // house block untouched
        if (!eFlankOk(x)) return false; // keep the flank jut invariant
        // The carve tile must connect two walkable tiles (a real join point);
        // carving a wall with <2 walkable neighbours would strand the floor.
        var wn = 0;
        for (var d = 0; d < 4; d++) {
            var ny = y + (d === 0 ? 1 : d === 1 ? -1 : 0);
            var nx = x + (d === 2 ? 1 : d === 3 ? -1 : 0);
            if (ny < 0 || ny >= subrows || nx < 0 || nx >= fullcols) continue;
            if (eWalk(out[ny][nx])) wn++;
        }
        if (wn < 2) return false; // not a join point: would strand floor or widen a lane
        var ch = out[y][x];
        out[y] = out[y].slice(0, x) + '.' + out[y].slice(x + 1);
        var ok = eConn() &&
            ePillarCount() <= eCarveBase.p0 && eUnfixablePillars() <= eCarveBase.u0 &&
            eDiagTouch() <= eCarveBase.g0 && eWide2x2() <= eCarveBase.w0 &&
            eTurnlessMax() <= (eCarveBase.t0 <= R10_CAP ? R10_CAP : eCarveBase.t0) &&
            eDegNoWorse();
        if (!ok) {
            out[y] = out[y].slice(0, x) + ch + out[y].slice(x + 1);
            return false;
        }
        return true;
    };
    var eGroupSplit = function() {
        var changed = false;
        var groups = eGroups();
        groups.sort(function(a, b) { return b.length - a.length; });
        for (var gi = 0; gi < groups.length; gi++) {
            if (groups[gi].length <= eBudget * 2) continue; // within budget: skip
            var cands = [];
            for (var ci = 0; ci < groups[gi].length; ci++) {
                var p = groups[gi][ci];
                if (p[0] <= 0 || p[0] >= subrows - 1 || p[1] <= 0 || p[1] >= fullcols - 1) continue;
                if (eKeep[p[1]]) continue;
                var wn = 0;
                for (var d = 0; d < 4; d++) {
                    var ny = p[0] + (d === 0 ? 1 : d === 1 ? -1 : 0);
                    var nx = p[1] + (d === 2 ? 1 : d === 3 ? -1 : 0);
                    if (ny < 0 || ny >= subrows || nx < 0 || nx >= fullcols) continue;
                    if (eWalk(out[ny][nx])) wn++;
                }
                if (wn >= 2) cands.push({ y: p[0], x: p[1], wn: wn });
            }
            cands.sort(function(a, b) { return b.wn - a.wn; });
            for (var cj = 0; cj < cands.length; cj++) {
                if (eCommitCarve(cands[cj].y, cands[cj].x)) { changed = true; break; }
            }
        }
        return changed;
    };
    // Narrow: wall one tile of every 2x2 fully-open block outside the house
    // block. Candidate order: the block's tiles by descending walkable-neighbour
    // count (keep the busiest lane tile open longest? no -- wall the tile whose
    // removal keeps the most lane connectivity): prefer the tile with the
    // FEWEST walkable neighbours (least-disruptive), tie-break top-down/left-
    // right.
    var eNarrow = function() {
        var changed = false;
        for (var y = 1; y < subrows - 1; y++) {
            for (var x = 1; x < fullcols - 1; x++) {
                // block with top-left corner (y,x): tiles (y,x),(y,x+1),(y+1,x),(y+1,x+1)
                if (!eWalk(out[y][x]) || !eWalk(out[y][x + 1]) || !eWalk(out[y + 1][x]) || !eWalk(out[y + 1][x + 1])) continue;
                if (eInHouse(y, x) || eInHouse(y, x + 1) || eInHouse(y + 1, x) || eInHouse(y + 1, x + 1)) continue;
                var tiles = [[y, x], [y, x + 1], [y + 1, x], [y + 1, x + 1]];
                tiles.sort(function(a, b) { return eWallsAroundWalk(a[0], a[1]) - eWallsAroundWalk(b[0], b[1]); });
                for (var ti = 0; ti < tiles.length; ti++) {
                    if (eCommit(tiles[ti][0], tiles[ti][1])) { changed = true; break; }
                }
                if (changed) return true;
            }
        }
        return changed;
    };
    // Bar-wall: wall a straight floor run through 2x2 open blocks -- the wide
    // band becomes a 1-wide lane plus a wall bar (the multi-tile analogue of
    // eNarrow: a lone new wall tile has no 2x2 support, but a whole lane run
    // walls into a bar supported by the band's outer wall). Candidate order:
    // blocks top-down/left-right; per block, horizontal runs in the top lane
    // then the bottom lane, then vertical runs in the left column then the
    // right column. Each run is the maximal floor run through the block,
    // capped at 8 tiles (two windows anchored at the block edges when the
    // lane is longer). The open-2x2 count must strictly drop. One commit per
    // pass; a run touching a pellet, the player start, a keep/mouth column or
    // the house is rejected wholesale by eCommitRun.
    var eBarWall = function() {
        var wNow = eWide2x2();
        var changed = false;
        var tryRun = function(cells) {
            if (cells.length < 2 || cells.length > 8) return false;
            // Support prefilter (relaxed): a 1-thick run walls into a backed
            // bar if existing wall lies alongside it (above/below for
            // horizontal, left/right for vertical). A run may anchor to
            // existing wall at one end (cut-band ends touch lattice walls)
            // even when interior tiles have no wall alongside; eCommitRun's
            // pillar guard decides precisely. Runs in genuinely open space
            // (no wall alongside anywhere) stay rejected, as do unanchored
            // runs with weak support (wall alongside fewer than all but two
            // tiles).
            var horiz = cells[0][0] === cells[cells.length - 1][0];
            var sup = 0, endAnchored = false;
            for (var ci = 0; ci < cells.length; ci++) {
                var cy = cells[ci][0], cx = cells[ci][1];
                var backed = horiz
                    ? (eIsWall(out[cy - 1][cx]) || eIsWall(out[cy + 1][cx]))
                    : (eIsWall(out[cy][cx - 1]) || eIsWall(out[cy][cx + 1]));
                if (backed) {
                    sup++;
                    if (ci === 0 || ci === cells.length - 1) endAnchored = true;
                }
            }
            if (sup === 0) return false;
            if (!endAnchored && sup < cells.length - 2) return false;
            return eCommitRun(cells, '#', wNow - 1);
        };
        for (var y = 1; y < subrows - 1 && !changed; y++) {
            for (var x = 1; x < fullcols - 1 && !changed; x++) {
                if (!eWalk(out[y][x]) || !eWalk(out[y][x + 1]) || !eWalk(out[y + 1][x]) || !eWalk(out[y + 1][x + 1])) continue;
                if (eInHouse(y, x) || eInHouse(y, x + 1) || eInHouse(y + 1, x) || eInHouse(y + 1, x + 1)) continue;
                var lane, row, col, lo, hi, cells, a, b;
                for (lane = 0; lane < 2 && !changed; lane++) {
                    row = y + lane;
                    lo = x; hi = x + 1;
                    while (lo - 1 >= 1 && eWalk(out[row][lo - 1])) lo--;
                    while (hi + 1 <= fullcols - 2 && eWalk(out[row][hi + 1])) hi++;
                    if (hi - lo + 1 <= 8) {
                        cells = [];
                        for (b = lo; b <= hi; b++) cells.push([row, b]);
                        if (tryRun(cells)) changed = true;
                    } else {
                        for (a = 0; a < 2 && !changed; a++) {
                            cells = [];
                            if (a === 0) { for (b = x; b <= Math.min(x + 7, hi); b++) cells.push([row, b]); }
                            else { for (b = Math.max(lo, x - 6); b <= x + 1; b++) cells.push([row, b]); }
                            if (tryRun(cells)) changed = true;
                        }
                    }
                }
                for (lane = 0; lane < 2 && !changed; lane++) {
                    col = x + lane;
                    lo = y; hi = y + 1;
                    while (lo - 1 >= 1 && eWalk(out[lo - 1][col])) lo--;
                    while (hi + 1 <= subrows - 2 && eWalk(out[hi + 1][col])) hi++;
                    if (hi - lo + 1 <= 8) {
                        cells = [];
                        for (b = lo; b <= hi; b++) cells.push([b, col]);
                        if (tryRun(cells)) changed = true;
                    } else {
                        for (a = 0; a < 2 && !changed; a++) {
                            cells = [];
                            if (a === 0) { for (b = y; b <= Math.min(y + 7, hi); b++) cells.push([b, col]); }
                            else { for (b = Math.max(lo, y - 6); b <= y + 1; b++) cells.push([b, col]); }
                            if (tryRun(cells)) changed = true;
                        }
                    }
                }
            }
        }
        return changed;
    };
    // Corridor-carve: open a new 1-wide corridor by carving a straight wall
    // run (2..8 tiles) whose both ends (beyond the run) are floor -- it links
    // two floor areas through a wall bar. Fires only when open-2x2 violations
    // remain and the other moves stalled this pass: the new corridor is a
    // reroute that lets a later pass wall a lane whose perpendicular feed was
    // about to be severed (the restructure pattern from the hand-fixed
    // example). The open-2x2 count may not increase. Capped at 4 carves per
    // map; one commit per pass.
    var eCarveUsed = 0;
    var eCorridorCarve = function() {
        if (eCarveUsed >= 4) return false;
        if (eWide2x2() === 0) return false;
        var wNow = eWide2x2();
        for (var y = 1; y < subrows - 1; y++) {
            for (var x = 1; x < fullcols - 1; x++) {
                if (!eIsWall(out[y][x])) continue;
                var cells, lo, hi, b;
                // horizontal run through (y,x): floor beyond both ends
                lo = x; hi = x;
                while (lo - 1 >= 1 && eIsWall(out[y][lo - 1])) lo--;
                while (hi + 1 <= fullcols - 2 && eIsWall(out[y][hi + 1])) hi++;
                if (hi - lo + 1 >= 2 && hi - lo + 1 <= 8 &&
                    lo - 1 >= 1 && eWalk(out[y][lo - 1]) &&
                    hi + 1 <= fullcols - 2 && eWalk(out[y][hi + 1])) {
                    cells = [];
                    for (b = lo; b <= hi; b++) cells.push([y, b]);
                    if (eCommitRun(cells, '.', wNow)) { eCarveUsed++; return true; }
                }
                // vertical run through (y,x)
                lo = y; hi = y;
                while (lo - 1 >= 1 && eIsWall(out[lo - 1][x])) lo--;
                while (hi + 1 <= subrows - 2 && eIsWall(out[hi + 1][x])) hi++;
                if (hi - lo + 1 >= 2 && hi - lo + 1 <= 8 &&
                    lo - 1 >= 1 && eWalk(out[lo - 1][x]) &&
                    hi + 1 <= subrows - 2 && eWalk(out[hi + 1][x])) {
                    cells = [];
                    for (b = lo; b <= hi; b++) cells.push([b, x]);
                    if (eCommitRun(cells, '.', wNow)) { eCarveUsed++; return true; }
                }
            }
        }
        return false;
    };
    // eTrimCommit: single-tile walling path for degree-3/4 arm tiles.
    // Unlike eCommit, the walkable-neighbour count is not required to be
    // exactly 2 (a deg-3/4 tile has >=3); instead reject only if walling
    // would drop a walkable neighbour to degree <=1 (neighbour walkable
    // count <=2 before walling). Guard set: eConn, diag, wide, turnless,
    // eDegNoWorse, eDeadCount <= d0, and unfixable pillars <= u0.
    // Instant 2x2 support (eIn2x2At / pillar count) is impossible for a
    // deg>=3 tile: a 2x2 block containing it needs two wall orthogonal
    // neighbours, but degree >=3 leaves at most one. So the pillar guard
    // here is fixability (the new wall must be completable to a 2x2 by
    // walling <=2 floor tiles), not instant support; later passes may
    // complete the block, and the gate still enforces R3 at ship time.
    var eTrimCommit = function(y, x) {
        if (eKeep[x]) return false;
        if (y <= 0 || y >= subrows - 1 || x <= 0 || x >= fullcols - 1) return false; // border ring
        if (eMouthRows[y] || eMouthCols[x]) return false; // tunnel mouth row/col
        if (!eWalk(out[y][x])) return false;
        if (out[y][x] === 'o' || out[y][x] === 'P') return false; // never wall a power pellet or the player start
        if (eInHouse(y, x)) return false; // house block untouched
        // Neighbour-degree guard: walling drops each walkable neighbour by one,
        // so reject when a neighbour would fall to degree <=1.
        for (var d = 0; d < 4; d++) {
            var ny = y + (d === 0 ? 1 : d === 1 ? -1 : 0);
            var nx = x + (d === 2 ? 1 : d === 3 ? -1 : 0);
            if (ny < 0 || ny >= subrows || nx < 0 || nx >= fullcols) continue;
            if (!eWalk(out[ny][nx])) continue;
            if (eWallsAroundWalk(ny, nx) <= 2) return false;
        }
        if (!eFlankOk(x)) return false;
        var ch = out[y][x];
        out[y] = out[y].slice(0, x) + '#' + out[y].slice(x + 1);
        var ok = eConn() &&
            eUnfixablePillars() <= eBase.u0 &&
            eDiagTouch() <= eBase.g0 && eWide2x2() <= eBase.w0 &&
            eTurnlessMax() <= (eBase.t0 <= R10_CAP ? R10_CAP : eBase.t0) &&
            eDegNoWorse() && eDeadCount() <= eBase.d0;
        if (!ok) {
            out[y] = out[y].slice(0, x) + ch + out[y].slice(x + 1);
            return false;
        }
        return true;
    };
    // Junction-trim: wall a degree-3/4 arm tile whose walkable neighbours
    // shortcut two lanes into the same corridor (R13 relief). Candidate: an
    // interior walkable tile with degree >=3, not on a mouth row/col, not in
    // the house block; prefer the tile with the fewest walkable neighbours
    // (least-disruptive arm), tie-break top-down/left-right. Commits go
    // through eTrimCommit (neighbour-degree guard instead of eCommit's
    // exactly-2 precheck, which rejects every deg>=3 candidate).
    var eTrim = function() {
        var changed = false;
        var d0 = eDegStats();
        if (d0[1] * 100 <= 12 * (d0[0] + d0[1] + d0[2] + d0[3])) return false; // deg-4 has no cap: skip when deg-3/deg-2 already pass
        var cands = [];
        for (var y = 1; y < subrows - 1; y++) {
            for (var x = 1; x < fullcols - 1; x++) {
                if (!eWalk(out[y][x]) || eKeep[x] || eInHouse(y, x)) continue;
                if (eMouthRows[y] || eMouthCols[x]) continue;
                var d = 0;
                for (var dd = 0; dd < 4; dd++) {
                    var ny = y + (dd === 0 ? 1 : dd === 1 ? -1 : 0);
                    var nx = x + (dd === 2 ? 1 : dd === 3 ? -1 : 0);
                    if (ny < 0 || ny >= subrows || nx < 0 || nx >= fullcols) continue;
                    if (eWalk(out[ny][nx])) d++;
                }
                if (d >= 3) cands.push({ y: y, x: x, d: d });
            }
        }
        cands.sort(function(a, b) { return a.d - b.d; });
        for (var ci = 0; ci < cands.length; ci++) {
            if (eTrimCommit(cands[ci].y, cands[ci].x)) { changed = true; break; }
        }
        return changed;
    };
    // Editor loop: try moves in priority order; stop when a full pass makes no
    // change. Corridor-carve fires only on a stall with violations left (a
    // reroute setup for the next pass). Unconverged violations are left for
    // the gate to redraw.
    for (var eIter = 0; eIter < 0; eIter++) {
        var eChanged = false;
        if (eJoinMerge()) eChanged = true;
        if (eBarWall()) eChanged = true;
        if (eGroupSplit()) eChanged = true;
        if (eNarrow()) eChanged = true;
        if (eTrim()) eChanged = true;
        if (!eChanged && eCorridorCarve()) eChanged = true;
        if (!eChanged) break;
    }

    // Post-editor house-ring erase: editor carves can turn ring walls into
    // '.'; erase '.' (never 'o') in the house-adjacent ring deterministically,
    // flank-independent. '.' -> ' ' preserves walkability, so no rule
    // (connectivity, degree, wide, dead ends) changes.
    if (eHouse) {
        for (var hy = eHouse.y - 1; hy <= eHouse.y + 7; hy++) {
            for (var hx = eHouse.x - 1; hx <= eHouse.x + 10; hx++) {
                if (hy < 0 || hy >= subrows || hx < 0 || hx >= fullcols) continue;
                if (eInHouse(hy, hx)) continue;
                if (out[hy][hx] === '.') out[hy] = out[hy].slice(0, hx) + ' ' + out[hy].slice(hx + 1);
            }
        }
    }

    // Pillar revert: cut player paths through wallgroups. Revert interior
    // '#' tiles with no 2x2 all-wall block to '.' (floor) when the tile is
    // not in the house, not a tunnel mouth, and the revert keeps all floor
    // reachable from PP and creates no dead end. This also splits oversized
    // wallgroups. Runs after the shape editor.
    var prWalk = function(t) { return t === '.' || t === 'o' || t === ' ' || t === 'P'; };
    var prHas2x2 = function(y, x) {
        for (var oy = -1; oy <= 0; oy++)
            for (var ox = -1; ox <= 0; ox++) {
                var y0 = y + oy, x0 = x + ox;
                if (y0 < 0 || x0 < 0 || y0 + 1 >= subrows || x0 + 1 >= fullcols) continue;
                if (out[y0][x0] === '#' && out[y0][x0+1] === '#' &&
                    out[y0+1][x0] === '#' && out[y0+1][x0+1] === '#') return true;
            }
        return false;
    };
    var prConnected = function() {
        var seedY = -1, seedX = -1;
        for (var cy = 0; cy < subrows; cy++) {
            var ci = out[cy].indexOf('PP');
            if (ci !== -1) { seedY = cy; seedX = ci; break; }
        }
        if (seedY < 0) return false;
        var seen = {}, stack = [];
        for (var si = 0; si < 2; si++)
            for (var sd = 0; sd < 4; sd++) {
                var sy = seedY + (sd === 0 ? 1 : sd === 1 ? -1 : 0);
                var sx = seedX + si + (sd === 2 ? 1 : sd === 3 ? -1 : 0);
                if (sy < 0 || sy >= subrows || sx < 0 || sx >= fullcols) continue;
                if (prWalk(out[sy][sx])) stack.push([sy, sx]);
            }
        while (stack.length) {
            var p = stack.pop(), k = p[0] + ',' + p[1];
            if (seen[k]) continue;
            seen[k] = true;
            for (var sd2 = 0; sd2 < 4; sd2++) {
                var ny = p[0] + (sd2 === 0 ? 1 : sd2 === 1 ? -1 : 0);
                var nx = p[1] + (sd2 === 2 ? 1 : sd2 === 3 ? -1 : 0);
                if (ny < 0 || ny >= subrows || nx < 0 || nx >= fullcols) continue;
                if (prWalk(out[ny][nx]) && !seen[ny + ',' + nx]) stack.push([ny, nx]);
            }
        }
        for (var y2 = 0; y2 < subrows; y2++)
            for (var x2 = 0; x2 < fullcols; x2++)
                if (prWalk(out[y2][x2]) && !seen[y2 + ',' + x2]) return false;
        return true;
    };
    var prGuard = 0;
    while (prGuard++ < 8) {
        var prChanged = false;
        for (var py = 1; py < subrows - 1 && !prChanged; py++) {
            for (var px = 1; px < fullcols - 1 && !prChanged; px++) {
                if (out[py][px] !== '#') continue;
                if (eInHouse(py, px) || eKeep[px] || eMouthRows[py] || eMouthCols[px]) continue;
                if (prHas2x2(py, px)) continue;
                out[py] = out[py].slice(0, px) + '.' + out[py].slice(px + 1);
                // No dead ends: every walkable neighbour must keep >=2 walkable neighbours.
                var ok = true;
                var nbrs = [[px-1, py], [px+1, py], [px, py-1], [px, py+1]];
                for (var ni = 0; ni < 4 && ok; ni++) {
                    var nx = nbrs[ni][0], ny = nbrs[ni][1];
                    if (!prWalk(out[ny][nx])) continue;
                    var deg = 0;
                    for (var d2 = 0; d2 < 4; d2++) {
                        var nx2 = nx + (d2 === 2 ? 1 : d2 === 3 ? -1 : 0);
                        var ny2 = ny + (d2 === 0 ? 1 : d2 === 1 ? -1 : 0);
                        if (ny2 >= 0 && ny2 < subrows && nx2 >= 0 && nx2 < fullcols && prWalk(out[ny2][nx2])) deg++;
                    }
                    if (deg < 2) ok = false;
                }
                if (!ok || !prConnected()) {
                    out[py] = out[py].slice(0, px) + '#' + out[py].slice(px + 1);
                } else {
                    prChanged = true;
                }
            }
        }
        if (!prChanged) break;
    }

    return out;
};

var WALLGROUP_BUDGET = 32;
var DEFECT_DEAD_MAX = 0;
var DEFECT_R3_MAX = 0;
var lastWallgroupMax = 0;
var lastDefectDead = 0;
var lastDefectR3 = 0;
var lastAttemptsUsed = 0;
var lastGateFallback = false;

var largestInteriorWallgroup = function(grid) {
    var H = grid.length, W = grid[0].length;
    var seen = [];
    for (var i = 0; i < H * W; i++) seen.push(false);
    var maxInterior = 0;
    for (var y = 0; y < H; y++) {
        for (var x = 0; x < W; x++) {
            if (grid[y][x] !== '#' || seen[y * W + x]) continue;
            var size = 0, touches = false, stack = [[x, y]];
            seen[y * W + x] = true;
            while (stack.length) {
                var p = stack.pop();
                size++;
                if (p[0] === 0 || p[1] === 0 || p[0] === W - 1 || p[1] === H - 1) touches = true;
                var nbs = [[p[0] + 1, p[1]], [p[0] - 1, p[1]], [p[0], p[1] + 1], [p[0], p[1] - 1]];
                for (var k = 0; k < 4; k++) {
                    var nx = nbs[k][0], ny = nbs[k][1];
                    if (nx < 0 || nx >= W || ny < 0 || ny >= H || seen[ny * W + nx]) continue;
                    if (grid[ny][nx] === '#') { seen[ny * W + nx] = true; stack.push([nx, ny]); }
                }
            }
            if (!touches && size > maxInterior) maxInterior = size;
        }
    }
    return maxInterior;
};

// Internal defect metrics on a finished GHOSTLINE grid (no checker import):
// dead = interior walkable (`. o space P`) tiles with <=1 walkable
// neighbours, tunnel-mouth exemptions as checker R8 (border-adjacent
// openings); r3 = interior `#` tiles (not border, not house rect) in no
// 2x2 all-`#` block, as checker R3. House rect from houseXOf()/houseYOf().
var defectCounts = function(grid) {
    var H = grid.length, W = grid[0].length;
    var isWalkP = function(t) { return t === '.' || t === 'o' || t === ' ' || t === 'P'; };
    var isWallG = function(t) { return t === '#'; };
    var topOpen = [], botOpen = [], sideRows = [];
    for (var c = 0; c < W; c++) {
        if (grid[0][c] !== '#') topOpen.push(c);
        if (grid[H - 1][c] !== '#') botOpen.push(c);
    }
    for (var r = 0; r < H; r++) {
        var L = grid[r][0] !== '#', R = grid[r][W - 1] !== '#';
        if (L || R) sideRows.push({ r: r, L: L, R: R });
    }
    var exempt = {};
    for (var ti = 0; ti < topOpen.length; ti++) {
        exempt['0,' + topOpen[ti]] = true; exempt['1,' + topOpen[ti]] = true;
    }
    for (var bi = 0; bi < botOpen.length; bi++) {
        exempt[(H - 1) + ',' + botOpen[bi]] = true; exempt[(H - 2) + ',' + botOpen[bi]] = true;
    }
    for (var si = 0; si < sideRows.length; si++) {
        exempt[sideRows[si].r + ',0'] = true; exempt[sideRows[si].r + ',1'] = true;
        exempt[sideRows[si].r + ',' + (W - 1)] = true; exempt[sideRows[si].r + ',' + (W - 2)] = true;
    }
    var dead = 0;
    for (var y = 1; y < H - 1; y++) {
        for (var x = 1; x < W - 1; x++) {
            if (!isWalkP(grid[y][x]) || exempt[y + ',' + x]) continue;
            var n = 0;
            var dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
            for (var d = 0; d < 4; d++) {
                var ny = y + dirs[d][0], nx = x + dirs[d][1];
                if (ny < 0 || ny >= H || nx < 0 || nx >= W || !isWalkP(grid[ny][nx])) continue;
                n++;
            }
            if (n <= 1) dead++;
        }
    }
    var hx = houseXOf(), hy = houseYOf();
    var r3 = 0;
    for (var y2 = 1; y2 < H - 1; y2++) {
        for (var x2 = 1; x2 < W - 1; x2++) {
            if (!isWallG(grid[y2][x2])) continue;
            if (y2 >= hy && y2 < hy + 7 && x2 >= hx && x2 < hx + 10) continue;
            var in2x2 = false;
            var offs = [[0, 0], [0, -1], [-1, 0], [-1, -1]];
            for (var o = 0; o < 4 && !in2x2; o++) {
                var y0 = y2 + offs[o][0], x0 = x2 + offs[o][1];
                if (y0 < 0 || x0 < 0 || y0 + 1 >= H || x0 + 1 >= W) continue;
                if (isWallG(grid[y0][x0]) && isWallG(grid[y0][x0 + 1]) &&
                    isWallG(grid[y0 + 1][x0]) && isWallG(grid[y0 + 1][x0 + 1])) in2x2 = true;
            }
            if (!in2x2) r3++;
        }
    }
    return { dead: dead, r3: r3 };
};

// Generate one map, retrying while the largest interior wallgroup exceeds
// WALLGROUP_BUDGET or the internal defect metrics exceed DEFECT_DEAD_MAX /
// DEFECT_R3_MAX, up to MAX_WALLGROUP_ATTEMPTS attempts (fallback: last).
var generateMap = function() {
    validateSize();
    var lastOut = null;
    lastGateFallback = false;
    for (var attempt = 1; attempt <= 2000; attempt++) {
        lastOut = genRandom();
        if (!lastOut) continue;
        lastWallgroupMax = largestInteriorWallgroup(lastOut);
        var dc = defectCounts(lastOut);
        lastDefectDead = dc.dead;
        lastDefectR3 = dc.r3;
        lastAttemptsUsed = attempt;
        if (lastWallgroupMax <= WALLGROUP_BUDGET &&
            dc.dead <= DEFECT_DEAD_MAX && dc.r3 <= DEFECT_R3_MAX &&
            ppHasFloor(lastOut)) return lastOut;
    }
    throw new Error('mapgen: no map passed gate after 2000 attempts');
};


// True when at least one walkable floor tile is reachable from the PP pair.
var ppHasFloor = function(grid) {
    var H = grid.length, W = grid[0].length;
    var isWalk = function(t) { return t === '.' || t === 'o' || t === ' ' || t === 'P'; };
    var py = subrowsOf() - 8, px = houseXOf() + 4;
    var seen = [];
    for (var i = 0; i < H * W; i++) seen.push(false);
    var stack = [[px, py], [px + 1, py]];
    var floorCount = 0;
    while (stack.length) {
        var p = stack.pop();
        if (p[0] < 0 || p[0] >= W || p[1] < 0 || p[1] >= H) continue;
        var k = p[1] * W + p[0];
        if (seen[k]) continue;
        if (!isWalk(grid[p[1]][p[0]])) continue;
        seen[k] = true;
        if (grid[p[1]][p[0]] !== 'P') floorCount++;
        stack.push([p[0]+1, p[1]], [p[0]-1, p[1]], [p[0], p[1]+1], [p[0], p[1]-1]);
    }
    return floorCount > 0;
};

var randomColor = function() {
    return '#'+('00000'+(Math.random()*(1<<24)|0).toString(16)).slice(-6);
};

var drawCells = function(ctx,left,top,size,title,options) {

    ctx.save();
    ctx.translate(left,top);

    // draw title
    ctx.font = "bold " + size/3 + "px sans-serif";
    ctx.textBaseline = "bottom";
    ctx.textAlign = "left";
    ctx.fillStyle = "#000";
    ctx.fillText(title, 0, -5);

    ctx.beginPath();
    for (y=0; y<=rows; y++) {
        ctx.moveTo(0,y*size);
        ctx.lineTo(cellColsOf()*size,y*size);
    }
    for (x=0; x<=cellColsOf(); x++) {
        ctx.moveTo(x*size,0);
        ctx.lineTo(x*size,rows*size);
    }
    ctx.lineWidth = "1";
    ctx.strokeStyle = "rgba(0,0,0,0.2)";
    ctx.stroke();

    // set cell number font
    ctx.font = size/3 + "px sans-serif";
    ctx.textBaseline = "middle";
    ctx.textAlign = "center";

    var arrowsize = size/6;

    ctx.lineWidth = "3";
    for (i=0; i<cellColsOf()*rows; i++) {
        var c = cells[i];
        var x = i % cellColsOf();
        var y = Math.floor(i / cellColsOf());

        if (options.drawRaiseHeightCandidate && c.isRaiseHeightCandidate) {
            ctx.fillStyle = "rgba(0,0,255,0.2)";
            ctx.fillRect(x*size,y*size,size,size);
        }

        if (options.drawShrinkWidthCandidate && c.isShrinkWidthCandidate) {
            ctx.fillStyle = "rgba(255,0,0,0.2)";
            ctx.fillRect(x*size,y*size,size,size);
        }

        if (options.drawJoinCandidate && c.isJoinCandidate) {
            ctx.fillStyle = "rgba(0,255,0,0.2)";
            ctx.fillRect(x*size,y*size,size,size);
        }

        if (options.drawSingleDeadEnd && c.isSingleDeadEndCandidate) {
            ctx.fillStyle = "rgba(255,255,0,0.4)";
            ctx.fillRect(x*size,y*size,size,size);
        }

        if (options.drawDoubleDeadEnd && c.isDoubleDeadEndCandidate) {
            ctx.fillStyle = "rgba(0,255,255,0.2)";
            ctx.fillRect(x*size,y*size,size,size);
        }

        if (options.drawVoidTunnel && c.isVoidTunnelCandidate) {
            ctx.fillStyle = "rgba(0,0,0,0.2)";
            ctx.fillRect(x*size,y*size,size,size);
        }

        if (options.drawChosenTunnel && c.topTunnel) {
            ctx.beginPath();
            ctx.save();
            ctx.translate(x*size+size/2,y*size+5);
            ctx.moveTo(-arrowsize,arrowsize);
            ctx.lineTo(0,0);
            ctx.lineTo(arrowsize,arrowsize);
            ctx.strokeStyle = "rgba(0,255,0,0.7)";
            ctx.stroke();
            ctx.restore();
        }
        else if (options.drawEdgeTunnel && c.isEdgeTunnelCandidate) {
            ctx.beginPath();
            ctx.save();
            ctx.translate(x*size+size/2,y*size+5);
            ctx.moveTo(-arrowsize,arrowsize);
            ctx.lineTo(0,0);
            ctx.lineTo(arrowsize,arrowsize);
            ctx.strokeStyle = "rgba(0,0,0,0.7)";
            ctx.stroke();
            ctx.restore();
        }

        if (options.drawRaiseHeight && c.raiseHeight) {
            ctx.beginPath();
            ctx.save();
            ctx.translate(x*size+size/2,y*size+size-arrowsize);
            ctx.moveTo(-arrowsize,-arrowsize);
            ctx.lineTo(0,0);
            ctx.lineTo(arrowsize,-arrowsize);
            ctx.strokeStyle = "rgba(0,0,255,0.7)";
            ctx.stroke();
            ctx.restore();
        }

        if (options.drawShrinkWidth && c.shrinkWidth) {
            ctx.beginPath();
            ctx.save();
            ctx.translate(x*size+size-arrowsize-arrowsize,y*size+size/2);
            ctx.moveTo(arrowsize,-arrowsize);
            ctx.lineTo(0,0);
            ctx.lineTo(arrowsize,arrowsize);
            ctx.restore();
            ctx.strokeStyle = "rgba(255,0,0,0.7)";
            ctx.stroke();
        }

        // draw cell number (order)
        if (options.drawNumbers && c.no != undefined) {
            ctx.fillStyle = "#000";
            ctx.fillText(c.no, x*size+size/2, y*size+size/2);
        }
    }

    ctx.beginPath();
    var i;
    for (i=0; i<cellColsOf()*rows; i++) {
        var c = cells[i];
        var x = i % cellColsOf();
        var y = Math.floor(i / cellColsOf());

        // draw walls
        if (!c.connect[UP]) {
            ctx.moveTo(x*size, y*size);
            ctx.lineTo(x*size+size, y*size);
        }
        if (!c.connect[DOWN]) {
            ctx.moveTo(x*size, y*size+size);
            ctx.lineTo(x*size+size, y*size+size);
        }
        if (!c.connect[LEFT]) {
            ctx.moveTo(x*size, y*size);
            ctx.lineTo(x*size, y*size+size);
        }
        if (!c.connect[RIGHT]) {
            ctx.moveTo(x*size+size, y*size);
            ctx.lineTo(x*size+size, y*size+size);
        }
    }
    ctx.lineWidth = "3";
    ctx.lineCap = 'round';
    ctx.strokeStyle = "rgba(0,0,0,0.9)";
    ctx.stroke();

    ctx.restore();
};

var drawTiles = function(ctx,left,top,size) {
    ctx.save();
    ctx.translate(left,top);

    var subsize = size / 3;
    var subrows = subrowsOf();
    var subcols = subcolsOf();

    var fullcols = fullcolsOf();

    // draw grid
    var i;
    var x,y;
    ctx.beginPath();
    for (i=0; i<=subrows; i++) {
        y = i*subsize;
        ctx.moveTo(0,y);
        ctx.lineTo(fullcols*subsize,y);
    }
    for (i=0; i<=fullcols; i++) {
        x = i*subsize;
        ctx.moveTo(x,0);
        ctx.lineTo(x,subrows*subsize);
    }
    ctx.lineWidth = "1";
    ctx.strokeStyle = "rgba(0,0,0,0.3)";
    ctx.stroke();

    // draw tiles

    var tiles = getTiles();

    fillStyles = {
        '.' : 'rgba(0,0,0,0.4)',
        'o' : 'rgba(0,0,0,0.4)',
        ' ' : 'rgba(0,0,0,0.4)',
        '|' : 'rgba(0,0,0,0.1)',
        '-' : 'rgba(0,0,0,0.0)',
        '_' : 'rgba(0,0,0,0)',
    };
    var x,y;
    var color;
    for (i=0; i<subrows*fullcols; i++) {
        x = i % fullcols;
        y = Math.floor(i/fullcols);

        ctx.fillStyle = fillStyles[tiles[i]] || "#F00";
        ctx.fillRect(x*subsize,y*subsize,subsize,subsize);
    }

    ctx.restore();
};

var mapgen = function() {
    genRandom();
    var map = new Map(fullcolsOf(), subrowsOf(), getTiles());
    map.name = "";
    map.wallFillColor = randomColor();
    map.wallStrokeColor = rgbString(hslToRgb(Math.random(), Math.random(), Math.random() * 0.4 + 0.6));
    map.pelletColor = "#ffb8ae";
    return map;
};
