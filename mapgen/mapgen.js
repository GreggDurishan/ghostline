var getRandomInt = function(min,max) {
    return Math.floor(Math.random() * (max-min+1)) + min;
};

var shuffle = function(list) {
    var i,j;
    var temp;
    for (i = list.length - 1; i > 0; i--) {
        j = getRandomInt(0,i);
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

    tallRows = [];
    narrowCols = [];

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

    // ---- growth-shape parameters (hard-coded medium values) ----
    // Corridors form at boundaries between cell groups, so a group's size and
    // shape directly scale the corridors it produces: big/straight groups ->
    // long straight corridor stretches -> long wall segments between them.
    var preset = { probStopGrowingAtSize: [0, 0, 0.10, 0.5, 0.75, 1],
                  maxLongPieces: 1, probExtendAtSize2: 1, probExtendAtSize3or4: 0.5,
                  straightBan: true, maxSize: 5 };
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

                        if (size == 2) {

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
                                    fillCell(c);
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
            return false;
        }

        // ensure a solid bottom right corner
        c = cells[rows*cellColsOf()-1];
        if (c.connect[DOWN] || c.connect[RIGHT]) {
            return false;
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
                        return false;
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
            return false;
        }

        if (!chooseNarrowCols()) {
            return false;
        }

        return true;
    };

    // Final cell positions: scale each simple cell to its tile-grid x/y/w/h,
    // shifted by narrowCols / tallRows.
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


        var numTunnelsCreated = 0;

        // prepare candidates (left-right tunnels, on the east edge)
        var c;
        var y;
        var upDead;
        var downDead;
        for (y=0; y<rows; y++) {
            c = cells[cellColsOf()-1+y*cellColsOf()];
            if (c.connect[UP]) {
                continue;
            }
            if (c.y > 1 && c.y < rows-2) {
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
                            if (c.y >= 2 && c.y <= 5) {
                                doubleDeadEndCells.push(c);
                            }
                        }
                    }
                }
            }
        }


        // choose tunnels from candidates.
        // Single draw, left-right (east edge) only. Budget: 0-2 tunnels.
        // Draw: 50% -> 0, 25% -> 1, 25% -> 2 (avg 0.75). If the draw is 0,
        // redraw the map to guarantee at least one tunnel per map.
        var drawTunnels = function() {
            var roll = Math.random();
            if (roll < 0.5) return 0;
            if (roll < 0.75) return 1;
            return 2;
        };
        var numLRDesired = drawTunnels();
        if (numLRDesired == 0) {
            // Draw was 0: redraw the map (return false to trigger continue)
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


        // don't allow a path to cut straight through a map (through tunnels).
        // The check walks leftward from a side mouth along the same horizontal
        // row, requiring each step to stay on that row with no UP connection.
        var exit,topy,topx;
        for (y=0; y<rows; y++) {
            c = cells[cellColsOf()-1+y*cellColsOf()];
            if (c.topTunnel) {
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
                if (!c.next[UP]) continue;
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
                    (!c.next[RIGHT] || !c.next[RIGHT].connect[UP])) {

                    // prevent connecting very large piece
                    if (!(c.next[DOWN] && c.next[DOWN].connect[RIGHT] && c.next[DOWN].next[RIGHT] && c.next[DOWN].next[RIGHT].connect[RIGHT])) {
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
                    (!c.next[RIGHT] || !c.next[RIGHT].connect[DOWN])) {

                    // prevent connecting very large piece
                    if (!(c.next[UP] && c.next[UP].connect[RIGHT] && c.next[UP].next[RIGHT] && c.next[UP].next[RIGHT].connect[RIGHT])) {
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
    if (!isDesirable()) return null;
    setUpScaleCoords();
    joinWalls();
    if (!createTunnels()) return null;
    return getTiles();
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
    // subcols-1).
    var y,x;
    for (c=cells[cellColsOf()-1]; c; c = c.next[DOWN]) {
        if (c.topTunnel) {
            y = c.final_y+1;
            setTile(subcols-1, y,'.');
            setTile(subcols-2, y,'.');
        }
    }

    // fill in walls
    for (y=0; y<subrows; y++) {
        for (x=0; x<subcols; x++) {
            // any blank tile that shares a vertex with a path tile should be a wall tile
            if (getTile(x,y) != '.' && (getTile(x-1,y) == '.' || getTile(x,y-1) == '.' || getTile(x+1,y) == '.' || getTile(x,y+1) == '.' ||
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
    // door is placed so the house region can be protected; frame tiles are
    // left alone.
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
    var r3NearMouth = function(tx, ty) {
        // frame row/col
        return ty === 0 || ty === subrows - 1 || tx === 0 || tx === fullcols - 1;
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
    // also checked. Flood-fill the player floor from the PP pair; any floor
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
    // Seed the reachability flood from the player start pair rather than
    // "the first floor tile found scanning top-down": a border pocket picked
    // first would let the flood cover only the pocket and seal the rest.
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
                    tiles[y * fullcols + x] = '|';
                    tiles[y * fullcols + (fullcols - 1 - x)] = '|';
                }
            }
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

// ---- R10 enforcement: break turnless runs exceeding the cap ----
    // Runs after all carving/fill/orphan passes on the 2D grid.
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

    // ---- Dead-end + pillar repair ----
    // Repair dead-end floor stubs and pillars (interior '#' with no 2x2
    // all-wall block), iteratively:
    // - dead ends: re-route first -- carve a straight <=2-deep wall gap
    //   linking it back into the main maze, committed only when nothing
    //   strands and the 4-way count does not rise; otherwise wall the tile
    //   if a 2x2 all-wall block forms, the wall strands nothing, and the
    //   4-way count does not rise; else bridge it to floor, else leave it
    //   (gate redraws);
    // - pillars: complete a 2x2 by walling the floor cells of the smallest
    //   candidate block containing the pillar (<=2 cells), committing the
    //   first block that strands nothing.
    // Guards: every walling commit must keep all walkable floor reachable
    // from the player start (flood check, R9 semantics). Anything
    // unrepairable is left for the gate to redraw.
    // Runs after PP placement; walkable/bounds semantics match hasDeadEnds
    // and hasPillars so the gate sees clean grids.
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
                out[y] = out[y].slice(0, x) + (bch === 'o' ? 'o' : '.') + out[y].slice(x + 1);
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
                                if (rpWalk(bt)) floors++;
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
    // include 'P'); the gate rejects runs over R10_CAP
    // (ceil(min(subrows, fullcols) / 3); 10 only at 31x28).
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
    // carved column strands nothing, the 4-way count does not rise, the
    // pillar count and the
    // count of unfixable pillars do not rise, no diagonal wall touch
    // appears, and no turnless run crosses R10_CAP. A carve cannot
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
            if (!rpConnected() || rpFourWays() > fb ||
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
                if (rpHas2x2(ry, rx) && rpConnected() && rpFourWays() <= fb && rpDiagTouch() <= rd0 && rpWide2x2() <= fw0) { rpChanged = true; }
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
                                if (rpWalk(bt)) floors.push([y1 + byy, x1 + bxx]);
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
                    for (var bi = 0; bi < cand.length; bi++) {
                        cchars.push(out[cand[bi][0]][cand[bi][1]]);
                        out[cand[bi][0]] = out[cand[bi][0]].slice(0, cand[bi][1]) + '#' + out[cand[bi][0]].slice(cand[bi][1] + 1);
                    }
                    if (rpConnected() && rpDiagTouch() <= dp0 && rpWide2x2() <= pw0) { rpChanged = true; break; }
                    for (var ri = 0; ri < cand.length; ri++) { // revert, try next block
                        out[cand[ri][0]] = out[cand[ri][0]].slice(0, cand[ri][1]) + cchars[ri] + out[cand[ri][0]].slice(cand[ri][1] + 1);
                    }
                }
            }
        }
        if (!rpChanged) break;
    }


    // House block located by the checker's full fragment compare (findHouse).
    // Retained for the house-ring erase below and the pillar revert guard
    // (eInHouse).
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

    // House-ring erase: repair carves can turn ring walls into '.'; erase '.'
    // (never 'o') in the house-adjacent ring deterministically,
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
    // not in the house, and the revert keeps all floor reachable from PP
    // and creates no dead end. This also splits oversized
    // wallgroups. Runs after the house-ring erase.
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
                if (eInHouse(py, px)) continue;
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
// WALLGROUP_BUDGET, the internal defect metrics exceed DEFECT_DEAD_MAX /
// DEFECT_R3_MAX, or gatePass rejects the map, up to 2000 attempts.
var generateMap = function() {
    validateSize();
    var lastOut = null;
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
            gatePass(lastOut)) return lastOut;
    }
    throw new Error('mapgen: no map passed gate after 2000 attempts');
};

// Full end checks mirroring rules-check.js active gates R1-R6, R8-R12 on the
// output grid (no checker import). R5 is vacuous here: generated grids carry
// no fruit_spawns notes, so no spawn can violate the door centerline.
// Suspended R7/R13/R14 stay stats-only in the checker and are not gated here.
var gatePass = function(grid) {
    if (!grid || !grid[0]) return false;
    var H = grid.length, W = grid[0].length;
    if (H === 0 || W === 0) return false;
    var isWalkP = function(t) { return t === '.' || t === 'o' || t === ' ' || t === 'P'; };
    var isWall = function(t) { return t === '#'; };
    // R1 rectangular
    for (var r1 = 0; r1 < H; r1++) if (grid[r1].length !== W) return false;
    // R2 corners wall
    if (!isWall(grid[0][0]) || !isWall(grid[0][W - 1]) ||
        !isWall(grid[H - 1][0]) || !isWall(grid[H - 1][W - 1])) return false;
    // Ghost house fragment (10x7), same as rules-check.js.
    var HOUSE = [
        "          ",
        " ###DD### ",
        " #HHHHHH# ",
        " #HHHHHH# ",
        " #HHHHHH# ",
        " ######## ",
        "          ",
    ];
    var HW = HOUSE[0].length, HH = HOUSE.length;
    var houseAt = function(y, x) {
        if (y < 0 || x < 0 || y + HH > H || x + HW > W) return false;
        for (var dy = 0; dy < HH; dy++)
            for (var dx = 0; dx < HW; dx++)
                if (grid[y + dy][x + dx] !== HOUSE[dy][dx]) return false;
        return true;
    };
    var hp = null;
    for (var hy = 0; hy <= H - HH && !hp; hy++)
        for (var hx = 0; hx <= W - HW; hx++)
            if (houseAt(hy, hx)) hp = { x: hx, y: hy };
    // R4 house verbatim, exactly once, not on edge tiles
    if (!hp) return false;
    if (hp.x <= 0 || hp.y <= 0 || hp.x + HW >= W || hp.y + HH >= H) return false;
    var houseCount = 0;
    for (var cy = 0; cy <= H - HH; cy++)
        for (var cx = 0; cx <= W - HW; cx++)
            if (houseAt(cy, cx)) houseCount++;
    if (houseCount !== 1) return false;
    var inHouse = function(y, x) {
        return y >= hp.y && y < hp.y + HH && x >= hp.x && x < hp.x + HW;
    };
    // R3 interior wall tiles (not border, not house) in a 2x2 all-wall block
    for (var y3 = 1; y3 < H - 1; y3++) {
        for (var x3 = 1; x3 < W - 1; x3++) {
            if (!isWall(grid[y3][x3]) || inHouse(y3, x3)) continue;
            var in2x2 = false;
            var offs3 = [[0, 0], [0, -1], [-1, 0], [-1, -1]];
            for (var o3 = 0; o3 < 4 && !in2x2; o3++) {
                var y0 = y3 + offs3[o3][0], x0 = x3 + offs3[o3][1];
                if (y0 < 0 || x0 < 0 || y0 + 1 >= H || x0 + 1 >= W) continue;
                if (isWall(grid[y0][x0]) && isWall(grid[y0][x0 + 1]) &&
                    isWall(grid[y0 + 1][x0]) && isWall(grid[y0 + 1][x0 + 1])) in2x2 = true;
            }
            if (!in2x2) return false;
        }
    }
    // R6 no diagonal wall touches (both orthogonal connectors walkable)
    for (var y6 = 1; y6 < H - 1; y6++) {
        for (var x6 = 1; x6 < W - 1; x6++) {
            if (!isWall(grid[y6][x6])) continue;
            var diags6 = [[1, 1], [1, -1], [-1, 1], [-1, -1]];
            for (var d6 = 0; d6 < 4; d6++) {
                var ny = y6 + diags6[d6][0], nx = x6 + diags6[d6][1];
                if (ny < 0 || ny >= H || nx < 0 || nx >= W || !isWall(grid[ny][nx])) continue;
                if (isWalkP(grid[y6][nx]) && isWalkP(grid[ny][x6])) return false;
            }
        }
    }
    // Border gaps, shared by R11 and R8 mouth exemptions.
    var topOpen = [], botOpen = [], sideRows = [];
    for (var c = 0; c < W; c++) {
        if (grid[0][c] !== '#') topOpen.push(c);
        if (grid[H - 1][c] !== '#') botOpen.push(c);
    }
    for (var r = 0; r < H; r++) {
        var L = grid[r][0] !== '#', Rr = grid[r][W - 1] !== '#';
        if (L || Rr) sideRows.push({ r: r, L: L, R: Rr });
    }
    // R11 border ring: non-wall ring tiles need a paired gap on the opposite side
    var topSet = {}, botSet = {}, lSet = {}, rSet = {};
    for (var ti = 0; ti < topOpen.length; ti++) topSet[topOpen[ti]] = true;
    for (var bi = 0; bi < botOpen.length; bi++) botSet[botOpen[bi]] = true;
    for (var si = 0; si < sideRows.length; si++) {
        if (sideRows[si].L) lSet[sideRows[si].r] = true;
        if (sideRows[si].R) rSet[sideRows[si].r] = true;
    }
    for (var c11 = 0; c11 < W; c11++) {
        if (grid[0][c11] !== '#' && !botSet[c11]) return false;
        if (grid[H - 1][c11] !== '#' && !topSet[c11]) return false;
    }
    for (var r11 = 0; r11 < H; r11++) {
        if (grid[r11][0] !== '#' && !rSet[r11]) return false;
        if (grid[r11][W - 1] !== '#' && !lSet[r11]) return false;
    }
    // R8 no dead-end pockets in interior (tunnel mouths exempt)
    var exempt = {};
    for (var te = 0; te < topOpen.length; te++) {
        exempt['0,' + topOpen[te]] = true; exempt['1,' + topOpen[te]] = true;
    }
    for (var be = 0; be < botOpen.length; be++) {
        exempt[(H - 1) + ',' + botOpen[be]] = true; exempt[(H - 2) + ',' + botOpen[be]] = true;
    }
    for (var se = 0; se < sideRows.length; se++) {
        exempt[sideRows[se].r + ',0'] = true; exempt[sideRows[se].r + ',1'] = true;
        exempt[sideRows[se].r + ',' + (W - 1)] = true; exempt[sideRows[se].r + ',' + (W - 2)] = true;
    }
    for (var y8 = 1; y8 < H - 1; y8++) {
        for (var x8 = 1; x8 < W - 1; x8++) {
            if (!isWalkP(grid[y8][x8]) || exempt[y8 + ',' + x8]) continue;
            var n = 0;
            var dirs8 = [[1, 0], [-1, 0], [0, 1], [0, -1]];
            for (var d8 = 0; d8 < 4; d8++) {
                var ny8 = y8 + dirs8[d8][0], nx8 = x8 + dirs8[d8][1];
                if (ny8 < 0 || ny8 >= H || nx8 < 0 || nx8 >= W || !isWalkP(grid[ny8][nx8])) continue;
                n++;
            }
            if (n <= 1) return false;
        }
    }
    // R9 connectivity: all player floor reachable from PP; house H from DD.
    // Exactly two 'P' tiles, forming the adjacent PP pair used as the seed.
    var pCount = 0;
    for (var yP = 0; yP < H; yP++)
        for (var xP = 0; xP < W; xP++)
            if (grid[yP][xP] === 'P') pCount++;
    if (pCount !== 2) return false;
    var ppRow = -1, ppCol = -1;
    for (var y9 = 0; y9 < H; y9++) {
        var idx = grid[y9].indexOf('PP');
        if (idx !== -1) { ppRow = y9; ppCol = idx; break; }
    }
    if (ppRow < 0 || grid[ppRow][ppCol] !== 'P' || grid[ppRow][ppCol + 1] !== 'P') return false;
    var seen = {};
    var stack = [[ppRow, ppCol], [ppRow, ppCol + 1]];
    seen[ppRow * W + ppCol] = true; seen[ppRow * W + ppCol + 1] = true;
    while (stack.length) {
        var p = stack.pop();
        var dirs9 = [[1, 0], [-1, 0], [0, 1], [0, -1]];
        for (var d9 = 0; d9 < 4; d9++) {
            var ny9 = p[0] + dirs9[d9][0], nx9 = p[1] + dirs9[d9][1];
            if (ny9 < 0 || ny9 >= H || nx9 < 0 || nx9 >= W || seen[ny9 * W + nx9]) continue;
            if (!isWalkP(grid[ny9][nx9])) continue;
            seen[ny9 * W + nx9] = true; stack.push([ny9, nx9]);
        }
    }
    for (var y9b = 0; y9b < H; y9b++)
        for (var x9b = 0; x9b < W; x9b++)
            if (isWalkP(grid[y9b][x9b]) && !seen[y9b * W + x9b]) return false;
    var hSeen = {}, hStack = [];
    for (var dy9 = 0; dy9 < HH; dy9++)
        for (var dx9 = 0; dx9 < HW; dx9++)
            if (grid[hp.y + dy9][hp.x + dx9] === 'D') {
                hSeen[(hp.y + dy9) * W + hp.x + dx9] = true;
                hStack.push([hp.y + dy9, hp.x + dx9]);
            }
    while (hStack.length) {
        var hp2 = hStack.pop();
        var dirs9b = [[1, 0], [-1, 0], [0, 1], [0, -1]];
        for (var d9b = 0; d9b < 4; d9b++) {
            var nyh = hp2[0] + dirs9b[d9b][0], nxh = hp2[1] + dirs9b[d9b][1];
            if (nyh < 0 || nyh >= H || nxh < 0 || nxh >= W || hSeen[nyh * W + nxh]) continue;
            if (grid[nyh][nxh] !== 'H') continue;
            hSeen[nyh * W + nxh] = true; hStack.push([nyh, nxh]);
        }
    }
    for (var dy9b = 0; dy9b < HH; dy9b++)
        for (var dx9b = 0; dx9b < HW; dx9b++)
            if (grid[hp.y + dy9b][hp.x + dx9b] === 'H' && !hSeen[(hp.y + dy9b) * W + hp.x + dx9b]) return false;
    // R10 no turnless run above ceil(min(H, W) / 3)
    var floorSet = {};
    for (var y10 = 0; y10 < H; y10++)
        for (var x10 = 0; x10 < W; x10++) {
            var t10 = grid[y10][x10];
            if (t10 === '.' || t10 === 'o' || t10 === ' ' || t10 === 'P') floorSet[y10 * W + x10] = true;
        }
    var hasFloor = function(y, x) {
        return y >= 0 && y < H && x >= 0 && x < W && !!floorSet[y * W + x];
    };
    var best = 0;
    for (var rh = 0; rh < H; rh++) {
        var c = 0;
        while (c < W) {
            if (hasFloor(rh, c)) {
                var s = c;
                while (c < W && hasFloor(rh, c)) c++;
                var cur = 0;
                for (var cc = s; cc < c; cc++) {
                    if (!hasFloor(rh - 1, cc) && !hasFloor(rh + 1, cc)) {
                        cur++; if (cur > best) best = cur;
                    } else cur = 0;
                }
            } else c++;
        }
    }
    for (var cv = 0; cv < W; cv++) {
        var r = 0;
        while (r < H) {
            if (hasFloor(r, cv)) {
                var sv = r;
                while (r < H && hasFloor(r, cv)) r++;
                var cur2 = 0;
                for (var rr = sv; rr < r; rr++) {
                    if (!hasFloor(rr, cv - 1) && !hasFloor(rr, cv + 1)) {
                        cur2++; if (cur2 > best) best = cur2;
                    } else cur2 = 0;
                }
            } else r++;
        }
    }
    if (best > Math.ceil(Math.min(H, W) / 3)) return false;
    // R12 1-wide paths: no 2x2 fully-open block outside the house block
    for (var y12 = 0; y12 < H - 1; y12++) {
        for (var x12 = 0; x12 < W - 1; x12++) {
            if (!isWalkP(grid[y12][x12]) || !isWalkP(grid[y12][x12 + 1]) ||
                !isWalkP(grid[y12 + 1][x12]) || !isWalkP(grid[y12 + 1][x12 + 1])) continue;
            if (inHouse(y12, x12) || inHouse(y12, x12 + 1) ||
                inHouse(y12 + 1, x12) || inHouse(y12 + 1, x12 + 1)) continue;
            return false;
        }
    }
    return true;
};
