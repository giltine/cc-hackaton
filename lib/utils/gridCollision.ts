interface TilePosition {
  _id: string;
  gridX: number;
  gridY: number;
  width: number;
  height: number;
}

export function isValidPosition(
  tileId: string,
  newX: number,
  newY: number,
  tileWidth: number,
  tileHeight: number,
  allTiles: TilePosition[],
  gridColumns: number,
  gridRows: number,
): boolean {
  if (newX < 0 || newY < 0) return false;
  if (newX + tileWidth > gridColumns) return false;
  if (newY + tileHeight > gridRows) return false;

  for (const other of allTiles) {
    if (other._id === tileId) continue;

    const overlapsX =
      newX < other.gridX + other.width && newX + tileWidth > other.gridX;
    const overlapsY =
      newY < other.gridY + other.height && newY + tileHeight > other.gridY;

    if (overlapsX && overlapsY) return false;
  }

  return true;
}
