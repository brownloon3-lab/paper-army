import type { BattlefieldSize } from './types'

export const CAMP_BOUNDARY_X_RATIO = 0.335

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
  role: 'civilian' | 'guard'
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
    const radius = 17 * scale
    const walk = person.walking
      ? Math.sin(person.phase * 9) * radius * 0.12
      : 0
    context.save()
    context.translate(x, y)
    context.scale(person.facing, 1)
    context.strokeStyle = '#25221f'
    context.fillStyle = '#e8edf0'
    context.lineWidth = Math.max(2, 3 * scale)
    context.lineCap = 'round'
    context.lineJoin = 'round'
    context.beginPath()
    context.arc(0, -radius * 1.15, radius * 0.72, 0, Math.PI * 2)
    context.fill()
    context.stroke()
    context.fillStyle = '#28688a'
    context.beginPath()
    context.arc(-radius * 0.28, -radius * 1.25, 2 * scale, 0, Math.PI * 2)
    context.arc(radius * 0.28, -radius * 1.25, 2 * scale, 0, Math.PI * 2)
    context.fill()

    context.strokeStyle = '#25221f'
    context.beginPath()
    context.moveTo(0, -radius * 0.45)
    context.lineTo(0, radius * 0.78)
    context.moveTo(0, -radius * 0.1)
    context.lineTo(-radius * 0.9, radius * 0.35)
    context.moveTo(0, -radius * 0.1)
    context.lineTo(radius * 0.82 + walk, radius * 0.42)
    context.moveTo(0, radius * 0.78)
    context.lineTo(-radius * 0.7 + walk, radius * 1.55)
    context.moveTo(0, radius * 0.78)
    context.lineTo(radius * 0.72 - walk, radius * 1.55)
    context.stroke()

    if (person.role === 'guard') {
      context.strokeStyle = '#494138'
      context.beginPath()
      context.moveTo(radius * 0.72, -radius * 1.1)
      context.lineTo(radius * 0.72, radius * 1.45)
      context.stroke()
      context.fillStyle = '#b44832'
      context.beginPath()
      context.moveTo(radius * 0.72, -radius * 1.1)
      context.lineTo(radius * 1.18, -radius * 0.9)
      context.lineTo(radius * 0.72, -radius * 0.72)
      context.closePath()
      context.fill()
    } else if (person.carryingSupplies) {
      context.fillStyle = '#b18b5f'
      context.strokeStyle = '#493c2e'
      context.fillRect(radius * 0.52, -radius * 0.08, radius * 0.75, radius * 0.72)
      context.strokeRect(radius * 0.52, -radius * 0.08, radius * 0.75, radius * 0.72)
    }
    context.restore()
  }
}
