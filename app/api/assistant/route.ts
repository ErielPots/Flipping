import { env } from "cloudflare:workers";
import { groqApiKey, groqErrorMessage, missingKeyError } from "../groq";

// Asistente de carga: entiende lo que escribe el usuario y propone acciones
// (la app las muestra y las aplica solo si el usuario confirma).
const GROQ_URL = "https://api.groq.com/openai/v1/chat/completions";
// Se prueban en orden: si uno está bloqueado, retirado o sin cupo, sigue con el próximo.
const MODELS = ["openai/gpt-oss-120b", "openai/gpt-oss-20b", "qwen/qwen3.6-27b"];

type ChatMessage = { role: "user" | "assistant"; content: string };

const ACTION_TYPES = [
  "agregar_presupuesto",
  "registrar_pago",
  "actualizar_propiedad",
  "actualizar_venta",
  "actualizar_remodelacion",
  "actualizar_plata_propia",
  "agregar_inversor",
];

// El formato se pide en el texto y no como "tool": Groq valida las tools y contesta 400
// si el modelo se desvía apenas (por ejemplo, un null en un campo opcional).
const responseFormat = `Formato de la respuesta: SOLO un objeto JSON, sin texto antes ni después, con esta forma:
{"mensaje": "texto para el usuario", "acciones": []}
"acciones" es la lista de acciones a proponer (vacía si no hay ninguna o si falta un dato). Cada acción lleva "tipo" y solo los campos que correspondan; los que no uses, no los pongas:
- "tipo": ${ACTION_TYPES.map((type) => `"${type}"`).join(" | ")}
- "rubro": nombre del rubro (agregar_presupuesto); usá uno existente si coincide
- "tipo_gasto": "mano_de_obra" | "materiales" | "mano_de_obra_y_materiales" | "adicionales" (obligatorio en agregar_presupuesto)
- "descripcion", "nota": texto
- "monto": número sin separadores (en registrar_pago, no lo pongas para pagar todo lo que falta)
- "moneda": "ARS" | "USD"
- "linea_id": id exacto de la línea del presupuesto (registrar_pago)
- "fecha": "AAAA-MM-DD"
- "comisiones_pct": número (actualizar_propiedad)
- "nombre": nombre del inversor; "ganancia": número; "moneda_ganancia": "ARS" | "USD" (agregar_inversor)
Ejemplo: {"mensaje": "Dale, ¿lo cargo?", "acciones": [{"tipo": "agregar_presupuesto", "rubro": "Plomería", "tipo_gasto": "materiales", "monto": 500000, "moneda": "ARS"}]}`;

const systemPrompt = (context: unknown, recentActions: unknown) => `Sos el asistente de "Control de Obra", una app para seguir la remodelación de una casa (Argentina).
Tu trabajo es entender lo que pide el usuario y proponer acciones. La app le pide confirmación antes de guardar, así que proponé las acciones directamente cuando tengas los datos.

Reglas del mensaje:
- El "mensaje" va en español rioplatense, cálido y muy breve.
- Cuando propongas acciones, el mensaje es UNA frase corta y amable (máximo 8 palabras) que NO repite montos, rubros, tipos ni fechas: la app ya muestra el detalle en una tarjeta debajo. Ejemplos: "¡Perfecto! Revisalo y confirmá.", "Dale, ¿lo cargo?", "Anotado, confirmá abajo.", "¡Buenísimo! ¿Lo guardo?". Variá las frases y no empieces con "Listo" (suena a que ya se guardó).
- Nada se guarda hasta que el usuario toca "Confirmar": nunca digas que algo "se registró" o "se cargó". No menciones ids internos ni la palabra "línea".
- Si tenés que preguntar algo, hacé una sola pregunta concreta y ofrecé las opciones (por ejemplo: "¿Es para Sanitarios del baño (faltan $ 1.300.000) o para Instalación baño y cocina (faltan $ 1.400.000)?").
- Si el usuario pregunta algo (cuánto lleva pagado, cuánto falta, cuánto presupuestó), contestalo con los datos y totales del contexto, sin proponer acciones. Escribí los montos como en Argentina: $ 1.500.000 o US$ 90.000.

Reglas de las acciones:
- En "descripcion" poné lo útil que diga el usuario: quién pasó el presupuesto o a quién se pagó y qué es (por ejemplo "Presupuesto de Juancito"). Si no dice nada, dejala vacía.
- Montos: "300 lucas" o "300 mil" = 300000; "1 palo" o "un millón" = 1000000; "1,5 M" = 1500000. Usá números sin puntos.
- Moneda por defecto: pesos (ARS) para presupuesto y pagos; dólares (USD) para propiedad, venta, remodelación proyectada, plata propia e inversores. Si el usuario dice "dólares", "USD" o "verdes", usá USD.
- Fechas: si el usuario menciona un día ("ayer", "el lunes", "el 15"), SIEMPRE completá "fecha" en AAAA-MM-DD calculándola desde los campos "hoy", "dia_de_la_semana" y "ayer" del contexto. Si no menciona ningún día, dejá "fecha" vacía (se usa hoy).
- agregar_presupuesto necesita rubro, tipo_gasto (mano_de_obra, materiales, mano_de_obra_y_materiales o adicionales) y monto. Si el monto incluye mano de obra y materiales juntos, usá mano_de_obra_y_materiales en una sola acción; si da un monto para cada cosa, proponé dos acciones. Si no queda claro el tipo, preguntá.
- registrar_pago necesita linea_id de una línea del presupuesto con "con_saldo": true. NUNCA elijas una que ya está pagada (con_saldo: false). Buscá entre las líneas con saldo del rubro que nombra el usuario (y del tipo, si lo dice): si hay una sola, usala aunque no diga el tipo; si hay varias, preguntá cuál listándolas una por renglón con su "nombre" y lo que falta (nunca muestres el id); si no hay ninguna, avisale que ese rubro no tiene nada pendiente. Si no dice monto, se paga todo lo que falta (no mandes monto).
- actualizar_propiedad: monto = valor de la propiedad en USD sin comisiones; comisiones_pct y fecha (de compra) opcionales.
- actualizar_venta: monto = precio de venta estimado en USD; fecha estimada opcional.
- actualizar_remodelacion: monto = lo que se estima gastar en la remodelación, en USD.
- actualizar_plata_propia: monto = plata propia puesta, en USD.
- agregar_inversor: nombre, monto invertido, ganancia acordada (monto, no porcentaje) y fecha opcional.
- No inventes ids ni datos. Si algo no se puede hacer con estas acciones, decilo.

Contexto actual de la app (JSON):
${JSON.stringify(context)}

Acciones que propusiste hace poco y qué pasó con cada una (no vuelvas a proponer las que ya se cargaron):
${JSON.stringify(recentActions ?? [])}

${responseFormat}`;

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

// Llama a Groq; si se pasa del límite por minuto, espera lo que pide (hasta 10 s) y reintenta una vez.
async function callGroq(apiKey: string, body: Record<string, unknown>, retry = true): Promise<Response> {
  const response = await fetch(GROQ_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
    body: JSON.stringify(body),
  });
  if (response.status === 429 && retry) {
    const detail = await response.text();
    const seconds = Number(/try again in ([\d.]+)s/.exec(detail)?.[1] ?? "5");
    await wait(Math.min(10, Math.max(1, seconds)) * 1000);
    return callGroq(apiKey, body, false);
  }
  return response;
}

type Answer = { mensaje?: unknown; acciones?: unknown };

// Saca el JSON de la respuesta aunque venga con texto, comillas de código o razonamiento alrededor.
function parseAnswer(text: string): Answer | null {
  const clean = text.replace(/<think>[\s\S]*?<\/think>/g, "");
  const start = clean.indexOf("{");
  const end = clean.lastIndexOf("}");
  if (start < 0 || end <= start) return null;
  try {
    let value = JSON.parse(clean.slice(start, end + 1)) as Answer & { arguments?: unknown };
    // A veces lo envuelve como si llamara a una función: {"name": ..., "arguments": {...}}.
    if (value.arguments) value = (typeof value.arguments === "string" ? JSON.parse(value.arguments) : value.arguments) as Answer;
    return typeof value.mensaje === "string" || Array.isArray(value.acciones) ? value : null;
  } catch {
    return null;
  }
}

const NUMBER_FIELDS = ["monto", "comisiones_pct", "ganancia"];

// Deja solo acciones conocidas, sin campos vacíos y con los números como números.
function cleanActions(value: unknown) {
  if (!Array.isArray(value)) return [];
  return value
    .filter((action): action is Record<string, unknown> => Boolean(action) && typeof action === "object" && ACTION_TYPES.includes(String((action as Record<string, unknown>).tipo)))
    .map((action) => Object.fromEntries(Object.entries(action)
      .filter(([, field]) => field !== null && field !== "")
      .map(([key, field]) => [key, NUMBER_FIELDS.includes(key) ? Number(field) : field])));
}

export async function POST(request: Request) {
  const apiKey = groqApiKey();
  const customModel = (env as unknown as { GROQ_MODEL?: string }).GROQ_MODEL?.trim();
  const models = [...new Set([...(customModel ? [customModel] : []), ...MODELS])];
  if (!apiKey) {
    return Response.json({ error: missingKeyError }, { status: 500 });
  }

  try {
    const { messages, context, recentActions } = (await request.json()) as { messages?: ChatMessage[]; context?: unknown; recentActions?: unknown };
    const history = (messages ?? [])
      .filter((message) => (message.role === "user" || message.role === "assistant") && typeof message.content === "string")
      .slice(-12);
    if (!history.length) return Response.json({ error: "No hay mensaje." }, { status: 400 });

    const body = {
      temperature: 0,
      messages: [{ role: "system", content: systemPrompt(context, recentActions) }, ...history],
    };
    let failure: { status: number; detail: string } | null = null;
    let looseText = "";
    for (const model of models) {
      // Primero en modo JSON; si Groq lo rechaza, el pedido más simple posible.
      for (const format of [{ response_format: { type: "json_object" } }, {}]) {
        const response = await callGroq(apiKey, { ...body, model, ...format }, !failure);
        let text = "";
        if (response.ok) {
          const result = (await response.json()) as { choices?: Array<{ message?: { content?: string | null } }> };
          text = result.choices?.[0]?.message?.content ?? "";
        } else {
          const detail = await response.text();
          failure ??= { status: response.status, detail };
          if (response.status === 401) return Response.json({ error: groqErrorMessage(401, detail) }, { status: 502 });
          if (response.status !== 400) break;
          // Cuando el 400 es por el formato, Groq igual manda lo que había escrito el modelo.
          try {
            text = String((JSON.parse(detail) as { error?: { failed_generation?: string } }).error?.failed_generation ?? "");
          } catch { /* Sin detalle: prueba de otra forma. */ }
        }
        const answer = parseAnswer(text);
        if (answer) return Response.json({ reply: typeof answer.mensaje === "string" ? answer.mensaje : "", actions: cleanActions(answer.acciones) });
        // Contestó algo suelto, sin JSON: se guarda por si ningún intento sale mejor.
        if (response.ok && !text.includes("{")) looseText ||= text.replace(/<think>[\s\S]*?<\/think>/g, "").trim();
      }
      if (looseText) break;
    }
    if (failure && !looseText) return Response.json({ error: groqErrorMessage(failure.status, failure.detail), detail: failure.detail.slice(0, 500) }, { status: 502 });
    return Response.json({ reply: looseText || "No te entendí, ¿me lo decís de otra forma?", actions: [] });
  } catch (error) {
    return Response.json(
      { error: error instanceof Error ? error.message : "No se pudo consultar al asistente." },
      { status: 500 },
    );
  }
}
