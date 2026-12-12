import type {
  Point,
  RecognizedDrawing,
  SoldierType,
  Stroke,
} from './types'

export type RecognitionConfig = {
  minimumSize: number
  minimumConfidence: number
  resampleCount: number
}

export const DEFAULT_RECOGNITION_CONFIG: RecognitionConfig = {
  minimumSize: 38,
  minimumConfidence: 0.58,
  resampleCount: 72,
}

type Bounds = {
  width: number
  height: number
  centerX: number
  centerY: number
}

type Candidate = {
  drawing: RecognizedDrawing
  confidence: number
}

export class DrawingRecognizer {
  private readonly config: RecognitionConfig

  constructor(config = DEFAULT_RECOGNITION_CONFIG) {
    this.config = config
  }

  recognize(
    stroke: Stroke,
    selectedType?: SoldierType,
    scale = 1,
  ): RecognizedDrawing | null {
    if (stroke.tool !== 'pencil' || stroke.points.length < 8) return null

    const bounds = this.getBounds(stroke.points)
    const minimumSize = this.config.minimumSize * scale
    if (Math.max(bounds.width, bounds.height) < minimumSize) {
      return null
    }

    const closed = this.isClosed(stroke.points, bounds)
    const verticalAspectRatio =
      bounds.height / Math.max(1, bounds.width)
    const first = stroke.points[0]
    const last = stroke.points.at(-1)
    if (
      !closed &&
      first &&
      last &&
      verticalAspectRatio >= 2 &&
      Math.hypot(last.x - first.x, last.y - first.y) /
        Math.max(1, this.getPathLength(stroke.points)) >=
        0.9
    ) {
      return null
    }

    const aspectRatio = bounds.width / Math.max(1, bounds.height)
    if (
      !closed &&
      stroke.points.length >= 8 &&
      bounds.width >= minimumSize * 1.5 &&
      aspectRatio >= 1.3
    ) {
      return { kind: 'fence' }
    }
    const normalized = this.normalize(
      this.resample(stroke.points, this.config.resampleCount),
      bounds,
    )
    const corners = this.getCorners(normalized)
    const directionChanges = this.countDirectionChanges(normalized)
    const pathLength = this.getPathLength(normalized)
    const candidates: Candidate[] = []

    if (closed) {
      const aspect = bounds.width / Math.max(1, bounds.height)
      const compactness = this.getCompactness(normalized)
      const squareScore = this.getSquareScore(normalized)
      const diamondScore = this.getDiamondScore(normalized)
      const starScore = this.getStarScore(normalized, corners)
      const triangleScore = this.getTriangleScore(normalized, corners)
      const triangleSquarePenalty =
        squareScore > 0.68 ? 1 - (squareScore - 0.68) * 0.9 : 1

      candidates.push(
        this.candidate(
          'swordsman',
          compactness * (corners.length <= 2 ? 1 : 0.25),
        ),
        this.candidate(
          'spearman',
          triangleScore *
            triangleSquarePenalty *
            (aspect > 0.72 && aspect < 1.4 ? 1 : 0.75),
        ),
        this.candidate(
          'shield-guard',
          Math.max(
            squareScore * (diamondScore < 0.72 ? 1 : 0.72),
            this.score(corners.length, 4, 0.24) *
              squareScore *
              (diamondScore < 0.72 ? 1 : 0.4),
          ),
        ),
        this.candidate(
          'medic',
          this.score(corners.length, 4, 0.24) *
            diamondScore *
            (diamondScore > 0.72 ? 1 : 0.45),
        ),
        this.candidate(
          'commander',
          starScore * (pathLength > 3.1 ? 1 : 0.65),
        ),
      )
    } else {
      const vScore = this.getVScore(normalized, corners)
      const lightningScore = this.getLightningScore(
        normalized,
        corners,
        directionChanges,
      )
      const plusScore = this.getPlusScore(normalized, corners)
      const sScore = this.getSScore(normalized, corners, directionChanges)

      candidates.push(
        this.candidate('archer', vScore),
        this.candidate('berserker', lightningScore),
        this.candidate('engineer', plusScore),
        this.candidate('ink-farmer', sScore),
      )
    }

    const best = candidates.sort(
      (left, right) => right.confidence - left.confidence,
    )[0]
    const selectedCandidate = selectedType
      ? candidates.find(
          (candidate) =>
            candidate.drawing.kind === 'soldier' &&
            candidate.drawing.type === selectedType,
        )
      : undefined
    if (
      selectedCandidate &&
      selectedCandidate.confidence >= 0.38 &&
      (!best || selectedCandidate.confidence + 0.15 >= best.confidence)
    ) {
      return selectedCandidate.drawing
    }
    if (!best || best.confidence < this.config.minimumConfidence) return null
    return best.drawing
  }

  private candidate(
    type:
      | 'swordsman'
      | 'archer'
      | 'spearman'
      | 'shield-guard'
      | 'berserker'
      | 'commander'
      | 'medic'
      | 'engineer'
      | 'ink-farmer',
    confidence: number,
  ): Candidate {
    return {
      drawing: {
        kind: 'soldier',
        type,
        confidence,
      },
      confidence,
    }
  }

  private getBounds(points: Point[]): Bounds {
    const xs = points.map((point) => point.x)
    const ys = points.map((point) => point.y)
    const minX = Math.min(...xs)
    const maxX = Math.max(...xs)
    const minY = Math.min(...ys)
    const maxY = Math.max(...ys)
    return {
      width: maxX - minX,
      height: maxY - minY,
      centerX: (minX + maxX) / 2,
      centerY: (minY + maxY) / 2,
    }
  }

  private normalize(points: Point[], bounds: Bounds): Point[] {
    const scale = Math.max(bounds.width, bounds.height) || 1
    return points.map((point) => ({
      x: (point.x - bounds.centerX) / scale,
      y: (point.y - bounds.centerY) / scale,
    }))
  }

  private resample(points: Point[], count: number): Point[] {
    const distances = [0]
    for (let index = 1; index < points.length; index += 1) {
      distances.push(
        distances[index - 1] +
          Math.hypot(
            points[index].x - points[index - 1].x,
            points[index].y - points[index - 1].y,
          ),
      )
    }
    const total = distances.at(-1) ?? 0
    if (total === 0) return points

    const result: Point[] = []
    let sourceIndex = 1
    for (let index = 0; index < count; index += 1) {
      const target = (total * index) / (count - 1)
      while (
        sourceIndex < distances.length &&
        distances[sourceIndex] < target
      ) {
        sourceIndex += 1
      }
      const next = Math.min(sourceIndex, points.length - 1)
      const previous = Math.max(0, next - 1)
      const segment = distances[next] - distances[previous]
      const ratio = segment === 0 ? 0 : (target - distances[previous]) / segment
      result.push({
        x: points[previous].x + (points[next].x - points[previous].x) * ratio,
        y: points[previous].y + (points[next].y - points[previous].y) * ratio,
      })
    }
    return result
  }

  private isClosed(points: Point[], bounds: Bounds): boolean {
    const first = points[0]
    const last = points.at(-1)
    if (!first || !last) return false
    const diagonal = Math.hypot(bounds.width, bounds.height)
    return Math.hypot(first.x - last.x, first.y - last.y) / diagonal < 0.24
  }

  private getCorners(points: Point[]): Point[] {
    const corners: Point[] = []
    for (let index = 2; index < points.length - 2; index += 1) {
      const before = points[index - 2]
      const current = points[index]
      const after = points[index + 2]
      const firstAngle = Math.atan2(
        current.y - before.y,
        current.x - before.x,
      )
      const secondAngle = Math.atan2(
        after.y - current.y,
        after.x - current.x,
      )
      if (
        Math.abs(this.angleDifference(firstAngle, secondAngle)) >
        Math.PI * 0.27
      ) {
        const previous = corners.at(-1)
        if (
          !previous ||
          Math.hypot(current.x - previous.x, current.y - previous.y) > 0.12
        ) {
          corners.push(current)
        }
      }
    }
    return corners
  }

  private countDirectionChanges(points: Point[]): number {
    let changes = 0
    let previous: number | null = null
    for (let index = 1; index < points.length; index += 1) {
      const angle = Math.atan2(
        points[index].y - points[index - 1].y,
        points[index].x - points[index - 1].x,
      )
      if (
        previous !== null &&
        Math.abs(this.angleDifference(previous, angle)) > Math.PI * 0.48
      ) {
        changes += 1
      }
      previous = angle
    }
    return changes
  }

  private getPathLength(points: Point[]): number {
    let length = 0
    for (let index = 1; index < points.length; index += 1) {
      length += Math.hypot(
        points[index].x - points[index - 1].x,
        points[index].y - points[index - 1].y,
      )
    }
    return length
  }

  private getCompactness(points: Point[]): number {
    const distances = points.map((point) => Math.hypot(point.x, point.y))
    const average =
      distances.reduce((sum, value) => sum + value, 0) / distances.length
    const variance =
      distances.reduce((sum, value) => sum + (value - average) ** 2, 0) /
      distances.length
    return 1 - Math.min(1, variance * 5)
  }

  private getSquareScore(points: Point[]): number {
    const xs = points.map((point) => point.x)
    const ys = points.map((point) => point.y)
    const width = Math.max(...xs) - Math.min(...xs)
    const height = Math.max(...ys) - Math.min(...ys)
    const aspect = 1 -
      Math.min(1, Math.abs(width - height) / Math.max(width, height))
    const cornerCount = this.getCorners(points).length
    const cornerScore = this.score(cornerCount, 4, 0.12)
    const sideCoverage = points.filter(
      (point) =>
        Math.abs(point.x) > 0.32 ||
        Math.abs(point.y) > 0.32,
    ).length / points.length
    return Math.min(1, aspect * 0.42 + cornerScore * 0.35 + sideCoverage * 0.23)
  }

  private getTriangleScore(points: Point[], corners: Point[]): number {
    const xs = points.map((point) => point.x)
    const ys = points.map((point) => point.y)
    const width = Math.max(...xs) - Math.min(...xs)
    const height = Math.max(...ys) - Math.min(...ys)
    const aspect = Math.min(width, height) / Math.max(width, height)
    const cornerScore = this.score(corners.length, 3, 0.16)
    const peakCount = points.filter(
      (point) => point.y < -0.25 && Math.abs(point.x) < 0.18,
    ).length
    const baseCount = points.filter(
      (point) => point.y > 0.22 && Math.abs(point.x) > 0.18,
    ).length
    return Math.min(
      1,
      cornerScore * 0.55 +
        aspect * 0.18 +
        Math.min(1, peakCount / 8) * 0.14 +
        Math.min(1, baseCount / 14) * 0.13,
    )
  }

  private getDiamondScore(points: Point[]): number {
    const top = points.reduce((best, point) => point.y < best.y ? point : best)
    const bottom = points.reduce((best, point) => point.y > best.y ? point : best)
    const left = points.reduce((best, point) => point.x < best.x ? point : best)
    const right = points.reduce((best, point) => point.x > best.x ? point : best)
    const vertical = Math.hypot(top.x - bottom.x, top.y - bottom.y)
    const horizontal = Math.hypot(left.x - right.x, left.y - right.y)
    const balance = 1 - Math.min(1, Math.abs(vertical - horizontal) / Math.max(vertical, horizontal))
    const diagonalEdges = points.filter(
      (point) =>
        Math.abs(Math.abs(point.x) - Math.abs(point.y)) < 0.13 &&
        Math.hypot(point.x, point.y) > 0.25,
    ).length
    return Math.min(1, balance * 0.65 + diagonalEdges / 34)
  }

  private getStarScore(_points: Point[], corners: Point[]): number {
    const cornerScore = this.score(corners.length, 10, 0.11)
    const alternating = corners.filter((point, index) => {
      const next = corners[(index + 1) % corners.length]
      return next && Math.hypot(point.x - next.x, point.y - next.y) > 0.18
    }).length
    return cornerScore * Math.min(1, alternating / 7)
  }

  private getVScore(points: Point[], corners: Point[]): number {
    if (corners.length < 1 || corners.length > 3) return 0
    const apex = corners.reduce((lowest, point) =>
      point.y > lowest.y ? point : lowest,
    )
    const leftCount = points.filter((point) => point.x < apex.x).length
    const rightCount = points.filter((point) => point.x > apex.x).length
    const balance = 1 - Math.min(1, Math.abs(leftCount - rightCount) / 36)
    const endpointGap = Math.abs(points[0].y - points.at(-1)!.y)
    return balance * Math.max(0, 1 - endpointGap * 2.2)
  }

  private getLightningScore(
    points: Point[],
    corners: Point[],
    directionChanges: number,
  ): number {
    const verticalSpan = Math.max(...points.map((point) => point.y)) -
      Math.min(...points.map((point) => point.y))
    const horizontalSpan = Math.max(...points.map((point) => point.x)) -
      Math.min(...points.map((point) => point.x))
    const sharpCorners = corners.filter((corner) =>
      points.some(
        (point) =>
          Math.hypot(point.x - corner.x, point.y - corner.y) < 0.08,
      ),
    ).length
    const shapeScore = this.score(corners.length, 3, 0.18)
    const directionScore = this.score(directionChanges, 3, 0.16)
    const verticalScore = Math.min(1, verticalSpan / Math.max(0.1, horizontalSpan))
    return shapeScore * directionScore * verticalScore * Math.min(1, sharpCorners / 2)
  }

  private getPlusScore(points: Point[], corners: Point[]): number {
    const horizontal = points.filter(
      (point) => Math.abs(point.y) < 0.08 && Math.abs(point.x) > 0.25,
    ).length
    const vertical = points.filter(
      (point) => Math.abs(point.x) < 0.08 && Math.abs(point.y) > 0.25,
    ).length
    const center = points.filter(
      (point) => Math.hypot(point.x, point.y) < 0.12,
    ).length
    const cornerScore = this.score(corners.length, 4, 0.18)
    return (
      Math.min(1, (horizontal + vertical) / 26 + center / 5) *
      cornerScore
    )
  }

  private getSScore(
    points: Point[],
    corners: Point[],
    _directionChanges: number,
  ): number {
    const smoothTurns =
      corners.length <= 1
        ? 1
        : corners.length <= 3
          ? 0.55
          : 0.1
    const quarterPositions = [0, 0.25, 0.5, 0.75, 1].map(
      (fraction) => points[Math.floor((points.length - 1) * fraction)].x,
    )
    let reversals = 0
    let previousDirection = 0
    for (let index = 1; index < quarterPositions.length; index += 1) {
      const direction = Math.sign(
        quarterPositions[index] - quarterPositions[index - 1],
      )
      if (
        previousDirection !== 0 &&
        direction !== 0 &&
        direction !== previousDirection
      ) {
        reversals += 1
      }
      if (direction !== 0) previousDirection = direction
    }
    const reversalScore = this.score(reversals, 2, 0.35)
    const horizontalSpan =
      Math.max(...points.map((point) => point.x)) -
      Math.min(...points.map((point) => point.x))
    const verticalSpan =
      Math.max(...points.map((point) => point.y)) -
      Math.min(...points.map((point) => point.y))
    const proportion = Math.min(
      1,
      verticalSpan / Math.max(0.1, horizontalSpan),
    )
    return smoothTurns * reversalScore * proportion
  }

  private score(value: number, target: number, tolerance: number): number {
    return Math.max(0, 1 - Math.abs(value - target) * tolerance)
  }

  private angleDifference(first: number, second: number): number {
    let difference = second - first
    while (difference > Math.PI) difference -= Math.PI * 2
    while (difference < -Math.PI) difference += Math.PI * 2
    return difference
  }
}
