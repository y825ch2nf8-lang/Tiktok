import React from "react";
import { Composition } from "remotion";
import { TunnelTest } from "./TunnelTest";
import { TunnelEpisode, EPISODE_SECONDS } from "./TunnelEpisode";

export const Root: React.FC = () => (
  <Composition
    id="TunnelTest"
    component={TunnelTest}
    durationInFrames={300}
    fps={30}
    width={1080}
    height={1920}
  />
);

export const RootAll: React.FC = () => (
  <>
    <Root />
    <Composition id="TunnelEpisode" component={TunnelEpisode} durationInFrames={Math.ceil(EPISODE_SECONDS * 30)} fps={30} width={1080} height={1920} />
  </>
);
