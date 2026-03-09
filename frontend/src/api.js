const BASE_URL = "http://127.0.0.1:8000/api";

export async function apiFetch(path, options = {}) {
  const response = await fetch(`${BASE_URL}${path}`, {
    headers: { "Content-Type": "application/json" },
    ...options,
  });

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw data; // throw the error body so caller can read it
  }

  return data;
}
