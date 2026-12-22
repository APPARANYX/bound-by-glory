local M = {zoom=1, cx=512, cy=512, help=false, paused=false}

-- An off switch: braid.<name> in game.project or the engine's --config, or in a browser ?<name>=0 in the
-- page's address. default when neither gives one.
local query
function M.flag(name, default)
    local v = sys.get_config_string("braid." .. name, "")
    if v == "" and html5 then
        query = query or html5.run("location.search") or ""
        v = query:match("[?&]" .. name .. "=([^&]*)") or ""
    end
    if v == "" then return default end
    return v ~= "0"
end

return M
