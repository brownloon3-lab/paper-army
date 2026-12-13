import type { BattlefieldSize } from './types'

export const CAMP_BOUNDARY_X_RATIO = 0.33

type Waypoint = {
  x: number
  y: number
}

type CampBehavior =
  | 'patrolling'
  | 'entering'
  | 'sheltered'
  | 'exiting'
  | 'returning'

type CampNPC = {
  index: number
  role: 'civilian' | 'guard' | 'king'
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
  pauseTime: number
  waiting: boolean
  walking: boolean
}

type CampLayout = {
  scale: number
  wallX: number
  castleLeft: number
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
  pauseTime: 0,
  waiting: false,
  walking: false,
})

export class CampEnvironment {
  private readonly people: CampNPC[] = [
    makeNPC(0, 'civilian', 24, false, 0.2),
    makeNPC(1, 'civilian', 19, true, 1.1),
    makeNPC(2, 'civilian', 22, false, 2.4),
    makeNPC(3, 'civilian', 20, true, 3.2),
    makeNPC(4, 'guard', 23, false, 4.5),
    makeNPC(5, 'guard', 26, false, 5.7),
    makeNPC(6, 'guard', 21, false, 6.8),
    makeNPC(7, 'king', 18, true, 7.9),
  ]

  private elapsed = 0
  private initialized = false
  private warActive = false
  private alerted = false
  private returningToPatrol = false
  private shelterQueueIndex = 0
  private exitQueueIndex = 0

  update(
    deltaSeconds: number,
    size: BattlefieldSize,
    warActive: boolean,
  ): void {
    const layout = this.getLayout(size)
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

    for (const person of this.people) {
      if (person.behavior === 'patrolling') {
        person.dailyRoute = this.getPatrolRoute(person.index, layout)
        person.route = person.dailyRoute
      }
      this.updatePerson(person, deltaSeconds, layout)
    }
    this.separatePeople(layout)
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

  reset(size: BattlefieldSize): void {
    this.warActive = false
    this.alerted = false
    this.returningToPatrol = false
    this.shelterQueueIndex = 0
    this.exitQueueIndex = 0
    this.initialized = false
    for (const person of this.people) {
      person.behavior = 'patrolling'
      person.hidden = false
      person.shelterOrder = -1
      person.hasClearedCastle = false
      person.pauseTime = 0
      person.waiting = false
      person.walking = false
    }
    this.initialize(this.getLayout(size))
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
      layout.wallX - 70 * layout.scale,
      layout.groundY - 50 * layout.scale,
      layout.scale,
    )
    this.drawTrainingTargets(
      context,
      layout.wallX - 225 * layout.scale,
      layout.castleTop - 12 * layout.scale,
      layout.scale,
    )
    this.drawCampfire(
      context,
      layout.wallX - 65 * layout.scale,
      layout.groundY - 5 * layout.scale,
      layout.scale,
    )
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
        person.x * layout.wallX,
        person.y * layout.height,
        layout.scale,
      )
    }
  }

  private getLayout(size: BattlefieldSize): CampLayout {
    const scale = Math.min(size.width / 900, size.height / 560)
    const castleLeft = Math.max(18, size.width * 0.035)
    const groundY = size.height * 0.77
    const castleTop = groundY - 190 * scale
    return {
      scale,
      wallX: size.width * CAMP_BOUNDARY_X_RATIO,
      castleLeft,
      castleTop,
      gateX: castleLeft + 85 * scale,
      groundY,
      height: size.height,
    }
  }

  private initialize(layout: CampLayout): void {
    if (this.initialized) return
    this.initialized = true
    for (const person of this.people) {
      person.dailyRoute = this.getPatrolRoute(person.index, layout)
      person.route = person.dailyRoute
      const startIndex = person.index % person.dailyRoute.length
      const start = person.dailyRoute[startIndex]
      if (!start) continue
      person.x = start.x
      person.y = start.y
      person.routeIndex = (startIndex + 1) % person.dailyRoute.length
    }
  }

private getPatrolRoute(index: number, layout: CampLayout): Waypoint[] {
    if (this.people[index]?.role === 'king') {
      const topY = Math.max(55 * layout.scale, layout.castleTop - 25 * layout.scale)
      const bottomY = layout.groundY + 45 * layout.scale
      const leftX = layout.castleLeft + 25 * layout.scale
      const rightX = layout.wallX - 95 * layout.scale
      return [
        this.toCampPoint(layout, leftX, topY),
        this.toCampPoint(layout, rightX, topY),
        this.toCampPoint(layout, rightX, bottomY),
        this.toCampPoint(layout, leftX, bottomY),
      ]
    }

    const upperY = 50 * layout.scale
    const lowerY = Math.min(
      layout.height - 28 * layout.scale,
      layout.groundY + 100 * layout.scale,
    )
    const leftX = Math.max(
      18 * layout.scale,
      layout.castleLeft - 17 * layout.scale,
    )
    const rightX = layout.wallX - 28 * layout.scale
    const route = [
      this.toCampPoint(layout, leftX, upperY),
      this.toCampPoint(layout, rightX, upperY),
      this.toCampPoint(layout, rightX, lowerY),
      this.toCampPoint(layout, leftX, lowerY),
    ]
    const startIndex = index % route.length
    return [...route.slice(startIndex), ...route.slice(0, startIndex)]
  }

  private beginEvacuation(layout: CampLayout): void {
    this.alerted = true
    this.returningToPatrol = false
    this.shelterQueueIndex = 0
    this.exitQueueIndex = 0

    for (const [order, person] of this.people.entries()) {
      const entranceX =
        layout.gateX + ((order % 3) - 1) * 12 * layout.scale
      const entranceY = layout.groundY + 28 * layout.scale
      const innerY = layout.groundY - 42 * layout.scale
      person.behavior = 'entering'
      person.shelterOrder = order
      person.hidden = false
      person.hasClearedCastle = false
      person.routeIndex = 0
      person.pauseTime = 0
      person.waiting = false
      person.route = [
        this.toCampPoint(layout, entranceX, entranceY),
        this.toCampPoint(layout, entranceX, layout.groundY - 6 * layout.scale),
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
      x: worldX / layout.wallX,
      y: worldY / layout.height,
    }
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
    const patrolStartY = patrolStart.y * layout.height
    person.route = [
      this.toCampPoint(layout, layout.gateX, layout.groundY - 6 * layout.scale),
      this.toCampPoint(
        layout,
        layout.gateX + 18 * layout.scale,
        layout.groundY + 32 * layout.scale,
      ),
      this.toCampPoint(
        layout,
        layout.wallX - 48 * layout.scale,
        layout.groundY + 50 * layout.scale,
      ),
      this.toCampPoint(
        layout,
        layout.wallX - 48 * layout.scale,
        patrolStartY,
      ),
      patrolStart,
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
    const dx = (target.x - person.x) * layout.wallX
    const dy = (target.y - person.y) * layout.height
    const distance = Math.hypot(dx, dy)

    if (distance < 3 * layout.scale) {
      person.x = target.x
      person.y = target.y
      this.onWaypointReached(person, layout)
      return
    }

    person.walking = true
    if (Math.abs(dx) > 0.1) person.facing = dx < 0 ? -1 : 1
    const running = person.behavior !== 'patrolling'
    const speed = person.speed * layout.scale * (running ? 1.8 : 1)
    const movement = Math.min(distance, speed * deltaSeconds)
    person.x += (dx / distance) * movement / layout.wallX
    person.y += (dy / distance) * movement / layout.height
    const horizontalMargin = (18 * layout.scale) / layout.wallX
    person.x = Math.max(horizontalMargin, Math.min(1 - horizontalMargin, person.x))
    const verticalMargin = (28 * layout.scale) / layout.height
    person.y = Math.max(
      verticalMargin,
      Math.min(1 - verticalMargin, person.y),
    )
  }

  private onWaypointReached(person: CampNPC, layout: CampLayout): void {
    person.walking = false
    if (person.behavior === 'patrolling') {
      person.waiting = true
      person.pauseTime = 0.6 + ((person.phase + person.routeIndex) % 1.4)
      return
    }

    person.routeIndex += 1
    if (person.behavior === 'exiting' && person.routeIndex === 4) {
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

  private separatePeople(layout: CampLayout): void {
    const minimumDistance = 34 * layout.scale
    const horizontalMargin = (18 * layout.scale) / layout.wallX
    for (let leftIndex = 0; leftIndex < this.people.length; leftIndex += 1) {
      const left = this.people[leftIndex]
      if (!left || left.hidden || left.behavior === 'sheltered') continue
      for (let rightIndex = leftIndex + 1; rightIndex < this.people.length; rightIndex += 1) {
        const right = this.people[rightIndex]
        if (!right || right.hidden || right.behavior === 'sheltered') continue
        const dx = (right.x - left.x) * layout.wallX
        const dy = (right.y - left.y) * layout.height
        const distance = Math.hypot(dx, dy)
        if (distance >= minimumDistance) continue

        const angle =
          distance > 0
            ? Math.atan2(dy, dx)
            : ((leftIndex + rightIndex) % 8) * (Math.PI / 4)
        const offset = (minimumDistance - distance) / 2
        const offsetX = Math.cos(angle) * offset / layout.wallX
        const offsetY = Math.sin(angle) * offset / layout.height
        const verticalMargin = (28 * layout.scale) / layout.height
        left.x = Math.max(horizontalMargin, Math.min(1 - horizontalMargin, left.x - offsetX))
        left.y = Math.max(verticalMargin, Math.min(1 - verticalMargin, left.y - offsetY))
        right.x = Math.max(horizontalMargin, Math.min(1 - horizontalMargin, right.x + offsetX))
        right.y = Math.max(verticalMargin, Math.min(1 - verticalMargin, right.y + offsetY))
      }
    }
  }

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
