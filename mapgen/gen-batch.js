// Driver: generate a batch of GHOSTLINE maps with mapgen.js
// (parameterized size, mirrored construction, verbatim emergent house,
// wallgroup/defect retry gate). Usage: node gen-batch.js [rows] [cols] [count] [outputFile]
// Defaults: 12 12 20 batch.json. Loads only mapgen.js.
const fs = require('fs');
const path = require('path');

const dir = __dirname;
const rowsArg = process.argv[2] ? parseInt(process.argv[2], 10) : 12;
const colsArg = process.argv[3] ? parseInt(process.argv[3], 10) : 12;
const count = process.argv[4] ? parseInt(process.argv[4], 10) : 20;
const outFile = process.argv[5] || 'batch.json';
const outAbs = path.resolve(outFile).replace(/\\/g, '/');

let code = fs.readFileSync(path.join(dir, 'mapgen.js'), 'utf8') + '\n';
code += `
rows = ${rowsArg};
cols = ${colsArg};
const maps = [];
for (let i = 0; i < ${count}; i++) {
  maps.push({ id: i + 1, grid: generateMap(), notes: { fruit_spawns: [] } });
}
fs.writeFileSync('${outAbs}', JSON.stringify(maps, null, 1) + '\\n');
console.log('wrote ' + ${count} + ' GHOSTLINE maps (' + rows + 'x' + cols + ') to ' + '${outAbs}');
`;
eval(code);
