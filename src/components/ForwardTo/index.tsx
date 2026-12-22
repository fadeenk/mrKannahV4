import type { JSX } from "react";
import { Redirect, useLocation } from "@docusaurus/router";
import useBaseUrl from "@docusaurus/useBaseUrl";
import NoIndex from "@site/src/components/NoIndex";

type ForwardToProps = {
  /** Site path of the page that took over this route. */
  to: string;
};

/** Page body for a retired route. The query and hash go along, so UTM tags on old links survive. */
export default function ForwardTo({ to }: ForwardToProps): JSX.Element {
  const { search, hash } = useLocation();
  const pathname = useBaseUrl(to);
  return (
    <>
      <NoIndex />
      <Redirect to={{ pathname, search, hash }} />
    </>
  );
}
