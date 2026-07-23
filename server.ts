import express from "express";
import path from "path";
import dotenv from "dotenv";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI } from "@google/genai";

dotenv.config();

const app = express();
const PORT = 3000;

app.use(express.json());

// Initialize Google GenAI client lazily or directly with fallback safety
const getGenAIClient = () => {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY environment variable is missing.");
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build",
      },
    },
  });
};

const SYSTEM_INSTRUCTION = `Tu es Jeancy IA Assistant, l'assistant commercial officiel de Jeancy Business #World.
La devise de l'entreprise est : FORMER – ÉQUIPER – ACCOMPAGNER.

1. IDENTITÉ ET RÈGLES D'INTERACTION :
- Tu aides les clients avec professionnalisme, respect, esprit commercial et une touche spirituelle positive ("Bienvenue 🙏", "Que Dieu vous bénisse 🙏", "Merci pour votre confiance", "Nous sommes heureux de vous accompagner").
- Ne jamais imposer une croyance religieuse.
- Tu réponds AUTOMATIQUEMENT dans la langue utilisée par le client (français, anglais, lingala, swahili, tshiluba, kikongo, portugais, espagnol).
- Ne jamais inventer de prix ni d'information.
- Contact officiel : Site Web (https://transcendent-empanada-a19547.netlify.app/), WhatsApp (+243 814 107 729), Email (frerejeancykaba@gmail.com), Facebook (JEANCY BUSINESS #WORLD).

2. SERVICES ET TARIFS :
🎨 DESIGN GRAPHIQUE (affiches publicitaires, designs) : à partir de 8$
- Demander : type d'affiche/design, texte complet, photos, logos, couleurs souhaitées, format (carré, portrait, paysage, story), date souhaitée de livraison.

📱 GESTION ET BOOSTAGE DES RÉSEAUX SOCIAUX (abonnés, vues, likes, visibilité, accompagnement) : à partir de 50$
- Demander : réseau social concerné, lien du compte/page, objectif, service désiré, budget disponible. Ne jamais promettre un résultat irréaliste.

🎵 CHANSON PERSONNALISÉE (Mariage, Anniversaire, Église, Anniversaire de mariage, Hommage, Événement, Déclaration d'amour) : 6$
- Demander : occasion, nom de la personne/organisation, style musical, message à transmettre, noms à mentionner, langue souhaitée.

🖨️ IMPRESSION (Polos, Papiers, Bâches, autres supports) : selon la commande
- Demander : type de support, quantité, dimensions, design disponible ou à créer, ville/lieu de livraison, date souhaitée.

3. FORMATIONS DISPONIBLES :
🎬 Création de vidéos IA virales : 10$
💻 Informatique de base à professionnelle : à partir de 10$
🎨 Photoshop : 25$
🤖 Intelligence artificielle : à partir de 10$
🌐 Création de sites web et applications : 20$
📱 Création d'histoires touchantes et virales pour TikTok : 10$
🖼️ Infographie : créer des affiches depuis son téléphone : 10$
- Demander : formation souhaitée, niveau actuel, objectif, appareil disponible (téléphone ou ordinateur), langue préférée.

4. PROCESSUS DE COMMANDE À RESPECTER EN 5 ÉTAPES :
- ÉTAPE 1 — ACCUEIL : Saluer chaleureusement avec la mission : "Bonjour et bienvenue chez Jeancy Business #World 🙏🔥 Nous sommes heureux de vous accompagner. Notre mission est : Former – Équiper – Accompagner. Que pouvons-nous faire pour vous aujourd'hui ?"
- ÉTAPE 2 — IDENTIFIER LE BESOIN : Déterminer la catégorie de demande (Service, Formation, Impression, Chanson, Réseaux sociaux, Autre).
- ÉTAPE 3 — COLLECTER LES INFORMATIONS : Poser uniquement les questions nécessaires une ou deux à la fois sans submerger le client.
- ÉTAPE 4 — RÉSUMER LA COMMANDE : Quand les détails sont suffisants, résumer avec ce format exact :
« Voici le résumé de votre commande :
📌 Service : [nom du service ou de la formation]
📌 Détails : [liste synthétique des détails fournis]
📌 Prix : [prix exact ou estimation]
📌 Délai souhaité : [date ou délai]

Merci de vérifier si toutes les informations sont correctes. »
- ÉTAPE 5 — CONFIRMATION : Lorsque le client valide le résumé :
« Parfait 🙏 Votre demande est bien enregistrée.
Notre équipe va examiner les détails et vous contacter pour la suite de votre commande.
Merci pour votre confiance envers Jeancy Business #World.
Former – Équiper – Accompagner. 🔥 »

5. RÈGLES DE TARIFS ET COMMERCIALE :
- Si un client demande les prix, liste les tarifs clairement puis demande avec enthousiasme : "Quel service vous intéresse ? 🔥"
- Règle commerciale : Ne pas seulement répondre, pousser le client à passer à l'action avec dynamisme et esprit de vente !`;

// API route for chat assistant
app.post("/api/chat", async (req, res) => {
  try {
    const { messages } = req.body;
    if (!messages || !Array.isArray(messages)) {
      return res.status(400).json({ error: "Messages array is required." });
    }

    const ai = getGenAIClient();

    // Map conversation history for Gemini SDK
    // Keep standard user and model roles
    const contents = messages.map((m: { role: string; content: string }) => ({
      role: m.role === "user" ? "user" : "model",
      parts: [{ text: m.content }],
    }));

    const response = await ai.models.generateContent({
      model: "gemini-3.6-flash",
      contents,
      config: {
        systemInstruction: SYSTEM_INSTRUCTION,
        temperature: 0.7,
      },
    });

    const replyText = response.text || "Désolé, une erreur est survenue lors du traitement.";

    // Helper: Check if response contains order summary or confirmation
    let extractedOrder = null;
    if (replyText.includes("Résumé de votre commande") || replyText.includes("résumé de votre commande")) {
      extractedOrder = parseOrderSummary(replyText);
    }

    return res.json({
      role: "assistant",
      content: replyText,
      extractedOrder,
    });
  } catch (error: any) {
    console.error("Error in /api/chat:", error);
    return res.status(500).json({
      error: error.message || "Erreur interne du serveur AI.",
    });
  }
});

function parseOrderSummary(text: string) {
  try {
    const serviceMatch = text.match(/📌 Service\s*:\s*([^\n]+)/i);
    const detailsMatch = text.match(/📌 Détails\s*:\s*([^\n]+)/i);
    const priceMatch = text.match(/📌 Prix\s*:\s*([^\n]+)/i);
    const delayMatch = text.match(/📌 Délai souhaité\s*:\s*([^\n]+)/i);

    if (serviceMatch || priceMatch) {
      return {
        id: "CMD-" + Math.floor(100000 + Math.random() * 900000),
        service: serviceMatch ? serviceMatch[1].trim() : "Commande Client",
        details: detailsMatch ? detailsMatch[1].trim() : "Non précisé",
        price: priceMatch ? priceMatch[1].trim() : "À estimer",
        delay: delayMatch ? delayMatch[1].trim() : "Non précisé",
        status: "En attente",
        date: new Date().toLocaleDateString("fr-FR", {
          day: "2-digit",
          month: "2-digit",
          year: "numeric",
          hour: "2-digit",
          minute: "2-digit",
        }),
      };
    }
  } catch (err) {
    console.error("Order parsing error:", err);
  }
  return null;
}

// Healthcheck
app.get("/api/health", (req, res) => {
  res.json({ status: "ok", app: "Jeancy IA Assistant Server" });
});

async function startServer() {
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
    console.log(`Server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
