import express from "express";
import { getDB } from "../config/db.js";

const router = express.Router();

const MODEL = "gemini-3.5-flash-lite";

router.post("/chat", async (req, res) => {
    try {
        const apiKey = process.env.GEMINI_API_KEY;

        if (!apiKey) {
            return res.status(500).json({
                success: false,
                message: "AI service is not configured",
            });
        }

        const { message, history = [] } = req.body;

        if (
            typeof message !== "string" ||
            !message.trim() ||
            message.length > 1000
        ) {
            return res.status(400).json({
                success: false,
                message: "Please enter a valid message (maximum 1000 characters).",
            });
        }

        const db = getDB();

        const packages = await db.collection("packages")
            .find({ isActive: { $ne: false } })
            .project({
                name: 1,
                category: 1,
                description: 1,
                price: 1,
                minGuests: 1,
                maxGuests: 1,
                menuItems: 1,
                features: 1,
            })
            .limit(30)
            .toArray();

        const contents = [];

        if (Array.isArray(history)) {
            history.slice(-8).forEach((item) => {
                if (
                    ["user", "model"].includes(item.role) &&
                    typeof item.text === "string" &&
                    item.text.trim()
                ) {
                    contents.push({
                        role: item.role,
                        parts: [{ text: item.text.slice(0, 1000) }],
                    });
                }
            });
        }

        contents.push({
            role: "user",
            parts: [{ text: message.trim() }],
        });

        const response = await fetch(
            `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`,
            {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    "x-goog-api-key": apiKey,
                },
                body: JSON.stringify({
                    systemInstruction: {
                        parts: [{
                            text: `You are Agaricas Cloud Kitchen's friendly AI Catering Assistant.

Help customers choose catering packages, suggest menu items, answer catering FAQs and explain the booking process.

IMPORTANT:
- Use ONLY the real package information below for prices, menus and guest limits.
- Never invent prices, package names, menu items or availability.
- If information is missing, ask the customer to contact Agaricas.
- Never claim a booking is confirmed.
- Reply in the customer's language (Bengali or English).
- Keep answers helpful and concise.

REAL AGARICAS PACKAGES:
${JSON.stringify(packages)}
`,
                        }],
                    },
                    contents,
                    generationConfig: {
                        temperature: 0.6,
                        maxOutputTokens: 700,
                    },
                }),
                signal: AbortSignal.timeout(30000),
            }
        );

        const result = await response.json();

        if (!response.ok) {
            console.error("Gemini API error:", result.error?.message);

            return res.status(502).json({
                success: false,
                message: "AI service is temporarily unavailable.",
            });
        }

        const reply = result.candidates?.[0]?.content?.parts
            ?.map((part) => part.text || "")
            .join("")
            .trim();

        if (!reply) {
            return res.status(502).json({
                success: false,
                message: "AI could not generate a response.",
            });
        }

        return res.status(200).json({
            success: true,
            reply,
        });
    } catch (error) {
        console.error("AI assistant error:", error.message);

        return res.status(500).json({
            success: false,
            message: "Unable to contact the AI assistant.",
        });
    }
});

export default router;