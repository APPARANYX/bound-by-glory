-- The Lab's battle sound in the game. audio.js (in the bundle, on sound.js's host) decides every clip: what,
-- how loud, where in the stereo field, how fast and when. This plays them. The clips stream from the site
-- the Lab plays them from (its manifest.json, each clip's Ogg Opus twin of the .mp3 it names), as the Lab
-- does: none are in the repo or the build. Defold's mixer has neither Web Audio's per-clip low-pass nor its
-- limiter: in a browser the clips play on the page's own Web Audio, which has both (page-sound.js;
-- ?soundFilter=0, ?soundLimit=0); a native build plays them without.
local s = require "state"
local M = {}

-- The site's clips (lab.js's audio.js defaultBase: the deployed site's Assets/audio/).
M.BASE = "https://test.ivandpopov.com/bound-by-glory/Assets/audio/"
-- The soldier foley's clips (audio.js footsteps and foley; sound.js names them local/<clip>) until the site has
-- them: beside the game's own page in the site's builds of it (braid-defold-web.yml, foley-audio/); a native build
-- takes them from the main build's folder (braid.foleyAudio=URL: from elsewhere, for checks).
M.LOCAL = "https://test.ivandpopov.com/bound-by-glory/defold/experiment-braid-solid-world/foley-audio/"
local POOL, FETCHING = 48, 8 -- audio.js MAX_ACTIVE; clips downloaded at once

local manifest_state = nil -- nil, "asking", "ready" or "failed"
local manifest_json, manifest_given = nil, false
local clips = {} -- "audio/<path>.mp3" -> {res = sound resource} | "asking" | "bad"
local queue, fetching = {}, 0
local loaded, ended = {}, {}
local voices, free = {}, {}
local factory_url
local made = 0

local page = false -- the page's Web Audio plays (page-sound.js)
local foley = true -- ?foley=0 (braid.foley=0): no footsteps, cloth or gear (audio.js)
local falloff = "" -- ?foleyFalloff=linear: the first foley falloff (audio.js foleyLevel)

local function address(name)
    local rel = name:gsub("^audio/", "")
    local here = rel:match("^local/(.+)")
    return here and M.LOCAL .. here or M.BASE .. rel
end

function M.init(url)
    factory_url = url
    foley = s.flag("foley", true)
    falloff = s.option("foleyFalloff")
    local there = s.option("foleyAudio")
    if html5 then M.LOCAL = html5.run("new URL('foley-audio/', location.href).href")
    elseif there ~= "" then M.LOCAL = there end
    local filter, limit = s.flag("soundFilter", true), s.flag("soundLimit", true)
    if html5 and (filter or limit) then
        local player = sys.load_resource("/data/page-sound.js")
        page = player ~= nil and html5.run(("(%s)(%s,%s)"):format(player:gsub("[;%s]+$", ""), tostring(filter),
            tostring(limit))) == "ready"
    end
end

local function ask_manifest()
    manifest_state = "asking"
    http.request(M.BASE .. "manifest.json", "GET", function(_, _, r)
        if (r.status == 200 or r.status == 304) and r.response and r.response ~= "" then
            manifest_state, manifest_json = "ready", r.response
        else
            print("BRAID sound: no manifest (" .. tostring(r.status) .. ")")
            manifest_state = "failed"
        end
    end)
end

-- What the page's player fetched and finished since.
local function page_events()
    local e = json.decode(html5.run("window.__braidSound.events()"))
    for _, l in ipairs(e.loaded) do
        clips[l[1]] = l[2] and "page" or "bad"
        loaded[#loaded + 1] = l
        fetching = fetching - 1
    end
    for _, id in ipairs(e.ended) do ended[#ended + 1] = id end
end

local function pump()
    while page and fetching < FETCHING and #queue > 0 do
        local name = table.remove(queue, 1)
        fetching = fetching + 1
        html5.run(("window.__braidSound.load(%s,%s);void 0"):format(json.encode(name),
            json.encode(address(name))))
    end
    while fetching < FETCHING and #queue > 0 do
        local name = table.remove(queue, 1)
        fetching = fetching + 1
        -- audio.js names the .mp3; the site keeps an Ogg Opus twin of every clip (manifest opusTwins).
        local url = address(name):gsub("%.mp3$", ".ogg")
        http.request(url, "GET", function(_, _, r)
            fetching = fetching - 1
            local ok = false
            -- 304: the engine's http cache hands back its copy.
            if (r.status == 200 or r.status == 304) and r.response and #r.response > 0 then
                made = made + 1
                local good, res = pcall(resource.create_sound_data, "/braid/snd/" .. made .. ".opusc",
                    {data = r.response, filesize = #r.response, partial = false})
                if good then clips[name] = {res = res}; ok = true
                else print("BRAID sound: " .. tostring(res)) end
            end
            if not ok then clips[name] = "bad" end
            loaded[#loaded + 1] = {name, ok}
            pump()
        end)
    end
end

local function voice()
    local v = table.remove(free)
    if v then return v end
    if #voices >= POOL then return nil end
    local id = factory.create(factory_url)
    v = {url = msg.url(nil, id, "sound")}
    voices[#voices + 1] = v
    return v
end

-- What audio.js started this tick: [id, clip, gain, pan, rate, delay s, low-pass Hz] and, for a take with a lead-in,
-- the seconds skipped.
local function play(list)
    if page then
        if list and #list > 0 then html5.run("window.__braidSound.play(" .. json.encode(list) .. ");void 0") end
        return
    end
    for _, p in ipairs(list or {}) do
        local c = clips[p[2]]
        local v = type(c) == "table" and voice()
        if v then
            go.set(v.url, "sound", c.res)
            local done = p[1]
            sound.play(v.url, {delay = p[6], gain = math.min(1, p[3]), pan = p[4], speed = p[5],
                start_time = p[8] or 0}, function()
                free[#free + 1] = v
                ended[#ended + 1] = done
            end)
        else
            ended[#ended + 1] = p[1] -- not played: audio.js frees its place at once
        end
    end
end

-- The bundle's input this tick (battle.js hear): the listener, the clock, and what came in since.
function M.input(on, x, z, alt)
    if on and manifest_state == nil then ask_manifest() end
    if page and manifest_given then page_events() end
    local i = {on = on, at = socket.gettime(), x = x, z = z, alt = alt, foley = foley, foleyFalloff = falloff}
    if manifest_json and not manifest_given then
        i.manifest = manifest_json
        manifest_given = true
    end
    if #loaded > 0 then i.loaded, loaded = loaded, {} end
    if #ended > 0 then i.ended, ended = ended, {} end
    return i
end

-- The bundle's answer (battle.js hear): clips to fetch, clips to play.
function M.output(out)
    if not out then return end
    for _, name in ipairs(out.need or {}) do
        local c = clips[name]
        if c == nil then
            clips[name] = "asking"
            queue[#queue + 1] = name
        elseif c ~= "asking" then
            loaded[#loaded + 1] = {name, c ~= "bad"} -- fetched for an earlier battle
        end
    end
    pump()
    play(out.play)
    M.status = out.status
end

-- A new battle: the manifest goes to its bundle again (the clips stay fetched, and are handed over as it
-- asks for them).
function M.reset()
    manifest_given = false
    loaded, ended = {}, {}
    if page then html5.run("window.__braidSound.stop();void 0") end
    for _, v in ipairs(voices) do sound.stop(v.url) end
end

return M
