export default function Toast({ toast }) {
  if (!toast) return null;
  return (
    <div
      className={`alert alert-${toast.type} py-2 px-3 mb-3`}
      style={{ fontSize: 14 }}
    >
      {toast.msg}
    </div>
  );
}
