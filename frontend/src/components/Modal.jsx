/**
 * Modal – pure React state-controlled modal using Bootstrap classes.
 * No data-bs-toggle, no DOM hacks, no Bootstrap JS required.
 */
export default function Modal({ show, onClose, title, children, size = "" }) {
  if (!show) return null;

  return (
    <>
      {/* Backdrop */}
      <div
        className="modal-backdrop fade show"
        onClick={onClose}
        style={{ zIndex: 1040 }}
      />

      {/* Dialog */}
      <div
        className="modal fade show d-block"
        style={{ zIndex: 1050 }}
        onClick={e => e.target === e.currentTarget && onClose()}
      >
        <div className={`modal-dialog modal-dialog-centered ${size}`}>
          <div className="modal-content">
            <div className="modal-header">
              <h5 className="modal-title">{title}</h5>
              <button type="button" className="btn-close" onClick={onClose} />
            </div>
            {children}
          </div>
        </div>
      </div>
    </>
  );
}
