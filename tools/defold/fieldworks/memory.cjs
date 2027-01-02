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
// Only the comparison workflow opts into the render acknowledgement protocol.
const recovery = process.argv.includes('--resources');
if (recovery) {
  insert('ground.lua', '{t.atlas, t.tex, 3}', '{t.atlas, t.tex, 3, t.w and t.h and t.w*t.h*4}');
  insert(
    'ground.lua',
    'local function ask(q)',
    `local surface_generation = 0
function M.recover_surface()
    surface_generation = surface_generation + 1
    if not tiles then return end
    -- Keep the visible map, impact history, camera and simulation. Ask the
    -- existing painter for replacements, even when tile keys are identical.
    asked, sent, redo, roof_asked = {}, {}, {}, {}
    for _, t in pairs(tiles) do t.stale = true end
    for _, r in pairs(roofs) do r.ver = -1 end
    overview.pending, overview.dirty = {}, true
    overview.gen = (overview.gen or 0) + 1
end
local function ask(q)
    if q.layer or q.roof then q.surface = surface_generation end`
  );
  const check = '    if not q or q.battle ~= battle_gen then return end';
  insert(
    'ground.lua',
    check,
    check + '\n    if q.surface and q.surface ~= surface_generation then return end'
  );
  insert(
    'fx/braid.render_script',
    'function on_message(self, message_id, message)',
    `function on_message(self, message_id, message)
    if message_id == hash("braid_redraw") then self.redraw = message.token end`
  );
  insert(
    'fx/braid.render_script',
    '    render.draw(self.text)',
    `    render.draw(self.text)
    if self.redraw and not fx.lost and w > 0 and h > 0 then
        msg.post("main:/view#view", "braid_redrawn", {token=self.redraw})
        self.redraw = nil
    end`
  );
}
insert(
  'ground.lua',
  'return M\n',
  `function M.memory()
    local count, payload = 0, 0
    if tiles then for _, t in pairs(tiles) do
        count, payload = count + 1, payload + t.w * t.h * 4
    end end
    local depth, pending = 0, 0
    for _ in pairs(asked or {}) do depth = depth + 1 end
    for _, d in ipairs(doomed) do
        if d[2] then
            if not d[4] then pending = -1; break end
            pending = pending + d[4]
        end
    end
    return count, DIAG.keep or (mobile and 64 or 112), payload, pending, depth
end
return M
`
);
insert(
  'view.script',
  '    perf.init(s.flag("perf", false))',
  `    perf.init(s.flag("perf", false))
    self.memoryAt = html5 and s.option("mem")=="1" and s.option("graphicsStats")~="0" and 0 or nil`
);
insert(
  'view.script',
  'function update(self, dt)',
  `function update(self, dt)
${
  recovery
    ? `    if self.memoryAt then
        local token = tonumber(html5.run("window.braidMemoryPoll ? window.braidMemoryPoll() : 0")) or 0
        if token < 0 then return end
        if token > 0 and token ~= self.redraw then
            self.redraw = token
            if html5.run("window.braidMemoryRecovering() ? 1 : 0") == "1" then ground.recover_surface() end
            msg.post("@render:", "braid_redraw", {token=token})
        end
    end`
    : ''
}
    if self.memoryAt and socket.gettime() >= self.memoryAt then
        self.memoryAt = socket.gettime()+1
        local bytes, budget = actors.memory()
        local count, limit, tileBytes, pending, depth = ground.memory()
        html5.run(("window.braidMemory && window.braidMemory(%d,%d,%d,%d,%d,%d,%d,%d,%d);void 0"):format(
            bytes,budget,count,limit,math.floor(collectgarbage("count")),actors.payload(),tileBytes,pending,depth))
    end`
);
const script = fs.readFileSync(path.join(__dirname, 'memory.js'), 'utf8');
insert(
  'page.html',
  '<script src="dmloader.js">',
  '<script>\n' + script + '\n</script>\n<script src="dmloader.js">'
);
