import { useState, useEffect } from "react";
import { apiFetch } from "../api";
import Modal from "../components/Modal";
import Toast from "../components/Toast";

export default function Inventory() {
  const [items,     setItems]     = useState([]);
  const [loading,   setLoading]   = useState(true);
  const [search,    setSearch]    = useState("");
  const [showModal, setShowModal] = useState(false);
  const [editing,   setEditing]   = useState(null);
  const [newQty,    setNewQty]    = useState("");
  const [error,     setError]     = useState("");
  const [busy,      setBusy]      = useState(false);
  const [toast,     setToast]     = useState(null);

  useEffect(() => { load(); }, []);

  async function load() {
    try {
      setItems(await apiFetch("/inventory/"));
    } catch {
      showToast("Failed to load inventory.", "danger");
    } finally {
      setLoading(false);
    }
  }

  function showToast(msg, type = "success") {
    setToast({ msg, type });
    setTimeout(() => setToast(null), 3500);
  }

  function openUpdate(item) {
    setEditing(item);
    setNewQty(String(item.quantity));
    setError("");
    setShowModal(true);
  }

  function closeModal() {
    setShowModal(false);
    setEditing(null);
    setError("");
  }

  async function handleUpdate(e) {
    e.preventDefault();
    const qty = parseInt(newQty);
    if (isNaN(qty) || qty < 0) {
      setError("Quantity must be 0 or more.");
      return;
    }
    setBusy(true);
    try {
      const result = await apiFetch(`/inventory/${editing.product_id}/`, {
        method: "PUT",
        body: JSON.stringify({ quantity: qty }),
      });
      setItems(prev =>
        prev.map(i => i.id === editing.id ? { ...i, quantity: result.quantity ?? qty } : i)
      );
      showToast(`Stock updated for ${editing.product_name}.`);
      closeModal();
    } catch (err) {
      setError(err.quantity?.[0] || "Update failed.");
    } finally {
      setBusy(false);
    }
  }

  const filtered = items.filter(i =>
    i.product_name.toLowerCase().includes(search.toLowerCase()) ||
    i.product_sku.toLowerCase().includes(search.toLowerCase())
  );

  const maxQty   = Math.max(...items.map(i => i.quantity), 1);
  const lowCount = items.filter(i => i.quantity > 0 && i.quantity < 10).length;
  const outCount = items.filter(i => i.quantity === 0).length;

  const diff = parseInt(newQty) - (editing?.quantity ?? 0);

  return (
    <div>
      <div className="d-flex justify-content-between align-items-center mb-4 flex-wrap gap-2">
        <h4 className="fw-bold mb-0">Inventory</h4>
        <button className="btn btn-outline-secondary btn-sm" onClick={load}>
          <i className="bi bi-arrow-clockwise me-1" /> Refresh
        </button>
      </div>

      <Toast toast={toast} />

      {/* Summary cards */}
      <div className="row g-3 mb-4">
        {[
          { label: "Total Products", value: items.length, color: "primary" },
          { label: "Low Stock",      value: lowCount,     color: "warning" },
          { label: "Out of Stock",   value: outCount,     color: "danger"  },
        ].map(({ label, value, color }) => (
          <div key={label} className="col-4">
            <div className={`card border-${color} text-center p-3`}>
              <h3 className={`fw-bold text-${color} mb-1`}>{value}</h3>
              <small className="text-muted">{label}</small>
            </div>
          </div>
        ))}
      </div>

      <input
        className="form-control mb-3"
        placeholder="Search by name or SKU…"
        value={search}
        onChange={e => setSearch(e.target.value)}
        style={{ maxWidth: 320 }}
      />

      <div className="card">
        <div className="table-responsive">
          {loading ? <p className="text-muted p-3">Loading…</p>
          : filtered.length === 0 ? <p className="text-muted p-3">No items found.</p>
          : (
            <table className="table mb-0">
              <thead>
                <tr><th>SKU</th><th>Product</th><th>Stock Level</th><th>Qty</th><th>Status</th><th>Action</th></tr>
              </thead>
              <tbody>
                {filtered.map(item => {
                  const pct    = Math.min(100, Math.round((item.quantity / maxQty) * 100));
                  const isOut  = item.quantity === 0;
                  const isLow  = item.quantity > 0 && item.quantity < 10;
                  const bar    = isOut ? "danger"   : isLow ? "warning"   : "success";
                  const cls    = isOut ? "stock-out" : isLow ? "stock-low" : "stock-ok";
                  const lbl    = isOut ? "Out of Stock" : isLow ? "Low Stock" : "In Stock";
                  return (
                    <tr key={item.id}>
                      <td><code className="text-primary">{item.product_sku}</code></td>
                      <td className="fw-semibold">{item.product_name}</td>
                      <td style={{ minWidth: 140 }}>
                        <div className="progress" style={{ height: 6 }}>
                          <div className={`progress-bar bg-${bar}`} style={{ width: `${pct}%` }} />
                        </div>
                      </td>
                      <td className={`fw-bold ${cls}`}>{item.quantity}</td>
                      <td><span className={cls} style={{ fontSize: 13 }}>{lbl}</span></td>
                      <td>
                        <button className="btn btn-outline-primary btn-sm" onClick={() => openUpdate(item)}>
                          <i className="bi bi-pencil me-1" /> Update
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {/* Update Stock Modal */}
      <Modal show={showModal} onClose={closeModal} title="Update Stock" size="modal-sm">
        <form onSubmit={handleUpdate}>
          <div className="modal-body">
            <p className="text-muted mb-3 fw-semibold">{editing?.product_name}</p>

            {/* Current vs New */}
            <div className="row g-2 mb-3 text-center">
              <div className="col-6">
                <div className="bg-light rounded p-2">
                  <small className="text-muted d-block">Current Stock</small>
                  <strong className="fs-4">{editing?.quantity}</strong>
                </div>
              </div>
              <div className="col-6">
                <div className="bg-light rounded p-2">
                  <small className="text-muted d-block">Change</small>
                  <strong className={`fs-4 ${!isNaN(diff) && diff > 0 ? "text-success" : diff < 0 ? "text-danger" : ""}`}>
                    {isNaN(diff) ? "—" : diff > 0 ? `+${diff}` : diff}
                  </strong>
                </div>
              </div>
            </div>

            <label className="form-label fw-semibold">New Quantity *</label>
            <input
              type="number"
              min={0}
              className={`form-control text-center fs-5 ${error ? "is-invalid" : ""}`}
              value={newQty}
              onChange={e => setNewQty(e.target.value)}
              autoFocus
            />
            {error && <div className="invalid-feedback d-block">{error}</div>}
          </div>
          <div className="modal-footer">
            <button type="button" className="btn btn-secondary" onClick={closeModal}>Cancel</button>
            <button type="submit" className="btn btn-primary" disabled={busy}>
              {busy ? "Saving…" : "Update Stock"}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
