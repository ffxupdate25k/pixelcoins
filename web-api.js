import { tg } from "./web-telegram.js";
export async function api(path, body, method) {
  const res = await fetch("/api" + path, { method: method || (body ? "POST" : "GET"),
    headers: { "Content-Type": "application/json", Authorization: "tma " + tg.initData }, body: body && JSON.stringify(body) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(data.error || "Request failed"), { gate: data.gate });
  return data;
}
