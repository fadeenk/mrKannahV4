import type { JSX } from "react";
import Link from "@docusaurus/Link";
import Layout from "@theme/Layout";
import NoIndex from "@site/src/components/NoIndex";
import {
  CC0_CREDITS,
  CC_BY_CREDITS,
  EDGES_CREDIT,
  FILTER_CREDIT,
  GLOBE_CREDIT,
  MOSS_CREDIT,
  NASA_CREDITS,
  TERRAIN_CREDIT,
  TRADEMARK_ART,
  WORLD_CC0_CREDITS,
  type OfficeCredit,
  type TrademarkArt,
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

function ArtList({ kind }: { kind: TrademarkArt["kind"] }): JSX.Element {
  return (
    <ul>
      {TRADEMARK_ART.filter((t) => t.kind === kind).map((t) => (
        <li key={t.sourceUrl}>
          <a href={t.sourceUrl} {...EXTERNAL}>
            {t.title}
          </a>{" "}
          by {t.publisher}
        </li>
      ))}
    </ul>
  );
}

type OfficeCreditsProps = {
  /** The studio that the visitor came from. */
  backTo: "/office" | "/office-next";
};

/** The credits of the 3D studio. The flyable one at /office-next also has a bookshelf and a balcony. */
export default function OfficeCredits({ backTo }: OfficeCreditsProps): JSX.Element {
  const flies = backTo === "/office-next";
  const ccBy = CC_BY_CREDITS.filter((c) => c.used && !(flies && c.onlyInOffice));
  const cc0 = [...CC0_CREDITS, ...(flies ? WORLD_CC0_CREDITS : [])].filter((c) => c.used);
  return (
    <Layout
      title="Studio Office credits · Fadee Kannah"
      description="Credits for the third-party models, textures and art in the 3D studio office."
    >
      <NoIndex />
      <main className="container margin-vert--lg">
        <p>
          <Link to={backTo}>&larr; Back to the studio</Link>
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
        {flies ? (
          <p>
            The land on the globe comes from{" "}
            <a href={GLOBE_CREDIT.sourceUrl} {...EXTERNAL}>
              {GLOBE_CREDIT.title}
            </a>
            , map data in the {GLOBE_CREDIT.licence}. The moss under the bonsai
            is{" "}
            <a href={MOSS_CREDIT.sourceUrl} {...EXTERNAL}>
              {MOSS_CREDIT.title}
            </a>{" "}
            by {MOSS_CREDIT.author}, also {MOSS_CREDIT.licence}.
          </p>
        ) : null}

        {flies ? (
          <>
            <h2>NASA</h2>
            <p>
              I made the picture of the moon over the city from maps of the
              real moon. NASA is the source of these maps. NASA does not
              sponsor or endorse this site.
            </p>
            <ul>
              {NASA_CREDITS.map((c) => (
                <li key={c.sourceUrl}>
                  &ldquo;
                  <a href={c.sourceUrl} {...EXTERNAL}>
                    {c.title}
                  </a>
                  &rdquo; by {c.author}, used under the{" "}
                  <a href={c.licenceUrl} {...EXTERNAL}>
                    {c.licence}
                  </a>
                </li>
              ))}
            </ul>
          </>
        ) : null}

        {flies ? (
          <>
            <h2>The city</h2>
            <p>
              The city outside is an invented arrangement of the Las Vegas
              Strip. I drew its buildings in code. This page is not connected
              with, or approved by, any place shown.
            </p>
            <p>
              Mountain outlines: {TERRAIN_CREDIT.title} courtesy of the{" "}
              <a href={TERRAIN_CREDIT.sourceUrl} {...EXTERNAL}>
                {TERRAIN_CREDIT.author}
              </a>
              . Welcome sign designed by Betty Willis, 1959.
            </p>

            <h2>Code</h2>
            <p>
              The filter that keeps edges sharp when the picture is enlarged
              follows{" "}
              <a href={FILTER_CREDIT.sourceUrl} {...EXTERNAL}>
                {FILTER_CREDIT.title}
              </a>
              , copyright 2021 {FILTER_CREDIT.author}, under the{" "}
              <a href={FILTER_CREDIT.licenceUrl} {...EXTERNAL}>
                {FILTER_CREDIT.licence} licence
              </a>
              . The filter that smooths the edges follows{" "}
              <a href={EDGES_CREDIT.sourceUrl} {...EXTERNAL}>
                {EDGES_CREDIT.title}
              </a>
              , copyright 2014-2015 {EDGES_CREDIT.author}, under the{" "}
              <a href={EDGES_CREDIT.licenceUrl} {...EXTERNAL}>
                {EDGES_CREDIT.licence} licence
              </a>
              .
            </p>
          </>
        ) : null}

        <h2>Third-party marks</h2>
        <p>
          The board-game boxes in the studio show the cover art of these
          games. Each name and its art belong to the publisher named. None of
          it is under a Creative Commons licence, and it appears here as part
          of my own shelf. This site is not affiliated with or endorsed by
          their owners.
        </p>
        <ArtList kind="game" />
        {flies ? (
          <>
            <p>
              The bookshelf shows the covers and spines of books from my own
              shelf. Each cover and its art belong to the author or publisher
              named, and none of it is under a Creative Commons licence.
            </p>
            <ArtList kind="book" />
            <p>
              The room tiles beside the haunt die show the real tiles of the
              game. The art belongs to the publisher named, and it is not under
              a Creative Commons licence.
            </p>
            <ArtList kind="tile" />
            <p>
              The screen in the On Air corner shows a still of this video. The
              still belongs to the channel named, and it is not under a
              Creative Commons licence.
            </p>
            <ArtList kind="video" />
            <p>
              The event’s card for my talk, in the On Air corner, carries the name
              and the rocket logo of this event. They belong to its organizer,
              and they are not under a Creative Commons licence.
            </p>
            <ArtList kind="event" />
          </>
        ) : null}
      </main>
    </Layout>
  );
}
