-- Run against the installed comparison project, with no engine or GPU.
local root = arg[1]
local function read(name)
    local f = assert(io.open(root .. "/" .. name))
    local s = f:read("*a")
    f:close()
    assert(loadstring(s, name))
    return s
end
read("view.script")
read("fx/braid.render_script")
package.loaded.perf = {}
local releases = 0
resource = {release = function() releases = releases + 1 end}
local code, n = read("ground.lua"):gsub("return M%s*$", [[
    M.test = function()
        M.reset(500, 1)
        local stale = {battle = battle_gen, layer="over", overview=true, surface=surface_generation}
        tiles.a = {tex="tile", w=8, h=16}
        asked.b = 1
        local count, _, payload, deferred, depth = M.memory()
        assert(count==1 and payload==512 and deferred==0 and depth==1)
        M.recover_surface()
        overview.pending.over=true
        arrived({q=stale})
        assert(overview.pending.over and tiles.a.stale and not next(asked))
        M.reset(500, 1)
        assert(select(4,M.memory())==512)
        release_doomed()
        release_doomed()
        assert(select(4,M.memory())==512)
        release_doomed()
        assert(select(4,M.memory())==0)
    end
    return M
]])
assert(n==1)
local ground=assert(loadstring(code))()
for i=1,100 do ground.test() end
assert(releases == 100)
ground.retire_texture("unknown")
assert(select(4,ground.memory())==-1)
print("Installed terrain generation, pending bytes, 100 map resets and delayed releases passed")
