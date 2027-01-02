// Driver: generate a batch of GHOSTLINE maps with mapgen.js
// (parameterized size, mirrored construction, verbatim emergent house,
// wallgroup/defect retry gate). Usage: node gen-batch.js <rows> <cols> <count> [outputFile]
// Loads only mapgen.js. Relative output paths resolve against the cwd,
// consistent with rules-check.js.
const fs = require('fs');
const path = require('path');

const dir = __dirname;

function failArg(msg) {
    console.error('gen-batch: ' + msg);
    process.exit(1);
}
function parseIntArg(name, raw) {
    if (raw === undefined || raw === '') failArg('missing ' + name);
    const n = Number(raw);
    if (!Number.isInteger(n)) failArg(name + ' must be an integer, got ' + JSON.stringify(raw));
    return n;
}
const rowsArg = parseIntArg('rows', process.argv[2]);
const colsArg = parseIntArg('cols', process.argv[3]);
const count = parseIntArg('count', process.argv[4]);
if (count < 1) failArg('count must be >= 1, got ' + count);
if (colsArg % 2 !== 0) failArg('cols must be even, got ' + colsArg);
if (rowsArg < 7 || colsArg < 4) failArg('below minimum (rows>=7, cols>=4), got rows=' + rowsArg + ' cols=' + colsArg);
const outFile = process.argv[5] || 'batch.json';
const outAbs = path.resolve(outFile).replace(/\\/g, '/');

let code = fs.readFileSync(path.join(dir, 'mapgen.js'), 'utf8') + '\n';
code += `
rows = ${rowsArg};
cols = ${colsArg};
validateSize();
const maps = [];
for (let i = 0; i < ${count}; i++) {
  maps.push({ id: i + 1, grid: generateMap(), notes: { fruit_spawns: [] } });
}
fs.writeFileSync('${outAbs}', JSON.stringify(maps, null, 1) + '\\n');
console.log('wrote ' + ${count} + ' GHOSTLINE maps (' + subrowsOf() + 'x' + fullcolsOf() + ' grid, input ' + rows + 'x' + cols + ') to ' + '${outAbs}');
`;
eval(code);
