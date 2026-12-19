import { MathUtils, Vector3 } from 'three'

export const secondsPerHour = 25
const { smoothstep } = MathUtils

// A ten-minute day, starting with the sun low in the hall's west windows.
// +X is west. The tilt keeps the midday sun to the south of the venue.
export function solarTime(seconds: number) {
  const hour = (17 + seconds / secondsPerHour) % 24
  const angle = ((hour - 6) * Math.PI) / 12
  const height = Math.sin(angle)
  const direction = new Vector3(-Math.cos(angle), 0.81 * height, -0.26 - 0.59 * height).normalize()
  const elevation = direction.y
  return {
    minute: Math.floor(hour * 60),
    direction,
    // The disc disappears first, then the last glow on the horizon.
    beam: smoothstep(elevation, 0, 0.145),
    dusk: 1 - smoothstep(elevation, 0.035, 0.29),
    night: 1 - smoothstep(elevation, -0.29, -0.01),
    day: smoothstep(elevation, 0.23, 0.55),
  }
}
