import React from "react";
import { Composition } from "remotion";
import { TunnelTest } from "./TunnelTest";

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
