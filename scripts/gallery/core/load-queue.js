// Progressive loading order (ADR-010). Pure: the neighbour function is injected.

/**
 * Order in which to load rooms: the current room, then rooms by shortest doorway
 * distance (breadth-first), ties ascending. Unreachable rooms follow, ascending.
 * @param {number} currentIndex Room the visitor is in.
 * @param {number} roomCount Total number of rooms.
 * @param {(index: number) => number[]} neighbours Rooms joined to `index` by a doorway.
 * @returns {number[]} Every room index exactly once.
 */
export function loadOrder(currentIndex, roomCount, neighbours) {
  const seen = new Set([currentIndex]);
  const order = [currentIndex];
  for (let head = 0; head < order.length; head++) {
    const next = [...neighbours(order[head])]
      .filter((i) => i >= 0 && i < roomCount && !seen.has(i))
      .sort((a, b) => a - b);
    for (const i of next) {
      seen.add(i);
      order.push(i);
    }
  }
  for (let i = 0; i < roomCount; i++) {
    if (!seen.has(i)) order.push(i);
  }
  return order;
}

/**
 * Move a room to the front of a load order (click-to-fly).
 * @param {number[]} order Current load order.
 * @param {number} index Room to load next.
 * @returns {number[]} New array with `index` first and the rest in original order.
 */
export function prioritize(order, index) {
  return [index, ...order.filter((i) => i !== index)];
}
