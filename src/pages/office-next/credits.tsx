import type { JSX } from "react";
import Link from "@docusaurus/Link";
import Layout from "@theme/Layout";
import NoIndex from "@site/src/components/NoIndex";
import {
  CC0_CREDITS,
  CC_BY_CREDITS,
  TRADEMARK_ART,
  type OfficeCredit,
} from "@site/src/data/office-credits";

const EXTERNAL = { target: "_blank", rel: "noopener noreferrer" } as const;

function CreditLine({ credit }: { credit: OfficeCredit }): JSX.Element {
  return (
    <li>
      &ldquo;
      <a href={credit.sourceUrl} {...EXTERNAL}>
        {credit.title}
      </a>
      &rdquo; by {credit.author}, licensed under{" "}
      <a href={credit.licenceUrl} {...EXTERNAL}>
        {credit.licence}
      </a>
      .
    </li>
  );
}

export default function OfficeCreditsPage(): JSX.Element {
  const ccBy = CC_BY_CREDITS.filter((c) => c.used);
  const cc0 = CC0_CREDITS.filter((c) => c.used);
  return (
    <Layout
      title="Studio Office credits · Fadee Kannah"
      description="Credits for the third-party models, textures and art in the 3D studio office."
    >
      <NoIndex />
      <main className="container margin-vert--lg">
        <p>
          <Link to="/office-next">&larr; Back to the studio</Link>
        </p>
        <h1>Studio credits</h1>
        <p>
          The 3D studio uses work by other people. Thank you to everyone listed
          here. I changed some models, for example by recolouring them or
          removing parts.
        </p>

        <h2>Models under CC BY 4.0</h2>
        <ul>
          {ccBy.map((c) => (
            <CreditLine key={c.sourceUrl} credit={c} />
          ))}
        </ul>

        <h2>Poly Haven (CC0)</h2>
        <p>
          Thank you to{" "}
          <a href="https://polyhaven.com" {...EXTERNAL}>
            Poly Haven
          </a>{" "}
          and its artists for these free textures, models and light maps. They
          are public domain, so no credit is required.
        </p>
        <ul>
          {cc0.map((c) => (
            <li key={c.sourceUrl}>
              <a href={c.sourceUrl} {...EXTERNAL}>
                {c.title}
              </a>{" "}
              by {c.author}
            </li>
          ))}
        </ul>

        <h2>Third-party marks</h2>
        <p>
          The board-game boxes in the studio show the cover art of these
          games. Each name and its art belong to the publisher named. None of
          it is under a Creative Commons licence, and it appears here as part
          of my own shelf. This site is not affiliated with or endorsed by
          their owners.
        </p>
        <ul>
          {TRADEMARK_ART.map((t) => (
            <li key={t.sourceUrl}>
              <a href={t.sourceUrl} {...EXTERNAL}>
                {t.title}
              </a>{" "}
              by {t.publisher}
            </li>
          ))}
        </ul>
      </main>
    </Layout>
  );
}
