
import { Router, Request, Response } from "express";
import Shipment from "../models/Shipment.js";

const router = Router();

// GET: Retrieve all shipments
router.get("/", async (_req: Request, res: Response) => {
  try {
    const shipments = await Shipment.find().sort({ createdAt: -1 });

    res.status(200).json({
      success: true,
      count: shipments.length,
      data: shipments,
    });
  } catch (error) {
    console.error("Fetch shipments error:", error);
    res.status(500).json({
      success: false,
      message: "Failed to retrieve shipments",
    });
  }
});

// GET: Retrieve one shipment by shipment ID
router.get("/:shipmentId", async (req: Request, res: Response) => {
  try {
    const shipment = await Shipment.findOne({
      shipmentId: req.params.shipmentId,
    });

    if (!shipment) {
      res.status(404).json({
        success: false,
        message: "Shipment not found",
      });
      return;
    }

    res.status(200).json({
      success: true,
      data: shipment,
    });
  } catch (error) {
    console.error("Fetch shipment error:", error);
    res.status(500).json({
      success: false,
      message: "Failed to retrieve shipment",
    });
  }
});

// POST: Create a new shipment
router.post("/", async (req: Request, res: Response) => {
  try {
    const {
      shipmentId,
      origin,
      destination,
      currentLocation,
      status,
      estimatedDelivery,
      carrier,
    } = req.body;

    // ETA is optional so the AI agent can identify missing ETA values.
    if (
      !shipmentId ||
      !origin ||
      !destination ||
      !currentLocation ||
      !carrier
    ) {
      res.status(400).json({
        success: false,
        message: "Please provide all required shipment fields",
      });
      return;
    }

    const existingShipment = await Shipment.findOne({ shipmentId });

    if (existingShipment) {
      res.status(409).json({
        success: false,
        message: "Shipment ID already exists",
      });
      return;
    }

    const shipment = await Shipment.create({
      shipmentId,
      origin,
      destination,
      currentLocation,
      status,
      estimatedDelivery: estimatedDelivery || undefined,
      carrier,
    });

    res.status(201).json({
      success: true,
      message: "Shipment created successfully",
      data: shipment,
    });
  } catch (error) {
    console.error("Create shipment error:", error);
    res.status(500).json({
      success: false,
      message: "Failed to create shipment",
    });
  }
});

// PATCH: Update an existing shipment
router.patch("/:shipmentId", async (req: Request, res: Response) => {
  try {
    const shipment = await Shipment.findOneAndUpdate(
      { shipmentId: req.params.shipmentId },
      req.body,
      {
        new: true,
        runValidators: true,
      }
    );

    if (!shipment) {
      res.status(404).json({
        success: false,
        message: "Shipment not found",
      });
      return;
    }

    res.status(200).json({
      success: true,
      message: "Shipment updated successfully",
      data: shipment,
    });
  } catch (error) {
    console.error("Update shipment error:", error);
    res.status(400).json({
      success: false,
      message: "Failed to update shipment. Check the supplied fields.",
    });
  }
});

// DELETE: Delete a shipment
router.delete("/:shipmentId", async (req: Request, res: Response) => {
  try {
    const shipment = await Shipment.findOneAndDelete({
      shipmentId: req.params.shipmentId,
    });

    if (!shipment) {
      res.status(404).json({
        success: false,
        message: "Shipment not found",
      });
      return;
    }

    res.status(200).json({
      success: true,
      message: "Shipment deleted successfully",
    });
  } catch (error) {
    console.error("Delete shipment error:", error);
    res.status(500).json({
      success: false,
      message: "Failed to delete shipment",
    });
  }
});

export default router;
