local M = {zoom=1, cx=512, cy=512, help=false, paused=false}

-- An off switch: braid.<name> in game.project or the engine's --config, or in a browser ?<name>=0 in the
-- page's address. default when neither gives one.
local query
-- A start option as text: braid.<name>, or in a browser ?<name>= in the page's address (decoded); "" if none.
function M.option(name)
    local v = sys.get_config_string("braid." .. name, "")
    if v == "" and html5 then
        query = query or html5.run("location.search") or ""
        v = (query:match("[?&]" .. name .. "=([^&]*)") or ""):gsub("%+", " "):gsub("%%(%x%x)", function(h)
            return string.char(tonumber(h, 16))
        end)
    end
    return v
end
-- The accepted Lab G7 options are raw query switches, not decoded text:
-- a literal 1 opts in, and any literal off form wins over positive duplicates.
-- Native engine settings still take precedence. Leave ordinary option() users alone.
function M.switch_option(name)
    local v = sys.get_config_string("braid." .. name, "")
    if v ~= "" or not html5 then return v end
    query = query or html5.run("location.search") or ""
    local raw = query .. "&"
    local lower, key = raw:lower(), "[?&]" .. name:lower() .. "="
    if lower:find(key .. "0&") or lower:find(key .. "false&") or lower:find(key .. "off&") then return "0" end
    return raw:find("[?&]" .. name .. "=1&") and "1" or ""
end
function M.flag(name, default)
    local v = M.option(name)
    if v == "" then return default end
    return v ~= "0"
end

-- The Lab's css px: window px each (a browser's page gives the ratio it draws at; ?pixels=, web-page.html).
function M.css_px()
    local set = not html5 and tonumber(M.option("pixels"))
    return set or window.get_display_scale and window.get_display_scale() or 1
end

--[[ The window as the HUD lays it out, in GUI units (the fixed-fit square is 0 .. 1024, a longer window more):
    w, h      its size
    L, R, B, T  its edges, less an iPhone's notch and home bar
    css       css px a unit; u: units a css px (touch controls keep the Lab's css sizes)
    ui        how much larger text is drawn where a unit is small (a phone)
    ?fullWindow=0 (braid.fullWindow=0): the page's 1024 square and the layout of before. ]]
local shown, shown_at
function M.screen()
    local w, h = window.get_size()
    local now = socket.gettime()
    if shown and shown.pw == w and shown.ph == h and now - shown_at < 1 then return shown end
    shown_at = now
    local fz = math.min(w, h) / 1024
    local a = {pw = w, ph = h, w = w / fz, h = h / fz, full = M.flag("fullWindow", true)}
    a.css = fz / M.css_px()
    if not a.full then
        a.L, a.R, a.B, a.T, a.u, a.ui = 0, 1024, 0, 1024, 1, 1
    else
        -- The page's safe areas (top, right, bottom, left in css px); natively braid.safe, for checks.
        local text = html5 and html5.run("window.braidSafe ? braidSafe() : ''") or M.option("safe")
        local t, r, b, l = text:match("([%d.]+),([%d.]+),([%d.]+),([%d.]+)")
        a.u = 1 / a.css
        a.L = 512 - a.w / 2 + (tonumber(l) or 0) * a.u
        a.R = 512 + a.w / 2 - (tonumber(r) or 0) * a.u
        a.B = 512 - a.h / 2 + (tonumber(b) or 0) * a.u
        a.T = 512 + a.h / 2 - (tonumber(t) or 0) * a.u
        a.ui = math.max(1, math.min(1.8, .62 / a.css))
    end
    shown = a
    return a
end

-- The touch player's buttons (mobile.js touchControls, its css sizes): centre and half size in GUI units. The
-- HUD line runs under the stick and Run.
function M.touch_spots()
    local a, u = M.screen(), M.screen().u
    if not a.full then
        return {exit = {60, 989, 48, 20}, play = {954, 35, 65, 23}, battle = {940, 989, 80, 20},
            stick = {84, 84, 66, 66}, run = {956, 76, 46, 46}}
    end
    return {exit = {a.L + 46 * u, a.T - 30 * u, 32 * u, 18 * u},
        play = {a.R - 54 * u, a.B + 54 * u, 40 * u, 21 * u},
        battle = {a.L + 64 * u, a.B + 54 * u, 50 * u, 21 * u},
        stick = {a.L + 84 * u, a.B + 100 * u, 66 * u, 66 * u},
        run = {a.R - 68 * u, a.B + 92 * u, 46 * u, 46 * u}}
end

-- A controller hides the touch buttons and stick while it is connected (mobile.js showTouch; ?padHidesTouch=0:
-- both show). Not one whose buttons the engine does not know: a phone is never left with no way to play.
local pads, pad_hides = {}
function M.pad(index, connected, unknown)
    pads[index or 0] = connected and not unknown or nil
end
function M.touch_shown()
    if pad_hides == nil then pad_hides = M.flag("padHidesTouch", true) end
    return M.mobile and (next(pads) == nil or not pad_hides) or false
end

-- Antialiasing (?aa=): fxaa, the Lab's one pass over the finished picture (gl-layer.js); msaa, 4 samples in the
-- render target the world is drawn into (edges of what is drawn, not those inside its pictures); smaa, three
-- passes that find and rebuild each edge (vendor/smaa); off. Picked in
-- the battle menu too, and kept by the browser.
M.AA = {"fxaa", "msaa", "smaa", "off"}
local tables
function M.set_aa(v)
    local ok
    for _, x in ipairs(M.AA) do ok = ok or x == v end
    M.aa = ok and v or M.AA[1]
    if html5 and ok then html5.run("try{localStorage.setItem('braidDefoldAA','" .. v .. "')}catch(e){}") end
    local message = {mode = M.aa}
    if M.aa == "smaa" and not tables then
        tables = {}
        for _, name in ipairs({"area", "search"}) do
            local png = image.load_buffer(sys.load_resource("/data/smaa-" .. name .. ".png"))
            local path = resource.create_texture("/braid/smaa-" .. name .. ".texturec", {type = graphics.TEXTURE_TYPE_2D,
                width = png.width, height = png.height, format = graphics.TEXTURE_FORMAT_RGBA}, png.buffer)
            tables[name] = resource.get_texture_info(path).handle
        end
    end
    if tables then message.area, message.search = tables.area, tables.search end
    msg.post("@render:", "braid_aa", message)
end
function M.first_aa()
    local v = M.option("aa")
    if v == "0" then v = "off" end
    if v == "" and html5 then
        v = html5.run("(function(){try{return localStorage.getItem('braidDefoldAA')||''}catch(e){return ''}})()") or ""
    end
    M.set_aa(v)
end

return M
