import { env } from "cloudflare:workers";

// Al pegar la clave se pueden colar espacios, saltos de línea o comillas, y con eso Groq la rechaza.
export const groqApiKey = () => ((env as unknown as { GROQ_API_KEY?: string }).GROQ_API_KEY ?? "").trim().replace(/^["']|["']$/g, "");

export const missingKeyError = "Al asistente le falta la clave de Groq (GROQ_API_KEY) en Cloudflare.";

// Explica qué pasó y cómo se arregla, en vez de mostrar solo el número de error.
export function groqErrorMessage(status: number, detail: string) {
  if (status === 401) return "Groq rechazó la clave: está mal copiada o vencida. Creá una nueva en console.groq.com/keys y volvé a cargarla como GROQ_API_KEY.";
  if (detail.includes("model_permission_blocked")) return "El modelo está bloqueado en la cuenta de Groq. Hay que habilitarlo en console.groq.com → Settings → Limits.";
  if (status === 429) return "El asistente está con mucho uso en este momento. Probá de nuevo en unos segundos.";
  if (status === 413) return "La consulta es demasiado larga para el límite de tu cuenta de Groq.";
  let reason = "";
  try {
    reason = (JSON.parse(detail) as { error?: { message?: string } }).error?.message ?? "";
  } catch { /* Groq no siempre contesta JSON. */ }
  return `Groq respondió ${status}${reason ? `: ${reason.slice(0, 200)}` : "."}`;
}
