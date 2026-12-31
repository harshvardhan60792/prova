import type { HTMLAttributes } from "react";

/** A floating frosted panel. All of its look lives in the .glass rule in globals.css. */
export default function Glass({ className = "", ...rest }: HTMLAttributes<HTMLDivElement>) {
  return <div className={`glass ${className}`} {...rest} />;
}
