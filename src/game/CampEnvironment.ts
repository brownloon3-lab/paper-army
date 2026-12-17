import type { BattlefieldSize } from './types'
import { KING_GREETING_LINES } from  '../greeting/kingGreetings'
export const CAMP_BOUNDARY_X_RATIO = 0.50
export const CAMP_BASE_SCALE = 0.75

const randomGreeting =
  KING_GREETING_LINES[
    Math.floor(Math.random() * KING_GREETING_LINES.length)
  ]

const CAMP_PATH_CLEARANCE = 100
const CAMP_PATH_WIDTH = 45
const CAMP_FOOT_OFFSET = 17 * 1.95
const CAMP_PATROL_TARGETS = [1, 13, 12, 15, 13, 10, 16, 17] as const
// One lap that covers every path in the camp, then repeats.
const CAMP_FULL_TOUR = [
  0, 1, 2,          // top row
  10, 17, 10, 2,    // spur up to the top edge and back
  3, 13, 3,         // out to the main gate and back
  4, 5, 6,          // down the right side
  11, 6,            // bottom spur and back
  14, 6,            // castle door and back
  7, 15, 8,         // detour past the castle-left spur
  9, 12, 9,         // left edge spur and back
] as const
const KING_GREETING_DURATION = 2.4
const KING_GREETING_COOLDOWN = 12

type Waypoint= {
  x: number
  y: number
}

type CampNavigationGraph = {
  nodes: Waypoint[]
  edges: [number, number][]
  neighbors: number[][]
  loop: number[]
  baseDoor: number
  mainGate: number
  wallX: number
  width: number
  height: number
  scale: number
}

export type CampBehavior =
  | 'idle'        // Standing or resting
  | 'patrolling'  // Walking around assigned patrol points
  | 'entering'    // Moving into the camp
  | 'sheltered'   // Staying safely inside the camp
  | 'exiting'     // Leaving the camp
  | 'returning'   // Returning to assigned home position
  | 'working'     // Performing assigned work
  | 'socializing' // Interacting with other NPCs
  | 'fleeing'     // Moving away from danger

type CampNPC = {
  index: number
  role:   | 'civilian'
  | 'guard'
  | 'king'

  x: number
  y: number
  speed: number
  facing: -1 | 1
  phase: number
  carryingSupplies: boolean
  dailyRoute: Waypoint[]
  route: Waypoint[]
  routeIndex: number
  shelterOrder: number
  behavior: CampBehavior
  hidden: boolean
  hasClearedCastle: boolean
  greetingText: string | null
  greetingTimer: number
  greetingCooldown: number
  pauseTime: number
  waiting: boolean
  walking: boolean
}

type CampLayout = {
  scale: number
  width: number
  wallX: number
  castleLeft: number
  castleRight: number
  castleTop: number
  gateX: number
  groundY: number
  height: number
}

const makeNPC = (
  index: number,
  role: CampNPC['role'],
  speed: number,
  carryingSupplies: boolean,
  phase: number,
): CampNPC => ({
  index,
  role,
  x: 0,
  y: 0,
  speed,
  facing: 1,
  phase,
  carryingSupplies,
  dailyRoute: [],
  route: [],
  routeIndex: 0,
  shelterOrder: -1,
  behavior: 'patrolling',
  hidden: false,
  hasClearedCastle: false,
  greetingText: null,
  greetingTimer: 0,
  greetingCooldown: 0,
  pauseTime: 0,
  waiting: false,
  walking: false,
})

export class CampEnvironment {
  private readonly people: CampNPC[] = [
    makeNPC(0, 'civilian', 24, false, 0.9),
    makeNPC(1, 'civilian', 19, true, 0.5),
    makeNPC(2, 'civilian', 30, false, 0.8),
    makeNPC(3, 'civilian', 30, true, 1.1),
    makeNPC(4, 'guard', 50, false, 1.5),
    makeNPC(5, 'guard', 50, false, 2.2),
    makeNPC(6, 'guard', 50, false, 2.5),
    makeNPC(7, 'king', 24, true, 1.1),
    // makeNPC(8, 'civilian', 30, false, 0.7),
  ]

  private elapsed = 0
  private initialized = false
  private currentLayout: CampLayout | null = null
  private navigationGraph: CampNavigationGraph | null = null
  private warActive = false
  private alerted = false
  private returningToPatrol = false
  private shelterQueueIndex = 0
  private exitQueueIndex = 0
  // private nextKingGreetingIndex = 0

  update(
    deltaSeconds: number,
    size: BattlefieldSize,
    warActive: boolean,
  ): void {
    const layout = this.getLayout(size)
    if (this.currentLayout) {
      this.remapLayout(this.currentLayout, layout)
      if (
        this.currentLayout.wallX !== layout.wallX ||
        this.currentLayout.height !== layout.height ||
        this.currentLayout.scale !== layout.scale
      ) {
        this.navigationGraph = null
      }
    }
    this.currentLayout = layout
    this.initialize(layout)
    this.elapsed += deltaSeconds

    if (warActive && !this.alerted) {
      this.beginEvacuation(layout)
    }
    if (this.warActive && !warActive && this.alerted) {
      this.returningToPatrol = true
      this.exitQueueIndex = 0
    }
    this.warActive = warActive

    const king = this.people.find((person) => person.role === 'king')
    if (king) this.updatePerson(king, deltaSeconds, layout)
    for (const person of this.people) {
      if (person !== king) this.updatePerson(person, deltaSeconds, layout)
    }
    this.updateKingGreeting(deltaSeconds, layout)
    // this.separatePeople(layout)
    this.startNextExit(layout)

    if (
      this.returningToPatrol &&
      this.people.every((person) => person.behavior === 'patrolling')
    ) {
      this.alerted = false
      this.returningToPatrol = false
      this.shelterQueueIndex = 0
      this.exitQueueIndex = 0
      for (const person of this.people) {
        person.shelterOrder = -1
        person.hasClearedCastle = false
      }
    }
  }

private getAvoidanceDirection(
  person: CampNPC,
  directionX: number,
  directionY: number,
  layout: CampLayout,
): { x: number; y: number } {
  if (person.role === 'king') return { x: 0, y: 0 }

  let avoidX = 0
  let avoidY = 0

  const minDistance = 45 * layout.scale
  const detectionDistance = 80 * layout.scale

  for (const other of this.people) {
    if (
      other === person ||
      other.hidden ||
      other.behavior === 'sheltered'
    ) {
      continue
    }

    let dx = (other.x - person.x) * layout.width
    let dy = (other.y - person.y) * layout.height
    let distance = Math.hypot(dx, dy)

    if (distance > detectionDistance) {
      continue
    }
    if (distance < 0.001) {
      dx = person.index < other.index ? 1 : -1
      dy = 0
      distance = 1
    }

    const yieldStrength = other.role === 'king' ? 2.5 : 1

    // Get the other NPC's walking direction.
    const otherTarget = other.route[other.routeIndex]
    let otherDirX = 0
    let otherDirY = 0

    if (otherTarget) {
      const ox = (otherTarget.x - other.x) * layout.width
      const oy = (otherTarget.y - other.y) * layout.height
      const otherLength = Math.hypot(ox, oy)

      if (otherLength > 0.001) {
        otherDirX = ox / otherLength
        otherDirY = oy / otherLength
      }
    }

    // Check whether both NPCs are approaching each other.
    const relativeX = directionX - otherDirX
    const relativeY = directionY - otherDirY

    const closingSpeed =
      -(dx * relativeX + dy * relativeY) / distance

    if (closingSpeed > 0.05) {
      // Move to opposite sides when passing.
      const side =
        (person.index + other.index) % 2 === 0 ? 1 : -1

      const strength = Math.max(
        0,
        Math.min(
          1,
          (detectionDistance - distance) / detectionDistance,
        ),
      )

      // Perpendicular direction to the current walking path.
      const perpendicularX = -directionY
      const perpendicularY = directionX

      avoidX += perpendicularX * side * strength * 1.25 * yieldStrength
      avoidY += perpendicularY * side * strength * 1.25 * yieldStrength
    }

    // Extra separation when NPCs get too close.
    if (distance < minDistance) {
      const strength =
        (minDistance - distance) / minDistance

      avoidX -= (dx / distance) * strength * 1.5 * yieldStrength
      avoidY -= (dy / distance) * strength * 1.5 * yieldStrength
    }
  }

  return { x: avoidX, y: avoidY }
}


  reset(size: BattlefieldSize): void {
    this.warActive = false
    this.alerted = false
    this.returningToPatrol = false
    this.shelterQueueIndex = 0
    this.exitQueueIndex = 0
    // this.nextKingGreetingIndex = 0
    this.initialized = false
    this.navigationGraph = null
    for (const person of this.people) {
      person.behavior = 'patrolling'
      person.hidden = false
      person.shelterOrder = -1
      person.hasClearedCastle = false
      person.greetingText = null
      person.greetingTimer = 0
      person.greetingCooldown = 0
      person.pauseTime = 0
      person.waiting = false
      person.walking = false
    }
    const layout = this.getLayout(size)
    this.currentLayout = layout
    this.initialize(layout)
  }

  drawBackground(
    context: CanvasRenderingContext2D,
    size: BattlefieldSize,
  ): void {
    const layout = this.getLayout(size)
    this.initialize(layout)

    context.save()
    context.fillStyle = '#e8ddc8'
    context.globalAlpha = 0.23
    context.fillRect(0, 0, layout.wallX, size.height)
    context.globalAlpha = 0.38
    context.strokeStyle = '#f6eddb'
    context.lineWidth = 17 * layout.scale
    context.lineCap = 'round'
    context.beginPath()
    context.moveTo(12 * layout.scale, layout.groundY + 23 * layout.scale)
    context.lineTo(layout.wallX - 12 * layout.scale, layout.groundY + 23 * layout.scale)
    context.stroke()
    context.restore()

    this.drawBasePath(context, layout)
    

    this.drawTent(
      context,
      layout.wallX - 210 * layout.scale,
      layout.castleTop - 50 * layout.scale,
      layout.scale,
      '#eee4d0',
    )
    this.drawTent(
      context,
      layout.wallX - 160 * layout.scale,
      layout.castleTop - 50 * layout.scale,
      layout.scale,
      '#d7dfdc',
    )
    this.drawStorage(
      context,
      layout.wallX - 32 * layout.scale,
      layout.groundY + 78 * layout.scale,
      layout.scale,
    )
    this.drawTrainingTargets(
      context,
      layout.castleLeft - 30 * layout.scale,
      layout.groundY + 85 * layout.scale,
      layout.scale,
    )
    this.drawCampfire(
      context,
      layout.castleRight - 10 * layout.scale,
      layout.groundY + 110 * layout.scale,
      layout.scale,
    )
    this.drawDecorations(context, layout)
   const scale = Math.min(
  size.width / 900,
  size.height / 560
)

// Top bushes
for (let i = 0; i < 11; i++) {
  const bushX = size.width * (0.30 - i * 0.030)
  const bushY = size.height * 0.02

  this.drawBush(context, bushX, bushY, scale)
}
for (let i = 0; i < 4; i++) {
  const bushX = size.width * (0.47 - i * 0.030)
  const bushY = size.height * 0.02

  this.drawBush(context, bushX, bushY, scale)
}
for (let i = 0; i < 7; i++) {
  const bushX = size.width * (0.47 - i * 0.030)
  const bushY = size.height * 1.02

  this.drawBush(context, bushX, bushY, scale)
}

for (let i = 0; i < 7; i++) {
  const bushX = size.width * (0.2 - i * 0.030)
  const bushY = size.height * 1.02

  this.drawBush(context, bushX, bushY, scale)
}


// Left-side bushes
this.drawBush(
  context,
  size.width * 0.02,
  size.height * 0.5,
  0.5 * scale
)

this.drawBush(
  context,
  size.width * 0.02,
  size.height * 0.62,
  0.5 * scale
)

// Bottom-right bush
// this.drawBush(
//   context,
//   size.width * 0.61,
//   size.height * 0.70,
//   0.5 * scale
// )
    
  }

  drawForeground(
    context: CanvasRenderingContext2D,
    size: BattlefieldSize,
  ): void {
    const layout = this.getLayout(size)
    const scale = layout.scale

    this.drawWatchtower(
      context,
      layout.wallX - 75 * scale,
      layout.groundY + 107.5 * scale,
      scale,
    )
    for (const person of this.people) {
      if (person.hidden || !person.greetingText || person.greetingTimer <= 0) {
        continue
      }
      this.drawSpeechBubble(
        context,
        person.x * layout.width,
        person.y * layout.height,
        scale,
        person.greetingText,
        person.greetingTimer,
      )
    }
  }
  

private drawBlacksmith(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  s: number,
): void {
  ctx.save()
  ctx.translate(x, y)
  ctx.scale(s, s)

  // Small forge
  ctx.fillStyle = '#76503a'
  ctx.fillRect(-22, -25, 44, 25)

  // Fire
  ctx.fillStyle = '#e56b32'
  ctx.beginPath()
  ctx.arc(0, -29, 12, 0, Math.PI * 2)
  ctx.fill()

  ctx.fillStyle = '#ffd36b'
  ctx.beginPath()
  ctx.arc(0, -29, 6, 0, Math.PI * 2)
  ctx.fill()

  // Smoke
  ctx.fillStyle = 'rgba(90, 90, 90, 0.35)'
  ctx.beginPath()
  ctx.arc(-4, -48, 5, 0, Math.PI * 2)
  ctx.arc(5, -58, 7, 0, Math.PI * 2)
  ctx.fill()

  // Anvil
  ctx.fillStyle = '#424b50'
  ctx.fillRect(27, -12, 25, 8)
  ctx.fillRect(34, -4, 11, 5)

  ctx.fillStyle = '#69757a'
  ctx.beginPath()
  ctx.moveTo(27, -12)
  ctx.lineTo(34, -19)
  ctx.lineTo(49, -19)
  ctx.lineTo(55, -12)
  ctx.closePath()
  ctx.fill()

  ctx.restore()
}

  private drawWeaponRack(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  s: number,
): void {
  ctx.save()
  ctx.translate(x, y)
  ctx.scale(s, s)

  // Wooden frame
  ctx.fillStyle = '#76502f'
  ctx.fillRect(-24, -28, 5, 38)
  ctx.fillRect(19, -28, 5, 38)
  ctx.fillRect(-27, -28, 54, 5)
  ctx.fillRect(-27, 5, 54, 5)

  // Spears
  for (let i = 0; i < 3; i++) {
    const sx = -15 + i * 14

    ctx.strokeStyle = '#a87943'
    ctx.lineWidth = 3
    ctx.beginPath()
    ctx.moveTo(sx, -5)
    ctx.lineTo(sx, -45)
    ctx.stroke()

    ctx.fillStyle = '#aeb7bd'
    ctx.beginPath()
    ctx.moveTo(sx, -51)
    ctx.lineTo(sx - 5, -43)
    ctx.lineTo(sx + 5, -43)
    ctx.closePath()
    ctx.fill()
  }

  ctx.restore()
}

private drawDecorations(
  context: CanvasRenderingContext2D,
  layout: CampLayout,
): void {
  const s = layout.scale

  // Weapon rack near training area
  this.drawWeaponRack(
    context,
    layout.castleLeft - 200* s,
    layout.castleTop  * s,
    s,
  )
  

  // Army flag near entrance
  // this.drawArmyFlag(
  //   context,
  //   layout.wallX - 135 * s,
  //   layout.groundY - 30 * s,
  //   s,
  // )

  // Supply crates near storage
  this.drawCrates(
    context,
    layout.wallX - 85 * s,
    layout.groundY + 125 * s,
    s,
  )

  // Blacksmith area
  this.drawBlacksmith(
    context,
    layout.castleLeft - 160 * s,
    layout.groundY + 145 * s,
    s,
  )
}

// private drawArmyFlag(
//   ctx: CanvasRenderingContext2D,
//   x: number,
//   y: number,
//   s: number,
// ): void {
//   ctx.save()
//   ctx.translate(x, y)
//   ctx.scale(s, s)

//   // Pole
//   ctx.strokeStyle = '#68472c'
//   ctx.lineWidth = 4
//   ctx.beginPath()
//   ctx.moveTo(0, 0)
//   ctx.lineTo(0, -65)
//   ctx.stroke()

//   // Flag
//   ctx.fillStyle = '#a83e36'
//   ctx.beginPath()
//   ctx.moveTo(2, -63)
//   ctx.lineTo(36, -55)
//   ctx.lineTo(2, -45)
//   ctx.closePath()
//   ctx.fill()

//   // Center symbol
//   ctx.fillStyle = '#f0d49b'
//   ctx.beginPath()
//   ctx.arc(13, -54, 4, 0, Math.PI * 2)
//   ctx.fill()

//   // Base
//   ctx.fillStyle = '#65452d'
//   ctx.fillRect(-9, 0, 18, 5)

//   ctx.restore()
// }


private drawWatchtower(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  s: number,
): void {
  ctx.save()
  ctx.translate(x, y)
  ctx.scale(s * 1.5, s * 1.5)

  // Support legs
  ctx.strokeStyle = '#68452c'
  ctx.lineWidth = 7
  ctx.beginPath()
  ctx.moveTo(-18, 5)
  ctx.lineTo(-12, -48)
  ctx.moveTo(18, 5)
  ctx.lineTo(12, -48)
  ctx.stroke()

  // Platform
  ctx.fillStyle = '#9a7047'
  ctx.fillRect(-25, -53, 50, 9)

  // Tower walls
  ctx.fillStyle = '#a47a4e'
  ctx.fillRect(-20, -76, 40, 23)

  // Roof
  ctx.fillStyle = '#75472e'
  ctx.beginPath()
  ctx.moveTo(-27, -76)
  ctx.lineTo(0, -99)
  ctx.lineTo(27, -76)
  ctx.closePath()
  ctx.fill()

  // Window
  ctx.fillStyle = '#302820'
  ctx.fillRect(-5, -70, 10, 12)

  // Flag pole
  ctx.strokeStyle = '#49301f'
  ctx.lineWidth = 2
  ctx.beginPath()
  ctx.moveTo(0, -99)
  ctx.lineTo(0, -119)
  ctx.stroke()

  // Flag
  ctx.fillStyle = '#4c7aed'
  ctx.beginPath()
  ctx.moveTo(0, -119)
  ctx.lineTo(23, -112)
  ctx.lineTo(0, -105)
  ctx.closePath()
  ctx.fill()

  ctx.restore()
}



private drawCrates(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  s: number,
): void {
  ctx.save()
  ctx.translate(x, y)
  ctx.scale(s, s)

  // First crate
  ctx.fillStyle = '#98683d'
  ctx.fillRect(0, -25, 30, 25)

  ctx.strokeStyle = '#5e3e27'
  ctx.lineWidth = 2
  ctx.strokeRect(0, -25, 30, 25)

  ctx.beginPath()
  ctx.moveTo(0, -25)
  ctx.lineTo(30, 0)
  ctx.moveTo(30, -25)
  ctx.lineTo(0, 0)
  ctx.stroke()

  // Second crate
  ctx.fillStyle = '#b0804b'
  ctx.fillRect(34, -18, 24, 18)
  ctx.strokeRect(34, -18, 24, 18)

  // Barrel
  ctx.fillStyle = '#8a572f'
  ctx.beginPath()
  ctx.ellipse(72, -10, 12, 15, 0, 0, Math.PI * 2)
  ctx.fill()

  ctx.strokeStyle = '#4d3422'
  ctx.lineWidth = 3
  ctx.beginPath()
  ctx.ellipse(72, -10, 12, 15, 0, 0, Math.PI * 2)
  ctx.moveTo(62, -17)
  ctx.lineTo(82, -17)
  ctx.moveTo(62, -3)
  ctx.lineTo(82, -3)
  ctx.stroke()

  ctx.restore()
}
private drawBush(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  s: number,
) {
  ctx.save()
  ctx.translate(x, y)
  ctx.scale(s, s)

  // Bush shadow
 // Bush shadow
ctx.save()
ctx.fillStyle = 'rgba(0, 0, 0, 0.22)'
ctx.shadowColor = 'rgba(0, 0, 0, 0.3)'
ctx.shadowBlur = 8
ctx.shadowOffsetX = 3
ctx.shadowOffsetY = 5

ctx.beginPath()
ctx.ellipse(2, 8, 36, 10, 0, 0, Math.PI * 2)
ctx.fill()

ctx.restore()

  // Back leaves
  ctx.fillStyle = '#315c35'
  ctx.beginPath()
  ctx.arc(-18, -5, 17, 0, Math.PI * 2)
  ctx.arc(0, -15, 20, 0, Math.PI * 2)
  ctx.arc(19, -5, 17, 0, Math.PI * 2)
  ctx.fill()

  // Main bush
  ctx.fillStyle = '#477d3e'
  ctx.beginPath()
  ctx.arc(-20, 0, 14, 0, Math.PI * 2)
  ctx.arc(-5, -10, 17, 0, Math.PI * 2)
  ctx.arc(12, -9, 17, 0, Math.PI * 2)
  ctx.arc(25, 1, 13, 0, Math.PI * 2)
  ctx.arc(0, 3, 19, 0, Math.PI * 2)
  ctx.fill()

  // Leaf highlights
  ctx.fillStyle = '#6f9e52'
  ctx.beginPath()
  ctx.arc(-12, -12, 6, 0, Math.PI * 2)
  ctx.arc(7, -18, 7, 0, Math.PI * 2)
  ctx.arc(19, -4, 5, 0, Math.PI * 2)
  ctx.fill()

  ctx.restore()
}


  drawPeople(
    context: CanvasRenderingContext2D,
    size: BattlefieldSize,
  ): void {
    const layout = this.getLayout(size)
    this.initialize(layout)
    for (const person of this.people) {
      if (person.hidden) continue
      this.drawPerson(
        context,
        person,
        person.x * layout.width,
        person.y * layout.height,
        layout.scale,
      )
    }
  }

  getGateRoute(size: BattlefieldSize): Array<{ x: number; y: number }> {
    const layout = this.getLayout(size)
    const graph = this.getNavigationGraph(layout)
    return this.findGraphPath(graph, graph.baseDoor, graph.mainGate, 0).map(
      (nodeIndex) => {
        const point = graph.nodes[nodeIndex]!
        return {
          x: point.x * layout.width,
          y: point.y * layout.height - CAMP_FOOT_OFFSET * layout.scale,
        }
      },
    )
  }

  private getLayout(size: BattlefieldSize): CampLayout {
    const scale = Math.min(size.width / 900, size.height / 560)
    const wallX = size.width * CAMP_BOUNDARY_X_RATIO
    const castleWidth = 170 * scale * CAMP_BASE_SCALE
    const castleLeft = (wallX - castleWidth) / 2
    const groundY = size.height * 0.66
    const castleTop = groundY - 190 * scale * CAMP_BASE_SCALE
    return {
      scale,
      width: size.width,
      wallX,
      castleLeft,
      castleRight: castleLeft + castleWidth,
      castleTop,
      gateX: castleLeft + 85 * scale * CAMP_BASE_SCALE,
      groundY,
      height: size.height,
    }
  }

  private remapLayout(previous: CampLayout, next: CampLayout): void {
    if (
      previous.wallX === next.wallX &&
      previous.height === next.height &&
      previous.scale === next.scale
    ) {
      return
    }

    const factor = next.scale / previous.scale
    const remapPoint = (point: Waypoint): Waypoint => {
      const oldX = point.x * previous.width
      const oldY = point.y * previous.height
      let nextX =
        next.wallX / 2 + (oldX - previous.wallX / 2) * factor
      let nextY =
        next.groundY + (oldY - previous.groundY) * factor
      if (Math.abs(oldX - previous.width) < 20 * previous.scale) {
        nextX = next.width - 18 * next.scale
      } else if (oldX < 20 * previous.scale) {
        nextX = 18 * next.scale
      } else if (
        Math.abs(
          oldX -
            (previous.wallX - (CAMP_PATH_WIDTH / 2 + 2.5) * previous.scale),
        ) < 2 * previous.scale
      ) {
        nextX =
          next.wallX - (CAMP_PATH_WIDTH / 2 + 2.5) * next.scale
      } else if (Math.abs(oldX - previous.wallX) < 2 * previous.scale) {
        nextX = next.wallX
      }
      if (Math.abs(oldY - previous.height) < 2 * previous.scale) {
        nextY = next.height
      } else if (oldY < 64 * previous.scale) {
        nextY = 28 * next.scale
      } else if (
        previous.height - oldY <
        (CAMP_FOOT_OFFSET + 2) * previous.scale
      ) {
        nextY = next.height - CAMP_FOOT_OFFSET * next.scale
      }
      return this.toCampPoint(
        next,
        nextX,
        nextY,
      )
    }

    for (const person of this.people) {
      const position = remapPoint({ x: person.x, y: person.y })
      person.x = position.x
      person.y = position.y
      person.route = person.route.map(remapPoint)
      person.dailyRoute = person.dailyRoute.map(remapPoint)
    }
  }

  private getNavigationGraph(layout: CampLayout): CampNavigationGraph {
    const cached = this.navigationGraph
    if (
      cached &&
      cached.wallX === layout.wallX &&
      cached.width === layout.width &&
      cached.height === layout.height &&
      cached.scale === layout.scale
    ) {
      return cached
    }

    const clearance = CAMP_PATH_CLEARANCE * layout.scale
    const pathLeft = Math.max(
      24 * layout.scale,
      layout.castleLeft - clearance,
    )
    const pathRight = Math.min(
      layout.wallX - 36 * layout.scale,
      layout.castleRight + clearance,
    )
    const pathTop = Math.max(
      22 * layout.scale,
      layout.castleTop - clearance,
    )
    const pathBottom = layout.groundY + 30 * layout.scale
    const gateY = layout.height / 2 + CAMP_FOOT_OFFSET * layout.scale
    const nodes = [
      this.toCampPoint(layout, pathLeft, pathTop),
      this.toCampPoint(layout, (pathLeft + pathLeft) / 2, pathTop),
      this.toCampPoint(layout, pathRight, pathTop),
      this.toCampPoint(layout, pathRight, gateY),
      this.toCampPoint(layout, pathRight, layout.groundY + 10 * layout.scale),
      this.toCampPoint(layout, pathRight, pathBottom),
      this.toCampPoint(layout, layout.gateX, pathBottom),
      this.toCampPoint(layout, pathLeft, pathBottom),
      this.toCampPoint(layout, pathLeft, layout.groundY + 10 * layout.scale),
      this.toCampPoint(layout, pathLeft, gateY),
      this.toCampPoint(
        layout,
        pathRight,
        (CAMP_FOOT_OFFSET + 28) * layout.scale,
      ),
      this.toCampPoint(layout, layout.gateX, layout.height),
      this.toCampPoint(layout, 18 * layout.scale, gateY),
      this.toCampPoint(
        layout,
        layout.wallX - (CAMP_PATH_WIDTH / 2 + 2.5) * layout.scale,
        gateY,
      ),
      this.toCampPoint(layout, layout.gateX, layout.groundY + 12 * layout.scale),
      this.toCampPoint(
        layout,
        layout.castleLeft - (CAMP_PATH_WIDTH / 2 + 20) * layout.scale,
        layout.groundY - 24 * layout.scale,
      ),
      this.toCampPoint(
        layout,
        layout.width - 18 * layout.scale,
        gateY,
      ),
      this.toCampPoint(layout, pathRight, 0),
    ]
    const edges: [number, number][] = [
      [0, 1], [1, 2], [2, 3], [3, 4], [4, 5],
      [5, 6], [6, 7], [7, 8], [8, 9], [9, 0],
      [2, 10], [10, 17], [6, 11], [9, 12],  [3, 13],
      [6, 14], [7, 15], [15, 8],  
    ]
    const neighbors = nodes.map(() => [] as number[])
    for (const [from, to] of edges) {
      neighbors[from]!.push(to)
      neighbors[to]!.push(from)
    }
    const graph: CampNavigationGraph = {
      nodes,
      edges,
      neighbors,
      loop: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9],
      baseDoor: 14,
      mainGate: 13,
      wallX: layout.wallX,
      width: layout.width,
      height: layout.height,
      scale: layout.scale,
    }
    this.navigationGraph = graph
    return graph
  }

  private findGraphPath(
    graph: CampNavigationGraph,
    start: number,
    goal: number,
    preference: number,
  ): number[] {
    if (start === goal) return [start]
    const parents = new Array<number>(graph.nodes.length).fill(-1)
    const queue = [start]
    parents[start] = start
    let queueIndex = 0

    while (queueIndex < queue.length) {
      const current = queue[queueIndex++]!
      const adjacent = graph.neighbors[current]!
      const offset = adjacent.length > 0 ? preference % adjacent.length : 0
      for (let index = 0; index < adjacent.length; index += 1) {
        const next = adjacent[(index + offset) % adjacent.length]!
        if (parents[next] !== -1) continue
        parents[next] = current
        if (next === goal) {
          const route = [goal]
          let cursor = goal
          while (cursor !== start) {
            cursor = parents[cursor]!
            route.push(cursor)
          }
          route.reverse()
          return route
        }
        queue.push(next)
      }
    }
    return [start]
  }

  private drawBasePath(
    context: CanvasRenderingContext2D,
    layout: CampLayout,
  ): void {
    const graph = this.getNavigationGraph(layout)
    const pathWidth = CAMP_PATH_WIDTH * layout.scale
    const drawNetwork = () => {
      for (const [from, to] of graph.edges) {
        const start = graph.nodes[from]!
        const end = graph.nodes[to]!
        context.beginPath()
        context.moveTo(start.x * layout.width, start.y * layout.height)
        context.lineTo(end.x * layout.width, end.y * layout.height)
        context.stroke()
      }
    }
    const drawEntranceConnector = () => {
      context.beginPath()
      context.moveTo(layout.gateX, layout.groundY)
      context.lineTo(
        graph.nodes[graph.baseDoor]!.x * layout.width,
        graph.nodes[graph.baseDoor]!.y * layout.height,
      )
    }

    context.save()
    context.lineCap = 'round'
    context.lineJoin = 'round'
    context.strokeStyle = '#85785f'
    context.lineWidth = pathWidth + 5 * layout.scale
    drawNetwork()
    drawEntranceConnector()
    context.stroke()
    context.strokeStyle = '#d8c6a4'
    context.lineWidth = pathWidth
    drawNetwork()
    drawEntranceConnector()
    context.stroke()

    context.strokeStyle = 'rgba(105, 84, 61, 0.32)'
    context.lineWidth = Math.max(1, layout.scale)
    for (const point of graph.nodes) {
      const x = point.x * layout.width
      const y = point.y * layout.height
      context.beginPath()
      context.arc(x, y, 2.5 * layout.scale, 0, Math.PI * 2)
      context.stroke()
    }
    context.restore()
  }

  private initialize(layout: CampLayout): void {
  if (this.initialized) return
  this.initialized = true
  this.currentLayout = layout
  for (const person of this.people) {
    person.dailyRoute = this.getPatrolRoute(person.index, layout)
    person.route = person.dailyRoute
    const length = person.dailyRoute.length
    const startIndex = Math.floor((person.index * length) / this.people.length) % length
    const start = person.dailyRoute[startIndex]
    if (!start) continue
    person.x = start.x
    person.y = start.y
    person.routeIndex = (startIndex + 1) % length
  }
}

private getPatrolRoute(index: number, layout: CampLayout): Waypoint[] {
  const graph = this.getNavigationGraph(layout)

  // Odd NPCs walk the lap in the opposite direction.
  const tour =
    index % 2 === 0 ? [...CAMP_FULL_TOUR] : [...CAMP_PATROL_TARGETS].reverse()

  // Join consecutive stops with the shortest path (usually one edge).
  const nodePath: number[] = []
  for (let i = 0; i < tour.length; i += 1) {
    const from = tour[i]!
    const to = tour[(i + 1) % tour.length]!
    const leg = this.findGraphPath(graph, from, to, index)
    // Skip the first node of each leg: it equals the previous leg's last node.
    nodePath.push(...leg.slice(1))
  }
  // The last leg ends on tour[0]; the route wraps, so rotate it to start there.
  // nodePath now starts at tour[1] and ends at tour[0], so it is already a closed loop.

  return nodePath.map((nodeIndex) =>
    this.toCampPathPoint(layout, graph.nodes[nodeIndex]!),
  )
}

  private beginEvacuation(layout: CampLayout): void {
    this.alerted = true
    this.returningToPatrol = false
    this.shelterQueueIndex = 0
    this.exitQueueIndex = 0

    const evacuationOrder = [
      ...this.people.filter((person) => person.role === 'king'),
      ...this.people.filter((person) => person.role !== 'king'),
    ]
    for (const [order, person] of evacuationOrder.entries()) {
      const entranceX =
        layout.gateX + ((order % 3) - 1) * 8 * layout.scale
      const entranceY = layout.groundY - 21 * layout.scale
      const innerY = layout.groundY - 62 * layout.scale
      person.behavior = 'entering'
      person.shelterOrder = order
      person.hidden = false
      person.hasClearedCastle = false
      person.greetingText = null
      person.greetingTimer = 0
      person.routeIndex = 0
  person.pauseTime = 0.1 + ((person.phase + person.routeIndex) % 0.5)
      person.waiting = false
      person.route = [
        ...this.getEvacuationRoute(person, layout),
        this.toCampPoint(layout, entranceX, entranceY),
        this.toCampPoint(layout, entranceX, layout.groundY - 42 * layout.scale),
        this.toCampPoint(layout, entranceX, innerY),
      ]
    }
  }

  private toCampPoint(
    layout: CampLayout,
    worldX: number,
    worldY: number,
  ): Waypoint {
    return {
      x: worldX / layout.width,
      y: worldY / layout.height,
    }
  }

  private toCampPathPoint(layout: CampLayout, point: Waypoint): Waypoint {
    const worldY = point.y * layout.height - CAMP_FOOT_OFFSET * layout.scale
    return this.toCampPoint(
      layout,
      point.x * layout.width,
      Math.max(
        CAMP_FOOT_OFFSET * layout.scale,
        Math.min(
          layout.height - CAMP_FOOT_OFFSET * layout.scale,
          worldY,
        ),
      ),
    )
  }

  private getEvacuationRoute(person: CampNPC, layout: CampLayout): Waypoint[] {
    const graph = this.getNavigationGraph(layout)
    const worldX = person.x * layout.width
    const worldY =
      person.y * layout.height + CAMP_FOOT_OFFSET * layout.scale
    let bestDistance = Infinity
    let bestRoute: Waypoint[] = []

    for (const [from, to] of graph.edges) {
      const start = graph.nodes[from]!
      const end = graph.nodes[to]!
      const startX = start.x * layout.width
      const startY = start.y * layout.height
      const endX = end.x * layout.width
      const endY = end.y * layout.height
      const dx = endX - startX
      const dy = endY - startY
      const t = Math.max(
        0,
        Math.min(
          1,
          ((worldX - startX) * dx + (worldY - startY) * dy) /
            (dx * dx + dy * dy),
        ),
      )
      const x = startX + dx * t
      const y = startY + dy * t
      const approachDistance = Math.hypot(worldX - x, worldY - y)

      for (const endpoint of [from, to]) {
        const nodePath = this.findGraphPath(
          graph,
          endpoint,
          graph.baseDoor,
          person.index,
        )
        let routeDistance = approachDistance
        let previous = { x, y }
        for (const nodeIndex of nodePath) {
          const point = graph.nodes[nodeIndex]!
          const pointX = point.x * layout.width
          const pointY = point.y * layout.height
          routeDistance += Math.hypot(pointX - previous.x, pointY - previous.y)
          previous = { x: pointX, y: pointY }
        }
        if (routeDistance >= bestDistance) continue

        bestDistance = routeDistance
        bestRoute = [
          this.toCampPoint(layout, x, y - CAMP_FOOT_OFFSET * layout.scale),
          ...nodePath.map((nodeIndex) =>
            this.toCampPathPoint(layout, graph.nodes[nodeIndex]!),
          ),
        ]
      }
    }
    return bestRoute
  }

  private startNextExit(layout: CampLayout): void {
    if (
      !this.returningToPatrol ||
      this.shelterQueueIndex < this.people.length ||
      this.exitQueueIndex >= this.people.length
    ) {
      return
    }

    if (
      !this.people
        .filter((person) => person.shelterOrder < this.exitQueueIndex)
        .every((person) => person.hasClearedCastle)
    ) {
      return
    }

    const person = this.people.find(
      (candidate) =>
        candidate.shelterOrder === this.exitQueueIndex &&
        candidate.behavior === 'sheltered',
    )
    if (!person) return

    person.behavior = 'exiting'
    person.hidden = false
    person.hasClearedCastle = false
    person.routeIndex = 0
    person.dailyRoute = this.getPatrolRoute(person.index, layout)
    const patrolStart = person.dailyRoute[0] ?? { x: 0.5, y: 0.5 }
    const graph = this.getNavigationGraph(layout)
    const targetIndex = graph.nodes.findIndex(
      (point) =>
        Math.abs(this.toCampPathPoint(layout, point).x - patrolStart.x) <
          0.0001 &&
        Math.abs(this.toCampPathPoint(layout, point).y - patrolStart.y) <
          0.0001,
    )
    const route = this.findGraphPath(
      graph,
      graph.baseDoor,
      Math.max(0, targetIndex),
      person.index,
    )
    person.route = [
      this.toCampPoint(layout, layout.gateX, layout.groundY - CAMP_FOOT_OFFSET * layout.scale),
      ...route.map((nodeIndex) =>
        this.toCampPathPoint(layout, graph.nodes[nodeIndex]!),
      ),
    ]
    this.exitQueueIndex += 1
  }

  private updatePerson(
    person: CampNPC,
    deltaSeconds: number,
    layout: CampLayout,
  ): void {
    person.phase += deltaSeconds
    if (person.behavior === 'sheltered') {
      person.walking = false
      return
    }

    if (person.pauseTime > 0) {
      person.pauseTime = Math.max(0, person.pauseTime - deltaSeconds)
      person.walking = false
      if (person.pauseTime === 0 && person.waiting) {
        person.routeIndex = (person.routeIndex + 1) % person.route.length
        person.waiting = false
      }
      return
    }

    const target = person.route[person.routeIndex]
    if (!target) return
    const dx = (target.x - person.x) * layout.width
    const dy = (target.y - person.y) * layout.height
    const distance = Math.hypot(dx, dy)

    if (distance < 3 * layout.scale) {
      person.x = target.x
      person.y = target.y
      this.onWaypointReached(person, layout)
      return
    }

    person.walking = true

    const directionX = dx / distance
    const directionY = dy / distance

    if (Math.abs(dx) > 0.1) {
      person.facing = dx < 0 ? -1 : 1
    }

    const running =
      person.behavior === 'entering' ||
      person.behavior === 'exiting' ||
      person.behavior === 'returning'
    const socializingPace = person.behavior === 'socializing' ? 0.8 : 1
    const speed =
      person.speed * layout.scale * (running ? 1.8 : socializingPace)

    const avoidance = this.getAvoidanceDirection(
      person,
      directionX,
      directionY,
      layout,
    )
    const avoidanceWeight = running ? 0 : 1
    let moveX = directionX + avoidance.x * avoidanceWeight
    let moveY = directionY + avoidance.y * avoidanceWeight
    const moveLength = Math.hypot(moveX, moveY)
    if (moveLength > 0.001) {
      moveX /= moveLength
      moveY /= moveLength
    } else {
      moveX = directionX
      moveY = directionY
    }

    const minimumRouteProgress = 0.6
    const routeProgress = moveX * directionX + moveY * directionY
    if (routeProgress < minimumRouteProgress) {
      let lateralX = moveX - directionX * routeProgress
      let lateralY = moveY - directionY * routeProgress
      const lateralLength = Math.hypot(lateralX, lateralY)
      if (lateralLength > 0.001) {
        const lateralScale = Math.sqrt(1 - minimumRouteProgress ** 2)
        lateralX = (lateralX / lateralLength) * lateralScale
        lateralY = (lateralY / lateralLength) * lateralScale
        moveX = directionX * minimumRouteProgress + lateralX
        moveY = directionY * minimumRouteProgress + lateralY
      } else {
        moveX = directionX
        moveY = directionY
      }
    }

    const movement = Math.min(distance, speed * deltaSeconds)
    person.x += moveX * movement / layout.width
    person.y += moveY * movement / layout.height

  }

  private updateKingGreeting(
    deltaSeconds: number,
    layout: CampLayout,
  ): void {
    for (const person of this.people) {
      person.greetingCooldown = Math.max(
        0,
        person.greetingCooldown - deltaSeconds,
      )
      if (person.greetingTimer <= 0) continue

      person.greetingTimer = Math.max(
        0,
        person.greetingTimer - deltaSeconds,
      )
      if (person.greetingTimer === 0) {
        person.greetingText = null
        if (person.behavior === 'socializing') {
          person.behavior = 'patrolling'
        }
      }
    }

    if (
      this.alerted ||
      this.warActive ||
      this.people.some((person) => person.greetingTimer > 0)
    ) {
      return
    }

    const king = this.people.find((person) => person.role === 'king')
    if (!king || king.hidden || king.behavior !== 'patrolling') return

    const maxGreetingDistance = 54 * layout.scale
    let speaker: CampNPC | null = null
    
    let nearestDistance = maxGreetingDistance
    for (const person of this.people) {
      if (
        person.role === 'king' ||
        person.hidden ||
        person.behavior !== 'patrolling' ||
        person.greetingCooldown > 0
      ) {
        continue
      }

      const distance = Math.hypot(
        (king.x - person.x) * layout.width,
        (king.y - person.y) * layout.height,
      )
      if (distance < nearestDistance) {
        speaker = person
        nearestDistance = distance
      }
    }

    if (!speaker) return
  speaker.greetingText = randomGreeting
speaker.greetingText =
  KING_GREETING_LINES[
    Math.floor(Math.random() * KING_GREETING_LINES.length)
  ]
    // this.nextKingGreetingIndex += 1
    speaker.greetingTimer = KING_GREETING_DURATION
    speaker.greetingCooldown = KING_GREETING_COOLDOWN
    speaker.behavior = 'socializing'
    speaker.facing = king.x < speaker.x ? -1 : 1
  }

  private onWaypointReached(person: CampNPC, layout: CampLayout): void {
    person.walking = false
    if (
      person.behavior === 'patrolling' ||
      person.behavior === 'socializing'
    ) {
      person.waiting = true
      person.pauseTime = 0.6 + ((person.phase + person.routeIndex) % 1.4)
      return
    }

    person.routeIndex += 1
    if (person.behavior === 'exiting' && person.routeIndex === 2) {
      person.hasClearedCastle = true
      person.behavior = 'returning'
    }
    if (person.routeIndex < person.route.length) return

    if (person.behavior === 'entering') {
      person.behavior = 'sheltered'
      person.hidden = true
      this.shelterQueueIndex += 1
    } else if (person.behavior === 'returning') {
      person.behavior = 'patrolling'
      person.dailyRoute = this.getPatrolRoute(person.index, layout)
      person.route = person.dailyRoute
      person.routeIndex = person.route.length > 1 ? 1 : 0
      person.waiting = false
    }
  }

  // private separatePeople(layout: CampLayout): void {
  //   const minimumDistance = 34 * layout.scale
  //   const horizontalMargin = (18 * layout.scale) / layout.width
  //   for (let leftIndex = 0; leftIndex < this.people.length; leftIndex += 1) {
  //     const left = this.people[leftIndex]
  //     if (!left || left.hidden || left.behavior === 'sheltered') continue
  //     for (let rightIndex = leftIndex + 1; rightIndex < this.people.length; rightIndex += 1) {
  //       const right = this.people[rightIndex]
  //       if (!right || right.hidden || right.behavior === 'sheltered') continue
  //       const dx = (right.x - left.x) * layout.width
  //       const dy = (right.y - left.y) * layout.height
  //       const distance = Math.hypot(dx, dy)
  //       if (distance >= minimumDistance) continue

  //       const angle =
  //         distance > 0
  //           ? Math.atan2(dy, dx)
  //           : ((leftIndex + rightIndex) % 8) * (Math.PI / 4)
  //       const offset = (minimumDistance - distance) / 2
  //       const offsetX = Math.cos(angle) * offset / layout.width
  //       const offsetY = Math.sin(angle) * offset / layout.height
  //       const verticalMargin = (28 * layout.scale) / layout.height
  //       left.x = Math.max(horizontalMargin, Math.min(1 - horizontalMargin, left.x - offsetX))
  //       left.y = Math.max(verticalMargin, Math.min(1 - verticalMargin, left.y - offsetY))
  //       right.x = Math.max(horizontalMargin, Math.min(1 - horizontalMargin, right.x + offsetX))
  //       right.y = Math.max(verticalMargin, Math.min(1 - verticalMargin, right.y + offsetY))
  //     }
  //   }
  // }

  private drawTent(
    context: CanvasRenderingContext2D,
    x: number,
    groundY: number,
    scale: number,
    color: string,
  ): void {
    const width = 34 * scale
    const height = 26 * scale
    context.save()
    context.lineWidth = Math.max(1, 1.5 * scale)
    context.strokeStyle = '#504436'
    context.fillStyle = color
    context.beginPath()
    context.moveTo(x - width / 2, groundY)
    context.lineTo(x, groundY - height)
    context.lineTo(x + width / 2, groundY)
    context.closePath()
    context.fill()
    context.stroke()
    context.beginPath()
    context.moveTo(x, groundY - height)
    context.lineTo(x, groundY)
    context.stroke()
    context.restore()
  }

  private drawStorage(
    context: CanvasRenderingContext2D,
    x: number,
    groundY: number,
    scale: number,
  ): void {
    context.save()
    context.fillStyle = '#ad8c62'
    context.strokeStyle = '#504436'
    context.lineWidth = Math.max(1, 1.5 * scale)
    context.fillRect(x - 15 * scale, groundY - 16 * scale, 14 * scale, 14 * scale)
    context.strokeRect(x - 15 * scale, groundY - 16 * scale, 14 * scale, 14 * scale)
    context.fillRect(x + 2 * scale, groundY - 12 * scale, 13 * scale, 10 * scale)
    context.strokeRect(x + 2 * scale, groundY - 12 * scale, 13 * scale, 10 * scale)
    context.restore()
  }

  private drawTrainingTargets(
    context: CanvasRenderingContext2D,
    x: number,
    groundY: number,
    scale: number,
  ): void {
    context.save()
    context.strokeStyle = '#514334'
    context.fillStyle = '#d8c29d'
    context.lineWidth = Math.max(1, 1.5 * scale)
    for (let index = 0; index < 2; index += 1) {
      const targetX = x + index * 17 * scale
      context.beginPath()
      context.arc(targetX, groundY - 13 * scale, 6 * scale, 0, Math.PI * 2)
      context.fill()
      context.stroke()
      context.beginPath()
      context.moveTo(targetX, groundY - 7 * scale)
      context.lineTo(targetX, groundY + 5 * scale)
      context.stroke()
      context.fillStyle = '#b44832'
      context.beginPath()
      context.arc(targetX, groundY - 13 * scale, 2 * scale, 0, Math.PI * 2)
      context.fill()
      context.fillStyle = '#d8c29d'
    }
    context.restore()
  }

  private drawCampfire(
    context: CanvasRenderingContext2D,
    x: number,
    groundY: number,
    scale: number,
  ): void {
    const flicker = Math.sin(this.elapsed * 7) * 2 * scale
    context.save()
    context.strokeStyle = '#69543d'
    context.lineWidth = 2.5 * scale
    context.beginPath()
    context.moveTo(x - 8 * scale, groundY)
    context.lineTo(x + 8 * scale, groundY - 4 * scale)
    context.moveTo(x - 8 * scale, groundY - 4 * scale)
    context.lineTo(x + 8 * scale, groundY)
    context.stroke()
    context.fillStyle = '#b44832'
    context.beginPath()
    context.moveTo(x, groundY - 3 * scale)
    context.quadraticCurveTo(x - 9 * scale, groundY - 14 * scale - flicker, x, groundY - 22 * scale)
    context.quadraticCurveTo(x + 9 * scale, groundY - 13 * scale + flicker, x, groundY - 3 * scale)
    context.fill()
    context.fillStyle = '#e6b65c'
    context.beginPath()
    context.moveTo(x, groundY - 4 * scale)
    context.quadraticCurveTo(x - 4 * scale, groundY - 12 * scale - flicker, x, groundY - 17 * scale)
    context.quadraticCurveTo(x + 5 * scale, groundY - 11 * scale + flicker, x, groundY - 4 * scale)
    context.fill()
    context.restore()
  }

  private drawSpeechBubble(
    context: CanvasRenderingContext2D,
    x: number,
    y: number,
    scale: number,
    text: string,
    remaining: number,
  ): void {
    const fontSize = Math.max(9, 10 * scale)
    const maxTextWidth = Math.max(112, 150 * scale)
    const padding = Math.max(5, 6 * scale)
    const lineHeight = fontSize * 1.25
    const lines: string[] = []

    context.save()
    context.font = `${fontSize}px Georgia, serif`
    let line = ''
    for (const word of text.split(/\s+/)) {
      const candidate = line ? `${line} ${word}` : word
      if (line && context.measureText(candidate).width > maxTextWidth) {
        lines.push(line)
        line = word
      } else {
        line = candidate
      }
    }
    if (line) lines.push(line)

    const textWidth = Math.max(
      0,
      ...lines.map((item) => context.measureText(item).width),
    )
    const width = textWidth + padding * 2
    const height = lines.length * lineHeight + padding * 2
    const left = x - width / 2
    const top = Math.max(3, y - 64 * scale - height)
    const bottom = top + height

    context.globalAlpha = Math.min(1, remaining / 0.3)
    context.fillStyle = '#fffaf0'
    context.strokeStyle = '#594a39'
    context.lineWidth = Math.max(1, scale)
    context.fillRect(left, top, width, height)
    context.strokeRect(left, top, width, height)

    context.beginPath()
    context.moveTo(x - 5 * scale, bottom - 1)
    context.lineTo(x, bottom + 5 * scale)
    context.lineTo(x + 5 * scale, bottom - 1)
    context.closePath()
    context.fill()
    context.stroke()

    context.fillStyle = '#493c2e'
    context.textAlign = 'center'
    context.textBaseline = 'top'
    lines.forEach((item, index) => {
      context.fillText(
        item,
        x,
        top + padding + index * lineHeight,
        maxTextWidth,
      )
    })
    context.restore()
  }

  private drawPerson(
    context: CanvasRenderingContext2D,
    person: CampNPC,
    x: number,
    y: number,
    scale: number,
  ): void {
    const r = 17 * scale
    const swing = person.walking ? Math.sin(person.phase * 9) : 0
    const walk = swing * r * 0.12
    const outline = '#493c2e'
    const lineW = Math.max(1.5, 2 * scale)

    const tunicColors = ['#6f8fa8', '#a8794f', '#7d9b6b', '#b0856a']
    const tunic =
      person.role === 'king'
        ? '#6b3fa0'
        : person.role === 'guard'
          ? '#6c7a89'
          : tunicColors[person.index % tunicColors.length]!
    const skin = '#f0cfa8'

    // Ground shadow (not mirrored, drawn before the flip)
    context.save()
    context.translate(x, y)
    context.fillStyle = 'rgba(0, 0, 0, 0.15)'
    context.beginPath()
    context.ellipse(0, r * 1.95, r * 0.9, r * 0.22, 0, 0, Math.PI * 2)
    context.fill()

    context.scale(person.facing, 1)
    context.lineJoin = 'round'
    context.lineCap = 'round'
    context.lineWidth = lineW
    context.strokeStyle = outline

    // Royal cape (behind body)
    if (person.role === 'king') {
      context.fillStyle = '#9e2a2b'
      context.beginPath()
      context.moveTo(-r * 0.1, -r * 0.35)
      context.lineTo(-r * 1.15 - walk * 0.6, r * 1.25)
      context.lineTo(-r * 0.15, r * 1.1)
      context.closePath()
      context.fill()
      context.stroke()
    }

    // Back arm
    context.beginPath()
    context.moveTo(-r * 0.3, r * 0.35)
    context.lineTo(-r * 0.45 - walk, r * 1.0)
    context.stroke()

    // Legs
    context.beginPath()
    context.moveTo(-r * 0.2, r * 1.05)
    context.lineTo(-r * 0.25 + walk * 1.5, r * 1.9)
    context.moveTo(r * 0.2, r * 1.05)
    context.lineTo(r * 0.25 - walk * 1.5, r * 1.9)
    context.stroke()

    // Torso
    context.fillStyle = tunic
    context.beginPath()
    context.moveTo(-r * 0.4, r * 0.15)
    context.lineTo(r * 0.4, r * 0.15)
    context.lineTo(r * 0.5, r * 1.1)
    context.lineTo(-r * 0.5, r * 1.1)
    context.closePath()
    context.fill()
    context.stroke()

    // King: gold belt
    if (person.role === 'king') {
      context.fillStyle = '#eab308'
      context.fillRect(-r * 0.5, r * 0.65, r * 1.0, r * 0.14)
    }

    // Head
    context.fillStyle = skin
    context.beginPath()
    context.arc(0, -r * 0.75, r * 0.95, 0, Math.PI * 2)
    context.fill()
    context.stroke()

    // Guard helmet
    if (person.role === 'guard') {
      context.fillStyle = '#9aa5b1'
      context.beginPath()
      context.arc(0, -r * 0.85, r * 0.98, Math.PI, Math.PI * 2)
      context.closePath()
      context.fill()
      context.stroke()
    }

    // Eyes (facing +x because the context is mirrored by facing)
    context.fillStyle = outline
    context.beginPath()
    context.arc(r * 0.25, -r * 0.7, r * 0.1, 0, Math.PI * 2)
    context.arc(r * 0.6, -r * 0.7, r * 0.1, 0, Math.PI * 2)
    context.fill()

    // Front arm
    context.beginPath()
    context.moveTo(r * 0.3, r * 0.35)
    context.lineTo(r * 0.5 + walk, r * 1.0)
    context.stroke()

    if (person.role === 'king') {
      // Gold crown
      const crownY = -r * 1.72
      context.fillStyle = '#eab308'
      context.beginPath()
      context.moveTo(-r * 0.55, crownY)
      context.lineTo(-r * 0.65, crownY - r * 0.45)
      context.lineTo(-r * 0.25, crownY - r * 0.2)
      context.lineTo(0, crownY - r * 0.52)
      context.lineTo(r * 0.25, crownY - r * 0.2)
      context.lineTo(r * 0.65, crownY - r * 0.45)
      context.lineTo(r * 0.55, crownY)
      context.closePath()
      context.fill()
      context.stroke()
    } else if (person.role === 'guard') {
      // Spear held in front hand
      const handX = r * 0.5 + walk
      context.strokeStyle = '#6b4f2f'
      context.beginPath()
      context.moveTo(handX, r * 1.9)
      context.lineTo(handX, -r * 2.3)
      context.stroke()
      context.fillStyle = '#c9d1d9'
      context.strokeStyle = outline
      context.beginPath()
      context.moveTo(handX, -r * 2.8)
      context.lineTo(handX - r * 0.2, -r * 2.3)
      context.lineTo(handX + r * 0.2, -r * 2.3)
      context.closePath()
      context.fill()
      context.stroke()
    } else if (person.carryingSupplies) {
      // Supply crate carried in front
      const bx = r * 0.45
      const by = r * 0.25
      context.fillStyle = '#ad8c62'
      context.fillRect(bx, by, r * 0.9, r * 0.8)
      context.strokeRect(bx, by, r * 0.9, r * 0.8)
      context.beginPath()
      context.moveTo(bx, by + r * 0.4)
      context.lineTo(bx + r * 0.9, by + r * 0.4)
      context.stroke()
    }

    context.restore()
  }
}
