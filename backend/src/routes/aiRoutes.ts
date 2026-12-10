
import { Router, Request, Response } from "express";

const router = Router();

const AI_SERVICE_URL = (
  process.env.AI_SERVICE_URL || "http://127.0.0.1:8000"
).replace(/\/+$/, "");

const AI_TIMEOUT_MS = 120_000;

router.post("/investigate", async (req: Request, res: Response) => {
  const { shipment_id, issue, description, current_location } =
    req.body ?? {};

  if (
    typeof shipment_id !== "string" ||
    !shipment_id.trim() ||
    typeof issue !== "string" ||
    !issue.trim() ||
    typeof description !== "string" ||
    !description.trim() ||
    typeof current_location !== "string" ||
    !current_location.trim()
  ) {
    res.status(400).json({
      success: false,
      message:
        "Please provide shipment_id, issue, description and current_location.",
    });
    return;
  }

  const controller = new AbortController();
  const timeout = setTimeout(
    () => controller.abort(),
    AI_TIMEOUT_MS
  );

  try {
    const aiResponse = await fetch(
      `${AI_SERVICE_URL}/investigate`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: JSON.stringify({
          shipment_id,
          issue,
          description,
          current_location,
        }),
        signal: controller.signal,
      }
    );

    const responseText = await aiResponse.text();

    let responseData: unknown;

    try {
      responseData = responseText
        ? JSON.parse(responseText)
        : {};
    } catch {
      res.status(502).json({
        success: false,
        message: "The AI service returned an invalid response.",
      });
      return;
    }

    res.status(aiResponse.status).json(responseData);
  } catch (error) {
    if (error instanceof Error && error.name === "AbortError") {
      res.status(504).json({
        success: false,
        message: "AI investigation timed out. Please try again.",
      });
      return;
    }

    console.error("AI service connection error:", error);

    res.status(503).json({
      success: false,
      message:
        "AI service is unavailable. Please check that FastAPI is running.",
    });
  } finally {
    clearTimeout(timeout);
  }
});

export default router;
