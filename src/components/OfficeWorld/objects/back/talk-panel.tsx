import React, { type JSX } from "react";
import { PanelActions, PanelImage, PanelLink, PanelText, PanelTitle } from "../../ui/panel-kit";

/** His own talk. The title and the text are the words of its page in docs/Talks. */
export default function TalkPanel(): JSX.Element {
  return (
    <>
      <PanelTitle note="San Diego Startup Week 2019">Choosing the right CI/CD system for your team</PanelTitle>
      <PanelText>
        The talk is focused on informing people about the development process and the idea of using continuous integration
        and delivery. It covers the different ways of implementing the CI system and the journey that CourseKey went
        through to get to the current CI system.
      </PanelText>
      <PanelActions>
        <PanelLink to="/blog/Talks/San Diego Start Up Week 2019/" strong>
          See the slides
        </PanelLink>
      </PanelActions>
      <PanelImage
        src="/img/showcase/talk-startup-week-2019.webp"
        alt="San Diego Startup Week’s card for the talk, May 28 to June 2, 2019: a portrait of the speaker, Fadee Kannah, Chief Technology Officer at CourseKey, and the title “Choosing the right continuous integration and deployment system for your team”"
      />
    </>
  );
}
