import { Button, IconButton } from '../../../ui';

interface SmashHeaderProps {
  title: string;
  onBack: () => void;
  rightAction?: {
    label: string;
    onClick: () => void;
  };
}

/** The bar at the head of a picker: back, what is being picked, and one action. */
function SmashHeader({ title, onBack, rightAction }: SmashHeaderProps) {
  return (
    <div className="play-picker__head">
      <IconButton icon="back" label="Back" variant="plain" onClick={onBack} />
      <h2>{title}</h2>
      {rightAction ? (
        <Button size="s" variant="secondary" icon="plus" onClick={rightAction.onClick}>
          {rightAction.label}
        </Button>
      ) : (
        <span className="play-picker__spacer" />
      )}
    </div>
  );
}

export default SmashHeader;
