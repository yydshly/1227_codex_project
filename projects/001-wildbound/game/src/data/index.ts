import { ancient } from './ancient'
import { sky } from './sky'
import { ocean } from './ocean'
import { tundra } from './tundra'
import { savanna } from './savanna'
import type { World, Realm } from './types'
export const worlds: World[] = [savanna, tundra, ocean, sky, ancient]
export const realm = (id: Realm) => worlds.find((w) => w.id === id) ?? worlds[0]
export const species = Object.fromEntries(worlds.flatMap((w) => w.animals).map((a) => [a.id, a]))
export const starters = (w: World) => w.animals.slice(0, 4)
