import type { ComponentProps } from "react";
import React from "react";

const Icon = (props: ComponentProps<"svg">) => <svg {...props} />;
export {
  Icon as ChevronDownOutline,
  Icon as ChevronRightOutline,
  Icon as MoreHorizontalOutline,
  Icon as InfoOutline,
  Icon as SearchOutline,
  Icon as TickOutline,
};
