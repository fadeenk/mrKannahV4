import React, { type ComponentProps, type JSX } from "react";

type HeadingProps = ComponentProps<"h2"> & { as: "h1" | "h2" | "h3" | "h4" };

export default function Heading({ as: Tag, ...rest }: HeadingProps): JSX.Element {
  return <Tag {...rest} />;
}
