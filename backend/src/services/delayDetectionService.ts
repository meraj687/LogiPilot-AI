
import { randomUUID } from "node:crypto";

import Shipment from "../models/Shipment.js";
import Incident from "../models/Incident.js";

interface DetectionResult {
  checked: number;
  delayed: number;
  incidentsCreated: number;
  incidentsReopened: number;
  existingIncidents: number;
}

export async function detectDelayedShipments(): Promise<DetectionResult> {
  const now = new Date();

  // Find shipments whose estimated delivery time has passed.
  // Delivered and Cancelled shipments are excluded.
  const overdueShipments = await Shipment.find({
    estimatedDelivery: { $lt: now },
    status: { $nin: ["Delivered", "Cancelled"] },
  });

  let incidentsCreated = 0;
  let incidentsReopened = 0;
  let existingIncidents = 0;

  for (const shipment of overdueShipments) {
    if (!shipment.estimatedDelivery) {
      continue;
    }

    const overdueHours =
      (now.getTime() -
        new Date(shipment.estimatedDelivery).getTime()) /
      (1000 * 60 * 60);

    // Determine incident severity.
    const severity = overdueHours > 24 ? "High" : "Medium";

    const description =
      `Shipment ${shipment.shipmentId} is overdue. ` +
      `Its estimated delivery time has passed by approximately ` +
      `${Math.floor(overdueHours)} hours. Current location: ` +
      `${shipment.currentLocation}.`;

    // Update shipment status to Delayed.
    await Shipment.updateOne(
      { _id: shipment._id },
      { $set: { status: "Delayed" } }
    );

    // Check whether an Open incident already exists.
    const openIncident = await Incident.findOne({
      shipmentId: shipment.shipmentId,
      status: "Open",
    });

    if (openIncident) {
      existingIncidents++;
      continue;
    }

    // Find the latest Resolved incident for this shipment.
    const resolvedIncident = await Incident.findOne({
      shipmentId: shipment.shipmentId,
      status: "Resolved",
    }).sort({ detectedAt: -1 });

    if (resolvedIncident) {
      // Reopen the resolved incident instead of creating a duplicate.
      const reopenedIncident = await Incident.findOneAndUpdate(
        {
          _id: resolvedIncident._id,
          status: "Resolved",
        },
        {
          $set: {
            status: "Open",
            severity,
            description,
            detectedAt: now,
          },
        },
        {
          new: true,
          runValidators: true,
        }
      );

      if (reopenedIncident) {
        incidentsReopened++;
        continue;
      }

      // Another detection request may have reopened it first.
      const incidentNowOpen = await Incident.findOne({
        shipmentId: shipment.shipmentId,
        status: "Open",
      });

      if (incidentNowOpen) {
        existingIncidents++;
        continue;
      }
    }

    // No existing Open or Resolved incident: create a new one.
    try {
      await Incident.create({
        incidentId: `INC-${Date.now()}-${randomUUID()
          .slice(0, 8)
          .toUpperCase()}`,
        shipmentId: shipment.shipmentId,
        issue: "Delivery delay",
        severity,
        description,
        status: "Open",
        detectedAt: now,
      });

      incidentsCreated++;
    } catch (error: unknown) {
      const mongoError = error as { code?: number };

      // The unique partial index prevents duplicate Open incidents.
      if (mongoError.code === 11000) {
        existingIncidents++;
        continue;
      }

      throw error;
    }
  }

  return {
    checked: overdueShipments.length,
    delayed: overdueShipments.length,
    incidentsCreated,
    incidentsReopened,
    existingIncidents,
  };
}
