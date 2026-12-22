-- One event per stage. Read, deduplicate and persist in a single Redis operation.
local key = KEYS[1]
local action = ARGV[1]
local stage = tonumber(ARGV[2])
local raw = redis.call('GET', key)
if not raw and action ~= 'create' then return nil end
local state = raw and cjson.decode(raw) or {partner=0, current=0, seen={}, history={}}
local function record(outcome)
  table.insert(state.history, 1, {outcome=outcome, stage=stage, at=tonumber(ARGV[3])})
  if #state.history > 30 then table.remove(state.history) end
end
if action == 'create' then
  record('created')
elseif action == 'read' then
  return raw
elseif action == 'advance' or action == 'lost' then
  state.partner = math.min(3, state.partner + 1)
  stage = state.partner
  if action == 'lost' then record('lost') end
elseif action == 'webhook' or action == 'poll' then
  if action == 'poll' then stage = state.partner end
  local id = 'event-' .. stage
  if action == 'webhook' and state.seen[id] then
    record('duplicate')
  elseif stage < state.current then
    record('late')
  elseif stage == state.current then
    record('unchanged')
  else
    state.current = stage
    record(action)
  end
  if action == 'webhook' then state.seen[id] = true end
end
local encoded = cjson.encode(state)
redis.call('SET', key, encoded, 'EX', 3600)
return encoded
