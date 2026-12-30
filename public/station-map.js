// Coordinates are map units. Furniture occupies its base, with art rising above it.
export const W = 688, H = 504, rooms = {}, links = [], fixtures = [], machines = []
function room(id, name, color, x, y, w, h, layout) {
  const r = rooms[id] = { id, name, color, x, y, w, h, doors: [], spots: [] }
  const put = (type, dx, dy, width, height) => {
    const f = { type, x: x + dx, y: y + dy, w: width, h: height, room: r }
    fixtures.push(f)
    if (type === 'motor') machines.push(f)
  }
  layout(put, (dx, dy, dir = 'up') => r.spots.push({ x: x + dx, y: y + dy, dir }))
}
room('archive', 'Archive', '#61c6ff', 16, 64, 176, 152, (put, spot) => {
  for (const x of [40, 88, 136]) for (const y of [44, 104]) {
    put('rack', x, y, 32, 18)
    spot(x, y + 20)
  }
})
room('hangar', 'Hangar', '#c5a0ff', 240, 12, 192, 116, (put, spot) => {
  put('berth', 96, 48, 52, 40)
  for (const x of [32, 160]) for (const y of [36, 76]) put('crate', x, y, 24, 20)
  for (const x of [96, 76, 116, 56, 136]) spot(x, 96)
})
room('comms', 'Comms', '#72e4da', 480, 64, 192, 152, (put, spot) => {
  for (const x of [48, 144]) {
    put('dish', x, 52, 40, 36)
    put('scope', x, 104, 48, 16)
    spot(x, 124)
    spot(x, 84)
  }
  put('tank', 96, 40, 20, 22)
})
room('core', 'Core', '#8dff94', 240, 168, 192, 144, (put, spot) => {
  // The first five are the pads around the reactor.
  for (const [x,y] of [[96,118],[40,78],[152,78],[52,112],[140,112],[24,96],[168,96],[72,52],[120,52]]) spot(x, y, 'down')
  put('reactor', 96, 72, 36, 20)
  for (const x of [40,152]) put('tank', x, 36, 16, 20)
  for (const x of [64,128]) put('coil', x, 36, 20, 16)
})
rooms.core.reactor = fixtures.find(f => f.type === 'reactor')
room('forge', 'Forge', '#ffac57', 16, 256, 176, 144, (put, spot) => {
  for (const y of [48,100]) for (const x of [44,132]) {
    put('anvil', x, y, 48, 18)
    spot(x, y + 16)
  }
  for (const y of [48,100]) for (const x of [44,132]) spot(x - 20, y + 16)
})
room('engine', 'Engine room', '#ffc862', 480, 256, 192, 176, (put, spot) => {
  for (const y of [44,76,108,140]) for (const x of [32,64,96,128,160]) {
    put('motor', x, y, 18, 14)
    spot(x - 16, y + 4, 'right')
  }
})
room('lounge', 'Lounge', '#ff957a', 240, 352, 192, 136, (put, spot) => {
  put('cards', 96, 76, 64, 32)
  put('bar', 40, 40, 44, 16)
  put('jukebox', 156, 40, 24, 20)
  for (const x of [96,72,120]) {
    spot(x, 104)
    spot(x, 48, 'down')
  }
  for (const y of [76,56,96]) {
    spot(52, y, 'right')
    spot(140, y, 'left')
  }
})
// The same links cut openings in both hulls, carry signals and join walkable decks.
function link(a, b, at) {
  const l = rooms[a], r = rooms[b], vertical = l.x === r.x
  const x = vertical ? at : l.x + l.w, y = vertical ? l.y + l.h : at
  const end = vertical ? r.y : r.x
  const line = { a, b, vertical, x, y, length: end - (vertical ? y : x) }
  links.push(line)
  l.doors.push({ x, y, vertical })
  r.doors.push({ x: vertical ? x : end, y: vertical ? end : y, vertical })
}
link('archive', 'core', 196)
link('core', 'comms', 196)
link('forge', 'core', 284)
link('core', 'engine', 284)
link('hangar', 'core', 336)
link('core', 'lounge', 336)
link('archive', 'forge', 104)
link('comms', 'engine', 576)

const stride = W / 4, size = stride * H / 4, grid = new Uint8Array(size)
const index = (x,y) => Math.round(x/4) + Math.round(y/4)*stride
const point = i => ({ x: i % stride * 4, y: Math.floor(i / stride) * 4 })
for (let i = 0; i < size; i++) {
  const {x,y} = point(i)
  const deck = Object.values(rooms).some(r =>
    x >= r.x+16 && x <= r.x+r.w-16 && y >= r.y+24 && y <= r.y+r.h-16)
  const bridge = links.some(l => {
    const u = x-l.x, v = y-l.y
    const [along, across] = l.vertical ? [v,u] : [u,v]
    return Math.abs(across) <= 8 && along >= -16 && along <= l.length+24
  })
  if ((deck || bridge) && !fixtures.some(f =>
    Math.abs(x-f.x) < f.w/2+6 && Math.abs(y-f.y) < f.h/2+4)) grid[i] = 1
}
export const walkable = p => !!grid[index(p.x,p.y)]
export function vacancy(room, taken, preferred = room.spots) {
  const free = p => walkable(p) && taken.every(q => Math.hypot(p.x-q.x,p.y-q.y) >= 16)
  for (const p of preferred) if (free(p)) return p
  for (let y = 32; y <= room.h-16; y+=8) for (let x = 20; x <= room.w-16; x+=8) {
    const p = { x: x+room.x, y: y+room.y, dir: 'down' }
    if (free(p)) return p
  }
  throw Error('Deck full: ' + room.name)
}
// Four-way shortest path. A mid-stride retarget returns to the nearest grid point first.
const previous = new Int32Array(size), queue = new Int32Array(size)
export function route(from, to) {
  const start = index(from.x,from.y), goal = index(to.x,to.y)
  previous.fill(-1)
  previous[start] = start
  queue[0] = start
  let head = 0, tail = 1
  while (head < tail && previous[goal] === -1) {
    const i = queue[head++]
    for (const n of [i-1,i+1,i-stride,i+stride]) if (grid[n] && previous[n] === -1) {
      previous[n] = i
      queue[tail++] = n
    }
  }
  if (previous[goal] === -1) throw Error('Unreachable deck at ' + to.x + ',' + to.y)
  const path = []
  for (let i = goal; i !== start; i = previous[i]) path.push(point(i))
  path.push(point(start))
  return path.reverse()
}
