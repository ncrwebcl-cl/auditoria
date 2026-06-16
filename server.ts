import express from "express";
import path from "path";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI, Type } from "@google/genai";
import dotenv from "dotenv";

dotenv.config();

// Pre-verify Gemini API Key availability
const geminiKey = process.env.GEMINI_API_KEY;

// Lazy initialize SDK to prevent hard crash if variable not set immediately
let ai: GoogleGenAI | null = null;
function getGeminiClient(): GoogleGenAI {
  if (!ai) {
    const key = process.env.GEMINI_API_KEY;
    if (!key) {
      throw new Error("GEMINI_API_KEY environment variable is required.");
    }
    ai = new GoogleGenAI({
      apiKey: key,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        }
      }
    });
  }
  return ai;
}

async function startServer() {
  const app = express();
  app.use(express.json());

  const PORT = 3000;

  // Endpoint to expand audit information dynamically using Gemini AI
  app.post("/api/audit/explain", async (req, res) => {
    try {
      const { topic, context } = req.body;
      if (!topic) {
        return res.status(400).json({ error: "El tema es obligatorio." });
      }

      const client = getGeminiClient();
      const prompt = `
        Eres un Auditor de TI Sénior, experto certificado en ISACA, COSO e ISO.
        El usuario ha seleccionado el siguiente tema de auditoría: "${topic}".
        El material del curso que disponemos es: ${JSON.stringify(context || {})}.

        Proporciona un desglose educativo profundo, sumamente detallado y estructurado en español sobre este tema.
        Tu respuesta debe contener las siguientes secciones perfectamente delimitadas en Markdown:
        
        1. 📘 **Explicación Completa**: Un desglose técnico, robusto y claro, ampliando el concepto de manera profesional para un auditor o estudiante. No te limites, sé riguroso y didáctico.
        2. 🏢 **Aplicación en el Mundo Real**: Un ejemplo práctico y real de cómo se aplica o se inspecciona esto en una empresa.
        3. 🎯 **Checklist del Auditor de TI**: Una lista de 4-5 puntos de control de auditoría prácticos específicos para inspeccionar este elemento (ejemplo: examinar evidencias, rastrear registros, verificar perfiles de acceso).
        4. 🔗 **Relación con Marcos Estándar**: Indica cómo se vincula exactamente con marcos como COSO, ISACA o normas ISO de TI (ISO 27001, 20000-1, 38500, 19770-1) y la Ley de delitos informáticos (21.459) o Datos Personales (19.628).
        
        Mantén un tono profesional, claro, inspirador y sumamente estructurado. Evita rodeos innecesarios.
      `;

      const response = await client.models.generateContent({
        model: "gemini-3.5-flash",
        contents: prompt,
      });

      const text = response.text || "No se pudo generar más información.";
      res.json({ text });
    } catch (error: any) {
      console.error("Error en api/audit/explain:", error);
      res.status(500).json({ 
        error: "No se pudo obtener información adicional de la IA.",
        details: error.message 
      });
    }
  });

  // Endpoint to evaluate case study solution (Knight Capital Group)
  app.post("/api/audit/case-evaluate", async (req, res) => {
    try {
      const { proposedSolution } = req.body;
      if (!proposedSolution) {
        return res.status(400).json({ error: "La propuesta de solución es obligatoria." });
      }

      const client = getGeminiClient();
      const prompt = `
        Eres un Auditor de TI líder de Wall Street y evaluador del incidente crítico de Knight Capital Group (el error de los 440 millones de dólares en 2012).
        El usuario ha propuesto el siguiente sistema o estrategia de corrección para prevenir esta catástrofe en el futuro:
        "${proposedSolution}"

        Evalúa su propuesta bajo un prisma riguroso de Auditoría Informática, Gobierno de TI y Gestión de Riesgos.
        Considera estándares de la industria como:
        - ISO 20000-1 (Gestión de configuración y despliegue)
        - ISO 27001 (Control de accesos, gestión de vulnerabilidades y riesgos)
        - Los 9 Principios de Auditoría (Integridad, debido cuidado profesional, enfoque basado en riesgo, evidencia)
        - Buenas prácticas de DevOps / SRE (CI/CD, alertas, feature flags automatizadas, Kill Switch o botón de pánico, eliminación de código muerto)

        Analiza su propuesta y devuelve un objeto JSON estructurado que evalúe y califique esta solución.
        Debes responder estrictamente en formato JSON utilizando el siguiente esquema de tipo:
        {
          "score": number (de 0 a 100 indicando qué tan robusta y completa es la solución),
          "verdict": "string (un veredicto general breve en español, ej: 'Excelente estrategia preventiva', 'Propuesta viable pero con brechas de automatización')",
          "praise": ["string (lista de aspectos destacados o aciertos en su propuesta)"],
          "gaps": ["string (lista de puntos débiles, omisiones o riesgos que pasaron por alto)"],
          "standardsImpacted": [
            {
              "standard": "string (ej. ISO 27001, Principio de Debido Cuidado Profesional, ISO 20000-1)",
              "relevance": "string (explicación breve de cómo se relaciona y valida este estándar en su propuesta)"
            }
          ],
          "recommendations": ["string (recomendaciones profesionales paso a paso para perfeccionar la solución en producción)"],
          "summaryAudioText": "string (Un resumen narrativo breve de 2 o 3 oraciones en español enfocado a ser leído en voz alta por el motor de voz de manera emotiva y profesional evaluando su trabajo)"
        }
      `;

      const response = await client.models.generateContent({
        model: "gemini-3.5-flash",
        contents: prompt,
        config: {
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              score: { type: Type.INTEGER },
              verdict: { type: Type.STRING },
              praise: {
                type: Type.ARRAY,
                items: { type: Type.STRING }
              },
              gaps: {
                type: Type.ARRAY,
                items: { type: Type.STRING }
              },
              standardsImpacted: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    standard: { type: Type.STRING },
                    relevance: { type: Type.STRING }
                  },
                  required: ["standard", "relevance"]
                }
              },
              recommendations: {
                type: Type.ARRAY,
                items: { type: Type.STRING }
              },
              summaryAudioText: { type: Type.STRING }
            },
            required: ["score", "verdict", "praise", "gaps", "standardsImpacted", "recommendations", "summaryAudioText"]
          }
        }
      });

      const text = response.text || "{}";
      const parsed = JSON.parse(text);
      res.json(parsed);
    } catch (error: any) {
      console.error("Error en api/audit/case-evaluate:", error);
      res.status(500).json({ 
        error: "No se pudo realizar la evaluación automátina de la IA por falta de API Key o error de conexión.",
        details: error.message 
      });
    }
  });

  // Endpoint to check status of API Key
  app.get("/api/auth-status", (req, res) => {
    res.json({
      configured: !!process.env.GEMINI_API_KEY,
    });
  });

  // Vite Integration for Hot Middleware Rendering
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`[Auditoría Node Server] Servidor activo escuchando en puerto ${PORT}`);
  });
}

startServer().catch((err) => {
  console.error("Incapacidad de levantar el servidor Express + Vite:", err);
});
