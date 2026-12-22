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
function M.flag(name, default)
    local v = M.option(name)
    if v == "" then return default end
    return v ~= "0"
end

return M
