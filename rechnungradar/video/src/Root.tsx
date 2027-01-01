import { Composition } from "remotion";
import { Film } from "./Film";
import { DAUER } from "./film";

const FPS = 60;

export function Root() {
  return (
    <>
      <Composition id="quer" component={Film} width={1920} height={1080} fps={FPS} durationInFrames={Math.round(DAUER * FPS)} />
      <Composition id="hochkant" component={Film} width={1080} height={1920} fps={FPS} durationInFrames={Math.round(DAUER * FPS)} />
    </>
  );
}
