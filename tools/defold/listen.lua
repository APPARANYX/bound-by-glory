-- The Lab's battle sound in the game. audio.js (in the bundle, on sound.js's host) decides every clip: what,
-- how loud, where in the stereo field, how fast and when. This plays them. The clips stream from the site
-- the Lab plays them from (its manifest.json, each clip's Ogg Opus twin of the .mp3 it names), as the Lab
-- does: none are in the repo or the build. Web Audio's per-clip low-pass and the master limiter have no
-- Defold counterpart, so they are left out.
local M = {}

-- The site's clips (lab.js's audio.js defaultBase: the deployed site's Assets/audio/).
M.BASE = "https://test.ivandpopov.com/bound-by-glory/Assets/audio/"
local POOL, FETCHING = 48, 8 -- audio.js MAX_ACTIVE; clips downloaded at once

local manifest_state = nil -- nil, "asking", "ready" or "failed"
local manifest_json, manifest_given = nil, false
local clips = {} -- "audio/<path>.mp3" -> {res = sound resource} | "asking" | "bad"
local queue, fetching = {}, 0
local loaded, ended = {}, {}
local voices, free = {}, {}
local factory_url
local made = 0

function M.init(url) factory_url = url end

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

local function pump()
    while fetching < FETCHING and #queue > 0 do
        local name = table.remove(queue, 1)
        fetching = fetching + 1
        -- audio.js names the .mp3; the site keeps an Ogg Opus twin of every clip (manifest opusTwins).
        local url = M.BASE .. name:gsub("^audio/", ""):gsub("%.mp3$", ".ogg")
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

-- What audio.js started this tick: [id, clip, gain, pan, rate, delay s, low-pass Hz].
local function play(list)
    for _, p in ipairs(list or {}) do
        local c = clips[p[2]]
        local v = type(c) == "table" and voice()
        if v then
            go.set(v.url, "sound", c.res)
            local done = p[1]
            sound.play(v.url, {delay = p[6], gain = math.min(1, p[3]), pan = p[4], speed = p[5]}, function()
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
    local i = {on = on, at = socket.gettime(), x = x, z = z, alt = alt}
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
    for _, v in ipairs(voices) do sound.stop(v.url) end
end

return M
