import type { ReactNode } from 'react';

import { IconFigures, type IconFigure } from '../../ui';

/** The top of a pod's page and of All pods: the picture, the name, the figures, the description. */
export function PodHead({ picture, name, figures, description }: { picture: ReactNode; name: string; figures: readonly IconFigure[]; description?: string | null }) {
  return (
    <>
      <div className="home-pod__head">
        {picture}
        <div className="home-pod__head-main">
          <h1 className="home-pod__title">{name}</h1>
          <IconFigures className="home-pod__figures" items={figures} />
        </div>
      </div>
      {description ? <p className="home-pod__about">{description}</p> : null}
    </>
  );
}
