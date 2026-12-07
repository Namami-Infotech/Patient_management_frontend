import { useEffect, useId, useRef } from 'react';
import { X } from 'lucide-react';

/**
 * Accessible native <dialog> modal following modern-web-guidance:
 * - Opened via showModal() for top-layer, inert backdrop, Esc handling & focus return
 * - closedby="any" + pointerdown/pointerup fallback when closedBy is unsupported
 * - Resets dialog.returnValue on close
 */
export default function ModalDialog({ open, title, onClose, wide = false, children }) {
  const dialogRef = useRef(null);
  const titleId = useId();
  const pressedOutsideRef = useRef(false);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    const handleClose = () => {
      dialog.returnValue = '';
      onClose?.();
    };

    dialog.addEventListener('close', handleClose);

    // Light-dismiss fallback for browsers without closedby="any"
    const supportsClosedBy = 'closedBy' in HTMLDialogElement.prototype;
    const isOutside = (e) => {
      const r = dialog.getBoundingClientRect();
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };

    const onPointerDown = (e) => {
      pressedOutsideRef.current = isOutside(e);
    };
    const onPointerUp = (e) => {
      if (pressedOutsideRef.current && isOutside(e)) {
        dialog.close();
      }
      pressedOutsideRef.current = false;
    };

    if (!supportsClosedBy) {
      dialog.addEventListener('pointerdown', onPointerDown);
      dialog.addEventListener('pointerup', onPointerUp);
    }

    return () => {
      dialog.removeEventListener('close', handleClose);
      if (!supportsClosedBy) {
        dialog.removeEventListener('pointerdown', onPointerDown);
        dialog.removeEventListener('pointerup', onPointerUp);
      }
    };
  }, [onClose]);

  return (
    <dialog
      ref={dialogRef}
      className={`modal-dialog${wide ? ' modal-dialog--wide' : ''}`}
      aria-labelledby={titleId}
      {...{ closedby: 'any' }}
    >
      <div className="modal-header">
        <h2 id={titleId} style={{ fontSize: '1.12rem' }}>
          {title}
        </h2>
        <button
          type="button"
          className="btn btn-secondary btn-sm"
          onClick={() => dialogRef.current?.close()}
          aria-label="Close dialog"
        >
          <X size={16} aria-hidden="true" />
        </button>
      </div>
      <div className="modal-body">{open ? children : null}</div>
    </dialog>
  );
}
