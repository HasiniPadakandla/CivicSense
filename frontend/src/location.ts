import type { Point } from './api'

export async function currentPoint(): Promise<Point> {
  if (!navigator.geolocation)
    throw new Error('Geolocation is unavailable. Enter coordinates or place a pin.')
  const position = await new Promise<GeolocationPosition>((resolve, reject) =>
    navigator.geolocation.getCurrentPosition(
      resolve,
      () =>
        reject(new Error('Location access failed. Enter coordinates or place a pin.')),
      { timeout: 9000 },
    ),
  )
  return [position.coords.latitude, position.coords.longitude]
}
