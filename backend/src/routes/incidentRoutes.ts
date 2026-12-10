
import { Router, Request, Response } from "express";
import Incident from "../models/Incident.js";
import { detectDelayedShipments } from "../services/delayDetectionService.js";

const router = Router();

// GET: Retrieve all incidents
router.get("/", async (_req: Request, res: Response) => {
  try {
    const incidents = await Incident.find().sort({
      detectedAt: -1,
    });

    res.status(200).json({
      success: true,
      count: incidents.length,
      data: incidents,
    });
  } catch (error) {
    console.error("Error retrieving incidents:", error);

    res.status(500).json({
      success: false,
      message: "Failed to retrieve incidents.",
    });
  }
});

// POST: Manually trigger delay detection
router.post("/detect", async (_req: Request, res: Response) => {
  try {
    const result = await detectDelayedShipments();

    res.status(200).json({
      success: true,
      message: "Shipment delay detection completed.",
      data: result,
    });
  } catch (error) {
    console.error("Delay detection failed:", error);

    res.status(500).json({
      success: false,
      message: "Delay detection failed.",
    });
  }
});

// PATCH: Resolve an incident
router.patch(
  "/:incidentId/resolve",
  async (req: Request, res: Response) => {
    try {
      const incident = await Incident.findOneAndUpdate(
        {
          incidentId: req.params.incidentId,
          status: "Open",
        },
        {
          $set: { status: "Resolved" },
        },
        {
          new: true,
          runValidators: true,
        }
      );

      if (!incident) {
        res.status(404).json({
          success: false,
          message: "Open incident not found.",
        });
        return;
      }

      res.status(200).json({
        success: true,
        message: "Incident resolved successfully.",
        data: incident,
      });
    } catch (error) {
      console.error("Error resolving incident:", error);

      res.status(500).json({
        success: false,
        message: "Failed to resolve incident.",
      });
    }
  }
);

export default router;
