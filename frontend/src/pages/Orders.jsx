import { useState, useEffect } from "react";
import { apiFetch } from "../api";
import Modal from "../components/Modal";
import Toast from "../components/Toast";

export default function Orders() {
  const [orders,      setOrders]      = useState([]);
  const [dealers,     setDealers]     = useState([]);
  const [products,    setProducts]    = useState([]);
  const [loading,     setLoading]     = useState(true);
  const [search,      setSearch]      = useState("");
  const [statusFilter,setStatusFilter]= useState("");
  const [showCreate,  setShowCreate]  = useState(false);
  const [showDetail,  setShowDetail]  = useState(false);
  const [detail,      setDetail]      = useState(null);
  const [toast,       setToast]       = useState(null);
  const [stockError,  setStockError]  = useState(null);
  const [actionBusy,  setActionBusy]  = useState("");

  // Create form state
  const [dealer,   setDealer]  = useState("");
  const [lines,    setLines]   = useState([{ product: "", qty: 1 }]);
  const [formErr,  setFormErr] = useState({});
  const [busy,     setBusy]    = useState(false);

  useEffect(() => { loadAll(); }, []);

  async function loadAll() {
    try {
      const [o, d, p] = await Promise.all([
        apiFetch("/orders/"),
        apiFetch("/dealers/"),
        apiFetch("/products/"),
      ]);
      setOrders(o); setDealers(d); setProducts(p);
    } catch {
      showToast("Failed to load data.", "danger");
    } finally {
      setLoading(false);
    }
  }

  function showToast(msg, type = "success") {
    setToast({ msg, type });
    setTimeout(() => setToast(null), 4000);
  }

  function openCreate() {
    setDealer("");
    setLines([{ product: "", qty: 1 }]);
    setFormErr({});
    setShowCreate(true);
  }

  async function openDetail(order) {
    setDetail(null);
    setStockError(null);
    setShowDetail(true);
    try {
      setDetail(await apiFetch(`/orders/${order.id}/`));
    } catch {
      showToast("Failed to load order detail.", "danger");
      setShowDetail(false);
    }
  }

  // Line item helpers
  const addLine    = ()           => setLines(p => [...p, { product: "", qty: 1 }]);
  const removeLine = (i)          => setLines(p => p.filter((_, idx) => idx !== i));
  const updateLine = (i, key, v)  => setLines(p => p.map((l, idx) => idx === i ? { ...l, [key]: v } : l));

  function validateOrder() {
    const errs = {};
    if (!dealer) errs.dealer = "Select a dealer";
    if (lines.some(l => !l.product || +l.qty < 1)) errs.lines = "Fill all item fields with valid quantities";
    setFormErr(errs);
    return Object.keys(errs).length === 0;
  }

  async function handleCreateOrder(e) {
    e.preventDefault();
    if (!validateOrder()) return;
    setBusy(true);
    const payload = {
      dealer: parseInt(dealer),
      items:  lines.map(l => ({ product: parseInt(l.product), quantity: parseInt(l.qty) })),
    };
    try {
      const created = await apiFetch("/orders/", { method: "POST", body: JSON.stringify(payload) });
      setOrders(prev => [created, ...prev]);
      showToast("Draft order created.");
      setShowCreate(false);
    } catch (err) {
      setFormErr({ api: err.items?.[0] || err.dealer?.[0] || "Failed to create order." });
    } finally {
      setBusy(false);
    }
  }

  async function handleConfirm() {
    setActionBusy("confirm");
    setStockError(null);
    try {
      const result  = await apiFetch(`/orders/${detail.id}/confirm/`, { method: "POST" });
      const updated = result.order;
      setOrders(prev => prev.map(o => o.id === updated.id ? updated : o));
      setDetail(updated);
      showToast("Order confirmed! Stock deducted.");
    } catch (err) {
      setStockError(err);
    } finally {
      setActionBusy("");
    }
  }

  async function handleDeliver() {
    setActionBusy("deliver");
    try {
      const result  = await apiFetch(`/orders/${detail.id}/deliver/`, { method: "POST" });
      const updated = result.order;
      setOrders(prev => prev.map(o => o.id === updated.id ? updated : o));
      setDetail(updated);
      showToast("Order marked as delivered.");
    } catch (err) {
      showToast(err.error || "Failed.", "danger");
    } finally {
      setActionBusy("");
    }
  }

  const filtered = orders.filter(o => {
    const q = search.toLowerCase();
    return (
      (o.order_number.toLowerCase().includes(q) || (o.dealer_name || "").toLowerCase().includes(q)) &&
      (!statusFilter || o.status === statusFilter)
    );
  });

  const estimatedTotal = lines.reduce((sum, l) => {
    const p = products.find(p => p.id === parseInt(l.product));
    return sum + (p ? parseFloat(p.price) * parseInt(l.qty || 0) : 0);
  }, 0);

  return (
    <div>
      <div className="d-flex justify-content-between align-items-center mb-4 flex-wrap gap-2">
        <h4 className="fw-bold mb-0">Orders</h4>
        <button className="btn btn-primary btn-sm" onClick={openCreate}>
          <i className="bi bi-plus-lg me-1" /> New Order
        </button>
      </div>

      <Toast toast={toast} />

      {/* Filters */}
      <div className="d-flex flex-wrap gap-2 mb-3">
        <input
          className="form-control"
          style={{ maxWidth: 260 }}
          placeholder="Search order # or dealer…"
          value={search}
          onChange={e => setSearch(e.target.value)}
        />
        <select className="form-select" style={{ maxWidth: 160 }} value={statusFilter} onChange={e => setStatusFilter(e.target.value)}>
          <option value="">All Statuses</option>
          <option value="draft">Draft</option>
          <option value="confirmed">Confirmed</option>
          <option value="delivered">Delivered</option>
        </select>
      </div>

      {/* Orders Table */}
      <div className="card">
        <div className="table-responsive">
          {loading ? <p className="text-muted p-3">Loading…</p>
          : filtered.length === 0 ? <p className="text-muted p-3">No orders found.</p>
          : (
            <table className="table mb-0">
              <thead>
                <tr><th>Order #</th><th>Dealer</th><th>Items</th><th>Total</th><th>Status</th><th>Date</th><th>Action</th></tr>
              </thead>
              <tbody>
                {filtered.map(o => (
                  <tr key={o.id}>
                    <td className="fw-semibold text-primary">{o.order_number}</td>
                    <td>{o.dealer_name}</td>
                    <td className="text-muted">{o.items?.length ?? "—"}</td>
                    <td className="fw-semibold">₹{Number(o.total_amount).toLocaleString("en-IN")}</td>
                    <td>
                      <span className={`badge badge-${o.status}`}>
                        {o.status.charAt(0).toUpperCase() + o.status.slice(1)}
                      </span>
                    </td>
                    <td className="text-muted">{new Date(o.created_at).toLocaleDateString("en-IN")}</td>
                    <td>
                      <button className="btn btn-outline-primary btn-sm" onClick={() => openDetail(o)}>
                        <i className="bi bi-eye" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {/* Create Order Modal */}
      <Modal show={showCreate} onClose={() => setShowCreate(false)} title="Create Draft Order" size="modal-lg">
        <form onSubmit={handleCreateOrder}>
          <div className="modal-body">
            {formErr.api && <div className="alert alert-danger py-2">{formErr.api}</div>}

            <div className="mb-3">
              <label className="form-label fw-semibold">Dealer *</label>
              <select className={`form-select ${formErr.dealer ? "is-invalid" : ""}`} value={dealer} onChange={e => setDealer(e.target.value)}>
                <option value="">— Select dealer —</option>
                {dealers.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
              </select>
              <div className="invalid-feedback">{formErr.dealer}</div>
            </div>

            <label className="form-label fw-semibold">Order Items *</label>
            {lines.map((line, i) => (
              <div key={i} className="row g-2 mb-2 align-items-center">
                <div className="col">
                  <select className="form-select form-select-sm" value={line.product} onChange={e => updateLine(i, "product", e.target.value)}>
                    <option value="">— Product —</option>
                    {products.map(p => (
                      <option key={p.id} value={p.id}>{p.name} (Stock: {p.stock_quantity})</option>
                    ))}
                  </select>
                </div>
                <div className="col-auto">
                  <input
                    type="number" min={1} placeholder="Qty"
                    className="form-control form-control-sm"
                    style={{ width: 80 }}
                    value={line.qty}
                    onChange={e => updateLine(i, "qty", e.target.value)}
                  />
                </div>
                <div className="col-auto">
                  <button type="button" className="btn btn-outline-danger btn-sm" onClick={() => removeLine(i)} disabled={lines.length === 1}>
                    <i className="bi bi-trash" />
                  </button>
                </div>
              </div>
            ))}
            {formErr.lines && <p className="text-danger small mt-1">{formErr.lines}</p>}

            <button type="button" className="btn btn-outline-secondary btn-sm mt-2" onClick={addLine}>
              <i className="bi bi-plus me-1" /> Add Item
            </button>

            {estimatedTotal > 0 && (
              <div className="alert alert-info py-2 mt-3 d-flex justify-content-between">
                <span>Estimated Total</span>
                <strong>₹{estimatedTotal.toLocaleString("en-IN")}</strong>
              </div>
            )}
          </div>
          <div className="modal-footer">
            <button type="button" className="btn btn-secondary" onClick={() => setShowCreate(false)}>Cancel</button>
            <button type="submit" className="btn btn-primary" disabled={busy}>{busy ? "Creating…" : "Create Draft"}</button>
          </div>
        </form>
      </Modal>

      {/* Order Detail Modal */}
      <Modal show={showDetail} onClose={() => setShowDetail(false)} title={detail?.order_number ?? "Order Detail"} size="modal-lg">
        <div className="modal-body">
          {!detail ? <p className="text-muted">Loading…</p> : (
            <>
              {/* Meta */}
              <div className="row g-2 mb-4">
                {[
                  ["Dealer", detail.dealer_name],
                  ["Total",  `₹${Number(detail.total_amount).toLocaleString("en-IN")}`],
                  ["Date",   new Date(detail.created_at).toLocaleDateString("en-IN")],
                ].map(([label, val]) => (
                  <div key={label} className="col-4">
                    <div className="bg-light rounded p-2 text-center">
                      <small className="text-muted d-block">{label}</small>
                      <strong style={{ fontSize: 14 }}>{val}</strong>
                    </div>
                  </div>
                ))}
              </div>

              {/* Status */}
              <div className="mb-3">
                <span className="text-muted me-2">Status:</span>
                <span className={`badge badge-${detail.status} px-3 py-2`} style={{ fontSize: 13 }}>
                  {detail.status.charAt(0).toUpperCase() + detail.status.slice(1)}
                </span>
              </div>

              {/* Line items */}
              <h6 className="fw-bold mb-2">Line Items</h6>
              <div className="table-responsive mb-3">
                <table className="table table-sm">
                  <thead>
                    <tr><th>Product</th><th>SKU</th><th>Qty</th><th>Unit Price</th><th>Total</th></tr>
                  </thead>
                  <tbody>
                    {detail.items?.map(item => (
                      <tr key={item.id}>
                        <td>{item.product_name}</td>
                        <td><code>{item.product_sku}</code></td>
                        <td>{item.quantity}</td>
                        <td>₹{Number(item.unit_price).toLocaleString("en-IN")}</td>
                        <td className="fw-semibold">₹{Number(item.line_total).toLocaleString("en-IN")}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Stock error */}
              {stockError && (
                <div className="alert alert-danger">
                  <strong>Confirmation failed – Insufficient Stock</strong>
                  {stockError.insufficient_items?.map((it, i) => (
                    <div key={i} className="mt-1 small">
                      • {it.product}: Available {it.available}, Requested {it.requested}
                    </div>
                  ))}
                </div>
              )}

              {/* Action buttons */}
              <div className="d-flex gap-2 justify-content-end flex-wrap pt-2">
                {detail.status === "draft" && (
                  <button className="btn btn-warning" onClick={handleConfirm} disabled={actionBusy === "confirm"}>
                    {actionBusy === "confirm" ? "Confirming…" : <><i className="bi bi-check-circle me-1" /> Confirm Order</>}
                  </button>
                )}
                {detail.status === "confirmed" && (
                  <button className="btn btn-success" onClick={handleDeliver} disabled={actionBusy === "deliver"}>
                    {actionBusy === "deliver" ? "Delivering…" : <><i className="bi bi-truck me-1" /> Mark Delivered</>}
                  </button>
                )}
                {detail.status === "delivered" && (
                  <span className="text-success fw-semibold align-self-center">
                    <i className="bi bi-check-all me-1" /> Order Complete
                  </span>
                )}
              </div>
            </>
          )}
        </div>
      </Modal>
    </div>
  );
}
