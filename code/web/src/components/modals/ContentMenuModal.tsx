import { X } from "lucide-react";
import { MotionBackdrop, MotionReveal } from "../ui/Motion";

type ContentMenuModalProps = {
  own: boolean;
  connected?: boolean;
  archived: boolean;
  onEdit: () => void;
  onArchive: () => void;
  onDelete: () => void;
  onUnfollow?: () => void;
  onClose: () => void;
};

export function ContentMenuModal(props: ContentMenuModalProps) {
  const action = (callback: () => void) => {
    callback();
    props.onClose();
  };
  return (
    <MotionBackdrop
      className="fixed inset-0 z-50 grid place-items-center bg-black/60 p-4"
      onMouseDown={props.onClose}
    >
      <MotionReveal
        className="w-full max-w-sm overflow-hidden rounded-sm bg-white dark:bg-neutral-950 text-center"
        onMouseDown={(event) => event.stopPropagation()}
      >
        {props.own ? (
          <>
            <button
              className="w-full border-b border-black/10 dark:border-white/10 p-4 text-sm font-semibold"
              onClick={() => action(props.onEdit)}
            >
              Edit update
            </button>
            <button
              className="w-full border-b border-black/10 dark:border-white/10 p-4 text-sm font-semibold"
              onClick={() => action(props.onArchive)}
            >
              {props.archived ? "Show on profile" : "Archive"}
            </button>
            <button
              className="w-full border-b border-black/10 dark:border-white/10 p-4 text-sm font-bold text-red-500"
              onClick={() => action(props.onDelete)}
            >
              Delete
            </button>
          </>
        ) : (
          <>
            <button
              className="w-full border-b border-black/10 dark:border-white/10 p-4 text-sm font-bold text-red-500"
              onClick={() => action(props.onUnfollow ?? props.onClose)}
            >
              {props.connected ? "Unfollow" : "Connect"}
            </button>
          </>
        )}
        <button
          className="flex w-full items-center justify-center gap-2 p-4 text-sm"
          onClick={props.onClose}
        >
          <X size={17} />
          Cancel
        </button>
      </MotionReveal>
    </MotionBackdrop>
  );
}
