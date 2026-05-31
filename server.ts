import express from "express";
import path from "path";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI, Type } from "@google/genai";
import dotenv from "dotenv";

dotenv.config();

const app = express();
const PORT = 3000;

app.use(express.json({ limit: "20mb" }));

// Initialize GoogleGenAI client
// User-Agent must be 'aistudio-build' for telemetry
const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: {
      "User-Agent": "aistudio-build",
    },
  },
});

// Helper for checking API key presence
function checkApiKey(req: express.Request, res: express.Response, next: express.NextFunction) {
  if (!process.env.GEMINI_API_KEY) {
    return res.status(500).json({
      error: "API key missing",
      message: "Please add your GEMINI_API_KEY in the Settings > Secrets panel of your AI Studio workspace. This coloring book generator runs completely locally with your secure developer credentials.",
    });
  }
  next();
}

// Global API endpoints
app.get("/api/health", (req, res) => {
  res.json({ status: "ok", time: new Date().toISOString() });
});

// 1. Endpoint to generate the coloring book structure (up to 20 distinct scene ideas)
app.post("/api/generate-plan", checkApiKey, async (req, res) => {
  try {
    const { theme, childName, stylePreset, pageCount } = req.body;

    if (!theme || !childName) {
      return res.status(400).json({ error: "Missing required parameters: theme and childName" });
    }

    // Parse and validate pageCount (clamped between 1 and 20, defaulting to 5)
    let count = 5;
    if (pageCount !== undefined) {
      const parsed = parseInt(pageCount, 10);
      if (!isNaN(parsed)) {
        count = Math.max(1, Math.min(20, parsed));
      }
    }

    const styleDescriptions: Record<string, string> = {
      simple: "very simple, minimal lines, perfect for toddlers with thick borders and empty open areas",
      bold: "strong bold black contours, modern cartoon look, high-contrast outlines with clean separation",
      cute: "kawaii chibi cartoon style, adorable characteristics, charming smiles, round features, thick lines",
      detailed: "detailed landscapes and rich background scenes with fine outlines, excellent for older children",
    };

    const chosenStyle = styleDescriptions[stylePreset] || styleDescriptions.cute;

    const systemInstruction = `You are an expert children's illustrator and educator specializing in high-quality kids' coloring books.
Your task is to craft ${count} distinct, highly creative, sequential, and beautifully formatted coloring page scenes for a child's coloring book.
The child's name is "${childName}".
The theme of the coloring book is "${theme}".
The style is "${chosenStyle}".

Generate exactly ${count} scenes that will make a fantastic coloring book. Each scene needs:
1. A short, fun, clear title (e.g., "The Friendly Dinosaur", "Floating Astronaut").
2. A detailed visual description of the scene's contents from an artist's perspective.
3. A highly optimized text-to-image prompt tailored for black-and-white children's line art.

For the image prompts:
- They MUST be for black-and-white line art suitable for crayon coloring.
- Use explicit visual instructions: 'children's coloring book page of...', 'black and white line art', 'clean crisp thick black outlines', 'pure solid white background', 'no shading, no gray fills, no color, no shadows, no gradients, no texture', 'stark high-contrast contour mapping'.
- Describe a concrete, single-view center-composed illustration. Do not write creative narratives in the visual prompt, write strictly visual adjectives and clear spatial objects.
- Integrate the desired style: ${chosenStyle}.`;

    const promptPayload = `Please write ${count} distinct coloring page scenes.
Child Name: ${childName}
Theme: ${theme}
Style Preset Selection: ${stylePreset} (${chosenStyle})

Ensure the output is formatted strictly as a JSON array using the matching schema structure.`;

    const response = await ai.models.generateContent({
      model: "gemini-3.5-flash",
      contents: promptPayload,
      config: {
        systemInstruction,
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          required: ["bookTitle", "pages"],
          properties: {
            bookTitle: {
              type: Type.STRING,
              description: "A creative, fun, localized title for the coloring book, matching the theme.",
            },
            pages: {
              type: Type.ARRAY,
              description: `Generate exactly ${count} distinct pages in chronological coloring order.`,
              items: {
                type: Type.OBJECT,
                required: ["pageNumber", "title", "visualDescription", "imagePrompt"],
                properties: {
                  pageNumber: { type: Type.INTEGER },
                  title: { type: Type.STRING, description: "Short, playful page title." },
                  visualDescription: { type: Type.STRING, description: "Description of what is happening in the drawing." },
                  imagePrompt: { type: Type.STRING, description: "Optimized text-to-image prompt for gemini-3.1-flash-image." },
                },
              },
            },
          },
        },
      },
    });

    const textOutput = response.text || "{}";
    const parsedData = JSON.parse(textOutput);

    res.json({
      success: true,
      bookTitle: parsedData.bookTitle || `${childName}'s ${theme} Coloring Book`,
      pages: parsedData.pages || [],
    });
  } catch (error: any) {
    console.error("Error generating coloring book plan:", error);
    res.status(500).json({
      success: false,
      error: "Generation Failed",
      message: error.message || "An unexpected error occurred while planning your coloring book.",
    });
  }
});

// 2. Endpoint to generate an individual image using gemini-3.1-flash-image
app.post("/api/generate-page-image", checkApiKey, async (req, res) => {
  const { prompt, aspectRatio } = req.body;

  if (!prompt) {
    return res.status(400).json({ error: "Missing required parameter: prompt" });
  }

  const validAspectRatios = ["1:1", "3:4", "4:3", "16:9", "9:16"];
  const chosenAspectRatio = validAspectRatios.includes(aspectRatio) ? aspectRatio : "1:1";

  try {
    console.log(`[IMAGE GENERATION] Generating with gemini-3.1-flash-image for prompt: "${prompt}"`);
    const response = await ai.models.generateContent({
      model: "gemini-3.1-flash-image",
      contents: {
        parts: [
          {
            text: `${prompt}. Clean black and white line art coloring book page, clean crisp thick black outlines with pure solid white background, high contrast vectors, absolutely no shading, no gray fills, no color, no shadows.`,
          },
        ],
      },
      config: {
        imageConfig: {
          aspectRatio: chosenAspectRatio as any,
          imageSize: "1K",
        },
      },
    });

    let base64String = "";
    if (response?.candidates?.[0]?.content?.parts) {
      for (const part of response.candidates[0].content.parts) {
        if (part.inlineData) {
          base64String = part.inlineData.data;
          break;
        }
      }
    }

    if (!base64String) {
      throw new Error("No image data returned from Gemini 3.1 flash image model.");
    }

    return res.json({
      success: true,
      imageUrl: `data:image/png;base64,${base64String}`,
    });
  } catch (error: any) {
    console.error("[IMAGE GENERATION ERROR] Error generating page image via gemini-3.1-flash-image:", error);
    return res.status(500).json({
      success: false,
      error: "Image Generation Failed",
      message: error.message || "An error occurred during Gemini image generation.",
    });
  }
});


// Start server hosting / Vite static pipeline
async function start() {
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
    console.log(`[Coloring Book Generator] full-stack server running on http://0.0.0.0:${PORT}`);
  });
}

start();
