import React, { type ComponentProps, type JSX } from "react";

export default function Link({ to, href, ...rest }: ComponentProps<"a"> & { to?: string }): JSX.Element {
  return <a href={to ?? href} {...rest} />;
}
