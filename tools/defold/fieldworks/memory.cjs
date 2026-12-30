// Instrument only the generated test export. Keep regular builds and PERF logs unchanged.
const fs = require('node:fs'),
  path = require('node:path'),
  assert = require('node:assert/strict');
function insert(file, anchor, after) {
  const name = path.join(process.argv[2], file),
    text = fs.readFileSync(name, 'utf8');
  assert.equal(text.split(anchor).length, 2, file);
  fs.writeFileSync(
    name,
    text.replace(anchor, () => after)
  );
}
insert(
  'actors.lua',
  'return M\n',
  `function M.memory() return bytes, budget end
function M.payload()
    local n = 0
    for _, c in pairs(cache) do n = n + c.payload end
    return n
end
return M
`
);
insert(
  'ground.lua',
  'return M\n',
  `function M.memory()
    local count, payload = 0, 0
    if tiles then for _, t in pairs(tiles) do
        count, payload = count + 1, payload + t.w * t.h * 4
    end end
    return count, DIAG.keep or (mobile and 64 or 112), payload
end
return M
`
);
insert(
  'view.script',
  '    perf.init(s.flag("perf", false))',
  `    perf.init(s.flag("perf", false))
    self.memoryAt = html5 and s.option("mem")=="1" and 0 or nil`
);
insert(
  'view.script',
  'function update(self, dt)',
  `function update(self, dt)
    if self.memoryAt and socket.gettime() >= self.memoryAt then
        self.memoryAt = socket.gettime()+1
        local bytes, budget = actors.memory()
        local count, limit, tileBytes = ground.memory()
        html5.run(("window.braidMemory && window.braidMemory(%d,%d,%d,%d,%d,%d,%d);void 0"):format(
            bytes,budget,count,limit,math.floor(collectgarbage("count")),actors.payload(),tileBytes))
    end`
);
const script = fs.readFileSync(path.join(__dirname, 'memory.js'), 'utf8');
insert(
  'page.html',
  '<script src="dmloader.js">',
  '<script>\n' + script + '\n</script>\n<script src="dmloader.js">'
);
