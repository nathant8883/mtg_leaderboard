import { useEffect, useState } from 'react';

import { scryfallApi, type CommanderPrinting } from '../services/api';
import { CardFace, EmptyState, Sheet } from '../ui';

interface ArtSelectorModalProps {
  commanderName: string;
  currentImageUrl?: string;
  onSelect: (imageUrl: string) => void;
  onClose: () => void;
}

/** Every printing of a commander, to choose which art a deck wears. */
function ArtSelectorModal({ commanderName, currentImageUrl, onSelect, onClose }: ArtSelectorModalProps) {
  const [printings, setPrintings] = useState<CommanderPrinting[] | null>(null);
  // Closes with its slide before the parent takes it away
  const [open, setOpen] = useState(true);

  useEffect(() => {
    let stale = false;
    setPrintings(null);
    scryfallApi.getCommanderPrintings(commanderName).then((results) => {
      if (!stale) setPrintings(results);
    });
    return () => {
      stale = true;
    };
  }, [commanderName]);

  const close = () => {
    setOpen(false);
    onClose();
  };

  const choose = (printing: CommanderPrinting) => {
    onSelect(printing.image_art_crop || printing.image_normal || '');
    close();
  };

  const isCurrent = (printing: CommanderPrinting) =>
    Boolean(currentImageUrl) && (printing.image_art_crop === currentImageUrl || printing.image_normal === currentImageUrl);

  return (
    <Sheet open={open} onClose={close} title="Art">
      {printings == null ? (
        <div className="grid place-items-center py-10">
          <span className="pp-spinner" role="status" aria-label="Loading" />
        </div>
      ) : printings.length === 0 ? (
        <EmptyState icon="deck" title="No other art" />
      ) : (
        <div className="mt-2 grid grid-cols-3 gap-x-2 gap-y-3.5">
          {printings.map((printing, index) => {
            const current = isCurrent(printing);
            return (
              <div key={`${printing.illustration_id || printing.set_code}-${index}`} className="min-w-0">
                <CardFace
                  src={printing.image_normal}
                  name={`${printing.name}, ${printing.set_name}`}
                  aria-pressed={current}
                  className={current ? 'outline-2 outline-offset-2 outline-accent' : undefined}
                  onClick={() => choose(printing)}
                />
                <div className="mt-1.5 truncate type-caption text-text-secondary">{printing.set_name}</div>
              </div>
            );
          })}
        </div>
      )}
    </Sheet>
  );
}

export default ArtSelectorModal;
