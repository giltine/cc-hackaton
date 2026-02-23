import type { ComponentType } from "react";

import type { TileDetailProps } from "@/lib/types/health";
import { ArdiDaemonDetail } from "./ArdiDaemonDetail";
import { ArdiCrmDetail } from "./ArdiCrmDetail";
import { GenericTileDetail } from "./GenericTileDetail";

export const tileDetailRegistry: Record<
  string,
  ComponentType<TileDetailProps>
> = {
  "ardi-daemon": ArdiDaemonDetail,
  "ardi-crm": ArdiCrmDetail,
};

export { GenericTileDetail };
