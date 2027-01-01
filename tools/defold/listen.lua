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
-- The tanks' clips (tank_sound.lua): beside the game's own page in the site's builds of it (braid-defold-web.yml);
-- a native build takes them from the site (braid.tankAudio=URL: from elsewhere, for checks).
M.TANKS = "https://test.ivandpopov.com/bound-by-glory/defold/experiment-braid-solid-world/tank-audio/"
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
local factory_url, loop_url
local looping, tank_id = {}, 0 -- the tanks' loops by key (natively); their one-shots count down from 0
local made = 0

local air_base
local page = false -- the page's Web Audio plays (page-sound.js)
local hand_enabled, hand_active = false, false
local foley = true -- ?foley=0 (braid.foley=0): no footsteps, cloth or gear (audio.js)
local falloff = "" -- ?foleyFalloff=linear: the first foley falloff (audio.js foleyLevel)

local function address(name)
    local tank = name:match("^tank/(.+)")
    if tank then return M.TANKS .. tank end
    local rel = name:gsub("^audio/", "")
    if air_base and rel:match("^aircraft/") then return air_base .. rel end
    local here = rel:match("^local/(.+)")
    return here and M.LOCAL .. here or M.BASE .. rel
end

function M.init(url, loops)
    factory_url, loop_url = url, loops
    foley = s.flag("foley", true)
    hand_enabled = s.flag("handSound", true)
    falloff = s.option("foleyFalloff")
    local tanks, there = s.option("tankAudio"), s.option("foleyAudio")
    if html5 then
        air_base = html5.run("new URL('air-audio/', location.href).href")
        M.TANKS = html5.run("new URL('tank-audio/', location.href).href")
        M.LOCAL = html5.run("new URL('foley-audio/', location.href).href")
    else
        if tanks ~= "" then M.TANKS = tanks end
        if there ~= "" then M.LOCAL = there end
    end
    local filter, limit = s.flag("soundFilter", true), s.flag("soundLimit", true)
    if html5 and (filter or limit) then
        local player = sys.load_resource("/data/page-sound.js")
        page = player ~= nil and html5.run(("(%s)(%s,%s)"):format(player:gsub("[;%s]+$", ""), tostring(filter),
            tostring(limit))) == "ready"
    end
end

local retry_at, retry_delay = 0, 2
local function retry_manifest()
    manifest_state, manifest_json, manifest_given = "failed", nil, false
    retry_at = socket.gettime() + retry_delay
    retry_delay = math.min(60, retry_delay * 2)
end

local function ask_manifest()
    manifest_state = "asking"
    http.request(M.BASE .. "manifest.json", "GET", function(_, _, r)
        if (r.status == 200 or r.status == 304) and r.response and r.response ~= "" then
            manifest_state, manifest_json = "ready", r.response
        else
            print("BRAID sound: no manifest (" .. tostring(r.status) .. ")")
            retry_manifest()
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
            local function finish(cancelled)
                if v.finish ~= finish then return end -- stale callback after a stop or reuse
                v.finish, v.play_id = nil, nil
                free[#free + 1] = v
                if not cancelled then ended[#ended + 1] = done end
            end
            v.finish, v.play_id = finish, done
            sound.play(v.url, {delay = p[6], gain = math.min(1, p[3]), pan = p[4], speed = p[5],
                start_time = p[8] or 0}, function() finish(false) end)
        else
            ended[#ended + 1] = p[1] -- not played: audio.js frees its place at once
        end
    end
end

-- The bundle's input this tick (battle.js hear): the listener, the clock, and what came in since.
function M.input(on, x, z, alt)
    if on and (not manifest_state or (manifest_state == "failed" and socket.gettime() >= retry_at)) then
        ask_manifest()
    end
    if page and manifest_given then page_events() end
    local i = {on = on, at = socket.gettime(), x = x, z = z, alt = alt, foley = foley, foleyFalloff = falloff}
    if page and hand_enabled then i.handSound = true end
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
    if out.invalidManifest then retry_manifest() end
    for _, name in ipairs(out.need or {}) do
        local c = clips[name]
        if not page and name:match("^audio/mortar/") then
            -- Synthesized by the page only. Native keeps the normal blast.
            loaded[#loaded + 1] = {name, false}
        elseif c == nil then
            clips[name] = "asking"
            queue[#queue + 1] = name
        elseif c ~= "asking" then
            loaded[#loaded + 1] = {name, c ~= "bad"} -- fetched for an earlier battle
        end
    end
    pump()
    if page and out.hand and s.sound_on and not s.paused and not s.menu then
        hand_active = true
        local rows = #out.hand > 0 and json.encode(out.hand) or "[]"
        html5.run("window.__braidSound.hand(" .. rows .. ");void 0")
    end
    if page and out.tick then
        html5.run(("window.__braidSound.tick(%d,%.4f);void 0"):format(out.tick[1], out.tick[2]))
    end
    if page and out.beach then html5.run("window.__braidSound.beach(" .. out.beach .. ");void 0") end
    play(out.play)
    if out.stop then
        if page then
            html5.run("window.__braidSound.cancel(" .. json.encode(out.stop) .. ");void 0")
        else
            for _, id in ipairs(out.stop) do
                for _, v in ipairs(voices) do
                    if v.play_id == id then
                        v.finish(true)
                        sound.stop(v.url)
                        break
                    end
                end
            end
        end
    end
    M.status = out.status
end

-- The tanks (tank_sound.lua): clips to have ready; then what starts now and what runs on, every time it is asked.
function M.want(names)
    for _, name in ipairs(names) do
        if clips[name] == nil then
            clips[name] = "asking"
            queue[#queue + 1] = name
        end
    end
    pump()
end
function M.tanks(plays, loops)
    if page then page_events() end
    for _, p in ipairs(plays) do
        -- Ids of their own: audio.js, told that one ended, knows none below 0.
        tank_id = tank_id - 1
        table.insert(p, 1, tank_id)
    end
    play(plays)
    if page then
        html5.run("window.__braidSound.loops(" .. (#loops > 0 and json.encode(loops) or "[]") .. ");void 0")
        return
    end
    local on = {}
    for _, l in ipairs(loops) do
        local key, c = l[1], clips[l[2]]
        if type(c) == "table" then
            on[key] = true
            local v = looping[key]
            if not v then
                local id = factory.create(loop_url)
                v = {id = id, url = msg.url(nil, id, "sound")}
                looping[key] = v
                go.set(v.url, "sound", c.res)
                sound.play(v.url)
            end
            go.set(v.url, "gain", math.min(1, l[3]))
            go.set(v.url, "pan", l[4])
            go.set(v.url, "speed", l[5])
        end
    end
    for key, v in pairs(looping) do
        if not on[key] then
            sound.stop(v.url)
            go.delete(v.id)
            looping[key] = nil
        end
    end
end

function M.quiet_hand()
    if not hand_active then return end
    hand_active = false
    html5.run("window.__braidSound.quietHand();void 0")
end

-- A new battle: the manifest goes to its bundle again (the clips stay fetched, and are handed over as it
-- asks for them).
function M.reset()
    hand_active = false
    if manifest_state == "failed" then manifest_state, retry_delay = nil, 2 end
    manifest_given = false
    loaded, ended = {}, {}
    if page then html5.run("window.__braidSound.stop();void 0") end
    for _, v in ipairs(voices) do
        if v.finish then v.finish(true) end
        sound.stop(v.url)
    end
end

return M
