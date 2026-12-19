import { createFindNearestPolyResult, DEFAULT_QUERY_FILTER, findNearestPoly, type Vec3 } from 'navcat'
import { crowd, generateSoloNavMesh, pathCorridor } from 'navcat/blocks'
import { floorPlan, obstacles } from './layout'

// Cut the floor at the same obstacle edges that constrain the player.
// The mesh generator erodes the remaining rectangles by the visitor radius.
function hallMesh() {
  const [cx, cz, w, d] = floorPlan[0]
  function cuts(axis: number, center: number, size: number) {
    const min = center - size / 2,
      max = center + size / 2
    const edges = new Set([min, max])
    for (const box of obstacles) {
      const half = box[axis + 2] / 2
      for (const edge of [box[axis] - half, box[axis] + half]) {
        if (min < edge && edge < max) edges.add(edge)
      }
    }
    return [...edges].sort((a, b) => a - b)
  }
  const xs = cuts(0, cx, w),
    zs = cuts(1, cz, d)
  const positions: number[] = [],
    indices: number[] = []
  for (const z of zs) for (const x of xs) positions.push(x, 0, z)
  for (let j = 1; j < zs.length; j++) {
    for (let i = 1; i < xs.length; i++) {
      const x = (xs[i - 1] + xs[i]) / 2,
        z = (zs[j - 1] + zs[j]) / 2
      if (
        obstacles.some(
          ([a, b, width, depth]) => Math.abs(a - x) < width / 2 && Math.abs(b - z) < depth / 2,
        )
      )
        continue
      const n = j * xs.length + i,
        m = n - xs.length
      indices.push(m - 1, n - 1, n, m - 1, n, m)
    }
  }
  return generateSoloNavMesh(
    { positions, indices },
    {
      cellSize: 0.05,
      cellHeight: 0.05,
      walkableRadiusWorld: 0.4,
      walkableRadiusVoxels: 8,
      walkableClimbWorld: 0.1,
      walkableClimbVoxels: 2,
      walkableHeightWorld: 1.8,
      walkableHeightVoxels: 36,
      walkableSlopeAngleDegrees: 45,
      borderSize: 0,
      minRegionArea: 8,
      mergeRegionArea: 20,
      maxSimplificationError: 0.45,
      maxEdgeLength: 24,
      maxVerticesPerPoly: 6,
      detailSampleDistance: 0.48,
      detailSampleMaxError: 0.05,
    },
  ).navMesh
}

const flags = crowd.CrowdUpdateFlags
const steering =
  flags.ANTICIPATE_TURNS |
  flags.OBSTACLE_AVOIDANCE |
  flags.SEPARATION |
  flags.OPTIMIZE_VIS |
  flags.OPTIMIZE_TOPO
const params = {
  radius: 0.31,
  height: 1.76,
  maxAcceleration: 2.35,
  maxSpeed: 1.22,
  collisionQueryRange: 2.45,
  separationWeight: 0.75,
  updateFlags: steering,
  queryFilter: DEFAULT_QUERY_FILTER,
}

export function navigation() {
  const mesh = hallMesh()
  const simulation = crowd.create(0.48)
  function nearest(x: number, z: number) {
    return findNearestPoly(
      createFindNearestPolyResult(),
      mesh,
      [x, 0, z],
      [0.65, 0.5, 0.65],
      DEFAULT_QUERY_FILTER,
    )
  }
  // The player is externally controlled, but participates in local avoidance.
  let playerId: string | undefined
  function update(dt: number, x: number, z: number) {
    const point = nearest(x, z)
    if (point.success) {
      playerId ??= crowd.addAgent(simulation, mesh, point.position, {
        ...params,
        radius: 0.46,
        updateFlags: 0,
      })
      const player = simulation.agents[playerId]
      pathCorridor.reset(player.corridor, point.nodeRef, point.position)
      player.position = point.position
      player.velocity.fill(0)
      crowd.requestMoveVelocity(simulation, playerId, [0, 0, 0])
    } else if (playerId) {
      crowd.removeAgent(simulation, playerId)
      playerId = undefined
    }
    crowd.update(simulation, mesh, dt)
  }
  function add(start: Vec3, speed: number) {
    const id = crowd.addAgent(simulation, mesh, start, { ...params, maxSpeed: speed })
    const agent = simulation.agents[id]
    if (agent.state !== crowd.AgentState.WALKING) throw new Error('Visitor spawn outside the hall')
    return {
      agent,
      go(x: number, z: number) {
        const target = nearest(x, z)
        if (!target.success) throw new Error('Unreachable visitor destination at ' + x + ', ' + z)
        agent.updateFlags = steering
        crowd.requestMoveTarget(simulation, id, target.nodeRef, target.position)
      },
      stop() {
        agent.updateFlags = 0
        crowd.requestMoveVelocity(simulation, id, [0, 0, 0])
      },
      arrived: () => crowd.isAgentAtTarget(simulation, id, 0.32),
      remove: () => crowd.removeAgent(simulation, id),
    }
  }
  return { add, update }
}
